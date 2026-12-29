import {apply,balances,type State} from "./domain";
import {ledger} from "./ledger";
import {millScenario} from "./millScenario";

export const demoSite={tenant:"sample",branch:"sample",industry:"mill",role:"owner"} as const;
export const demoDay="2026-12-29";

// No session, persistence, or API. Run the same commands as the recovery drill.
export async function demoMill(full:boolean){
 const state:State={lots:[],events:[]};
 const steps:State[]=[];
 const ids=await millScenario(async(role,original)=>{
  if(full&&original.action==="settle"&&original.direction==="in")return "";
  const command=full&&original.action==="sell"?{...original,paidCents:original.cents}:original;
  const id=String(state.events.length+1).padStart(8,"0")+"-0000-4000-8000-000000000000";
  apply({...demoSite,role},state,{id,actor:role,time:demoDay+"T08:00:00Z",command});
  if(command.action==="receive"||command.action==="make"||command.action==="taxRates"||
     command.action==="shopReturn"||command.action==="sell"||command.action==="expense"){
   steps.push({events:[...state.events],lots:state.lots.map(l=>({...l}))});
  }
  return id;
 });
 return steps.map(snapshot=>{
  const due=balances(snapshot.events);
  return {snapshot,statement:ledger(demoSite,snapshot.events,demoDay,demoDay),
   owed:due.get(ids.sale)?.due??0,payable:due.get(ids.invoice)?.due??0,sale:ids.sale};
 });
}
