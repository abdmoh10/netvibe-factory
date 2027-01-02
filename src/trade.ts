import {businessDay,type balances,type State} from "./domain";

type Totals={opening:number;gross:number;immediate:number;settled:number;closing:number};
type Line={date:string;invoice:string;lot:string;reference:string;gross:number;paid:number;balance:number};
type Statement=Totals & {key:string;party:string;registered:boolean;direction:"in"|"out";lines:Line[]};
type Control={opening:number;debit:number;credit:number;closing:number};
const empty=():Totals=>({opening:0,gross:0,immediate:0,settled:0,closing:0});

// The ledger supplies distinct accepted events through the cutoff for one branch.
// Show positive amounts due on both sides. Only credit purchases enter payables.
export function tradeStatements(through:State["events"],from:string,outstanding:ReturnType<typeof balances>,
 trial:{receivable:Control;payable:Control}){
 const groups=new Map<string,Statement>();
 const invoices=new Map<string,{group:Statement;lot:string;due:number;date:string}>();
 let valid=true;
 for(const event of through){
  const c=event.command;
  if(c.action==="settle"){
   const row=invoices.get(c.invoice);
   const date=businessDay(event);
   if(!row||row.group.direction!==c.direction||row.date>date||row.due!==c.before||c.cents<=0||row.due<c.cents){
    valid=false;
    continue;
   }
   row.due-=c.cents;
   if(date<from)row.group.opening-=c.cents;
   else{
    row.group.settled+=c.cents;
    row.group.lines.push({date,invoice:c.invoice,lot:row.lot,reference:c.reference,gross:0,paid:c.cents,balance:0});
   }
   continue;
  }
  if(c.action!=="openingDebt"&&c.action!=="sell"&&c.action!=="receive")continue;
  const direction=c.action==="openingDebt"?c.direction:c.action==="sell"?"in":"out";
  const party=c.action==="openingDebt"?c.party:c.action==="sell"?c.customer:c.supplier;
  const registered=c.action==="sell"?c.destinationId:undefined;
  const key=JSON.stringify([direction,registered??null,registered?null:party]);
  const group:Statement=groups.get(key)??{...empty(),key,party,registered:!!registered,direction,lines:[]};
  groups.set(key,group);
  const date=c.action==="openingDebt"?"":businessDay(event);
  const lot=c.action==="openingDebt"?c.reference:c.lot;
  const paid=c.action==="openingDebt"?0:c.paidCents??c.cents;
  const due=c.cents-paid;
  if(due<0||paid<0)valid=false;
  invoices.set(event.id,{group,lot,date,due});
  if(date<from)group.opening+=due;
  else{
   group.gross+=c.cents;
   group.immediate+=paid;
   group.lines.push({date,invoice:event.id,lot,reference:"",gross:c.cents,paid,balance:0});
  }
 }
 const totals={in:empty(),out:empty()};
 let openCount=0;
 for(const [id,row] of invoices){
  if(!row.due)continue;
  openCount++;
  const open=outstanding.get(id);
  if(!open||row.due!==open.due||row.group.direction!==open.direction)valid=false;
  row.group.closing+=row.due;
 }
 const statements:Statement[]=[];
 for(const group of groups.values()){
  if(!group.opening&&!group.lines.length&&!group.closing)continue;
  statements.push(group);
  let running=group.opening;
  group.lines.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  for(const line of group.lines){
   running+=line.gross-line.paid;
   line.balance=running;
   if(running<0||!Number.isSafeInteger(running))valid=false;
  }
  if(running!==group.closing)valid=false;
  const total=totals[group.direction];
  for(const field of ["opening","gross","immediate","settled","closing"] as const){
   total[field]+=group[field];
   if(!Number.isSafeInteger(total[field]))valid=false;
  }
 }
 const {receivable:r,payable:p}=trial;
 const {in:a,out:b}=totals;
 const matches=valid&&openCount===outstanding.size&&
  a.opening===r.opening&&a.gross===r.debit&&a.immediate+a.settled===r.credit&&a.closing===r.closing&&
  b.opening===-p.opening&&b.gross-b.immediate===p.credit&&b.settled===p.debit&&b.closing===-p.closing;
 return {statements,totals,matches};
}
