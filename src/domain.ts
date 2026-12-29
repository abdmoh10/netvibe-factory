import {draw} from "./inventoryCost";
import {chart,defaultCodes} from "./chart";
import { z } from "zod";
import { allowed, type Scope } from "./access";
import { attachment } from "./attachment";
import { bakery } from "./industries/bakery";
import { dairy } from "./industries/dairy";
import { mill } from "./industries/mill";
export const recipes = { bakery, mill, dairy };
export const ingredients = ["flour", "yeast", "sugar", "salt"] as const;
const label = z.string().trim().min(1).max(80);
const qty = z.int().positive().max(1e9);
const lot = { lot: label };
const intake = { ...lot, qty, expiry: z.iso.date() };
const amount = { cents: qty };
const recipe = z.strictObject({
	action: z.literal("recipe"),
	name: label,
	loaves: z.int().min(1).max(1000000),
	flour: qty,
	yeast: qty.optional(),
	salt: qty.optional(),
	sugar: qty.optional(),
});
export type Recipe = z.infer<typeof recipe>;
const pack = z.strictObject({
	action: z.literal("pack"),
	packName: label,
	product: z.enum(["bread", "flour", "bran", "pasteurized"]),
	size: qty,
});
export type Pack = z.infer<typeof pack>;
export const historicalTypes = [
	"pastSale",
	"pastPurchase",
	"pastProduction",
	"pastExpense",
	"pastStock",
	"pastReport",
] as const;
const destination = z.strictObject({
 action:z.literal("destination"), kind:z.enum(["ownShop","wholesaler"]), name:label,
 contact:label.optional(), phone:label.optional(), address:label.optional(), tin:label.optional(),
 limitCents:z.int().min(0).max(1e9).optional(),
});
export type Destination=z.infer<typeof destination>;
const dispatchFields={destinationId:z.uuid(), receiver:label.optional(),vehicle:label.optional(),note:label.optional()};
const funds = z.enum(["cash","bank","mobile"]).optional();
export const operational = z.discriminatedUnion("action", [
 z.strictObject({action:z.literal("transfer"), recordedAt:z.iso.datetime().optional(), ...dispatchFields,customer:label,...lot,qty,packName:label.optional(),packs:qty.optional()}),
	z.strictObject({
		recordedAt: z.iso.datetime().optional(),
		action: z.literal("receive"),
		funds,
		paidCents: z.int().min(0).max(1e9).optional(),
		...intake,
		supplier: label,
		ingredient: z.enum(ingredients).optional(),
		...amount,
	}),
	z.strictObject({
		recordedAt: z.iso.datetime().optional(),
		action: z.literal("make"),
		preset: label.optional(),
		...intake,
		source: label,
		used: qty,
		extras: z
			.array(z.strictObject({ source: label, used: qty }))
			.max(12)
			.optional(),
		waste: z.int().min(0).max(1e9).optional(),
		bran: qty.optional(),
		record: label.optional(),
	}),
	z.strictObject({
		recordedAt: z.iso.datetime().optional(),
		action: z.literal("sell"),
		funds,
 destinationId:z.uuid().optional(), buyerTin:label.optional(), sellerTin:label.optional(), vatBps:z.int().min(1).max(10000).optional(),
		paidCents: z.int().min(0).max(1e9).optional(),
		packName: label.optional(),
		packs: z.int().positive().max(1e9).optional(),
		...lot,
		qty,
		...amount,
		customer: label,
	}),
	z.strictObject({
		recordedAt: z.iso.datetime().optional(),
		action: z.literal("expense"),
		funds,
		salary:z.literal(true).optional(),
		frequency: z.enum(["daily", "monthly"]).optional(),
		schedule: z.uuid().optional(),
		dueDate: z.iso.date().optional(),
		...amount,
		note: label,
	}),
]);
export const schema = z.discriminatedUnion("action", [
	...operational.options,
 z.strictObject({action:z.literal("accountCode"),account:z.enum(Object.keys(chart) as [keyof typeof chart,...(keyof typeof chart)[]]),code:z.string().regex(/^[0-9]{3,8}$/),previousCode:z.string().regex(/^[0-9]{3,8}$/)}),
 z.strictObject({action:z.literal("financeAccess"),invitation:z.uuid(),enabled:z.boolean(),previous:z.uuid().nullable()}),
 z.strictObject({action:z.literal("batchCost"),batchId:z.uuid(),sharedWith:z.array(z.uuid()).min(1).max(49).optional(),reference:label,note:label,funds,...amount}),
 z.strictObject({action:z.literal("capitalFlow"),kind:z.enum(["equipment","borrow","repay","contribute","draw"]),interestCents:qty.optional(),months:z.int().min(1).max(600).optional(),loanId:z.uuid().optional(),funds:funds.unwrap(),reference:label,note:label,...amount}),
 z.strictObject({action:z.literal("moveFunds"),fromFund:funds.unwrap(),toFund:funds.unwrap(),reference:label,...amount}),
 z.strictObject({action:z.literal("openingDebt"),direction:z.enum(["in","out"]),party:label,reference:label,...amount}),
 z.strictObject({action:z.literal("disposeEquipment"),assetId:z.uuid(),reference:label,note:label,funds:funds.unwrap(),cents:z.int().min(0).max(1e9)}),
 z.strictObject({action:z.literal("vatPayment"),reference:label,before:z.int().positive().max(Number.MAX_SAFE_INTEGER),funds:funds.unwrap(),...amount}),
 z.strictObject({action:z.literal("taxRates"),flourRate:z.int().min(0).max(10000),branRate:z.int().min(0).max(10000),note:label}),
 z.strictObject({action:z.literal("closePeriod"),through:z.iso.date(),entries:z.int().nonnegative()}),
 z.strictObject({action:z.literal("expensePlan"),frequency:z.enum(["daily","monthly"]),salary:z.literal(true).optional(),note:label,...amount}),
 z.strictObject({action:z.literal("openingFunds"),funds:z.enum(["cash","bank","mobile"]),...amount,note:label}),
 destination,

 z.strictObject({action:z.literal("shopReturn"),dispatchId:z.uuid(),...lot,qty}),
	z.strictObject({
		action: z.literal("stopExpense"),
		schedule: z.uuid(),
		dueDate: z.iso.date(),
	}),
	z.strictObject({
		action: z.literal("skipExpense"),
		schedule: z.uuid(),
		dueDate: z.iso.date(),
	}),
	z.strictObject({
		action: z.literal("settle"),
		funds,
		invoice: z.uuid(),
		direction: z.enum(["in", "out"]),
		before: qty,
		reference: label,
		...amount,
	}),
	z.strictObject({
		action: z.literal("review"),
		reason: z.enum(["stock", "expiry", "duplicate", "creditLimit", "periodClosed", "taxChanged"]),
		original: operational,
	}),
	z.strictObject({
		action: z.literal("resolve"),
		reviewId: z.uuid(),
		note: z.string().trim().min(1).max(400),
	}),
	z.strictObject({
		action: z.literal("archive"),
		attachment: attachment.optional(),
		kind: z.enum(historicalTypes),
		recordDate: z.iso.date(),
		documentRef: label,
		details: z.string().trim().min(1).max(1000),
		cents: z.int().min(0).max(1e13).optional(),
	}),
	pack,
	recipe,
	z.strictObject({ action: z.literal("release"), ...lot, record: label }),
	z.strictObject({ action: z.literal("reject"), ...lot, record: label }),
	z.strictObject({
		action: z.literal("payment"),
		...amount,
		reference: label,
		method: z.enum(["bank", "telebirr"]),
	}),
]);
export type Command = z.infer<typeof schema>;
export type Lot = {
	lot: string;
	item: string;
	unit: string;
	qty: number;
	expiry: string;
	raw: boolean;
	status: "hold" | "released" | "rejected";
	source?: string;
	additional?: string[];
	supplier?: string;
	check?: string;
};
type Entry = { id: string; actor: string; time: string; command: Command };
export type State = { lots: Lot[]; events: Entry[] };
export function day(date: Date) {
	return new Date(date.getTime() + 10800000).toISOString().slice(0, 10);
}
export function directory(events:Entry[]){
 return events.flatMap(({id,command})=>command.action==="destination"?[{id,...command}]:[]);
}
// Expose only usable credit, without invoice history or contact details.
export function shiftDirectory(events: Entry[]) {
 const open = balances(events);
 const outstanding = new Map<string, number>();
 for (const {id,command:c} of events) {
  if (c.action !== "sell" || !c.destinationId) continue;
  const key = c.destinationId;
  outstanding.set(key,(outstanding.get(key) ?? 0) + (open.get(id)?.due ?? 0));
 }
 return directory(events).map(({id,name,kind,limitCents}) => ({
  id,name,kind,
  ...(kind === "wholesaler" ? {availableCents:limitCents === undefined ? null :
   Math.max(0,limitCents-(outstanding.get(id) ?? 0))} : {}),
 }));
}
export function returnable(events:Entry[],id:string){
 const original=events.find(e=>e.id===id)?.command;
 if(original?.action!=="transfer")return 0;
 return events.reduce((n,{command:c})=>c.action==="shopReturn"&&c.dispatchId===id?n-c.qty:n,original.qty);
}
export type Rates=Extract<Command,{action:"taxRates"}>;
export function latestRates(events:Entry[]){
 for(let i=events.length-1;i>=0;i--){
  const c=events[i].command;
  if(c.action==="taxRates")return c;
 }
 return undefined;
}
export function rateFor(rates:Rates,item:string|undefined){
 return item==="flour"?rates.flourRate:item==="bran"?rates.branRate:undefined;
}
export function vatIncluded(c:{cents:number;vatBps?:number}){
 const rate=c.vatBps??0;
 return Math.round(c.cents*rate/(10000+rate));
}
// Sales VAT only. No input credit or filing assumptions.
export function salesVatDue(events:Entry[]){
 return events.reduce((total,{command:c})=>{
  if(c.action==="sell")return total+vatIncluded(c);
  return c.action==="vatPayment"?total-c.cents:total;
 },0);
}
// Available book balances across the accepted branch journal, including opening funds.
export function openLoans(events:Entry[]){
 const loans=new Map<string,{reference:string;due:number}>();
 for(const {id,command:c} of events){
  if(c.action!=="capitalFlow")continue;
  if(c.kind==="borrow")loans.set(id,{reference:c.reference,due:c.cents});
  if(c.kind==="repay"){
   const loan=loans.get(c.loanId??"");
   const principal=c.cents-(c.interestCents??0);
   if(!loan||!loan.due||principal<0||loan.due<principal)throw Error("fields");
   loan.due-=principal;
  }
 }
 return loans;
}
export function fundBalances(events:Entry[]){
 const accounts={cash:0,bank:0,mobile:0};
 for(const {command:c} of events){
  switch(c.action){
   case "openingFunds":accounts[c.funds]+=c.cents;break;
   case "capitalFlow":accounts[c.funds]+=(c.kind==="borrow"||c.kind==="contribute"?1:-1)*c.cents;break;
   case "moveFunds":
    accounts[c.fromFund]-=c.cents;
    accounts[c.toFund]+=c.cents;
    break;
   case "sell":case "receive":
    accounts[c.funds??"cash"]+=(c.action==="sell"?1:-1)*(c.paidCents??c.cents);
    break;
   case "disposeEquipment":accounts[c.funds]+=c.cents;break;
   case "vatPayment":case "batchCost":case "expense":accounts[c.funds??"cash"]-=c.cents;break;
   case "settle":accounts[c.funds??"cash"]+=(c.direction==="in"?1:-1)*c.cents;break;
  }
 }
 return accounts;
}

export function balances(events: Entry[], onMismatch?: () => void) {
	const open = new Map<
		string,
		{
			id: string;
			direction: "in" | "out";
			party: string;
			lot: string;
			date: string;
			due: number;
		}
	>();
	for (const e of events) {
		const c = e.command;
		if(c.action==="openingDebt"){
   open.set(e.id,{id:e.id,direction:c.direction,party:c.party,lot:c.reference,date:businessDay(e),due:c.cents});
   continue;
  }
  if (
			(c.action === "sell" || c.action === "receive") &&
			c.paidCents !== undefined &&
			c.paidCents < c.cents
		) {
			open.set(e.id, {
				id: e.id,
				direction: c.action === "sell" ? "in" : "out",
				party: c.action === "sell" ? c.customer : c.supplier,
				lot: c.lot,
				date: businessDay(e),
				due: c.cents - c.paidCents,
			});
		} else if (c.action === "settle") {
			const row = open.get(c.invoice);
			if (!row || row.direction !== c.direction || row.due !== c.before ||
				c.cents <= 0 || c.cents > row.due) onMismatch?.();
			if (row) {
				row.due -= c.cents;
				if (!row.due) open.delete(c.invoice);
			}
		}
	}
	return open;
}
type Schedule = {
	schedule: string;
	dueDate: string;
	note: string;
	cents: number;
	frequency: "daily" | "monthly";
	anchor: number;
};
function advance(plan: Schedule) {
	const next = new Date(plan.dueDate);
	if (plan.frequency === "daily") next.setUTCDate(next.getUTCDate() + 1);
	else {
		next.setUTCMonth(next.getUTCMonth() + 2, 0);
		next.setUTCDate(Math.min(plan.anchor, next.getUTCDate()));
	}
	plan.dueDate = next.toISOString().slice(0, 10);
}
export function fixedExpenses(events: Entry[]) {
	const plans = new Map<string, Schedule>();
	for (const event of events) {
		const c = event.command;
		if ((c.action === "expense" || c.action==="expensePlan") && c.frequency) {
			const start = businessDay(event);
			const plan = {
				schedule: event.id,
				note: c.note,
				cents: c.cents,
				frequency: c.frequency,
				dueDate: start,
				anchor: Number(start.slice(-2)),
			};
			if(c.action==="expense")advance(plan);
			plans.set(event.id, plan);
		} else if (c.action === "stopExpense") plans.delete(c.schedule);
		else if (
			(c.action === "expense" || c.action === "skipExpense") &&
			c.schedule
		) {
			const plan = plans.get(c.schedule);
			if (plan) advance(plan);
		}
	}
	return plans;
}
export function unresolvedReviews(events:Entry[]){
 const resolved=new Set(events.flatMap(row=>row.command.action==="resolve"?[row.command.reviewId]:[]));
 return events.reduce((n,row)=>n+Number(row.command.action==="review"&&!resolved.has(row.id)),0);
}

export function closedThrough(events:Entry[]){
 for(let i=events.length-1;i>=0;i--){
  const c=events[i].command;
  if(c.action==="closePeriod")return c.through;
 }
 return "";
}

export function monthEnd(date:string){
 const end=new Date(date);
 end.setUTCMonth(end.getUTCMonth()+1,0);
 return end.toISOString().slice(0,10);
}

export function apply(s: Scope, state: State, e: Entry) {
	const c = schema.parse(e.command);
	if ("funds" in c && c.funds && (s.industry !== "mill" || ("paidCents" in c && c.paidCents === 0))) throw Error("fields");
	if (!allowed(s, c.action)) throw Error("denied");
	if (
		(c.action === "sell" || c.action === "receive") &&
		c.paidCents !== undefined
	) {
		const staffPayment =
			s.role === "sales" && c.action === "sell" && c.paidCents > 0;
		if (s.industry !== "mill" || (s.role !== "owner" && !staffPayment))
			throw Error("denied");
		if (c.paidCents > c.cents) throw Error("fields");
	}
	const today = day(new Date(e.time));
 if(s.industry==="mill"){
  const locked=closedThrough(state.events);
  if(c.action==="closePeriod"){
   if(c.entries!==state.events.length)throw Error("changedJournal");
   if(c.through>=today||c.through<=locked||monthEnd(c.through)!==c.through)throw Error("badPeriod");
   if(unresolvedReviews(state.events))throw Error("openReview");
  }else if(locked){
   // Later payments are allowed. Skips and stops change the original service period.
   if(c.action==="openingDebt" || c.action==="openingFunds" ||
      ((c.action==="skipExpense"||c.action==="stopExpense")&&c.dueDate<=locked) ||
      (["receive","sell","make","transfer","shopReturn","expense","expensePlan","settle","moveFunds","batchCost","capitalFlow","vatPayment","disposeEquipment","accountCode"].includes(c.action)&&businessDay(e)<=locked))
     throw Error("periodClosed");
  }
 }
	if(c.action==="expense" && c.salary && (!c.frequency || s.industry!=="mill" || s.role!=="owner"))throw Error("fields");
	if (c.action === "expense" && (c.frequency || c.schedule || c.dueDate)) {
		if (s.industry !== "mill" || s.role !== "owner") throw Error("denied");
		if (
			c.recordedAt ||
			(c.frequency ? c.schedule || c.dueDate : !c.schedule || !c.dueDate)
		)
			throw Error("fields");
	}
	if (
		(c.action === "expense" ||
			c.action === "skipExpense" ||
			c.action === "stopExpense") &&
		c.schedule
	) {
		const plan = fixedExpenses(state.events).get(c.schedule);
		if (!plan || plan.dueDate !== c.dueDate) throw Error("duplicate");
		if (c.action !== "stopExpense" && plan.dueDate > today)
			throw Error("fields");
		if (
			c.action === "expense" &&
			(c.note !== plan.note || c.cents !== plan.cents)
		)
			throw Error("fields");
	}
	const r = recipes[s.industry];
	const get = (id: string) => state.lots.find((l) => l.lot === id);
	function take(id: string, n: number, raw: boolean) {
		const l = get(id);
		if (
			!l ||
			l.raw !== raw ||
			l.status !== "released" ||
			l.expiry <= today ||
			l.qty < n
		)
			throw Error("stock");
		l.qty -= n;
	}
	switch (c.action) {
		case "settle": {
			const invoice = balances(state.events).get(c.invoice);
			if (
				!invoice ||
				invoice.direction !== c.direction ||
				invoice.due !== c.before ||
				c.cents > invoice.due
			)
				throw Error("fields");
			if (
				state.events.some(
					({ command: p }) =>
						p.action === "settle" &&
						p.reference.toLowerCase() === c.reference.toLowerCase(),
				)
			)
				throw Error("duplicate");
			break;
		}
		case "review":
			break;
		case "resolve":
			if (
				!state.events.some(
					(v) => v.id === c.reviewId && v.command.action === "review",
				)
			)
				throw Error("fields");
			if (
				state.events.some(
					(v) =>
						v.command.action === "resolve" && v.command.reviewId === c.reviewId,
				)
			)
				throw Error("duplicate");
			break;
		case "archive":
			if (c.recordDate > today) throw Error("futureDate");
			if (
				state.events.some(
					({ command: p }) =>
						p.action === "archive" &&
						p.kind === c.kind &&
						p.documentRef.toLowerCase() === c.documentRef.toLowerCase(),
				)
			)
				throw Error("duplicate");
			break;
		case "pack":
			if (
				c.product !== r.product &&
				!("secondary" in r && r.secondary === c.product)
			)
				throw Error("fields");
			if (r.output === "pcs" && c.size % 1000) throw Error("whole");
			if (savedPacks(state).some((p) => p.packName === c.packName))
				throw Error("duplicate");
			break;
		case "recipe":
			if (s.industry !== "bakery") throw Error("fields");
			if (savedRecipes(state).some((p) => p.name === c.name))
				throw Error("duplicate");
			break;
		case "receive":
		case "make": {
			if (c.expiry <= today) throw Error("expiry");
			if (get(c.lot) || ("secondary" in r && get(`${c.lot}-B`)))
				throw Error("duplicate");
			const base = {
				lot: c.lot,
				qty: c.qty,
				expiry: c.expiry,
				status: "hold" as const,
			};
			if (c.action === "receive") {
				if (c.ingredient && s.industry !== "bakery") throw Error("fields");
				state.lots.push({
					...base,
					item: c.ingredient ?? r.input,
					unit: r.unit,
					raw: true,
					supplier: c.supplier,
				});
				break;
			}
			if (
				"requiresRecord" in r !== Boolean(c.record) ||
				"secondary" in r !== Boolean(c.bran)
			)
				throw Error("fields");
			if (r.unit === r.output && c.qty + (c.bran ?? 0) > c.used)
				throw Error("yield");
			if (r.output === "pcs" && c.qty % 1000) throw Error("whole");
			if (c.bran && c.lot.length > 78) throw Error("fields");
			const extras = c.extras ?? [];
			if (s.industry !== "bakery" && (c.extras || c.waste !== undefined))
				throw Error("fields");
			if (get(c.source)?.item !== r.input) throw Error("stock");
			const inputs = [{ source: c.source, used: c.used }, ...extras];
			if (new Set(inputs.map((i) => i.source)).size !== inputs.length)
				throw Error("duplicate");
			if ((c.waste ?? 0) > inputs.reduce((a, i) => a + i.used, 0))
				throw Error("yield");
			const draws = inputs.map((i) => {
				const l = get(i.source);
				if (
					!l?.raw ||
					l.status !== "released" ||
					l.expiry <= today ||
					l.qty < i.used
				)
					throw Error("stock");
				return { l, n: i.used };
			});
			if (c.preset) {
				const preset = savedRecipes(state).find((p) => p.name === c.preset);
				if (!preset || s.industry !== "bakery") throw Error("fields");
				const plan = scale(preset, c.qty / 1000);
				if (
					plan.length !== draws.length ||
					!plan.every((i) =>
						draws.some((d) => d.l.item === i.item && d.n === i.used),
					)
				)
					throw Error("fields");
			}
			for (const { l, n } of draws) l.qty -= n;

			state.lots.push({
				...base,
				item: r.product,
				additional: extras.map((i) => i.source),
				unit: r.output,
				raw: false,
				source: c.source,
			});
			if ("secondary" in r && c.bran)
				state.lots.push({
					...base,
					item: r.secondary,
					lot: `${c.lot}-B`,
					qty: c.bran,
					unit: r.output,
					raw: false,
					source: c.source,
				});
			break;
		}
		case "release":
		case "reject": {
			const l = get(c.lot);
			if (
				!l ||
				l.status === "rejected" ||
				(c.action === "release" && (l.status !== "hold" || l.expiry <= today))
			)
				throw Error("stock");
			l.status = c.action === "release" ? "released" : "rejected";
			l.check = c.record;
			if (c.action === "reject") {
 const blocked=new Set([c.lot]);
 for(const child of state.lots) {
 if([child.source,...(child.additional??[])].some(source=>source && blocked.has(source))){
 child.status="rejected";
 blocked.add(child.lot);
 }
 }
 }
			break;
		}
		case "accountCode":{
   const codes=branchCodes(state.events);
   if(c.previousCode!==codes[c.account])throw Error("changedJournal");
   const conflict=Object.keys(codes).find(key=>codes[key as keyof typeof codes]===c.code);
   if(conflict&&(!canRelocate(state.events,conflict)||conflict===c.account))throw Error("duplicate");
   break;
  }
  case "financeAccess":{
   const prior=financePermissions(state.events).get(c.invitation);
   if((prior?.id??null)!==c.previous||(prior?.enabled??false)===c.enabled)throw Error("changedJournal");
   break;
  }
  case "batchCost":{
   const held=new Set(costableBatches(state).map(b=>b.id));
   for(const id of costTargets(c))if(!held.has(id))throw Error("stock");
   if(state.events.some(({command:p})=>p.action==="batchCost"&&p.reference.trim().toLowerCase()===c.reference.toLowerCase()))throw Error("duplicate");
   break;
  }
  case "disposeEquipment":{
   const asset=state.events.find(row=>row.id===c.assetId);
   if(!asset||asset.command.action!=="capitalFlow"||asset.command.kind!=="equipment"||businessDay(asset)>today)throw Error("fields");
   if(state.events.some(({command:p})=>p.action==="disposeEquipment"&&
    (p.assetId===c.assetId||p.reference.toLowerCase()===c.reference.toLowerCase())))throw Error("duplicate");
   break;
  }
  case "vatPayment":{
   if(state.events.some(({command:p})=>p.action==="vatPayment"&&p.reference.toLowerCase()===c.reference.toLowerCase()))throw Error("duplicate");
   if(salesVatDue(state.events)!==c.before)throw Error("changedJournal");
   if(c.cents>c.before)throw Error("vatExceeded");
   if(fundBalances(state.events)[c.funds]<c.cents)throw Error("insufficientFunds");
   break;
  }
  case "capitalFlow":{
   if((c.kind==="equipment")!==(c.months!==undefined)||(c.kind==="repay")!==(c.loanId!==undefined))throw Error("fields");
   if(state.events.some(({command:p})=>p.action==="capitalFlow"&&p.reference.toLowerCase()===c.reference.toLowerCase()))throw Error("duplicate");
   if(c.interestCents!==undefined&&(c.kind!=="repay"||c.interestCents>c.cents))throw Error("fields");
   if(c.kind==="repay"){
    const due=openLoans(state.events).get(c.loanId??"")?.due;
    if(!due||c.cents-(c.interestCents??0)>due)throw Error("fields");
   }
   if(c.kind!=="borrow"&&c.kind!=="contribute"&&fundBalances(state.events)[c.funds]<c.cents)throw Error("insufficientFunds");
   break;
  }
  case "moveFunds":{
   if(c.fromFund===c.toFund)throw Error("fields");
   for(const {command:p} of state.events){
    if(p.action==="moveFunds"&&p.reference.trim().toLowerCase()===c.reference.toLowerCase())throw Error("duplicate");
   }
   if(fundBalances(state.events)[c.fromFund]<c.cents)throw Error("insufficientFunds");
   break;
  }
  case "openingDebt":
   if(state.events.some(({command:p})=>p.action==="openingDebt" && p.direction===c.direction &&
    p.reference.trim().toLowerCase()===c.reference.trim().toLowerCase()))throw Error("duplicate");
   break;
  case "openingFunds":
 if(state.events.some(e=>e.command.action==="openingFunds"&&e.command.funds===c.funds))throw Error("duplicate");
 break;
 case "destination":
 if(c.kind==="ownShop"&&c.limitCents!==undefined)throw Error("fields");
 if(directory(state.events).some(d=>d.name.toLowerCase()===c.name.toLowerCase()))throw Error("duplicate");
 break;
 case "shopReturn":{
 const sent=state.events.find(v=>v.id===c.dispatchId)?.command;
 if(sent?.action!=="transfer"||returnable(state.events,c.dispatchId)<c.qty)throw Error("stock");
 const original=get(sent.lot);
 if(!original||original.status!=="released"||original.expiry<=today)throw Error("stock");
 if(get(c.lot)||get(c.lot+"-B"))throw Error("duplicate");
 state.lots.push({lot:c.lot,item:original.item,unit:original.unit,qty:c.qty,raw:false,expiry:original.expiry,status:"hold",source:original.lot});
 break;
 }
 case "transfer":
 case "sell":
 if(c.action==="sell"){
 const rates=latestRates(state.events);
 if((c.sellerTin||c.buyerTin||(!rates&&c.vatBps)) && (s.industry!=="mill"||s.role!=="owner"))throw Error("denied");
 if(rates&&get(c.lot)&&(c.vatBps??0)!==rateFor(rates,get(c.lot)?.item))throw Error("taxChanged");
 }
 if(c.destinationId){
 if(s.industry!=="mill")throw Error("denied");
 const d=directory(state.events).find(v=>v.id===c.destinationId);
 if(!d||d.name!==c.customer||d.kind!==(c.action==="transfer"?"ownShop":"wholesaler"))throw Error("fields");
 if(c.action==="sell"&&d.limitCents!==undefined&&c.paidCents!==undefined&&c.paidCents<c.cents){
 const open=balances(state.events);
 let due=c.cents-c.paidCents;
 for(const row of state.events)if(row.command.action==="sell"&&row.command.destinationId===d.id)due+=open.get(row.id)?.due??0;
 if(due>d.limitCents)throw Error("creditLimit");
 }
 }
			if (c.packName !== undefined || c.packs !== undefined) {
				const choice = savedPacks(state).find((p) => p.packName === c.packName);
				if (
					!choice ||
					!c.packs ||
					choice.product !== get(c.lot)?.item ||
					choice.size * c.packs !== c.qty
				)
					throw Error("fields");
			}

			if (get(c.lot)?.unit === "pcs" && c.qty % 1000) throw Error("whole");
			take(c.lot, c.qty, false);
			break;
		case "payment":
			if (
				state.events.some(
					({ command: p }) =>
						p.action === "payment" && p.reference === c.reference,
				)
			)
				throw Error("duplicate");
	}
	state.events.push(e);
}
// Device dates are for reporting only. Stock and expiry always use journal time.
export function businessDay({
	command,
	time,
}: Pick<Entry, "command" | "time">) {
	const accepted = new Date(time);
	if ("recordedAt" in command && command.recordedAt) {
		const recorded = new Date(command.recordedAt);
		if (recorded <= accepted) return day(recorded);
	}
	return day(accepted);
}

export function summary(state: Pick<State, "events">, date?: string, through = date) {
	let sales = 0,
		costs = 0;
	for (const entry of state.events) {
		if (date && through) {
			const day = businessDay(entry);
			if (day < date || day > through) continue;
		}
		const c = entry.command;
		if(c.action==="capitalFlow"){if(c.kind==="borrow"||c.kind==="contribute")sales+=c.cents;else costs+=c.cents;}
  if(c.action==="disposeEquipment")sales+=c.cents;
  if (c.action === "sell") sales += c.paidCents ?? c.cents;
		if (c.action === "settle") {
			if (c.direction === "in") sales += c.cents;
			else costs += c.cents;
		}
		if (c.action === "receive") costs += c.paidCents ?? c.cents;
		if (c.action === "expense"||c.action==="vatPayment"||c.action==="batchCost") costs += c.cents;
	}
	return { sales, costs, net: sales - costs };
}

export function recalledSales({ lots, events }: State) {
	const blocked = new Map(
		lots.filter((l) => l.status === "rejected").map((l) => [l.lot, l]),
	);
	return events.flatMap(({ id, time, command: c }) => {
		const sale = c.action === "review" ? c.original : c;
		if (sale.action !== "sell" && sale.action !== "transfer") return [];
		const batch = blocked.get(sale.lot);
		if (!batch) return [];
		return [
			{
				id,
				time,
				businessDate: businessDay({ command: sale, time }),
				customer: sale.customer,
				qty: sale.qty,
				lot: sale.lot,
				item: batch.item,
				unit: batch.unit,
				source: [batch.source, ...(batch.additional ?? [])].join(", "),
			},
		];
	});
}

// Allocate cents by cumulative consumption so a fully used lot reconciles exactly.
// A branch could have assigned these codes before the new accounts existed.
// Preserve its choices on replay. Never relocate a configured or used account.
const additions=["disposal","equipment","accumulated","depreciation","loan"] as const;
function canRelocate(events:Entry[],key:string){
 return additions.some(a=>a===key)&&!events.some(({command:c})=>(key==="disposal"?c.action==="disposeEquipment":c.action==="capitalFlow")||
  (c.action==="accountCode"&&c.account===key));
}
export function branchCodes(events:Entry[]){
 const codes={...defaultCodes};
 for(const {command:c} of events)if(c.action==="accountCode"){
  const other=additions.find(a=>a!==c.account&&codes[a]===c.code);
  if(other){
   const used=new Set(Object.values(codes));
   let candidate=90000000;
   while(used.has(String(candidate)))candidate++;
   codes[other]=String(candidate);
  }
  codes[c.account]=c.code;
 }
 return codes;
}
export function financePermissions(events:Entry[]){
 const permissions=new Map<string,{enabled:boolean;id:string}>();
 for(const {command:c,id} of events){
  if(c.action==="financeAccess")permissions.set(c.invitation,{enabled:c.enabled,id});
 }
 return permissions;
}

export function costableBatches(state:State){
 const held=new Set(state.lots.filter(l=>l.status==="hold").map(l=>l.lot));
 return state.events.flatMap(({id,command:c})=>c.action==="make"&&held.has(c.lot)&&(!c.bran||held.has(c.lot+"-B"))?[{id,lot:c.lot}]:[]);
}

type BatchPayment=Extract<Command,{action:"batchCost"}>;
function costTargets(c:BatchPayment){
 const ids=[c.batchId,...(c.sharedWith??[])];
 if(new Set(ids).size!==ids.length||ids.length>50)throw Error("fields");
 return ids;
}

// Allocate in journal order so selecting a different first lot cannot move a cent.
export function splitPayment(c:BatchPayment,weights:Map<string,number>){
 const ids=costTargets(c);
 if(ids.length===1)return [[c.batchId,c.cents] as const];
 const selected=new Set(ids);
 const lots=Array.from(weights).filter(([id])=>selected.has(id));
 const qty=lots.reduce((sum,[,weight])=>sum+weight,0);
 if(lots.length!==ids.length||!Number.isSafeInteger(qty))throw Error("stock");
 const pool={qty,used:0,cost:c.cents};
 return lots.map(([id,weight])=>[id,draw(pool,weight)] as const);
}

export type BatchShare={reference:string;note:string;date:string;cents:number;total:number};
export function previewShares(events:Entry[],payment:BatchPayment){
 const lots=new Map<string,string>(),weights=new Map<string,number>();
 for(const {id,command:c} of events){
  if(c.action!=="make")continue;
  lots.set(id,c.lot);
  weights.set(id,c.qty+(c.bran??0));
 }
 return splitPayment(payment,weights).map(([id,cents])=>{
  const lot=lots.get(id),grams=weights.get(id);
  if(!lot||!grams)throw Error("stock");
  return {lot,grams,cents};
 });
}

export function batches(events: State["events"],shares?:Map<string,BatchShare[]>) {
 const direct=new Map<string,number>();
 const weights=new Map<string,number>();
 for(const event of events){
  const {id,command:c}=event;
  if(c.action==="make")weights.set(id,c.qty+(c.bran??0));
  if(c.action==="batchCost")for(const [batch,amount] of splitPayment(c,weights)){
   direct.set(batch,(direct.get(batch)??0)+amount);
   if(shares){
    const lines=shares.get(batch)??[];
    lines.push({reference:c.reference,note:c.note,date:businessDay(event),cents:amount,total:c.cents});
    shares.set(batch,lines);
   }
  }
 }
	const inventory = new Map<
		string,
		{ qty: number; cents: number; drawn: number }
	>();
	return events.flatMap(({ id,command: c }) => {
		if (c.action === "receive")
			inventory.set(c.lot, { qty: c.qty, cents: c.cents, drawn: 0 });
		if (c.action !== "make") return [];
		let cost = 0;
		for (const i of [c, ...(c.extras ?? [])]) {
			const l = inventory.get(i.source);
			if (!l) throw Error("stock");
			const allocated = (n: number) =>
				Number(
					(BigInt(n) * BigInt(l.cents) + BigInt(Math.floor(l.qty / 2))) /
						BigInt(l.qty),
				);
			cost += allocated(l.drawn + i.used) - allocated(l.drawn);
			l.drawn += i.used;
		}
		return [
			{ lot: c.lot, cost:cost+(direct.get(id)??0), waste: c.waste, gap: c.used - c.qty - (c.bran ?? 0) },
		];
	});
}

export function savedRecipes(state: State) {
	return state.events.flatMap((e) =>
		e.command.action === "recipe" ? [e.command] : [],
	);
}
export function scale(p: Recipe, count: number) {
	if (!Number.isInteger(count) || count < 1 || count > 1000000) return [];
	return ingredients.flatMap((item) => {
		const grams = p[item];
		return grams ? [{ item, used: Math.ceil((grams * count) / p.loaves) }] : [];
	});
}

export function savedPacks(state: State) {
	return state.events.flatMap((e) =>
		e.command.action === "pack" ? [e.command] : [],
	);
}
