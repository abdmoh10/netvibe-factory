import {millReport} from "../src/millMetrics";
import assert from "node:assert/strict";
import test from "node:test";
import {previewShares,apply,batches,schema,type Command,type State} from "../src/domain";
import {ledger,staffStatement} from "../src/ledger";

const site={industry:"mill",role:"owner",tenant:"demo",branch:"a"} as const;

test("one paid overhead, unequal output weights, no double charge or released lot",()=>{
 const state:State={events:[],lots:[]};
 function post(command:Command,day="01"){
  const id=crypto.randomUUID();
  apply(site,state,{id,actor:"demo",time:"2026-12-"+day+"T10:00:00Z",command:schema.parse(command)});
  return id;
 }
 const expiry="2029-01-01";
 post({action:"receive",lot:"W",supplier:"Farm",qty:100000,cents:10000,expiry});
 post({action:"release",lot:"W",record:"ok"});
 const a=post({action:"make",source:"W",lot:"FA",used:25000,qty:20000,bran:5000,expiry});
 const b=post({action:"make",source:"W",lot:"FB",used:75000,qty:55000,bran:20000,expiry});
 const cost={action:"batchCost" as const,batchId:b,sharedWith:[a],note:"Power",reference:"PW1",cents:1003,funds:"bank" as const};
 assert.throws(()=>post({...cost,sharedWith:[b]}));
 assert.throws(()=>post({...cost,sharedWith:[crypto.randomUUID()]}));
 const preview=previewShares(state.events,cost);
 assert.deepEqual(preview,[{lot:"FA",grams:25000,cents:251},{lot:"FB",grams:75000,cents:752}]);
 post(cost,"02");
 const before=millReport(state,"2026-12-01","2026-12-01");
 assert.ok(before.runs.every(r=>r.payments.length===0&&r.material===r.cost));
 const after=millReport(state,"2026-12-01","2026-12-02");
 for(const row of after.runs){
  const payment=row.payments[0];
  assert.equal(payment.cents,preview.find(p=>p.lot===row.lot)?.cents);
  assert.equal(payment.total,1003);
  assert.equal(payment.reference,"PW1");
  assert.equal(row.material,row.lot==="FA"?2500:7500);
  assert.equal(row.perKg,110);
 }
 assert.deepEqual(batches(state.events).map(row=>row.cost),[2751,8252]);
 const start="2026-12-01";
 assert.equal(ledger(site,state.events,start,start).trial.goods.closing,10000);
 const end=ledger(site,state.events,start,"2026-12-02");
 assert.equal(end.direct.production,1003);
 assert.equal(end.trial.bank.closing,-1003);
 assert.equal(end.trial.goods.closing,11003);
 assert.equal(end.result,0);
 assert.ok(end.reconciled);
 post({action:"release",lot:"FA",record:"ok"},"02");
 assert.throws(()=>post({...cost,reference:"PW2"},"02"),/stock/);
});

test("replayed finance grant cannot undo revocation",()=>{
 const invitation=crypto.randomUUID(),day="2026-12-01";
 const grant={id:crypto.randomUUID(),time:day+"T10:00:00Z",actor:"demo",command:{action:"financeAccess",invitation,enabled:true,previous:null}} as const;
 const revoke={...grant,id:crypto.randomUUID(),command:{...grant.command,enabled:false,previous:grant.id}};
 const staff={...site,role:"sales"} as const;
 assert.throws(()=>staffStatement(staff,[grant,revoke,grant],invitation,day,day),/denied/);
});
