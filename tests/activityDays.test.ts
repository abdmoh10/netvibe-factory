import assert from "node:assert/strict";
import test from "node:test";
import { groupDays } from "../src/ActivityDays";
import type { State } from "../src/domain";

test("Activity groups late sync by Addis date without changing the journal", () => {
	const sale = (
		id: string,
		time: string,
		recordedAt?: string,
	): State["events"][number] => ({
		id,
		time,
		actor: "demo",
		command: {
			action: "sell",
			lot: "F",
			customer: "Demo",
			qty: 1000,
			cents: 100,
			recordedAt,
		},
	});
	const events = [
		sale("one", "2026-12-27T20:59:59Z"),
		sale("two", "2026-12-27T21:00:00Z"),
		sale("late", "2026-12-29T12:00:00Z", "2026-12-27T20:00:00Z"),
	];
	assert.deepEqual(
		groupDays(events).map(([date, rows]) => [date, rows.map((e) => e.id)]),
		[
			["2026-12-28", ["two"]],
			["2026-12-27", ["late", "one"]],
		],
	);
	assert.equal(events[0].id, "one");
	assert.deepEqual(groupDays([]), []);
});
