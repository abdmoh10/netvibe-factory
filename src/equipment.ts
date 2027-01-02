import {businessDay,type State} from "./domain";
// Internal straight-line schedule. The first full month follows purchase.
// Round cumulative amounts so the final month exhausts the acquisition cost.
export function equipmentSchedule(acquired:string,cents:number,months:number,to:string){
 if(!Number.isInteger(months)||months<1||months>600||!Number.isSafeInteger(cents)||cents<1)throw Error("fields");
 const year=Number(acquired.slice(0,4)),month=Number(acquired.slice(5,7));
 let total=0;
 const charges=[];
 for(let i=1;i<=months;i++){
  const date=new Date(Date.UTC(year,month+i,0)).toISOString().slice(0,10);
  if(date>to)break;
  const amount=Math.round(cents*i/months);
  charges.push({date,cents:amount-total});
  total=amount;
 }
 return {charges,total,book:cents-total};
}

// Stop after the last completed month before disposal. A later retirement
// must never change a statement whose cutoff precedes it.
export function equipmentRegister(events:State["events"],to:string){
 const exits=new Map<string,{date:string;proceeds:number;reference:string}>();
 for(const e of events){
  const c=e.command;
  if(c.action!=="disposeEquipment"||businessDay(e)>to)continue;
  if(exits.has(c.assetId))throw Error("duplicate");
  exits.set(c.assetId,{date:businessDay(e),proceeds:c.cents,reference:c.reference});
 }
 const assets=new Map<string,{
  acquired:string;reference:string;note:string;cost:number;months:number;
  schedule:ReturnType<typeof equipmentSchedule>;exit?:{date:string;proceeds:number;reference:string};
 }>();
 for(const e of events){
  const c=e.command;
  if(c.action!=="capitalFlow"||c.kind!=="equipment"||businessDay(e)>to)continue;
  const exit=exits.get(e.id),acquired=businessDay(e),months=c.months??0;
  if(exit&&exit.date<acquired)throw Error("fields");
  const schedule=equipmentSchedule(acquired,c.cents,months,exit?exit.date.slice(0,7)+"-01":to);
  assets.set(e.id,{acquired,reference:c.reference,note:c.note,cost:c.cents,months,schedule,exit});
  exits.delete(e.id);
 }
 if(exits.size)throw Error("fields");
 return assets;
}
