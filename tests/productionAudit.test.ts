import assert from "node:assert/strict";
import test from "node:test";
import {apply,type State,type Command} from "../src/domain";
import {demoMill,demoSite} from "../src/demoMill";
import {ledger} from "../src/ledger";
import {periodChecks,reconcilePeriod} from "../src/reconcilePeriod";
import {allocationMatches,productionAudit} from "../src/productionAudit";

test("shared payment follows output order across months and cannot shift a cent between batches",()=>{
 const state:State={lots:[],events:[]};
 const expiry="2099-01-01";
 function post(command:Command,date="2026-12-29"){
  const id=crypto.randomUUID();
  apply(demoSite,state,{id,time:date+"T09:00:00Z",actor:"owner",command});
  return id;
 }
 post({action:"openingFunds",funds:"bank",cents:10000,note:"Demo"});
 post({action:"receive",supplier:"Farm",lot:"W",qty:40000,cents:4000,expiry,funds:"bank"});
 post({action:"release",lot:"W",record:"ok"});
 const a=post({action:"make",source:"W",lot:"A",used:10000,qty:8000,bran:2000,expiry});
 const b=post({action:"make",source:"W",lot:"B",used:30000,qty:26000,bran:4000,expiry});
 post({action:"batchCost",batchId:b,sharedWith:[a],reference:"Power",note:"Shared",funds:"bank",cents:102},"2027-01-02");
 const prior=reconcilePeriod(demoSite,state,"2026-12-31");
 assert.equal(prior.payments.paid,0);
 assert.equal(prior.batchStock.get("A")?.factory,1000);
 const book=reconcilePeriod(demoSite,state,"2027-01-31");
 assert.equal(book.payments.paid,102);
 assert.equal(book.flow.outgoing,102);
 assert.equal(book.result,0);
 const shares=book.payments.entries[0].shares;
 assert.deepEqual(shares.map(s=>[s.lot,s.cents]),[["A",26],["B",76]]);
 assert.equal(allocationMatches(102,shares.map((s,i)=>({...s,cents:i?77:25}))),false);
 assert.equal(allocationMatches(102,[...shares].reverse()),false);
 assert.equal(book.batchStock.get("B")?.factory,3076);
 const wrong=new Map(book.batchStock);
 wrong.set("A",{factory:1025,shop:0});
 wrong.set("B",{factory:3077,shop:0});
 assert.equal(periodChecks({...book,batchStock:wrong},state,"2027-01-31").closeProduction,false);
 assert.deepEqual(ledger(demoSite,[...state.events,...state.events],"2027-01-01","2027-01-31").payments,book.payments);
});

test("an own-shop return carries original batch cost through resale",async()=>{
 const {snapshot}= (await demoMill(false)).at(-1)!;
 const end="2026-12-31";
 const book=reconcilePeriod(demoSite,snapshot,end);
 assert.deepEqual(book.batchStock.get("F"),{factory:6000,shop:1200});
 assert.equal(book.batchStock.has("Returned"),false);
 const post=(command:Command)=>apply(demoSite,snapshot,{command,id:crypto.randomUUID(),actor:"owner",time:"2027-01-03T08:00:00Z"});
 post({action:"release",lot:"Returned",record:"ok"});
 post({action:"sell",lot:"Returned",qty:10000,cents:2300,customer:"Demo",vatBps:1500});
 const next=reconcilePeriod(demoSite,snapshot,"2027-01-31");
 assert.deepEqual(next.batchStock.get("F"),{factory:4800,shop:1200});
 assert.equal(next.trial.cost.debit,1200);
 assert.equal(next.result,800);
});

test("missing or repeated payment targets fail even with matching paid totals",()=>{
 const audit=productionAudit("2026-01-01","2026-12-31");
 audit.make("a","A",5000);
 audit.make("b","B",5000);
 audit.payment("2026-01-01",{action:"batchCost",batchId:"a",sharedWith:["b"],cents:10,note:"Power",reference:"E"},[["a",10]]);
 assert.equal(audit.finish(10).valid,false);
});
