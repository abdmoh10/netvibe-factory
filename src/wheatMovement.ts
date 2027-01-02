import {businessDay,type State} from "./domain";

type Trial={opening:number;debit:number;credit:number;closing:number};
type Stock={account:string;id:string;lot:string;qty:number;cents:number};
type Check={date:string;record:string;action:"release"|"reject"};
type Run={date:string;batch:string;grams:number;cents:number;flour:number;bran:number};
const empty=()=>({opening:0,openingCost:0,received:0,purchase:0,used:0,material:0,remaining:0,value:0});
type Lot=ReturnType<typeof empty>&{id:string;lot:string;supplier:string;date:string;expiry:string;
 checks:Check[];runs:Run[]};

// Keep the accepted withdrawal order for rounding, even when offline records
// have an earlier business date. Only include movements inside the cutoff.
export function wheatMovement(events:State["events"],from:string,to:string){
 const sources=new Map<string,{line:Lot;qty:number;cost:number;drawn:number;allocated:number}>();
 let valid=true;
 for(const e of events){
  const c=e.command;
  if(c.action!=="receive"&&c.action!=="make"&&c.action!=="release"&&c.action!=="reject")continue;
  const date=businessDay(e);
  if(c.action==="receive"){
   if(sources.has(c.lot))valid=false;
   const line:Lot={...empty(),date,id:e.id,lot:c.lot,supplier:c.supplier,expiry:c.expiry,checks:[],runs:[]};
   if(date<from){line.opening=c.qty;line.openingCost=c.cents;}
   else if(date<=to){line.received=c.qty;line.purchase=c.cents;}
   sources.set(c.lot,{line,qty:c.qty,cost:c.cents,drawn:0,allocated:0});
   continue;
  }
  if(c.action!=="make"){
   if(date<=to)sources.get(c.lot)?.line.checks.push({date,action:c.action,record:c.record});
   continue;
  }
  const source=sources.get(c.source);
  if(!source||source.qty<=0||c.extras?.length){valid=false;continue;}
  source.drawn+=c.used;
  // Round cumulative cost to the nearest cent, including half-cent ties.
  const cumulative=Number((2n*BigInt(source.cost)*BigInt(source.drawn)+BigInt(source.qty))/(2n*BigInt(source.qty)));
  const cents=cumulative-source.allocated;
  source.allocated=cumulative;
  if(date>to)continue;
  const {line}=source;
  if(date<from){line.opening-=c.used;line.openingCost-=cents;}
  else{
   line.used+=c.used;
   line.material+=cents;
   line.runs.push({date,batch:c.lot,grams:c.used,cents,flour:c.qty,bran:c.bran??0});
  }
 }
 const totals=empty(),rows:Lot[]=[];
 for(const {line} of sources.values()){
  line.remaining=line.opening+line.received-line.used;
  line.value=line.openingCost+line.purchase-line.material;
  for(const key of Object.keys(totals) as (keyof typeof totals)[]){
   totals[key]+=line[key];
   if(line[key]<0||!Number.isSafeInteger(totals[key]))valid=false;
  }
  if(line.opening||line.received||line.used||line.checks.some(c=>c.date>=from))rows.push(line);
 }
 return {totals,rows:rows.reverse(),valid};
}

export function wheatMatches(flow:ReturnType<typeof wheatMovement>,trial:Trial,inventory:Stock[]){
 const t=flow.totals;
 if(!flow.valid||t.openingCost!==trial.opening||t.purchase!==trial.debit||
   t.material!==trial.credit||t.value!==trial.closing)return false;
 const stock=new Map<string,Stock>();
 for(const r of inventory){
  if(r.account!=="wheat")continue;
  if(stock.has(r.id))return false;
  stock.set(r.id,r);
 }
 for(const row of flow.rows){
  if(!row.remaining&&!row.value)continue;
  const item=stock.get(row.id);
  if(!item||item.lot!==row.lot||item.qty!==row.remaining||item.cents!==row.value)return false;
  stock.delete(row.id);
 }
 return stock.size===0;
}
