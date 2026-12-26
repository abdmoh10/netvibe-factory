import assert from "node:assert/strict";
import test from "node:test";
import { apply, type Command, type State, summary } from "../src/domain";
import { local } from "./local";

for (const [industry, product, size] of [
	["bakery", "bread", 6000],
	["mill", "flour", 25000],
	["mill", "bran", 10000],
	["dairy", "pasteurized", 500],
] as const) {
	test(`${product}: pack conversion, mismatch, overdraw and loose sale`, () => {
		const state: State = { lots: [], events: [] };
		const run = (command: Command) =>
			apply(
				{
					industry,
					tenant: "a",
					branch: "one",
					role: command.action === "sell" ? "sales" : "owner",
				},
				state,
				{ command, id: crypto.randomUUID(), actor: "demo", time: "2026-01-01" },
			);
		const expiry = "2099-01-01";
		run({
			action: "receive",
			lot: "raw",
			qty: 150000,
			cents: 4000,
			expiry,
			supplier: "A",
		});
		run({ action: "release", lot: "raw", record: "ok" });
		run({
			action: "make",
			lot: "out",
			source: "raw",
			used: 150000,
			qty: 100000,
			expiry,
			...(industry === "mill"
				? { bran: 40000 }
				: industry === "dairy"
					? { record: "process" }
					: {}),
		});
		const lot = product === "bran" ? "out-B" : "out";
		run({ action: "release", lot, record: "ok" });
		const def = { action: "pack" as const, product, size, packName: "Regular" };
		if (industry === "bakery") assert.throws(() => run({ ...def, size: 1500 }));
		run(def);
		assert.throws(() => run(def));
		const sale = {
			action: "sell" as const,
			lot,
			customer: "B",
			packName: "Regular",
			packs: 2,
			qty: 2 * size,
			cents: 500,
		};
		const stock = state.lots.find((l) => l.lot === lot);
		assert(stock);
		const before = stock.qty;
		assert.throws(() => run({ ...sale, qty: size }));
		assert.throws(() => run({ ...sale, packs: 1.5 }));
		assert.throws(() => run({ ...sale, packs: 1000, qty: 1000 * size }));
		assert.throws(() => run({ ...sale, packName: "unknown" }));
		if (product === "bran") {
			run({ action: "release", lot: "out", record: "ok" });
			assert.throws(() => run({ ...sale, lot: "out" }));
		}
		assert.equal(stock.qty, before);
		run(sale);
		run({ action: "sell", lot, customer: "C", qty: 1000, cents: 300 });
		assert.equal(stock.qty, before - size * 2 - 1000);
		assert.equal(summary(state).sales, 800);
	});
}
test("pack settings are branch-specific and owner managed", async () => {
	const db = local();
	const call = (role: string, path: string, write = false) =>
		db.request(`/api/${path}`, {
			headers: { Authorization: role },
			...(write
				? {
						method: "POST",
						body: JSON.stringify({
							id: crypto.randomUUID(),
							command: {
								action: "pack",
								packName: "Six",
								size: 6000,
								product: "bread",
							},
						}),
					}
				: {}),
		});
	assert.equal((await call("sales", "demo/bakery", true)).status, 403);
	assert.equal((await call("owner", "demo/mill", true)).status, 422);
	assert.equal((await call("owner", "demo/bakery", true)).status, 200);
	assert.match(await (await call("sales", "demo/bakery")).text(), /Six/);
	for (const [role, path] of [
		["owner", "demo/mill"],
		["other", "other/bakery"],
		["operator", "demo/bakery"],
	])
		assert.doesNotMatch(await (await call(role, path)).text(), /Six/);
});
