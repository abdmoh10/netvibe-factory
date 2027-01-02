import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import {queue} from "../src/queue";
import {local} from "./local";

const site={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
const user={uid:"owner",token:async()=>"owner",logout:async()=>{}};
const path="/api/demo/mill";
const expense={action:"expense",note:"Fuel",cents:500} as const;

test("inspect a partial mill retry without posting, duplicating or losing a different expense",async t=>{
 const app=local();
 const previous=globalThis.fetch;
 t.after(()=>{globalThis.fetch=previous;});
 globalThis.fetch=async(url,init)=>app.request(String(url),init);
 const q=queue(user,site);
 const id=await q.add(expense);
 const pending=await q.add({...expense,note:"Power"});
 const count=async()=>((await (await app.request(path,{headers:{Authorization:"owner"}})).json()) as {events:unknown[]}).events.length;
 assert.equal((await q.checkRetry(id)).status,"missing");
 assert.equal(await count(),0);
 const post=(url:string,actor:string,body:unknown)=>app.request(url,{
  method:"POST",headers:{Authorization:actor},body:JSON.stringify(body)
 });
 assert.equal((await post(path,"owner",{checkId:id,command:expense})).status,400);
 assert.equal((await post(path,"owner",{id,command:expense})).status,200);
 assert.equal((await q.checkRetry(id)).status,"saved");
 assert.equal((await q.checkRetry(pending)).status,"missing");
 assert.equal((await post(path+"?inspect=retry","owner",{checkId:id,command:{...expense,cents:501}})).status,409);
 assert.equal((await post(path+"?inspect=retry","store",{checkId:id,command:expense})).status,409);
 assert.equal((await post("/api/other/bakery?inspect=retry","owner",{checkId:id,command:expense})).status,403);
 assert.equal(await count(),1);
 assert.equal((await q.list()).length,2);
 await q.discard(id);
 assert.deepEqual((await q.list()).map(e=>e.id),[pending]);
 await q.sync();
 assert.equal(await count(),2);
});

test("wrong branch, missing receipt or stale dispatch leaves the local reservation untouched",async t=>{
 const previous=globalThis.fetch;
 t.after(()=>{globalThis.fetch=previous;});
 const q=queue({...user,uid:"sales"},{...site,role:"sales"});
 const id=await q.add({action:"sell",lot:"F",qty:1000,customer:"Demo",cents:100});
 const snapshot={...site,role:"sales",lots:[],confirmedSales:[id],retryCheck:{id,status:"saved"}};
 for(const bad of [{branch:"different"},{retryCheck:undefined},{retryCheck:{id:"other",status:"saved"}},{confirmedSales:[]}]){
  globalThis.fetch=async()=>Response.json({...snapshot,...bad});
  await assert.rejects(q.checkRetry(id),/retry/);
  assert.equal((await q.list()).length,1);
 }
 globalThis.fetch=async()=>Response.json(snapshot);
 assert.equal((await q.checkRetry(id)).status,"saved");
});
