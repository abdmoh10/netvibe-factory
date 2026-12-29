import {useState} from "react";
import type {Scope} from "./access";
import {chart,accounts,type staffStatement} from "./ledger";
import {commandId} from "./queue";
import {request,type Session} from "./session";

type Person={id:string;name:string;role:string;enabled:boolean;previous:string|null};
type Statement=ReturnType<typeof staffStatement>;
export function FinanceAccess({site,user,t,w,money,today,blocked,refresh}:{
 site:Scope;user:Session;t:(en:string,am:string)=>string;w:(key:string)=>string;
 money:(n:number)=>string;today:string;blocked:boolean;refresh:()=>Promise<void>;
}){
 const owner=site.role==="owner";
 const [team,setTeam]=useState<Person[]>();
 const [report,setReport]=useState<Statement>();
 const [month,setMonth]=useState(today.slice(0,7));
 const [busy,wait]=useState(false);
 const [failed,fail]=useState(false);
 const path="/api/"+encodeURIComponent(site.tenant)+"/"+encodeURIComponent(site.branch);
 async function load(person?:Person){
  if(busy)return;
  if(person&&!confirm((person.enabled?t("Remove report access for ","የሪፖርት ፈቃድ ይወገድ "):t("Share branch financial totals with ","የቅርንጫፍ ሂሳብ ድምር ይጋራ "))+person.name+"?"))return;
  wait(true);fail(false);setReport(undefined);setTeam(undefined);
  try{
   if(person){
    await request(user,path,{id:commandId(),command:{action:"financeAccess",invitation:person.id,enabled:!person.enabled,previous:person.previous}},site.role);
    await refresh();
   }
   if(owner)setTeam((await request<{team:Person[]}>(user,path+"?finance=team",undefined,site.role)).team);
   else setReport(await request<Statement>(user,path+"?finance="+encodeURIComponent(month),undefined,site.role));
  }catch{fail(true);}
  finally{wait(false);}
 }
 return <details onToggle={e=>{if(!e.currentTarget.open){setReport(undefined);setTeam(undefined);}}}>
 <summary>{owner?w("financeAccess"):t("Monthly financial report","ወርሃዊ የፋይናንስ ሪፖርት")}</summary>
 {owner?<p>{t("Read only. Includes profit, salary totals and balances for all months in this branch. No individual records or closing rights.","ለንባብ ብቻ። የቅርንጫፉን የሁሉም ወራት ትርፍ፣ የደመወዝ ድምርና ሂሳብ ያሳያል። ዝርዝር መዝገብና የመዝጋት ፈቃድ አይሰጥም።")}</p>:
 <label>{t("Month","ወር")}<input type="month" disabled={busy} max={today.slice(0,7)} value={month} onChange={e=>{setReport(undefined);setMonth(e.target.value)}}/></label>}
 <button type="button" disabled={busy} onClick={()=>load()}>{owner?t("Show staff","ሠራተኞችን አሳይ"):t("View report","ሪፖርት አሳይ")}</button>
 {failed&&<p role="alert">{t("Check access and reload before retrying.","ፈቃድዎን ያረጋግጡና እንደገና ይጫኑ።")}</p>}
 {team?.length===0&&<p>{t("No active staff","ንቁ ሠራተኛ የለም")}</p>}
 {team?.map(p=><article key={p.id}>{p.name} · {w(p.role)}
 <button type="button" disabled={busy||blocked} onClick={()=>load(p)}>{p.enabled?t("Remove access","ፈቃድ አስወግድ"):t("Allow reports","ሪፖርት ፍቀድ")}</button></article>)}
 {report&&<>
 <p>{report.from} – {report.to}</p>
 <strong>{t("Profit or loss","ትርፍ ወይም ኪሳራ")} · {money(report.result)}</strong>
 <p>{t("Assets","ንብረት")} · {money(report.assets)}<br/>{t("Liabilities","ዕዳ")} · {money(report.liabilities)}<br/>{t("Equity","የባለቤት ድርሻ")} · {money(report.equity)}</p>
 <p>{t("Cash received","የገባ ገንዘብ")} · {money(report.flow.incoming)}<br/>{t("Paid","የተከፈለ")} · {money(report.flow.outgoing)}</p>
 <details><summary>{t("Trial balance","የሙከራ ሚዛን")}</summary>
 {accounts.map(a=><article key={a}>{report.codes[a]} · {t(chart[a][0],chart[a][1])}<br/>{t("Debit","ዴቢት")} {money(report.trial[a].debit)} · {t("Credit","ክሬዲት")} {money(report.trial[a].credit)}</article>)}
 </details></>}
 </details>
}
