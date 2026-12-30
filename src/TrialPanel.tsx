import {useState} from "react";
import {chart,accounts,type Account} from "./chart";
import {trialBalance} from "./trialBalance";

export function TrialPanel({trial,codes,t,money}:{
 trial:Parameters<typeof trialBalance>[0];codes:Record<Account,string>;
 t:(en:string,am:string)=>string;money:(n:number)=>string;
}){
 const [open,expand]=useState(false);
 const [all,show]=useState(false);
 const totals=trialBalance(trial,codes);
 const dr=t("Debit","ዴቢት"),cr=t("Credit","ክሬዲት");
 const amount=(n:number)=>money(Math.abs(n))+(n<0?" "+cr:n>0?" "+dr:"");
 const lines=accounts.filter(a=>all||Object.values(trial[a]).some(n=>n!==0))
  .sort((a,b)=>codes[a].localeCompare(codes[b]));
 return <details onToggle={e=>expand(e.currentTarget.open)}>
 <summary>{t("Trial balance","የሙከራ ሚዛን")}</summary>
 {open&&<>
 {(["opening","activity","closing"] as const).map(side=><p key={side}>
 <strong>{side==="opening"?t("Opening balances","መነሻ ሂሳቦች"):side==="closing"?t("Closing balances","መዝጊያ ሂሳቦች"):t("Period movements","የጊዜው እንቅስቃሴ")}</strong><br/>
 {dr} · {money(totals[side].debit)}<br/>{cr} · {money(totals[side].credit)}
 </p>)}
 <label><input type="checkbox" checked={all} onChange={e=>show(e.target.checked)}/>{t("Include unused accounts","ጥቅም ላይ ያልዋሉ ሂሳቦችን አካትት")}</label>
 {lines.map(a=>{const row=trial[a];return <article key={a}>
 <strong>{codes[a]} · {t(chart[a][0],chart[a][1])}</strong>
 <div>{t("Opening","መነሻ")} · {amount(row.opening)}</div>
 <div>{dr} · {money(row.debit)}</div>
 <div>{cr} · {money(row.credit)}</div>
 <div>{t("Closing","መዝጊያ")} · {amount(row.closing)}</div>
 </article>})}
 </>}
 </details>;
}
