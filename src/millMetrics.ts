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
	const runs = [];
	for (const entry of state.events) {
		const c = entry.command;
		if (c.action !== "receive" && c.action !== "make" && c.action !== "sell")
			continue;
		const date = businessDay(entry);
		if (date < from || date > to) continue;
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
	return {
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
