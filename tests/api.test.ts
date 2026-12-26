import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { local } from "./local";

const url = "/api/demo/bakery";
const app = local();
function request(role: string, path = url, body?: unknown) {
	return app.request(path, {
		headers: { Authorization: role },
		...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
	});
}
const data = {
	id: crypto.randomUUID(),
	command: {
		action: "receive",
		lot: "A",
		supplier: "farm",
		qty: 5000,
		cents: 200,
		expiry: "2099-02-01",
	},
};
test("authentication, foreign tenant and inaccessible branch", async () => {
	assert.equal((await request("")).status, 401);
	for (const path of ["/api/other/bakery", "/api/demo/private"]) {
		for (const body of [undefined, data])
			assert.equal((await request("owner", path, body)).status, 403);
	}
	assert.equal((await request("sales", url, data)).status, 403);
	assert.equal(
		(await request("store", url, { ...data, role: "owner" })).status,
		400,
	);
});
test("retries, redaction and stock isolation", async () => {
	for (let i = 0; i < 2; i++)
		assert.equal((await request("store", url, data)).status, 200);
	const read = async (role: string, path?: string) =>
		(await (await request(role, path)).json()) as StateView;
	type StateView = { lots: unknown[]; events?: unknown[]; totals?: unknown };
	assert.equal((await read("owner")).events?.length, 1);
	const sales = await read("sales");
	assert.equal(sales.lots.length, 1);
	assert(!sales.events && !sales.totals);
	assert.equal((await read("other", "/api/other/bakery")).lots.length, 0);
	assert.equal((await read("owner", "/api/demo/mill")).lots.length, 0);
});
test("concurrent sales cannot consume the same remaining bread", async () => {
	const db = local();
	const write = (command: object) =>
		db.request(url, {
			method: "POST",
			headers: { Authorization: "owner" },
			body: JSON.stringify({ id: crypto.randomUUID(), command }),
		});
	for (const command of [
		data.command,
		{ action: "release", lot: "A", record: "checked" },
		{
			action: "make",
			source: "A",
			lot: "B",
			used: 3000,
			qty: 10000,
			expiry: "2099-01-01",
		},
		{ action: "release", lot: "B", record: "checked" },
	])
		assert.equal((await write(command)).status, 200);
	const sale = {
		action: "sell",
		lot: "B",
		customer: "shop",
		qty: 8000,
		cents: 1000,
	};
	const results = await Promise.all([write(sale), write(sale)]);
	assert.equal(results.filter((r) => r.ok).length, 1);
	assert.equal((await write(sale)).status, 422);
});
test("subscription reports do not alter operating cash and cannot reuse a reference", async () => {
	const db = local();
	const write = (command: object) =>
		db.request(url, {
			method: "POST",
			headers: { Authorization: "owner" },
			body: JSON.stringify({ id: crypto.randomUUID(), command }),
		});
	const report = {
		action: "payment",
		reference: "T01",
		method: "telebirr",
		cents: 50000,
	};
	assert.equal((await write(report)).status, 200);
	assert.equal((await write(report)).status, 422);
	assert.equal(
		(await write({ action: "expense", note: "transport", cents: 400 })).status,
		200,
	);
	const res = await db.request(url, { headers: { Authorization: "owner" } });
	assert.deepEqual(((await res.json()) as { totals: unknown }).totals, {
		sales: 0,
		costs: 400,
		net: -400,
	});
});

test("an old role cannot replay a command after a role change even with overlapping grants", async () => {
	const db = local();
	const headers = { Authorization: "owner", "X-Factory-Role": "store" };
	for (const options of [
		{ headers },
		{ headers, method: "POST", body: JSON.stringify(data) },
	]) {
		assert.equal((await db.request(url, options)).status, 403);
	}
	const response = await db.request(url, {
		headers: { Authorization: "owner", "X-Factory-Role": "owner" },
	});
	assert.equal(
		((await response.json()) as { events: unknown[] }).events.length,
		0,
	);
});

test("paged journals preserve totals, minimize sales data and reject gaps", async () => {
	const db = new DatabaseSync(":memory:");
	try {
		const app = local(db);
		const insert = db.prepare(
			"INSERT INTO journal VALUES ('demo','bakery',?,?,'owner',?,?)",
		);
		for (let i = 1; i <= 401; i++) {
			insert.run(
				i,
				crypto.randomUUID(),
				"2026-01-01T00:00:00Z",
				JSON.stringify({ action: "expense", note: "Fuel", cents: 10 }),
			);
		}
		const post = () =>
			app.request(url, {
				method: "POST",
				headers: { Authorization: "owner" },
				body: JSON.stringify(data),
			});
		assert.equal((await post()).status, 200);
		const read = (role: string) =>
			app.request(url, { headers: { Authorization: role } });
		const owner = (await (await read("owner")).json()) as {
			events: unknown[];
			totals: { costs: number };
			lots: { supplier: string }[];
		};
		assert.equal(owner.events.length, 402);
		assert.equal(owner.totals.costs, 4210);
		assert.equal(owner.lots[0].supplier, "farm");
		const clerk = (await (await read("sales")).json()) as { lots: unknown[] };
		assert.deepEqual(Object.keys(clerk.lots[0] as object).sort(), [
			"expiry",
			"item",
			"lot",
			"qty",
			"raw",
			"status",
			"unit",
		]);
		db.exec("DELETE FROM journal WHERE seq=201");
		assert.equal((await read("owner")).status, 503);
		assert.equal((await post()).status, 503);
	} finally {
		db.close();
	}
});
