import test from "node:test";
import assert from "node:assert/strict";
import {demoMill} from "../src/demoMill";

test("staging walkthrough compares full and partial receipts without changing profit or earlier snapshots",async()=>{
 const [part,full]=await Promise.all([demoMill(false),demoMill(true)]);
 for(const steps of [part,full]){
  assert.equal(steps.length,6);
  for(const {statement} of steps)assert.equal(statement.reconciled,true);
  assert.equal(steps[0].snapshot.lots[0].qty,100000);
  assert.equal(steps[1].statement.trial.goods.closing,10000);
  assert.equal(steps[2].statement.trial.goods.closing,12000);
  assert.equal(steps[3].statement.trial.shop.closing,1200);
  assert.equal(steps[3].statement.trial.revenue.credit,0);
  assert.equal(steps[3].owed,0);
  assert.equal(steps[4].statement.result,3200);
  assert.equal(steps[5].statement.result,2700);
  assert.equal(steps[5].payable,5000);
  assert.equal(steps[5].statement.assets,28900);
 }
 assert.equal(part[4].owed,4200);
 assert.equal(part[5].owed,2200);
 assert.equal(part[5].statement.flow.closing,19500);
 assert.equal(full[4].owed,0);
 assert.equal(full[5].owed,0);
 assert.equal(full[5].statement.flow.closing,21700);
});
