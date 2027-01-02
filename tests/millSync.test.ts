import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import {millSync,queue} from "../src/queue";
import {enroll,localShift,reconcile} from "../src/device";
import {local} from "./local";

const site={tenant:"demo",industry:"mill",branch:"mill",role:"owner"} as const;
const user={uid:"owner",token:async()=>"owner",logout:async()=>{}};
const path="/api/demo/mill";
const expense={action:"expense",note:"Transport",cents:500} as const;

test("mill retry keeps the encrypted queue through a lost response and a stale read",async t=>{
 const api=local();
 const oldFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=oldFetch;});
 const q=queue(user,site);
 const first=await q.add(expense);
 const second=await q.add({...expense,note:"Fuel"});
 let drop=true,stale=true;
 let earlier:Response|undefined;
 globalThis.fetch=async(url,init)=>{
  if(init?.method==="POST"){
   const response=await api.request(String(url),init);
   if(!earlier)earlier=await api.request(path+"?sync=1",{headers:{Authorization:"owner"}});
   if(drop){drop=false;throw Error("offline");}
   return response;
  }
  if(stale&&earlier)return earlier;
  return api.request(String(url),init);
 };
 await assert.rejects(q.sync(),/offline/);
 await assert.rejects(q.sync(),/retry/);
 assert.deepEqual((await q.list()).map(e=>e.id),[first,second]);
 stale=false;
 await q.sync();
 assert.equal((await q.list()).length,0);
 const read=async(role:string,url:string)=>await (await api.request(url,{headers:{Authorization:role}})).json() as {ownCount?:number;events?:unknown[]};
 assert.equal((await read("owner",path)).events?.length,2);
 assert.equal((await read("owner",path)).ownCount,undefined);
 const staff=await read("store",path+"?sync=1");
 assert.equal(staff.ownCount,0);
 assert.equal(staff.events,undefined);
});

test("a stale sheet cannot replace an offline mill stock receipt",async t=>{
 const api=local();
 const oldFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=oldFetch;});
 const store={...user,uid:"store",token:async()=>"store"};
 const branch={...site,role:"store"} as const;
 const password="Synthetic private phrase";
 let stale=true;
 const before=await api.request(path+"?sync=1",{headers:{Authorization:"store"}});
 globalThis.fetch=async(url,init)=>{
  if(stale&&init?.method!=="POST"&&String(url).endsWith("?sync=1"))return before;
  return api.request(String(url),init);
 };
 await enroll(store,branch,password);
 const device=await localShift(password);
 await device.add({action:"receive",lot:"Wheat",supplier:"Farm",qty:50000,cents:10000,expiry:"2099-01-01"});
 await assert.rejects(reconcile(store,branch,password),/retry/);
 assert.equal((await localShift(password)).count(),1);
 stale=false;
 const synced=await reconcile(store,branch,password);
 assert.equal(synced?.lots.length,1);
 assert.equal(synced?.lots[0].qty,50000);
 assert.equal((await localShift(password)).count(),0);
 await reconcile(store,branch,password,true);
});

test("mill sync requires a scoped count, preserves attachment routing and uses the highest acknowledgement",()=>{
 const sync=millSync(site);
 assert.equal(sync.path(path+"?upload=report","archive"),path+"?upload=report&sync=1");
 assert.equal(sync.path(path,"sell"),path);
 const receipt={ok:true,id:"a",review:false};
 assert.throws(()=>sync.acknowledge(receipt,"a","batchCost"),/retry/);
 sync.acknowledge({...receipt,ownCount:5},"a","batchCost");
 sync.acknowledge({...receipt,ownCount:3},"a","batchCost");
 const sheet={...site,lots:[],ownCount:5};
 for(const bad of [{branch:"other"},{tenant:"other"},{role:"sales"},{industry:"dairy"},{ownCount:4},{ownCount:undefined},{ownCount:5.5},{lots:null}]){
  assert.throws(()=>sync.verify({...sheet,...bad}),/retry/);
 }
 sync.verify(sheet);
});
