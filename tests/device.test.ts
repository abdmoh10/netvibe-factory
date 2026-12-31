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
import { ledger as financialReport } from "../src/ledger";
import type { State } from "../src/domain";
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
	const shop = crypto.randomUUID();
	for (const command of [
		{
			action: "receive",
			lot: "grain",
			supplier: "farm",
			qty: 50000,
			cents: 47500,
			paidCents: 30000,
			expiry,
		},
		{ action: "destination", kind: "ownShop", name: "Outlet" },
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
			body: JSON.stringify({ command, id: command.action === "destination" ? shop : crypto.randomUUID() }),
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
		paidCents: 8000,
		funds: "mobile" as const,
	};
	// Mutating a rendered view must never lift a hold, inflate stock or
	// erase the shop and pack settings used by the next encrypted write.
	const view = await localCopy.read();
	const firstLot = view.lots.find(l => l.lot === "first");
	const heldLot = view.lots.find(l => l.lot === "second");
	assert(firstLot && heldLot);
	firstLot.qty = 90000;
	heldLot.status = firstLot.status;
	view.packOptions?.splice(0);
	view.destinations?.splice(0);
	const freshView = await localCopy.read();
	assert.equal(freshView.lots.find(l => l.lot === "first")?.qty, 7500);
	assert.equal(freshView.lots.find(l => l.lot === "second")?.status, "hold");
	assert(freshView.packOptions?.some(p => p.packName === "small"));
	assert(freshView.destinations?.some(d => d.id === shop));
	await assert.rejects(localCopy.add({ ...sale, lot: "second" }), /stock/);
	const saving = localCopy.add(sale);
	sale.paidCents = 1000;
	await saving;
	sale.cents = 12345;
	const preview = localCopy.pendingSales()[0].command;
	assert(preview.action === "sell");
	preview.paidCents = 0;
	await localCopy.add({action:"transfer",lot:"first",qty:1000,customer:"Outlet",destinationId:shop});
	await assert.rejects(localCopy.add(sale), /stock/);
	await assert.rejects(localCopy.add({ ...sale, lot: "second" }), /stock/);

	const reopened = await localShift(password);
	assert.equal(reopened.count(), 3);
	const pending = reopened.pendingSales()[0].command;
	assert(pending.action === "sell");
	assert.equal(pending.cents,20000);
	assert.equal(pending.paidCents,8000);
	assert(await needsDeviceSync(user.uid, site));
	assert(await needsDeviceSync("another-owner", site));
	assert.equal(await needsDeviceSync(user.uid, {...site, tenant:"other"}), false);
	assert.equal(await needsDeviceSync(user.uid, {...site, branch:"other"}), false);
	const sheet = await reopened.read();
	assert.equal(sheet.lots.find((l) => l.lot === "grain")?.qty, 20000);
	assert.equal(sheet.lots.find((l) => l.lot === "first")?.qty, 1500);
	assert.equal(sheet.lots.find((l) => l.lot === "second-B")?.status, "hold");
	await checkEnrollment("other", []);
	await checkEnrollment(user.uid, [site]);
	assert.equal((await localShift(password)).count(), 3);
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
	assert.equal(posted.length, 4);
	assert.equal(new Set(posted).size, 3);
	assert.equal(posted[0], posted[1]);
	assert.notEqual(posted[1], posted[2]);
	const ledger = await db.request(path, { headers: { Authorization: "owner" } });
	const { events } = await ledger.json() as State;
	// 47,500 purchase less 5,000 sold leaves 42,500 in three stock accounts.
	const report = financialReport(site, events, new Date(Date.now()-86400000).toISOString().slice(0,10), new Date(Date.now()+86400000).toISOString().slice(0,10));
	assert.equal(report.reconciled, true);
	assert.equal(report.debits, report.credits);
	const {wheat,goods,shop:outlet,revenue,cost,cash,mobile,receivable,payable} = report.trial;
	assert.deepEqual([wheat.closing,goods.closing,outlet.closing],[19000,22500,1000]);
	assert.deepEqual([revenue.credit,cost.debit,report.result],[20000,5000,15000]);
	assert.deepEqual([cash.closing,mobile.closing,report.netCash],[-30000,8000,-22000]);
	assert.deepEqual([receivable.closing,payable.closing],[12000,-17500]);
	assert.equal(report.assets,32500);
	assert.equal(report.assets,report.liabilities+report.earnings);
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
