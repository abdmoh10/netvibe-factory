import test from "node:test";
import assert from "node:assert/strict";
import {ledger} from "../src/ledger";
import {balances,summary,type State,type Command} from "../src/domain";

test("mill journal reconciles cash, inventory, VAT, open invoices and internal returns",()=>{
 const site={tenant:"demo",branch:"a",role:"owner",industry:"mill"} as const;
 const events:State["events"]=[];
 function record(id:string,command:Command,day="01"){
  events.push({id,command,actor:"demo",time:"2026-12-"+day+"T09:00:00Z"});
 }
 const expiry="2030-01-01";
 record("w",{action:"receive",supplier:"Farm",lot:"W",qty:100000,cents:10000,paidCents:4000,expiry});
 record("m",{action:"make",lot:"F",source:"W",used:100000,qty:80000,bran:20000,expiry});
 record("t",{action:"transfer",lot:"F",qty:30000,destinationId:"shop",customer:"Outlet"});
 record("r",{action:"shopReturn",dispatchId:"t",lot:"R",qty:10000});
 const read=(from="2026-12-01")=>ledger(site,events,from,"2026-12-31");
 assert.equal(read().trial.shop.closing,2000);
 assert.equal(read().result,0);
 assert.equal(read().trial.receivable.closing,0);
 record("s",{action:"sell",lot:"F",qty:40000,cents:11500,paidCents:5000,customer:"Buyer",vatBps:1500},"02");
 record("i",{action:"settle",direction:"in",invoice:"s",before:6500,cents:2500,reference:"in"},"02");
 record("o",{action:"settle",direction:"out",invoice:"w",before:6000,cents:1000,reference:"out"},"02");
 record("x",{action:"expense",note:"Transport",cents:500},"02");
 const report=read();
 assert.equal(report.debits,report.credits);
 assert.equal(report.assets,report.liabilities+report.earnings);
 assert.equal(report.netCash,summary({events}).net);
 assert.equal(report.result,5500);
 assert.equal(report.trial.vat.closing,-1500);
 assert.equal(report.trial.goods.closing,4000);
 assert.equal(report.trial.receivable.closing,balances(events).get("s")?.due);
 assert.equal(-report.trial.payable.closing,balances(events).get("w")?.due);
 assert.equal(read("2026-12-02").trial.cash.opening,-4000);
 assert.deepEqual(ledger(site,[...events,...events],"2026-12-01","2026-12-31"),report);
 assert.throws(()=>ledger({...site,role:"sales"},events,"a","b"),/denied/);
 assert.equal(ledger({...site,branch:"b"},[],"2026-12-01","2026-12-31").assets,0);
});