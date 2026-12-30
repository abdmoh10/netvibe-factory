import test from "node:test";
import assert from "node:assert/strict";
import {salesRegister} from "../src/salesRegister";
import {ledger} from "../src/ledger";
import type {State} from "../src/domain";

const sale={action:"sell",customer:"Demo",lot:"F",cents:11500,vatBps:1500,paidCents:5000,qty:10000} as const;
const payment={action:"vatPayment",before:1500,reference:"demo-1",funds:"cash",cents:500} as const;
const entry=(id:string,command:State["events"][number]["command"],date="2026-12-01")=>({command,id,actor:"demo",time:date+"T08:00:00Z"});
const events=[
 entry("w",{action:"receive",supplier:"Farm",lot:"W",qty:100000,cents:10000,expiry:"2030-01-01"}),
 entry("m",{action:"make",lot:"F",source:"W",used:100000,qty:80000,bran:20000,expiry:"2030-01-01"}),
 entry("s",sale),
 entry("v",payment,"2027-01-01"),
 entry("late",{...sale,recordedAt:"2026-12-31T08:00:00Z",paidCents:0},"2027-01-02"),
 entry("collect",{action:"settle",direction:"in",invoice:"s",before:6500,cents:6500,reference:"collection"},"2027-01-02")
];
const site={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;

test("a late receipt changes opening VAT while payment confirmation follows journal order",()=>{
 const jan=ledger(site,events,"2027-01-01","2027-01-31");
 assert.equal(jan.register.valid,true);
 assert.equal(jan.register.receipts.length,0);
 assert.equal(jan.trial.vat.opening,-3000);
 assert.equal(jan.trial.vat.closing,-2500);
 assert.equal(jan.direct.collections,6500);
 const all=ledger(site,[...events,events[2]],"2026-12-01","2027-01-31");
 assert.equal(all.reconciled,true);
 assert.deepEqual(all.register.receipts.map(r=>[r.id,r.net,r.tax,r.paid,r.credit]),[["late",10000,1500,0,11500],["s",10000,1500,5000,6500]]);
});

test("balanced totals cannot hide a stale VAT confirmation or misattributed postings",()=>{
 const from="2026-12-01";
 const book=ledger(site,events,from,"2027-01-31");
 const stale=events.map(e=>e.id==="v"?entry("v",{...payment,before:3000},"2027-01-01"):e);
 assert.equal(ledger(site,stale,from,"2027-01-31").reconciled,false);
 const wrong=book.rows.map(r=>r.credit==="vat"?{...r,id:"s"}:r);
 assert.equal(salesRegister(events,from,wrong,book.trial.vat).valid,false);
 const duplicate=[...book.rows,...book.rows.filter(r=>r.debit==="vat")];
 assert.equal(salesRegister(events,from,duplicate,book.trial.vat).valid,false);
});
