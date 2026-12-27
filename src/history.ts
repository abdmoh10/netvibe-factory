import Papa from "papaparse";
import { type Command, historicalTypes, type State, schema } from "./domain";
export const template = "date,type,reference,details,etb";
export const types: readonly string[] = [
	"sale",
	"purchase",
	"production",
	"expense",
	"stock",
	"report",
] as const;
type Archive = Extract<Command, { action: "archive" }>;
export type Preview = {
	records: Archive[];
	issues: { row: number; reason: string }[];
};
export function preview(
	csv: string,
	today: string,
	events: State["events"],
): Preview {
	const records: Archive[] = [];
	const issues: Preview["issues"] = [];
	const fail = (reason: string, row = 1) => ({
		records: [],
		issues: [{ row, reason }],
	});
	if (new TextEncoder().encode(csv).length > 65536) return fail("limit");
	const parsed = Papa.parse<string[]>(csv, {
		delimiter: ",",
		skipEmptyLines: true,
	});
	if (parsed.errors.length)
		return fail("format", (parsed.errors[0].row ?? 0) + 1);
	const [header, ...rows] = parsed.data;
	if (
		header?.length !== 5 ||
		header.map((s) => s.trim().toLowerCase()).join(",") !== template ||
		!rows.length
	)
		return fail("format");
	if (rows.length > 100) return fail("limit");
	const key = (a: Archive) =>
		JSON.stringify([a.kind, a.documentRef.toLowerCase()]);
	const seen = new Set(
		events.flatMap(({ command: c }) =>
			c.action === "archive" ? [key(c)] : [],
		),
	);
	for (const [index, values] of rows.entries()) {
		const row = index + 2;
		if (values.length !== 5) {
			issues.push({ row, reason: "format" });
			continue;
		}
		const [recordDate, type, documentRef, details, amount] = values.map((s) =>
			s.trim(),
		);
		const kind = historicalTypes[types.indexOf(type.toLowerCase())];
		if (!kind) {
			issues.push({ row, reason: "kind" });
			continue;
		}
		if (amount && !/^\d{1,12}(?:\.\d{1,2})?$/.test(amount)) {
			issues.push({ row, reason: "amount" });
			continue;
		}
		const [whole, fraction = ""] = amount.split(".");
		const result = schema.safeParse({
			action: "archive",
			recordDate,
			kind,
			documentRef,
			details,
			...(amount
				? { cents: Number(whole) * 100 + Number(fraction.padEnd(2, "0")) }
				: {}),
		});
		if (!result.success || result.data.action !== "archive") {
			issues.push({
				row,
				reason: result.error?.issues[0]?.path[0]?.toString() ?? "fields",
			});
			continue;
		}
		const item = result.data;
		if (item.recordDate > today) {
			issues.push({ row, reason: "futureDate" });
			continue;
		}
		if (seen.has(key(item))) {
			issues.push({ row, reason: "duplicate" });
			continue;
		}
		seen.add(key(item));
		records.push(item);
	}
	return { records, issues };
}

// The preview caps batches at 100 records and amounts at 10^13 cents.
export function summarizeHistory(records: Archive[]) {
	const groups = new Map<
		Archive["kind"],
		{ count: number; missing: number; cents: number }
	>();
	for (const item of records) {
		const group = groups.get(item.kind) ?? { count: 0, missing: 0, cents: 0 };
		group.count++;
		if (item.cents === undefined) group.missing++;
		else group.cents += item.cents;
		groups.set(item.kind, group);
	}
	return Array.from(groups, ([kind, group]) => ({ kind, ...group }));
}

// Compare the previewed fields only. No attachment download is needed.
export function historyMatches(records: Archive[], events: State["events"]) {
	const key = (c: Archive) =>
		JSON.stringify([c.kind, c.documentRef, c.recordDate, c.details, c.cents]);
	const missing = new Set(records.map(key));
	for (const { command } of events) {
		if (command.action === "archive") missing.delete(key(command));
	}
	return records.length > 0 && !missing.size;
}
