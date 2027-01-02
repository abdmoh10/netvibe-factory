import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import Dexie from "dexie";
import { queue } from "../src/queue";

test("legacy retries migrate atomically, preserve order and reject altered encrypted entries", async () => {
	const name = "netvibe-factory-v1";
	const old = new Dexie(name);
	old.version(1).stores({ pending: "id,key" });
	const site = {
		tenant: "t",
		branch: "b",
		role: "owner",
		industry: "mill",
	} as const;
	const user = { uid: "u", token: async () => "demo", logout: async () => {} };
	const key = JSON.stringify(["u", "t", "b", "owner", "mill"]);
	const command = {
		action: "expense",
		note: "private fuel",
		cents: 400,
	} as const;
	const legacy = { id: crypto.randomUUID(), key, order: 1, command };
	await old.table("pending").add(legacy);
	old.close();
	const q = queue(user, site);
	assert.deepEqual(await q.list(), [legacy]);
	await q.add(command);
	const db = new Dexie(name);
	await db.open();
	try {
		const table = db.table("pending");
		const rows = await table.where({ key }).sortBy("order");
		assert.equal(rows.length, 2);
		assert.equal((await db.table("secrets").get(key)).extractable, false);
		for (const row of rows) {
			assert(!("command" in row));
			assert(row.cipher.byteLength > 16);
		}
		assert.notDeepEqual(rows[0].iv, rows[1].iv);
		await table.update(legacy.id, { cipher: rows[1].cipher, iv: rows[1].iv });
		await assert.rejects(q.sync(), /retryLocked/);
		assert.equal(await table.count(), 2);
		await table.put(rows[0]);
		assert.equal((await queue(user, site).list()).length, 2);
		await db.table("secrets").delete(key);
		await assert.rejects(q.add(command), /retryLocked/);
		assert.equal(await table.count(), 2);
	} finally {
		db.close();
	}
});
