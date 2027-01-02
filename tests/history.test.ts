import assert from "node:assert/strict";
import test from "node:test";
import { backup, recover } from "../src/backup";
import type { State } from "../src/domain";
import {
	historyMatches,
	preview,
	summarizeHistory,
	template,
} from "../src/history";
import { local } from "./local";

const csv = [
	template,
	'2024-03-01,sale,S1,"Shop, Halaba",10.05',
	'2024-03-02,report,R2,"መረጃ\nMarch ""summary""",',
].join("\n");
test("CSV reads UTF-8, quoted multiline summaries and exact cents", () => {
	const p = preview(`\uFEFF${csv}`, "2025-01-01", []);
	assert.deepEqual(p.issues, []);
	assert.equal(p.records[0].cents, 1005);
	assert.equal(p.records[1].details, 'መረጃ\nMarch "summary"');
	assert(!("cents" in p.records[1]));
});
test("CSV reports all bad records and rejects oversized batches", () => {
	const p = preview(
		`${csv}\n2024-03-01,sale,s1,dupe,1\n2024-02-30,sale,S2,test,1\n2024-02-29,sale,S3,test,1.019\n2099-01-01,report,x,test,`,
		"2025-01-01",
		[],
	);
	assert.deepEqual(
		p.issues.map((i) => i.reason),
		["duplicate", "recordDate", "amount", "futureDate"],
	);
	assert.equal(
		preview(template + "\n2024-01-01,stock,a,x,".repeat(101), "2025-01-01", [])
			.issues[0].reason,
		"limit",
	);
	assert(preview("wrong,columns", "2025-01-01", []).issues.length);
});
test("import is owner scoped and atomic, replay safe, and included in recovery", async () => {
	const db = local();
	const path = "/api/demo/bakery";
	const post = (role: string, content: string, base = path) =>
		db.request(`${base}?import=history`, {
			method: "POST",
			headers: { Authorization: role },
			body: JSON.stringify({ csv: content }),
		});
	const read = async (base = path) =>
		(await (
			await db.request(base, { headers: { Authorization: "owner" } })
		).json()) as State & { totals: { net: number } };
	assert.equal((await post("sales", csv)).status, 403);
	assert.equal((await post("other", csv)).status, 403);
	assert.equal((await post("owner", `${csv}\ninvalid`)).status, 422);
	assert.equal((await read()).events.length, 0);
	const attempts = await Promise.all([post("owner", csv), post("owner", csv)]);
	assert.equal(attempts.filter((r) => r.ok).length, 1);
	assert.equal((await post("owner", csv)).status, 422);
	const v = await read();
	assert.equal(v.events.length, 2);
	assert.equal(v.totals.net, 0);
	assert.equal(v.lots.length, 0);
	assert.equal((await read("/api/demo/mill")).events.length, 0);
	const password = "synthetic password";
	const data = await backup(
		{ tenant: "demo", branch: "bakery", industry: "bakery", role: "owner" },
		v.events,
		password,
	);
	assert.deepEqual((await recover(data, password)).state.events, v.events);
});

test("history preview separates types and distinguishes zero from missing amounts", () => {
	const batch = preview(
		[
			csv,
			"2024-03-03,sale,S2,Second,0.10",
			"2024-03-04,sale,S3,Unknown,",
			"2024-03-05,expense,E1,Free,0",
		].join("\n"),
		"2025-01-01",
		[],
	);
	assert.deepEqual(batch.issues, []);
	assert.deepEqual(summarizeHistory(batch.records), [
		{ kind: "pastSale", count: 3, missing: 1, cents: 1015 },
		{ kind: "pastReport", count: 1, missing: 1, cents: 0 },
		{ kind: "pastExpense", count: 1, missing: 0, cents: 0 },
	]);
});
test("lost import acknowledgement requires every matching field", () => {
	const { records } = preview(csv, "2025-01-01", []);
	const events = records.map((command, i) => ({
		command,
		id: String(i),
		time: "2025-01-01",
		actor: "owner",
	}));
	assert(historyMatches(records, events));
	assert(!historyMatches(records, events.slice(1)));
	assert(!historyMatches(records, []));
	assert(!historyMatches([{ ...records[1], cents: 0 }], events));
	assert(!historyMatches([{ ...records[0], details: "changed" }], events));
});
