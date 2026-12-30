import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import type { Scope } from "../src/access";
import { queue } from "../src/queue";
import { reservedLots } from "../src/reservations";

test("offline sales stay ordered and isolated through partial replay and reconnect", async () => {
	const site: Scope = {
		tenant: "t",
		branch: "b",
		role: "sales",
		industry: "bakery",
	};
	const user = {
		uid: "user",
		token: async () => "test",
		logout: async () => {},
	};
	const q = queue(user, site);
	const sale = {
		action: "sell" as const,
		lot: "a",
		qty: 1000,
		customer: "one",
		cents: 100,
	};
	await q.add(sale);
	await q.add({ ...sale, customer: "two" });
	assert.equal(
		(await queue({ ...user, uid: "someone" }, site).list()).length,
		0,
	);
	assert.equal(
		(await queue(user, { ...site, branch: "other" }).list()).length,
		0,
	);
	const entries = await q.list();
	const [lot] = reservedLots(
		[
			{
				lot: "a",
				item: "bread",
				raw: false,
				status: "released",
				qty: 3000,
				unit: "pcs",
				expiry: "2099-01-01",
			},
		],
		entries,
	);
	assert.equal(lot.qty, 1000);
	assert.equal(
		reservedLots([{ ...lot, qty: 2000 }], entries, [entries[0].id])[0].qty,
		1000,
	);
	const confirmed = new Set<string>();
	let offline = true;
	let invalid = "";

	globalThis.fetch = async (_, init) => {
		if (init?.body) {
			const { command, id } = JSON.parse(String(init.body));
			if (offline && command.customer === "two") throw Error("offline");
			confirmed.add(id);
			if (invalid === "missing") return Response.json({ ok: true });
			if (invalid === "wrong") return Response.json({ ok: true, id: "other", review: false });
			if (invalid === "negative") return Response.json({ ok: false, id, review: false });
			return Response.json({ ok: true, id, review: false });
		}
		return Response.json({ ok: true });
	};
	await assert.rejects(q.sync());
	assert.deepEqual([...confirmed], [entries[0].id]);
	assert.equal((await q.list()).length, 2);
	offline = false;
	for (invalid of ["missing", "wrong", "negative"]) {
		await assert.rejects(q.sync(), /retry/);
		assert.deepEqual(await q.list(), entries);
	}
	invalid = "";
	await q.sync();
	assert.deepEqual(
		[...confirmed],
		entries.map((e) => e.id),
	);
	assert.equal((await q.list()).length, 0);
});

test("mill tabs preserve reservations when another tab changes the queue during reconnect",async()=>{
 const scope:Scope={tenant:"mill",branch:"north",role:"sales",industry:"mill"};
 const user={uid:"clerk",token:async()=>"test",logout:async()=>{}};
 const a=queue(user,scope);
 const b=queue(user,scope);
 const sale={action:"sell",lot:"flour",qty:1000,customer:"Demo",cents:4500} as const;
 const first=await a.add(sale);
 const second=await a.add(sale);
 const sent:string[]=[];
 const original=globalThis.fetch;
 let phase="discard";
 try{
  globalThis.fetch=async(_,init)=>{
   if(init?.body){
    const {id,checkId}=JSON.parse(String(init.body));
    if(checkId){
     await b.discard(checkId);
     return Response.json({...scope,lots:[],retryCheck:{id:checkId,status:"missing"}});
    }
    sent.push(id);
    if(phase==="discard")await b.discard(second);
    return Response.json({ok:true,id,review:false});
   }
   if(phase==="append")await b.add(sale);
   if(phase==="race"){
    phase="winning";
    await b.sync();
   }
   return Response.json({...scope,lots:[],confirmedSales:[...new Set(sent)]});
  };
  await assert.rejects(a.sync(),/deviceChanged/);
  assert.deepEqual(sent,[first]);
  phase="append";
  await assert.rejects(a.sync(),/deviceChanged/);
  const pending=await b.list();
  assert.equal(pending.length,2);
  assert.equal(pending[0].id,first);
  phase="race";
  await assert.rejects(a.sync(),/deviceChanged/);
  assert.deepEqual(await a.list(),[]);
  assert.deepEqual([...new Set(sent)],pending.map(row=>row.id));
  const check=await a.add(sale);
  await assert.rejects(a.checkRetry(check),/deviceChanged/);
 }finally{globalThis.fetch=original;}
});
