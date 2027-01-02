import {accounts,type Account} from "./chart";

type Trial=Record<Account,{opening:number;debit:number;credit:number;closing:number}>;
type Codes=Record<Account,string>;

function pair(){return {debit:0,credit:0};}
function split(total:ReturnType<typeof pair>,amount:number){
 if(amount<0)total.credit-=amount;
 else total.debit+=amount;
}

// Signed balances are debit-positive. Never offset one account against
// another before separating the two sides of the trial balance.
export function trialBalance(trial:Trial,codes:Codes){
 const opening=pair(),activity=pair(),closing=pair();
 const seen=new Set<string>();
 for(const a of accounts){
  const row=trial[a];
  const code=codes[a];
  if(typeof code!=="string"||!/^[0-9]{3,8}$/.test(code)||seen.has(code))throw Error("balance");
  seen.add(code);
  const {opening:start,debit,credit,closing:end}=row;
  if(![start,debit,credit,end].every(Number.isSafeInteger)||debit<0||credit<0||
   BigInt(start)+BigInt(debit)-BigInt(credit)!==BigInt(end))throw Error("balance");
  split(opening,start);
  split(closing,end);
  activity.debit+=debit;
  activity.credit+=credit;
 }
 for(const p of [opening,activity,closing]){
  if(p.debit!==p.credit||!Number.isSafeInteger(p.debit))throw Error("balance");
 }
 return {opening,activity,closing};
}

type Totals={
 trial:Trial;codes:Codes;gross:number;result:number;assets:number;liabilities:number;equity:number;
 flow:{opening:number;closing:number;incoming:number;outgoing:number};
 operatingCash:number;financing:number;investing:number;netCash:number;
};

// Check the aggregate response independently before displaying it. This
// needs no customer, payroll, journal or inventory detail on staff devices.
export function verifyStatement(s:Totals){
 const t=s.trial;
 trialBalance(t,s.codes);
 const liquid=(side:"opening"|"closing")=>t.cash[side]+t.bank[side]+t.mobile[side];
 const earned=(side:"opening"|"closing")=>-t.revenue[side]-t.cost[side]-t.salary[side]-
  t.expense[side]-t.depreciation[side]-t.disposal[side];
 const f=s.flow;
 const assets=liquid("closing")+t.receivable.closing+t.prepaid.closing+t.wheat.closing+
  t.goods.closing+t.shop.closing+t.equipment.closing+t.accumulated.closing;
 const debt=-t.payable.closing-t.loan.closing-t.wagesDue.closing-t.accrued.closing-t.vat.closing;
 if(![s.gross,s.result,s.assets,s.liabilities,s.equity,s.operatingCash,s.financing,s.investing,s.netCash,
  f.opening,f.closing,f.incoming,f.outgoing].every(Number.isSafeInteger)||
  f.incoming<0||f.outgoing<0||s.gross!==t.revenue.credit-t.cost.debit||
  earned("closing")-earned("opening")!==s.result||
  s.equity!==earned("closing")-t.capital.closing||assets!==s.assets||debt!==s.liabilities||
  s.assets!==s.liabilities+s.equity||liquid("opening")!==f.opening||liquid("closing")!==f.closing||
  f.closing-f.opening!==s.netCash||f.incoming-f.outgoing!==s.netCash||
  s.operatingCash+s.financing+s.investing!==s.netCash)throw Error("closeMismatch");
}
