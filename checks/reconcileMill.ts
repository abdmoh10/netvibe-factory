import {businessDay, type State} from "../src/domain";
import {reconcilePeriod} from "../src/reconcilePeriod";

// Only call after replaying a complete isolated branch. Never log private rows.
export function reconcileMill(tenant:string,branch:string,state:State,asOf:string){
 const scope={tenant,branch,industry:"mill",role:"owner"} as const;
 const fail=():never=>{throw Error("Mill recovery reconciliation failed");};
 function checked(events:State["events"],end:string){
  try{return reconcilePeriod(scope,{lots:state.lots,events},end);}
  catch{return fail();}
 }
 const shop=new Map<string,number>();
 let closes=0;
 for(const [index,event] of state.events.entries()){
  const c=event.command;
  if(businessDay(event)>asOf)fail();
  if(c.action==="transfer")shop.set(event.id,c.qty);
  if(c.action==="shopReturn"){
   const remaining=(shop.get(c.dispatchId)??0)-c.qty;
   if(remaining<0)fail();
   shop.set(c.dispatchId,remaining);
  }
  if(c.action==="closePeriod"){
   // Recheck the journal that the owner had when closing, before later entries.
   if(c.entries!==index)fail();
   checked(state.events.slice(0,index),c.through);
   closes++;
  }
 }
 const report=checked(state.events,asOf);
 const stock=new Map(state.lots.map(l=>[l.lot,l.qty]));
 if(stock.size!==state.lots.length)fail();
 function match(map:Map<string,number>,key:string,qty:number){
  if(map.get(key)!==qty)fail();
  map.delete(key);
 }
 for(const row of report.inventory){
  if(row.account==="shop")match(shop,row.id,row.qty);
  else{
   match(stock,row.lot,row.qty-row.bran);
   if(row.bran)match(stock,row.lot+"-B",row.bran);
  }
 }
 if([...stock.values(),...shop.values()].some(q=>q!==0))fail();
 return closes;
}
