import type {ledger} from "./ledger";

type Holding=ReturnType<typeof ledger>["inventory"][number];

// Keep exact grams. A shop dispatch and its source lot have separate counts.
export function compareStock(inventory:Holding[],prefix:string,inputs:Record<string,string>){
 let checked=0,differences=0,total=0;
 function line(id:string,lot:string,grams:number){
  const key=prefix+id;
  const input=inputs[key]??"";
  const value=input.trim();
  let diff:number|null|undefined;
  total++;
  if(value){
   checked++;
   const [whole,part=""]=value.split(/[.,]/);
   const actual=Number(whole)*1000+Number(part.padEnd(3,"0"));
   diff=/^\d+(?:[.,]\d{1,3})?$/.test(value)&&Number.isSafeInteger(actual)?actual-grams:null;
   if(diff!==0)differences++;
  }
  return {key,lot,input,grams,diff};
 }
 const rows=inventory.map(r=>{
  const lines=[];
  if(r.qty!==r.bran)lines.push(line(r.id,r.lot,r.qty-r.bran));
  if(r.bran)lines.push(line(r.id+"-B",r.lot+"-B",r.bran));
  return {...r,lines};
 });
 return {rows,checked,total,differences};
}
