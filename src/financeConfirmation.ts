import type {Scope} from "./access";
import type {Command,State} from "./domain";

export type AccessChange=Extract<Command,{action:"financeAccess"}>;
type Change=Extract<Command,{action:"closePeriod"|"accountCode"}>|AccessChange;

// A stale refresh or a different owner's simultaneous change is not our receipt.
export function financeConfirmed(site:Scope,view:Scope&{events?:State["events"]},uid:string,id:string,change:Change){
 if(!id||!uid||site.role!=="owner"||site.industry!=="mill"||
    view.role!==site.role||view.industry!==site.industry||
    view.tenant!==site.tenant||view.branch!==site.branch)return false;
 const event=view.events?.find(e=>e.id===id);
 if(!event||event.actor!==uid)return false;
 const c=event.command;
 if(change.action==="financeAccess"){
  if(c.action!=="financeAccess"||c.invitation!==change.invitation||c.enabled!==change.enabled||c.previous!==change.previous)return false;
  // A later revoke or grant supersedes this change even if it restores the same value.
  const latest=view.events?.filter(e=>e.command.action==="financeAccess"&&e.command.invitation===change.invitation).at(-1);
  return latest===event;
 }
 if(change.action==="closePeriod")
  return c.action==="closePeriod"&&c.through===change.through&&c.entries===change.entries;
 return c.action==="accountCode"&&c.account===change.account&&
  c.code===change.code&&c.previousCode===change.previousCode;
}

export function activePermission<T extends {id:string;previous:string|null;enabled:boolean}>(team:T[],id:string,change:AccessChange){
 const matches=team.filter(member=>member.id===change.invitation);
 const person=matches[0];
 if(!id||matches.length!==1||person.previous!==id||person.enabled!==change.enabled)return;
 return person;
}
