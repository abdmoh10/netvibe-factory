import { vatIncluded, batches, businessDay, summary, type State } from "./domain";

// A monthly schedule covers whole Gregorian months, starting with the first payment month.
// Round cumulative cents at each boundary so adjacent reports add up exactly.
function monthIndex(date: string) {
	return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
}
function monthlyCosts(events: State["events"], from: string, to: string) {
	const plans = new Map<
		string,
		{
			note: string;
			cents: number;
			start: number;
			end: number;
			skipped: number[];
		}
	>();
	const first = monthIndex(from),
		last = monthIndex(to);
	for (const entry of events) {
		const c = entry.command;
		if (c.action === "expense" && c.frequency === "monthly") {
			plans.set(entry.id, {
				note: c.note,
				cents: c.cents,
				start: monthIndex(businessDay(entry)),
				end: last,
				skipped: [],
			});
		} else if (c.action === "stopExpense" || c.action === "skipExpense") {
			const plan = plans.get(c.schedule);
			if (!plan) continue;
			const month = monthIndex(c.dueDate);
			if (c.action === "stopExpense") plan.end = month - 1;
			else plan.skipped.push(month);
		}
	}
	function through(date: string, cents: number, before: boolean) {
		const end = new Date(date);
		end.setUTCMonth(end.getUTCMonth() + 1, 0);
		return Math.round(
			(cents * (Number(date.slice(8, 10)) - (before ? 1 : 0))) /
				end.getUTCDate(),
		);
	}
	const expenses = new Map<string, number>();
	let total = 0;
	for (const { start, end, note, cents, skipped } of plans.values()) {
		const a = Math.max(first, start),
			b = Math.min(last, end);
		if (a > b) continue;
		const excluded = new Set(skipped.filter((m) => m >= a && m <= b));
		let amount = (b - a + 1 - excluded.size) * cents;
		if (a === first && !excluded.has(a)) amount -= through(from, cents, true);
		if (b === last && !excluded.has(b))
			amount -= cents - through(to, cents, false);
		if (amount) expenses.set(note, (expenses.get(note) ?? 0) + amount);
		total += amount;
	}
	return { plans, expenses, total };
}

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
	const costs = new Map(batches(state.events).map((b) => [b.lot, b.cost]));
	const movement={flour:{sent:0,returned:0},bran:{sent:0,returned:0}};
 const origin=new Map<string,string>();
 const sold = new Map<string, { qty: number; cents: number }>();
	for (const { command: c } of state.events) {
		if(c.action==="shopReturn"){
 const parent=state.lots.find(l=>l.lot===c.lot)?.source;
 if(parent)origin.set(c.lot,origin.get(parent)??parent);
 }
 if (c.action !== "sell") continue;
 const lot=origin.get(c.lot)??c.lot;
 const prior = sold.get(lot) ?? { qty: 0, cents: 0 };
		sold.set(lot, { qty: prior.qty + c.qty, cents: prior.cents + c.cents-vatIncluded(c) });
	}
	// Both outputs share a cost pool. Round cumulative allocations to avoid losing cents on split sales.
	type Pool = { cost: number; output: number; sold: number };
	const pools = new Map<string, Pool>();
	const {
		plans,
		expenses,
		total: monthly,
	} = monthlyCosts(state.events, from, to);
	let wheatCost = 0,
		operating = monthly;
	const allocated = (pool: Pool) =>
		Number(
			(BigInt(pool.cost) * BigInt(pool.sold) +
				BigInt(Math.floor(pool.output / 2))) /
				BigInt(pool.output),
		);
	const runs = [];
	for (const entry of state.events) {
		const c = entry.command;
 if(c.action==="transfer"||c.action==="shopReturn"){
 const date=businessDay(entry), item=lots.get(c.lot);
 if(date>=from&&date<=to&&(item==="flour"||item==="bran"))movement[item][c.action==="transfer"?"sent":"returned"]+=c.qty;
 continue;
 }
		if (c.action === "make") {
			const pool = {
				cost: costs.get(c.lot)!,
				output: c.qty + (c.bran ?? 0),
				sold: 0,
			};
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
			const pool = pools.get(origin.get(c.lot)??c.lot);
			if (!pool) throw Error("stock");
			const before = allocated(pool);
			pool.sold += c.qty;
			if (date >= from && date <= to) wheatCost += allocated(pool) - before;
		}
		if (date < from || date > to) continue;
		if (c.action === "expense") {
			if (c.frequency === "monthly" || (c.schedule && plans.has(c.schedule)))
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
			const margin =
				cost !== undefined &&
				flourSales?.qty === c.qty &&
				branSales?.qty === bran
					? flourSales.cents + branSales.cents - cost
					: null;
			runs.push({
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
	const revenue = products.flour.revenue + products.bran.revenue;
	return {
		movement, cash: summary(state, from, to),
		revenue,
		wheatCost,
		operating,
		monthly,
		expenses: Array.from(expenses),
		estimated: revenue - wheatCost - operating,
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
