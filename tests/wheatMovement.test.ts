import assert from "node:assert/strict";
import test from "node:test";
import {apply,type State,type Command} from "../src/domain";
import {demoMill,demoSite} from "../src/demoMill";
import {ledger} from "../src/ledger";
import {reconcilePeriod} from "../src/reconcilePeriod";
import {wheatMatches} from "../src/wheatMovement";

test("wheat follows accepted draws across month boundaries without losing a cent",()=>{
 const state:State={lots:[],events:[]};
 const expiry="2099-01-01";
 function add(command:Command,date="2026-12-28"){
  apply(demoSite,state,{id:crypto.randomUUID(),actor:"owner",time:date+"T12:00:00Z",command});
 }
 add({action:"receive",lot:"W",supplier:"Farm",qty:30000,cents:1000,expiry});
 add({action:"release",lot:"W",record:"Sample passed"});
 const make={action:"make",used:10000,qty:7500,bran:2000,source:"W",expiry} as const;
 add({...make,lot:"A"},"2027-01-01");
 add({...make,lot:"B",recordedAt:"2026-12-30T06:00:00Z"},"2027-01-02");
 add({...make,lot:"C"},"2027-01-03");
 add({action:"reject",lot:"W",record:"Recheck"},"2027-01-04");
 const dec=reconcilePeriod(demoSite,state,"2026-12-31");
 const w=dec.wheatFlow.rows[0];
 assert.deepEqual([w.received,w.used,w.remaining,w.material,w.value],[30000,10000,20000,334,666]);
 assert.deepEqual(w.runs.map(r=>r.batch),["B"]);
 assert.deepEqual(w.checks.map(c=>c.action),["release"]);
 const jan=reconcilePeriod(demoSite,state,"2027-01-31");
 const next=jan.wheatFlow.rows[0];
 assert.deepEqual([next.opening,next.openingCost,next.used,next.material,next.remaining,next.value],[20000,666,20000,666,0,0]);
 assert.deepEqual(next.runs.map(r=>r.cents),[333,333]);
 assert.deepEqual(next.checks.map(c=>c.action),["release","reject"]);
 assert.deepEqual(ledger(demoSite,[...state.events,...state.events],"2027-01-01","2027-01-31").wheatFlow,jan.wheatFlow);
});

test("a value swap across held wheat lots fails even if total stock still balances",()=>{
 const state:State={lots:[],events:[]};
 for(const lot of ["West","East"])apply(demoSite,state,{id:crypto.randomUUID(),actor:"store",time:"2026-12-15T08:00:00Z",
  command:{action:"receive",lot,supplier:"Farm",qty:5000,cents:1000,expiry:"2099-01-01"}});
 const book=reconcilePeriod(demoSite,state,"2026-12-31");
 const wrong=book.inventory.map((r,i)=>({...r,cents:r.cents+(i?1:-1)}));
 assert.equal(wheatMatches(book.wheatFlow,book.trial.wheat,wrong),false);
 assert.equal(book.wheatFlow.totals.remaining,10000);
 assert.equal(book.wheatValid,true);
});

test("fully milled intake stays traceable until the end of its period",async()=>{
 const book=(await demoMill(false)).at(-1)!.statement;
 assert.equal(book.wheatFlow.rows[0].remaining,0);
 assert.deepEqual(book.wheatFlow.rows[0].runs.map(r=>[r.batch,r.flour,r.bran,r.cents]),[["F",80000,20000,10000]]);
});
