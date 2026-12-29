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
