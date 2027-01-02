import {millReport} from "../src/millMetrics";
import test from "node:test";
import assert from "node:assert/strict";
import {reconcilePeriod} from "../src/reconcilePeriod";
import {ledger,countedDifference,staffStatement} from "../src/ledger";
import {fixedExpenses,apply,balances,summary,type State,type Command} from "../src/domain";

test("mill journal reconciles cash, inventory, VAT, open invoices and internal returns",()=>{
 const site={tenant:"demo",branch:"a",role:"owner",industry:"mill"} as const;
 const events:State["events"]=[];
 function record(id:string,command:Command,day="01"){
  events.push({id,command,actor:"demo",time:"2026-12-"+day+"T09:00:00Z"});
 }
 const expiry="2030-01-01";
 record("w",{action:"receive",supplier:"Farm",lot:"W",qty:100000,cents:10000,paidCents:4000,expiry});
 record("m",{action:"make",lot:"F",source:"W",used:100000,qty:80000,bran:20000,expiry});
 record("t",{action:"transfer",lot:"F",qty:30000,destinationId:"shop",customer:"Outlet"});
 record("r",{action:"shopReturn",dispatchId:"t",lot:"R",qty:10000});
 const read=(from="2026-12-01")=>ledger(site,events,from,"2026-12-31");
 assert.equal(read().trial.shop.closing,2000);
 assert.equal(read().result,0);
 assert.equal(read().trial.receivable.closing,0);
 record("s",{action:"sell",lot:"F",qty:40000,cents:11500,paidCents:5000,customer:"Buyer",vatBps:1500},"02");
 record("i",{action:"settle",direction:"in",invoice:"s",before:6500,cents:2500,reference:"in"},"02");
 record("o",{action:"settle",direction:"out",invoice:"w",before:6000,cents:1000,reference:"out"},"02");
 record("x",{action:"expense",note:"Transport",cents:500},"02");
 const report=read();
 assert.equal(report.reconciled,true);
 const first=ledger(site,events,"2026-12-01","2026-12-01");
 assert.equal(first.reconciled,true);
 assert.equal(first.checks.find(c=>c.account==="payable")?.expected,-6000);
 assert.equal(first.checks.find(c=>c.account==="receivable")?.expected,0);
 assert.equal(report.checks.find(c=>c.account==="receivable")?.expected,4000);
 assert.equal(report.checks.find(c=>c.account==="payable")?.expected,-5000);
 const orphan:State["events"][number]={id:"extra",time:"2026-12-03T10:00:00Z",actor:"demo",command:{action:"settle",direction:"in",invoice:"missing",before:100,cents:100,reference:"missing"}};
 assert.equal(ledger(site,[...events,orphan],"2026-12-01","2026-12-31").reconciled,false);
 assert.equal(report.debits,report.credits);
 assert.equal(report.assets,report.liabilities+report.earnings);
 assert.equal(report.netCash,summary({events}).net);
 assert.equal(report.result,5500);
 assert.equal(report.gross,6000);
 assert.deepEqual(report.adjustments,{customers:-4000,inventory:-6000,advances:0,suppliers:5000,obligations:0,tax:1500});
 assert.equal(report.operatingCash,2000);
 assert.equal(report.closingEquity,5500);
 const second=read("2026-12-02");
 assert.equal(second.openingEquity,first.closingEquity);
 assert.equal(second.operatingCash,second.netCash);
 assert.equal(report.trial.vat.closing,-1500);
 assert.equal(report.trial.goods.closing,4000);
 assert.deepEqual(report.inventory.map(r=>[r.lot,r.account,r.qty,r.bran,r.cents]),[
  ["F","goods",30000,20000,3000],["F","shop",20000,0,2000],["R","goods",10000,0,1000]
 ]);
 assert.equal(first.inventory.find(r=>r.account==="goods")?.cents,7000);
 assert.equal(report.trial.receivable.closing,balances(events).get("s")?.due);
 assert.equal(-report.trial.payable.closing,balances(events).get("w")?.due);
 assert.equal(read("2026-12-02").trial.cash.opening,-4000);
 assert.deepEqual(ledger(site,[...events,...events],"2026-12-01","2026-12-31"),report);
 assert.throws(()=>ledger({...site,role:"sales"},events,"a","b"),/denied/);
 assert.equal(ledger({...site,branch:"b"},[],"2026-12-01","2026-12-31").assets,0);
});
test("opening capital and three payment accounts reconcile without inflating turnover",()=>{
 const scope={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const state:State={lots:[],events:[]};
 function post(command:Command,role:"owner"|"sales"="owner"){
  apply({...scope,role},state,{command,id:crypto.randomUUID(),actor:"demo",time:"2026-12-15T10:00:00Z"});
 }
 const opening={action:"openingFunds",funds:"bank",cents:20000,note:"Capital"} as const;
 assert.throws(()=>post(opening,"sales"),/denied/);
 post(opening);
 assert.throws(()=>post(opening),/duplicate/);
 post({...opening,funds:"mobile",cents:4000});
 post({...opening,funds:"cash",cents:3000});
 post({action:"expense",funds:"mobile",cents:1000,note:"Delivery"});
 post({action:"expense",cents:500,note:"Fuel"});
 post({action:"receive",funds:"bank",lot:"W",qty:50000,cents:12000,paidCents:9000,supplier:"Farm",expiry:"2028-01-01"});
 const r=ledger(scope,state.events,"2026-12-01","2026-12-31");
 assert.equal(r.capital,27000);
 assert.equal(r.assets,r.capital+r.liabilities+r.earnings);
 assert.deepEqual(r.flow,{opening:27000,incoming:0,outgoing:10500,closing:16500});
 assert.equal(r.trial.bank.closing,11000);
 assert.equal(r.trial.mobile.closing,3000);
 assert.equal(r.trial.cash.closing,2500);
 assert.equal(r.netCash,summary(state).net);
 assert.equal(r.result,-1500);
});
test("salary accrual, overdue daily costs and advances reconcile independently",()=>{
 const scope={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const state:State={lots:[],events:[]};
 function post(date:string,command:Command){
  const id=crypto.randomUUID();
  apply(scope,state,{id,command,actor:"demo",time:date+"T10:00:00Z"});
  return id;
 }
 const salary=post("2028-01-31",{action:"expense",note:"Wages",salary:true,cents:29000,frequency:"monthly"});
 const daily=post("2028-02-13",{action:"expense",note:"Rent",cents:100,frequency:"daily"});
 post("2028-02-14",{action:"skipExpense",schedule:daily,dueDate:"2028-02-14"});
 post("2028-02-15",{action:"expense",note:"Insurance",frequency:"monthly",cents:2900});
 const read=(from:string,to:string)=>{
  const r=ledger(scope,state.events,from,to);
  assert.equal(r.result,millReport(state,from,to).estimated);
  assert.equal(r.assets,r.liabilities+r.capital+r.earnings);
  assert.equal(r.debits,r.credits);
  return r;
 };
 const mid=read("2028-02-01","2028-02-15");
 assert.equal(mid.trial.wagesDue.closing,-15000);
 assert.equal(mid.trial.accrued.closing,-100);
 assert.equal(mid.trial.prepaid.closing,1400);
 assert.equal(mid.netCash,-3000);
 assert.equal(mid.adjustments.obligations,15100);
 assert.equal(mid.adjustments.advances,-1400);
 assert.equal(mid.operatingCash,-3000);
 const late=read("2028-02-16","2028-02-29");
 assert.equal(mid.result+late.result,read("2028-02-01","2028-02-29").result);
 assert.equal(late.trial.prepaid.closing,0);
 post("2028-03-01",{action:"expense",schedule:salary,dueDate:"2028-02-29",note:"Wages",funds:"bank",cents:29000});
 post("2028-03-01",{action:"stopExpense",schedule:salary,dueDate:"2028-03-31"});
 const march=read("2028-03-01","2028-03-01");
 assert.equal(march.trial.wagesDue.opening,-29000);
 assert.equal(march.trial.wagesDue.closing,0);
 assert.equal(march.trial.salary.debit,0);
 assert.equal(march.netCash,-29000);
});
test("first unpaid payroll is a liability until confirmed and cannot be paid twice",()=>{
 const scope={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const state:State={lots:[],events:[]};
 const schedule=crypto.randomUUID();
 const event={id:schedule,time:"2028-02-10T09:00:00Z",actor:"demo",
  command:{action:"expensePlan",salary:true,frequency:"monthly",note:"Wages",cents:29000}} as const;
 assert.throws(()=>apply({...scope,role:"sales"},state,event),/denied/);
 assert.throws(()=>apply({...scope,industry:"bakery"},state,event),/denied/);
 assert.throws(()=>apply(scope,state,{...event,command:{...event.command,funds:"bank"} as Command}));
 apply(scope,state,event);
 const dueDate="2028-02-10";
 assert.equal(fixedExpenses(state.events).get(schedule)?.dueDate,dueDate);
 const read=(to:string)=>ledger(scope,state.events,"2028-02-01",to);
 const unpaid=read("2028-02-29");
 assert.equal(unpaid.netCash,0);
 assert.equal(unpaid.trial.wagesDue.closing,-29000);
 assert.equal(read(dueDate).result,-10000);
 assert.equal(summary(state).costs,0);
 const payment={id:crypto.randomUUID(),actor:"demo",time:"2028-02-29T10:00:00Z",
  command:{action:"expense",schedule,dueDate,note:"Wages",cents:29000,funds:"bank"}} as const;
 apply(scope,state,payment);
 assert.throws(()=>apply(scope,state,{...payment,id:crypto.randomUUID()}),/duplicate/);
 const paid=read("2028-02-29");
 assert.equal(paid.result,unpaid.result);
 assert.equal(paid.result,millReport(state,"2028-02-01","2028-02-29").estimated);
 assert.equal(paid.trial.wagesDue.closing,0);
 assert.equal(paid.trial.bank.closing,-29000);
 assert.equal(paid.debits,paid.credits);
 assert.equal(fixedExpenses(state.events).get(schedule)?.dueDate,"2028-03-10");
 assert.deepEqual(read(dueDate),ledger(scope,state.events.slice(0,1),"2028-02-01",dueDate));
});
test("optional statement comparison preserves cents and rejects invalid precision",()=>{
 assert.equal(countedDifference("",10),undefined);
 assert.equal(countedDifference("0",10),-10);
 assert.equal(countedDifference("10,2",1019),1);
 assert.equal(countedDifference("-0.01",-1),0);
 assert.equal(countedDifference("2.003",200),null);
 assert.equal(countedDifference("1e3",0),null);
 assert.equal(countedDifference("9999999999999999",0),null);
});

test("partial wheat lots and bran draws preserve the final cent across cutoffs",()=>{
 const site={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const expiry="2027-01-01";
 const commands:Command[]=[
  {action:"receive",supplier:"Farm",lot:"W",qty:3000,cents:101,expiry},
  {action:"make",source:"W",lot:"A",used:2000,qty:1500,bran:500,expiry},
  {action:"sell",lot:"A-B",qty:500,customer:"Buyer",cents:30},
  {action:"sell",lot:"A",qty:1500,customer:"Buyer",cents:90}
 ];
 const events=commands.map((command,i)=>({command,id:String(i),actor:"demo",time:"2026-12-0"+(i+1)+"T10:00:00Z"}));
 const read=(d:number)=>ledger(site,events,"2026-12-01","2026-12-0"+d);
 assert.equal(read(1).inventory[0]?.cents,101);
 assert.equal(read(2).trial.wheat.closing,34);
 assert.equal(read(3).inventory[1]?.bran,0);
 assert.equal(read(3).inventory[1]?.cents,50);
 assert.equal(read(4).inventory.length,1);
 assert.equal(read(4).trial.cost.debit,67);
 assert.equal(read(4).result,53);
 assert.equal(read(4).reconciled,true);
});

test("direct costs follow held output through sale and shop dispatch without double expense",()=>{
 const site={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const state:State={events:[],lots:[]};
 const expiry="2029-01-01";
 function post(command:Command,role:"owner"|"operator"|"sales"|"store"|"quality"="owner",day="01"){
  const id=crypto.randomUUID();
  apply({...site,role},state,{id,actor:"demo",time:"2026-12-"+day+"T10:00:00Z",command});
  return id;
 }
 post({action:"receive",lot:"W",supplier:"Farm",qty:100000,cents:10000,expiry});
 post({action:"release",lot:"W",record:"ok"});
 const batchId=post({action:"make",source:"W",lot:"F",used:100000,qty:80000,bran:20000,expiry},"operator");
 const cost={action:"batchCost",batchId,note:"Power",reference:"P-1",funds:"bank",cents:2000} as const;
 for(const role of ["operator","quality","store","sales"] as const)assert.throws(()=>post(cost,role),/denied/);
 post(cost,"owner","02");
 assert.throws(()=>post({...cost,reference:"p-1"}),/duplicate/);
 post({action:"release",lot:"F",record:"ok"},"quality","02");
 assert.throws(()=>post({...cost,reference:"P-2"}),/stock/);
 post({action:"sell",lot:"F",qty:40000,cents:8000,customer:"Buyer"},"owner","02");
 const end=ledger(site,state.events,"2026-12-01","2026-12-02");
 assert.equal(ledger(site,state.events,"2026-12-01","2026-12-01").trial.goods.closing,10000);
 assert.equal(end.trial.bank.closing,-2000);
 assert.equal(end.trial.goods.closing,7200);
 assert.equal(end.trial.cost.debit,4800);
 assert.equal(end.result,3200);
 assert.equal(end.netCash,summary(state).net);
 assert.equal(end.reconciled,true);
 const dispatch:State["events"][number]={id:"dispatch",actor:"demo",time:"2026-12-03T09:00:00Z",command:{action:"transfer",customer:"Shop",destinationId:"demo",qty:10000,lot:"F"}};
 const after=ledger(site,[...state.events,dispatch],"2026-12-01","2026-12-03");
 assert.equal(after.trial.shop.closing,1200);
 assert.equal(after.result,end.result);
 assert.equal(after.operatingCash,end.operatingCash);
 assert.equal(after.adjustments.inventory,-7200);
 assert.equal(after.statementsMatch,true);
 assert.equal(after.trial.receivable.closing,0);
});

test("dispatch cents stay with returned stock across reporting dates",()=>{
 const site={tenant:"demo",branch:"a",role:"owner",industry:"mill"} as const;
 const expiry="2030-01-01";
 const product={item:"flour",unit:"kg",qty:0,expiry,raw:false,status:"released"} as const;
 const state:State={events:[],lots:[{...product,lot:"F",qty:1000},{...product,lot:"R",source:"F"}]};
 function record(id:string,command:Command,day="01"){
  state.events.push({id,command,actor:"demo",time:"2026-12-"+day+"T09:00:00Z"});
 }
 record("w",{action:"receive",supplier:"Farm",lot:"W",qty:3000,cents:100,expiry});
 record("m",{action:"make",lot:"F",source:"W",used:3000,qty:3000,expiry});
 record("t",{action:"transfer",lot:"F",qty:1000,destinationId:"shop",customer:"Outlet"});
 record("s",{action:"sell",lot:"F",qty:1000,cents:50,customer:"Buyer"},"02");
 record("r",{action:"shopReturn",dispatchId:"t",lot:"R",qty:1000},"03");
 record("z",{action:"sell",lot:"R",qty:1000,cents:50,customer:"Buyer"},"03");
 for(const [start,end,cost] of [["01","01",0],["02","02",34],["03","03",33],["01","03",67]] as const){
  const from="2026-12-"+start,to="2026-12-"+end;
  const report=millReport(state,from,to),book=ledger(site,state.events,from,to);
  assert.equal(report.wheatCost,cost);
  assert.equal(report.estimated,book.result);
  assert.equal(book.reconciled,true);
 }
});

test("flour and bran gross profit agrees with journal without later sales or power costs leaking back",()=>{
 const site={tenant:"demo",branch:"a",role:"owner",industry:"mill"} as const;
 const expiry="2030-01-01";
 const lot={unit:"kg",qty:0,expiry,raw:false,status:"released"} as const;
 const state:State={events:[],lots:[{...lot,lot:"F",item:"flour"},{...lot,lot:"F-B",item:"bran"}]};
 function record(id:string,command:Command,day="01"){
  state.events.push({id,command,actor:"demo",time:"2026-12-"+day+"T09:00:00Z"});
 }
 record("w",{action:"receive",supplier:"Farm",lot:"W",qty:3000,cents:100,expiry});
 record("m",{action:"make",lot:"F",source:"W",used:3000,qty:2000,bran:1000,expiry});
 record("p",{action:"batchCost",batchId:"m",note:"Power",reference:"P-1",funds:"cash",cents:10},"02");
 record("s",{action:"sell",lot:"F",qty:2000,cents:115,vatBps:1500,customer:"Buyer"},"02");
 record("b",{action:"sell",lot:"F-B",qty:1000,cents:40,customer:"Buyer"},"03");
 const from="2026-12-01";
 const report=(day:string)=>millReport(state,from,"2026-12-"+day);
 assert.equal(report("01").runs[0].cost,100);
 assert.equal(report("02").runs[0].margin,null);
 assert.deepEqual(report("02").productCost,{flour:73,bran:0});
 assert.deepEqual(report("03").productCost,{flour:73,bran:37});
 assert.equal(report("03").runs[0].margin,30);
 for(const day of ["01","02","03"]){
  const r=report(day);
  assert.equal(r.revenue-r.productCost.flour-r.productCost.bran,ledger(site,state.events,from,"2026-12-"+day).gross);
 }
});

test("invoice ages use cutoff, retries, partial payments and undated opening balances",()=>{
 const site={tenant:"demo",branch:"a",role:"owner",industry:"mill"} as const;
 const events:State["events"]=[];
 function record(id:string,command:Command,date:string){
  events.push({id,command,actor:"demo",time:date+"T09:00:00Z"});
 }
 record("opening",{action:"openingDebt",direction:"in",party:"Buyer",reference:"Old",cents:250},"2026-10-01");
 for(const [i,date] of ["2026-10-30","2026-10-31","2026-11-29","2026-11-30"].entries()){
  record("w"+i,{action:"receive",supplier:"Farm",lot:"W"+i,qty:1000,cents:100,paidCents:0,expiry:"2030-01-01"},date);
 }
 record("paid",{action:"settle",direction:"out",invoice:"w0",before:100,cents:40,reference:"partial"},"2026-12-15");
 events.push(events[events.length-1]);
 record("later",{action:"settle",direction:"out",invoice:"w0",before:60,cents:60,reference:"final"},"2026-12-30");
 const read=(end="29")=>ledger(site,events,"2026-12-01","2026-12-"+end);
 const r=read();
 assert.deepEqual(r.aging.in,[0,0,0,250]);
 assert.deepEqual(r.aging.out,[100,200,60,0]);
 assert.equal(r.trial.payable.closing,-360);
 assert.equal(r.reconciled,true);
 assert.equal(read("30").invoices.length,4);
 record("stale",{action:"settle",direction:"out",invoice:"w1",before:90,cents:10,reference:"stale"},"2026-12-31");
 assert.equal(read("31").settlementsValid,false);
 assert.equal(read("31").reconciled,false);
});

test("late offline sales preserve journal rounding and VAT uses each receipt at the cutoff",()=>{
 const site={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const expiry="2030-01-01", recordedAt="2026-12-02T10:00:00Z";
 const commands:Command[]=[
  {action:"receive",supplier:"Farm",lot:"W",qty:3000,cents:100,expiry},
  {action:"make",source:"W",lot:"F",used:3000,qty:3000,expiry},
  {action:"sell",lot:"F",qty:1000,customer:"A",cents:50},
  {action:"sell",lot:"F",qty:1000,customer:"B",cents:50,vatBps:1500,recordedAt},
  {action:"sell",lot:"F",qty:1000,customer:"C",cents:50,vatBps:1500,recordedAt}
 ];
 const events=commands.map((command,i)=>({command,id:String(i),actor:"demo",time:"2026-12-0"+(i<2?1:3)+"T11:00:00Z"}));
 const state:State={events,lots:[{lot:"F",item:"flour",unit:"kg",qty:0,expiry,raw:false,status:"released"}]};
 const day="2026-12-02";
 const book=ledger(site,events,day,day);
 assert.equal(book.trial.cost.debit,67);
 assert.equal(millReport(state,day,day).estimated,book.result);
 assert.deepEqual(book.taxes,[{rate:1500,count:2,gross:100,net:86,tax:14}]);
 assert.equal(book.direct.sales,100);
 const all=ledger(site,[...events,events[4]],day,"2026-12-03");
 assert.equal(all.taxes.length,2);
 assert.equal(all.taxes[0].net,50);
 assert.equal(all.direct.sales,150);
 assert.equal(all.reconciled,true);
});

test("month close separates prepaid rent, unpaid salary and one-time payments without leaking names",()=>{
 const scope={tenant:"sample",branch:"a",role:"owner",industry:"mill"} as const;
 const state:State={lots:[],events:[]};
 function post(date:string,command:Command){
  const id=crypto.randomUUID();
  apply(scope,state,{id,actor:"owner",time:date+"T10:00:00Z",command});
  return id;
 }
 post("2028-02-01",{action:"openingFunds",funds:"cash",cents:50000,note:"Opening"});
 const note="Private contract";
 const salary=post("2028-02-01",{action:"expensePlan",note,salary:true,frequency:"monthly",cents:29000});
 const rent=post("2028-02-01",{action:"expense",note,frequency:"monthly",cents:2900});
 post("2028-02-10",{action:"expense",note:"Delivery",cents:350});
 const invitation=crypto.randomUUID();
 post("2028-02-11",{action:"financeAccess",invitation,previous:null,enabled:true});
 const first=reconcilePeriod(scope,state,"2028-02-10");
 assert.equal(first.oneTime,350);
 assert.equal(first.result,-11350);
 assert.equal(first.operatingCash,-3250);
 assert.equal(first.scheduleMatch,true);
 assert.deepEqual(first.schedules.closing,{wagesDue:-10000,accrued:0,prepaid:1900});
 assert.deepEqual(first.schedules.lines.map(l=>[l.id,l.charge,l.paid,l.after]),
  [[salary,10000,0,10000],[rent,1000,2900,-1900]]);
 const second=ledger(scope,state.events,"2028-02-11","2028-02-29");
 assert.deepEqual(second.schedules.opening,first.schedules.closing);
 assert.equal(second.oneTime,0);
 assert.equal(second.reconciled,true);
 assert.equal(second.schedules.lines[1].after,0);
 post("2028-03-01",{action:"expense",schedule:salary,dueDate:"2028-02-01",note,cents:29000});
 const end=reconcilePeriod(scope,state,"2028-02-29");
 assert.equal(first.result+second.result,end.result);
 assert.equal(end.schedules.paidWages,0);
 const march=ledger(scope,state.events,"2028-03-01","2028-03-01");
 assert.equal(march.schedules.paidWages,29000);
 assert.equal(march.schedules.lines[0].before,29000);
 assert.equal(march.schedules.lines[0].after,Math.round(29000/31));
 assert.equal(march.reconciled,true);
 const staff=staffStatement({...scope,role:"sales"},state.events,invitation,"2028-02-01","2028-02-29");
 assert.equal(staff.result,end.result);
 assert.doesNotMatch(JSON.stringify(staff),/Private contract|schedules|Delivery/);
});
