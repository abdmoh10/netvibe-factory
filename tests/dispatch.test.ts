import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {apply,balances,returnable,summary,vatIncluded,type Command,type State} from "../src/domain";
import {saleCopies} from "../src/millMetrics";
function fixture(){
 const state:State={events:[],lots:[{lot:"F",raw:false,status:"released",qty:100000,unit:"kg",item:"flour",expiry:"2030-01-01"}]};
 function post(command:Command,role:"owner"|"sales"="owner"){
 const id=randomUUID();
 apply({tenant:"synthetic",branch:"mill",industry:"mill",role},state,{id,command,actor:"demo",time:"2026-12-28T09:00:00Z"});
 return id;
 }
 return {state,post};
}
test("own shop dispatch and inspected returns stay outside the cash ledger",()=>{
 const {post,state}=fixture();
 const destinationId=post({action:"destination",kind:"ownShop",name:"Outlet"});
 const data={destinationId,customer:"Outlet",qty:25000,lot:"F"};
 assert.throws(()=>post({action:"sell",...data,cents:12000}));
 assert.throws(()=>post({action:"destination",kind:"wholesaler",name:"outlet"}));
 const dispatchId=post({action:"transfer",...data},"sales");
 assert.equal(state.lots[0].qty,75000);
 assert.equal(saleCopies(state)[0].transfer?.customer,"Outlet");
 post({action:"shopReturn",dispatchId,qty:20000,lot:"R"});
 assert.equal(returnable(state.events,dispatchId),5000);
 assert.equal(state.lots[1].status,"hold");
 assert.throws(()=>post({action:"transfer",...data,lot:"R",qty:1000}));
 assert.throws(()=>post({action:"shopReturn",dispatchId,qty:6000,lot:"R2"}));
 assert.deepEqual(summary(state),{sales:0,costs:0,net:0});
 assert.equal(balances(state.events).size,0);
});
test("wholesaler credit and included tax",()=>{
 const {post,state}=fixture();
 const registration={action:"destination",kind:"wholesaler",name:"Example",limitCents:1500} as const;
 assert.throws(()=>post(registration,"sales"));
 const destinationId=post(registration);
 const data={destinationId,customer:"Example",qty:10000,lot:"F"};
 assert.throws(()=>post({action:"transfer",...data}));
 const sale={action:"sell",...data,cents:11500,paidCents:10000,vatBps:1500} as const;
 const invoice=post(sale);
 assert.equal(vatIncluded(sale),1500);
 assert.equal(balances(state.events).get(invoice)?.due,1500);
 assert.throws(()=>post(sale),/creditLimit/);
 assert.equal(summary(state).sales,10000);
 assert.equal(state.lots[0].qty,90000);
});