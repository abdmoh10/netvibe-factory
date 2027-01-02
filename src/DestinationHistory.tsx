import {useState} from "react";
import {balances,directory,returnable,type State} from "./domain";

export function DestinationHistory({events,date,t,money,w}:Pick<State,"events">&{
 date:(s:string)=>string;
 t:(en:string,am:string)=>string;
 money:(n:number)=>string;
 w:(k:string)=>string;
}){
 const [id,choose]=useState("");
 const [limit,show]=useState(12);
 const all=directory(events);
 if(!all.length)return null;
 const d=all.find(p=>p.id===id);
 const open=balances(events);
 let total=0,due=0,qty=0,returned=0;
 const rows=events.flatMap(e=>{
 const c=e.command;
 if(!d||(c.action!=="sell"&&c.action!=="transfer")||c.destinationId!==d.id)return [];
 qty+=c.qty;
 const unpaid=open.get(e.id)?.due??0;
 const back=c.action==="transfer"?c.qty-returnable(events,e.id):0;
 returned+=back;
 if(c.action==="sell"){total+=c.cents;due+=unpaid;}
 return [{id:e.id,time:e.time,c,unpaid,back}];
 }).reverse();
 const paid=t("Paid","የተከፈለ");
 const balance=t("Balance","ቀሪ ዕዳ");
 const returns=t("Returned","የተመለሰ");
 return <details><summary>{t("Shops and wholesalers","ሱቆችና ጅምላ ነጋዴዎች")} · {all.length}</summary>
 <label>{t("Choose destination","መድረሻ ይምረጡ")}<select value={id} onChange={e=>{choose(e.target.value);show(12)}}>
 <option value="">—</option>{all.map(p=><option key={p.id} value={p.id}>{p.name} · {w(p.kind)}</option>)}</select></label>
 {d&&<>
 <p>{[d.contact,d.phone,d.address,d.tin&&"TIN "+d.tin].filter(Boolean).join(" · ")}</p>
 {d.limitCents!==undefined&&<p>{w("limitCents")} · {money(d.limitCents)}</p>}
 <strong>{rows.length} · {qty/1000} kg</strong>
 {d.kind==="ownShop"?<p>{returns} · {returned/1000} kg</p>:<p>{t("Sales","ሽያጭ")} {money(total)} · {paid} {money(total-due)} · {balance} {money(due)}</p>}
 {rows.slice(0,limit).map(({id,time,c,unpaid,back})=><article key={id}>
 <strong>{date(time)} · {c.lot} · {c.qty/1000} kg</strong>
 <div>#{id.slice(0,8)} · {c.action==="sell"?<>{money(c.cents)} · {paid} {money(c.cents-unpaid)} · {balance} {money(unpaid)}</>:<>{returns} {back/1000} kg</>}</div>
 </article>)}
 {rows.length>limit&&<button type="button" onClick={()=>show(limit+12)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </>}
 </details>
}