import assert from "node:assert/strict";
import test from "node:test";
import { apply, type Command, type State } from "../src/domain";
import { foodReport } from "../src/foodMetrics";

function factory(industry: "bakery" | "dairy") {
	const state: State = { lots: [], events: [] };
	const site = {
		tenant: "sample",
		branch: "one",
		role: "owner",
		industry,
	} as const;
	const post = (command: Command, date = "2026-11-01") =>
		apply(site, state, {
			id: crypto.randomUUID(),
			actor: "owner",
			command,
			time: `${date}T10:00:00Z`,
		});
	const expiry = "2026-12-10";
	const release = (lot: string) =>
		post({ action: "release", lot, record: "sample inspection" });
	return { state, post, expiry, release };
}

test("bakery inputs, waste and sold material cost reconcile across periods", () => {
	const { state, post, expiry, release } = factory("bakery");
	post({
		action: "receive",
		lot: "F",
		supplier: "sample",
		expiry,
		qty: 10000,
		cents: 1001,
	});
	post({
		action: "receive",
		lot: "Y",
		supplier: "sample",
		expiry,
		qty: 1000,
		cents: 101,
		ingredient: "yeast",
	});
	release("F");
	release("Y");
	post({
		action: "make",
		lot: "B",
		source: "F",
		used: 10000,
		qty: 3000,
		extras: [{ source: "Y", used: 1000 }],
		waste: 500,
		expiry,
	});
	release("B");
	post({ action: "sell", lot: "B", customer: "sample", qty: 1000, cents: 900 });
	post(
		{ action: "sell", lot: "B", customer: "sample", qty: 1000, cents: 850 },
		"2026-11-02",
	);
	post({ action: "expense", note: "power", cents: 120 }, "2026-11-02");
	post(
		{
			action: "review",
			reason: "stock",
			original: {
				action: "sell",
				lot: "B",
				customer: "sample",
				qty: 1000,
				cents: 900,
			},
		},
		"2026-11-02",
	);
	post(
		{
			action: "archive",
			kind: "pastSale",
			recordDate: "2026-11-02",
			documentRef: "archive",
			details: "old",
			cents: 900,
		},
		"2026-11-02",
	);
	post(
		{ action: "sell", lot: "B", customer: "sample", qty: 1000, cents: 800 },
		"2026-11-03",
	);
	const first = foodReport("bakery", state, "2026-11-01", "2026-11-01");
	assert.deepEqual(first.inputs, [
		{ item: "flour", received: 10000, purchases: 1001, used: 10000 },
		{ item: "yeast", received: 1000, purchases: 101, used: 1000 },
	]);
	assert.deepEqual(
		[
			first.produced,
			first.sold,
			first.waste,
			first.wasteRecords,
			first.batchesMade,
			first.productionCost,
		],
		[3000, 1000, 500, 1, 1, 1102],
	);
	const next = foodReport("bakery", state, "2026-11-02", "2026-11-02");
	assert.deepEqual(
		[
			next.produced,
			next.sold,
			next.revenue,
			next.materialCost,
			next.expenses,
			next.estimated,
			next.cash.net,
		],
		[0, 1000, 850, 368, 120, 362, 730],
	);
	const all = foodReport("bakery", state, "2026-11-01", "2026-11-03");
	assert.equal(all.materialCost, 1102);
	assert.equal(all.estimated, 1328);
	assert.equal(all.cash.net, 1328);
	assert.equal(
		foodReport("bakery", state, "2026-11-04", "2026-11-04").materialCost,
		0,
	);
});

test("dairy measures volume difference and assigns sold costs in accepted order", () => {
	const { state, post, expiry, release } = factory("dairy");
	post({
		action: "receive",
		lot: "M",
		supplier: "sample",
		qty: 10000,
		cents: 5000,
		expiry,
	});
	release("M");
	post({
		action: "make",
		lot: "P",
		source: "M",
		used: 9000,
		qty: 8000,
		expiry,
		record: "sample record",
	});
	release("P");
	post(
		{ action: "sell", lot: "P", customer: "sample", qty: 5000, cents: 4000 },
		"2026-11-03",
	);
	post(
		{
			action: "sell",
			lot: "P",
			customer: "sample",
			qty: 3000,
			cents: 2600,
			recordedAt: "2026-11-02T20:59:59Z",
		},
		"2026-11-04",
	);
	const first = foodReport("dairy", state, "2026-11-01", "2026-11-01");
	assert.deepEqual(first.inputs, [
		{ item: "milk", received: 10000, used: 9000, purchases: 5000 },
	]);
	assert.deepEqual(
		[first.produced, first.productionCost, first.gap],
		[8000, 4500, 1000],
	);
	const day2 = foodReport("dairy", state, "2026-11-02", "2026-11-02");
	const day3 = foodReport("dairy", state, "2026-11-03", "2026-11-03");
	assert.equal(day2.materialCost + day3.materialCost, 4500);
	assert.deepEqual(
		[day2.sold, day2.materialCost, day3.sold, day3.materialCost],
		[3000, 1687, 5000, 2813],
	);
	assert.equal(
		foodReport("dairy", state, "2026-11-01", "2026-11-04").estimated,
		2100,
	);
});
