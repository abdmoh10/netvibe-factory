import Dexie, { type Table } from "dexie";
import type { Scope } from "./access";
import type { Command } from "./domain";
import { request, type Session } from "./session";

// A successful HTTP status alone cannot confirm a durable journal write.
export function confirmedReview(value: unknown, expectedId: string): boolean {
	if (
		!value || typeof value !== "object" ||
		!("ok" in value) || value.ok !== true ||
		!("id" in value) || value.id !== expectedId ||
		!("review" in value) || typeof value.review !== "boolean"
	) throw Error("retry");
	return value.review;
}

// An older branch read can follow a successful write. Never discard the local
// reservation until this actor's accepted dispatches are visible in that read.
export function verifyMillDispatches(site:Scope,snapshot:unknown,ids:string[]){
 if(site.industry!=="mill"||!ids.length)return;
 const v=snapshot as Partial<Scope>&{confirmedSales?:unknown;lots?:unknown};
 if(!v||v.tenant!==site.tenant||v.branch!==site.branch||v.role!==site.role||
  v.industry!==site.industry||!Array.isArray(v.lots)||!Array.isArray(v.confirmedSales))throw Error("retry");
 const confirmed=new Set(v.confirmedSales);
 if(ids.some(id=>!confirmed.has(id)))throw Error("retry");
}

// Sale and dispatch IDs already have explicit receipts in the refreshed sheet.
// Other writes need an actor-specific lower bound, including offline reviews.
export function millSync(site:Scope){
 let minimum=0;
 function path(url:string,action:Command["action"]){
  return site.industry==="mill"&&action!=="sell"&&action!=="transfer"
   ?url+(url.includes("?")?"&":"?")+"sync=1":url;
 }
 function acknowledge(response:unknown,id:string,action:Command["action"]){
  const review=confirmedReview(response,id);
  if(site.industry==="mill"&&action!=="sell"&&action!=="transfer"){
   const count=(response as {ownCount?:number}).ownCount;
   if(typeof count!=="number"||!Number.isSafeInteger(count)||count<1)throw Error("retry");
   minimum=Math.max(minimum,count);
  }
  return review;
 }
 function verify(snapshot:unknown){
  if(!minimum)return;
  const v=snapshot as Partial<Scope>&{ownCount?:number;lots?:unknown};
  if(!v||v.tenant!==site.tenant||v.branch!==site.branch||v.role!==site.role||
   v.industry!==site.industry||!Array.isArray(v.lots)||typeof v.ownCount!=="number"||
   !Number.isSafeInteger(v.ownCount)||v.ownCount<minimum)throw Error("retry");
 }
 return {path,acknowledge,verify,read:(url:string)=>minimum?url+"?sync=1":url};
}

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
type Row = Omit<Pending, "command"> & {
	iv: Uint8Array<ArrayBuffer>;
	cipher: ArrayBuffer;
};
const encode = (value: unknown) =>
	new TextEncoder().encode(JSON.stringify(value));
const binding = (row: Omit<Pending, "command">) =>
	encode(["factory-retry-v2", row.key, row.id, row.order]);
const generate = () =>
	crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
		"encrypt",
		"decrypt",
	]);
async function seal(
	{ command, ...row }: Pending,
	secret: CryptoKey,
): Promise<Row> {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const cipher = await crypto.subtle.encrypt(
		{ name: "AES-GCM", iv, additionalData: binding(row) },
		secret,
		encode(command),
	);
	return { ...row, iv, cipher };
}
async function open(
	{ iv, cipher, ...row }: Row,
	secret: CryptoKey,
): Promise<Pending> {
	const bytes = await crypto.subtle.decrypt(
		{ name: "AES-GCM", iv, additionalData: binding(row) },
		secret,
		cipher,
	);
	return { ...row, command: JSON.parse(new TextDecoder().decode(bytes)) };
}
const db = new Dexie("netvibe-factory-v1") as Dexie & {
	pending: Table<Row, string>;
	secrets: Table<CryptoKey, string>;
};
db.version(1).stores({ pending: "id,key" });
// A failed upgrade rolls back both tables, preserving legacy pending entries.
db.version(2)
	.stores({ pending: "id,key", secrets: "" })
	.upgrade(async (tx) => {
		const pending = tx.table("pending");
		const keys = tx.table("secrets");
		const rows: Pending[] = await pending.toArray();
		for (const row of rows) {
			let secret = await keys.get(row.key);
			if (!secret) {
				secret = await Dexie.waitFor(generate());
				await keys.add(secret, row.key);
			}
			await pending.put(await Dexie.waitFor(seal(row, secret)));
		}
	});
export function queue<T>(session: Session, s: Scope) {
	const path = `/api/${encodeURIComponent(s.tenant)}/${encodeURIComponent(s.branch)}`;
	const key = JSON.stringify([
		session.uid,
		s.tenant,
		s.branch,
		s.role,
		s.industry,
	]);
	const rows = async () =>
		(await db.pending.where({ key }).toArray()).sort(
			(a, b) => (a.order ?? 0) - (b.order ?? 0),
		);
	// Another tab may have completed a replay or removed an unsent entry
	// while this tab was waiting for the network. IDs are immutable and ordered.
	async function unchanged(entries: Pending[]) {
		const current = await rows();
		if (current.length !== entries.length ||
			current.some((row,index) => row.id !== entries[index].id))
			throw Error("deviceChanged");
	}
	// A refresh may outlive the displayed queue. Compare the complete set of
	// immutable IDs after authentication, without fetching report attachments.
	function guarded(entries: Pending[]): Session {
		if (s.industry !== "mill") return session;
		const expected = new Set(entries.map(row => row.id));
		return {
			...session,
			token: async () => {
				const token = await session.token();
				const ids = await db.pending.where("key").equals(key).primaryKeys();
				if (ids.length !== expected.size || ids.some(id => !expected.has(id)))
					throw Error("deviceChanged");
				return token;
			},
		};
	}
	const list = async () => {
		const stored = await rows();
		if (!stored.length) return [];
		const secret = await db.secrets.get(key);
		if (!secret) throw Error("retryLocked");
		try {
			return await Promise.all(stored.map((row) => open(row, secret)));
		} catch {
			throw Error("retryLocked");
		}
	};
	return {
		list,
		read: () => request<T>(session, path, undefined, s.role),
		async add(input: Command, reservation?: string[]) {
			const command = structuredClone(input);
			const expected = reservation?.slice();
			return db.transaction("rw", db.pending, db.secrets, async () => {
				const existing = await rows();
                // Refuse a stale reservation if another tab changed this branch's queue.
                if (expected && (existing.length !== expected.length ||
                    existing.some((row,index)=>row.id !== expected[index]))) throw Error("deviceChanged");
				let secret = await db.secrets.get(key);
				if (!secret) {
					if (existing.length) throw Error("retryLocked");
					secret = await Dexie.waitFor(generate());
					await db.secrets.add(secret, key);
				}
				const order = Math.max(
					Date.now(),
					(existing[existing.length - 1]?.order ?? 0) + 1,
				);
				const row = await Dexie.waitFor(
					seal({ id: commandId(), key, command, order }, secret),
				);
				await db.pending.add(row);
				return row.id;
			});
		},
		async sync() {
			const entries = await list();
			const sync = millSync(s);
			const current = guarded(entries);
			for (const { id, command } of entries) {
				const url =
					command.action === "archive" && command.attachment
						? `${path}?upload=report`
						: path;
				const response = await request(current, sync.path(url,command.action), { id, command }, s.role);
				if (sync.acknowledge(response,id,command.action)) throw Error("retry");
			}
			const snapshot = await request<T>(current, sync.read(path), undefined, s.role);
   sync.verify(snapshot);
			verifyMillDispatches(s,snapshot,entries.filter(({command:c})=>c.action==="sell"||c.action==="transfer").map(e=>e.id));
			await db.transaction("rw", db.pending, async () => {
				if (s.industry === "mill") await unchanged(entries);
				await db.pending.bulkDelete(entries.map((p) => p.id));
			});
			return snapshot;
		},
  async checkRetry(id:string){
   if(s.industry!=="mill")throw Error("denied");
   const entries=await list();
   const entry=entries.find(row=>row.id===id);
   if(!entry)throw Error("deviceChanged");
   const {command}=entry;
   const url=path+"?inspect=retry"+(command.action==="archive"&&command.attachment?"&upload=report":"");
   const snapshot=await request<T&Scope&{lots:unknown;retryCheck?:{id:string;status:string}}>(
    guarded(entries),url,{checkId:id,command},s.role);
   const receipt=snapshot?.retryCheck;
   if(!receipt||receipt.id!==id||snapshot.tenant!==s.tenant||snapshot.branch!==s.branch||
    snapshot.role!==s.role||snapshot.industry!==s.industry||!Array.isArray(snapshot.lots))throw Error("retry");
   const status=receipt.status;
   if(status!=="saved"&&status!=="review"&&status!=="missing")throw Error("retry");
   if(status==="saved"&&(command.action==="sell"||command.action==="transfer"))
    verifyMillDispatches(s,snapshot,[id]);
   await unchanged(entries);
   return {snapshot,status};
  },
		async discard(id: string) {
			await db.pending.where({ id, key }).delete();
		},
	};
}
