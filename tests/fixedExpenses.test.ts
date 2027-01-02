import test from "node:test";
import assert from "node:assert/strict";
import { backup, recover } from "../src/backup";
import {
	apply,
	summary,
	fixedExpenses,
	type State,
	type Command,
} from "../src/domain";
import { millReport, previousMonth } from "../src/millMetrics";
const site = {
	industry: "mill",
	role: "owner",
	tenant: "demo",
	branch: "one",
} as const;
const salary = { action: "expense", note: "Salary", cents: 500000 } as const;
function setup() {
	const state: State = { lots: [], events: [] };
	function record(date: string, command: Command) {
		const id = crypto.randomUUID();
		apply(site, state, {
			id,
			command,
			time: date + "T09:00:00Z",
			actor: "demo",
		});
		return id;
	}
	return { state, record };
}
test("month-end salary keeps its anchor, prevents duplicates, and survives encrypted replay", async () => {
	const { state, record } = setup();
	const schedule = record("2028-01-31", { ...salary, frequency: "monthly" });
	const next = () => fixedExpenses(state.events).get(schedule)?.dueDate;
	assert.equal(next(), "2028-02-29");
	const payment = { ...salary, schedule, dueDate: "2028-02-29" };
	assert.throws(() => record("2028-02-28", payment));
	assert.throws(() => record("2028-02-29", { ...payment, cents: 1 }));
	assert.equal(millReport(state, "2028-02-01", "2028-02-29").operating, 500000);
	record("2028-02-29", payment);
	assert.throws(() => record("2028-02-29", payment), /duplicate/);
	assert.equal(next(), "2028-03-31");
	assert.equal(summary(state, "2028-02-29").net, -500000);
	assert.equal(
		millReport(state, "2028-02-01", "2028-02-29").estimated,
		-500000,
	);
	const pass = "synthetic demo expense";
	const restored = await recover(await backup(site, state.events, pass), pass);
	assert.equal(
		fixedExpenses(restored.state.events).get(schedule)?.dueDate,
		next(),
	);
});
test("one time, skip, late daily confirmation and stop only count actual payments", () => {
	const { state, record } = setup();
	record("2026-12-30", salary);
	assert.equal(fixedExpenses(state.events).size, 0);
	const schedule = record("2026-12-31", { ...salary, frequency: "daily" });
	record("2027-01-01", {
		action: "skipExpense",
		schedule,
		dueDate: "2027-01-01",
	});
	record("2027-01-03", { ...salary, schedule, dueDate: "2027-01-02" });
	record("2027-01-03", {
		action: "stopExpense",
		schedule,
		dueDate: "2027-01-03",
	});
	assert.equal(fixedExpenses(state.events).size, 0);
	assert.equal(summary(state, "2027-01-02").costs, 0);
	assert.equal(summary(state, "2027-01-03").costs, 500000);
	assert.throws(() =>
		record("2027-01-03", { ...salary, schedule, dueDate: "2027-01-03" }),
	);
	assert.throws(
		() =>
			apply({ ...site, role: "sales" }, state, {
				id: crypto.randomUUID(),
				actor: "sales",
				time: new Date().toISOString(),
				command: { ...salary, frequency: "daily" },
			}),
		/denied/,
	);
});
test("30,000 ETB monthly salary costs 1,000 a day while cash follows payday", () => {
	const { state, record } = setup();
	const pay = { ...salary, cents: 3000000 };
	const schedule = record("2026-04-25", { ...pay, frequency: "monthly" });
	const report = (from: string, to = from) => millReport(state, from, to);
	assert.equal(report("2026-04-01").estimated, -100000);
	assert.equal(report("2026-04-25").estimated, -100000);
	assert.equal(report("2026-04-01", "2026-04-15").monthly, 1500000);
	assert.equal(summary(state, "2026-04-01").costs, 0);
	assert.equal(summary(state, "2026-04-25").costs, 3000000);
	record("2026-06-02", { ...pay, schedule, dueDate: "2026-05-25" });
	assert.equal(summary(state, "2026-06-02").costs, 3000000);
	assert.equal(report("2026-06-02").operating, 100000);
	assert.equal(report("2026-04-01", "2026-05-31").operating, 6000000);
	record("2026-06-25", {
		action: "skipExpense",
		schedule,
		dueDate: "2026-06-25",
	});
	record("2026-06-26", {
		action: "stopExpense",
		schedule,
		dueDate: "2026-07-25",
	});
	assert.equal(report("2026-06-02", "2026-08-03").operating, 0);
	assert.equal(report("2026-04-16", "2026-06-02").operating, 4500000);
});
test("daily portions reconcile for 28, 29, 30 and 31 days with same-name one-time costs", () => {
	const { state, record } = setup();
	record("2027-02-20", { ...salary, frequency: "monthly" });
	record("2027-02-21", salary);
	for (const [month, count] of [
		["2027-02", 28],
		["2027-03", 31],
		["2027-04", 30],
		["2028-02", 29],
	] as const) {
		let sum = 0;
		for (let i = 1; i <= count; i++) {
			const day = month + "-" + String(i).padStart(2, "0");
			sum += millReport(state, day, day).monthly;
		}
		assert.equal(sum, salary.cents);
	}
	assert.deepEqual(millReport(state, "2027-02-01", "2027-02-28").expenses, [
		["Salary", 1000000],
	]);
});

test("previous month reconciles cash separately from accrued salary", () => {
	assert.deepEqual(previousMonth("2028-01-01"), { start: "2027-12-01", end: "2027-12-31" });
	const { start, end } = previousMonth("2028-03-31");
	assert.equal(end, "2028-02-29");
	const { record, state } = setup();
	const schedule = record("2028-01-31", { ...salary, frequency: "monthly" });
	record(start, { ...salary, cents: 120 });
	record(end, { ...salary, cents: 300 });
	record("2028-03-01", { ...salary, schedule, dueDate: end });
	const feb = millReport(state, start, end);
	assert.deepEqual(feb.cash, { sales: 0, costs: 420, net: -420 });
	assert.equal(feb.estimated, -500420);
	assert.equal(summary(state, end).net, -300);
	assert.equal(millReport(state, "2028-03-01", "2028-03-01").cash.net, -500000);
});
