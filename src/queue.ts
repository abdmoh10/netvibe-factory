import Dexie, { type Table } from "dexie";
import type { Scope } from "./access";
import type { Command } from "./domain";
import { request, type Session } from "./session";

export function commandId() {
	if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 15) | 64;
	bytes[8] = (bytes[8] & 63) | 128;
	return Array.from(
		bytes,
		(v, i) =>
			([4, 6, 8, 10].includes(i) ? "-" : "") + v.toString(16).padStart(2, "0"),
	).join("");
}
export type Pending = {
	order?: number;
	id: string;
	key: string;
	command: Command;
};
const db = new Dexie("netvibe-factory-v1") as Dexie & {
	pending: Table<Pending, string>;
};
db.version(1).stores({ pending: "id,key" });
export function queue<T>(session: Session, s: Scope) {
	const path = `/api/${encodeURIComponent(s.tenant)}/${encodeURIComponent(s.branch)}`;
	const key = JSON.stringify([
		session.uid,
		s.tenant,
		s.branch,
		s.role,
		s.industry,
	]);
	const list = async () =>
		(await db.pending.where({ key }).toArray()).sort(
			(a, b) => (a.order ?? 0) - (b.order ?? 0),
		);
	return {
		list,
		read: () => request<T>(session, path),
		async add(command: Command) {
			await db.transaction("rw", db.pending, async () => {
				const existing = await list();
				const order = Math.max(
					Date.now(),
					(existing[existing.length - 1]?.order ?? 0) + 1,
				);
				await db.pending.add({ id: commandId(), key, command, order });
			});
		},
		async sync() {
			const entries = await list();
			for (const { id, command } of entries) {
				await request(session, path, { id, command });
			}
			const snapshot = await request<T>(session, path);
			await db.pending.bulkDelete(entries.map((p) => p.id));
			return snapshot;
		},
		async discard(id: string) {
			await db.pending.where({ id, key }).delete();
		},
	};
}
