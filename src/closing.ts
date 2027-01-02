import {businessDay,closedThrough,monthEnd,type State} from "./domain";

// Only enforce this order on new requests. Existing closes remain replayable.
// Opening balances precede the reporting timeline and do not date its start.
export function nextClose(events:State["events"]){
 const locked=closedThrough(events);
 let first="";
 for(const event of events){
  switch(event.command.action){
   case "receive":case "make":case "batchCost":case "transfer":case "shopReturn":
   case "sell":case "settle":case "expense":case "expensePlan":case "moveFunds":
   case "capitalFlow":case "disposeEquipment":case "vatPayment":{
    const date=businessDay(event);
    if(!first||date<first)first=date;
   }
  }
 }
 if(!first)return "";
 if(!locked||first>locked)return monthEnd(first);
 const next=new Date(locked);
 next.setUTCDate(next.getUTCDate()+1);
 return monthEnd(next.toISOString().slice(0,10));
}
