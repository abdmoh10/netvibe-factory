import test from "node:test";
import assert from "node:assert/strict";
import {local} from "./local";
import {ledger} from "../src/ledger";
import {saleCopies} from "../src/millMetrics";
import {type State,type Rates,rateFor} from "../src/domain";

test("owner product rates preserve existing receipts and hold stale offline sales for review",async()=>{
 const app=local(),path="/api/demo/mill";
 const send=(command:unknown,user="owner",id=crypto.randomUUID())=>app.request(path,{method:"POST",headers:{Authorization:user},body:JSON.stringify({id,command})});
 const read=async(user:string)=>await (await app.request(path,{headers:{Authorization:user}})).json() as State&{rates:Rates};
 const expiry="2099-01-01";
 const policy={action:"taxRates",flourRate:1500,branRate:0,note:"private demo note"};
 const sale={action:"sell",customer:"Demo",lot:"F",qty:10000,cents:11500};
 assert.equal((await send(policy,"sales")).status,403);
 for(const c of [
  {action:"receive",lot:"W",qty:100000,cents:10000,supplier:"Farm",expiry},
  {action:"release",lot:"W",record:"ok"},
  {action:"make",lot:"F",source:"W",used:100000,qty:80000,bran:20000,expiry},
  {action:"release",lot:"F",record:"ok"},
  {action:"release",lot:"F-B",record:"ok"},
  sale,policy
 ])assert.equal((await send(c)).status,200);
 const staff=await read("sales");
 assert.equal(rateFor(staff.rates,"flour"),1500);
 assert.equal(rateFor(staff.rates,"bran"),0);
 assert.ok(!JSON.stringify(staff).includes(policy.note));
 assert.equal((await send(sale,"sales")).status,422);
 assert.equal((await send({...sale,vatBps:1500},"sales")).status,200);
 assert.equal((await send({...sale,lot:"F-B"},"sales")).status,200);
 assert.equal((await send({...policy,flourRate:500})).status,200);
 const id=crypto.randomUUID(),recordedAt=new Date().toISOString();
 for(let i=0;i<2;i++)assert.deepEqual(await (await send({...sale,vatBps:1500,recordedAt},"sales",id)).json(),{ok:true,id,review:true});
 const state=await read("owner");
 assert.equal(state.events.filter(e=>e.command.action==="review"&&e.command.reason==="taxChanged").length,1);
 assert.deepEqual(saleCopies(state).map(r=>r.tax),[0,1500,0]);
 const report=ledger({industry:"mill",tenant:"demo",branch:"mill",role:"owner"},state.events,"2000-01-01","2099-01-01");
 assert.equal(report.trial.vat.closing,-1500);
 assert.equal(report.trial.revenue.credit,33000);
 assert.equal(report.credits,report.debits);
});