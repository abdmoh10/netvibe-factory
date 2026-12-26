import assert from "node:assert/strict";
import test from "node:test";
import {
	apply,
	type Command,
	recalledSales,
	type State,
	summary,
} from "../src/domain";

for (const industry of ["bakery", "mill", "dairy"] as const)
	test(`${industry} delivery through recall`, () => {
		const state: State = { lots: [], events: [] };
		const run = (command: Command, time = "2026-11-01") =>
			apply({ industry, tenant: "a", branch: "1", role: "owner" }, state, {
				command,
				id: crypto.randomUUID(),
				actor: "x",
				time,
			});
		const expiry = "2026-11-10";
		run({
			action: "receive",
			lot: "a",
			qty: 10000,
			cents: 500,
			supplier: "farm",
			expiry,
		});
		const batch: Command = {
			action: "make",
			lot: "b",
			source: "a",
			used: 9000,
			qty: 7000,
			expiry,
			...(industry === "mill"
				? { bran: 1500 }
				: industry === "dairy"
					? { record: "log 1" }
					: {}),
		};
		assert.throws(() => run(batch));
		run({ action: "release", lot: "a", record: "inspection" });
		if (industry === "dairy")
			assert.throws(() => run({ ...batch, record: undefined }));
		if (industry === "mill") assert.throws(() => run({ ...batch, bran: 3000 }));
		run(batch);
		assert.equal(state.lots[0].qty, 1000);
		if (industry === "mill") assert.equal(state.lots[2].qty, 1500);
		const sale: Command = {
			action: "sell",
			lot: "b",
			qty: 2000,
			cents: 800,
			customer: "shop",
		};
		assert.throws(() => run(sale));
		run({ action: "release", lot: "b", record: "passed" });
		assert.throws(() => run({ ...sale, qty: 8000 }));
		assert.throws(() => run(sale, expiry));
		run(sale);
		assert.equal(summary(state).net, 300);
		if (industry === "mill") {
			run({ action: "release", lot: "b-B", record: "checked" });
			run({ ...sale, lot: "b-B", qty: 1500, customer: "feed shop" });
		}
		assert.deepEqual(recalledSales(state), []);
		run({ action: "reject", lot: "a", record: "recall" });
		assert.throws(() => run(sale));
		assert.deepEqual(
			recalledSales(state).map((x) => [x.customer, x.qty, x.source]),
			industry === "mill"
				? [
						["shop", 2000, "a"],
						["feed shop", 1500, "a"],
					]
				: [["shop", 2000, "a"]],
		);
		assert(state.lots.every((l) => l.status === "rejected"));
	});
