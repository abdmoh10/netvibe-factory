import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import { local } from "./local";
import { enroll, localShift, reconcile } from "../src/device";
import { saleCopies } from "../src/millMetrics";
import type { State } from "../src/domain";

test("mill bag sale keeps its receipt ID across unlock and lost sync response", async (t) => {
	const api = local();
	const path = "/api/demo/mill";
	const expiry = "2099-02-01";
	for (const command of [
		{
			action: "receive",
			supplier: "Farm",
			lot: "W",
			qty: 100000,
			cents: 1000,
			expiry,
		},
		{ action: "release", lot: "W", record: "ok" },
		{
			action: "make",
			source: "W",
			lot: "F",
			used: 100000,
			qty: 75000,
			bran: 20000,
			expiry,
		},
		{ action: "release", lot: "F", record: "ok" },
		{ action: "pack", product: "flour", packName: "Bag", size: 25000 },
	])
		assert.equal(
			(
				await api.request(path, {
					method: "POST",
					headers: { Authorization: "owner" },
					body: JSON.stringify({ id: crypto.randomUUID(), command }),
				})
			).status,
			200,
		);
	const user = {
		uid: "sales",
		token: async () => "sales",
		logout: async () => {},
	};
	const scope = {
		tenant: "demo",
		branch: "mill",
		role: "sales",
		industry: "mill",
	} as const;
	const pass = "synthetic mill password";
	const original = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = original;
	});
	let drop = true;
	let mismatch = true;
	globalThis.fetch = async (url, init) => {
		const res = await api.request(String(url), init);
		if (drop && init?.method === "POST") {
			drop = false;
			throw Error("offline");
		}
		if (mismatch && init?.method === "POST") {
			mismatch = false;
			return Response.json({ ok: true, id: crypto.randomUUID(), review: false });
		}
		return res;
	};
	await enroll(user, scope, pass);
	const first = await localShift(pass);
	const command = {
		action: "sell",
		customer: "Demo",
		lot: "F",
		packName: "Bag",
		packs: 2,
		qty: 50000,
		cents: 12500,
		paidCents: 5000,
	} as const;
	const saved = await first.add(command);
	await assert.rejects(first.add(command));
	const second = await localShift(pass);
	const events = second.pendingSales();
	assert.equal(events.length, 1);
	const { lots } = await second.read();
	const [copy] = saleCopies({ events, lots });
	assert.equal(copy.id, saved);
	assert.equal(copy.paid, 5000);
	assert.equal(copy.due, 7500);
	assert.equal(copy.packs, 2);
	assert.equal(lots.find((l) => l.lot === "F")?.qty, 25000);
	await assert.rejects(reconcile(user, scope, pass));
	assert.equal((await localShift(pass)).pendingSales()[0].id, copy.id);
	await assert.rejects(reconcile(user, scope, pass), /retry/);
	assert.equal((await localShift(pass)).pendingSales()[0].id, copy.id);
	await reconcile(user, scope, pass);
	const fresh = await localShift(pass);
	assert.equal(fresh.pendingSales().length, 0);
	assert(!("ownSales" in (await fresh.read())));
	const server = (await (
		await api.request(path, { headers: { Authorization: "owner" } })
	).json()) as State;
	assert.deepEqual(saleCopies(server), [copy]);
	assert.equal(server.lots.find((l) => l.lot === "F")?.qty, 25000);
});
