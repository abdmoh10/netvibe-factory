import test from "node:test";
import assert from "node:assert/strict";
import {demoDay,demoMill,demoSite} from "../src/demoMill";
import {ledger} from "../src/ledger";
import {balances,type State} from "../src/domain";
import {tradeStatements} from "../src/trade";

test("VAT-inclusive invoices, supplier credit and settlements reconcile without shop debt",async()=>{
 const {statement:r,snapshot}= (await demoMill(false)).at(-1)!;
 assert.equal(r.trade.matches,true);
 assert.equal(r.trade.statements.length,2);
 assert.deepEqual(r.trade.totals.in,{opening:0,gross:9200,immediate:5000,settled:2000,closing:2200});
 assert.deepEqual(r.trade.totals.out,{opening:0,gross:10000,immediate:4000,settled:1000,closing:5000});
 assert.deepEqual(r.trade.statements.find(s=>s.registered)?.lines.map(l=>l.balance),[4200,2200]);
 const events=snapshot.events;
 const replay=ledger(demoSite,[...events,...events],demoDay,demoDay);
 assert.deepEqual(replay.trade,r.trade);
 const wrong={...r.trial,payable:{...r.trial.payable,credit:10000}};
 assert.equal(tradeStatements(events,demoDay,balances(events),wrong).matches,false);
 const full=(await demoMill(true)).at(-1)!.statement.trade;
 assert.equal(full.statements.find(s=>s.registered)?.closing,0);
 assert.equal(full.totals.in.immediate,9200);
});

test("collect last month's balance once, keep opening references and same-name parties separate",async()=>{
 const {snapshot,sale}=(await demoMill(false)).at(-1)!;
 const time="2027-01-05T12:00:00Z";
 const events:State["events"]=[...snapshot.events,
  {id:"prior",actor:"owner",time,command:{action:"openingDebt",party:"Demo buyer",direction:"in",reference:"old",cents:800}},
  {id:"payment",actor:"owner",time,command:{action:"settle",direction:"in",invoice:sale,before:2200,cents:2200,reference:"paid"}},
  {id:"part",actor:"owner",time,command:{action:"settle",direction:"in",invoice:"prior",before:800,cents:300,reference:"old-1"}}];
 const before=ledger(demoSite,events,"2027-01-01","2027-01-04");
 assert.equal(before.trade.totals.in.closing,3000);
 const r=ledger(demoSite,events,"2027-01-01","2027-01-31");
 assert.equal(r.reconciled,true);
 assert.deepEqual(r.trade.totals.in,{opening:3000,gross:0,immediate:0,settled:2500,closing:500});
 assert.deepEqual(r.trade.statements.filter(s=>s.party==="Demo buyer").map(s=>s.closing),[0,500]);
 assert.equal(r.trade.statements.find(s=>s.opening===800)?.lines[0].lot,"old");
 assert.equal(r.trade.totals.out.opening,5000);
 assert.equal(ledger(demoSite,events,"2027-02-01","2027-02-28").trade.statements.length,2);
});
