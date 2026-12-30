import {businessDay,vatIncluded,type Command,type State} from "./domain";

type Original=Extract<Command,{action:"review"}>["original"];

export function reviewAmounts(c:Original){
 if(c.action==="make"||c.action==="transfer")return null;
 const paid=c.action==="expense"?c.cents:c.paidCents??c.cents;
 return {paid,credit:c.cents-paid,funds:paid?c.funds??"cash":null,tax:c.action==="sell"?vatIncluded(c):0};
}

// Similar records are evidence for the owner, never proof of a duplicate.
// Search only accepted operations in the current owner's branch snapshot.
export function relatedEntries(original:Original,events:State["events"]){
 const lines=[];
 for(const e of events){
  const c=e.command;
  if(c.action!==original.action)continue;
  let same=false;
  switch(c.action){
   case "sell":case "transfer":
    same=(original.action==="sell"||original.action==="transfer")&&c.lot===original.lot&&c.customer===original.customer;
    break;
   case "expense":
    same=original.action==="expense"&&c.note===original.note;
    break;
   case "make":case "receive":
    same="lot" in original&&c.lot===original.lot;
    break;
   default:continue;
  }
  if(same)lines.push({id:e.id,date:businessDay(e),qty:"qty" in c?c.qty:undefined,cents:"cents" in c?c.cents:undefined,amounts:reviewAmounts(c)});
 }
 return lines.reverse();
}
