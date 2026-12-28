import { saleCopies } from "../src/millMetrics";
import test from "node:test";
import assert from "node:assert/strict";
import {
	apply,
	balances,
	summary,
	type Command,
	type State,
} from "../src/domain";
import {
	creditStatements,
	matchesStatement,
	millReport,
	millStock,
} from "../src/millMetrics";
import { backup, recover } from "../src/backup";

test("mill supplier and customer credit, settlement, margin and encrypted recovery", async () => {
	const site = {
		tenant: "demo",
		branch: "mill",
		industry: "mill",
		role: "owner",
	} as const;
	const state: State = { lots: [], events: [] };
	const time = "2026-12-27T10:00:00Z",
		expiry = "2027-03-01";
	const run = (command: Command, when = time) => {
		const id = crypto.randomUUID();
		apply(site, state, { id, actor: "owner", time: when, command });
		return id;
	};
	const purchase = {
		action: "receive",
		lot: "W",
		supplier: "Farm",
		qty: 100000,
		cents: 50000,
		paidCents: 10000,
		expiry,
	} as const;
	assert.throws(() => run({ ...purchase, paidCents: 50001 }), /fields/);
	assert.throws(
		() =>
			apply({ ...site, industry: "bakery" }, state, {
				command: purchase,
				time,
				id: "x",
				actor: "x",
			}),
		/denied/,
	);
	const invoice = run(purchase);
	run({ action: "release", lot: "W", record: "ok" });
	run({
		action: "make",
		source: "W",
		used: 100000,
		qty: 75000,
		bran: 20000,
		lot: "F",
		expiry,
	});
	assert.equal(millStock(state.lots, "2026-12-27")[1].held, 75000);
	for (const lot of ["F", "F-B"]) run({ action: "release", lot, record: "ok" });
	run({ action: "pack", product: "flour", packName: "Bag", size: 25000 });
	assert.equal(millStock(state.lots, "2026-12-27")[1].available, 75000);
	assert.equal(millStock(state.lots, expiry)[1].expired, 75000);
	const sale = {
		action: "sell",
		customer: "Shop",
		lot: "F",
		qty: 75000,
		packName: "Bag",
		packs: 3,
		cents: 60000,
		paidCents: 0,
	} as const;
	assert.throws(
		() =>
			apply({ ...site, role: "sales" }, state, {
				command: sale,
				time,
				id: "x",
				actor: "x",
			}),
		/denied/,
	);
	const customer = run(sale);
	const report = () => millReport(state, "2026-12-27", "2026-12-27");
	assert.equal(report().runs[0].margin, null);
	assert.equal(report().wheatCost, 39474);
	assert.equal(report().estimated, 20526);
	run({
		action: "sell",
		lot: "F-B",
		customer: "Feed",
		qty: 20000,
		cents: 8000,
	});
	assert.equal(report().runs[0].margin, 18000);
	assert.equal(summary(state).net, -2000);
	const pay = {
		action: "settle",
		direction: "out",
		before: 40000,
		cents: 15000,
		reference: "R1",
		invoice,
	} as const;
	assert.throws(() => run({ ...pay, direction: "in" }), /fields/);
	assert.throws(() => run({ ...pay, cents: 40001 }), /fields/);
	run(pay);
	assert.throws(() => run({ ...pay, reference: "R2" }), /fields/);
	assert.throws(
		() => run({ ...pay, before: 25000, reference: "r1" }),
		/duplicate/,
	);
	run(
		{
			...pay,
			invoice: customer,
			before: 60000,
			direction: "in",
			cents: 60000,
			reference: "R2",
		},
		"2026-12-28T08:00:00Z",
	);
	assert.equal(summary(state, "2026-12-28").net, 60000);
	assert.equal(summary(state).net, 43000);
	assert.equal(report().wheatCost, 50000);
	run(
		{ action: "expense", note: "Power", cents: 1250 },
		"2026-12-28T09:00:00Z",
	);
	run({ action: "expense", note: "Power", cents: 750 }, "2026-12-28T10:00:00Z");
	const next = millReport(state, "2026-12-28", "2026-12-28");
	assert.equal(next.estimated, -2000);
	assert.deepEqual(next.expenses, [["Power", 2000]]);
	assert.equal(millReport(state, "2026-12-27", "2026-12-28").estimated, 16000);
	const pass = "synthetic passphrase";
	const restored = (await recover(await backup(site, state.events, pass), pass))
		.state;
	const open = balances(restored.events);
	const [cash, credit] = saleCopies(restored);
	assert.deepEqual([cash.item, cash.paid, cash.due], ["bran", 8000, 0]);
	assert.deepEqual(
		[credit.id, credit.item, credit.packs, credit.qty, credit.paid, credit.due],
		[customer, "flour", 3, 75000, 0, 60000],
	);
	assert.equal(open.size, 1);
	assert.equal(open.get(invoice)?.due, 25000);

	const statements = creditStatements(restored.events);
	assert.equal(statements.length, 2);
	const supplier = statements.find((r) => matchesStatement(r, " r1 "));
	assert.equal(supplier?.initial, 10000);
	assert.equal(supplier?.due, open.get(invoice)?.due);
	assert.equal(supplier?.payments[0].remaining, 25000);
	const closed = statements.find((r) => matchesStatement(r, "R2"));
	assert.equal(closed?.id, customer);
	assert.equal(closed?.due, 0);
	assert.equal(closed?.payments[0].date, "2026-12-28");
	assert.equal(
		statements.some((r) => matchesStatement(r, "missing")),
		false,
	);
});
