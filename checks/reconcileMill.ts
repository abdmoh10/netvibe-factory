import {businessDay, type State} from "../src/domain";
import {ledger} from "../src/ledger";

// Only call after replaying a complete isolated branch. Never log private rows.
export function reconcileMill(tenant:string,branch:string,state:State,asOf:string){
 const scope={tenant,branch,industry:"mill",role:"owner"} as const;
 const fail=()=>{throw Error("Mill recovery reconciliation failed");};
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
   if(c.entries!==index||!ledger(scope,state.events.slice(0,index),c.through.slice(0,7)+"-01",c.through).reconciled)fail();
   closes++;
  }
 }
 const report=ledger(scope,state.events,asOf.slice(0,7)+"-01",asOf);
 if(!report.reconciled||report.assets!==report.liabilities+report.closingEquity)fail();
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
