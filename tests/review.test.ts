import assert from "node:assert/strict";
import test from "node:test";
import { backup, recover } from "../src/backup";
import { type Command, recalledSales, type State } from "../src/domain";
import { local } from "./local";

test("competing devices preserve one conflict through retries, recall, review and recovery", async () => {
	const db = local();
	const url = "/api/demo/bakery";
	const post = (
		role: string,
		command: Command,
		id = crypto.randomUUID(),
		path = url,
	) =>
		db.request(path, {
			method: "POST",
			headers: { Authorization: role },
			body: JSON.stringify({ id, command }),
		});
	const read = async () =>
		(await (
			await db.request(url, { headers: { Authorization: "owner" } })
		).json()) as State & { totals: { sales: number } };
	const expiry = "2099-01-01";
	const commands: Command[] = [
		{
			action: "receive",
			supplier: "Farm",
			lot: "A",
			expiry,
			qty: 5000,
			cents: 500,
		},
		{ action: "release", lot: "A", record: "ok" },
		{ action: "make", source: "A", lot: "B", used: 3000, qty: 10000, expiry },
		{ action: "release", lot: "B", record: "ok" },
	];
	for (const c of commands) assert.equal((await post("owner", c)).status, 200);
	const sale = {
		action: "sell" as const,
		lot: "B",
		customer: "Shop",
		qty: 8000,
		cents: 2000,
	};
	const originalId = crypto.randomUUID();
	assert.equal((await post("sales", sale, originalId)).status, 200);
	const recordedAt = "2026-01-01T01:12:00.000Z";
	assert.equal(
		(await post("sales", { ...sale, recordedAt }, originalId)).status,
		200,
	);
	const offline = { ...sale, customer: "Second shop", recordedAt };
	const id = crypto.randomUUID();
	assert.equal((await post("store", offline)).status, 403);
	assert.equal(
		(
			await post("owner", {
				action: "review",
				reason: "stock",
				original: offline,
			})
		).status,
		403,
	);
	for (let i = 0; i < 2; i++)
		assert.deepEqual(await (await post("sales", offline, id)).json(), {
			id,
			ok: true,
			review: true,
		});
	assert.equal(
		(await post("sales", { ...offline, qty: 1000 }, id)).status,
		409,
	);
	assert.equal(
		(await post("sales", { ...offline, qty: 1000, cents: 100 })).status,
		200,
	);
	const v = await read();
	assert.equal(v.lots[1].qty, 1000);
	assert.equal(v.totals.sales, 2100);
	assert.equal(v.events.filter((e) => e.command.action === "review").length, 1);
	assert.doesNotMatch(
		await (
			await db.request(url, { headers: { Authorization: "sales" } })
		).text(),
		/Second shop/,
	);
	const resolution = {
		action: "resolve" as const,
		reviewId: id,
		note: "Checked with clerk and reversed the payment",
	};
	assert.equal((await post("sales", resolution)).status, 403);
	assert.equal(
		(await post("owner", resolution, crypto.randomUUID(), "/api/demo/mill"))
			.status,
		422,
	);
	assert.equal((await post("owner", resolution)).status, 200);
	assert.equal((await post("owner", resolution)).status, 422);
	assert.equal(
		(await post("quality", { action: "reject", lot: "A", record: "recall" }))
			.status,
		200,
	);
	const final = await read();
	assert.equal(final.totals.sales, 2100);
	assert(recalledSales(final).some((row) => row.customer === "Second shop"));
	const pass = "sample owner password";
	const file = await backup(
		{ tenant: "demo", branch: "bakery", role: "owner", industry: "bakery" },
		final.events,
		pass,
	);
	assert.deepEqual((await recover(file, pass)).state.events, final.events);
});
