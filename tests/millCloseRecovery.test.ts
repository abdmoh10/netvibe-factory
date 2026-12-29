import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import test from "node:test";
import {drillArchive} from "../checks/serverRecovery";
import type {Role} from "../src/access";
import type {Command,State} from "../src/domain";
import {millScenario} from "../src/millScenario";
import {reconcilePeriod} from "../src/reconcilePeriod";
import {loadKey,seal,tables,type Snapshot} from "../src/snapshots/format";
import {local} from "./local";

test("mill API closes financed production once and restores the closed journal in isolation",async t=>{
 t.mock.timers.enable({apis:["Date"],now:Date.parse("2026-12-29T09:00:00Z")});
 const db=new DatabaseSync(":memory:");
 t.after(()=>db.close());
 const app=local(db),path="/api/demo/mill";
 const scope={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const read=async()=>await (await app.request(path,{headers:{Authorization:"owner"}})).json() as State;
 async function post(role:Role,command:Command,retry=false){
  const id=crypto.randomUUID();
  for(let i=0;i<(retry?2:1);i++){
   const response=await app.request(path,{method:"POST",headers:{Authorization:role},body:JSON.stringify({id,command})});
   assert.equal(response.status,200,command.action+" "+await response.text());
  }
  return id;
 }
 await millScenario(post);
 const payment={action:"capitalFlow",note:"Example",funds:"bank"} as const;
 await post("owner",{...payment,kind:"contribute",reference:"C",cents:2000});
 const loanId=await post("owner",{...payment,kind:"borrow",reference:"L",cents:20000});
 await post("owner",{...payment,kind:"equipment",reference:"E",months:10,cents:10000});
 await post("owner",{...payment,kind:"repay",reference:"R",loanId,interestCents:500,cents:5500},true);
 await post("owner",{...payment,kind:"draw",reference:"D",cents:1000});
 const vat={action:"vatPayment",funds:"cash",reference:"VAT-01",before:1200,cents:400} as const;
 async function reject(role:Role,command:Command,status:number){
  const response=await app.request(path,{method:"POST",headers:{Authorization:role},body:JSON.stringify({id:crypto.randomUUID(),command})});
  assert.equal(response.status,status);
 }
 await reject("sales",vat,403);
 await reject("owner",{...vat,cents:1201},422);
 await post("owner",vat,true);
 await reject("owner",{...vat,before:800,reference:"vat-01"},422);
 await reject("owner",{...vat,reference:"other"},422);
 const state=await read(),through="2026-12-31";
 const report=reconcilePeriod(scope,state,through);
 assert.deepEqual([report.flow.closing,report.result,report.assets,report.liabilities,report.closingEquity],[24600,2200,44000,20800,23200]);
 assert.deepEqual([report.trial.vat.credit,report.trial.vat.debit,report.trial.vat.closing],[1200,400,-800]);
 assert.equal(report.vatPayments.length,1);
 t.mock.timers.setTime(Date.parse("2027-01-10T09:00:00Z"));
 await post("owner",{...vat,reference:"VAT-02",before:800,cents:800,funds:"mobile"},true);
 await reject("owner",{...vat,reference:"VAT-03"},422);
 assert.throws(()=>reconcilePeriod(scope,{...state,lots:[]},through),/closeMismatch/);
 t.mock.timers.setTime(Date.parse("2027-02-01T09:00:00Z"));
 await post("owner",{action:"closePeriod",through,entries:state.events.length+1},true);
 const closed=await read();
 assert.equal(closed.events.length,state.events.length+2);
 const january=reconcilePeriod(scope,closed,"2027-01-31");
 assert.deepEqual([january.result,january.netCash,january.assets],[-1000,-800,42200]);
 assert.equal(january.trial.vat.closing,0);
 assert.equal(january.operatingCash,-800);
 await post("owner",{action:"closePeriod",through:"2027-01-31",entries:closed.events.length});
 const rows=Object.fromEntries(tables.map(table=>[table,db.prepare("SELECT * FROM "+table).all()])) as Snapshot["rows"];
 const source="netvibe-factory-synthetic",created=new Date().toISOString();
 const key=await loadKey("ab".repeat(32));
 const archive=await seal({source,created,rows,version:1},key);
 const restored=await drillArchive(archive,key,source,"2027-02-01",Date.now());
 assert.equal(restored.events,closed.events.length+1);
});
