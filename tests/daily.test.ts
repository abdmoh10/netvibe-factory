import assert from "node:assert/strict";
import test from "node:test";
import { businessDay, summary, type State } from "../src/domain";

test("Addis midnight splits synced cash without changing audit time or lifetime totals", () => {
	const time = "2026-12-26T01:00:00Z";
	const before = "2026-12-25T20:59:59Z";
	const sale = {
		action: "sell" as const,
		recordedAt: before,
		lot: "B",
		customer: "Shop",
		qty: 1000,
		cents: 500,
	};
	const base = { time, actor: "clerk" };
	const events: State["events"] = [
		{ ...base, id: "1", command: sale },
		{
			...base,
			id: "2",
			command: {
				action: "expense",
				note: "Fuel",
				cents: 200,
				recordedAt: "2026-12-25T21:00:00Z",
			},
		},
		{
			...base,
			id: "3",
			command: {
				action: "receive",
				lot: "A",
				supplier: "Mill",
				qty: 1000,
				cents: 100,
				expiry: "2027-01-01",
			},
		},
		{
			...base,
			id: "4",
			command: { action: "review", reason: "stock", original: sale },
		},
	];
	assert.deepEqual(summary({ events }, "2026-12-25"), {
		sales: 500,
		costs: 0,
		net: 500,
	});
	assert.deepEqual(summary({ events }, "2026-12-26"), {
		sales: 0,
		costs: 300,
		net: -300,
	});
	assert.deepEqual(summary({ events }), { sales: 500, costs: 300, net: 200 });
	assert.equal(events[0].time, time);
	assert.equal(
		businessDay({
			time,
			command: { ...sale, recordedAt: "2027-01-01T00:00:00Z" },
		}),
		"2026-12-26",
	);
});
