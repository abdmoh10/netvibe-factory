import { batches, businessDay, type State } from "./domain";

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
	const sold = new Map<string, { qty: number; cents: number }>();
	for (const { command: c } of state.events) {
		if (c.action !== "sell") continue;
		const prior = sold.get(c.lot) ?? { qty: 0, cents: 0 };
		sold.set(c.lot, { qty: prior.qty + c.qty, cents: prior.cents + c.cents });
	}
	// Both outputs share a cost pool. Round cumulative allocations to avoid losing cents on split sales.
	type Pool = { cost: number; output: number; sold: number };
	const pools = new Map<string, Pool>();
	const expenses = new Map<string, number>();
	let wheatCost = 0,
		operating = 0;
	const allocated = (pool: Pool) =>
		Number(
			(BigInt(pool.cost) * BigInt(pool.sold) +
				BigInt(Math.floor(pool.output / 2))) /
				BigInt(pool.output),
		);
	const runs = [];
	for (const entry of state.events) {
		const c = entry.command;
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
			const pool = pools.get(c.lot);
			if (!pool) throw Error("stock");
			const before = allocated(pool);
			pool.sold += c.qty;
			if (date >= from && date <= to) wheatCost += allocated(pool) - before;
		}
		if (date < from || date > to) continue;
		if (c.action === "expense") {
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
				products[item].revenue += c.cents;
			}
		}
	}
	const revenue = products.flour.revenue + products.bran.revenue;
	return {
		revenue,
		wheatCost,
		operating,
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
			if (c.action !== "sell") return [];
			const paid = c.paidCents ?? c.cents;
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
					total: c.cents,
					paid,
					due: c.cents - paid,
				},
			];
		})
		.reverse();
}
