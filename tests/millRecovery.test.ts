import assert from "node:assert/strict";
import test from "node:test";
import {reconcileMill} from "../checks/reconcileMill";
import {demoMill,demoDay,demoSite} from "../src/demoMill";
import {apply,type State} from "../src/domain";

const verify=(s:State,date=demoDay)=>reconcileMill(demoSite.tenant,demoSite.branch,s,date);

test("isolated mill recovery checks every stage, each stock lot and a pinned close",async()=>{
 for(const full of [false,true]){
  const steps=await demoMill(full);
  for(const step of steps)assert.equal(verify(step.snapshot),0);
  const state=steps[steps.length-1].snapshot;
  for(const lot of state.lots){
   const copy=structuredClone(state);
   const target=copy.lots.find(l=>l.lot===lot.lot);
   assert(target);
   target.qty++;
   assert.throws(()=>verify(copy),/reconciliation failed/);
  }
  assert.throws(()=>verify(state,"2026-12-28"),/reconciliation failed/);
  apply(demoSite,state,{id:crypto.randomUUID(),actor:"owner",time:"2027-01-01T08:00:00Z",
   command:{action:"closePeriod",entries:state.events.length,through:"2026-12-31"}});
  assert.equal(verify(state,"2027-01-01"),1);
  const close=state.events[state.events.length-1].command;
  assert(close.action==="closePeriod");
  close.entries--;
  assert.throws(()=>verify(state,"2027-01-01"),/reconciliation failed/);
 }
});

test("recovery rejects a stale settlement even when debits and credits balance",async()=>{
 const steps=await demoMill(false);
 const state=steps[steps.length-1].snapshot;
 const payment=state.events.find(e=>e.command.action==="settle")?.command;
 assert(payment?.action==="settle");
 payment.before++;
 assert.throws(()=>verify(state),/reconciliation failed/);
});
