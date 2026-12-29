import test from "node:test";
import assert from "node:assert/strict";
import {nextClose} from "../src/closing";
import {demoMill} from "../src/demoMill";
import {accountActivity,accounts} from "../src/ledger";
import type {State} from "../src/domain";

test("mill close follows business dates, gap months and leap years",()=>{
 const events:State["events"]=[];
 const time="2028-04-01T08:00:00Z",actor="demo";
 events.push({id:"opening",actor,time,command:{action:"openingFunds",funds:"cash",cents:3000,note:"Demo"}});
 assert.equal(nextClose(events),"");
 events.push({id:"expense",actor,time,command:{action:"expense",note:"Power",cents:100}});
 events.push({id:"late",actor,time,command:{action:"receive",lot:"W",qty:5000,cents:100,supplier:"Farm",expiry:"2029-01-01",recordedAt:"2028-01-31T10:00:00Z"}});
 assert.equal(nextClose(events),"2028-01-31");
 events.push({id:"jan",actor,time,command:{action:"closePeriod",entries:3,through:"2028-01-31"}});
 assert.equal(nextClose(events),"2028-02-29");
 events.push({id:"feb",actor,time,command:{action:"closePeriod",entries:4,through:"2028-02-29"}});
 assert.equal(nextClose(events),"2028-03-31");
});

test("account activity ties to every trial balance without changing costing order",async()=>{
 for(const paid of [true,false]){
  const steps=await demoMill(paid);
  const report=steps[steps.length-1].statement;
  const original=JSON.stringify(report.rows);
  for(const account of accounts){
   const lines=accountActivity(report,account);
   const last=lines.at(-1);
   assert.equal(last?.balance??report.trial[account].opening,report.trial[account].closing);
  }
  assert.equal(JSON.stringify(report.rows),original);
  const ar=accountActivity(report,"receivable");
  assert.equal(ar.at(-1)?.balance,paid?0:2200);
  const shop=accountActivity(report,"shop");
  assert.deepEqual(shop.map(r=>r.balance),[2400,1200]);
  assert.ok(shop.every(r=>r.opposite==="goods"));
  report.trial.cash.closing++;
  assert.throws(()=>accountActivity(report,"cash"),/closeMismatch/);
 }
});
