import type { Lot } from "./domain";
import type { Pending } from "./session";
export function reservedLots(
	lots: Lot[],
	pending: Pending[],
	confirmed: string[] = [],
) {
	const saved = new Set(confirmed);
	const used = new Map<string, number>();
	for (const { command: c, id } of pending) {
		if (c.action === "sell" && !saved.has(id))
			used.set(c.lot, (used.get(c.lot) ?? 0) + c.qty);
	}
	return lots.map((l) => ({
		...l,
		qty: Math.max(0, l.qty - (used.get(l.lot) ?? 0)),
	}));
}
