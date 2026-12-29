import type {Scope} from "./access";
import type {Command,State} from "./domain";

type Change=Extract<Command,{action:"closePeriod"|"accountCode"}>;

// A stale refresh or a different owner's simultaneous change is not our receipt.
export function financeConfirmed(site:Scope,view:Scope&{events?:State["events"]},uid:string,id:string,change:Change){
 if(!id||!uid||site.role!=="owner"||site.industry!=="mill"||
    view.role!==site.role||view.industry!==site.industry||
    view.tenant!==site.tenant||view.branch!==site.branch)return false;
 const event=view.events?.find(e=>e.id===id);
 if(!event||event.actor!==uid)return false;
 const c=event.command;
 if(change.action==="closePeriod")
  return c.action==="closePeriod"&&c.through===change.through&&c.entries===change.entries;
 return c.action==="accountCode"&&c.account===change.account&&
  c.code===change.code&&c.previousCode===change.previousCode;
}
