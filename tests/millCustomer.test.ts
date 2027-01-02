import {millScenario} from "./millScenario";
import test from "node:test";
import assert from "node:assert/strict";
import {local} from "./local";
import {ledger} from "../src/ledger";
import {balances,type State,type Command} from "../src/domain";

test("mill customer demonstration through the API reconciles the ledger and limits staff visibility",async()=>{
 const app=local();
 const url="/api/demo/mill";
 async function post(role:string,command:Command,retry=false){
  const id=crypto.randomUUID();
  const body=JSON.stringify({id,command});
  for(let i=0;i<(retry?2:1);i++){
   const response=await app.request(url,{method:"POST",headers:{Authorization:role},body});
   assert.equal(response.status,200,command.action+" "+await response.text());
  }
  return id;
 }
 const {sale,invoice}=await millScenario(post);
 const read=(role:string)=>app.request(url,{headers:{Authorization:role}});
 const state=await (await read("owner")).json() as State;
 const due=balances(state.events);
 assert.equal(due.size,2);
 assert.equal(due.get(sale)?.due,2200);
 assert.equal(due.get(invoice)?.due,5000);
 const r=ledger({tenant:"demo",branch:"mill",industry:"mill",role:"owner"},state.events,"2020-01-01","2099-01-01");
 assert.equal(r.reconciled,true);
 assert.equal(r.trial.goods.closing,6000);
 assert.equal(r.trial.shop.closing,1200);
 assert.equal(r.trial.vat.closing,-1200);
 assert.equal(r.trial.cost.debit,4800);
 assert.deepEqual(r.taxes,[{rate:1500,count:1,net:8000,tax:1200,gross:9200}]);
 assert.deepEqual(r.direct,{sales:5000,collections:2000,wheat:4000,suppliers:1000,production:2000,wages:0,expenses:500});
 assert.equal(r.result,2700);
 assert.equal(r.flow.closing,19500);
 assert.equal(r.operatingCash,-500);
 assert.equal(r.assets,28900);
 assert.equal(r.liabilities,6200);
 assert.equal(r.closingEquity,22700);
 const staff=await (await read("sales")).text();
 assert.doesNotMatch(staff,/Energy-1|Transport|openingFunds|batchCost/);
 assert.match(staff,new RegExp(sale));
});
