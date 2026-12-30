import {reviewAmounts,relatedEntries} from "./reviewEvidence";
import { useState } from "react";
import type { Scope } from "./access";
import type { Command, State } from "./domain";
import { commandId } from "./queue";
import { request, type Session } from "./session";

type Labels = {
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	lots: State["lots"];
};
type Review = Extract<Command, { action: "review" }>;
export function ReviewItem({
	id,
	command,
	lots,
	t,
	w,
}: Labels & { id: string; command: Review }) {
	const c = command.original;
 const amounts=reviewAmounts(c);
 const money=(n:number)=>(n/100).toFixed(2)+" "+t("ETB","ብር");
	const lot = "lot" in c ? lots.find((l) => l.lot === c.lot) : undefined;
	return (
		<>
			<strong>
				{w(c.action)} · {"lot" in c && c.lot}
			</strong>
			<p>
				{command.reason === "expiry"
					? t("Expiry date passed", "የማብቂያ ቀኑ አልፏል")
					: w(command.reason)}
			</p>
			<div>
				{w("recordedAt")} ·{" "}
				{c.recordedAt && new Date(c.recordedAt).toLocaleString()}
			</div>
			{"qty" in c && (
				<div>
					{w("qty")} · {c.qty / 1000}{" "}
					{c.action === "sell" && lot ? w(lot.unit) : ""}
				</div>
			)}
			{(c.action === "sell" || c.action === "transfer") && (
				<div>
					{w("customer")} · {c.customer} {c.packName} {c.packs}
				</div>
			)}
			{c.action === "receive" && (
				<div>
					{w("supplier")} · {c.supplier} {c.ingredient && w(c.ingredient)}
				</div>
			)}
			{c.action === "make" && (
				<div>
					{w("source")} · {c.source} ({c.used / 1000}){" "}
					{c.extras?.map((i) => `${i.source} (${i.used / 1000})`).join(", ")}{" "}
					{c.bran && `${w("bran")} ${c.bran / 1000}`} {c.record}
				</div>
			)}
			{c.action==="transfer"&&<p>{t("Own shop transfer. No sale or customer debt.","ወደ ራስ ሱቅ ዝውውር። ሽያጭ ወይም የደንበኛ ዕዳ የለም።")}</p>}
   {c.action==="expense"&&<div>{c.note} · {c.dueDate} {c.frequency&&w(c.frequency)}</div>}
   {"expiry" in c&&<div>{w("expiry")} · {c.expiry}</div>}
   {"cents" in c&&amounts&&<>
    <div>{t("Total","ድምር")} · {money(c.cents)}</div>
    <div>{t("Paid at entry","በምዝገባ ጊዜ የተከፈለ")} · {money(amounts.paid)} {amounts.funds&&w(amounts.funds)}</div>
    {amounts.credit>0&&<div>{c.action==="sell"?t("Customer credit","የደንበኛ ዱቤ"):t("Supplier balance","የአቅራቢ ቀሪ ሂሳብ")} · {money(amounts.credit)}</div>}
    {c.action==="sell"&&<div>{t("Original VAT","የመጀመሪያ ተ.እ.ታ")} · {(c.vatBps??0)/100}% · {money(amounts.tax)}</div>}
   </>}
   {lot && (
				<div>
					{t("Current stock", "የአሁኑ ክምችት")} · {lot.qty / 1000} {w(lot.unit)} ·{" "}
					{w(lot.status)}
				</div>
			)}
			<small>
				{w("reviewId")} · {id}
			</small>
		</>
	);
}
export function ReviewPanel({
	events,
	user,
	site,
	t,
	w,
	lots,
	refresh,
}: Labels & {
	events: State["events"];
	user: Session;
	site: Scope;
	refresh: () => Promise<void>;
}) {
	const [busy, wait] = useState(false);
	const [error, say] = useState(false);
	const closed = new Set(
		events.flatMap((e) =>
			e.command.action === "resolve" ? [e.command.reviewId] : [],
		),
	);
	const open = events.flatMap((e) =>
		e.command.action === "review" && !closed.has(e.id)
			? [{ id: e.id, command: e.command }]
			: [],
	);
	if (!open.length) return null;
	return (
		<details>
			<summary>
				{t("Offline entries to review", "የሚገመገሙ መረጃዎች")} · {open.length}
			</summary>
			<p>
				{t(
					"These entries did not change stock or cash. Check the physical stock and payment. Record any correction separately before closing.",
					"እነዚህ መዝገቦች ክምችትና ገንዘብ አልቀየሩም። ክምችትና ክፍያውን ይፈትሹ። ከመዝጋትዎ በፊት ማስተካከያውን ለብቻ ይመዝግቡ።",
				)}
			</p>
			{error && (
				<p role="alert">
					{t("Refresh and check review status.", "ያድሱና የግምገማ ሁኔታን ያረጋግጡ።")}
				</p>
			)}
			{open.map((item) => (
				<form
					key={item.id}
					onSubmit={async (e) => {
						e.preventDefault();
						const note = String(
							new FormData(e.currentTarget).get("resolution"),
						).trim();
						if (!note) return;
						wait(true);
						say(false);
						try {
							await request(
								user,
								`/api/${encodeURIComponent(site.tenant)}/${encodeURIComponent(site.branch)}`,
								{
									id: commandId(),
									command: { action: "resolve", reviewId: item.id, note },
								},
							);
							await refresh();
						} catch {
							say(true);
						} finally {
							wait(false);
						}
					}}
				>
					<ReviewItem {...item} t={t} w={w} lots={lots} />
     {site.industry==="mill"&&<CompareSaved original={item.command.original} events={events} t={t} w={w}/>} 
					<label>
						{t("How was this resolved?", "እንዴት ተፈታ?")}
						<input name="resolution" required maxLength={400} />
					</label>
					<button type="submit" disabled={busy}>
						{t("Close review", "ግምገማውን ይዝጉ")}
					</button>
				</form>
			))}
		</details>
	);
}

function CompareSaved({original,events,t,w}:Pick<Labels,"t"|"w">&{original:Review["original"];events:State["events"]}){
 const [open,expand]=useState(false);
 const [limit,more]=useState(5);
 const rows=open?relatedEntries(original,events):[];
 return <details onToggle={e=>expand(e.currentTarget.open)}>
 <summary>{t("Compare saved entries","የተመዘገቡ ግቤቶችን ያነጻጽሩ")}</summary>
 {open&&<>
 <p>{original.action==="expense"?t("Same expense note","ተመሳሳይ የወጪ ማስታወሻ"):
 original.action==="sell"||original.action==="transfer"?t("Same action, batch and customer or shop","ተመሳሳይ ተግባር፣ የምርት ቡድንና ደንበኛ ወይም ሱቅ"):t("Same action and lot","ተመሳሳይ ተግባርና ዕቃ ቡድን")} · {rows.length}</p>
 <small>{t("Exact names only. Check the original record before correcting. Similar entries can be separate transactions.","ተመሳሳይ አጻጻፍ ብቻ። ከማስተካከል በፊት ዋናውን መዝገብ ያረጋግጡ። የሚመሳሰሉ ግቤቶች የተለያዩ ሊሆኑ ይችላሉ።")}</small>
 {rows.slice(0,limit).map(row=><article key={row.id}>
 <strong>{row.date} · #{row.id.slice(0,8)}</strong>
 {row.qty!==undefined&&<div>{w("qty")} · {row.qty/1000}</div>}
 {row.cents!==undefined&&row.amounts&&<>
 <div>{t("Total","ድምር")} · {(row.cents/100).toFixed(2)} {t("ETB","ብር")}</div>
 <div>{t("Paid at entry","በምዝገባ ጊዜ የተከፈለ")} · {(row.amounts.paid/100).toFixed(2)} {row.amounts.funds&&w(row.amounts.funds)}</div>
 </>}
 </article>)}
 {limit<rows.length&&<button type="button" onClick={()=>more(limit+5)}>{t("Show more","ተጨማሪ አሳይ")}</button>}
 </>}
 </details>;
}
