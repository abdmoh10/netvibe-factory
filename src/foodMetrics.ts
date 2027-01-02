import { batches, businessDay, recipes, summary, type State } from "./domain";
import { draw, type Pool } from "./inventoryCost";

// Management estimate for single-output food production. All quantities are
// milli-units; all monetary amounts are ETB cents. Replay sales in journal
// order even when their business dates differ, preserving exact rounded costs.
export function foodReport(
	industry: "bakery" | "dairy",
	state: Pick<State, "events">,
	from: string,
	to: string,
) {
	const recipe = recipes[industry];
	const costByBatch = new Map(
		batches(state.events).map((b) => [b.lot, b.cost]),
	);
	const inputs = new Map<
		string,
		{ received: number; used: number; purchases: number }
	>();
	const itemByLot = new Map<string, string>();
	const pools = new Map<string, Pool>();
	let produced = 0,
		sold = 0,
		revenue = 0,
		materialCost = 0,
		productionCost = 0,
		expenses = 0;
	let gap = 0,
		waste = 0,
		batchesMade = 0,
		wasteRecords = 0;
	function input(item: string) {
		let row = inputs.get(item);
		if (!row) {
			row = { received: 0, used: 0, purchases: 0 };
			inputs.set(item, row);
		}
		return row;
	}
	for (const entry of state.events) {
		const c = entry.command;
		const date = businessDay(entry);
		const included = date >= from && date <= to;
		if (c.action === "receive") {
			const item = c.ingredient ?? recipe.input;
			itemByLot.set(c.lot, item);
			if (included) {
				const row = input(item);
				row.received += c.qty;
				row.purchases += c.cents;
			}
		} else if (c.action === "make") {
			const cost = costByBatch.get(c.lot);
			if (cost === undefined) throw Error("stock");
			pools.set(c.lot, { cost, used: 0, qty: c.qty });
			if (!included) continue;
			produced += c.qty;
			productionCost += cost;
			batchesMade++;
			for (const part of [c, ...(c.extras ?? [])]) {
				const item = itemByLot.get(part.source);
				if (!item) throw Error("stock");
				input(item).used += part.used;
			}
			if (industry === "dairy") gap += c.used - c.qty;
			if (industry === "bakery" && c.waste !== undefined) {
				waste += c.waste;
				wasteRecords++;
			}
		} else if (c.action === "sell") {
			const cost = draw(pools.get(c.lot), c.qty);
			if (included) {
				materialCost += cost;
				sold += c.qty;
				revenue += c.cents;
			}
		} else if (c.action === "expense" && included) {
			expenses += c.cents;
		}
	}
	return {
		inputs: [...inputs].map(([item, values]) => ({ item, ...values })),
		produced,
		sold,
		productionCost,
		materialCost,
		revenue,
		expenses,
		estimated: revenue - materialCost - expenses,
		cash: summary(state, from, to),
		gap,
		waste,
		wasteRecords,
		batchesMade,
	};
}
