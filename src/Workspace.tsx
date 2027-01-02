import {retryReceipts} from "./retryReceipts";
import {equipmentRegister} from "./equipment";
import type {Account} from "./chart";
import {Funds} from "./Funds";
import {latestRates,rateFor,type Rates} from "./domain";
import {salesVatDue,previewShares,openLoans,costableBatches,fundBalances} from "./domain";
import {FinanceAccess} from "./FinanceAccess";
import {MillLedger} from "./MillLedger";
import { FixedExpenses } from "./FixedExpenses";
import { DestinationHistory } from "./DestinationHistory";
import {returnOptions} from "./shopMovement";
import { shiftDirectory, directory, type Destination, apply, type State as DispatchState } from "./domain";
import { ActivityDays } from "./ActivityDays";
import { MillReceipts } from "./MillReceipts";
import { MillBalances } from "./MillBalances";
import { millStock } from "./millMetrics";
import { MillReport } from "./MillReport";
import { FoodReport } from "./FoodReport";
import { useEffect, useMemo, useRef, useState } from "react";
import { grants, type Scope } from "./access";
import { readAttachment } from "./attachment";
import { BackupPanel } from "./BackupPanel";
import { ActionIcon } from "./Brand";
import { DeviceForm } from "./DeviceForm";
import { deviceActions, needsDeviceSync, watchDeviceSync, type Shift } from "./device";
import {
	batches,
	historicalTypes,
	ingredients,
	type Pack,
	type Recipe,
	recalledSales,
	recipes,
	type State,
	scale,
	schema,
	summary,
} from "./domain";
import { HistoryTools } from "./HistoryTools";
import { queue } from "./queue";
import { ReviewItem, ReviewPanel } from "./ReviewPanel";
import { checkDispatch, reservedLots } from "./reservations";
import {financeConfirmed,type AccessChange} from "./financeConfirmation";
import {commandId,confirmedReview} from "./queue";
import {request,type Session } from "./session";

import { words } from "./words";
import "./style.css";

type View = Scope & {
 financeRead?:boolean;
	rates?:Rates;
 destinations?:Array<Pick<Destination,"kind"|"name">&{id:string;availableCents?:number|null}>;
 ownSales?: State["events"];
	lots: State["lots"];
	confirmedSales?: string[];
	today: string;
	presets?: Recipe[];
	packOptions?: Pack[];
	events?: State["events"];
	reportTypes?: Record<string, string>;
	totals?: ReturnType<typeof summary>;
};
type T = (en: string, am: string) => string;
export function Workspace({
	device,
	site,
	user,
	t,
	w,
	et,
}: {
	device?: Shift;
	site: Scope;
	user: Session;
	t: T;
	w: (s: string) => string;
	et: boolean;
}) {
	const reportRef = useRef<HTMLTextAreaElement>(null);
	const [q] = useState(() => queue<View>(user, site));
	const [view, show] = useState<View>();
	const [recoveredIds,recoverIds]=useState<string[]>([]);
	const recovered=useMemo(()=>retryReceipts(site,user.uid,view,recoveredIds),[site,user.uid,view,recoveredIds]);
	const [reportDate, setReportDate] = useState("");
	const daily = useMemo(
		() =>
			view?.events && view.totals
				? summary({ events: view.events }, reportDate || view.today)
				: undefined,
		[view, reportDate],
	);
	const [saleLot, setSaleLot] = useState("");
	const [packName, setPackName] = useState("");
	const [packCount, setPackCount] = useState("");
	const [presetName, setPreset] = useState("");
	const [count, setCount] = useState("");
	const [action, choose] = useState("");
	const [message, say] = useState("");
	const [syncBeforeClose, setSyncBeforeClose] = useState(true);
	useEffect(() => {
		if (device || site.industry !== "mill" || site.role !== "owner") return;
		setSyncBeforeClose(true);
		return watchDeviceSync(user.uid, site, setSyncBeforeClose);
	}, [device, site, user.uid]);
	const preset =
		action === "make"
			? view?.presets?.find((p) => p.name === presetName)
			: undefined;
	const plan = preset ? scale(preset, Number(count)) : [];
	const available = (i: (typeof plan)[number]) =>
		(view?.lots ?? [])
			.filter(
				(l) =>
					l.raw &&
					l.item === i.item &&
					l.status === "released" &&
					l.expiry > (view?.today ?? "") &&
					l.qty >= i.used,
			)
			.sort((a, b) => a.expiry.localeCompare(b.expiry));
	const shortage = plan.some((i) => !available(i).length);
	const syncing = useRef(false);
	const resumeOnLoad = useRef(false);
	const [locked, lock] = useState(false);
	const [busy, wait] = useState(false);
	const [pending, update] = useState<Awaited<ReturnType<typeof q.list>>>([]);
	useEffect(() => {
		let live = true;
		Promise.all([
			device ? device.read() : q.read(),
			device ? Promise.resolve([]) : q.list(),
		])
			.then(([v, p]) => {
				if (live) {
					resumeOnLoad.current = p.length > 0;
					show(v);
					update(p);
				}
			})
			.catch((e) => {
				if (live) {
					if (e.message === "retryLocked") lock(true);
					else say("retry");
				}
			});
		return () => {
			live = false;
		};
	}, [q, device]);
	useEffect(() => {
		const reconnect = async () => {
			if (
				device ||
				locked ||
				syncing.current ||
				!pending.length ||
				document.hidden ||
				!navigator.onLine
			)
				return;
			syncing.current = true;
			wait(true);
			try {
				show(await q.sync());
				recoverIds(pending.map(row=>row.id));
				if (!device) await q.list().then(update, () => lock(true));
				say("saved");
			} catch (error) {
				if (error instanceof Error && error.message === "deviceChanged") {
					await q.list().then(update, () => lock(true));
					say("deviceChanged");
				} else say("retry");
			} finally {
				syncing.current = false;
				wait(false);
			}
		};
		if (resumeOnLoad.current) {
			resumeOnLoad.current = false;
			void reconnect();
		}
		window.addEventListener("online", reconnect);
		document.addEventListener("visibilitychange", reconnect);
		return () => {
			window.removeEventListener("online", reconnect);
			document.removeEventListener("visibilitychange", reconnect);
		};
	}, [pending, q, device, locked]);
	const dirty = useRef(false);
	const [entry, newEntry] = useState(0);
	const [receipt, setReceipt] = useState("");
	const [partyId,setParty]=useState("");
 const rates=view?.events?latestRates(view.events):view?.rates;
 const shopOptions=useMemo(()=>view?.events&&site.industry==="mill"&&site.role==="owner"?
  returnOptions({events:view.events,lots:view.lots},view.today):[],[view,site.industry,site.role]);
 const parties=useMemo(()=>view?.events?shiftDirectory(view.events):view?.destinations??[],[view]);
 const party=parties.find(d=>d.id===partyId);
 const internal=action==="sell"&&party?.kind==="ownShop";
 const [repeat,setRepeat]=useState("");
 const [flowKind,setFlowKind]=useState("");
 const [firstBatch,setFirstBatch]=useState("");
 const [unpaid,setUnpaid]=useState(false);
 const [kind,setKind]=useState("ownShop");
 const [mode, setMode] = useState("full");
	const [total, setTotal] = useState(0);
	const [paid, setPaid] = useState(0);
	const destination = useRef("");
	const formRef = useRef<HTMLFormElement>(null);
	const actionsRef = useRef<HTMLElement>(null);
	const dashboard = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		const target = destination.current;
		if (!target || busy) return;
		destination.current = "";
		const details =
			target === "receipt" ? document.getElementById("saved-sale") : null;
		if (details) details.setAttribute("open", "");
		const element =
			details ??
			(target === "form"
				? formRef.current
				: target === "actions"
					? actionsRef.current
					: null) ??
			dashboard.current;
		element?.focus({ preventScroll: true });
		element?.scrollIntoView?.({ block: "start" });
	});
	function navigate(next: string, target: string, id = "") {
		setFlowKind("");setFirstBatch("");setRepeat("");setUnpaid(false);setReceipt(id);setParty("");setKind("ownShop");
		setMode("full");
		setTotal(0);
		setPaid(0);
		dirty.current = false;
		setPreset("");
		setCount("");
		setSaleLot("");
		setPackName("");
		setPackCount("");
		destination.current = id ? "receipt" : target;
		choose(next);
		newEntry((n) => n + 1);
	}
	function leave(target: string) {
		if (busy || syncing.current) return;
		if (
			action &&
			dirty.current &&
			!window.confirm(t("Discard this unsaved entry?", "ያልተቀመጠውን መረጃ ይተዉት?"))
		)
			return;
		if (action) say("");
		navigate("", target);
	}
 async function checkPending(id:string){
  if(syncing.current||busy||device)return;
  syncing.current=true;
  wait(true);
  try{
   const {snapshot,status}=await q.checkRetry(id);
   show(snapshot);
   if(status==="missing"&&!confirm(t(
    "No matching record found yet. Cancel to keep it for Retry sync. Remove this device’s copy only if you meant to abandon the entry. This cannot cancel a request already sent.",
    "ተዛማጅ መዝገብ አልተገኘም። ለዳግም ማመሳሰል ለማቆየት ይሰርዙ። መዝገቡን መተው ከፈለጉ ብቻ ቅጂውን ያስወግዱ። የተላከ ጥያቄን አያቋርጥም።"
   ))){say("retryKept");return;}
   await q.discard(id);
   if(status==="saved")recoverIds([id]);
   say(status==="saved"?"alreadySaved":status==="review"?"review":"retryRemoved");
  }catch{say("retry");}
  finally{
   await q.list().then(update,()=>lock(true));
   syncing.current=false;
   wait(false);
  }
 }
	async function saveFinance(command:AccessChange|{action:'closePeriod';through:string}|{action:'accountCode';account:Account;code:string;previousCode:string}){
  if(!view?.events||device||busy||syncing.current||pending.length||action||locked)return;
  syncing.current=true;
  wait(true);
  const change=command.action==="closePeriod"?{...command,entries:view.events.length}:command;
  let id="";
  try{
   if((await q.list()).length)throw Error("pendingFirst");
   if(command.action==="closePeriod" && await needsDeviceSync(user.uid,site))throw Error("pendingFirst");
   id=commandId();
   const response=await request(user,"/api/"+encodeURIComponent(site.tenant)+"/"+encodeURIComponent(site.branch),
    {id,command:change},site.role);
   if(confirmedReview(response,id))throw Error("retry");
   const updated=await q.read();
   show(updated);
   if(financeConfirmed(site,updated,user.uid,id,change)){
    if(change.action!=="financeAccess")say("saved");
    return id;
   }
   say("checkFinance");
  }catch(error){
   if(id){
    try{
     const updated=await q.read();
     show(updated);
     if(financeConfirmed(site,updated,user.uid,id,change)){
      if(change.action!=="financeAccess")say("saved");
      return id;
     }
    }catch{/* Keep the last confirmed view. */}
   }
   say(error instanceof Error && Object.hasOwn(words,error.message)&&error.message!=="retry"
    ?error.message:id?"checkFinance":"retry");
  }finally{syncing.current=false;wait(false);}
 }
 async function save(data?: FormData, another = false, scheduled?: unknown) {
		let savingLocally = false;
		let stored = false;
		let savedId = "";
		function finish() {
			navigate(
				another ? action : "",
				another ? "form" : "home",
				site.industry === "mill" && (action === "sell" || (!device && action === "transfer")) ? savedId : "",
			);
		}
		if (syncing.current) return;
		syncing.current = true;
		wait(true);
		say("");
		try {
			if (data) {
				const obj: Record<string, unknown> = { action: action==="expense"&&unpaid&&repeat?"expensePlan":action };
				const extras = [];
				for (const [k, v] of data.entries()) {
					if(k==="interestCents"){
  if(v!==""&&Number(v)!==0)obj.interestCents=Math.round(Number(v)*100);
  continue;
 }
 if(k==="months"){obj.months=Number(v);continue;}
 if(k==="sharedWith"){obj.sharedWith=data.getAll(k);continue;}
 if (k === "attachment") {
						if (v instanceof File && v.name)
							obj.attachment = await readAttachment(v);
						continue;
					}
					if(["contact","phone","address","tin","receiver","vehicle","buyerTin","sellerTin","vatBps","limitCents"].includes(k)||(internal&&k==="note")){
 if(String(v).trim())obj[k]=["vatBps","limitCents"].includes(k)?Math.round(Number(v)*100):String(v);
 continue;
 }
 if(k==="flourRate"||k==="branRate"){obj[k]=Math.round(Number(v)*100);continue;}
 if (k === "frequency" && !v) continue;
 if(k==="salary"){if(data.get("frequency"))obj.salary=true;continue;}
					if (k === "paidCents") {
						if (v !== "") obj.paidCents = Math.round(Number(v) * 100);
						continue;
					}
					if (k === "cents" && v === "") continue;
					if (k.startsWith("pick:")) continue;
					if (k === "loaves" || k === "packs") {
						obj[k] = Number(v);
						continue;
					}
					if (action === "recipe" && k !== "name") {
						if (v) obj[k] = Math.round(Number(v) * 1000);
						continue;
					}
					if (k.startsWith("extra:")) {
						if (v)
							extras.push({
								source: k.slice(6),
								used: Math.round(Number(v) * 1000),
							});
						continue;
					}
					if (k === "waste" && !v) continue;
					obj[k] = ["used", "qty", "bran", "cents", "waste", "size"].includes(k)
						? Math.round(Number(v) * (k === "cents" ? 100 : 1000))
						: String(v);
				}
				if (selectedPack) {
					obj.packName = selectedPack.packName;
					obj.qty = selectedPack.size * Number(obj.packs);
				}
				if (preset) {
					obj.preset = preset.name;
					for (const i of plan) {
						const source = String(data.get(`pick:${i.item}`));
						if (i.item === "flour") {
							obj.source = source;
							obj.used = i.used;
						} else extras.push({ source, used: i.used });
					}
				}
				if (extras.length) obj.extras = extras;
				if(action==="sell"&&!internal&&rates){
 const rate=rateFor(rates,activeLot?.item);
 if(rate)obj.vatBps=rate;
 }
 if(action==="sell"&&party){
 obj.destinationId=party.id;obj.customer=party.name;
 if(internal)obj.action="transfer";
 }
 if(action==="moveFunds"&&obj.fromFund===obj.toFund)return say("fields");
 if(action==="openingDebt"&&!confirm(t("Save this balance before all recorded activity?","ይህን ቀሪ ሂሳብ ከሁሉም መዝገቦች በፊት ላስቀምጥ?")))return;
 if(action==="openingFunds"&&!confirm(t("Confirm opening capital before all recorded activity. One entry per account.","ከሁሉም መዝገቦች በፊት ያለውን መነሻ ካፒታል ያረጋግጡ። በአንድ ሂሳብ አንድ ጊዜ ብቻ።")))return;
 if(action==="capitalFlow"&&obj.kind==="disposeEquipment"){
  obj.action="disposeEquipment";
  delete obj.kind;
 }
 if(action==="vatPayment"&&view?.events)obj.before=salesVatDue(view.events);
 if(obj.paidCents===0 || (obj.funds==="cash"&&action!=="openingFunds"&&action!=="capitalFlow"&&action!=="vatPayment")) delete obj.funds;
 const result = schema.safeParse(scheduled ?? obj);
				if (!result.success) return say("fields");
 if(view?.events&&!device&&(result.data.action==="disposeEquipment"||result.data.action==="vatPayment"||result.data.action==="skipExpense"||result.data.action==="stopExpense"||result.data.action==="capitalFlow"||result.data.action==="batchCost"||result.data.action==="moveFunds"||result.data.action==="openingDebt"||result.data.action==="openingFunds"||result.data.action==="destination"||result.data.action==="shopReturn"||party)){
 const snapshot:DispatchState={events:[...view.events],lots:view.lots.map(l=>({...l}))};
 apply(site,snapshot,{id:"preview",time:new Date().toISOString(),actor:"preview",command:result.data});
 if(result.data.action==="disposeEquipment"){
  const sale=result.data;
  const asset=equipmentRegister(snapshot.events,view.today).get(sale.assetId);
  if(!asset?.exit)return say("changedJournal");
  if(!confirm([w("disposeEquipment")+" · "+asset.reference+" · "+asset.note,
   t("Book value","ቀሪ ዋጋ")+" · "+money(asset.schedule.book),
   t("Received","የተቀበሉት")+" · "+money(sale.cents),
   t("Gain or loss","ትርፍ ወይም ኪሳራ")+" · "+money(sale.cents-asset.schedule.book)].join("\n")))return;
 }
 if(result.data.action==="vatPayment"){
  const payment=result.data;
  if(!confirm([w("vatPayment")+" · "+money(payment.cents),w(payment.funds)+" · "+payment.reference,
   t("Remaining VAT","ቀሪ ተ.እ.ታ")+" · "+money(payment.before-payment.cents)].join("\n")))return;
 }
 if(result.data.action==="batchCost"&&result.data.sharedWith){
  const lines=previewShares(view.events,result.data).map(row=>row.lot+" · "+row.grams/1000+" "+w("kg")+" · "+money(row.cents));
  if(!confirm([t("Check the split before saving","ከማስቀመጥዎ በፊት ክፍፍሉን ያረጋግጡ"),...lines,
   t("Total payment","ጠቅላላ ክፍያ")+" · "+money(result.data.cents)].join("\n")))return;
 }
 if(result.data.action==="capitalFlow"&&result.data.kind==="repay"){
 const interest=result.data.interestCents??0;
 if(!confirm([t("Principal","ዋና ዕዳ")+" · "+money(result.data.cents-interest),w("interestCents")+" · "+money(interest),t("Total paid","ጠቅላላ ክፍያ")+" · "+money(result.data.cents)].join("\n")))return;
 }
 }
				if (
					(result.data.action === "sell" || result.data.action === "receive") &&
					result.data.paidCents !== undefined &&
					result.data.paidCents > result.data.cents
				)
					return say("overpaid");
				savingLocally = true;
				if (device) {
					savedId = await device.add(result.data);
					stored = true;
					savingLocally = false;
					show(await device.read());
					finish();
					say("deviceSaved");
					return;
				}
				if (view) checkDispatch(result.data,view.lots,pending,view.confirmedSales,party?.availableCents);
                savedId = await q.add(result.data,pending.map(p=>p.id));
				stored = true;
				savingLocally = false;
			}
			show(await q.sync());
			if (data) finish();
			if (pending.length) recoverIds(pending.map(row=>row.id));
			say(data || pending.length ? "saved" : "");
		} catch (e) {
			// A durable queued command may already have reached the server.
			if (stored) navigate("", "home");
			say(
				savingLocally && e instanceof Error && e.name === "QuotaExceededError"
					? "storageFull"
					: e instanceof Error && Object.keys(words).includes(e.message)
						? e.message
						: "retry",
			);
		} finally {
			syncing.current = false;
			wait(false);
			if (!device) await q.list().then(update, () => lock(true));
		}
	}
	const r = recipes[site.industry];
	const lots = reservedLots(view?.lots ?? [], pending, view?.confirmedSales);
	const queueSales =
		pending.length > 0 && pending.every((p) => p.command.action === "sell" || p.command.action==="transfer");
	const recalls =
		site.role === "owner" && view?.events
			? recalledSales({ lots, events: view.events })
			: [];
	const eligible = lots.filter((l) => {
		if (action === "release")
			return l.status === "hold" && l.expiry > (view?.today ?? "");
		if (action === "reject") return l.status !== "rejected";
		return (
			l.raw === (action === "make") &&
			(action !== "make" || l.item === r.input) &&
			l.qty > 0 &&
			l.status === "released" &&
			l.expiry > (view?.today ?? "")
		);
	});
	const activeLot = eligible.find((l) => l.lot === saleLot) ?? eligible[0];
	const choices =
		view?.packOptions?.filter((p) => p.product === activeLot?.item) ?? [];
	const selectedPack =
		action === "sell"
			? choices.find((p) => p.packName === packName)
			: undefined;
	const converted = (selectedPack?.size ?? 0) * Number(packCount);
	const insufficient = converted > (activeLot?.qty ?? 0);
	const select = ["make", "release", "reject", "sell"].includes(action);
	const formatter = useMemo(
		() =>
			new Intl.DateTimeFormat(t("en-GB", "am-ET"), {
				calendar: et ? "ethiopic" : "gregory",
				timeZone: "Africa/Addis_Ababa",
				dateStyle: "medium",
			}),
		[et, t],
	);
	if (locked) return <p role="alert">{w("retryLocked")}</p>;
	const receiptProps = {
		initialId: receipt,
		proceed: receipt
			? {
					label: action === "transfer" ? t("Next transfer","ቀጣይ ዝውውር") : action ? t("Next sale", "ቀጣይ ሽያጭ") : t("Done", "ተጠናቋል"),
					run: () => {
						if (action) {
							setReceipt("");
							destination.current = "form";
						} else leave("home");
					},
				}
			: undefined,
	};
	const pendingMillSales =
		device && view && site.industry === "mill" && device.expires > Date.now()
			? device.pendingSales()
			: [];
	const date = (d: string) => formatter.format(new Date(d));
	const money = (n: number) =>
		(n / 100).toLocaleString(t("en", "am"), { minimumFractionDigits: 2 }) +
		" " +
		t("ETB", "ብር");
	const field = (name: string, label = w(name), unit = "") => {
		const numeric = ["qty", "used", "bran", "cents", "size"].includes(name);
		const step = name === "cents" ? 0.01 : unit === "pcs" ? 1 : 0.001;
		return (
			<label>
				{label} {w(unit)}
				<input
					required
					name={name}
					type={numeric ? "number" : name === "expiry" ? "date" : "text"}
					step={numeric ? step : undefined}
					min={numeric ? step : undefined}
					maxLength={80}
				/>
			</label>
		);
	};
	return (
		<>
			<div className="workspace-bar">
				<button type="button" disabled={busy} onClick={() => leave("home")}>
					<svg
						aria-hidden="true"
						viewBox="0 0 24 24"
						width="20"
						height="20"
						fill="none"
						stroke="currentColor"
						strokeWidth="2"
					>
						<path d="M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9" />
					</svg>
					{t("Home", "ዋና ገጽ")}
				</button>
				{action && (
					<button
						type="button"
						disabled={busy}
						onClick={() => leave("actions")}
					>
						<svg
							aria-hidden="true"
							viewBox="0 0 24 24"
							width="20"
							height="20"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						>
							<path d="M21 12H3m8-8-8 8 8 8" />
						</svg>
						{t("Back", "ተመለስ")}
					</button>
				)}
			</div>
			<div className="row">
				<h1 className="entry-target" tabIndex={-1} ref={dashboard}>
					{w(site.industry)}
				</h1>
				{device ? (
					<strong>
						{t("Pending sync", "ለማመሳሰል በመጠበቅ ላይ")} · {device.count()}
					</strong>
				) : (
					<button type="button" disabled={busy} onClick={() => save()}>
						{pending.length
							? t("Retry sync", "እንደገና ያመሳስሉ")
							: t("Refresh", "ያድሱ")}
					</button>
				)}
			</div>
			<p role="status">
				{action && (message === "saved" || message === "deviceSaved")
					? ""
					: message === "saved"
						? t("Saved", "ተቀምጧል")
						: message === "expiry"
							? t("Choose a future expiry date", "የወደፊት ቀን ይምረጡ")
							: w(message)}
			</p>
			{!action && !device && !receipt && recovered.length>0 && (
				<article>
					<strong>{t("Confirmed after sync","ከማመሳሰል በኋላ የተረጋገጠ")}</strong>
					{recovered.map(row=>(
						<button key={row.id} type="button" disabled={busy}
							onClick={()=>navigate("","home",row.id)}>
							{row.transfer?t("Transfer note","የዝውውር ሰነድ"):t("Sales receipt","የሽያጭ ደረሰኝ")} · {row.customer} · #{row.id.slice(0,8).toUpperCase()}
						</button>
					))}
					<button type="button" onClick={()=>recoverIds([])}>{t("Dismiss","ዝጋ")}</button>
				</article>
			)}
			{pending.map((p) => (
				<article key={p.id}>
					{t("Awaiting confirmation", "ማረጋገጫ በመጠበቅ ላይ")} · {w(p.command.action)}
					<div>#{p.id.slice(0,8)}</div>
 {p.command.action==="transfer"&&<div>{p.command.customer} · {p.command.lot} · {p.command.qty/1000} {w("kg")}</div>}
 {p.command.action === "sell" && (
						<div>
							{p.command.lot} · {p.command.qty / 1000} · {p.command.customer} ·{" "}
							{money(p.command.cents)}
						</div>
					)}
					{site.industry==="mill"?<>
      {"reference" in p.command&&<div>{p.command.reference}</div>}
      {"note" in p.command&&<div>{p.command.note}</div>}
      {"cents" in p.command&&p.command.cents!==undefined&&p.command.action!=="sell"&&<div>{money(p.command.cents)}</div>}
      {(p.command.action==="make"||p.command.action==="receive")&&<div>{p.command.lot} · {p.command.qty/1000} {w("kg")}</div>}
      <button type="button" disabled={busy} onClick={()=>checkPending(p.id)}>{t("Check if saved","መቀመጡን ያረጋግጡ")}</button>
     </>:<button
						type="button"
						disabled={busy}
						onClick={async () => {
							if (
								confirm(
									t(
										"Remove local retry? Check history first.",
										"የአካባቢ ቅጂ ይወገድ? ታሪኩን ይመልከቱ።",
									),
								)
							) {
								try {
									show(await q.read());
									await q.discard(p.id);
								} catch {
									say("retry");
									return;
								}
								if (!device) await q.list().then(update, () => lock(true));
								say("");
							}
						}}
					>
						{t("Remove retry", "ከወረፋ ያስወግዱ")}
					</button>}
				</article>
			))}
			{view && (
				<>
					{device ? (
						<p>
							{t(
								"Local only. Sign in online and use Offline access → Sync and renew.",
								"በዚህ መሣሪያ ብቻ። በኢንተርኔት ይግቡና ያመሳስሉ።",
							)}
						</p>
					) : (
						!action && (
							<DeviceForm
								site={site}
								user={user}
								t={t}
								w={w}
								refresh={async () => show(await q.read())}
							/>
						)
					)}
					{view.events && site.role === "owner" && (
						<ReviewPanel
							events={view.events}
							lots={view.lots}
							user={user}
							site={site}
							t={t}
							w={w}
							refresh={async () => show(await q.read())}
						/>
					)}
					{site.industry === "mill" && site.role === "owner" && view.events && (
						<MillReport
							state={{ events: view.events, lots: view.lots }}
							today={view.today}
							t={t}
							w={w}
							date={date}
							money={money}
						/>
					)}
					{site.industry !== "mill" && site.role === "owner" && !device && !action && view.events && (
						<FoodReport key={JSON.stringify([site.tenant, site.branch])} industry={site.industry} events={view.events} today={view.today} t={t} w={w} date={date} money={money}/>
					)}
					{pendingMillSales.length > 0 && (
						<MillReceipts
							key={receipt}
							{...receiptProps}
							events={pendingMillSales}
							lots={view.lots}
							staff={site.role === "sales"}
							pending
							t={t}
							w={w}
							date={date}
							money={money}
							branch={[site.company, site.location || site.branch]
								.filter(Boolean)
								.join(" · ")}
						/>
					)}
					{site.industry === "mill" &&
						!device &&
						(site.role === "owner"
							? view.events
							: site.role === "sales"
								? view.ownSales
								: undefined) && (
							<MillReceipts
								key={receipt}
								{...receiptProps}
								events={
									(site.role === "owner" ? view.events : view.ownSales) ?? []
								}
								lots={view.lots}
								staff={site.role === "sales"}
								t={t}
								w={w}
								date={date}
								money={money}
								branch={[site.company, site.location || site.branch]
									.filter(Boolean)
									.join(" · ")}
							/>
						)}
					{site.industry === "mill" &&
						site.role === "owner" &&
						view.events &&
						!device && (
							<MillBalances
								events={view.events}
								site={site}
								user={user}
								t={t}
								money={money}
								date={date}
								blocked={busy || !!pending.length || !!action}
								refresh={async () => show(await q.read())}
							/>
						)}
					{site.industry === "mill" &&
						site.role === "owner" &&
						view.events &&
						!device && (
							<FixedExpenses
								events={view.events}
								today={view.today}
								t={t}
								date={date}
								money={money}
								w={w}
								blocked={busy || !!pending.length || !!action}
								post={(command) => save(new FormData(), false, command)}
							/>
						)}
					{!device&&site.industry==="mill"&&(site.role==="owner"||view.financeRead)&&
 <FinanceAccess key={JSON.stringify([user.uid,site.tenant,site.branch,site.role])} site={site} user={user} t={t} w={w} money={money} today={view.today}
 blocked={busy||!!action||!!pending.length||locked} changeAccess={saveFinance}/>}
 {view.events&&site.industry==="mill"&&site.role==="owner"&&!device&&<MillLedger syncBeforeClose={syncBeforeClose} lots={view.lots} closeMonth={through=>saveFinance({action:"closePeriod",through})} saveCode={change=>saveFinance({action:"accountCode",...change})} blocked={busy||locked||!!action||!!pending.length} events={view.events} site={site} today={view.today} money={money} w={w} t={t}/>}
 {view.events&&site.industry==="mill"&&site.role==="owner"&&<DestinationHistory events={view.events} date={date} t={t} money={money} w={w}/>}
 {view.totals && (
						<section>
							{t("Net cash · All time", "የተጣራ ገንዘብ · ለሁሉም ጊዜ")}
							<h2>{money(view.totals.net)}</h2>
							{site.industry === "mill"
								? t("Cash received", "የገባ ገንዘብ")
								: w("sales")}{" "}
							{money(view.totals.sales)} · {t("Cash paid", "የወጣ ገንዘብ")}{" "}
							{money(view.totals.costs)}
							{daily && (
								<details>
									<summary>
										{t("Daily cash", "ዕለታዊ ገንዘብ")} ·{" "}
										{date(reportDate || view.today)}
									</summary>
									<label>
										{t("Date (Gregorian)", "ቀን (እ.ኤ.አ.)")}
										<input
											type="date"
											name="cashDate"
											max={view.today}
											value={reportDate || view.today}
											onChange={(e) => setReportDate(e.target.value)}
										/>
									</label>
									<p>
										{site.industry === "mill"
											? t("Cash received", "የገባ ገንዘብ")
											: w("sales")}{" "}
										· {money(daily.sales)}
									</p>
									<p>
										{t("Purchases and expenses", "ግዢና ወጪ")} ·{" "}
										{money(daily.costs)}
									</p>
									<b>
										{t("Daily net cash", "የዕለቱ የተጣራ ገንዘብ")} · {money(daily.net)}
									</b>
									<p>
										{t(
											"Offline entries use the device date in Ethiopia. Pending and disputed entries are excluded.",
											"ከመስመር ውጭ የተመዘገቡ ግብይቶች በኢትዮጵያ ሰዓት የመሣሪያውን ቀን ይጠቀማሉ። ያልተላኩና በግምገማ ላይ ያሉ ግብይቶች አይካተቱም።",
										)}
									</p>
								</details>
							)}
						</section>
					)}
					{queueSales && (
						<p>
							{t(
								"Dispatch pending. Available stock includes local deductions. Totals update after sync.",
								"መላኪያዎች በመጠባበቅ ላይ ናቸው። ክምችቱ ቀንሷል። ጠቅላላ ድምሩ ከማመሳሰል በኋላ ይታደሳል።",
							)}
						</p>
					)}
					{(!pending.length || queueSales) && !action && (
						<nav ref={actionsRef} tabIndex={-1} className="entry-target">
							{site.industry==="mill"&&site.role==="owner"&&!device&&!pending.length&&<>
 {view.events&&salesVatDue(view.events)>0&&<button type="button" disabled={busy} onClick={()=>navigate("vatPayment","form")}>{w("vatPayment")}</button>}
 <button type="button" disabled={busy} onClick={()=>navigate("taxRates","form")}>{w("taxRates")}</button>
 <button type="button" disabled={busy} onClick={()=>navigate("openingFunds","form")}>{w("openingFunds")}</button>
 <button type="button" disabled={busy} onClick={()=>navigate("openingDebt","form")}>{w("openingDebt")}</button>
 <button type="button" disabled={busy} onClick={()=>navigate("capitalFlow","form")}>{w("capitalFlow")}</button>
 <button type="button" disabled={busy} onClick={()=>navigate("moveFunds","form")}>{w("moveFunds")}</button>
 <button type="button" disabled={busy} onClick={()=>navigate("batchCost","form")}>{w("batchCost")}</button>
 <button type="button" disabled={busy} onClick={()=>navigate("destination","form")}>{w("destination")}</button>
 {shopOptions.length>0&&<button type="button" disabled={busy} onClick={()=>navigate("shopReturn","form")}>{w("shopReturn")}</button>}
 </>}
 {grants[site.role]
								.filter((a) => !device || deviceActions.includes(a))
								.filter((a) => !queueSales || a === "sell")
								.filter((a) => a !== "payment" || !site.company)
								.filter((a) => a !== "recipe" || site.industry === "bakery")
								.map((a) => (
									<button
										type="button"
										key={a}
										disabled={busy}
										onClick={() => {
											navigate(a, "form");
											say("");
										}}
									>
										<ActionIcon name={a} />
										<span>{a==="sell"&&parties.length?t("Dispatch products","ምርት ይላኩ"):w(a)}</span>
									</button>
								))}
						</nav>
					)}
					{action && (
						<form
							ref={formRef}
							tabIndex={-1}
							className="entry-target"
							key={entry}
							onChange={() => {
								dirty.current = true;
							}}
							onInput={(e) => {
								const el = e.target;
								if (
									action === "sell" &&
									el instanceof HTMLInputElement &&
									el.name === "cents"
								)
									setTotal(Math.round(Number(el.value) * 100));
								dirty.current = true;
							}}
							onSubmit={(e) => {
								e.preventDefault();
								const button = (e.nativeEvent as SubmitEvent).submitter;
								void save(
									new FormData(e.currentTarget),
									button?.getAttribute("value") === "another",
								);
							}}
						>
							<div className="row">
								<h2>{internal?w("transfer"):w(action)}</h2>
								{(message === "saved" || message === "deviceSaved") && (
									<span role="status">
										{message === "saved" ? t("Saved", "ተቀምጧል") : w(message)}
									</span>
								)}
							</div>
							{select && !eligible.length ? (
								<p>
									{t(
										"No eligible batch. Check stock and inspection status.",
										"ተስማሚ ምርት የለም። ክምችትና ምርመራ ያረጋግጡ።",
									)}
								</p>
							) : (
								<>
									{action==="taxRates"&&<>
 <p>{t("Included in the price on future sales. Enter 0 for no VAT. Sync all devices before changing rates.","ለቀጣይ ሽያጮች በዋጋው ውስጥ ይካተታል። ተ.እ.ታ ከሌለ 0 ያስገቡ። ከለውጥ በፊት መሣሪያዎችን ያመሳስሉ።")}</p>
 {(["flourRate","branRate"] as const).map(k=><label key={k}>{w(k)}<input type="number" required name={k} min="0" max="100" step="0.01" defaultValue={rates?rates[k]/100:""}/></label>)}
 {field("note")}</>}
 {action==="batchCost"&&view?.events&&<>
 <p>{t("Before quality approval, enter one payment such as milling power. Do not repeat a recorded expense or salary.","ከጥራት ማረጋገጫ በፊት የተከፈለ ወጪ ያስገቡ። የተመዘገበ ወጪ ወይም ደመወዝ አይድገሙ።")}</p>
 <label>{w("batchId")}<select required name="batchId" value={firstBatch} onChange={e=>setFirstBatch(e.target.value)}>
 <option value="">{t("Choose a batch awaiting approval","ማረጋገጫ የሚጠብቅ ሎት ይምረጡ")}</option>
 {costableBatches({events:view.events,lots:view.lots}).map(b=><option key={b.id} value={b.id}>{b.lot}</option>)}
 </select></label>
 {firstBatch&&<fieldset key={firstBatch}>
 <legend>{t("Optional · split across more batches","አማራጭ · ለተጨማሪ ሎቶች ያከፋፍሉ")}</legend>
 <p>{t("Enter the total once. Each selected batch shares the cost by flour and bran weight, including the first batch.","ጠቅላላ ወጪውን አንድ ጊዜ ያስገቡ። የመጀመሪያውን ጨምሮ የተመረጡ ሎቶች በዱቄትና በፉርሽካ ክብደት ወጪውን ይጋራሉ።")}</p>
 {costableBatches({events:view.events,lots:view.lots}).filter(b=>b.id!==firstBatch).map(b=><label key={b.id}><input type="checkbox" name="sharedWith" value={b.id}/>{b.lot}</label>)}
 </fieldset>}
 {field("note")}{field("reference")}{field("cents",w("cents"),"ETB")}<Funds t={t}/>
 </>}
 {action==="vatPayment"&&view?.events&&<>
 <strong>{t("Sales VAT outstanding","ቀሪ የሽያጭ ተ.እ.ታ")} · {money(salesVatDue(view.events))}</strong>
 <p>{t("Record a payment already made. This does not send money or file taxes. Do not repeat it as an expense.","የተከፈለውን ብቻ ይመዝግቡ። ይህ ገንዘብ አይልክም፣ የታክስ ሪፖርትም አያቀርብም። እንደ ወጪ አይድገሙት።")}</p>
 {field("cents",w("cents"),"ETB")}<Funds t={t}/>{field("reference")}
 </>}
 {action==="capitalFlow"&&view?.events&&<>
 <label>{w("capitalFlow")}<select required name="kind" value={flowKind} onChange={e=>setFlowKind(e.target.value)}>
 <option value="">{t("Choose transaction","ግብይት ይምረጡ")}</option>
 <option value="equipment">{t("Buy equipment in full","መሣሪያ በሙሉ ክፍያ መግዛት")}</option>
 <option value="disposeEquipment">{w("disposeEquipment")}</option>
 <option value="borrow">{t("Receive a loan","ብድር መቀበል")}</option>
 <option value="repay">{t("Loan payment","የብድር ክፍያ")}</option>
 <option value="contribute">{w("contribute")}</option>
 <option value="draw">{w("draw")}</option>
 </select></label>
 {(flowKind==="draw"||flowKind==="contribute")&&<p>{t("Record money moving between the owner and the mill. This changes equity and cash only.","በባለቤቱና በወፍጮ ቤቱ መካከል የተዘዋወረውን ገንዘብ ይመዝግቡ። ይህ የባለቤቱን ድርሻና ገንዘብ ብቻ ይቀይራል።")}</p>}
 {flowKind==="disposeEquipment"&&<>
 <label>{w("assetId")}<select name="assetId" required defaultValue="">
 <option value="">{t("Select equipment","መሣሪያ ይምረጡ")}</option>
 {Array.from(equipmentRegister(view.events,view.today)).filter(([,a])=>!a.exit).map(([id,a])=><option key={id} value={id}>{a.reference} · {a.note}</option>)}
 </select></label>
 <p>{t("Full payment only. Enter 0 for retirement. Depreciation stops before this month. No VAT calculation.","ሙሉ ክፍያ ብቻ። ከአገልግሎት ሲወጣ 0 ያስገቡ። የዚህ ወር የዋጋ ቅናሽና ተ.እ.ታ አይሰሉም።")}</p>
 </>}
 {flowKind==="equipment"&&<>
 <label>{t("Useful life in months","የአገልግሎት ዘመን በወር")}<input required type="number" min="1" max="600" step="1" name="months"/></label>
 <p>{t("Equal monthly depreciation starts at the end of next month and ends at zero book value.","ከሚቀጥለው ወር መጨረሻ ጀምሮ ዋጋው በየወሩ እኩል ይቀንሳል። የመጨረሻ ዋጋው ዜሮ ነው።")}</p></>}
 {flowKind==="repay"&&<label>{t("Loan · remaining principal","ብድር · ቀሪ ዋና ዕዳ")}<select name="loanId" required defaultValue="">
 <option value="">{t("Select loan","ብድር ይምረጡ")}</option>
 {Array.from(openLoans(view.events)).filter(([,l])=>l.due>0).map(([id,l])=><option key={id} value={id}>{l.reference} · {money(l.due)}</option>)}
 </select></label>}
 {field("note")}{field("reference")}{flowKind==="disposeEquipment"?<label>{t("Amount received","የተቀበሉት ገንዘብ")} · ETB<input required name="cents" type="number" step="0.01" min="0" inputMode="decimal"/></label>:field("cents",flowKind==="repay"?t("Total paid including interest","ወለድን ጨምሮ የተከፈለ ጠቅላላ ገንዘብ"):w("cents"),"ETB")}
 {flowKind==="repay"&&<><label>{w("interestCents")} · ETB<input name="interestCents" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0"/></label>
 <p>{t("Leave blank for principal only. Do not enter this interest again as an expense.","ዋና ዕዳ ብቻ ከከፈሉ ባዶ ይተዉ። ይህን ወለድ እንደ ወጪ ደግመው አይመዝግቡ።")}</p></>}
 <Funds t={t}/>
 </>}
 {action==="moveFunds"&&view?.events&&<>
 <p>{t("Record a completed transfer only. This does not send money. Record fees separately as expenses.","የተጠናቀቀ ዝውውር ብቻ ይመዝግቡ። ይህ ገንዘብ አይልክም። የአገልግሎት ክፍያን እንደ ወጪ ይመዝግቡ።")}</p>
 {Object.entries(fundBalances(view.events)).map(([key,value])=><div key={key}>{w(key)} · {(value/100).toFixed(2)} ETB</div>)}
 {["fromFund","toFund"].map(key=><label key={key}>{w(key)}
 <select name={key} required defaultValue=""><option value="">{t("Choose","ይምረጡ")}</option>
 {["cash","bank","mobile"].map(account=><option key={account} value={account}>{w(account)}</option>)}</select></label>)}
 {field("cents",w("cents"),"ETB")}{field("reference")}
 </>}
 {action==="openingDebt"&&<>
 <p>{t("Only enter unpaid amounts from before setup. Skip invoices already recorded. Wholesale credit limits exclude these balances.","ከምዝገባ በፊት ያልተከፈለውን ብቻ ያስገቡ። የተመዘገቡ ደረሰኞችን አይድገሙ። ይህ በጅምላ ነጋዴ የብድር ገደብ አይካተትም።")}</p>
 <label>{t("Balance type","የሂሳብ ዓይነት")}<select required name="direction" defaultValue="">
 <option value="">{t("Choose","ይምረጡ")}</option>
 <option value="in">{t("Customer owes us","ከደንበኛ የሚሰበሰብ")}</option>
 <option value="out">{t("We owe a supplier","ለአቅራቢ የምንከፍለው")}</option></select></label>
 {field("party",t("Customer or supplier name","የደንበኛ ወይም የአቅራቢ ስም"))}
 {field("reference",t("Unique reference","ልዩ መለያ"))}
 {field("cents",t("Outstanding amount","ቀሪ ሂሳብ"),"ETB")}
 </>}
 {action==="openingFunds"&&<><p>{t("Owner capital before the first record. Exclude loans and sales.","ከመጀመሪያው መዝገብ በፊት የነበረ የባለቤት ካፒታል። ብድርና ሽያጭ አይካተቱም።")}</p><Funds t={t}/>{field("cents",w("cents"),"ETB")}{field("note")}</>}
 {action==="destination"&&<>
 <label>{t("Destination type","የመድረሻ ዓይነት")}<select name="kind" value={kind} onChange={e=>setKind(e.target.value)}><option value="ownShop">{w("ownShop")}</option><option value="wholesaler">{w("wholesaler")}</option></select></label>
 {field("name",t("Business name","የድርጅት ስም"))}
 <details><summary>{t("Optional details","ተጨማሪ መረጃ")}</summary>
 {["contact","phone","address","tin"].map(k=><label key={k}>{w(k)}<input name={k} maxLength={80}/></label>)}
 {kind==="wholesaler"&&<label>{w("limitCents")}<input name="limitCents" type="number" min="0" step="0.01" max="10000000"/></label>}
 </details></>}
 {action==="shopReturn"&&<ShopReturnFields date={date} key={entry} options={shopOptions} w={w} t={t}/>}
 {action === "pack" && (
										<>
											<label>
												{w("product")}
												<select name="product">
													{[
														r.product,
														...("secondary" in r ? [r.secondary] : []),
													].map((product) => (
														<option key={product} value={product}>
															{w(product)}
														</option>
													))}
												</select>
											</label>
											{field("packName")}
											{site.industry === "mill" ? (
												<label>
													{w("size")} · {w("kg")}
													<input
														required
														name="size"
														type="number"
														min="0.001"
														step="0.001"
														list="mill-bags"
													/>
													<datalist id="mill-bags">
														{[5, 10, 25, 50, 100].map((n) => (
															<option key={n} value={n} />
														))}
													</datalist>
												</label>
											) : (
												field("size", w("size"), r.output)
											)}
											{site.industry === "dairy" && (
												<p>
													{t(
														"For a 500 ml bottle, enter 0.5 L.",
														"ለ500 ሚሊ ሊትር ጠርሙስ 0.5 ሊትር ያስገቡ።",
													)}
												</p>
											)}
										</>
									)}
									{action === "recipe" && (
										<>
											{field("name")}
											<label>
												{w("loaves")}
												<input
													name="loaves"
													type="number"
													min="1"
													max="1000000"
													required
												/>
											</label>
											{ingredients.map((i) => (
												<label key={i}>
													{w(i)} ({w("kg")}){" "}
													{i !== "flour" && t("optional", "አማራጭ")}
													<input
														name={i}
														type="number"
														min="0.001"
														step="0.001"
														required={i === "flour"}
													/>
												</label>
											))}
										</>
									)}
									{action === "make" && !!view.presets?.length && (
										<label>
											{w("preset")}
											<select
												value={presetName}
												onChange={(e) => {
													setPreset(e.target.value);
													setCount("");
												}}
											>
												<option value="">
													{t("Enter quantities manually", "መጠኑን በእጅ ያስገቡ")}
												</option>
												{view.presets.map((p) => (
													<option key={p.name} value={p.name}>
														{p.name}
													</option>
												))}
											</select>
										</label>
									)}
									{preset && (
										<>
											<label>
												{w("loaves")}
												<input
													name="qty"
													type="number"
													min="1"
													max="1000000"
													required
													value={count}
													onChange={(e) => setCount(e.target.value)}
												/>
											</label>
											{plan.map((i) => (
												<div key={i.item}>
													{w(i.item)} · {i.used / 1000} {w("kg")}
													{available(i).length ? (
														<select
															aria-label={w(i.item)}
															required
															name={`pick:${i.item}`}
														>
															{available(i).map((l) => (
																<option key={l.lot} value={l.lot}>
																	{l.lot} · {l.qty / 1000} {w("kg")} ·{" "}
																	{date(l.expiry)}
																</option>
															))}
														</select>
													) : (
														<b role="alert">
															{" "}
															{t(
																"No approved lot has enough stock.",
																"በቂ መጠን ያለው የጸደቀ ክምችት የለም።",
															)}
														</b>
													)}
												</div>
											))}
										</>
									)}
									{select && !preset && (
										<label>
											{w(action === "make" ? "source" : "lot")}
											<select
												name={action === "make" ? "source" : "lot"}
												value={action === "sell" ? activeLot?.lot : undefined}
												onChange={(e) => {
													if (action === "sell") {
														setSaleLot(e.target.value);
														setPackName("");
														setPackCount("");
													}
												}}
											>
												{eligible.map((l) => (
													<option value={l.lot} key={l.lot}>
														{l.lot} · {w(l.item)} · {l.qty / 1000}{" "}
														{l.unit === "pcs" && l.qty === 1000
															? t("piece", "ፍሬ")
															: w(l.unit)}
													</option>
												))}
											</select>
										</label>
									)}
									{action === "make" &&
										!preset &&
										field("used", w("used"), r.unit)}
									{action === "receive" && site.industry === "bakery" && (
										<label>
											{w("ingredient")}
											<select name="ingredient">
												{ingredients.map((i) => (
													<option key={i} value={i}>
														{w(i)}
													</option>
												))}
											</select>
										</label>
									)}
									{action === "make" && site.industry === "bakery" && (
										<>
											{!preset &&
												lots
													.filter(
														(l) =>
															l.raw &&
															l.item !== r.input &&
															l.qty > 0 &&
															l.status === "released" &&
															l.expiry > view.today,
													)
													.map((l) => (
														<label key={l.lot}>
															{w(l.item)} · {l.lot} ({l.qty / 1000} {w("kg")})
															<input
																name={`extra:${l.lot}`}
																type="number"
																step="0.001"
																min="0.001"
																max={l.qty / 1000}
															/>
														</label>
													))}
											<label>
												{w("waste")} ({w("kg")})
												<input
													type="number"
													name="waste"
													min="0"
													step="0.001"
												/>
											</label>
										</>
									)}
									{action === "receive" && field("supplier")}
									{["make", "receive"].includes(action) && (
										<>
											{field("lot")}
											{!preset &&
												field(
													"qty",
													w(
														action === "make"
															? r.product
															: site.industry === "bakery"
																? "qty"
																: r.input,
													),
													action === "make" ? r.output : r.unit,
												)}
											{action === "make" &&
												site.industry === "mill" &&
												field("bran", w("bran"), "kg")}
											{action === "make" &&
												site.industry === "dairy" &&
												field("record", w("process"))}
											{field("expiry")}
										</>
									)}
									{["release", "reject"].includes(action) && field("record")}
									{action === "sell" && (
										<>
											{parties.length>0&&<label>{t("Send to","መድረሻ")}<select value={partyId} onChange={e=>{setParty(e.target.value);setMode("full");setPaid(0)}}>
 <option value="">{t("Direct customer","ቀጥታ ደንበኛ")}</option>
 {parties.map(d=><option key={d.id} value={d.id}>{w(d.kind)} · {d.name}</option>)}</select></label>}
 {!party&&field("customer")}
 {internal&&<><strong>{t("Internal transfer · no payment or debt","የውስጥ ዝውውር · ክፍያና ዕዳ የለም")}</strong><details><summary>{t("Delivery details (optional)","የመላኪያ መረጃ (አማራጭ)")}</summary>{["receiver","vehicle","note"].map(k=><label key={k}>{w(k)}<input name={k} maxLength={80}/></label>)}</details></>}
											{!!choices.length && (
												<label>
													{w("saleUnit")}
													<select
														value={packName}
														onChange={(e) => {
															setPackName(e.target.value);
															setPackCount("");
														}}
													>
														<option value="">{w(r.output)}</option>
														{choices.map((p) => (
															<option key={p.packName} value={p.packName}>
																{p.packName} · {p.size / 1000} {w(r.output)}
															</option>
														))}
													</select>
												</label>
											)}
											{selectedPack ? (
												<>
													<label>
														{w("packs")}
														<input
															name="packs"
															type="number"
															min="1"
															step="1"
															required
															value={packCount}
															onChange={(e) => setPackCount(e.target.value)}
														/>
													</label>
													{packCount && (
														<p role="status">
															{t("Stock to deduct", "ከክምችት የሚቀነስ")} ·{" "}
															{converted / 1000} {w(r.output)}{" "}
															{insufficient && w("stock")}
														</p>
													)}
												</>
											) : (
												field("qty", w("qty"), r.output)
											)}
										</>
									)}
									{action === "archive" && (
										<>
											<p>
												{t(
													"For history only. Current stock and cash stay unchanged.",
													"ለታሪክ ብቻ። የአሁኑ ክምችትና ገንዘብ አይቀየሩም።",
												)}
											</p>
											<label>
												{w("kind")}
												<select name="kind">
													{historicalTypes.map((k) => (
														<option value={k} key={k}>
															{w(k)}
														</option>
													))}
												</select>
											</label>
											<label>
												{w("recordDate")}
												<input
													name="recordDate"
													type="date"
													max={view.today}
													required
												/>
											</label>
											{field("documentRef")}
											<label>
												{t(
													"Import a short text report (.txt, up to 1,000 characters)",
													"አጭር ሪፖርት ያስገቡ (.txt፣ እስከ 1,000 ፊደላት)",
												)}
												<input
													type="file"
													accept=".txt,text/plain"
													onChange={async (e) => {
														const input = e.currentTarget;
														const file = input.files?.[0];
														const target = reportRef.current;
														if (!file || !target) return;
														input.value = "";
														try {
															if (
																file.size > 4003 ||
																!file.name.toLowerCase().endsWith(".txt")
															)
																throw Error();
															const text = new TextDecoder("utf-8", {
																fatal: true,
															})
																.decode(await file.arrayBuffer())
																.trim();
															if (
																!text ||
																text.length > 1000 ||
																text.includes("\0")
															)
																throw Error();
															if (
																target.value &&
																!confirm(
																	t(
																		"Replace the current details?",
																		"አሁን ያለው ዝርዝር ይቀየር?",
																	),
																)
															)
																return;
															target.value = text;
															say("");
														} catch {
															say("badReport");
														}
													}}
												/>
											</label>
											<label>
												{t(
													"Optional original · PDF, JPG or PNG up to 64 KB",
													"ዋና ፋይል (አማራጭ) · PDF፣ JPG ወይም PNG እስከ 64 KB",
												)}
												<input
													type="file"
													name="attachment"
													accept=".pdf,.jpg,.jpeg,.png"
												/>
											</label>
											<label>
												{w("details")}
												<textarea
													ref={reportRef}
													name="details"
													required
													rows={4}
													maxLength={1000}
													style={{
														width: "100%",
														fontSize: 16,
														display: "block",
													}}
												/>
											</label>
											<label>
												{w("cents")} · {t("optional", "አማራጭ")}
												<input name="cents" type="number" min="0" step="0.01" />
											</label>
										</>
									)}
									{action === "expense" && (
										<>
											{field("note")}
											{site.industry === "mill" && !device && (
												<>
													<label>
														{t("Repeat", "ድግግሞሽ")}
														<select name="frequency" value={repeat} onChange={e=>{setRepeat(e.target.value);setUnpaid(false)}}>
															<option value="">
																{t("One time", "አንድ ጊዜ")}
															</option>
															<option value="daily">{w("daily")}</option>
															<option value="monthly">
																{t("Monthly (Gregorian)", "በየወሩ (እ.ኤ.አ.)")}
															</option>
														</select>
													</label>
{repeat&&<>
 <label><input type="checkbox" name="salary"/>{w("salary")}</label>
 <label>{t("First payment","የመጀመሪያ ክፍያ")}
 <select value={unpaid?"later":"now"} onChange={e=>setUnpaid(e.target.value==="later")}>
 <option value="now">{t("Paid today","ዛሬ ተከፍሏል")}</option>
 <option value="later">{t("Unpaid · record cost only","አልተከፈለም · ወጪውን ብቻ ይመዝግቡ")}</option>
 </select></label>
 {unpaid&&<p>{t("No money leaves the account. Mark paid under Fixed expenses after payment.","ገንዘብ አይቀነስም። ከከፈሉ በኋላ በቋሚ ወጪዎች ስር ተከፍሏል ይበሉ።")}</p>}
 <small>{repeat==="monthly"?t("Covers this full calendar month.","የዚህን ወር ሙሉ ጊዜ ይሸፍናል።"):t("Starts today.","ዛሬ ይጀምራል።")}</small>
 </>}
												</>
											)}
										</>
									)}
									{action === "payment" && (
										<>
											<label>
												{w("method")}
												<select name="method">
													<option value="bank">{w("bank")}</option>
													<option value="telebirr">{w("telebirr")}</option>
												</select>
											</label>
											{field("reference")}
											<p>{t("For manual review only", "ለእጅ ማረጋገጫ ብቻ")}</p>
										</>
									)}
									{!internal&&["payment", "sell", "receive", "expense"].includes(action) &&
										field("cents")}
									{site.industry==="mill"&&!internal&&((action==="expense"&&!unpaid)||action==="receive"||(action==="sell"&&mode!=="credit"))&&<Funds t={t}/>}
 {action==="sell"&&!internal&&rates&&activeLot&&<p>{w("vatBps")} · {(rateFor(rates,activeLot.item)??0)/100}%</p>}
 {!internal&&site.industry==="mill"&&action==="sell"&&site.role==="owner"&&!device&&<details key={partyId}><summary>{t("TIN and VAT (optional)","ቲን እና ተ.እ.ታ (አማራጭ)")}</summary>
 <label>{w("sellerTin")}<input name="sellerTin" maxLength={80}/></label>
 <label>{w("buyerTin")}<input name="buyerTin" maxLength={80} defaultValue={directory(view.events??[]).find(d=>d.id===partyId)?.tin??""}/></label>
 {!rates&&<label>{w("vatBps")}<input name="vatBps" type="number" min="0.01" max="100" step="0.01"/></label>}
 <small>{t("Enter the total including VAT. Leave the rate blank for no VAT.","ጠቅላላ ዋጋው ተ.እ.ታን ያካትታል። ግብር ከሌለ ባዶ ይተዉ።")}</small></details>}
 {device&&party?.kind==="wholesaler"&&action==="sell"&&<p>{t("Credit is provisional until sync. Check for conflicts before dispatch.","ብድር የሚረጋገጠው ከማመሳሰል በኋላ ነው። ከመላክዎ በፊት ግጭት ካለ ያረጋግጡ።")}</p>}
 {!internal&&site.industry === "mill" && action === "sell" && (
										<>
											<label>
												{t("Payment", "ክፍያ")}
												<select
													value={mode}
													onChange={(e) => {
														setMode(e.target.value);
														setPaid(0);
													}}
												>
													<option value="full">
														{t("Full payment", "ሙሉ ክፍያ")}
													</option>
													<option value="partial">
														{t("Partial payment", "ከፊል ክፍያ")}
													</option>
													{site.role === "owner" && (
														<option value="credit">
															{t("Full credit", "ሙሉ ብድር")}
														</option>
													)}
												</select>
											</label>
											{mode === "partial" && (
												<label>
													{t("Paid now (ETB)", "አሁን የተከፈለ (ብር)")}
													<input
														type="number"
														name="paidCents"
														required
														min="0.01"
														max={Math.max(0, total - 1) / 100}
														step="0.01"
														onInput={(e) =>
															setPaid(
																Math.round(Number(e.currentTarget.value) * 100),
															)
														}
													/>
												</label>
											)}
											{mode === "credit" && (
												<input type="hidden" name="paidCents" value="0" />
											)}
											<output>
												{mode === "partial" && paid >= total
													? t(
															"Enter less than the total or choose full payment.",
															"ከጠቅላላ ዋጋው ያነሰ ያስገቡ ወይም ሙሉ ክፍያ ይምረጡ።",
														)
													: t("Balance due", "ቀሪ ክፍያ") +
														" · " +
														money(mode === "full" ? 0 : total - paid)}
											</output>
										</>
									)}
									{site.industry === "mill" &&
										site.role === "owner" &&
										action === "receive" && (
											<label>
												{t("Paid now (ETB)", "አሁን የተከፈለ (ብር)")}
												<input
													type="number"
													name="paidCents"
													min="0"
													step="0.01"
												/>
												<small>
													{t(
														"Blank means fully paid. Enter 0 for full credit.",
														"ሙሉ ክፍያ ከሆነ ባዶ ይተዉ። ሙሉ ብድር ከሆነ 0 ያስገቡ።",
													)}
												</small>
											</label>
										)}
									<button
										type="submit"
										disabled={busy || shortage || insufficient}
									>
										{t("Save & Return", "አስቀምጥና ተመለስ")}
									</button>
									<button
										className="another"
										type="submit"
										value="another"
										disabled={busy || shortage || insufficient}
									>
										{t("Save & Add Another", "አስቀምጥና ሌላ ጨምር")}
									</button>
								</>
							)}
						</form>
					)}
					{recalls.length > 0 && (
						<aside>
							<h2>
								{t(
									"Recall · customers to contact",
									"ምርት መሰብሰብ · ማነጋገር ያለብዎት ደንበኞች",
								)}
							</h2>
							<p>
								{t(
									"These sales include blocked batches. No notifications have been sent.",
									"እነዚህ ሽያጮች የታገዱ ምርቶችን ያካትታሉ። ማሳወቂያ አልተላከም።",
								)}
							</p>
							{recalls.map((row) => (
								<article key={row.id}>
									<strong>
										{row.customer} · {date(row.businessDate)}
									</strong>
									<div>
										{w(row.item)} · {row.qty / 1000} {w(row.unit)}
									</div>
									{w("lot")} · {row.lot}
									<br />
									{w("source")} · {row.source}
								</article>
							))}
						</aside>
					)}
					<details open={Boolean(device)}>
						<summary>
							{t("Stock", "ክምችት")} · {lots.length} {t("batches", "ባቾች")}
						</summary>
						{site.industry === "mill" && lots.length > 0 && (
							<details>
								<summary>{t("Stock by product", "ክምችት በምርት ዓይነት")}</summary>
								{millStock(lots, view.today).map((row) => (
									<article key={row.item}>
										<strong>
											{w(row.item)} · {t("Available", "ዝግጁ")}{" "}
											{row.available / 1000} {w("kg")} ·{" "}
											{row.available / 100000} {t("quintals", "ኩንታል")}
										</strong>
										{row.held > 0 && (
											<div>
												{w("hold")} · {row.held / 1000} {w("kg")}
											</div>
										)}
										{row.blocked > 0 && (
											<div>
												{w("rejected")} · {row.blocked / 1000} {w("kg")}
											</div>
										)}
										{row.expired > 0 && (
											<div>
												{t("Expired", "ጊዜው ያለፈ")} · {row.expired / 1000}{" "}
												{w("kg")}
											</div>
										)}
									</article>
								))}
							</details>
						)}
						{!lots.length && <p>{t("No deliveries yet.", "ገና ዕቃ አልገባም።")}</p>}
						{lots
							.slice()
							.reverse()
							.map((l) => (
								<article key={l.lot}>
									<div className="row">
										<strong>
											{w(l.item)} · {l.lot}
										</strong>
										{l.qty / 1000}{" "}
										{l.unit === "pcs" && l.qty === 1000
											? t("piece", "ፍሬ")
											: w(l.unit)}
									</div>
									<b>{w(l.expiry <= view.today ? "expired" : l.status)}</b> ·{" "}
									{date(l.expiry)}
									<br />
									{site.industry === "mill" &&
										l.qty > 0 &&
										l.status === "released" &&
										l.expiry > view.today &&
										view.packOptions
											?.filter((p) => p.product === l.item)
											.map((p) => (
												<div key={p.packName}>
													{p.packName} · {Math.floor(l.qty / p.size)}{" "}
													{t("full bags", "ሙሉ ከረጢት")} +{" "}
													{(l.qty % p.size) / 1000} {w("kg")}
												</div>
											))}
									{l.source
										? `${w("source")} ${[l.source, ...(l.additional ?? [])].join(", ")}`
										: l.supplier}{" "}
									{l.check}
								</article>
							))}
					</details>
					{view.events && site.role === "owner" && (
						<details>
							<summary>{t("Batch production costs", "የምርት ወጪ")}</summary>
							{batches(view.events)
								.reverse()
								.map((b) => (
									<article key={b.lot}>
										<strong>
											{b.lot} · {money(b.cost)}
										</strong>
										{site.industry === "bakery" ? (
											b.waste !== undefined && (
												<div>
													{w("waste")} · {b.waste / 1000} {w("kg")}
												</div>
											)
										) : (
											<div>
												{t("Unaccounted input", "ያልተቆጠረ ግብዓት")} · {b.gap / 1000}{" "}
												{w(r.unit)}
											</div>
										)}
									</article>
								))}
						</details>
					)}
					{view.events && site.role === "owner" && (
						<>
							{" "}
							<HistoryTools
								hasFiles={Boolean(Object.keys(view.reportTypes ?? {}).length)}
								site={site}
								user={user}
								t={t}
								w={w}
								events={view.events}
								today={view.today}
								blocked={busy || pending.length > 0}
								refresh={async () => {
									const next = await q.read();
									show(next);
									return next.events;
								}}
							/>
							<BackupPanel
								reportTypes={view.reportTypes}
								site={site}
								user={user}
								events={view.events}
								t={t}
								w={w}
								pending={pending.length > 0}
							/>
						</>
					)}
					{view.events && (
						<ActivityDays events={view.events} date={date} t={t}>
							{(e) => (
								<article key={e.id}>
									<strong>{w(e.command.action)}</strong>
									{"recordedAt" in e.command && e.command.recordedAt && (
										<div>
											{t("Synced", "የተላከበት ቀን")} · {date(e.time)}
										</div>
									)}
									{e.command.action === "review" ? (
										<ReviewItem
											id={e.id}
											command={e.command}
											lots={view.lots}
											w={w}
											t={t}
										/>
									) : (
										Object.entries(e.command)
											.filter(([k]) => k !== "action" && k !== "attachment")
											.map(([k, v]) => (
												<div key={k}>
													{w(
														k === "paidCents"
															? t("Paid now", "አሁን የተከፈለ")
															: k === "record" && e.command.action === "make"
																? "process"
																: k,
													)}{" "}
													·{" "}
													{Array.isArray(v)
														? v
																.map(
																	(i) =>
																		`${i.source} · ${i.used / 1000} ${w("kg")}`,
																)
																.join(", ")
														: k==="salary"?t("Yes","አዎ"):k === "ingredient" ||
																k === "product" ||
																k === "kind" ||
																k === "frequency"
															? w(String(v))
															: ["vatBps","flourRate","branRate"].includes(k)?Number(v)/100:k==="limitCents"||k === "cents" || k === "paidCents"
																? money(Number(v))
																: k === "loaves" || k === "packs"
																	? v
																	: typeof v === "number"
																		? v / 1000
																		: k === "method" || k === "funds"
																			? w(v)
																			: v}
												</div>
											))
									)}
								</article>
							)}
						</ActivityDays>
					)}
				</>
			)}
		</>
	);
}

function ShopReturnFields({options,w,t,date}:{date:(s:string)=>string;options:ReturnType<typeof returnOptions>;w:(key:string)=>string;t:(a:string,b:string)=>string}){
 const [id,select]=useState("");
 const selected=options.find(o=>o.eligible&&o.id===id);
 const eligible=options.filter(o=>o.eligible);
 return <>
 <label>{w("transfer")}<select required name="dispatchId" value={selected?.id??""} onChange={e=>select(e.target.value)}>
 <option value="">—</option>
 {eligible.map(o=><option key={o.id} value={o.id}>{date(o.date)} · {o.shop} · {o.lot} · {o.remaining/1000} {w("kg")} · #{o.id.slice(0,8)}</option>)}
 </select></label>
 {options.length>eligible.length&&<p>{t("Unavailable dispatches. Check release status and expiry before returning stock.","የማይመለሱ ጭነቶች። ከመመለስ በፊት የፈቃድ ሁኔታና የማብቂያ ቀን ያረጋግጡ።")} · {options.length-eligible.length}</p>}
 {selected&&<p>{selected.shop} · {selected.lot}<br/>
 {t("Sent","የተላከ")} · {selected.qty/1000} {w("kg")}<br/>
 {t("Already returned","ቀድሞ የተመለሰ")} · {(selected.qty-selected.remaining)/1000} {w("kg")}<br/>
 {t("Available to return","መመለስ የሚቻል")} · {selected.remaining/1000} {w("kg")}</p>}
 <label>{t("New return batch code","አዲስ የተመላሽ ምርት ኮድ")}<input key={"lot-"+id} required name="lot" maxLength={80}/></label>
 <label>{w("qty")} {w("kg")}<input key={"qty-"+id} required type="number" name="qty" step="0.001" min="0.001" max={selected?selected.remaining/1000:undefined}/></label>
 <p>{t("Held for inspection before resale. No cash or debt changes.","ከሽያጭ በፊት ለምርመራ ይቆያል። ገንዘብ ወይም ዕዳ አይቀየርም።")}</p>
 </>;
}
