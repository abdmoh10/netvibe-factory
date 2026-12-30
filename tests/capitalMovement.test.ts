import assert from "node:assert/strict";
import test from "node:test";
import {apply,type Command,type State} from "../src/domain";
import {demoMill,demoSite} from "../src/demoMill";
import {ledger} from "../src/ledger";
import {capitalMatches} from "../src/capitalMovement";
import {reconcilePeriod} from "../src/reconcilePeriod";

function post(state:State,date:string,command:Command){
 const id=crypto.randomUUID();
 apply(demoSite,state,{id,actor:"owner",time:date+"T09:00:00Z",command});
 return id;
}
const flow={action:"capitalFlow",note:"Synthetic",funds:"bank"} as const;

test("close the mill across financing, equipment, interest-only and final payments",async()=>{
 const state=(await demoMill(false)).at(-1)!.snapshot;
 const loanId=post(state,"2026-12-30",{...flow,kind:"borrow",reference:"Bank",cents:10000});
 const assetId=post(state,"2026-12-30",{...flow,kind:"equipment",reference:"Mill",cents:9001,months:3});
 post(state,"2027-01-02",{...flow,kind:"contribute",reference:"Capital",cents:4000});
 post(state,"2027-01-04",{...flow,kind:"repay",reference:"Interest",loanId,cents:100,interestCents:100});
 post(state,"2027-01-18",{...flow,kind:"repay",reference:"Part",loanId,cents:3200,interestCents:200});
 post(state,"2027-01-19",{...flow,kind:"draw",reference:"Draw",cents:500});
 post(state,"2027-02-28",{action:"disposeEquipment",assetId,note:"Synthetic sale",reference:"Sale",funds:"bank",cents:6500});
 post(state,"2027-02-28",{...flow,kind:"repay",reference:"Final",loanId,cents:7100,interestCents:100});
 const dec=reconcilePeriod(demoSite,state,"2026-12-31");
 assert.deepEqual([dec.investing,dec.financing,dec.result,dec.movement.assets[0].closing],[-9001,10000,2700,9001]);
 const jan=reconcilePeriod(demoSite,state,"2027-01-31");
 assert.deepEqual(jan.movement.loans,[{reference:"Bank",opening:10000,borrowed:0,principal:3000,interest:300,closing:7000}]);
 assert.deepEqual([jan.result,jan.operatingCash,jan.financing,jan.netCash],[-3300,-300,500,200]);
 assert.equal(jan.movement.assets[0].charge,3000);
 assert.equal(ledger(demoSite,state.events,"2027-01-01","2027-01-30").movement.assets[0].charge,0);
 const feb=reconcilePeriod(demoSite,state,"2027-02-28");
 assert.deepEqual([feb.movement.assets[0].opening,feb.movement.assets[0].charge,feb.movement.assets[0].removed,feb.gain],[6001,0,6001,499]);
 assert.deepEqual([feb.financing,feb.investing,feb.operatingCash,feb.netCash,feb.result],[-7000,6500,-100,-600,399]);
 assert.equal(feb.movement.loans[0].closing,0);
 assert.equal(feb.assets,feb.liabilities+feb.closingEquity);
 assert.equal(capitalMatches(feb.movement,feb.trial,feb.financing+100,feb.investing-100,100),false);
 const wrong={...feb.trial,accumulated:{...feb.trial.accumulated,debit:0}};
 assert.equal(capitalMatches(feb.movement,wrong,feb.financing,feb.investing,100),false);
 const march=reconcilePeriod(demoSite,state,"2027-03-31");
 assert.deepEqual([march.movement.loans.length,march.movement.assets.length],[0,0]);
});

test("leap day, partial periods and last-cent rounding match independent equipment totals",()=>{
 const state:State={lots:[],events:[]};
 post(state,"2028-01-31",{...flow,kind:"contribute",reference:"Owner",cents:1000});
 post(state,"2028-01-31",{...flow,kind:"equipment",reference:"Scale",cents:1000,months:3});
 for(const [date,opening,charge,closing] of [["2028-02-28",1000,0,1000],["2028-02-29",1000,333,667],["2028-03-31",667,334,333],["2028-04-30",333,333,0],["2028-05-31",0,0,0]] as const){
  const r=ledger(demoSite,state.events,date,date);
  assert.ok(r.reconciled);
  const asset=r.movement.assets[0];
  assert.deepEqual([asset.opening,asset.charge,asset.closing],[opening,charge,closing]);
 }
});
