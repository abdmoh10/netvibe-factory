import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {local} from "./local";
import {enroll,localShift,reconcile} from "../src/device";
import {queue} from "../src/queue";
import {millScenario} from "../src/millScenario";
import {ledger} from "../src/ledger";
import type {State} from "../src/domain";

for(const prepared of [true,false]){
 test("mill dispatch survives lost reply and stale stock after reconnect: "+(prepared?"prepared shift":"signed-in queue"),async t=>{
  const api=local();
  const path="/api/demo/mill";
  const site={tenant:"demo",branch:"mill",industry:"mill",role:"sales"} as const;
  const user={uid:"sales",token:async()=>"sales",logout:async()=>{}};
  const password="synthetic shift phrase";
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;});
  let drop=true,stale=true;
  const posted:string[]=[];
  const read=(role:string)=>api.request(path,{headers:{Authorization:role}});
  let old="";
  globalThis.fetch=async(url,init)=>{
   const response=await api.request(String(url),init);
   if(init?.method==="POST"){
    assert.equal(response.status,200);
    posted.push(JSON.parse(String(init.body)).id);
    if(drop){drop=false;throw Error("offline");}
   }else if(stale&&posted.length)return new Response(old,{headers:{"Content-Type":"application/json"}});
   return response;
  };
  const q=queue(user,site);
  await millScenario(async(role,command)=>{
   if(command.action==="sell"){
    old=await (await read("sales")).text();
    if(prepared)await enroll(user,site,password);
    const id=prepared?await (await localShift(password)).add(command):await q.add(command);
    const sync=()=>prepared?reconcile(user,site,password):q.sync();
    const count=async()=>prepared?(await localShift(password)).count():(await q.list()).length;
    await assert.rejects(sync());
    assert.equal(await count(),1);
    await assert.rejects(sync(),/retry/);
    assert.equal(await count(),1);
    stale=false;
    await sync();
    assert.deepEqual(posted,[id,id,id]);
    assert.equal(await count(),0);
    if(prepared)await reconcile(user,site,password,true);
    return id;
   }
   const id=crypto.randomUUID();
   const response=await api.request(path,{method:"POST",headers:{Authorization:role},body:JSON.stringify({id,command})});
   assert.equal(response.status,200,command.action+" "+await response.text());
   return id;
  });
  const state=await (await read("owner")).json() as State;
  assert.equal(state.events.filter(e=>e.command.action==="sell").length,1);
  const report=ledger({...site,role:"owner"},state.events,"2020-01-01","2099-01-01");
  assert.equal(report.reconciled,true);
  assert.equal(report.result,2700);
  assert.equal(report.trial.receivable.closing,2200);
  assert.equal(report.trial.shop.closing,1200);
  assert.equal(report.flow.closing,19500);
 });
}
