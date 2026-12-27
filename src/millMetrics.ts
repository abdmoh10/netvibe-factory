import { businessDay, type State } from "./domain";

export function millReport(state: State, from: string, to: string) {
	const lots = new Map(state.lots.map((l) => [l.lot, l.item]));
	const products = {
		flour: { made: 0, sold: 0, revenue: 0 },
		bran: { made: 0, sold: 0, revenue: 0 },
	};
	let received = 0,
		purchases = 0,
		used = 0;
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
			runs.push({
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
