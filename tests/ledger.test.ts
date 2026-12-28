import test from "node:test";
import assert from "node:assert/strict";
import {ledger} from "../src/ledger";
import {apply,balances,summary,type State,type Command} from "../src/domain";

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
test("opening capital and three payment accounts reconcile without inflating turnover",()=>{
 const scope={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const state:State={lots:[],events:[]};
 function post(command:Command,role:"owner"|"sales"="owner"){
  apply({...scope,role},state,{command,id:crypto.randomUUID(),actor:"demo",time:"2026-12-15T10:00:00Z"});
 }
 const opening={action:"openingFunds",funds:"bank",cents:20000,note:"Capital"} as const;
 assert.throws(()=>post(opening,"sales"),/denied/);
 post(opening);
 assert.throws(()=>post(opening),/duplicate/);
 post({...opening,funds:"mobile",cents:4000});
 post({...opening,funds:"cash",cents:3000});
 post({action:"expense",funds:"mobile",cents:1000,note:"Delivery"});
 post({action:"expense",cents:500,note:"Fuel"});
 post({action:"receive",funds:"bank",lot:"W",qty:50000,cents:12000,paidCents:9000,supplier:"Farm",expiry:"2028-01-01"});
 const r=ledger(scope,state.events,"2026-12-01","2026-12-31");
 assert.equal(r.capital,27000);
 assert.equal(r.assets,r.capital+r.liabilities+r.earnings);
 assert.deepEqual(r.flow,{opening:27000,incoming:0,outgoing:10500,closing:16500});
 assert.equal(r.trial.bank.closing,11000);
 assert.equal(r.trial.mobile.closing,3000);
 assert.equal(r.trial.cash.closing,2500);
 assert.equal(r.netCash,summary(state).net);
 assert.equal(r.result,-1500);
});