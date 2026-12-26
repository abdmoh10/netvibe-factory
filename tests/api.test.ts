import test from "node:test";
import assert from "node:assert/strict";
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
