import assert from "node:assert/strict";
import test from "node:test";
import {apply,type Command} from "../src/domain";
import {demoMill,demoSite} from "../src/demoMill";
import {ledger} from "../src/ledger";
import {fundsMatch} from "../src/fundMovement";
import {reconcilePeriod} from "../src/reconcilePeriod";

test("separate mobile collections, cash payments and internal transfers across close",async()=>{
 const {snapshot:state,sale}=(await demoMill(false)).at(-1)!;
 function post(date:string,command:Command){
  apply(demoSite,state,{id:crypto.randomUUID(),actor:"owner",time:date+"T10:00:00Z",command});
 }
 post("2026-12-30",{action:"moveFunds",fromFund:"cash",toFund:"bank",cents:6000,reference:"Deposit"});
 post("2027-01-02",{action:"moveFunds",fromFund:"mobile",toFund:"bank",cents:1500,reference:"Transfer"});
 post("2027-01-03",{action:"settle",funds:"bank",direction:"in",invoice:sale,before:2200,cents:2200,reference:"Final"});
 post("2027-01-03",{action:"expense",funds:"bank",cents:2200,note:"Supplies"});
 const dec=reconcilePeriod(demoSite,state,"2026-12-31");
 assert.deepEqual(dec.fundActivity.cash,{opening:20000,received:5000,paid:7500,transferIn:0,transferOut:6000,closing:11500});
 assert.equal(dec.fundActivity.mobile.received,2000);
 assert.equal(dec.fundActivity.bank.transferIn,6000);
 assert.equal(dec.transferred,6000);
 const jan=reconcilePeriod(demoSite,state,"2027-01-31");
 assert.deepEqual(jan.fundActivity.bank,{opening:6000,received:2200,paid:2200,transferIn:1500,transferOut:0,closing:7500});
 assert.equal(jan.fundActivity.mobile.closing,500);
 assert.deepEqual(jan.flow,{opening:19500,incoming:2200,outgoing:2200,closing:19500});
 const wrong={...jan.trial,bank:{...jan.trial.bank,debit:1500,credit:0},mobile:{...jan.trial.mobile,debit:2200,credit:3700}};
 assert.equal(fundsMatch(jan.fundActivity,wrong,jan.flow,jan.transferred),false);
 assert.equal(fundsMatch(jan.fundActivity,jan.trial,jan.flow,0),false);
 const replay=ledger(demoSite,[...state.events,...state.events],"2027-01-01","2027-01-31");
 assert.deepEqual(replay.fundActivity,jan.fundActivity);
});
