import test from "node:test";
import assert from "node:assert/strict";
import {apply,type State,type Command} from "../src/domain";
import {demoMill,demoSite} from "../src/demoMill";
import {millReport} from "../src/millMetrics";
import {movementMatches} from "../src/batchMovement";
import {reconcilePeriod} from "../src/reconcilePeriod";

function record(state:State,date:string,command:Command){
 const id=crypto.randomUUID();
 apply(demoSite,state,{id,actor:"sample",time:date+"T09:00:00Z",command});
 return id;
}

test("VAT sales and repeated own-shop returns stay with the original batch across months",async()=>{
 const steps=await demoMill(false);
 const state=steps[steps.length-1].snapshot;
 const dec=millReport(state,"2026-12-01","2026-12-31").batchFlow;
 assert.deepEqual(dec.totals,{factoryStart:0,shopStart:0,material:10000,payments:2000,
  sent:2400,returned:1200,sold:4800,netSales:8000,factoryEnd:6000,shopEnd:1200});
 const day="2027-01-03";
 record(state,day,{action:"release",lot:"Returned",record:"checked"});
 const shop=state.events.find(e=>e.command.action==="destination"&&e.command.kind==="ownShop");
 assert.ok(shop);
 const dispatchId=record(state,day,{action:"transfer",destinationId:shop.id,lot:"Returned",customer:"Outlet",qty:10000});
 record(state,day,{action:"shopReturn",dispatchId,lot:"Rechecked",qty:5000});
 record(state,day,{action:"release",lot:"Rechecked",record:"checked"});
 record(state,day,{action:"sell",lot:"Rechecked",customer:"Buyer",qty:5000,cents:1150,vatBps:1500});
 record(state,day,{action:"sell",lot:"F-B",customer:"Buyer",qty:5000,cents:700});
 const jan=millReport(state,"2027-01-01","2027-01-31");
 assert.equal(jan.runs.length,0);
 assert.deepEqual(jan.batchFlow.rows,[{lot:"F",date:"2026-12-29",factoryStart:6000,shopStart:1200,
  material:0,payments:0,sent:1200,returned:600,sold:1200,netSales:1700,factoryEnd:4200,shopEnd:1800}]);
 const book=reconcilePeriod(demoSite,state,"2027-01-31");
 assert.equal(book.gross,500);
 assert.equal(book.trial.receivable.closing,2200);
 assert.equal(book.trial.vat.closing,-1350);
 assert.deepEqual(millReport(state,"2026-12-01","2026-12-31").batchFlow,dec);
 for(const key of Object.keys(dec.totals) as (keyof typeof dec.totals)[]){
  const bad=structuredClone(jan.batchFlow);
  bad.totals[key]++;
  assert.equal(movementMatches(bad,book),false,key);
 }
});

test("a later shared payment changes only the current month's factory carrying cost",()=>{
 const state:State={events:[],lots:[]};
 const day="2026-12-31",expiry="2099-01-01";
 record(state,day,{action:"openingFunds",funds:"cash",cents:20000,note:"Opening"});
 record(state,day,{action:"receive",lot:"W",supplier:"Farm",qty:30000,cents:3000,expiry});
 record(state,day,{action:"release",lot:"W",record:"ok"});
 const make=(lot:string,qty:number)=>record(state,day,{action:"make",source:"W",lot,qty:qty*0.8,bran:qty*0.2,used:qty,expiry});
 const a=make("A",10000),b=make("B",20000);
 record(state,"2027-01-01",{action:"batchCost",batchId:a,sharedWith:[b],cents:101,note:"Power",reference:"P1"});
 const prior=reconcilePeriod(demoSite,state,day);
 assert.equal(prior.trial.goods.closing,3000);
 const jan=millReport(state,"2027-01-01","2027-01-31").batchFlow;
 assert.deepEqual(jan.rows.map(r=>[r.lot,r.factoryStart,r.payments,r.factoryEnd]),[["B",2000,67,2067],["A",1000,34,1034]]);
 const book=reconcilePeriod(demoSite,state,"2027-01-31");
 assert.equal(book.trial.goods.closing,3101);
 assert.equal(book.netCash,-101);
 assert.equal(book.result,0);
});
