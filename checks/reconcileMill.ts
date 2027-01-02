import {accounts, accountActivity} from "../src/ledger";
import {businessDay, type State} from "../src/domain";
import {reconcilePeriod} from "../src/reconcilePeriod";

type Book = ReturnType<typeof reconcilePeriod>;

// Compare adjacent periods only. A gap can contain legitimate unclosed activity.
export function verifyCarry(previous: Book, current: Book) {
 if (previous.flow.closing !== current.flow.opening ||
     previous.closingEquity !== current.openingEquity ||
     accounts.some(account => previous.trial[account].closing !== current.trial[account].opening))
  throw Error("Mill recovery reconciliation failed");
}

// Only call after replaying a complete isolated branch. Never log private rows.
export function reconcileMill(tenant:string,branch:string,state:State,asOf:string){
 const scope={tenant,branch,industry:"mill",role:"owner"} as const;
 const fail=():never=>{throw Error("Mill recovery reconciliation failed");};
 let previous: {end:string; book:Book} | undefined;
 function checked(events:State["events"],end:string){
  try{
   const book = reconcilePeriod(scope,{lots:state.lots,events},end);
   // Exercise the same running balances that owners can inspect after restore.
   for (const account of accounts) accountActivity(book,account);
   if (previous) {
    const next = new Date(previous.end + "T00:00:00Z");
    next.setUTCDate(next.getUTCDate()+1);
    if (next.toISOString().slice(0,10) === end.slice(0,7)+"-01")
     verifyCarry(previous.book,book);
   }
   previous = {end,book};
   return book;
  }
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
