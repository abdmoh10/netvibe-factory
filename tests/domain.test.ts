import { millReport } from "../src/millMetrics";
import assert from "node:assert/strict";
import test from "node:test";
import {
	apply,
	batches,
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
			const report = millReport(state, "2026-11-01", "2026-11-01");
			assert.deepEqual(report.products, {
				flour: { made: 7000, sold: 2000, revenue: 800 },
				bran: { made: 1500, sold: 1500, revenue: 800 },
			});
			assert.equal(report.gap, 500);
			assert.equal(report.used, 9000);
			assert.equal(report.received, 10000);
			assert.equal(
				millReport(state, "2026-11-02", "2026-11-02").runs.length,
				0,
			);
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
test("extra ingredients are atomic, costed and traceable", () => {
	const state: State = { lots: [], events: [] };
	const run = (command: Command) =>
		apply(
			{ industry: "bakery", tenant: "a", branch: "b", role: "owner" },
			state,
			{ command, time: "2026-01-01", actor: "a", id: crypto.randomUUID() },
		);
	const expiry = "2027-01-01";
	for (const ingredient of ["flour", "yeast"] as const) {
		run({
			action: "receive",
			ingredient,
			lot: ingredient,
			supplier: "farm",
			qty: 1000,
			cents: 500,
			expiry,
		});
		run({ action: "release", lot: ingredient, record: "ok" });
	}
	const make = {
		action: "make" as const,
		source: "flour",
		used: 500,
		qty: 3000,
		lot: "bread",
		expiry,
		waste: 10,
		extras: [{ source: "yeast", used: 20 }],
	};
	assert.throws(() =>
		run({ ...make, extras: [{ source: "yeast", used: 1001 }] }),
	);
	assert.throws(() => run({ ...make, waste: 521 }));
	assert.equal(state.lots[0].qty, 1000);
	run(make);
	assert.equal(state.lots[1].qty, 980);
	assert.equal(batches(state.events)[0].cost, 260);
	run({ action: "release", lot: "bread", record: "ok" });
	run({
		action: "sell",
		lot: "bread",
		qty: 1000,
		cents: 300,
		customer: "cafe",
	});
	run({ action: "reject", lot: "yeast", record: "recall" });
	assert.equal(recalledSales(state)[0].customer, "cafe");
});
