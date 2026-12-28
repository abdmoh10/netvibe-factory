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
import { millReport } from "../src/millMetrics";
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
	assert.equal(millReport(state, "2028-02-01", "2028-02-29").operating, 0);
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
