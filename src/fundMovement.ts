import {businessDay,type State} from "./domain";

const empty=()=>({opening:0,received:0,paid:0,transferIn:0,transferOut:0,closing:0});
type Fund="cash"|"bank"|"mobile";
type Trial=Record<Fund,{opening:number;debit:number;credit:number;closing:number}>;

// Read source amounts independently of the journal. Equal incoming and outgoing
// payments can be misclassified without changing any closing balance.
export function fundMovement(through:State["events"],from:string){
 const accounts={cash:empty(),bank:empty(),mobile:empty()};
 for(const event of through){
  const c=event.command;
  if(c.action==="openingFunds"){
   accounts[c.funds].opening+=c.cents;
   continue;
  }
  const prior=businessDay(event)<from;
  if(c.action==="moveFunds"){
   if(prior){
    accounts[c.fromFund].opening-=c.cents;
    accounts[c.toFund].opening+=c.cents;
   }else{
    accounts[c.fromFund].transferOut+=c.cents;
    accounts[c.toFund].transferIn+=c.cents;
   }
   continue;
  }
  let amount:number;
  switch(c.action){
   case "receive":amount=-(c.paidCents??c.cents);break;
   case "sell":amount=c.paidCents??c.cents;break;
   case "settle":amount=c.direction==="in"?c.cents:-c.cents;break;
   case "capitalFlow":amount=c.kind==="borrow"||c.kind==="contribute"?c.cents:-c.cents;break;
   case "disposeEquipment":amount=c.cents;break;
   case "vatPayment":case "batchCost":case "expense":amount=-c.cents;break;
   default:continue;
  }
  const account=accounts[c.funds??"cash"];
  if(prior)account.opening+=amount;
  else if(amount>0)account.received+=amount;
  else account.paid-=amount;
 }
 for(const a of Object.values(accounts))a.closing=a.opening+a.received-a.paid+a.transferIn-a.transferOut;
 return accounts;
}

export function fundsMatch(accounts:ReturnType<typeof fundMovement>,trial:Trial,flow:{incoming:number;outgoing:number},transferred:number){
 let incoming=0,outgoing=0,into=0,out=0;
 for(const fund of ["cash","bank","mobile"] as const){
  const a=accounts[fund],r=trial[fund];
  if(!Object.values(a).every(Number.isSafeInteger)||a.opening!==r.opening||a.closing!==r.closing||
     a.received+a.transferIn!==r.debit||a.paid+a.transferOut!==r.credit)return false;
  incoming+=a.received;
  outgoing+=a.paid;
  into+=a.transferIn;
  out+=a.transferOut;
 }
 return incoming===flow.incoming&&outgoing===flow.outgoing&&into===transferred&&out===transferred;
}
