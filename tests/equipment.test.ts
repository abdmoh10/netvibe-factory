import {millReport} from "../src/millMetrics";
import test from "node:test";
import assert from "node:assert/strict";
import {branchCodes,apply,type State,type Command} from "../src/domain";
import {ledger} from "../src/ledger";

test("financed mill equipment reconciles across leap month, principal payments and retries",()=>{
 const owner={tenant:"test",branch:"a",industry:"mill",role:"owner"} as const;
 const state:State={events:[],lots:[]};
 function post(command:Command,day="2028-01-10",role:"owner"|"sales"="owner"){
  const id=crypto.randomUUID();
  apply({...owner,role},state,{command,id,actor:"test",time:day+"T09:00:00Z"});
  return id;
 }
 const borrowed={action:"capitalFlow",kind:"borrow",reference:"L1",funds:"bank",note:"Loan",cents:20000} as const;
 assert.throws(()=>post(borrowed,undefined,"sales"),/denied/);
 const loanId=post(borrowed);
 assert.throws(()=>post(borrowed),/duplicate/);
 const purchase={...borrowed,reference:"E1",note:"Mill",kind:"equipment" as const,cents:10001};
 assert.throws(()=>post(purchase),/fields/);
 post({...purchase,months:3});
 const payment={...borrowed,reference:"R1",kind:"repay" as const,loanId,cents:4000};
 assert.throws(()=>post({...payment,cents:20001}),/fields/);
 assert.throws(()=>post({...payment,cents:10000}),/insufficientFunds/);
 post(payment,"2028-02-15");
 const report=(from:string,to:string)=>ledger(owner,[...state.events,state.events[0]],from,to);
 const jan=report("2028-01-01","2028-01-31");
 assert.deepEqual([jan.financing,jan.investing,jan.operatingCash,jan.result,jan.assets,jan.liabilities],[20000,-10001,0,0,20000,20000]);
 assert.equal(report("2028-02-01","2028-02-28").result,0);
 const feb=report("2028-02-01","2028-02-29");
 assert.equal(feb.result,-3334);
 const monthly=millReport(state,"2028-02-01","2028-02-29");
 assert.equal(monthly.estimated,feb.result);
 assert.equal(monthly.cash.net,feb.netCash);
 assert.equal(millReport(state,"2028-02-29","2028-02-29").estimated,-3334);
 assert.equal(feb.netCash,-4000);
 assert.equal(feb.operatingCash,0);
 assert.equal(feb.assetsHeld[0].book,6667);
 assert.equal(feb.loans.get(loanId)?.due,16000);
 const end=report("2028-03-01","2028-05-31");
 assert.equal(end.assetsHeld[0].book,0);
 assert.equal(end.result,-6667);
 assert.equal(end.closingEquity,-10001);
 for(const r of [jan,feb,end]){
  assert.equal(r.assets,r.liabilities+r.closingEquity);
  assert.equal(r.debits,r.credits);
  assert.equal(r.reconciled,true);
 }
});

test("legacy branch codes survive the new equipment defaults",()=>{
 const state:State={events:[],lots:[]};
 apply({tenant:"test",branch:"a",industry:"mill",role:"owner"},state,{
  id:crypto.randomUUID(),actor:"test",time:"2026-12-01T12:00:00Z",
  command:{action:"accountCode",account:"cash",previousCode:"1010",code:"1500"}
 });
 const codes=branchCodes(state.events);
 assert.equal(codes.cash,"1500");
 assert.equal(new Set(Object.values(codes)).size,Object.keys(codes).length);
});
