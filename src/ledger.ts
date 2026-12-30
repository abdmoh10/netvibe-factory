import {trialBalance,verifyStatement} from "./trialBalance";
import {shopMovement} from "./shopMovement";
import {salesRegister} from "./salesRegister";
import {wheatMovement,wheatMatches} from "./wheatMovement";
import {productionAudit} from "./productionAudit";
import {fundMovement,fundsMatch} from "./fundMovement";
import {capitalMovement,capitalMatches} from "./capitalMovement";
import {tradeStatements} from "./trade";
import {equipmentRegister} from "./equipment";
import {draw,type Pool} from "./inventoryCost";
import {recurringCosts,scheduleBalances} from "./accruals";
import {salesVatDue,openLoans,splitPayment,financePermissions,balances,fundBalances,businessDay,vatIncluded,type State} from "./domain";
import {millFinance,type Scope} from "./access";

import {accounts,type Account} from "./chart";
import {branchCodes} from "./domain";
export {accounts,chart} from "./chart";
type Posting={id:string;date:string;action:string;debit:Account;credit:Account;cents:number};


// Rebuild only from a single authenticated branch journal, never from queued forms.
export function ledger(scope:Scope,events:State["events"],from:string,to:string){
 if(!millFinance(scope))throw Error("denied");
 return calculate(distinct(events),from,to);
}

export function staffStatement(scope:Scope,events:State["events"],activeInvitation:string,from:string,to:string){
 const unique=distinct(events);
 if(scope.industry!=="mill"||!financePermissions(unique).get(activeInvitation)?.enabled)throw Error("denied");
 const r=calculate(unique,from,to);
 if(!r.reconciled)throw Error("closeMismatch");
 const statement={from,to,codes:r.codes,trial:r.trial,flow:r.flow,gross:r.gross,result:r.result,
  operatingCash:r.operatingCash,investing:r.investing,financing:r.financing,netCash:r.netCash,
  assets:r.assets,liabilities:r.liabilities,equity:r.closingEquity};
 verifyStatement(statement);
 return statement;
}

function distinct(events:State["events"]){
 const seen=new Map<string,string>();
 return events.filter(e=>{
  const value=JSON.stringify(e);
  if(seen.has(e.id)){
   if(seen.get(e.id)!==value)throw Error("duplicate");
   return false;
  }
  seen.set(e.id,value);
  return true;
 });
}
function calculate(unique:State["events"],from:string,to:string){
 if(!from||!to||from>to)throw Error("period");
 const {plans}=recurringCosts(unique,from,to);
 type StockAccount="wheat"|"goods"|"shop";
 type Holding={account:StockAccount;lot:string;source:string;id:string;qty:number;cents:number;bran:number};
 const audit=productionAudit(from,to);
 const origin=new Map<Pool,string>();
 const weights=new Map<string,number>();
 const production=new Map<string,Pool>();
 const wheatLots=new Map<string,Pool>();
 const holdings=new Map<Pool,Holding>();
 const shopCosts=new Map<string,number>();
 const goods=new Map<string,Pool>(),sent=new Map<string,Pool>();
 const register=equipmentRegister(unique,to);
 const retired:{reference:string;asset:string;date:string;book:number;proceeds:number}[]=[];
 const assetsHeld:{reference:string;note:string;acquired:string;cost:number;book:number;months:number}[]=[];
 const rows:Posting[]=[];
 const byRate=new Map<number,{rate:number;count:number;gross:number;tax:number;net:number}>();
 const trial=Object.fromEntries(accounts.map(a=>[a,{opening:0,debit:0,credit:0,closing:0}])) as Record<Account,{opening:number;debit:number;credit:number;closing:number}>;
 for(const event of unique){
  const {command:c,id}=event;
  let date=c.action==="openingDebt"||c.action==="openingFunds"?"":businessDay(event);
  const funds=("funds" in c && c.funds)||"cash";
  // Preserve journal-order rounding even when a later sync has an earlier business day.
  function add(account:StockAccount,lot:string,source:string,qty:number,cost:number,bran=0){
   const pool={qty,cost,used:0};
   holdings.set(pool,{account,lot,source,id,qty:date<=to?qty:0,cents:date<=to?cost:0,bran:date<=to?bran:0});
   return pool;
  }
  function take(pool:Pool|undefined,qty:number,lot:string){
   if(!pool)throw Error("stock");
   const cost=draw(pool,qty);
   const row=holdings.get(pool);
   if(!row)throw Error("stock");
   if(date<=to){
    row.qty-=qty;
    row.cents-=cost;
    if(row.account==="goods"&&lot!==row.lot)row.bran-=qty;
   }
   return cost;
  }
  function post(debit:Account,credit:Account,cents:number){
   if(!Number.isSafeInteger(cents)||cents<0)throw Error("amount");
   if(!cents||date>to)return;
   const d=trial[debit],cr=trial[credit];
   d.closing+=cents;
   cr.closing-=cents;
   if(date<from){d.opening+=cents;cr.opening-=cents;return;}
   d.debit+=cents;
   cr.credit+=cents;
   rows.push({id,date,action:c.action,debit,credit,cents});
  }
  switch(c.action){
   case "disposeEquipment":{
    if(date>to)break;
    const asset=register.get(c.assetId);
    if(!asset?.exit)throw Error("fields");
    const {book,total}=asset.schedule;
    post("accumulated","equipment",total);
    post(c.funds,"equipment",Math.min(book,c.cents));
    if(c.cents>book)post(c.funds,"disposal",c.cents-book);
    if(book>c.cents)post("disposal","equipment",book-c.cents);
    if(date>=from)retired.push({reference:c.reference,asset:asset.reference,date,book,proceeds:c.cents});
    break;
   }
   case "vatPayment":post("vat",c.funds,c.cents);break;
   case "capitalFlow":{
    if(date>to)break;
    if(c.kind==="borrow")post(funds,"loan",c.cents);
    else if(c.kind==="contribute")post(funds,"capital",c.cents);
    else if(c.kind==="draw")post("capital",funds,c.cents);
    else if(c.kind==="repay"){
     const interest=c.interestCents??0;
     post("loan",funds,c.cents-interest);
     post("expense",funds,interest);
    }
    else {
     const months=c.months??0;
     const asset=register.get(id);
     if(!asset)throw Error("fields");
     const {schedule}=asset;
     if(!asset.exit)assetsHeld.push({reference:c.reference,note:c.note,acquired:date,cost:c.cents,book:schedule.book,months});
     post("equipment",funds,c.cents);
     for(const charge of schedule.charges){
      date=charge.date;
      post("depreciation","accumulated",charge.cents);
     }
    }
    break;
   }
   case "moveFunds":post(c.toFund,c.fromFund,c.cents);break;
   case "openingDebt":
    if(c.direction==="in")post("receivable","capital",c.cents);
    else post("capital","payable",c.cents);
    break;
   case "openingFunds":post(c.funds,"capital",c.cents);break;
   case "receive":{
    wheatLots.set(c.lot,add("wheat",c.lot,c.supplier,c.qty,c.cents));
    const paid=c.paidCents??c.cents;
    post("wheat",funds,paid);
    post("wheat","payable",c.cents-paid);
    break;
   }
   case "make":{
    const inputs=[c,...(c.extras??[])];
    const cost=inputs.reduce((n,i)=>n+take(wheatLots.get(i.source),i.used,i.source),0);
    const pool=add("goods",c.lot,inputs.map(i=>i.source).join(", "),c.qty+(c.bran??0),cost,c.bran);
    production.set(id,pool);
    audit.make(id,c.lot,pool.qty);
    origin.set(pool,c.lot);
    weights.set(id,pool.qty);
    goods.set(c.lot,pool);
    if(c.bran)goods.set(c.lot+"-B",pool);
    post("goods","wheat",cost);
    break;
   }
   case "batchCost":{
    const split=splitPayment(c,weights);
    audit.payment(date,c,split);
    for(const [batch,amount] of split){
    const pool=production.get(batch);
    if(!pool||pool.used)throw Error("stock");
    const row=holdings.get(pool);
    if(!row)throw Error("stock");
    pool.cost+=amount;
    if(date<=to)row.cents+=amount;
    }
    post("goods",funds,c.cents);
    break;
   }
   case "transfer":{
    const source=goods.get(c.lot);
    const batch=source&&origin.get(source);
    if(!batch)throw Error("stock");
    const cost=take(source,c.qty,c.lot);
    const dispatch=add("shop",c.lot,c.customer,c.qty,cost);
    origin.set(dispatch,batch);
    sent.set(id,dispatch);
    shopCosts.set(id,cost);
    post("shop","goods",cost);
    break;
   }
   case "shopReturn":{
    const dispatch=sent.get(c.dispatchId);
    const cost=take(dispatch,c.qty,c.lot);
    const original=dispatch&&holdings.get(dispatch);
    if(!original)throw Error("stock");
    const batch=dispatch&&origin.get(dispatch);
    if(!batch)throw Error("stock");
    const returned=add("goods",c.lot,original.source+" · "+original.lot,c.qty,cost);
    origin.set(returned,batch);
    goods.set(c.lot,returned);
    post("goods","shop",cost);
    break;
   }
   case "sell":{
    const paid=c.paidCents??c.cents;
    const tax=vatIncluded(c);
    if(date>=from&&date<=to){
     const rate=c.vatBps??0;
     const group=byRate.get(rate)??{rate,count:0,gross:0,tax:0,net:0};
     group.count++;
     group.gross+=c.cents;
     group.tax+=tax;
     group.net+=c.cents-tax;
     byRate.set(rate,group);
    }
    post("receivable","revenue",c.cents-tax);
    post("receivable","vat",tax);
    post(funds,"receivable",paid);
    post("cost","goods",take(goods.get(c.lot),c.qty,c.lot));
    break;
   }
   case "settle":
    if(c.direction==="in")post(funds,"receivable",c.cents);
    else post("payable",funds,c.cents);
    break;
   case "expensePlan":
   case "expense":{
    const plan=plans.get(c.action==="expensePlan"?id:c.schedule??id);
    if(!plan){if(c.action==="expensePlan")throw Error("schedule");post("expense",funds,c.cents);break;}
    const due=plan.salary?"wagesDue":"accrued";
    const charge=plan.salary?"salary":"expense";
    if(c.action==="expense")post(due,funds,c.cents);
    if(id!==plan.id)break;
    // Reclassify advances per schedule so one prepayment never hides another liability.
    const openingAdvance=Math.max(0,plan.paidBefore-plan.opening);
    const closingAdvance=Math.max(0,plan.paidThrough-plan.opening-plan.period);
    date="";
    post(charge,due,plan.opening);
    post("prepaid",due,openingAdvance);
    date=to;
    post(charge,due,plan.period);
    if(closingAdvance>openingAdvance)post("prepaid",due,closingAdvance-openingAdvance);
    else post(due,"prepaid",openingAdvance-closingAdvance);
    break;
   }
  }
 }
 const sum=(field:"debit"|"credit"|"closing")=>accounts.reduce((n,a)=>n+trial[a][field],0);
 if(sum("closing")!==0||sum("debit")!==sum("credit")||!Number.isSafeInteger(sum("debit")))throw Error("balance");
 rows.sort((a,b)=>a.date.localeCompare(b.date));
 const {loan,equipment,accumulated,depreciation,salary,wagesDue,accrued,prepaid,cash,bank,mobile,capital,receivable,wheat,goods:products,shop,payable,vat,revenue,cost,expense}=trial;
 const liquid=[cash,bank,mobile];
 const flow={opening:0,incoming:0,outgoing:0,closing:0};
 for(const a of liquid){flow.opening+=a.opening;flow.incoming+=a.debit;flow.outgoing+=a.credit;flow.closing+=a.closing;}
 // Transfers affect individual accounts, never external receipts or payments.
 const transferred=rows.reduce((n,r)=>r.action==="moveFunds"?n+r.cents:n,0);
 flow.incoming-=transferred;
 flow.outgoing-=transferred;
 if(flow.opening+flow.incoming-flow.outgoing!==flow.closing)throw Error("balance");
 // Classify actual payments separately from accrued costs and internal movements.
 const direct={sales:0,collections:0,wheat:0,suppliers:0,production:0,wages:0,expenses:0};
 for(const row of rows){
  if(row.credit==="receivable"){
   if(row.action==="sell")direct.sales+=row.cents;
   else direct.collections+=row.cents;
  }
  if(row.credit!=="cash"&&row.credit!=="bank"&&row.credit!=="mobile")continue;
  if(row.action==="receive")direct.wheat+=row.cents;
  if(row.action==="settle")direct.suppliers+=row.cents;
  if(row.action==="batchCost")direct.production+=row.cents;
  if(row.action==="expense"){
   if(row.debit==="wagesDue")direct.wages+=row.cents;
   else direct.expenses+=row.cents;
  }
 }
 const vatPayments=unique.flatMap(event=>{
  const c=event.command;
  if(c.action!=="vatPayment")return [];
  const date=businessDay(event);
  return date>=from&&date<=to?[{date,reference:c.reference,funds:c.funds,cents:c.cents}]:[];
 });
 const taxes=Array.from(byRate.values()).sort((a,b)=>a.rate-b.rate);
 const ownerMovement=capital.credit-capital.debit;
 const interestPaid=rows.reduce((n,r)=>r.action==="capitalFlow"&&r.debit==="expense"?n+r.cents:n,0);
 const proceeds=retired.reduce((n,r)=>n+r.proceeds,0);
 const gain=trial.disposal.credit-trial.disposal.debit;
 const financing=ownerMovement+loan.credit-loan.debit,investing=proceeds-equipment.debit;
 const breakdownValid=gain===retired.reduce((n,r)=>n+r.proceeds-r.book,0)&&vatPayments.reduce((sum,p)=>sum+p.cents,0)===vat.debit&&proceeds+capital.credit+loan.credit+direct.sales+direct.collections===flow.incoming&&
  capital.debit+vat.debit+interestPaid+loan.debit+equipment.debit+direct.wheat+direct.suppliers+direct.production+direct.wages+direct.expenses===flow.outgoing&&
  taxes.reduce((n,g)=>n+g.tax,0)===vat.credit&&taxes.reduce((n,g)=>n+g.net,0)===revenue.credit;
 const through=unique.filter(e=>e.command.action==="openingFunds"||e.command.action==="openingDebt"||businessDay(e)<=to);
 const loans=openLoans(through);
 const capitalControl=through.reduce((balance,{command:c})=>{
  if(c.action==="openingFunds")return balance-c.cents;
  if(c.action==="openingDebt")return balance+(c.direction==="in"?-c.cents:c.cents);
  if(c.action==="capitalFlow"&&c.kind==="contribute")return balance-c.cents;
  if(c.action==="capitalFlow"&&c.kind==="draw")return balance+c.cents;
  return balance;
 },0);
 const schedules=scheduleBalances(plans);
 const oneTime=through.reduce((sum,event)=>{
  const c=event.command;
  return c.action==="expense"&&!c.schedule&&!c.frequency&&businessDay(event)>=from?sum+c.cents:sum;
 },0);
 const scheduleMatch=trial.wagesDue.opening===schedules.opening.wagesDue&&
  trial.accrued.opening===schedules.opening.accrued&&trial.prepaid.opening===schedules.opening.prepaid&&
  salary.debit===schedules.wages&&expense.debit===oneTime+schedules.other+interestPaid&&
  direct.wages===schedules.paidWages&&direct.expenses===oneTime+schedules.paidOther;
 const expected={...schedules.closing,...fundBalances(through),vat:0-salesVatDue(through),capital:capitalControl,loan:Array.from(loans.values()).reduce((n,l)=>n-l.due,0),
  equipment:assetsHeld.reduce((n,a)=>n+a.cost,0),accumulated:assetsHeld.reduce((n,a)=>n+a.book-a.cost,0),receivable:0,payable:0,wheat:0,goods:0,shop:0};
 const inventory=Array.from(holdings.values()).filter(r=>r.qty||r.cents||r.bran);
 for(const r of inventory)expected[r.account]+=r.cents;
 const stockValid=inventory.every(r=>r.qty>0&&r.cents>=0&&r.bran>=0&&r.bran<=r.qty);
 // Opening balances carry no original invoice date. Keep their age unknown.
 const openings=new Set(through.filter(e=>e.command.action==="openingDebt").map(e=>e.id));
 let settlementsValid=true;
 const outstanding=balances(through,()=>{settlementsValid=false});
 const cutoff=Date.parse(to);
 const aging={in:[0,0,0,0],out:[0,0,0,0]};
 const invoices=Array.from(outstanding.values(),invoice=>{
  const days=openings.has(invoice.id)?null:(cutoff-Date.parse(invoice.date))/86400000;
  const bucket=days===null?3:days<30?0:days<60?1:2;
  aging[invoice.direction][bucket]+=invoice.due;
  return {...invoice,days};
 });
 for(const invoice of invoices){
  if(invoice.direction==="in")expected.receivable+=invoice.due;
  else expected.payable-=invoice.due;
 }
 const checks=(Object.keys(expected) as (keyof typeof expected)[]).map(account=>({
  account,expected:expected[account],difference:trial[account].closing-expected[account]
 }));
 // Signed trial movements translate accrual earnings to external operating cash.
 const adjustments={
  customers:receivable.opening-receivable.closing,
  inventory:wheat.opening+products.opening+shop.opening-wheat.closing-products.closing-shop.closing,
  advances:prepaid.opening-prepaid.closing,
  suppliers:payable.opening-payable.closing,
  obligations:wagesDue.opening+accrued.opening-wagesDue.closing-accrued.closing,
  tax:vat.opening-vat.closing
 };
 const gross=revenue.credit-cost.debit;
 const result=gross+gain-depreciation.debit-expense.debit-salary.debit;
 const operatingCash=Object.values(adjustments).reduce((n,v)=>n+v,result-gain+depreciation.debit);
 const openingEquity=0-capital.opening-revenue.opening-cost.opening-expense.opening-salary.opening-depreciation.opening-trial.disposal.opening;
 const closingEquity=0-capital.closing-revenue.closing-cost.closing-expense.closing-salary.closing-depreciation.closing-trial.disposal.closing;
 const statementsMatch=Number.isSafeInteger(operatingCash)&&operatingCash+investing+financing===flow.incoming-flow.outgoing&&
  Number.isSafeInteger(closingEquity)&&openingEquity+ownerMovement+result===closingEquity;
 const trade=tradeStatements(through,from,outstanding,trial);
 const movement=capitalMovement(through,register,from,to);
 const capitalValid=capitalMatches(movement,trial,financing,investing,interestPaid);
 const fundActivity=fundMovement(through,from);
 const fundsValid=fundsMatch(fundActivity,trial,flow,transferred);
 const payments=audit.finish(direct.production);
 const batchStock=new Map<string,{factory:number;shop:number}>();
 for(const [pool,lot] of origin){
  const row=holdings.get(pool);
  if(!row)throw Error("stock");
  if(!row.cents)continue;
  const balance=batchStock.get(lot)??{factory:0,shop:0};
  if(row.account==="shop")balance.shop+=row.cents;
  else balance.factory+=row.cents;
  batchStock.set(lot,balance);
 }
 const wheatFlow=wheatMovement(unique,from,to);
 const wheatValid=wheatMatches(wheatFlow,wheat,inventory);
 const codes=branchCodes(through);
 trialBalance(trial,codes);
 const shopFlow=shopMovement(through,from,shopCosts,inventory,rows,shop);
 const salesBook=salesRegister(through,from,rows,vat);
 const reconciled=shopFlow.valid&&salesBook.valid&&wheatValid&&payments.valid&&fundsValid&&capitalValid&&trade.matches&&scheduleMatch&&vat.closing<=0&&breakdownValid&&settlementsValid&&statementsMatch&&stockValid&&checks.every(row=>Number.isSafeInteger(row.expected)&&row.difference===0);
 return {shopFlow,register:salesBook,wheatFlow,wheatValid,payments,batchStock,fundActivity,fundsValid,movement,capitalValid,trade,schedules,oneTime,scheduleMatch,retired,proceeds,gain,vatPayments,ownerMovement,interestPaid,assetsHeld,loans,investing,financing,taxes,direct,invoices,aging,settlementsValid,codes,inventory,stockValid,checks,reconciled,flow,transferred,capital:0-capital.closing,trial,rows,debits:sum("debit"),credits:sum("credit"),
  gross,result,adjustments,operatingCash,openingEquity,closingEquity,statementsMatch,netCash:flow.incoming-flow.outgoing,
  assets:equipment.closing+accumulated.closing+prepaid.closing+flow.closing+receivable.closing+wheat.closing+products.closing+shop.closing,
  liabilities:0-loan.closing-accrued.closing-wagesDue.closing-payable.closing-vat.closing,earnings:0-revenue.closing-cost.closing-expense.closing-salary.closing-depreciation.closing-trial.disposal.closing};
}

// Display same-day postings in journal order even when a later sync added
// an earlier business date. Never reorder the source used for inventory costing.
export function accountActivity(report:ReturnType<typeof ledger>,account:Account){
 const trial=report.trial[account];
 let balance=trial.opening,debit=0,credit=0;
 const lines=report.rows
  .filter(row=>row.debit===account||row.credit===account)
  .sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0)
  .map(row=>{
   const incoming=row.debit===account;
   if(incoming)debit+=row.cents;
   else credit+=row.cents;
   balance+=incoming?row.cents:-row.cents;
   if(!Number.isSafeInteger(balance))throw Error("closeMismatch");
   return {...row,balance,opposite:incoming?row.credit:row.debit};
  });
 if(balance!==trial.closing||debit!==trial.debit||credit!==trial.credit)throw Error("closeMismatch");
 return lines;
}

export function countedDifference(input:string,closing:number){
 const value=input.trim();
 if(!value)return undefined;
 if(!/^-?\d+(?:[.,]\d{1,2})?$/.test(value))return null;
 const [whole,part=""]=value.replace(/^-/,"").split(/[.,]/);
 const cents=(Number(whole)*100+Number(part.padEnd(2,"0")))*(value.startsWith("-")?-1:1);
 return Number.isSafeInteger(cents)&&Number.isSafeInteger(cents-closing)?cents-closing:null;
}
