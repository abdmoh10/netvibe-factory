import {businessDay,type State} from "./domain";

type Plan={
 id:string; start:string; cents:number; note:string; salary:boolean;
 frequency:"daily"|"monthly"; stop?:string; skipped:Set<string>;
 paidBefore:number; paidThrough:number; opening:number; period:number;
};
function index(date:string,monthly:boolean){
 return monthly ? Number(date.slice(0,4))*12+Number(date.slice(5,7))-1 : Date.parse(date)/86400000;
}
// Cumulative rounding ensures adjacent reports partition a whole month exactly.
function earned(plan:Plan,date:string,before:boolean){
 const monthly=plan.frequency==="monthly";
 const start=index(plan.start,monthly);
 const current=index(date,monthly);
 const last=plan.stop?Math.min(current,index(plan.stop,monthly)-1):current;
 if(last<start)return 0;
 let amount=(last-start+1)*plan.cents;
 for(const skipped of plan.skipped){
  const n=index(skipped,monthly);
  if(n>=start&&n<=last)amount-=plan.cents;
 }
 if(current===last&&!plan.skipped.has(date.slice(0,monthly?7:10))){
  if(monthly){
   const end=new Date(date);
   end.setUTCMonth(end.getUTCMonth()+1,0);
   const days=Number(date.slice(8,10))-(before?1:0);
   amount+=Math.round(plan.cents*days/end.getUTCDate())-plan.cents;
  }else if(before)amount-=plan.cents;
 }
 return amount;
}

export function recurringCosts(events:State["events"],from:string,to:string){
 const plans=new Map<string,Plan>();
 for(const entry of events){
  const c=entry.command;
  if(c.action==="expense"||c.action==="expensePlan"){
   const date=businessDay(entry);
   if(c.frequency)plans.set(entry.id,{id:entry.id,start:date,cents:c.cents,note:c.note,
    salary:!!c.salary,frequency:c.frequency,skipped:new Set(),paidBefore:0,paidThrough:0,opening:0,period:0});
   if(c.action==="expensePlan")continue;
   const plan=plans.get(c.schedule??entry.id);
   if(!plan)continue;
   if(date<from)plan.paidBefore+=c.cents;
   if(date<=to)plan.paidThrough+=c.cents;
  }else if(c.action==="skipExpense"||c.action==="stopExpense"){
   const plan=plans.get(c.schedule);
   if(!plan)continue;
   if(c.action==="stopExpense")plan.stop=c.dueDate;
   else plan.skipped.add(c.dueDate.slice(0,plan.frequency==="monthly"?7:10));
  }
 }
 const expenses=new Map<string,number>();
 let total=0,monthly=0;
 for(const plan of plans.values()){
  plan.opening=earned(plan,from,true);
  plan.period=earned(plan,to,false)-plan.opening;
  if(plan.period)expenses.set(plan.note,(expenses.get(plan.note)??0)+plan.period);
  total+=plan.period;
  if(plan.frequency==="monthly")monthly+=plan.period;
 }
 return {plans,expenses,total,monthly};
}

// Positive balances are amounts owed. Negative balances are advances.
// Keep each schedule separate even when the names or categories match.
export function scheduleBalances(plans:Map<string,Plan>){
 const opening={wagesDue:0,accrued:0,prepaid:0};
 const closing={...opening};
 let wages=0,other=0,paidWages=0,paidOther=0;
 const lines=[];
 for(const plan of plans.values()){
  const before=plan.opening-plan.paidBefore;
  const paid=plan.paidThrough-plan.paidBefore;
  const after=before+plan.period-paid;
  if(![before,paid,after,plan.period].every(Number.isSafeInteger)||paid<0)throw Error("amount");
  if(!before&&!paid&&!plan.period)continue;
  const account=plan.salary?"wagesDue":"accrued";
  opening[account]-=Math.max(before,0);
  closing[account]-=Math.max(after,0);
  opening.prepaid+=Math.max(-before,0);
  closing.prepaid+=Math.max(-after,0);
  if(plan.salary){wages+=plan.period;paidWages+=paid;}
  else{other+=plan.period;paidOther+=paid;}
  lines.push({id:plan.id,note:plan.note,salary:plan.salary,frequency:plan.frequency,
   before,charge:plan.period,paid,after});
 }
 return {opening,closing,wages,other,paidWages,paidOther,lines};
}
