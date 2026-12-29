import {useState,useMemo} from "react";
import {accounts,chart,ledger} from "./ledger";
import {closedThrough,monthEnd,type State} from "./domain";
import type {Scope} from "./access";

export function MillLedger({site,events,today,t,w,money,closeMonth,blocked}:{blocked:boolean;closeMonth:(date:string)=>void;site:Scope;events:State["events"];today:string;t:(a:string,b:string)=>string;w:(key:string)=>string;money:(n:number)=>string}){
 const [open,setOpen]=useState(false);
 const [from,start]=useState(today.slice(0,7)+"-01");
 const [to,end]=useState(today);
 const [limit,show]=useState(24);
 const report=useMemo(()=>{
  if(!open)return;
  try{return ledger(site,events,from,to);}catch{return null;}
 },[open,site,events,from,to]);
 const locked=closedThrough(events);
 const previous=new Date(today);
 previous.setUTCDate(0);
 const last=previous.toISOString().slice(0,10);
 const dr=t("Debit","ዴቢት"),cr=t("Credit","ክሬዲት");
 const label=(a:keyof typeof chart)=>t(chart[a][0],chart[a][1]);
 const amount=(n:number)=>money(Math.abs(n))+(n<0?" "+cr:n>0?" "+dr:"");
 return <details onToggle={e=>setOpen(e.currentTarget.open)}>
 <summary>{t("General ledger · preview","ዋና መዝገብ · ቅድመ ዕይታ")}</summary>
 <p>{t("Monthly costs accrue across the full calendar month. Daily costs accrue from the first payment day. Cash changes only on payment. Payroll deductions are excluded.","ወርሃዊ ወጪ በወሩ ቀናት ይከፈላል። ዕለታዊ ወጪ ከመጀመሪያው ክፍያ ቀን ይጀምራል። ገንዘብ የሚቀንሰው ሲከፈል ብቻ ነው። የደመወዝ ተቀናሾች አልተካተቱም።")}</p>
 {locked&&<p>{t("Closed through","የተዘጋው እስከ")} · {locked}</p>}
 <button type="button" onClick={()=>{start(last.slice(0,7)+"-01");end(last)}}>{t("Previous month","ያለፈው ወር")}</button>
 <label>{t("From","ከ")}<input type="date" value={from} max={to} onChange={e=>start(e.target.value)}/></label>
 <label>{t("Through","እስከ")}<input type="date" value={to} max={today} onChange={e=>end(e.target.value)}/></label>
 {report===null&&<p role="alert">{t("Check dates and branch records. Ledger unavailable.","ቀንና መዝገቦችን ያረጋግጡ። መዝገቡ አይገኝም።")}</p>}
 {report&&<>
 <h3>{t("Profit and loss","ትርፍና ኪሳራ")}</h3>
 <p>{label("revenue")} · {money(report.trial.revenue.credit)}<br/>{label("cost")} · {money(report.trial.cost.debit)}<br/>{label("salary")} · {money(report.trial.salary.debit)}<br/>{label("expense")} · {money(report.trial.expense.debit)}</p>
 <p>{t("Period result","የጊዜው ውጤት")} · {money(report.result)}</p>
 <h3>{t("Cash flow","የገንዘብ ፍሰት")}</h3>
 {report.transferred>0&&<small>{t("Internal transfers excluded","የውስጥ ዝውውር አልተካተተም")} · {money(report.transferred)}</small>}
 <p>{t("Opening","መነሻ")} · {money(report.flow.opening)}<br/>{t("Received","የተቀበሉት")} · {money(report.flow.incoming)}<br/>{t("Paid","የተከፈለ")} · {money(report.flow.outgoing)}<br/>{t("Closing","መዝጊያ")} · {money(report.flow.closing)}</p>
 <p>{t("Net cash movement","የገንዘብ ለውጥ")} · {money(report.netCash)}</p>
 <h3>{t("Balance sheet","የሂሳብ ሚዛን")}</h3>
 {(["cash","bank","mobile","receivable","wheat","goods","shop","prepaid"] as const).map(a=><div key={a}>{label(a)} · {money(report.trial[a].closing)}</div>)}
 {(["payable","vat","accrued","wagesDue"] as const).map(a=><div key={a}>{label(a)} · {money(-report.trial[a].closing)}</div>)}
 <p>{label("capital")} · {money(report.capital)}</p>
 <p>{t("Assets","ንብረት")} · {money(report.assets)}<br/>{t("Liabilities","ዕዳ")} · {money(report.liabilities)}<br/>{t("Cumulative result","ድምር ውጤት")} · {money(report.earnings)}</p>
 <details><summary>{t("Trial balance","የሙከራ ሚዛን")}</summary>
 <p>{dr} {money(report.debits)} · {cr} {money(report.credits)}</p>
 {accounts.map(a=>{const row=report.trial[a];return <article key={a}><strong>{label(a)}</strong>
 <div>{t("Opening","መነሻ")} · {amount(row.opening)}</div>
 <div>{dr} {money(row.debit)} · {cr} {money(row.credit)}</div>
 <div>{t("Closing","መዝጊያ")} · {amount(row.closing)}</div></article>})}</details>
 <details><summary>{t("Journal","የዕለት መዝገብ")} · {report.rows.length}</summary>
 {report.rows.slice(-limit).reverse().map(r=><article key={r.id+r.debit+r.credit}>
 <strong>{r.date} · {w(r.action)} · #{r.id.slice(0,8)}</strong>
 <div>{dr} {label(r.debit)} · {cr} {label(r.credit)}</div>{money(r.cents)}</article>)}
 {report.rows.length>limit&&<button type="button" onClick={()=>show(limit+24)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </details>
 {to>locked&&to<=last&&monthEnd(to)===to&&from===to.slice(0,7)+"-01"&&<details>
 <summary>{w("closePeriod")}</summary>
 <p>{t("Sync every device and check all earlier months first. Closing locks opening balances and all months through this date. Late entries go to review. This cannot be undone.","ሁሉንም መሣሪያዎች ያመሳስሉና ያለፉትን ወራት ይፈትሹ። መነሻ ሂሳብና እስከዚህ ቀን ያሉት ወራት ይዘጋሉ። የዘገዩ መዝገቦች ለግምገማ ይቀርባሉ። ማደስ አይቻልም።")}</p>
 <button type="button" disabled={blocked} onClick={()=>{
 if(window.confirm(t("Permanently close all periods through ","እስከዚህ ቀን ያሉትን ሁሉንም ጊዜያት በቋሚነት ይዝጉ ")+to+"?"))closeMonth(to);
 }}>{w("closePeriod")} · {to}</button>
 </details>}
 </>}
 </details>
}