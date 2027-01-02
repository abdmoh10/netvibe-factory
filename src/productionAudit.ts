import type {Command} from "./domain";

type Payment=Extract<Command,{action:"batchCost"}>;
type Output={lot:string;grams:number;order:number};
type Share=Output & {cents:number};
type Entry={date:string;reference:string;note:string;funds:"cash"|"bank"|"mobile";total:number;shares:Share[]};

// Verify each cumulative share without using the allocation routine. The exact
// weight quota must fall within half a cent, with ties rounded up.
export function allocationMatches(total:number,shares:Share[]){
 if(!Number.isSafeInteger(total)||total<=0||!shares.length)return false;
 const weight=shares.reduce((n,s)=>n+s.grams,0);
 if(!Number.isSafeInteger(weight)||weight<=0)return false;
 let grams=0,paid=0,order=-1;
 for(const share of shares){
  if(share.order<=order||!Number.isSafeInteger(share.grams)||share.grams<=0||
    !Number.isSafeInteger(share.cents)||share.cents<0)return false;
  order=share.order;
  grams+=share.grams;
  paid+=share.cents;
  const difference=2n*(BigInt(paid)*BigInt(weight)-BigInt(total)*BigInt(grams));
  if(difference<=-BigInt(weight)||difference>BigInt(weight))return false;
 }
 return paid===total;
}

export function productionAudit(from:string,to:string){
 const outputs=new Map<string,Output>();
 const entries:Entry[]=[];
 let paid=0,valid=true;
 function make(id:string,lot:string,grams:number){
  outputs.set(id,{lot,grams,order:outputs.size});
 }
 function payment(date:string,c:Payment,split:ReadonlyArray<readonly [string,number]>){
  if(date>to)return;
  const targets=new Set([c.batchId,...(c.sharedWith??[])]);
  const shares:Share[]=[];
  for(const [id,cents] of split){
   const output=outputs.get(id);
   if(!output||!targets.delete(id)){valid=false;continue;}
   shares.push({...output,cents});
  }
  if(targets.size||!allocationMatches(c.cents,shares))valid=false;
  if(date<from)return;
  paid+=c.cents;
  entries.push({date,reference:c.reference,note:c.note,funds:c.funds??"cash",total:c.cents,shares});
 }
 function finish(posted:number){
  return {entries:entries.reverse(),paid,valid:valid&&Number.isSafeInteger(paid)&&paid===posted};
 }
 return {make,payment,finish};
}
