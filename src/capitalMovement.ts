import {businessDay,type State} from "./domain";
import type {equipmentRegister} from "./equipment";

type Balance={opening:number;debit:number;credit:number;closing:number};
type Trial=Record<"equipment"|"accumulated"|"depreciation"|"loan"|"capital"|"disposal",Balance>;
type Debt={reference:string;opening:number;borrowed:number;principal:number;interest:number;closing:number};
type Asset={reference:string;note:string;acquired:string;months:number;cost:number;opening:number;added:number;charge:number;removed:number;closing:number;exit?:{reference:string;date:string;proceeds:number}};

// Compute elapsed full months independently of the posted monthly schedule.
// Disposal excludes its entire month, even on the final calendar day.
function cumulative(acquired:string,cost:number,months:number,cutoff:string,inclusive:boolean){
 const month=(date:string)=>Number(date.slice(0,4))*12+Number(date.slice(5,7));
 const lastDay=new Date(Date.UTC(Number(cutoff.slice(0,4)),Number(cutoff.slice(5,7)),0)).getUTCDate();
 const complete=month(cutoff)-month(acquired)-(inclusive&&Number(cutoff.slice(8))===lastDay?0:1);
 return Math.round(cost*Math.min(months,Math.max(0,complete))/months);
}

export function capitalMovement(through:State["events"],register:ReturnType<typeof equipmentRegister>,from:string,to:string){
 const debts=new Map<string,Debt>();
 const assets:Asset[]=[];
 const funds={contributed:0,drawn:0,borrowed:0,principal:0,interest:0,opening:0,closing:0};
 const equipment={opening:0,openingDep:0,added:0,charge:0,removed:0,removedDep:0,proceeds:0,gain:0,loss:0,closing:0,closingDep:0};
 for(const e of through){
  const c=e.command;
  if(c.action!=="capitalFlow")continue;
  const current=businessDay(e)>=from;
  if(c.kind==="borrow"){
   debts.set(e.id,{reference:c.reference,opening:current?0:c.cents,borrowed:current?c.cents:0,principal:0,interest:0,closing:c.cents});
  }else if(c.kind==="repay"){
   const debt=debts.get(c.loanId??"");
   const interest=c.interestCents??0,principal=c.cents-interest;
   if(!debt||principal<0||principal>debt.closing)throw Error("fields");
   debt.closing-=principal;
   if(current){debt.principal+=principal;debt.interest+=interest;}
   else debt.opening-=principal;
  }else if(current&&c.kind==="contribute")funds.contributed+=c.cents;
  else if(current&&c.kind==="draw")funds.drawn+=c.cents;
 }
 const loans:Debt[]=[];
 for(const debt of debts.values()){
  if(!debt.opening&&!debt.borrowed)continue;
  loans.push(debt);
  for(const key of ["opening","borrowed","principal","interest","closing"] as const)funds[key]+=debt[key];
 }
 for(const {acquired,cost,months,reference,note,exit} of register.values()){
  if(exit&&exit.date<from)continue;
  const added=acquired>=from?cost:0;
  const prior=cumulative(acquired,cost,months,from,false);
  const total=cumulative(acquired,cost,months,exit?.date??to,!exit);
  const charge=total-prior,opening=cost-added-prior,removed=exit?cost-total:0;
  equipment.opening+=cost-added;
  equipment.openingDep+=prior;
  equipment.added+=added;
  equipment.charge+=charge;
  if(exit){
   equipment.removed+=cost;
   equipment.removedDep+=total;
   equipment.proceeds+=exit.proceeds;
   equipment.gain+=Math.max(0,exit.proceeds-removed);
   equipment.loss+=Math.max(0,removed-exit.proceeds);
  }else{
   equipment.closing+=cost;
   equipment.closingDep+=total;
  }
  assets.push({reference,note,acquired,months,cost,opening,added,charge,removed,closing:exit?0:cost-total,exit});
 }
 return {funds,equipment,loans,assets};
}

export function capitalMatches(movement:ReturnType<typeof capitalMovement>,trial:Trial,financing:number,investing:number,interest:number){
 const {funds:f,equipment:e}=movement;
 const {loan,capital,equipment,accumulated,depreciation,disposal}=trial;
 return [...Object.values(f),...Object.values(e)].every(n=>Number.isSafeInteger(n)&&n>=0)&&
  f.opening===-loan.opening&&f.borrowed===loan.credit&&f.principal===loan.debit&&
  f.closing===-loan.closing&&f.opening+f.borrowed-f.principal===f.closing&&f.interest===interest&&
  f.contributed===capital.credit&&f.drawn===capital.debit&&
  financing===f.contributed-f.drawn+f.borrowed-f.principal&&investing===e.proceeds-e.added&&
  e.opening===equipment.opening&&e.openingDep===-accumulated.opening&&
  e.added===equipment.debit&&e.removed===equipment.credit&&e.removedDep===accumulated.debit&&
  e.charge===depreciation.debit&&e.charge===accumulated.credit&&
  e.gain===disposal.credit&&e.loss===disposal.debit&&
  e.closing===equipment.closing&&e.closingDep===-accumulated.closing;
}
