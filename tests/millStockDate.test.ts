import assert from "node:assert/strict";
import test from "node:test";
import {local} from "./local";
import {demoMill} from "../src/demoMill";
import {compareStock} from "../src/stockCount";
import {ledger} from "../src/ledger";
import type {State} from "../src/domain";

test("mill sync holds pre-approval draws for review once without changing accounts",async()=>{
 const app=local(),url="/api/demo/mill";
 const read=async()=>await (await app.request(url,{headers:{Authorization:"owner"}})).json() as State;
 async function post(command:unknown,review=false,role="owner"){
  const id=crypto.randomUUID();
  for(let i=0;i<(review?2:1);i++){
   const response=await app.request(url,{method:"POST",headers:{Authorization:role},body:JSON.stringify({id,command})});
   assert.equal(response.status,200);
   assert.deepEqual(await response.json(),{ok:true,id,review});
  }
  return id;
 }
 const expiry="2099-01-01",recordedAt="2020-01-01T09:00:00Z";
 await post({action:"receive",lot:"W",qty:100000,cents:10000,supplier:"Demo",expiry});
 await post({action:"release",lot:"W",record:"ok"});
 const make={action:"make",source:"W",lot:"F",qty:80000,bran:20000,used:100000,expiry};
 await post({...make,recordedAt},true,"operator");
 await post(make);
 for(const lot of ["F","F-B"])await post({action:"release",lot,record:"ok"});
 const destinationId=await post({action:"destination",kind:"ownShop",name:"Shop"});
 const before=await read();
 const sale={action:"sell",lot:"F",qty:10000,cents:2500,customer:"Demo"};
 await post({...sale,recordedAt},true,"sales");
 await post({action:"transfer",customer:"Shop",destinationId,lot:"F-B",qty:5000,recordedAt},true,"sales");
 const after=await read();
 assert.deepEqual(after.lots,before.lots);
 const reviews=after.events.filter(e=>e.command.action==="review");
 assert.equal(reviews.length,3);
 assert.ok(reviews.every(e=>e.command.action==="review"&&e.command.reason==="stock"));
 const statement=(state:State)=>ledger({tenant:"demo",branch:"mill",role:"owner",industry:"mill"},state.events,"2019-01-01","2099-01-01");
 assert.deepEqual(statement(after),statement(before));
 await post({...sale,recordedAt:new Date().toISOString()},false,"sales");
 assert.equal(statement(await read()).trial.revenue.credit,2500);
});

test("physical stock comparison separates bran, returns and individual shop dispatches",async()=>{
 const steps=await demoMill(false);
 const {inventory}=steps[steps.length-1].statement;
 const initial=compareStock(inventory,"branch1:",{});
 const shop=inventory.find(r=>r.account==="shop");
 assert.ok(shop);
 const list=[...inventory,{...shop,id:"second"}];
 const lines=initial.rows.flatMap(r=>r.lines);
 assert.equal(initial.total,4);
 assert.equal(initial.checked,0);
 const inputs=Object.fromEntries(lines.map(l=>[l.key,String(l.grams/1000)]));
 const bran=lines.find(l=>l.lot==="F-B");
 assert.ok(bran);
 inputs[bran.key]="19,999";
 inputs["branch1:second"]="0";
 const counts=compareStock(list,"branch1:",inputs);
 assert.equal(counts.differences,2);
 assert.equal(counts.checked,5);
 assert.equal(counts.rows.flatMap(r=>r.lines).find(l=>l.key===bran.key)?.diff,-1);
 assert.equal(counts.rows.at(-1)?.lines[0].diff,-10000);
 assert.equal(compareStock(list,"branch2:",inputs).checked,0);
 for(const value of ["-1","2e1","20.0001","9007199254740992"]){
  inputs[bran.key]=value;
  assert.equal(compareStock(inventory,"branch1:",inputs).differences,1);
 }
 inputs[bran.key]="20,000";
 assert.equal(compareStock(inventory,"branch1:",inputs).differences,0);
});
