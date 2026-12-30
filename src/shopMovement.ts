import {businessDay,type State} from "./domain";

type Dispatch={
 id:string;date:string;shop:string;lot:string;qty:number;remaining:number;
 returns:{id:string;date:string;lot:string;qty:number}[];
};

// Scan once, keeping separate consignments even for the same lot and shop.
function dispatches(events:State["events"]){
 const byId=new Map<string,Dispatch>();
 let valid=true;
 for(const e of events){
  const c=e.command;
  if(c.action==="transfer"){
   byId.set(e.id,{id:e.id,date:businessDay(e),shop:c.customer,lot:c.lot,qty:c.qty,remaining:c.qty,returns:[]});
  }else if(c.action==="shopReturn"){
   const d=byId.get(c.dispatchId);
   if(!d||c.qty>d.remaining||c.qty<=0){valid=false;continue;}
   d.remaining-=c.qty;
   d.returns.push({id:e.id,date:businessDay(e),lot:c.lot,qty:c.qty});
  }
 }
 return {valid,entries:Array.from(byId.values()).reverse()};
}

export function returnOptions(state:State,today:string){
 const lots=new Map(state.lots.map(l=>[l.lot,l]));
 return dispatches(state.events).entries.filter(d=>d.remaining>0).map(d=>{
  const source=lots.get(d.lot);
  const eligible=!!source&&source.status==="released"&&source.expiry>today;
  return {...d,eligible};
 });
}

type Stock={account:string;id:string;lot:string;source:string;qty:number;cents:number};
type Posting={id:string;debit:string;credit:string;cents:number;action:string;date:string};
type Balance={opening:number;debit:number;credit:number;closing:number};

// Recompute each return's cumulative share from the original dispatch amount.
// Never use the replacement lot's later sales to infer how much came back.
export function shopMovement(events:State["events"],from:string,costs:Map<string,number>,
 inventory:Stock[],rows:Posting[],balance:Balance){
 const flow=dispatches(events);
 let valid=flow.valid;
 const remaining=new Map(inventory.filter(i=>i.account==="shop").map(i=>[i.id,i]));
 const posted=new Map<string,Posting>();
 for(const p of rows){
  if(p.action!=="transfer"&&p.action!=="shopReturn"&&p.debit!=="shop"&&p.credit!=="shop")continue;
  if(posted.has(p.id))valid=false;
  posted.set(p.id,p);
 }
 function check(id:string,date:string,cents:number,returning:boolean){
  const p=posted.get(id);
  if(cents===0)return;
  if(!p||p.date!==date||p.cents!==cents||p.action!==(returning?"shopReturn":"transfer")||
   p.debit!==(returning?"goods":"shop")||p.credit!==(returning?"shop":"goods"))valid=false;
  posted.delete(id);
 }
 const totals={opening:0,sent:0,returned:0,closing:0};
 const entries=flow.entries.flatMap(d=>{
  const cost=costs.get(d.id);
  if(cost===undefined||!Number.isSafeInteger(cost)||cost<0){valid=false;return [];}
  const carried=d.date<from;
  let opening=carried?cost:0,startQty=carried?d.qty:0;
  if(!carried)check(d.id,d.date,cost,false);
  let used=0,allocated=0,returned=0;
  const returns=[];
  for(const r of d.returns){
   used+=r.qty;
   const cumulative=Number((2n*BigInt(cost)*BigInt(used)+BigInt(d.qty))/(2n*BigInt(d.qty)));
   const cents=cumulative-allocated;
   allocated=cumulative;
   if(r.date<d.date)valid=false;
   if(r.date<from){opening-=cents;startQty-=r.qty;continue;}
   check(r.id,r.date,cents,true);
   returned+=cents;
   returns.push({...r,cents});
  }
  const closing=cost-allocated;
  const stock=remaining.get(d.id);
  if(d.remaining===0?stock||closing!==0:!stock||stock.qty!==d.remaining||stock.cents!==closing||
   stock.source!==d.shop||stock.lot!==d.lot)valid=false;
  remaining.delete(d.id);
  totals.opening+=opening;
  totals.sent+=carried?0:cost;
  totals.returned+=returned;
  totals.closing+=closing;
  if(carried&&!startQty)return [];
  return [{...d,returns,opening,startQty,sent:carried?0:cost,carried,returned,closing}];
 });
 valid=valid&&!remaining.size&&!posted.size&&totals.opening===balance.opening&&totals.sent===balance.debit&&
  totals.returned===balance.credit&&totals.closing===balance.closing;
 return {valid,entries,totals};
}
