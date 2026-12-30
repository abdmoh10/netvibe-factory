import {businessDay,type State} from "./domain";

type Line={id:string;date:string;action:string;debit:string;credit:string;cents:number};
type Balance={opening:number;credit:number;debit:number;closing:number};

// Input is the de-duplicated branch journal through the cutoff, in acceptance order.
// Payment confirmations refer to what was known THEN, even if a later sync
// brings in sales with an earlier business date.
export function salesRegister(events:State["events"],from:string,rows:Line[],vat:Balance){
 const receipts:{id:string;customer:string;lot:string;date:string;gross:number;rate:number;tax:number;net:number;paid:number;credit:number}[]=[];
 const refs=new Set<string>();
 const expected=new Map<string,number>();
 const key=(l:Line)=>JSON.stringify([l.id,l.date,l.action,l.debit,l.credit]);
 let valid=true,due=0,opening=0,charged=0,paidOut=0;
 for(const e of events){
  const c=e.command;
  if(c.action!=="sell"&&c.action!=="vatPayment")continue;
  const date=businessDay(e);
  const expect=(debit:string,credit:string,cents:number)=>{
   if(cents)expected.set(key({id:e.id,action:c.action,date,debit,credit,cents}),cents);
  };
  if(c.action==="vatPayment"){
   const ref=c.reference.toLowerCase();
   if(c.before!==due||c.cents>due||refs.has(ref))valid=false;
   refs.add(ref);
   due-=c.cents;
   if(date<from)opening-=c.cents;
   else{
    paidOut+=c.cents;
    expect("vat",c.funds,c.cents);
   }
  }else{
   const rate=c.vatBps??0;
   const divisor=10000+rate;
   // Half up, with integer numerator bounded by the per-sale input limits.
   const tax=Math.floor((c.cents*rate+Math.floor(divisor/2))/divisor);
   due+=tax;
   if(date<from)opening+=tax;
   else{
    const paid=c.paidCents??c.cents;
    const net=c.cents-tax;
    charged+=tax;
    receipts.push({id:e.id,customer:c.customer,lot:c.lot,date,gross:c.cents,rate,tax,net,paid,credit:c.cents-paid});
    expect("receivable","revenue",net);
    expect("receivable","vat",tax);
    expect(c.funds??"cash","receivable",paid);
   }
  }
  if(!Number.isSafeInteger(due))valid=false;
 }
 for(const row of rows){
  if(row.debit!=="vat"&&row.credit!=="vat"&&row.credit!=="revenue"&&
   !(row.action==="sell"&&row.credit==="receivable"))continue;
  const k=key(row);
  if(expected.get(k)!==row.cents)valid=false;
  expected.delete(k);
 }
 valid=valid&&!expected.size&&opening===-vat.opening&&charged===vat.credit&&paidOut===vat.debit&&due===-vat.closing;
 receipts.sort((a,b)=>b.date.localeCompare(a.date));
 return {receipts,valid};
}
