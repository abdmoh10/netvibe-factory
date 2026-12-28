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
	const destinationId=crypto.randomUUID();
 const wholesaleId=crypto.randomUUID();
 for(const [id,kind,name] of [[destinationId,"ownShop","Outlet"],[wholesaleId,"wholesaler","Wholesale"]]){
 assert.equal((await api.request(path,{method:"POST",headers:{Authorization:"owner"},body:JSON.stringify({id,command:{action:"destination",kind,name,tin:"private",...(kind==="wholesaler"?{limitCents:1000}:{})}})})).status,200);
 }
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
	assert.deepEqual((await first.read()).destinations,[{id:destinationId,kind:"ownShop",name:"Outlet"},{id:wholesaleId,kind:"wholesaler",name:"Wholesale",availableCents:1000}]);
 await assert.rejects(first.add({...command,destinationId:wholesaleId,customer:"Wholesale"}),/creditLimit/);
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
 const transfer={action:"transfer",destinationId,lot:"F",qty:15000,customer:"Outlet"} as const;
 await assert.rejects(second.add({...transfer,customer:"Wrong"}));
 const note=await second.add(transfer);
 const partial={action:"sell",destinationId:wholesaleId,customer:"Wholesale",lot:"F",qty:8000,cents:1500,paidCents:900} as const;
 await second.add(partial);
 const last={...partial,qty:2000,cents:500,paidCents:100};
 await assert.rejects(second.add({...last,paidCents:99}),/creditLimit/);
 await second.add(last);
 // Another terminal uses some credit before reconciliation.
 const concurrent={...last,qty:1000,paidCents:300};
 assert.equal((await api.request(path,{method:"POST",headers:{Authorization:"owner"},body:JSON.stringify({id:crypto.randomUUID(),command:concurrent})})).status,200);
 const reopened=await localShift(pass);
 assert.equal(reopened.pendingSales()[1].id,note);
 assert.equal((await reopened.read()).lots.find(l=>l.lot==="F")?.qty,0);
 await assert.rejects(reopened.add(transfer));
	await assert.rejects(reconcile(user, scope, pass));
	assert.equal((await localShift(pass)).pendingSales()[0].id, copy.id);
	await assert.rejects(reconcile(user, scope, pass), /retry/);
	assert.equal((await localShift(pass)).pendingSales()[0].id, copy.id);
	assert.equal((await reconcile(user, scope, pass))?.reviews,1);
	const fresh = await localShift(pass);
	assert.equal(fresh.pendingSales().length, 0);
	assert(!("ownSales" in (await fresh.read())));
	const server = (await (
		await api.request(path, { headers: { Authorization: "owner" } })
	).json()) as State;
	const receipts=saleCopies(server);
 assert.equal(receipts.length,4);
 assert.deepEqual(receipts[2],copy);
 assert.equal(receipts[1].id,note);
 assert.equal(receipts[1].transfer?.destinationId,destinationId);
 assert.equal(receipts[1].total,0);
 assert.equal(receipts[0].paid,900);
 assert.equal(receipts[0].due,600);
 assert.equal((await fresh.read()).destinations?.[1]?.availableCents,200);
 assert.equal(server.events.filter(e=>e.command.action==="review"&&e.command.reason==="creditLimit").length,1);
	assert.equal(server.lots.find((l) => l.lot === "F")?.qty, 1000);
});
