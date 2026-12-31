import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import type { Scope } from "../src/access";
import {
	checkEnrollment,
	deviceExists,
	enroll,
	localShift,
	needsDeviceSync,
	reconcile,
	shift,
} from "../src/device";
import { local } from "./local";

test("offline restart, authorization, stale tabs, expiry and retry after lost acknowledgement", async (t) => {
	const api = local();
	const user = {
		uid: "owner",
		token: async () => "owner",
		logout: async () => {},
	};
	const s: Scope = {
		tenant: "demo",
		branch: "bakery",
		industry: "bakery",
		role: "owner",
	};
	const pass = "test only device phrase";
	const realFetch = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = realFetch;
	});
	let drop = true;
	globalThis.fetch = async (path, init) => {
		const res = await api.request(String(path), init);
		if (init?.method === "POST" && drop) {
			drop = false;
			throw Error("offline");
		}
		return res;
	};
	await enroll(user, s, pass);
	assert(await deviceExists());
	await assert.rejects(enroll(user, s, pass), /deviceChanged/);
	await assert.rejects(localShift("unrelated password"));
	const first = await localShift(pass);
	const stale = await localShift(pass);
	assert(!("events" in (await first.read())));
	await first.add({
		action: "receive",
		supplier: "local",
		lot: "LOT1",
		qty: 2000,
		cents: 300,
		expiry: "2099-01-01",
	});
	await assert.rejects(
		stale.add({ action: "expense", note: "test", cents: 100 }),
		/deviceChanged/,
	);
	const second = await localShift(pass);
	assert.equal((await second.read()).lots[0].qty, 2000);
	await assert.rejects(
		second.add({ action: "release", lot: "LOT1", record: "ok" }),
		/denied/,
	);
	await second.add({ action: "expense", note: "travel", cents: 100 });
	assert.equal(second.count(), 2);
	await assert.rejects(reconcile({ ...user, uid: "other" }, s, pass), /denied/);
	await assert.rejects(
		reconcile(user, { ...s, branch: "other" }, pass),
		/denied/,
	);
	await assert.rejects(
		reconcile(user, { ...s, role: "sales" }, pass),
		/denied/,
	);
	await assert.rejects(reconcile(user, s, pass, true), /pendingFirst/);
	const clock = Date.now;
	// Begin a valid expense, then expire the shift while encrypting it.
	const encrypt = crypto.subtle.encrypt.bind(crypto.subtle);
	const delayed = t.mock.method(
		crypto.subtle,
		"encrypt",
		async (...args: Parameters<typeof encrypt>) => {
			const cipher = await encrypt(...args);
			Date.now = () => second.expires;
			return cipher;
		},
	);
	try {
		await assert.rejects(
			second.add({ action: "expense", note: "late", cents: 100 }),
			/expiredDevice/,
		);
	} finally {
		delayed.mock.restore();
		Date.now = clock;
	}
	assert.equal(second.count(), 2);
	assert.equal((await localShift(pass)).count(), 2);
	try {
		Date.now = () => second.created + shift;
		await assert.rejects(localShift(pass), /expiredDevice/);
		await assert.rejects(second.read(), /expiredDevice/);
	} finally {
		Date.now = clock;
	}
	await assert.rejects(reconcile(user, s, pass), /offline/);
	assert.equal((await localShift(pass)).count(), 2);
	await reconcile(user, s, pass);
	assert.equal((await localShift(pass)).count(), 0);
	const saved = await api.request("/api/demo/bakery", {
		headers: { Authorization: "owner" },
	});
	assert.equal(
		((await saved.json()) as { events: unknown[] }).events.length,
		2,
	);
	await reconcile(user, s, pass, true);
	assert(!(await deviceExists()));
});

test("offline mill balances, holds and revoked sync retain pending records", async (t) => {
	const db = local();
	const user = {
		uid: "owner",
		token: async () => "owner",
		logout: async () => {},
	};
	const site: Scope = {
		tenant: "demo",
		branch: "mill",
		industry: "mill",
		role: "owner",
	};
	const password = "another synthetic phrase";
	const previous = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = previous;
	});
	let revoked = false;
	globalThis.fetch = async (path, init) =>
		revoked
			? Response.json({ error: "denied" }, { status: 403 })
			: db.request(String(path), init);
	const expiry = "2099-01-01";
	const path = "/api/demo/mill";
	for (const command of [
		{
			action: "receive",
			lot: "grain",
			supplier: "farm",
			qty: 50000,
			cents: 50000,
			expiry,
		},
		{ action: "release", lot: "grain", record: "ok" },
		{
			action: "make",
			source: "grain",
			lot: "first",
			used: 10000,
			qty: 7500,
			bran: 2000,
			expiry,
		},
		{ action: "release", lot: "first", record: "ok" },
		{ action: "pack", product: "flour", size: 2500, packName: "small" },
	]) {
		const res = await db.request(path, {
			method: "POST",
			headers: { Authorization: "owner" },
			body: JSON.stringify({ command, id: crypto.randomUUID() }),
		});
		assert(res.ok);
	}
	await enroll(user, site, password);
	assert.equal(await needsDeviceSync(user.uid, site), false);
	const localCopy = await localShift(password);
	await localCopy.add({
		action: "make",
		source: "grain",
		lot: "second",
		used: 20000,
		qty: 15000,
		bran: 4000,
		expiry,
	});
	const sale = {
		action: "sell" as const,
		lot: "first",
		qty: 5000,
		packName: "small",
		packs: 2,
		customer: "Market",
		cents: 20000,
	};
	await localCopy.add(sale);
	await assert.rejects(localCopy.add(sale), /stock/);
	await assert.rejects(localCopy.add({ ...sale, lot: "second" }), /stock/);

	const reopened = await localShift(password);
	assert.equal(reopened.count(), 2);
	assert(await needsDeviceSync(user.uid, site));
	assert(await needsDeviceSync("another-owner", site));
	assert.equal(await needsDeviceSync(user.uid, {...site, tenant:"other"}), false);
	assert.equal(await needsDeviceSync(user.uid, {...site, branch:"other"}), false);
	const sheet = await reopened.read();
	assert.equal(sheet.lots.find((l) => l.lot === "grain")?.qty, 20000);
	assert.equal(sheet.lots.find((l) => l.lot === "first")?.qty, 2500);
	assert.equal(sheet.lots.find((l) => l.lot === "second-B")?.status, "hold");
	await checkEnrollment("other", []);
	await checkEnrollment(user.uid, [site]);
	assert.equal((await localShift(password)).count(), 2);
	// Another tab suspends the device while the second write obtains its token.
	// The first command was accepted. Retrying must reuse its original ID.
	const send = globalThis.fetch;
	const posted: string[] = [];
	globalThis.fetch = async (url, init) => {
		if (init?.method === "POST") posted.push(JSON.parse(String(init.body)).id);
		return send(url, init);
	};
	const interrupted = {
		...user,
		token: async () => {
			if (posted.length === 1) await checkEnrollment(user.uid, []);
			return user.token();
		},
	};
	await assert.rejects(reconcile(interrupted, site, password), /deviceChanged/);
	assert.equal(posted.length, 1);
	assert(await needsDeviceSync(user.uid, site));
	await assert.rejects(localShift(password), /denied/);
	revoked = true;
	await assert.rejects(reconcile(user, site, password), /denied/);
	await assert.rejects(localShift(password), /denied/);
	await assert.rejects(reopened.read(), /deviceChanged/);
	assert(await needsDeviceSync(user.uid, site));
	revoked = false;
	const synced = await reconcile(user, site, password);
	assert.deepEqual(synced?.lots, sheet.lots);
	assert.equal(posted.length, 3);
	assert.equal(posted[0], posted[1]);
	assert.notEqual(posted[1], posted[2]);
	const ledger = await db.request(path, { headers: { Authorization: "owner" } });
	const { events } = await ledger.json() as { events: { id: string }[] };
	for (const id of new Set(posted))
		assert.equal(events.filter(event => event.id === id).length, 1);
	assert.equal(await needsDeviceSync(user.uid, site), false);
	await checkEnrollment(user.uid, [{ ...site, role: "store" }]);
	await assert.rejects(localShift(password), /denied/);
	const serve = globalThis.fetch;
	let reads = 0;
	globalThis.fetch = async (url, init) => {
		assert.equal(init?.method ?? "GET", "GET");
		reads++;
		return serve(url, init);
	};
	await reconcile(user, site, password);
	assert.equal(reads, 1, "empty renewal needs one authorized snapshot");
	assert.equal((await localShift(password)).count(), 0);
	await reconcile(user, site, password, true);
});
