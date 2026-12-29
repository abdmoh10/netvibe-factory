import {recurringCosts} from "./accruals";
import {balances,fundBalances,batches,businessDay,vatIncluded,type State} from "./domain";
import type {Scope} from "./access";

export const chart = {
 salary:["Salary expense","የደመወዝ ወጪ"],wagesDue:["Salary due","ተከፋይ ደመወዝ"],
 accrued:["Accrued expenses","ያልተከፈለ ወጪ"],prepaid:["Prepaid expenses","ቅድሚያ የተከፈለ ወጪ"],
 bank:["Bank","ባንክ"],mobile:["Mobile money","የሞባይል ገንዘብ"],capital:["Opening capital","መነሻ ካፒታል"],
 cash:["Cash","ጥሬ ገንዘብ"], receivable:["Customers due","ደንበኞች የሚከፍሉት"],
 wheat:["Wheat","ስንዴ"], goods:["Mill products","የወፍጮ ምርት"], shop:["Stock at shops","በሱቅ ያለ ክምችት"],
 payable:["Suppliers due","ለአቅራቢዎች የሚከፈል"], vat:["VAT payable","ተከፋይ ተ.እ.ታ"],
 revenue:["Net sales","የተጣራ ሽያጭ"], cost:["Cost of sales","የተሸጠ ምርት ወጪ"], expense:["Other expenses","ሌሎች ወጪዎች"]
} as const;
type Account = keyof typeof chart;
export const accounts=Object.keys(chart) as Account[];
type Posting={id:string;date:string;action:string;debit:Account;credit:Account;cents:number};
type Pool={qty:number;cost:number;used:number};
function draw(pool:Pool|undefined,qty:number){
 if(!pool || qty<=0 || pool.used+qty>pool.qty)throw Error("stock");
 const amount=({cost,qty,used}:Pool)=>Number((BigInt(cost)*BigInt(used)+BigInt(Math.floor(qty/2)))/BigInt(qty));
 const previous=amount(pool);
 pool.used+=qty;
 return amount(pool)-previous;
}

// Rebuild only from a single authenticated branch journal, never from queued forms.
export function ledger(scope:Scope,events:State["events"],from:string,to:string){
 if(scope.industry!=="mill"||scope.role!=="owner")throw Error("denied");
 if(!from||!to||from>to)throw Error("period");
 const seen=new Map<string,string>();
 const unique=events.filter(e=>{
  const value=JSON.stringify(e);
  if(seen.has(e.id)){
   if(seen.get(e.id)!==value)throw Error("duplicate");
   return false;
  }
  seen.set(e.id,value);
  return true;
 });
 const {plans}=recurringCosts(unique,from,to);
 const costs=new Map(batches(unique).map(b=>[b.lot,b.cost]));
 const goods=new Map<string,Pool>(),sent=new Map<string,Pool>();
 const rows:Posting[]=[];
 const trial=Object.fromEntries(accounts.map(a=>[a,{opening:0,debit:0,credit:0,closing:0}])) as Record<Account,{opening:number;debit:number;credit:number;closing:number}>;
 for(const event of unique){
  const {command:c,id}=event;
  let date=c.action==="openingDebt"||c.action==="openingFunds"?"":businessDay(event);
  const funds=("funds" in c && c.funds)||"cash";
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
   case "moveFunds":post(c.toFund,c.fromFund,c.cents);break;
   case "openingDebt":
    if(c.direction==="in")post("receivable","capital",c.cents);
    else post("capital","payable",c.cents);
    break;
   case "openingFunds":post(c.funds,"capital",c.cents);break;
   case "receive":{
    const paid=c.paidCents??c.cents;
    post("wheat",funds,paid);
    post("wheat","payable",c.cents-paid);
    break;
   }
   case "make":{
    const cost=costs.get(c.lot);
    if(cost===undefined)throw Error("stock");
    const pool={cost,qty:c.qty+(c.bran??0),used:0};
    goods.set(c.lot,pool);
    if(c.bran)goods.set(c.lot+"-B",pool);
    post("goods","wheat",cost);
    break;
   }
   case "transfer":{
    const cost=draw(goods.get(c.lot),c.qty);
    sent.set(id,{cost,qty:c.qty,used:0});
    post("shop","goods",cost);
    break;
   }
   case "shopReturn":{
    const cost=draw(sent.get(c.dispatchId),c.qty);
    goods.set(c.lot,{cost,qty:c.qty,used:0});
    post("goods","shop",cost);
    break;
   }
   case "sell":{
    const paid=c.paidCents??c.cents;
    post("receivable","revenue",c.cents-vatIncluded(c));
    post("receivable","vat",vatIncluded(c));
    post(funds,"receivable",paid);
    post("cost","goods",draw(goods.get(c.lot),c.qty));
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
 const {salary,wagesDue,accrued,prepaid,cash,bank,mobile,capital,receivable,wheat,goods:products,shop,payable,vat,revenue,cost,expense}=trial;
 const liquid=[cash,bank,mobile];
 const flow={opening:0,incoming:0,outgoing:0,closing:0};
 for(const a of liquid){flow.opening+=a.opening;flow.incoming+=a.debit;flow.outgoing+=a.credit;flow.closing+=a.closing;}
 // Transfers affect individual accounts, never external receipts or payments.
 const transferred=rows.reduce((n,r)=>r.action==="moveFunds"?n+r.cents:n,0);
 flow.incoming-=transferred;
 flow.outgoing-=transferred;
 if(flow.opening+flow.incoming-flow.outgoing!==flow.closing)throw Error("balance");
 const through=unique.filter(e=>e.command.action==="openingFunds"||e.command.action==="openingDebt"||businessDay(e)<=to);
 const expected={...fundBalances(through),receivable:0,payable:0};
 for(const invoice of balances(through).values()){
  if(invoice.direction==="in")expected.receivable+=invoice.due;
  else expected.payable-=invoice.due;
 }
 const checks=(Object.keys(expected) as (keyof typeof expected)[]).map(account=>({
  account,expected:expected[account],difference:trial[account].closing-expected[account]
 }));
 const reconciled=checks.every(row=>Number.isSafeInteger(row.expected)&&row.difference===0);
 return {checks,reconciled,flow,transferred,capital:0-capital.closing,trial,rows,debits:sum("debit"),credits:sum("credit"),
  result:revenue.credit-cost.debit-expense.debit-salary.debit,netCash:flow.incoming-flow.outgoing,
  assets:prepaid.closing+flow.closing+receivable.closing+wheat.closing+products.closing+shop.closing,
  liabilities:0-accrued.closing-wagesDue.closing-payable.closing-vat.closing,earnings:0-revenue.closing-cost.closing-expense.closing-salary.closing};
}

export function countedDifference(input:string,closing:number){
 const value=input.trim();
 if(!value)return undefined;
 if(!/^-?\d+(?:[.,]\d{1,2})?$/.test(value))return null;
 const [whole,part=""]=value.replace(/^-/,"").split(/[.,]/);
 const cents=(Number(whole)*100+Number(part.padEnd(2,"0")))*(value.startsWith("-")?-1:1);
 return Number.isSafeInteger(cents)&&Number.isSafeInteger(cents-closing)?cents-closing:null;
}
