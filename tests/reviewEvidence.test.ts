import test from "node:test";
import assert from "node:assert/strict";
import {relatedEntries,reviewAmounts} from "../src/reviewEvidence";
import type {Command} from "../src/domain";

const sale={action:"sell",recordedAt:"2026-12-29T09:00:00Z",lot:"F1",qty:50000,customer:"Demo",cents:11500,vatBps:1500,paidCents:5000,funds:"mobile"} as const;
const transfer={action:"transfer",lot:"F1",qty:50000,customer:"Demo",destinationId:"shop"} as const;
const row=(id:string,command:Command)=>({id,command,actor:"demo",time:"2026-12-30T08:00:00Z"});

test("compare only posted sales to the same customer from the same lot without changing the journal",()=>{
 const events=[row("sale",sale),row("other",{...sale,lot:"F2"}),row("credit",{...sale,paidCents:0,funds:undefined}),row("shop",transfer),row("held",{action:"review",original:sale,reason:"taxChanged"}),row("different",{...sale,customer:"DEMO"})];
 const before=JSON.stringify(events);
 const matches=relatedEntries(sale,events);
 assert.deepEqual(matches.map(r=>r.id),["credit","sale"]);
 assert.equal(matches[0].date,"2026-12-29");
 assert.deepEqual(matches[0].amounts,{paid:0,credit:11500,tax:1500,funds:null});
 assert.deepEqual(matches[1].amounts,{paid:5000,credit:6500,tax:1500,funds:"mobile"});
 assert.equal(relatedEntries(transfer,events)[0].amounts,null);
 assert.equal(JSON.stringify(events),before);
});

test("purchase credit, implicit full cash and expenses remain distinct",()=>{
 const expense={action:"expense",note:"Fuel",cents:1000} as const;
 const receive={action:"receive",supplier:"Demo",lot:"W1",qty:50000,expiry:"2027-01-01",paidCents:300,cents:1000} as const;
 assert.deepEqual(reviewAmounts(receive),{paid:300,credit:700,tax:0,funds:"cash"});
 assert.deepEqual(reviewAmounts(expense),{paid:1000,credit:0,tax:0,funds:"cash"});
 assert.deepEqual(relatedEntries(expense,[row("1",expense),row("2",{...expense,note:"Rent"}),row("3",receive)]).map(r=>r.id),["1"]);
});
