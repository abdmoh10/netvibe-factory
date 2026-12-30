import type {Scope} from "./access";
import type {State} from "./domain";

type Snapshot=Scope & {events?:State["events"];ownSales?:State["events"];confirmedSales?:string[]};

// Acknowledgement alone cannot supply receipt amounts. Match only records
// actually returned for this user, including the sales role's limited window.
export function retryReceipts(site:Scope,uid:string,view:Snapshot|undefined,ids:string[]){
 if(!ids.length||!view||site.industry!=="mill"||view.industry!==site.industry||
    view.tenant!==site.tenant||view.branch!==site.branch||view.role!==site.role)return [];
 const events=site.role==="owner"?view.events:site.role==="sales"?view.ownSales:undefined;
 if(!events||!view.confirmedSales)return [];
 const wanted=new Set(ids);
 const confirmed=new Set(view.confirmedSales);
 return events.flatMap(({id,actor,command})=>{
  if(actor!==uid||!wanted.has(id)||!confirmed.has(id)||
     (command.action!=="sell"&&command.action!=="transfer"))return [];
  return [{id,customer:command.customer,transfer:command.action==="transfer"}];
 }).reverse();
}
