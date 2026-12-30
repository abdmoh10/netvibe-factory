import {useCallback,useEffect,useRef,useState} from "react";
import type {Scope} from "./access";
import type {staffStatement} from "./ledger";
import {TrialPanel} from "./TrialPanel";
import {verifyStatement} from "./trialBalance";
import {monthEnd} from "./domain";
import {activePermission,type AccessChange} from "./financeConfirmation";
import {request,type Session} from "./session";

type Person={id:string;name:string;role:string;enabled:boolean;previous:string|null};
type Statement=ReturnType<typeof staffStatement>;
export function FinanceAccess({site,user,t,w,money,today,blocked,changeAccess}:{
 site:Scope;user:Session;t:(en:string,am:string)=>string;w:(key:string)=>string;
 money:(n:number)=>string;today:string;blocked:boolean;changeAccess:(change:AccessChange)=>Promise<string|undefined>;
}){
 const owner=site.role==="owner";
 const [team,setTeam]=useState<Person[]>();
 const [report,setReport]=useState<Statement>();
 const [month,setMonth]=useState(today.slice(0,7));
 const [busy,wait]=useState(false);
 const [failed,fail]=useState(false);
 const [confirmed,notice]=useState("");
 const path="/api/"+encodeURIComponent(site.tenant)+"/"+encodeURIComponent(site.branch);
 const generation=useRef(0);
 const clear=useCallback(()=>{
  generation.current++;
  setTeam(undefined);setReport(undefined);fail(false);notice("");
 },[]);
 useEffect(()=>{
  const hide=()=>{if(document.hidden)clear();};
  document.addEventListener("visibilitychange",hide);
  window.addEventListener("pagehide",clear);
  window.addEventListener("offline",clear);
  return ()=>{
   document.removeEventListener("visibilitychange",hide);
   window.removeEventListener("pagehide",clear);
   window.removeEventListener("offline",clear);
  };
 },[clear]);
 // Limit the lifetime of a staff snapshot without background polling.
 useEffect(()=>{
  if(!owner&&blocked)clear();
 },[owner,blocked,clear]);
 useEffect(()=>{
  if(!report)return;
  const timer=window.setTimeout(clear,5*60*1000);
  return ()=>window.clearTimeout(timer);
 },[report,clear]);
 async function load(person?:Person){
  if(busy||(!owner&&blocked)||document.hidden)return;
  if(person&&!confirm((person.enabled?t("Remove report access for ","የሪፖርት ፈቃድ ይወገድ "):t("Share branch financial totals with ","የቅርንጫፍ ሂሳብ ድምር ይጋራ "))+person.name+"?"))return;
  clear();
  const current=generation.current;
  wait(true);
  try{
   const change:AccessChange|undefined=person?{action:"financeAccess",invitation:person.id,enabled:!person.enabled,previous:person.previous}:undefined;
   let id:string|undefined;
   if(change){
    if(!owner||blocked)throw Error("denied");
    id=await changeAccess(change);
    if(!id)throw Error("retry");
   }
   if(current!==generation.current)return;
   if(owner){
    const data=await request<{team:Person[]}>(user,path+"?finance=team",undefined,site.role);
    if(current!==generation.current)return;
    if(change&&id){
     const active=activePermission(data.team,id,change);
     if(!active)throw Error("retry");
     notice(active.name+" · "+(active.enabled?t("Report access granted","የሪፖርት ፈቃድ ተሰጥቷል"):t("Report access removed","የሪፖርት ፈቃድ ተወግዷል")));
    }
    setTeam(data.team);
   }else{
    const started=Date.now();
    const data=await request<Statement>(user,path+"?finance="+encodeURIComponent(month),undefined,site.role);
    if(current!==generation.current)return;
    if(document.hidden||Date.now()-started>=5*60*1000)throw Error("retry");
    const last=monthEnd(month+"-01");
    if(data.from!==month+"-01"||data.to!==(last<today?last:today))throw Error("period");
    verifyStatement(data);
    setReport(data);
   }
  }catch{if(current===generation.current)fail(true);}
  finally{wait(false);}
 }
 return <details onToggle={e=>{if(!e.currentTarget.open)clear();}}>
 <summary>{owner?w("financeAccess"):t("Monthly financial report","ወርሃዊ የፋይናንስ ሪፖርት")}</summary>
 {owner?<p>{t("Read only. Includes profit, salary totals and balances for all months in this branch. No individual records or closing rights.","ለንባብ ብቻ። የቅርንጫፉን የሁሉም ወራት ትርፍ፣ የደመወዝ ድምርና ሂሳብ ያሳያል። ዝርዝር መዝገብና የመዝጋት ፈቃድ አይሰጥም።")}</p>:
 <label>{t("Month","ወር")}<input type="month" disabled={busy} max={today.slice(0,7)} value={month} onChange={e=>{setReport(undefined);setMonth(e.target.value)}}/></label>}
 <button type="button" disabled={busy||(!owner&&blocked)} onClick={()=>load()}>{owner?t("Show staff","ሠራተኞችን አሳይ"):t("View report","ሪፖርት አሳይ")}</button>
 {!owner&&<p>{t("Totals hide after five minutes. Choose View report to check access and load them again.","የሂሳብ ድምሮች ከአምስት ደቂቃ በኋላ ይደበቃሉ። ፈቃድዎን ለማረጋገጥና ድጋሚ ለማየት ሪፖርት አሳይ ይምረጡ።")}</p>}
 {confirmed&&<p role="status">{confirmed}</p>}
 {failed&&<p role="alert">{owner?t("Access unconfirmed. Show staff and check the current permission before retrying.","ፈቃዱ አልተረጋገጠም። ከመድገምዎ በፊት ሠራተኞችን አሳይ በመጫን ፈቃዱን ያረጋግጡ።"):t("Check access and reload before retrying.","ፈቃድዎን ያረጋግጡና እንደገና ይጫኑ።")}</p>}
 {team?.length===0&&<p>{t("No active staff","ንቁ ሠራተኛ የለም")}</p>}
 {team?.map(p=><article key={p.id}>{p.name} · {w(p.role)}
 <button type="button" disabled={busy||blocked} onClick={()=>load(p)}>{p.enabled?t("Remove access","ፈቃድ አስወግድ"):t("Allow reports","ሪፖርት ፍቀድ")}</button></article>)}
 {report&&<>
 <p>{report.from} – {report.to}</p>
 <strong>{t("Profit or loss","ትርፍ ወይም ኪሳራ")} · {money(report.result)}</strong>
 <details><summary>{t("Profit and loss","ትርፍና ኪሳራ")}</summary>
 <div>{t("Net sales","የተጣራ ሽያጭ")} · {money(report.trial.revenue.credit)}</div>
 <div>{t("Cost of sales","የተሸጠ ምርት ወጪ")} · {money(report.trial.cost.debit)}</div>
 <strong>{t("Gross profit","ጠቅላላ ትርፍ")} · {money(report.gross)}</strong>
 <div>{t("Salary expense","የደመወዝ ወጪ")} · {money(report.trial.salary.debit)}</div>
 <div>{t("Other expenses","ሌሎች ወጪዎች")} · {money(report.trial.expense.debit)}</div>
 <div>{t("Depreciation","የዋጋ ቅናሽ")} · {money(report.trial.depreciation.debit)}</div>
 <div>{t("Equipment gain or loss","የመሣሪያ ማስወገጃ ትርፍ ወይም ኪሳራ")} · {money(report.trial.disposal.credit-report.trial.disposal.debit)}</div>
 <strong>{t("Profit or loss","ትርፍ ወይም ኪሳራ")} · {money(report.result)}</strong>
 </details>
 <p>{t("Assets","ንብረት")} · {money(report.assets)}<br/>{t("Liabilities","ዕዳ")} · {money(report.liabilities)}<br/>{t("Equity","የባለቤት ድርሻ")} · {money(report.equity)}</p>
 <p>{t("Cash received","የገባ ገንዘብ")} · {money(report.flow.incoming)}<br/>{t("Paid","የተከፈለ")} · {money(report.flow.outgoing)}</p>
 {Number.isSafeInteger(report.netCash)&&<details>
 <summary>{t("Net cash movement","የገንዘብ ለውጥ")} · {money(report.netCash)}</summary>
 <p>{t("Opening cash, bank and mobile","መነሻ ጥሬ ገንዘብ፣ ባንክና ሞባይል")} · {money(report.flow.opening)}</p>
 <p>{t("Operations","ሥራዎች")} · {money(report.operatingCash)}<br/>
 {t("Investing","ኢንቨስትመንት")} · {money(report.investing)}<br/>
 {t("Financing","ፋይናንስ")} · {money(report.financing)}</p>
 <strong>{t("Closing cash, bank and mobile","መዝጊያ ጥሬ ገንዘብ፣ ባንክና ሞባይል")} · {money(report.flow.closing)}</strong>
 </details>}
 <TrialPanel trial={report.trial} codes={report.codes} t={t} money={money}/></>}
 </details>
}
