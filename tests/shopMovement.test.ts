import test from "node:test";
import assert from "node:assert/strict";
import {demoMill,demoSite} from "../src/demoMill";
import {returnOptions,shopMovement} from "../src/shopMovement";
import {ledger} from "../src/ledger";
import {reconcilePeriod} from "../src/reconcilePeriod";
import type {Command,State} from "../src/domain";

test("shop stock carries through a partial return, closes separately and never becomes revenue",async()=>{
 const steps=await demoMill(false);
 const state=steps[steps.length-1].snapshot;
 const dec=reconcilePeriod(demoSite,state,"2026-12-31");
 assert.deepEqual(dec.shopFlow.totals,{opening:0,sent:2400,returned:1200,closing:1200});
 const [option]=returnOptions(state,"2026-12-31");
 assert.equal(option.remaining,10000);
 assert.equal(option.eligible,true);
 assert.equal(returnOptions(state,"2099-01-01")[0].eligible,false);
 const blocked:State={...state,lots:state.lots.map(l=>l.lot==="F"?{...l,status:"rejected"}:l)};
 assert.equal(returnOptions(blocked,"2026-12-31")[0].eligible,false);
 const command:Command={action:"shopReturn",dispatchId:option.id,lot:"R2",qty:10000};
 const event={id:"final",time:"2027-01-01T08:00:00Z",actor:"owner",command};
 const events=[...state.events,event,event];
 const jan=ledger(demoSite,events,"2027-01-01","2027-01-31");
 assert.equal(jan.reconciled,true);
 assert.deepEqual(jan.shopFlow.totals,{opening:1200,sent:0,returned:1200,closing:0});
 assert.equal(jan.trial.receivable.debit+jan.trial.revenue.credit+jan.trial.vat.credit+jan.flow.incoming,0);
 assert.deepEqual(ledger(demoSite,events,"2026-12-01","2026-12-31").shopFlow,dec.shopFlow);
 assert.equal(returnOptions({...state,events:[...state.events,event]},"2027-01-01").length,0);
});

test("same lot at two shops keeps rounding and receipt identity separate even with zero-cost returns",()=>{
 const events:State["events"]=[];
 function add(id:string,command:Command){
  events.push({id,command,time:"2026-12-01T08:00:00Z",actor:"owner"});
 }
 for(const id of ["A","B"])add(id,{action:"transfer",customer:id,destinationId:id,qty:3,lot:"F"});
 add("r1",{action:"shopReturn",lot:"R1",dispatchId:"A",qty:1});
 add("r2",{action:"shopReturn",lot:"R2",dispatchId:"A",qty:1});
 const costs=new Map([["A",1],["B",1]]);
 const inventory=[{account:"shop",source:"A",lot:"F",id:"A",qty:1,cents:0},{account:"shop",source:"B",lot:"F",id:"B",qty:3,cents:1}];
 const rows=["A","B","r2"].map(id=>({id,date:"2026-12-01",cents:1,action:id==="r2"?"shopReturn":"transfer",debit:id==="r2"?"goods":"shop",credit:id==="r2"?"shop":"goods"}));
 const check=()=>shopMovement(events,"2026-12-01",costs,inventory,rows,{opening:0,debit:2,credit:1,closing:1});
 assert.equal(check().valid,true);
 assert.deepEqual(check().entries[1].returns.map(r=>r.cents),[0,1]);
 rows[2].id="r1";
 assert.equal(check().valid,false);
 rows[2].id="r2";
 inventory.reverse();
 inventory[0].source="A";
 assert.equal(check().valid,false);
});
