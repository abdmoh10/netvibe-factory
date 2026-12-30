import {TrialPanel} from "./TrialPanel";
import {compareStock} from "./stockCount";
import {nextClose} from "./closing";
import type {Account} from "./chart";
import {useState,useMemo} from "react";
import {accountActivity,countedDifference,accounts,chart,ledger} from "./ledger";
import {periodChecks} from "./reconcilePeriod";
import {unresolvedReviews,closedThrough,monthEnd,type State} from "./domain";
import type {Scope} from "./access";

export function MillLedger({site,events,lots,today,t,w,money,closeMonth,saveCode,blocked,syncBeforeClose=false,readOnly=false}:{syncBeforeClose?:boolean;readOnly?:boolean;blocked:boolean;closeMonth:(date:string)=>void;saveCode:(change:{account:Account;code:string;previousCode:string})=>void;site:Scope;lots:State["lots"];events:State["events"];today:string;t:(a:string,b:string)=>string;w:(key:string)=>string;money:(n:number)=>string}){
 const [capitalOpen,expandCapital]=useState(false);
 const [inspect,setInspect]=useState<Account>("cash");
 const [activityOpen,expand]=useState(false);
 const [lineLimit,moreLines]=useState(15);
 const [selected,select]=useState<Account>("cash");
 const [code,change]=useState("");
 const [counts,setCounts]=useState<Record<string,string>>({});
 const [open,setOpen]=useState(false);
 const [from,start]=useState(today.slice(0,7)+"-01");
 const [to,end]=useState(today);
 const [party,searchParty]=useState("");
 const [scheduleLimit,moreSchedules]=useState(12);
 const [invoiceLimit,moreInvoices]=useState(15);
 const [stockLimit,moreStock]=useState(20);
 const [stockQuery,searchStock]=useState("");
 const [limit,show]=useState(24);
 const report=useMemo(()=>{
  if(!open)return;
  try{return ledger(site,events,from,to);}catch{return null;}
 },[open,site,events,from,to]);
 const activity=useMemo(()=>{
  if(!activityOpen||!report)return [];
  try{return accountActivity(report,inspect);}catch{return null;}
 },[report,inspect,activityOpen]);
 const invoices=useMemo(()=>{
  const q=party.trim().toLowerCase();
  return report?.invoices.filter(r=>[r.party,r.lot,r.id].some(v=>v.toLowerCase().includes(q)))??[];
 },[report,party]);
 const prefix=JSON.stringify([site.tenant,site.branch,from,to,events.length,events[events.length-1]?.id]);
 const [physical,setPhysical]=useState<Record<string,string>>({});
 const [showCounts,toggleCounts]=useState(false);
 const tally=useMemo(()=>compareStock(report?.inventory??[],prefix,physical),[report,prefix,physical]);
 const stock=useMemo(()=>{
  const query=stockQuery.trim().toLowerCase();
  return tally.rows.filter(r=>[r.lot,r.source,r.id,...(r.bran?[r.lot+"-B"]:[])].some(v=>v.toLowerCase().includes(query)));
 },[tally,stockQuery]);
 const funds=["cash","bank","mobile"] as const;

 const comparisons=funds.map(account=>{
  const key=prefix+account;
  const input=counts[key]??"";
  const closing=report?.trial[account].closing??0;
  return {account,key,input,closing,diff:countedDifference(input,closing)};
 });
 const discrepancy=tally.differences>0||comparisons.some(c=>c.diff!==undefined&&c.diff!==0);
 const locked=closedThrough(events);
 const next=useMemo(()=>open&&!readOnly?nextClose(events):"",[events,open,readOnly]);
 const previous=new Date(today);
 previous.setUTCDate(0);
 const last=previous.toISOString().slice(0,10);
 const [checking,check]=useState(false);
 const eligible=!readOnly&&(!next||to<=next)&&to>locked&&to<=last&&monthEnd(to)===to&&from===to.slice(0,7)+"-01";
 const preview=useMemo(()=>{
  if(!checking||!eligible||!report)return;
  try{
   const results=periodChecks(report,{events,lots},to);
   return {results,pending:unresolvedReviews(events),matches:Object.values(results).every(Boolean)};
  }catch{return null;}
 },[checking,eligible,report,events,lots,to]);
 const dr=t("Debit","ዴቢት"),cr=t("Credit","ክሬዲት");
 const label=(a:keyof typeof chart)=>[report?.codes[a],t(chart[a][0],chart[a][1])].join(" ");
 const amount=(n:number)=>money(Math.abs(n))+(n<0?" "+cr:n>0?" "+dr:"");
 return <details onToggle={e=>setOpen(e.currentTarget.open)}>
 <summary>{t("General ledger · preview","ዋና መዝገብ · ቅድመ ዕይታ")}</summary>
 <p>{t("Monthly costs accrue across the full calendar month. Daily costs accrue from the first payment day. Cash changes only on payment. Payroll deductions are excluded.","ወርሃዊ ወጪ በወሩ ቀናት ይከፈላል። ዕለታዊ ወጪ ከመጀመሪያው ክፍያ ቀን ይጀምራል። ገንዘብ የሚቀንሰው ሲከፈል ብቻ ነው። የደመወዝ ተቀናሾች አልተካተቱም።")}</p>
 {locked&&<p>{t("Closed through","የተዘጋው እስከ")} · {locked}</p>}
 <button type="button" onClick={()=>{start(last.slice(0,7)+"-01");end(last)}}>{t("Previous month","ያለፈው ወር")}</button>
 {next&&next<=last&&<button type="button" onClick={()=>{start(next.slice(0,7)+"-01");end(next)}}>{t("Next month to close","ቀጥሎ የሚዘጋው ወር")} · {next.slice(0,7)}</button>}
 <label>{t("From","ከ")}<input type="date" value={from} max={to} onChange={e=>start(e.target.value)}/></label>
 <label>{t("Through","እስከ")}<input type="date" value={to} max={today} onChange={e=>end(e.target.value)}/></label>
 {report===null&&<p role="alert">{t("Check dates and branch records. Ledger unavailable.","ቀንና መዝገቦችን ያረጋግጡ። መዝገቡ አይገኝም።")}</p>}
 {report&&<>
 <details>
 <summary>{t("Check closing balances","የመዝጊያ ሂሳቦችን ያረጋግጡ")} · {to}</summary>
 <p>{t("Ledger compared with payments and outstanding invoices. Credit balances show as negative.","ዋናው መዝገብ ከክፍያዎችና ከቀሪ ሂሳቦች ጋር ተነጻጽሯል። ክሬዲት በአሉታዊ ቁጥር ይታያል።")}</p>
 {report.checks.map(c=><div key={c.account}>{label(c.account)} · {money(c.expected)} · {c.difference===0?t("Matches","ይዛመዳል"):money(c.difference)}</div>)}
 <p>{t("Optional. Compare with counted cash or a statement at the end of this day. Entries stay on this screen only.","አማራጭ። በዚህ ቀን መጨረሻ ከተቆጠረ ገንዘብ ወይም ከሂሳብ መግለጫ ጋር ያነጻጽሩ። መረጃው እዚህ ማያ ገጽ ላይ ብቻ ይቆያል።")}</p>
 {comparisons.map(({account,key,input,closing,diff})=><label key={key}>
 {label(account)} · {money(closing)} · {t("Actual ETB","ትክክለኛ ብር")}
 <input inputMode="decimal" autoComplete="off" maxLength={18} value={input} onChange={e=>setCounts({...counts,[key]:e.target.value})}/>
 <span aria-live="polite">{diff===undefined?"":diff===null?w("fields"):diff===0?t("Matches","ይዛመዳል"):(diff>0?t("Over","ትርፍ"):t("Short","ጉድለት"))+" · "+money(Math.abs(diff))}</span>
 </label>)}
 </details>
 {(!report.reconciled||discrepancy)&&<p role="alert">{t("Review differences before closing. Check dates and sync devices.","ከመዝጋትዎ በፊት ልዩነቶችንና ቀኖችን ያረጋግጡ። መሣሪያዎችን ያመሳስሉ።")}</p>}
 <details>
 <summary>{t("Sales by VAT rate","ሽያጭ በተጨማሪ እሴት ታክስ መጠን")} · {money(report.trial.vat.credit)}</summary>
 <small>{t("Includes credit sales. VAT is rounded per sale. Internal summary only.","የዱቤ ሽያጭን ያካትታል። ታክሱ በየሽያጩ ይሰላል። ለውስጥ አገልግሎት ብቻ።")}</small>
 <p>{t("Opening VAT","መነሻ ተ.እ.ታ")} · {money(-report.trial.vat.opening)}<br/>
 {t("VAT paid","የተከፈለ ተ.እ.ታ")} · {money(report.trial.vat.debit)}<br/>
 {label("vat")} · {money(-report.trial.vat.closing)}</p>
 <small>{t("Sales VAT only. No purchase credits or tax filing.","የሽያጭ ተ.እ.ታ ብቻ። የግዢ ታክስ ቅናሽና የታክስ መግለጫ አያካትትም።")}</small>
 {report.vatPayments.map(p=><div key={p.reference}>{p.date} · {p.reference} · {w(p.funds)} · {money(p.cents)}</div>)}
 {report.taxes.map(g=><article key={g.rate}>
 <strong>{g.rate?g.rate/100+"%":t("No VAT recorded","ታክስ አልተመዘገበም")} · {g.count} {t("sales","ሽያጮች")}</strong>
 <div>{t("Before VAT","ከታክስ በፊት")} · {money(g.net)}</div>
 <div>VAT · {money(g.tax)}</div>
 <div>{t("Total","ድምር")} · {money(g.gross)}</div>
 </article>)}
 {!readOnly&&<ReceiptRegister key={"receipts-"+prefix} register={report.register} t={t} money={money}/>} 
 </details>
 <h3>{t("Profit and loss","ትርፍና ኪሳራ")}</h3>
 <p>{label("revenue")} · {money(report.trial.revenue.credit)}<br/>{label("cost")} · {money(report.trial.cost.debit)}<br/>{t("Gross profit","ጠቅላላ ትርፍ")} · {money(report.gross)}<br/>{label("salary")} · {money(report.trial.salary.debit)}<br/>{label("expense")} · {money(report.trial.expense.debit-report.interestPaid)}<br/>{w("interestCents")} · {money(report.interestPaid)}<br/>{label("depreciation")} · {money(report.trial.depreciation.debit)}<br/>{label("disposal")} · {money(report.gain)}</p>
 <p>{t("Period result","የጊዜው ውጤት")} · {money(report.result)}</p>
 {report.schedules.lines.length>0&&<details>
 <summary>{t("Salary and fixed expenses","ደመወዝና ቋሚ ወጪዎች")} · {report.schedules.lines.length}</summary>
 <p>{t("Charged to profit","ከትርፍ የተቀነሰ")} · {money(report.schedules.wages+report.schedules.other)}<br/>
 {t("Paid this period","በዚህ ጊዜ የተከፈለ")} · {money(report.schedules.paidWages+report.schedules.paidOther)}</p>
 <p>{t("One-time expenses shown separately","የአንድ ጊዜ ወጪዎች ለብቻ")} · {money(report.oneTime)}</p>
 {!report.scheduleMatch&&<p role="alert">{w("closeMismatch")}</p>}
 {report.schedules.lines.slice(0,scheduleLimit).map(line=><article key={line.id}>
 <strong>{line.note} · #{line.id.slice(0,8)}</strong>
 <div>{line.salary?label("salary"):label("expense")} · {line.frequency==="daily"?t("Daily","በየቀኑ"):t("Monthly","በየወሩ")}</div>
 <div>{line.before<0?t("Opening advance","መነሻ ቅድመ ክፍያ"):t("Opening unpaid","መነሻ ያልተከፈለ")} · {money(Math.abs(line.before))}</div>
 <div>{t("Expense","ወጪ")} · {money(line.charge)}<br/>{t("Paid","የተከፈለ")} · {money(line.paid)}</div>
 <strong>{line.after<0?t("Closing advance","መዝጊያ ቅድመ ክፍያ"):t("Closing unpaid","መዝጊያ ያልተከፈለ")} · {money(Math.abs(line.after))}</strong>
 </article>)}
 {report.schedules.lines.length>scheduleLimit&&<button type="button" onClick={()=>moreSchedules(scheduleLimit+12)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </details>}
 <h3>{t("Cash flow","የገንዘብ ፍሰት")}</h3>
 {report.transferred>0&&<small>{t("Internal transfers excluded","የውስጥ ዝውውር አልተካተተም")} · {money(report.transferred)}</small>}
 <p>{t("Opening","መነሻ")} · {money(report.flow.opening)}<br/>{t("Received","የተቀበሉት")} · {money(report.flow.incoming)}<br/>{t("Paid","የተከፈለ")} · {money(report.flow.outgoing)}<br/>{t("Closing","መዝጊያ")} · {money(report.flow.closing)}</p>
 <details>
 <summary>{t("Receipts and payments","ገቢና ክፍያዎች")}</summary>
 <details>
 <summary>{t("Cash, bank and mobile money","ጥሬ ገንዘብ፣ ባንክና ሞባይል ገንዘብ")}</summary>
 {!report.fundsValid?<p role="alert">{t("Check payment accounts before closing.","ከመዝጋትዎ በፊት የክፍያ ሂሳቦችን ያረጋግጡ።")}</p>:
 (["cash","bank","mobile"] as const).map(key=>{
  const a=report.fundActivity[key];
  return <article key={key}>
   <strong>{label(key)} · {money(a.closing)}</strong>
   <div>{t("Opening","መነሻ")} · {money(a.opening)}</div>
   <div>{t("Received","የተቀበሉት")} · {money(a.received)}</div>
   <div>{t("Paid","የተከፈለ")} · {money(a.paid)}</div>
   {a.transferIn>0&&<div>{t("Transferred in","ወደ ሂሳቡ የተዘዋወረ")} · {money(a.transferIn)}</div>}
   {a.transferOut>0&&<div>{t("Transferred out","ከሂሳቡ የተዘዋወረ")} · {money(a.transferOut)}</div>}
  </article>;
 })}
 </details>
 <strong>{t("Received","የተቀበሉት")} · {money(report.flow.incoming)}</strong>
 <div>{t("Paid at sale","በሽያጭ ጊዜ የተከፈለ")} · {money(report.direct.sales)}</div>
 <div>{t("Equipment proceeds","ከመሣሪያ ሽያጭ የተገኘ")} · {money(report.proceeds)}</div>
 <div>{t("Customer collections","ከደንበኞች የተሰበሰበ")} · {money(report.direct.collections)}</div><div>{label("loan")} (+) · {money(report.trial.loan.credit)}</div><div>{w("contribute")} · {money(report.trial.capital.credit)}</div>
 <strong>{t("Paid","የተከፈለ")} · {money(report.flow.outgoing)}</strong>
 <div>{t("Paid at purchase","በግዢ ጊዜ የተከፈለ")} · {money(report.direct.wheat)}</div>
 <div>{t("Supplier settlements","የአቅራቢ ዕዳ ክፍያ")} · {money(report.direct.suppliers)}</div>
 <div>{t("Production costs","የምርት ወጪዎች")} · {money(report.direct.production)}</div>
 <div>{t("Wages paid","የተከፈለ ደመወዝ")} · {money(report.direct.wages)}</div>
 <div>{t("VAT paid","የተከፈለ ተ.እ.ታ")} · {money(report.trial.vat.debit)}</div>
 <div>{t("Other expenses paid","ሌሎች የተከፈሉ ወጪዎች")} · {money(report.direct.expenses)}</div><div>{w("interestCents")} · {money(report.interestPaid)}</div><div>{w("draw")} · {money(report.trial.capital.debit)}</div><div>{label("loan")} (−) · {money(report.trial.loan.debit)}</div><div>{label("equipment")} · {money(report.trial.equipment.debit)}</div>
 </details>
 <p>{t("Net cash movement","የገንዘብ ለውጥ")} · {money(report.netCash)}</p>
 {!readOnly&&(!report.shopFlow.valid||report.shopFlow.entries.length>0)&&<ShopStock key={"shops-"+prefix} flow={report.shopFlow} t={t} money={money}/>}
 {!readOnly&&report.wheatFlow.rows.length>0&&<WheatLots key={"wheat-"+prefix} flow={report.wheatFlow} valid={report.wheatValid} t={t} money={money}/>}
 {!readOnly&&report.payments.entries.length>0&&<ProductionPayments key={"payments-"+prefix} payments={report.payments} money={money} t={t} label={label}/>}
 <details>
 <summary>{t("Stock at cost","የክምችት ዋጋ")} · {money(report.trial.wheat.closing+report.trial.goods.closing+report.trial.shop.closing)}</summary>
 <p>{to} · {t("Wheat plus recorded batch payments. Flour and bran share the batch cost by weight. Shop stock remains a factory asset.","ስንዴና የተመዘገቡ የምርት ወጪዎች። ዱቄትና ፉርሽካ ወጪውን በክብደት ይጋራሉ። በሱቅ ያለ ክምችት የፋብሪካው ንብረት ነው።")}</p>
 {!report.stockValid&&<p role="alert">{t("Check stock dates and quantities before closing.","ከመዝጋትዎ በፊት የክምችት ቀናትና መጠን ያረጋግጡ።")}</p>}
 {!readOnly&&report.stockValid&&tally.total>0&&<>
 <button type="button" aria-expanded={showCounts} onClick={()=>toggleCounts(!showCounts)}>
 {t("Count stock","ክምችት ይቁጠሩ")} · {tally.checked}/{tally.total}</button>
 {showCounts&&<p>{t("Optional. Enter actual kg per lot and shop dispatch. Blank skips a count. Counts stay on this screen and never adjust stock.","አማራጭ። ለእያንዳንዱ ሎትና ወደ ሱቅ ለተላከ ዕቃ ትክክለኛውን ኪሎ ያስገቡ። ያልቆጠሩትን ባዶ ይተዉ። ቆጠራው በዚህ ገጽ ብቻ ይቆያል፤ ክምችትን አይቀይርም።")}</p>}
 </>}
 <label>{t("Find lot, supplier or shop","ሎት፣ አቅራቢ ወይም ሱቅ ይፈልጉ")}<input type="search" value={stockQuery} onChange={e=>{searchStock(e.target.value);moreStock(20)}}/></label>
 <p>{stock.length} · {money(stock.reduce((n,r)=>n+r.cents,0))}</p>
 {stock.slice(0,stockLimit).map(r=><article key={r.id}>
 <strong>{label(r.account)} · {r.lot}</strong>
 <div>{r.source}{r.account==="shop"&&" · #"+r.id.slice(0,8)}</div>
 {showCounts&&report.stockValid&&!readOnly&&r.lines.map(line=><label key={line.key}>
 {line.lot} · {t("Actual kg","ትክክለኛ ኪሎ")} ({line.grams/1000} kg)
 <input inputMode="decimal" autoComplete="off" maxLength={16} value={line.input}
 onChange={e=>setPhysical({...physical,[line.key]:e.target.value})}/>
 {line.diff===null?t("Use up to 3 decimal places","እስከ 3 የአስርዮሽ ቦታዎች ይጠቀሙ"):line.diff===0?t("Matches","ይዛመዳል"):line.diff!==undefined&&
 <strong>{line.diff>0?t("Over","ብልጫ"):t("Short","ጉድለት")} · {Math.abs(line.diff)/1000} kg</strong>}
 </label>)}
 <div>{(r.qty-r.bran)/1000} kg {r.bran!==0&&<> + {r.lot}-B · {r.bran/1000} kg</>}</div>
 <strong>{money(r.cents)}</strong>
 </article>)}
 {stock.length>stockLimit&&<button type="button" onClick={()=>moreStock(stockLimit+20)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </details>
 <details>
 <summary>{t("Why profit differs from cash","ትርፍና ገንዘብ ለምን ይለያያሉ?")}</summary>
 <p>{t("Start with profit. Positive amounts add cash and negative amounts reduce it.","ከትርፍ ይጀምሩ። አዎንታዊ ቁጥሮች ገንዘብ ይጨምራሉ፣ አሉታዊ ቁጥሮች ይቀንሳሉ።")}</p>
 <strong>{t("Period result","የጊዜው ውጤት")} · {money(report.result)}</strong>
 <div>{label("receivable")} · {money(report.adjustments.customers)}</div>
 <div>{t("Stock including shops","ክምችት ከሱቆች ጋር")} · {money(report.adjustments.inventory)}</div>
 <div>{label("prepaid")} · {money(report.adjustments.advances)}</div>
 <div>{label("payable")} · {money(report.adjustments.suppliers)}</div>
 <div>{t("Unpaid salary and expenses","ያልተከፈለ ደመወዝና ወጪ")} · {money(report.adjustments.obligations)}</div>
 <div>{label("vat")} · {money(report.adjustments.tax)}</div>
 <div>{label("disposal")} (−) · {money(report.gain)}</div>
 <div>{label("depreciation")} (+) · {money(report.trial.depreciation.debit)}</div>
 <strong>{t("Net operating cash flow","የተጣራ የሥራ ገንዘብ ፍሰት")} · {money(report.operatingCash)}</strong>
 <div>{t("Investing","ኢንቨስትመንት")} · {money(report.investing)}</div>
 <div>{t("Financing","ፋይናንስ")} · {money(report.financing)}</div>
 </details>
 <h3>{t("Balance sheet","የሂሳብ ሚዛን")}</h3>
 {(["cash","bank","mobile","receivable","wheat","goods","shop","prepaid"] as const).map(a=><div key={a}>{label(a)} · {money(report.trial[a].closing)}</div>)}
 {(["payable","vat","accrued","wagesDue"] as const).map(a=><div key={a}>{label(a)} · {money(-report.trial[a].closing)}</div>)}
 {!readOnly&&<TradePanel key={"trade-"+prefix} trade={report.trade} t={t} money={money}/>}
 <details>
 <summary>{t("Open customer and supplier balances","ያልተከፈለ የደንበኛና የአቅራቢ ሂሳብ")} · {report.invoices.length}</summary>
 {!report.settlementsValid?<p role="alert">{t("Payment records do not match invoices. Check the journal before closing.","ክፍያዎች ከሂሳቡ ጋር አይዛመዱም። ከመዝጋት በፊት መዝገቡን ያረጋግጡ።")}</p>:<>
 <small>{t("Days since sale or purchase at period end. Payment deadlines are unknown.","እስከ መጨረሻው ቀን ከሽያጭ ወይም ከግዢ ያለፉ ቀናት። የክፍያ ገደብ አልተገለጸም።")}</small>
 {(["in","out"] as const).map(d=><article key={d}>
 <strong>{label(d==="in"?"receivable":"payable")}</strong>
 {[t("0–29 days","0–29 ቀን"),t("30–59 days","30–59 ቀን"),t("60+ days","60+ ቀን"),t("Opening balance","መነሻ ሂሳብ")].map((name,i)=><div key={name}>{name} · {money(report.aging[d][i])}</div>)}
 </article>)}
 <label>{t("Find party, lot or reference","ስም፣ ሎት ወይም ማጣቀሻ ይፈልጉ")}<input type="search" value={party} onChange={e=>{searchParty(e.target.value);moreInvoices(15)}}/></label>
 {invoices.slice(0,invoiceLimit).map(r=><article key={r.id}>
 <strong>{r.party} · {money(r.due)}</strong>
 <div>{label(r.direction==="in"?"receivable":"payable")} · {r.lot}</div>
 <small>{r.days===null?t("Opening balance","መነሻ ሂሳብ"):r.date+" · "+r.days+t(" days"," ቀን")}</small>
 </article>)}
 {invoices.length>invoiceLimit&&<button type="button" onClick={()=>moreInvoices(invoiceLimit+15)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </>}
 </details>
 <p>{t("Opening equity","መነሻ የባለቤት ድርሻ")} · {money(report.openingEquity)}<br/>
 {w("contribute")} (+) · {money(report.trial.capital.credit)}<br/>
 {w("draw")} (−) · {money(report.trial.capital.debit)}<br/>
 {t("Period result","የጊዜው ውጤት")} · {money(report.result)}<br/>
 <strong>{t("Closing equity","መዝጊያ የባለቤት ድርሻ")} · {money(report.closingEquity)}</strong></p>
 <details onToggle={e=>expandCapital(e.currentTarget.open)}>
 <summary>{w("capitalFlow")}</summary>
 <p>{label("equipment")} · {money(report.trial.equipment.closing)}<br/>{label("accumulated")} · {money(-report.trial.accumulated.closing)}<br/>
 {label("loan")} · {money(-report.trial.loan.closing)}</p>
 {!report.capitalValid?<p role="alert">{t("Check equipment and loan totals before closing.","ከመዝጋትዎ በፊት የመሣሪያና የብድር ድምር ያረጋግጡ።")}</p>:
 capitalOpen&&<CapitalDetail key={prefix} movement={report.movement} t={t} money={money}/>}
 </details>
 <p>{label("capital")} · {money(report.capital)}</p>
 <p>{t("Assets","ንብረት")} · {money(report.assets)}<br/>{t("Liabilities","ዕዳ")} · {money(report.liabilities)}<br/>{t("Cumulative result","ድምር ውጤት")} · {money(report.earnings)}</p>
 {!readOnly&&to===today&&<details>
 <summary>{w("accountCode")}</summary>
 <p>{t("Change this branch’s code from today. Earlier reports keep their codes. Posting rules stay the same.","የቅርንጫፉን መለያ ከዛሬ ጀምሮ ይቀይሩ። የቀድሞ ሪፖርቶችና የሂሳብ አመዘጋገብ አይለወጡም።")}</p>
 <label>{t("Account","ሂሳብ")}<select value={selected} onChange={e=>{select(e.target.value as Account);change("")}}>
 {accounts.map(a=><option value={a} key={a}>{label(a)}</option>)}</select></label>
 <label>{t("New code · 3 to 8 digits","አዲስ መለያ · ከ3 እስከ 8 አሃዞች")}
 <input value={code} maxLength={8} inputMode="numeric" onChange={e=>change(e.target.value)}/></label>
 {code&&Object.values(report.codes).includes(code)&&<p role="alert">{w("duplicate")}</p>}
 <button type="button" disabled={blocked||!/^\d{3,8}$/.test(code)||Object.values(report.codes).includes(code)} onClick={()=>{
  if(confirm(label(selected)+" → "+code+"?")){
   saveCode({account:selected,code,previousCode:report.codes[selected]});change("");
  }
 }}>{t("Save code","መለያ አስቀምጥ")}</button>
 </details>}
 <details onToggle={e=>expand(e.currentTarget.open)}>
 <summary>{t("Account activity","የሂሳብ እንቅስቃሴ")}</summary>
 <label>{t("Account","ሂሳብ")}<select value={inspect} onChange={e=>{setInspect(e.target.value as Account);moreLines(15)}}>
 {accounts.map(a=><option value={a} key={a}>{label(a)}</option>)}</select></label>
 <p>{t("Opening","መነሻ")} · {amount(report.trial[inspect].opening)}<br/>
 {dr} · {money(report.trial[inspect].debit)} · {cr} · {money(report.trial[inspect].credit)}<br/>
 {t("Closing","መዝጊያ")} · {amount(report.trial[inspect].closing)}</p>
 {activity===null?<p role="alert">{w("closeMismatch")}</p>:<>
 {activity.length===0&&<p>{t("No entries in this period","በዚህ ጊዜ ምንም መዝገብ የለም")}</p>}
 {activity.slice(-lineLimit).reverse().map(r=><article key={r.id+r.date+r.debit+r.credit}>
 <strong>{r.date} · {w(r.action)} · #{r.id.slice(0,8)}</strong>
 <div>{r.debit===inspect?dr:cr} · {money(r.cents)} · {label(r.opposite)}</div>
 <div>{t("Balance after entry","ከምዝገባው በኋላ ያለ ቀሪ")} · {amount(r.balance)}</div>
 </article>)}
 {activity.length>lineLimit&&<button type="button" onClick={()=>moreLines(lineLimit+15)}>{t("Show earlier entries","የቀድሞ መዝገቦችን አሳይ")}</button>}
 </>}
 </details>
 <TrialPanel key={"trial-"+prefix} trial={report.trial} codes={report.codes} t={t} money={money}/>
 <details><summary>{t("Journal","የዕለት መዝገብ")} · {report.rows.length}</summary>
 {report.rows.slice(-limit).reverse().map(r=><article key={r.id+r.date+r.debit+r.credit}>
 <strong>{r.date} · {w(r.action)} · #{r.id.slice(0,8)}</strong>
 <div>{dr} {label(r.debit)} · {cr} {label(r.credit)}</div>{money(r.cents)}</article>)}
 {report.rows.length>limit&&<button type="button" onClick={()=>show(limit+24)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </details>
 {tally.differences>0&&<p role="alert">{t("Stock at cost → Count stock. Clear search and check differences","የክምችት ዋጋ → ክምችት ይቁጠሩ። ፍለጋውን ያጽዱና ልዩነቱን ያረጋግጡ")} · {tally.differences}</p>}
 {next&&to>next&&to<=last&&<p>{w("earlierPeriod")} · {next.slice(0,7)}</p>}
 {eligible&&<details onToggle={e=>check(e.currentTarget.open)}>
 <summary>{w("closePeriod")}</summary>
 <p>{t("Sync every device and check all earlier months first. Closing locks opening balances and all months through this date. Late entries go to review. This cannot be undone.","ሁሉንም መሣሪያዎች ያመሳስሉና ያለፉትን ወራት ይፈትሹ። መነሻ ሂሳብና እስከዚህ ቀን ያሉት ወራት ይዘጋሉ። የዘገዩ መዝገቦች ለግምገማ ይቀርባሉ። ማደስ አይቻልም።")}</p>
 {preview&&<>
 {Object.entries(preview.results).map(([key,ok])=><div key={key}>{w(key)} · {ok?t("Matches","ይዛመዳል"):t("Check records","መዝገቦቹን ይፈትሹ")}</div>)}
 {preview.pending>0&&<p role="alert">{w("openReview")} · {preview.pending}</p>}
 </>}
 {(preview===null||preview?.matches===false)&&<p role="alert">{w("closeMismatch")}</p>}
 {discrepancy&&<p role="alert">{t("Check physical counts and account balances above.","ከላይ ያለውን ቆጠራና የሂሳብ ቀሪ ያረጋግጡ።")}</p>}
 {syncBeforeClose&&<p role="alert">{t("Sync this branch on this device before closing. The enrolled user must sign in and choose Offline access → Sync and renew.","ጊዜውን ከመዝጋት በፊት ይህን ቅርንጫፍ በዚህ መሣሪያ ያመሳስሉ። የተመዘገበው ተጠቃሚ ገብቶ ያለ ኢንተርኔት መግቢያ → ያመሳስሉና ያድሱ ይምረጥ።")}</p>}
 <button type="button" disabled={blocked||syncBeforeClose||!preview?.matches||!!preview?.pending||discrepancy} onClick={()=>{
 if(window.confirm(t("Permanently close all periods through ","እስከዚህ ቀን ያሉትን ሁሉንም ጊዜያት በቋሚነት ይዝጉ ")+to+"?"))closeMonth(to);
 }}>{w("closePeriod")} · {to}</button>
 </details>}
 </>}
 </details>
}
function TradePanel({trade,t,money}:{trade:ReturnType<typeof ledger>["trade"];t:(en:string,am:string)=>string;money:(n:number)=>string}){
 const [open,expand]=useState(false);
 const [query,find]=useState("");
 const [limit,more]=useState(10);
 const [selected,choose]=useState("");
 const [count,show]=useState(12);
 const q=query.trim().toLowerCase();
 const matches=useMemo(()=>open?trade.statements.filter(s=>!q||s.party.toLowerCase().includes(q)||
  s.lines.some(l=>[l.reference,l.invoice,l.lot].some(v=>v.toLowerCase().includes(q)))):[],[open,q,trade]);
 const due=t("Closing amount due","የመዝጊያ ዕዳ");
 return <details onToggle={e=>expand(e.currentTarget.open)} style={{overflowWrap:"anywhere"}}>
  <summary>{t("Customer and supplier statements","የደንበኛና የአቅራቢ ሂሳብ ዝርዝር")}</summary>
  {!trade.matches?<p role="alert">{t("Payments do not match the ledger. Review invoices before closing.","ክፍያዎች ከመዝገቡ ጋር አይዛመዱም። ከመዝጋትዎ በፊት ደረሰኞችን ያረጋግጡ።")}</p>:open&&<>
   <p>{t("Search shows the whole account. Unregistered names are grouped by exact spelling. Sales include VAT where recorded.","ፍለጋው ሙሉ ሂሳቡን ያሳያል። ያልተመዘገቡ ስሞች በተመሳሳይ አጻጻፍ ይመደባሉ። ሽያጭ የተመዘገበ ተ.እ.ታን ያካትታል።")}</p>
   <label>{t("Search statements","የሂሳብ ዝርዝር ይፈልጉ")}<input type="search" value={query} onChange={e=>{find(e.target.value);more(10);choose("")}}/></label>
   {!matches.length&&<p>{t("No matching accounts","ተዛማጅ ሂሳብ የለም")}</p>}
   {matches.slice(0,limit).map(s=><article key={s.key}>
    <button type="button" aria-expanded={s.key===selected} onClick={()=>{choose(selected===s.key?"":s.key);show(12)}}>
     {s.party} · {s.direction==="out"?t("Supplier","አቅራቢ"):s.registered?t("Wholesaler","ጅምላ ነጋዴ"):t("Customer","ደንበኛ")} · {due} {money(s.closing)}
    </button>
    {selected===s.key&&<>
     <p>{t("Opening amount due","የመነሻ ዕዳ")} · {money(s.opening)}<br/>
      {s.direction==="in"?t("Sales","ሽያጭ"):t("Purchases","ግዢ")} · {money(s.gross)}<br/>
      {t("Paid immediately","ወዲያው የተከፈለ")} · {money(s.immediate)}<br/>
      {t("Debt payments","የዕዳ ክፍያዎች")} · {money(s.settled)}</p>
     {s.lines.slice(0,count).map(l=><p key={JSON.stringify([l.invoice,l.reference])}>
      {l.date} · {l.lot} · {l.reference||money(l.gross)}<br/>
      <small>{t("Record","መዝገብ")} · {l.invoice}</small><br/>
      {t("Paid","የተከፈለ")} · {money(l.paid)}<br/>
      {t("Running amount due","የቀረ ዕዳ")} · {money(l.balance)}
     </p>)}
     {s.lines.length>count&&<button type="button" onClick={()=>show(count+12)}>{t("More entries","ተጨማሪ መዝገቦች")}</button>}
    </>}
   </article>)}
   {matches.length>limit&&<button type="button" onClick={()=>more(limit+10)}>{t("More accounts","ተጨማሪ ሂሳቦች")}</button>}
  </>}
 </details>;
}

function CapitalDetail({movement,t,money}:{movement:ReturnType<typeof ledger>["movement"];t:(en:string,am:string)=>string;money:(n:number)=>string}){
 const [limit,more]=useState(10);
 const {assets,loans,funds:f}=movement;
 return <div style={{overflowWrap:"anywhere"}}>
 <p>{t("Owner deposits / withdrawals","የባለቤት ገቢ / ወጪ")} · {money(f.contributed)} / {money(f.drawn)}</p>
 {loans.length>0&&<p>{t("Only principal reduces debt. Paid interest is an operating expense.","ዕዳን የሚቀንሰው የዋናው ብድር ክፍያ ብቻ ነው። የተከፈለ ወለድ የሥራ ወጪ ነው።")}</p>}
 {loans.slice(0,limit).map(l=><article key={l.reference}>
 <strong>{l.reference} · {t("Principal remaining","ቀሪ ዋና ዕዳ")} · {money(l.closing)}</strong>
 <div>{t("Opening loan","መነሻ ብድር")} · {money(l.opening)}</div>
 <div>{t("Borrowed","የተበደሩት")} · {money(l.borrowed)}</div>
 <div>{t("Principal paid","የተከፈለ ዋና ዕዳ")} · {money(l.principal)}</div>
 <div>{t("Interest paid","የተከፈለ ወለድ")} · {money(l.interest)}</div>
 </article>)}
 {assets.length>0&&<p>{t("Depreciation starts the month after purchase and stops before the disposal month.","የዋጋ ቅናሽ ከግዢው ቀጣይ ወር ጀምሮ እስከ ማስወገጃው ወር በፊት ይሰላል።")}</p>}
 {assets.slice(0,limit).map(a=><article key={a.reference}>
 <strong>{a.reference} · {a.note}</strong>
 <div>{a.acquired} · {money(a.cost)} · {a.months} {t("months","ወራት")}</div>
 <div>{t("Opening book value","መነሻ የመዝገብ ዋጋ")} · {money(a.opening)}</div>
 {a.added>0&&<div>{t("Purchase","ግዢ")} · {money(a.added)}</div>}
 <div>{t("Period depreciation","የጊዜው የዋጋ ቅናሽ")} · {money(a.charge)}</div>
 {a.exit&&<>
 <div>{a.exit.date} · {a.exit.reference}</div>
 <div>{t("Book value / received","ቀሪ ዋጋ / የተቀበሉት")} · {money(a.removed)} / {money(a.exit.proceeds)}</div>
 <div>{t("Gain or loss","ትርፍ ወይም ኪሳራ")} · {money(a.exit.proceeds-a.removed)}</div>
 </>}
 <strong>{t("Closing book value","መዝጊያ የመዝገብ ዋጋ")} · {money(a.closing)}</strong>
 </article>)}
 {Math.max(assets.length,loans.length)>limit&&<button type="button" onClick={()=>more(limit+10)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </div>;
}

function ProductionPayments({payments,money,t,label}:{payments:ReturnType<typeof ledger>["payments"];
 money:(n:number)=>string;t:(en:string,am:string)=>string;label:(fund:"cash"|"bank"|"mobile")=>string}){
 const [open,expand]=useState(false);
 const [query,search]=useState("");
 const [limit,more]=useState(10);
 const [selected,select]=useState("");
 const q=query.trim().toLowerCase();
 const matches=useMemo(()=>open?payments.entries.filter(p=>!q||p.reference.toLowerCase().includes(q)||
  p.note.toLowerCase().includes(q)||p.shares.some(s=>s.lot.toLowerCase().includes(q))):[],[open,q,payments]);
 return <details onToggle={e=>expand(e.currentTarget.open)} style={{overflowWrap:"anywhere"}}>
  <summary>{t("Production payments by batch","የምርት ክፍያዎች በባች")} · {money(payments.paid)}</summary>
  {!payments.valid?<p role="alert">{t("Check payment amounts and batch weights before closing.","ከመዝጋትዎ በፊት ክፍያዎችንና የባች ክብደትን ያረጋግጡ።")}</p>:open&&<>
   <p>{t("Each payment is split by flour and bran weight. Search shows the whole payment. The period total stays the same.","ክፍያው በዱቄትና በፉርሽካ ክብደት ይከፈላል። ፍለጋው ሙሉ ክፍያውን ያሳያል። የጊዜው ድምር አይቀየርም።")}</p>
   <label>{t("Find payment, note or batch","ክፍያ፣ ማስታወሻ ወይም ባች ይፈልጉ")}<input type="search" value={query} onChange={e=>{search(e.target.value);more(10);select("")}}/></label>
   {!matches.length&&<p>{t("No matching payments","ተዛማጅ ክፍያ የለም")}</p>}
   {matches.slice(0,limit).map(p=><article key={p.reference}>
    <button type="button" aria-expanded={selected===p.reference} onClick={()=>select(selected===p.reference?"":p.reference)}>
     {p.date} · {p.reference} · {money(p.total)}
    </button>
    {selected===p.reference&&<>
     <p>{p.note} · {label(p.funds)}</p>
     {p.shares.map(s=><div key={s.lot}>{s.lot} · {s.grams/1000} {t("kg","ኪግ")} · {money(s.cents)}</div>)}
    </>}
   </article>)}
   {matches.length>limit&&<button type="button" onClick={()=>more(limit+10)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
  </>}
 </details>;
}

function WheatLots({flow,valid,t,money}:{flow:ReturnType<typeof ledger>["wheatFlow"];valid:boolean;
 t:(en:string,am:string)=>string;money:(cents:number)=>string}){
 const [open,expand]=useState(false);
 const [query,find]=useState("");
 const [selected,choose]=useState("");
 const [limit,more]=useState(10);
 const [runLimit,show]=useState(12);
 const q=query.trim().toLowerCase();
 const rows=useMemo(()=>open?flow.rows.filter(r=>!q||[r.lot,r.supplier].some(v=>v.toLowerCase().includes(q))||
  r.runs.some(x=>x.batch.toLowerCase().includes(q)||(x.batch+"-B").toLowerCase()===q)):[],[open,flow,q]);
 const kg=(n:number)=>n/1000+" "+t("kg","ኪግ");
 const amounts=(grams:number,cents:number)=>kg(grams)+" · "+money(cents);
 return <details onToggle={e=>expand(e.currentTarget.open)} style={{overflowWrap:"anywhere"}}>
  <summary>{t("Wheat by supplier lot","ስንዴ በአቅራቢ ሎት")} · {kg(flow.totals.remaining)}</summary>
  {!valid?<p role="alert">{t("Check wheat quantities and costs before closing.","ከመዝጋትዎ በፊት የስንዴ መጠንና ዋጋ ያረጋግጡ።")}</p>:open&&<>
   <p>{t("Closing stock includes held and blocked wheat. Milling costs here include wheat only.","የመዝጊያ ክምችት በጥበቃ ላይ ያለና የታገደ ስንዴን ያካትታል። እዚህ የሚታየው የስንዴ ወጪ ብቻ ነው።")}</p>
   <label>{t("Find wheat lot, supplier or output batch","የስንዴ ሎት፣ አቅራቢ ወይም የምርት ባች ይፈልጉ")}<input type="search" value={query} onChange={e=>{find(e.target.value);choose("");more(10)}}/></label>
   {!rows.length&&<p>{t("No matching lots","ተዛማጅ ሎት የለም")}</p>}
   {rows.slice(0,limit).map(r=><article key={r.id}>
    <button type="button" aria-expanded={selected===r.id} onClick={()=>{choose(selected===r.id?"":r.id);show(12)}}>
     {r.lot} · {r.supplier} · {kg(r.remaining)}
    </button>
    {selected===r.id&&<>
     <p>{t("Received on","የገባበት ቀን")} · {r.date}<br/>{t("Expiry","የሚያበቃበት ቀን")} · {r.expiry}</p>
     {!r.checks.length&&<p>{t("Awaiting quality approval","የጥራት ማረጋገጫ ይጠብቃል")}</p>}
     {r.checks.map(c=><div key={c.action}>{c.date} · {c.action==="release"?t("Approved","ጸድቋል"):t("Blocked","ታግዷል")} · {c.record}</div>)}
     <p>{t("Opening","መነሻ")} · {amounts(r.opening,r.openingCost)}<br/>
     {t("Purchased","የተገዛ")} · {amounts(r.received,r.purchase)}<br/>
     {t("Milled","የተፈጨ")} · {amounts(r.used,r.material)}<br/>
     <strong>{t("Closing","መዝጊያ")} · {amounts(r.remaining,r.value)}</strong></p>
     {r.runs.slice(0,runLimit).map(x=><p key={x.batch}>{x.date} · {amounts(x.grams,x.cents)}<br/>
      {t("Flour","ዱቄት")} · {x.batch} · {kg(x.flour)}<br/>
      {t("Bran","ፉርሽካ")} · {x.batch}-B · {kg(x.bran)}</p>)}
     {r.runs.length>runLimit&&<button type="button" onClick={()=>show(runLimit+12)}>{t("More batches","ተጨማሪ ባቾች")}</button>}
    </>}
   </article>)}
   {rows.length>limit&&<button type="button" onClick={()=>more(limit+10)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
  </>}
 </details>;
}

function ReceiptRegister({register,t,money}:{register:ReturnType<typeof ledger>["register"];t:(a:string,b:string)=>string;money:(n:number)=>string}){
 const [open,expand]=useState(false);
 const [query,search]=useState("");
 const [limit,more]=useState(12);
 const term=query.trim().toLowerCase().replace(/^#/,"");
 const matches=useMemo(()=>open?register.receipts.filter(r=>!term||[r.id,r.customer,r.lot,r.date].some(v=>v.toLowerCase().includes(term))):[],[open,register,term]);
 if(!register.valid)return <p role="alert">{t("Check sales and VAT payments before closing.","ወሩን ከመዝጋት በፊት ሽያጮችንና የተ.እ.ታ ክፍያዎችን ያረጋግጡ።")}</p>;
 if(!register.receipts.length)return null;
 return <details onToggle={e=>expand(e.currentTarget.open)}>
 <summary>{t("Check individual sales","እያንዳንዱን ሽያጭ ያረጋግጡ")} · {register.receipts.length}</summary>
 {open&&<>
 <small>{t("Amounts at sale. Later collections do not change VAT or the original credit shown here.","የሽያጭ ጊዜ መጠኖች። በኋላ የተሰበሰበ ገንዘብ ተ.እ.ታን ወይም እዚህ የሚታየውን የመጀመሪያ ዱቤ አይቀይርም።")}</small>
 <label>{t("Receipt, customer, batch or date","ደረሰኝ፣ ደንበኛ፣ የምርት ቡድን ወይም ቀን")}<input type="search" value={query} onChange={e=>{search(e.target.value);more(12);}}/></label>
 {!matches.length&&<p>{t("No matching sales","ተዛማጅ ሽያጭ የለም")}</p>}
 {matches.slice(0,limit).map(r=><article key={r.id} style={{overflowWrap:"anywhere"}}>
 <strong>{r.date} · #{r.id.slice(0,8)}</strong>
 <div>{r.customer} · {r.lot}</div>
 <div>{t("Total","ድምር")} · {money(r.gross)}</div>
 <div>{t("Before VAT","ከታክስ በፊት")} · {money(r.net)}</div>
 <div>{r.rate?"VAT "+r.rate/100+"%":t("No VAT recorded","ታክስ አልተመዘገበም")} · {money(r.tax)}</div>
 <div>{t("Paid at sale","በሽያጭ ጊዜ የተከፈለ")} · {money(r.paid)}</div>
 <div>{t("Original credit","የመጀመሪያ ዱቤ")} · {money(r.credit)}</div>
 </article>)}
 {matches.length>limit&&<button type="button" onClick={()=>more(limit+12)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </>}
 </details>;
}

function ShopStock({flow,t,money}:{flow:ReturnType<typeof ledger>["shopFlow"];t:(a:string,b:string)=>string;money:(n:number)=>string}){
 const [open,expand]=useState(false);
 const [query,search]=useState("");
 const [limit,more]=useState(10);
 const term=query.trim().toLowerCase().replace(/^#/,"");
 const matches=open?flow.entries.filter(d=>!term||[d.id,d.lot,d.shop,...d.returns.map(r=>r.lot)].some(v=>v.toLowerCase().includes(term))):[];
 if(!flow.valid)return <p role="alert">{t("Check own-shop dispatches and returns before closing.","ወሩን ከመዝጋት በፊት ወደ ራስ ሱቅ የተላኩና የተመለሱ ዕቃዎችን ያረጋግጡ።")}</p>;
 const totals=flow.totals;
 return <details onToggle={e=>expand(e.currentTarget.open)}>
 <summary>{t("Own-shop dispatches and returns","የራስ ሱቅ ጭነቶችና ተመላሾች")} · {money(totals.closing)}</summary>
 {open&&<>
 <p>{t("All shops at cost. Transfers and returns create no sales or debt. Check physical stock separately.","የሁሉም ሱቆች ክምችት በወጪ ዋጋ። ዝውውርና ተመላሽ ሽያጭ ወይም ዕዳ አይፈጥሩም። ተጨባጭ ክምችትን ለብቻ ያረጋግጡ።")}</p>
 <div>{t("Opening","መነሻ")} · {money(totals.opening)}</div>
 <div>{t("Sent","የተላከ")} · {money(totals.sent)}</div>
 <div>{t("Returned","የተመለሰ")} · {money(totals.returned)}</div>
 <label>{t("Find shop, dispatch or batch","ሱቅ፣ ጭነት ወይም ባች ይፈልጉ")}<input type="search" value={query} onChange={e=>{search(e.target.value);more(10);}}/></label>
 {!matches.length&&<p>{t("No matching dispatches","ተዛማጅ ጭነት የለም")}</p>}
 {matches.slice(0,limit).map(d=><article key={d.id} style={{overflowWrap:"anywhere"}}>
 <strong>{d.shop} · {d.lot} · #{d.id.slice(0,8)}</strong>
 <div>{d.date} · {d.qty/1000} {t("kg","ኪግ")}</div>
 <div>{d.carried?t("Opening","መነሻ"):t("Sent","የተላከ")} · {(d.carried?d.startQty:d.qty)/1000} {t("kg","ኪግ")} · {money(d.carried?d.opening:d.sent)}</div>
 {d.returns.map(r=><div key={r.id}>{t("Returned","የተመለሰ")} · {r.date} · {r.lot} · {r.qty/1000} {t("kg","ኪግ")} · {money(r.cents)}</div>)}
 <strong>{t("At shop","በሱቅ ያለ")} · {d.remaining/1000} {t("kg","ኪግ")} · {money(d.closing)}</strong>
 </article>)}
 {matches.length>limit&&<button type="button" onClick={()=>more(limit+10)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </>}
 </details>;
}
