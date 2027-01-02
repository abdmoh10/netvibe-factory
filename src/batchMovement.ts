import type {Pool} from "./inventoryCost";
import type {BatchShare} from "./domain";
import type {ledger} from "./ledger";

type Amounts={factoryStart:number;shopStart:number;material:number;payments:number;
 sent:number;returned:number;sold:number;netSales:number;factoryEnd:number;shopEnd:number};
function empty():Amounts{
 return {factoryStart:0,shopStart:0,material:0,payments:0,sent:0,returned:0,
  sold:0,netSales:0,factoryEnd:0,shopEnd:0};
}
type Batch=Amounts&{lot:string;date:string};

// Track the original production batch through every dispatch and returned lot.
// Values use the actual rounded draw from the production report, never a displayed unit price.
export function batchMovement(from:string,to:string){
 const byPool=new Map<Pool,Batch>();
 const rows:Batch[]=[];
 function make(pool:Pool,lot:string,date:string,cost:number,shares:BatchShare[]){
  const row={...empty(),lot,date};
  byPool.set(pool,row);
  if(date>to)return;
  rows.push(row);
  let material=cost;
  for(const share of shares){
   material-=share.cents;
   if(share.date<from)row.factoryStart+=share.cents;
   else row.payments+=share.cents;
  }
  if(date<from)row.factoryStart+=material;
  else row.material=material;
 }
 function move(source:Pool|undefined,date:string,cost:number,kind:"sent"|"returned"|"sold",next?:Pool,sales=0){
  const row=source&&byPool.get(source);
  if(!row)throw Error("stock");
  if(next)byPool.set(next,row);
  if(date>to)return;
  if(date<from){
   if(kind==="sent")row.shopStart+=cost;
   if(kind==="returned")row.shopStart-=cost;
   row.factoryStart+=kind==="returned"?cost:-cost;
  }else{
   row[kind]+=cost;
   row.netSales+=sales;
  }
 }
 function finish(){
  const totals=empty();
  const keys=Object.keys(totals) as (keyof Amounts)[];
  let valid=true;
  const active=rows.filter(row=>{
   row.factoryEnd=row.factoryStart+row.material+row.payments+row.returned-row.sent-row.sold;
   row.shopEnd=row.shopStart+row.sent-row.returned;
   for(const key of keys){
    totals[key]+=row[key];
    if(row[key]<0||!Number.isSafeInteger(row[key])||!Number.isSafeInteger(totals[key]))valid=false;
   }
   return keys.some(key=>row[key]!==0);
  });
  return {totals,valid,rows:active.reverse()};
 }
 return {make,move,finish};
}

export function movementMatches(flow:ReturnType<ReturnType<typeof batchMovement>["finish"]>,book:ReturnType<typeof ledger>){
 const v=flow.totals;
 const {goods,shop,wheat,cost,revenue}=book.trial;
 // A transfer or return can conserve total value while assigning it to the wrong batch.
 const remaining=new Map(book.batchStock);
 for(const row of flow.rows){
  const stock=remaining.get(row.lot);
  if(row.factoryEnd!==(stock?.factory??0)||row.shopEnd!==(stock?.shop??0))return false;
  remaining.delete(row.lot);
 }
 return remaining.size===0&&flow.valid&&v.factoryStart===goods.opening&&v.shopStart===shop.opening&&
  v.material===wheat.credit&&v.payments===book.direct.production&&
  v.sent===shop.debit&&v.returned===shop.credit&&v.sold===cost.debit&&
  v.netSales===revenue.credit&&v.factoryEnd===goods.closing&&v.shopEnd===shop.closing;
}
