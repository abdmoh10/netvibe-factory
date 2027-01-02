import test from "node:test";
import assert from "node:assert/strict";
import {apply,fundBalances,type State,type Command} from "../src/domain";
import {ledger} from "../src/ledger";

test("cash deposits and wallet transfers reconcile without inflating cash flow",()=>{
 const scope={tenant:"demo",branch:"demo",industry:"mill",role:"owner"} as const;
 const state:State={events:[],lots:[]};
 function add(command:Command,role:"owner"|"sales"="owner"){
  apply({...scope,role},state,{id:crypto.randomUUID(),actor:"demo",time:"2026-12-10T10:00:00Z",command});
 }
 add({action:"openingFunds",funds:"cash",note:"Demo",cents:10000});
 const deposit={action:"moveFunds",fromFund:"cash",toFund:"bank",reference:"DEP-1",cents:8000} as const;
 assert.throws(()=>add(deposit,"sales"),/denied/);
 assert.throws(()=>add({...deposit,toFund:"cash"}),/fields/);
 add(deposit);
 assert.throws(()=>add({...deposit,reference:"dep-1"}),/duplicate/);
 assert.throws(()=>add({...deposit,reference:"DEP-2"}),/insufficientFunds/);
 add({...deposit,fromFund:"bank",toFund:"mobile",reference:"W-1",cents:3000});
 const balances=fundBalances(state.events);
 assert.deepEqual(balances,{cash:2000,bank:5000,mobile:3000});
 const report=ledger(scope,[...state.events,...state.events],"2026-12-01","2026-12-31");
 assert.equal(report.transferred,11000);
 assert.equal(report.debits,11000);
 assert.equal(report.credits,11000);
 assert.equal(report.result,0);
 assert.deepEqual(report.flow,{opening:10000,incoming:0,outgoing:0,closing:10000});
 const next=ledger(scope,state.events,"2027-01-01","2027-01-31");
 for(const key of ["cash","bank","mobile"] as const){
  assert.equal(report.trial[key].closing,balances[key]);
  assert.equal(next.trial[key].opening,balances[key]);
 }
 assert.equal(next.transferred,0);
});
