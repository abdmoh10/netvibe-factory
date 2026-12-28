import type { Lot } from "./domain";
import type { Pending } from "./queue";
export function reservedLots(
	lots: Lot[],
	pending: Pending[],
	confirmed: string[] = [],
) {
	const saved = new Set(confirmed);
	const used = new Map<string, number>();
	for (const { command: c, id } of pending) {
		if ((c.action === "sell" || c.action === "transfer") && !saved.has(id))
			used.set(c.lot, (used.get(c.lot) ?? 0) + c.qty);
	}
	return lots.map((l) => ({
		...l,
		qty: Math.max(0, l.qty - (used.get(l.lot) ?? 0)),
	}));
}

export function checkDispatch(
 command: Pending["command"],
 lots: Lot[],
 pending: Pending[],
 confirmed: string[] = [],
 available?: number | null,
) {
 if (command.action !== "sell" && command.action !== "transfer") return;
 const stock = reservedLots(lots,pending,confirmed).find(row=>row.lot===command.lot);
 if (!stock || stock.qty < command.qty) throw Error("stock");
 if (command.action !== "sell" || !command.destinationId ||
     command.paidCents === undefined || command.paidCents >= command.cents ||
     available == null) return;
 const saved = new Set(confirmed);
 let due = command.cents-command.paidCents;
 for (const {id,command:c} of pending) {
  if (!saved.has(id) && c.action==="sell" && c.destinationId===command.destinationId)
   due += c.cents-(c.paidCents??c.cents);
 }
 if (due > available) throw Error("creditLimit");
}
