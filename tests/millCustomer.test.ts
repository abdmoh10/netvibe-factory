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
 const expiry="2099-01-01";
 await post("owner",{action:"openingFunds",funds:"cash",cents:20000,note:"Demo"});
 const invoice=await post("owner",{action:"receive",lot:"W",supplier:"Farm",qty:100000,cents:10000,paidCents:4000,expiry});
 await post("quality",{action:"release",lot:"W",record:"ok"});
 const batchId=await post("operator",{action:"make",source:"W",lot:"F",used:100000,qty:80000,bran:20000,expiry});
 await post("owner",{action:"batchCost",batchId,cents:2000,note:"Power",reference:"Energy-1"});
 for(const lot of ["F","F-B"])await post("quality",{action:"release",lot,record:"ok"});
 await post("owner",{action:"pack",product:"flour",packName:"Bag",size:10000});
 await post("owner",{action:"taxRates",flourRate:1500,branRate:0,note:"Synthetic rate"});
 const shop=await post("owner",{action:"destination",kind:"ownShop",name:"Outlet"});
 const buyer=await post("owner",{action:"destination",kind:"wholesaler",name:"Demo buyer",limitCents:6000});
 const dispatchId=await post("sales",{action:"transfer",customer:"Outlet",destinationId:shop,lot:"F",qty:20000,packs:2,packName:"Bag"},true);
 await post("owner",{action:"shopReturn",dispatchId,lot:"Returned",qty:10000});
 const sale=await post("sales",{action:"sell",customer:"Demo buyer",destinationId:buyer,lot:"F",qty:40000,packs:4,packName:"Bag",cents:9200,paidCents:5000,vatBps:1500},true);
 await post("owner",{action:"settle",direction:"in",invoice:sale,cents:2000,before:4200,reference:"C-1",funds:"mobile"});
 await post("owner",{action:"settle",direction:"out",invoice,cents:1000,before:6000,reference:"S-1"});
 await post("owner",{action:"expense",note:"Transport",cents:500});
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
