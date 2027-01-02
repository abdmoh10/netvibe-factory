import assert from "node:assert/strict";
import test from "node:test";
import {apply,openLoans,type State,type Command} from "../src/domain";
import {ledger} from "../src/ledger";
import {millReport} from "../src/millMetrics";

test("mill equity, interest and principal bridge cash flow and closed periods",()=>{
 const site={tenant:"mill-test",branch:"a",industry:"mill",role:"owner"} as const;
 const state:State={events:[],lots:[]};
 function post(command:Command,date="2026-12-02",role:"owner"|"sales"="owner"){
  const id=crypto.randomUUID();
  apply({...site,role},state,{id,command,actor:"demo",time:date+"T10:00:00Z"});
  return id;
 }
 const base={action:"capitalFlow",funds:"bank",note:"Test",reference:"A1",cents:20000,kind:"contribute"} as const;
 assert.throws(()=>post(base,undefined,"sales"),/denied/);
 assert.throws(()=>post({...base,interestCents:100}),/fields/);
 post(base);
 const loanId=post({...base,kind:"borrow",reference:"L1",cents:10000});
 const paid={...base,kind:"repay" as const,reference:"P1",loanId,cents:5500,interestCents:500};
 assert.throws(()=>post({...paid,interestCents:5501}),/fields/);
 post(paid);
 assert.throws(()=>post(paid),/duplicate/);
 assert.equal(openLoans(state.events).get(loanId)?.due,5000);
 post({...base,kind:"draw",reference:"D1",cents:3000});
 assert.throws(()=>post({...base,kind:"draw",reference:"D2",cents:21501}),/insufficientFunds/);
 const from="2026-12-01",to="2026-12-31";
 const r=ledger(site,[...state.events,state.events[2]],from,to);
 assert.deepEqual([r.result,r.operatingCash,r.financing,r.netCash],[-500,-500,22000,21500]);
 assert.deepEqual([r.assets,r.liabilities,r.closingEquity],[21500,5000,16500]);
 assert.equal(r.reconciled,true);
 assert.equal(r.debits,r.credits);
 const report=millReport(state,from,to);
 assert.equal(report.estimated,r.result);
 assert.equal(report.cash.net,r.netCash);
 post({action:"closePeriod",entries:state.events.length,through:to},"2027-01-01");
 assert.throws(()=>post({...base,reference:"late"}));
 post({...paid,reference:"P2",cents:200,interestCents:200},"2027-01-02");
 post({...paid,reference:"P3"},"2027-01-03");
 const next=ledger(site,state.events,"2027-01-01","2027-01-31");
 assert.equal(next.openingEquity,r.closingEquity);
 assert.equal(next.closingEquity,15800);
 assert.equal(next.liabilities,0);
 assert.equal(next.financing,-5000);
 assert.equal(next.reconciled,true);
 assert.throws(()=>post({...paid,reference:"P4",interestCents:5500},"2027-01-04"),/fields/);
 assert.equal(ledger(site,state.events,from,to).closingEquity,16500);
});
