import {batchMovement} from "./batchMovement";
import {equipmentRegister} from "./equipment";
import {draw,type Pool} from "./inventoryCost";
import {recurringCosts} from "./accruals";
import { type BatchShare,vatIncluded, batches, businessDay, summary, type State } from "./domain";

export function previousMonth(today: string) {
	const last = new Date(today);
	last.setUTCDate(0);
	const end = last.toISOString().slice(0, 10);
	return { start: end.slice(0, 8) + "01", end };
}

export function millReport(state: State, from: string, to: string) {
	const lots = new Map(state.lots.map((l) => [l.lot, l.item]));
	const products = {
		flour: { made: 0, sold: 0, revenue: 0 },
		bran: { made: 0, sold: 0, revenue: 0 },
	};
	let received = 0,
		purchases = 0,
		used = 0;
	const through = state.events.filter(entry => businessDay(entry) <= to);
	const productCost = {flour:0, bran:0};
	// Preserve journal-order rounding for out-of-order offline sync, matching ledger().
	const allocation = new Map(batches(state.events).map(b => [b.lot, b.cost]));
	const shares=new Map<string,BatchShare[]>();
 const costs = new Map(batches(state.events.filter(e => e.command.action !== "batchCost" || businessDay(e) <= to),shares).map((b) => [b.lot, b.cost]));
	const movement={flour:{sent:0,returned:0},bran:{sent:0,returned:0}};
 const origin=new Map<string,string>();
 const sold = new Map<string, { qty: number; cents: number }>();
	for (const { command: c } of through) {
		if(c.action==="shopReturn"){
 const parent=state.lots.find(l=>l.lot===c.lot)?.source;
 if(parent)origin.set(c.lot,origin.get(parent)??parent);
 }
 if (c.action !== "sell") continue;
 const lot=origin.get(c.lot)??c.lot;
 const prior = sold.get(lot) ?? { qty: 0, cents: 0 };
		sold.set(lot, { qty: prior.qty + c.qty, cents: prior.cents + c.cents-vatIncluded(c) });
	}
	const flow=batchMovement(from,to);
 const pools = new Map<string, Pool>();
	const dispatches = new Map<string, Pool>();
	const {
		plans,
		expenses,
		total, monthly,
	} = recurringCosts(state.events, from, to);
	let wheatCost = 0,
		operating = total;
	const runs = [];
	for (const entry of state.events) {
		const c = entry.command;
 if(c.action==="transfer"||c.action==="shopReturn"){
 // Replay earlier movements too. A returned lot carries its dispatch's rounded cost.
 if(c.action==="transfer"){
  const cost=draw(pools.get(c.lot),c.qty);
  const next={qty:c.qty,cost,used:0};
  flow.move(pools.get(c.lot),businessDay(entry),cost,"sent",next);
  dispatches.set(entry.id,next);
 }else{
  const cost=draw(dispatches.get(c.dispatchId),c.qty);
  const next={qty:c.qty,cost,used:0};
  flow.move(dispatches.get(c.dispatchId),businessDay(entry),cost,"returned",next);
  pools.set(c.lot,next);
 }
 const date=businessDay(entry), item=lots.get(c.lot);
 if(date>=from&&date<=to&&(item==="flour"||item==="bran"))movement[item][c.action==="transfer"?"sent":"returned"]+=c.qty;
 continue;
 }
		if (c.action === "make") {
			const pool = {
				cost: allocation.get(c.lot)!,
				qty: c.qty + (c.bran ?? 0),
				used: 0,
			};
			flow.make(pool,c.lot,businessDay(entry),costs.get(c.lot)??0,shares.get(entry.id)??[]);
   pools.set(c.lot, pool);
			pools.set(c.lot + "-B", pool);
		}
		if (
			c.action !== "receive" &&
			c.action !== "make" &&
			c.action !== "sell" &&
			c.action !== "expense"
		)
			continue;
		const date = businessDay(entry);
		if (c.action === "sell") {
			const cost = draw(pools.get(c.lot), c.qty);
   flow.move(pools.get(c.lot),date,cost,"sold",undefined,c.cents-vatIncluded(c));
			if (date >= from && date <= to) {
				wheatCost += cost;
				const item = lots.get(c.lot);
				if (item === "flour" || item === "bran") productCost[item] += cost;
			}
		}
		if (date < from || date > to) continue;
		if (c.action === "expense") {
			if (c.frequency || (c.schedule && plans.has(c.schedule)))
				continue;
			operating += c.cents;
			expenses.set(c.note, (expenses.get(c.note) ?? 0) + c.cents);
			continue;
		}
		if (c.action === "receive") {
			received += c.qty;
			purchases += c.cents;
		} else if (c.action === "make") {
			const bran = c.bran ?? 0;
			used += c.used;
			products.flour.made += c.qty;
			products.bran.made += bran;
			const flourSales = sold.get(c.lot);
			const branSales = sold.get(c.lot + "-B");
			const cost = costs.get(c.lot);
   const payments=shares.get(entry.id)??[];
   const paid=payments.reduce((n,p)=>n+p.cents,0);
   const material=cost===undefined?undefined:cost-paid;
   const perKg=cost===undefined?undefined:Math.round(cost*1000/(c.qty+bran));
			const margin =
				cost !== undefined &&
				flourSales?.qty === c.qty &&
				(branSales?.qty ?? 0) === bran
					? flourSales.cents + (branSales?.cents ?? 0) - cost
					: null;
			runs.push({material,perKg,payments,
				cost,
				margin,
				date,
				lot: c.lot,
				source: c.source,
				used: c.used,
				flour: c.qty,
				bran,
				gap: c.used - c.qty - bran,
			});
		} else {
			const item = lots.get(c.lot);
			if (item === "flour" || item === "bran") {
				products[item].sold += c.qty;
				products[item].revenue += c.cents-vatIncluded(c);
			}
		}
	}
	let depreciation=0,interestPaid=0,gain=0;
 for(const {schedule,exit} of equipmentRegister(through,to).values()){
  if(exit&&exit.date>=from)gain+=exit.proceeds-schedule.book;
  for(const charge of schedule.charges)if(charge.date>=from)depreciation+=charge.cents;
 }
 for(const entry of through){
  const c=entry.command;
  if(c.action!=="capitalFlow")continue;
  if(c.kind==="repay"&&businessDay(entry)>=from)interestPaid+=c.interestCents??0;

 }
 const revenue = products.flour.revenue + products.bran.revenue;
	return {
		batchFlow:flow.finish(),movement, cash: summary(state, from, to),
		revenue,
		productCost,
		wheatCost,
		operating,
		monthly,
		expenses: Array.from(expenses),
		gain, interestPaid, depreciation, estimated: revenue + gain - wheatCost - operating - depreciation - interestPaid,
		received,
		purchases,
		used,
		products,
		gap: used - products.flour.made - products.bran.made,
		runs: runs.reverse(),
	};
}

// Keep expired and blocked stock separate. Never combine lots to fill a bag.
export function millStock(lots: State["lots"], today: string) {
	return ["wheat", "flour", "bran"].map((item) => {
		const row = { item, available: 0, held: 0, blocked: 0, expired: 0 };
		for (const lot of lots) {
			if (lot.item !== item) continue;
			if (lot.status === "rejected") row.blocked += lot.qty;
			else if (lot.expiry <= today) row.expired += lot.qty;
			else if (lot.status === "hold") row.held += lot.qty;
			else row.available += lot.qty;
		}
		return row;
	});
}

// Keep closed credit invoices visible without changing the open-balance ledger.
export function creditStatements(events: State["events"]) {
	type Statement = {
		id: string;
		party: string;
		lot: string;
		date: string;
		incoming: boolean;
		total: number;
		initial: number;
		due: number;
		payments: {
			reference: string;
			date: string;
			cents: number;
			remaining: number;
		}[];
	};
	const invoices = new Map<string, Statement>();
	for (const entry of events) {
		const c = entry.command;
		if(c.action==="openingDebt"){
   invoices.set(entry.id,{id:entry.id,party:c.party,lot:c.reference,date:businessDay(entry),
    incoming:c.direction==="in",total:c.cents,initial:0,due:c.cents,payments:[]});
   continue;
  }
  if (
			(c.action === "receive" || c.action === "sell") &&
			c.paidCents !== undefined &&
			c.paidCents < c.cents
		) {
			invoices.set(entry.id, {
				id: entry.id,
				party: c.action === "sell" ? c.customer : c.supplier,
				lot: c.lot,
				date: businessDay(entry),
				incoming: c.action === "sell",
				total: c.cents,
				initial: c.paidCents,
				due: c.cents - c.paidCents,
				payments: [],
			});
		} else if (c.action === "settle") {
			const row = invoices.get(c.invoice);
			if (!row) continue;
			row.due -= c.cents;
			row.payments.push({
				reference: c.reference,
				date: businessDay(entry),
				cents: c.cents,
				remaining: row.due,
			});
		}
	}
	return Array.from(invoices.values()).reverse();
}
export function matchesStatement(
	row: ReturnType<typeof creditStatements>[number],
	query: string,
) {
	const key = query.trim().toLowerCase();
	return (
		[row.party, row.lot, row.id].some((value) =>
			value.toLowerCase().includes(key),
		) || row.payments.some((p) => p.reference.toLowerCase().includes(key))
	);
}

// Original sale copies stay unchanged when later collections arrive.
export function saleCopies({ events, lots }: State) {
	const items = new Map(lots.map((l) => [l.lot, l.item]));
	return events
		.flatMap((entry) => {
			const c = entry.command;
			if (c.action !== "sell" && c.action!=="transfer") return [];
 const total=c.action==="sell"?c.cents:0;
 const paid=c.action==="sell"?c.paidCents??total:0;
			return [
				{
					id: entry.id,
					date: businessDay(entry),
					customer: c.customer,
					lot: c.lot,
					item: items.get(c.lot),
					qty: c.qty,
					packs: c.packs,
					packName: c.packName,
					total,paid,due:total-paid,
 transfer:c.action==="transfer"?c:undefined,
 tax:c.action==="sell"?vatIncluded(c):0,
 sale:c.action==="sell"?{funds:c.funds,sellerTin:c.sellerTin,buyerTin:c.buyerTin,vatBps:c.vatBps}:undefined,
				},
			];
		})
		.reverse();
}
