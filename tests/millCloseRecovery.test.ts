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
 const state=await read(),through="2026-12-31";
 const report=reconcilePeriod(scope,state,through);
 assert.deepEqual([report.flow.closing,report.result,report.assets,report.liabilities,report.closingEquity],[25000,2200,44400,21200,23200]);
 assert.throws(()=>reconcilePeriod(scope,{...state,lots:[]},through),/closeMismatch/);
 t.mock.timers.setTime(Date.parse("2027-02-01T09:00:00Z"));
 await post("owner",{action:"closePeriod",through,entries:state.events.length},true);
 const closed=await read();
 assert.equal(closed.events.length,state.events.length+1);
 const january=reconcilePeriod(scope,closed,"2027-01-31");
 assert.deepEqual([january.result,january.netCash,january.assets],[-1000,0,43400]);
 await post("owner",{action:"closePeriod",through:"2027-01-31",entries:closed.events.length});
 const rows=Object.fromEntries(tables.map(table=>[table,db.prepare("SELECT * FROM "+table).all()])) as Snapshot["rows"];
 const source="netvibe-factory-synthetic",created=new Date().toISOString();
 const key=await loadKey("ab".repeat(32));
 const archive=await seal({source,created,rows,version:1},key);
 const restored=await drillArchive(archive,key,source,"2027-02-01",Date.now());
 assert.equal(restored.events,closed.events.length+1);
});
