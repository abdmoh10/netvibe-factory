import {useState} from "react";
import {demoDay,demoSite,demoMill} from "./demoMill";
import {MillReceipts} from "./MillReceipts";
import {MillLedger} from "./MillLedger";

type T=(en:string,am:string)=>string;
const money=(cents:number)=>(cents/100).toFixed(2)+" ETB";
export default function MillDemo({t,w,close,examples}:{t:T;w:(key:string)=>string;close:()=>void;examples:Awaited<ReturnType<typeof demoMill>>[]}){
 const [step,go]=useState(0);
 const [full,pay]=useState(false);
 const stages=[
  [t("Buy wheat","ስንዴ ይግዙ"),t("Start with 200 ETB. Buy 100 kg for 100 ETB and pay 40 now.","በ200 ብር ይጀምሩ። 100 ኪሎ ስንዴ በ100 ብር ገዝተው 40 ብር ይክፈሉ።")],
  [t("Mill the wheat","ስንዴውን ይፍጩ"),t("Wheat approved. Batch F produced 80 kg flour and 20 kg bran. Both await inspection.","ስንዴው ጸድቋል። ሎት F 80 ኪሎ ዱቄትና 20 ኪሎ ፉርሽካ አምርቷል። ሁለቱም ፍተሻ ይጠብቃሉ።")],
  [t("Cost and approve","ወጪ ይመዝግቡና ያጽድቁ"),t("Add 20 ETB power before approval. Both products now cost 1.20 ETB per kg.","ከማጽደቅ በፊት 20 ብር የኤሌክትሪክ ወጪ ይጨምሩ። የሁለቱም ምርቶች ወጪ በኪሎ 1.20 ብር ነው።")],
  [t("Supply the factory shop","ለፋብሪካው ሱቅ ይላኩ"),t("Send two 10 kg bags. One returns. The shop holds 10 kg without a sale or debt.","ሁለት የ10 ኪሎ ከረጢቶች ይላኩ። አንዱ ተመልሷል። በሱቁ 10 ኪሎ ይቀራል። ሽያጭና ዕዳ የለም።")],
  [t("Sell four bags","አራት ከረጢቶች ይሽጡ"),t("40 kg sold for 92 ETB including 12 ETB sample VAT. Compare payments below.","40 ኪሎ በ92 ብር ተሸጧል። 12 ብር የሙከራ ተ.እ.ታ ተካቷል። ክፍያዎቹን ያነጻጽሩ።")],
  [t("Review the day","የዕለቱን ሂሳብ ይመልከቱ"),(full?"":t("Collect 20 ETB by mobile. ","በሞባይል 20 ብር ይሰብስቡ። "))+t("Pay the supplier 10 ETB and spend 5 ETB on transport.","ለአቅራቢው 10 ብርና ለትራንስፖርት 5 ብር ይክፈሉ።")],
 ];
 const {snapshot,statement:r,owed,payable,sale}=examples[full?1:0][step];
 const title=t("Flour mill demo","የዱቄት ፋብሪካ ማሳያ");
 return <section className="mill-demo">
 <button type="button" onClick={close}>{t("Exit demo","ከማሳያ ውጣ")}</button>
 <article className="demo-summary" aria-live="polite">
 <small>{title} · {step+1} / {stages.length}</small>
 <h2>{stages[step][0]}</h2><p>{stages[step][1]}</p>
 {step>=4&&<label>{t("Payment at sale","በሽያጭ ጊዜ የተከፈለ")}<select value={full?"full":"part"} onChange={e=>pay(e.target.value==="full")}>
 <option value="part">{t("Partial","በከፊል")} · 50 ETB</option><option value="full">{t("Full","ሙሉ")} · 92 ETB</option></select></label>}
 {[[t("Liquid funds","ገንዘብ"),r.flow.closing],[t("Customer owes","ከደንበኛ የሚሰበሰብ"),owed],[t("Supplier due","ለአቅራቢ የሚከፈል"),payable],[t("Mill stock at cost","የፋብሪካ ክምችት ዋጋ"),r.trial.wheat.closing+r.trial.goods.closing],[t("Shop stock","የሱቅ ክምችት"),r.trial.shop.closing],[t("Profit","ትርፍ"),r.result]].map(([name,n])=><div key={name} className="demo-metric"><span>{name}</span><b>{money(Number(n))}</b></div>)}
 </article>
 <div className="demo-actions">
 <button type="button" disabled={!step} onClick={()=>go(step-1)}>{t("Back","ተመለስ")}</button>
 <button type="button" onClick={()=>{if(step===5){pay(false);go(0)}else go(step+1)}}>{step===5?t("Restart","እንደገና ጀምር"):stages[step+1][0]}</button>
 </div>
 {step>=3&&<MillReceipts autoOpen={step===4} key={String(full)+step} {...snapshot} t={t} w={w} date={d=>d} money={money} branch={title} staff={false} initialId={step===4?sale:""}/>}
 {step===5&&<MillLedger lots={snapshot.lots} events={snapshot.events} site={demoSite} today={demoDay} t={t} w={w} money={money} readOnly blocked closeMonth={close} saveCode={close}/>}
 <small>{t("Sample only. Nothing is saved or sent.","ለማሳያ ብቻ። ምንም አይቀመጥም፣ አይላክም።")}</small>
 </section>
}
