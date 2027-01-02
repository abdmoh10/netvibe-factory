import test from "node:test";
import assert from "node:assert/strict";
import {apply,type State,type Command} from "../src/domain";
import {reconcilePeriod} from "../src/reconcilePeriod";
import {reconcileMill} from "../checks/reconcileMill";

for(const proceeds of [0,4000,6000,7500]){
 test("equipment exit at "+proceeds+" cents preserves prior closes and excludes product sales",()=>{
  const state:State={lots:[],events:[]};
  const site={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
  function post(command:Command,date:string,role:"owner"|"sales"="owner"){
   const id=crypto.randomUUID();
   apply({...site,role},state,{id,actor:"demo",command,time:date+"T10:00:00Z"});
   return id;
  }
  post({action:"openingFunds",funds:"bank",cents:12000,note:"Demo"},"2026-01-01");
  const assetId=post({action:"capitalFlow",kind:"equipment",months:3,funds:"bank",cents:9000,note:"Mill",reference:"E1"},"2026-01-02");
  const prior=reconcilePeriod(site,state,"2026-02-28");
  assert.equal(prior.assetsHeld[0].book,6000);
  post({action:"closePeriod",through:"2026-02-28",entries:2},"2026-03-01");
  const exit={action:"disposeEquipment",reference:"Exit",note:"Demo",assetId,cents:proceeds,funds:"mobile"} as const;
  assert.throws(()=>post(exit,"2026-03-31","sales"),/denied/);
  assert.throws(()=>post({...exit,assetId:crypto.randomUUID()},"2026-03-31"),/fields/);
  post(exit,"2026-03-31");
  assert.throws(()=>post({...exit,reference:"Repeat"},"2026-03-31"),/duplicate/);
  assert.deepEqual(reconcilePeriod(site,state,"2026-02-28"),prior);
  const report=reconcilePeriod(site,state,"2026-03-31");
  assert.equal(report.trial.equipment.closing,0);
  assert.equal(report.trial.accumulated.closing,0);
  assert.equal(report.trial.revenue.credit,0);
  assert.equal(report.trial.depreciation.debit,0);
  assert.equal(report.assetsHeld.length,0);
  assert.equal(report.result,proceeds-6000);
  assert.equal(report.investing,proceeds);
  assert.equal(report.operatingCash,0);
  assert.equal(report.assets,3000+proceeds);
  const next=reconcilePeriod(site,state,"2026-04-30");
  assert.equal(next.result,0);
  assert.equal(next.openingEquity,report.closingEquity);
  assert.equal(reconcileMill(site.tenant,site.branch,state,"2026-04-30"),1);
 });
}
