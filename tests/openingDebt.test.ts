import assert from "node:assert/strict";
import test from "node:test";
import {apply,balances,type Command,type State} from "../src/domain";
import {ledger} from "../src/ledger";
import {creditStatements} from "../src/millMetrics";

test("opening debts reconcile through partial collection and full payment without turnover",()=>{
 const scope={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const state:State={lots:[],events:[]};
 function record(command:Command,role:"owner"|"sales"="owner"){
  const id=crypto.randomUUID();
  apply({...scope,role},state,{id,actor:"demo",time:"2026-12-10T10:00:00Z",command});
  return id;
 }
 const opening={action:"openingDebt",party:"Demo customer",direction:"in",reference:"Old-1",cents:10000} as const;
 assert.throws(()=>record(opening,"sales"),/denied/);
 const customer=record(opening);
 assert.throws(()=>record({...opening,reference:"OLD-1"}),/duplicate/);
 const supplier=record({...opening,party:"Demo supplier",direction:"out",cents:3000});
 const payment={action:"settle",invoice:customer,direction:"in",before:10000,cents:4000,reference:"R-1",funds:"bank"} as const;
 record(payment);
 assert.throws(()=>record({...payment,reference:"R-2"}),/fields/);
 record({action:"settle",invoice:supplier,direction:"out",before:3000,cents:3000,reference:"P-1",funds:"bank"});
 assert.equal(balances(state.events).get(customer)?.due,6000);
 assert.equal(balances(state.events).has(supplier),false);
 assert.equal(creditStatements(state.events).find(row=>row.id===supplier)?.due,0);
 const report=ledger(scope,state.events,"2026-12-01","2026-12-31");
 assert.equal(report.trial.receivable.opening,10000);
 assert.equal(report.trial.payable.opening,-3000);
 assert.equal(report.trial.bank.closing,1000);
 assert.equal(report.trial.receivable.closing,6000);
 assert.equal(report.capital,7000);
 assert.equal(report.assets,7000);
 assert.equal(report.liabilities,0);
 assert.equal(report.result,0);
 assert.equal(report.debits,report.credits);
 record({action:"closePeriod",through:"2026-11-30",entries:state.events.length});
 assert.throws(()=>record({...opening,reference:"Old-2"}),/periodClosed/);
});
