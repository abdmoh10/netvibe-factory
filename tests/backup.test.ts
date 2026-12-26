import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { restoreCopy } from "../checks/recovery";
import type { Scope } from "../src/access";
import { backup, recover } from "../src/backup";
import type { State } from "../src/domain";
import { local } from "./local";

test("historical reports stay private and separate from inventory and money", async () => {
	const db = local();
	const call = (uid: string, command?: object, path = "/api/demo/bakery") =>
		db.request(path, {
			headers: { Authorization: uid },
			...(command
				? {
						method: "POST",
						body: JSON.stringify({ command, id: crypto.randomUUID() }),
					}
				: {}),
		});
	const report = {
		action: "archive",
		kind: "pastReport",
		recordDate: "2024-06-30",
		details: "production summary",
		documentRef: "JUN-24",
		cents: 750000,
	};
	assert.equal((await call("sales", report)).status, 403);
	assert.equal(
		(await call("owner", { ...report, recordDate: "2099-01-01" })).status,
		422,
	);
	assert.equal((await call("owner", report)).status, 200);
	assert.equal(
		(await call("owner", { ...report, documentRef: "jun-24" })).status,
		422,
	);
	for (const [who, path] of [
		["owner", "/api/demo/mill"],
		["other", "/api/other/bakery"],
		["sales", "/api/demo/bakery"],
	])
		assert.doesNotMatch(
			await (await call(who, undefined, path)).text(),
			/JUN-24/,
		);
	const site = (await (await call("owner")).json()) as Scope &
		State & { totals: { net: number } };
	assert.equal(site.totals.net, 0);
	assert.equal(site.lots.length, 0);
	assert.equal(site.events.length, 1);
});
test("encrypted journal recovers into an isolated database and fails closed on damage or overwrite", async () => {
	const db = local();
	for (const command of [
		{
			action: "archive",
			kind: "pastSale",
			recordDate: "2024-03-01",
			documentRef: "Invoice-5",
			details: "private customer",
			cents: 500,
		},
		{
			action: "receive",
			supplier: "Farm",
			lot: "F2",
			qty: 1000,
			cents: 100,
			expiry: "2099-01-01",
		},
	]) {
		assert.equal(
			(
				await db.request("/api/demo/bakery", {
					headers: { Authorization: "owner" },
					method: "POST",
					body: JSON.stringify({ id: crypto.randomUUID(), command }),
				})
			).status,
			200,
		);
	}
	const site = (await (
		await db.request("/api/demo/bakery", {
			headers: { Authorization: "owner" },
		})
	).json()) as Scope & State;
	const pass = "synthetic test password";
	const encrypted = await backup(site, site.events, pass);
	assert(!new TextDecoder().decode(encrypted).includes("private customer"));
	await assert.rejects(recover(encrypted, "wrong test password"));
	const corrupt = encrypted.slice();
	corrupt[40] ^= 1;
	await assert.rejects(recover(corrupt, pass));
	const folder = mkdtempSync(join(tmpdir(), "factory-check-"));
	try {
		const path = join(folder, "recovered.sqlite");
		const result = await restoreCopy(encrypted, pass, path);
		assert.equal(result.lots, 1);
		assert.equal(result.totals.net, -100);
		await assert.rejects(restoreCopy(encrypted, pass, path), /EEXIST/);
		const copy = new DatabaseSync(path, { readOnly: true });
		try {
			assert.deepEqual(
				copy
					.prepare("SELECT payload FROM journal ORDER BY seq")
					.all()
					.map((r) => JSON.parse(String(r.payload))),
				site.events.map((e) => e.command),
			);
			assert.equal(copy.prepare("SELECT * FROM members").all().length, 0);
		} finally {
			copy.close();
		}
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});
