import { bundled, checkBundle } from "./native";
import Dexie, { liveQuery, type Table } from "dexie";
import type { Scope } from "./access";
import { derive } from "./backup";
import {
	apply,
	type Command,
	shiftDirectory,latestRates,type Rates,
	type Destination,
	day,
	type Pack,
	type Recipe,
	type State,
} from "./domain";
import { commandId, millSync, queue, verifyMillDispatches } from "./queue";
import { request, type Session } from "./session";

export const shift = 12 * 3600000;
export const deviceActions = ["receive", "make", "sell", "transfer", "expense"];
type Sheet = Scope & {
	lots: State["lots"];
 rates?:Rates;
 destinations?: Array<Pick<Destination,"name"|"kind">&{id:string;availableCents?:number|null}>;
	presets?: Recipe[];
	packOptions?: Pack[];
	today: string;
};
type Data = {
	uid: string;
	sheet: Sheet;
	created: number;
	expires: number;
	pending: State["events"];
};
type Locked = {
	ownerTag?: string;
	scopeTag?: string;
	closeTag?: string;
	suspended?: boolean;
	rev: string;
	salt: Uint8Array<ArrayBuffer>;
	iv: Uint8Array<ArrayBuffer>;
	cipher: ArrayBuffer;
};
const db = new Dexie("factory-device-1") as Dexie & {
	slot: Table<Locked, string>;
};
db.version(1).stores({ slot: "" });
const id = "active";
const aad = new TextEncoder().encode("factory-device-v1");
const path = (s: Scope) =>
	`/api/${encodeURIComponent(s.tenant)}/${encodeURIComponent(s.branch)}`;
const scopeOf = (s: Scope): Scope => ({
	tenant: s.tenant,
	branch: s.branch,
	industry: s.industry,
	role: s.role,
	company: s.company,
	location: s.location,
});
function same(a: Scope, b: Scope) {
	return (
		a.tenant === b.tenant &&
		a.branch === b.branch &&
		a.industry === b.industry &&
		a.role === b.role
	);
}
// Compare the enrolled profile with authenticated membership without opening its contents.
async function tag(salt: Locked["salt"], uid: string, site?: Scope) {
	const data = JSON.stringify([
		Array.from(salt),
		uid,
		site && [site.tenant, site.branch, site.industry, site.role],
	]);
	const bytes = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(data),
	);
	return Array.from(new Uint8Array(bytes)).join(".");
}
// Advisory local check only. Never expose another user's queue, identity or count.
// The marker is replaced atomically with the ciphertext on every save.
async function closeTag(salt: Locked["salt"], site: Scope, pending: boolean) {
	const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(
		JSON.stringify(["mill-close", Array.from(salt), site.tenant, site.branch, pending]),
	));
	return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
export async function needsDeviceSync(uid: string, site: Scope) {
	const slot = await db.slot.get(id);
	if (!slot || site.industry !== "mill") return false;
	if (slot.closeTag)
		return slot.closeTag === await closeTag(slot.salt, site, true);
	// A legacy copy has no pending marker. Require renewal for its matching owner.
	return slot.ownerTag === await tag(slot.salt, uid) &&
		slot.scopeTag === await tag(slot.salt, uid, site);
}
export function watchDeviceSync(uid: string, site: Scope, update: (blocked: boolean) => void) {
	const subscription = liveQuery(() => needsDeviceSync(uid, site)).subscribe({
		next: update,
		error: () => update(true),
	});
	return () => subscription.unsubscribe();
}
async function suspend(expected: string) {
	await db.transaction("rw", db.slot, async () => {
		const current = await db.slot.get(id);
		if (current?.rev === expected && !current.suspended)
			await db.slot.put({ ...current, suspended: true, rev: commandId() }, id);
	});
}
export async function checkEnrollment(uid: string, scopes: Scope[]) {
	const current = await db.slot.get(id);
	if (
		!current?.ownerTag ||
		current.suspended ||
		current.ownerTag !== (await tag(current.salt, uid))
	)
		return;
	const tags = await Promise.all(
		scopes.map((site) => tag(current.salt, uid, site)),
	);
	if (!tags.includes(current.scopeTag ?? "")) await suspend(current.rev);
}
async function fresh(user: Session, site: Scope, accepted:string[]=[],sync=millSync(site)): Promise<Data> {
	if ((await queue(user, site).list()).length) throw Error("pendingFirst");
	const v = await request<Sheet & {events?:State["events"]}>(user, sync.read(path(site)), undefined, site.role);
	if (!same(v, site)) throw Error("denied");
	sync.verify(v);
 verifyMillDispatches(site,v,accepted);
	if(!Array.isArray(v.lots)||!v.today||v.lots.some(l=>!l||!l.lot||!Number.isSafeInteger(l.qty)||l.qty<0))throw Error("retry");
	const now = Date.now();
	return {
		uid: user.uid,
		created: now,
		expires: now + shift,
		pending: [],
		sheet: {
			...scopeOf(v),
			lots: v.lots,
 ...(site.industry==="mill" && (site.role==="sales"||site.role==="owner") ? {
 rates:v.events?latestRates(v.events):v.rates,
 destinations:(v.events?shiftDirectory(v.events):v.destinations??[]).map(({id,kind,name,availableCents})=>({id,kind,name,availableCents})),
 } : {}),
			presets: v.presets,
			packOptions: v.packOptions,
			today: v.today,
		},
	};
}
async function write(
	data: Data,
	key: CryptoKey,
	salt: Locked["salt"],
	expected?: string,
) {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const cipher = await crypto.subtle.encrypt(
		{ name: "AES-GCM", iv, additionalData: aad },
		key,
		new TextEncoder().encode(JSON.stringify(data)),
	);
	const rev = commandId();
	const ownerTag = await tag(salt, data.uid);
	const scopeTag = await tag(salt, data.uid, data.sheet);
	const marker = data.sheet.industry === "mill"
		? await closeTag(salt, data.sheet, data.pending.length > 0)
		: undefined;
	await db.transaction("rw", db.slot, async () => {
		const old = await db.slot.get(id);
		if (old?.rev !== expected) throw Error("deviceChanged");
		// Encryption and waiting for another tab can outlast the shift.
		checkTime(data);
		await db.slot.put({ rev, salt, iv, cipher, ownerTag, scopeTag, closeTag: marker }, id);
	});
	return rev;
}
function checkTime(data: Data) {
	const now = Date.now();
	if (now < data.created || now >= data.expires) throw Error("expiredDevice");
}
export async function enroll(user: Session, site: Scope, password: string) {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const key = await derive(password, salt);
	const data = await fresh(user, site);
	await write(data, key, salt);
}
export async function deviceExists() {
	return Boolean(await db.slot.count());
}
async function unlock(password: string) {
	const locked = await db.slot.get(id);
	if (!locked) throw Error("noDevice");
	const key = await derive(password, locked.salt);
	const plain = await crypto.subtle.decrypt(
		{ name: "AES-GCM", iv: locked.iv, additionalData: aad },
		key,
		locked.cipher,
	);
	const data: Data = JSON.parse(new TextDecoder().decode(plain));
	return { data, key, locked };
}
export async function localShift(password: string) {
	const { data, key, locked } = await unlock(password);
	if (locked.suspended) throw Error("denied");
	checkTime(data);
	let rev = locked.rev;
	async function currentSheet() {
		checkTime(data);
		if ((await db.slot.get(id))?.rev !== rev) throw Error("deviceChanged");
		checkTime(data);
		return { ...data.sheet, today: day(new Date()) };
	}
	return {
		site: scopeOf(data.sheet),
		expires: data.expires,
		created: data.created,
		// Only UI reads need a detached copy. The write path already copies lots.
		read: async () => structuredClone(await currentSheet()),
		pendingSales: () => {
			if (Date.now() < data.created || Date.now() >= data.expires) return [];
			return data.sheet.industry === "mill"
				? data.pending
						.filter((e) => e.command.action === "sell" || e.command.action==="transfer")
						.map((e) => structuredClone(e))
				: [];
		},
		count: () => data.pending.length,
		async add(input: Command) {
			// Detach nested inputs before any await. A reused form must never edit
			// an earlier pending record when the next encrypted snapshot is saved.
			const command = structuredClone(input);
			if (!deviceActions.includes(command.action)) throw Error("denied");
			const base = await currentSheet();
 // Pre-upgrade shifts lack a credit policy. Require renewal before taking credit.
 if(command.action==="sell" && command.destinationId && command.paidCents!==undefined &&
    command.paidCents<command.cents && base.destinations?.find(d=>d.id===command.destinationId)?.availableCents===undefined)
    throw Error("onlineCredit");
			const expected = rev;
			const state: State = {
				lots: base.lots.map((l) => ({ ...l })),
				events: [...(base.presets ?? []), ...(base.packOptions ?? [])].map(
					(c) => ({
						command: c,
						id: "preset",
						actor: data.uid,
						time: new Date(data.created).toISOString(),
					}),
				),
			};
			if(base.rates)state.events.push({id:"policy",actor:data.uid,time:new Date(data.created).toISOString(),command:base.rates});
 for(const {id,name,kind,availableCents} of base.destinations??[]){
 state.events.push({id,actor:data.uid,time:new Date(data.created).toISOString(),command:{action:"destination",name,kind,limitCents:availableCents??undefined}});
 }
 // Subtract earlier unpaid amounts once, without replaying their stock movements.
 for(const pending of data.pending){
  if(pending.command.action==="sell" && pending.command.destinationId)state.events.push(pending);
 }
 const event = {
				id: commandId(),
				time: new Date().toISOString(),
				actor: data.uid,
				command,
			};
			apply(base, state, event);
			const next = {
				...data,
				sheet: { ...base, lots: state.lots },
				pending: [...data.pending, event],
			};
			rev = await write(next, key, locked.salt, expected);
			Object.assign(data, next);
			return event.id;
		},
	};
}
export type Shift = Awaited<ReturnType<typeof localShift>>;
export async function reconcile(
	user: Session,
	site: Scope,
	password: string,
	forget = false,
) {
	const { data, key, locked } = await unlock(password);
	if (user.uid !== data.uid || !same(site, data.sheet)) throw Error("denied");
	if (forget) {
		if (data.pending.length) throw Error("pendingFirst");
		await db.transaction("rw", db.slot, async () => {
			if ((await db.slot.get(id))?.rev !== locked.rev)
				throw Error("deviceChanged");
			await db.slot.delete(id);
		});
		return;
	}
	try {
		// A token refresh can outlive this copy. Recheck the revision after
		// authentication for each request. Never hold IndexedDB over the network.
		const current: Session = {
			...user,
			token: async () => {
				const token = await user.token();
				if ((await db.slot.get(id))?.rev !== locked.rev)
					throw Error("deviceChanged");
				return token;
			},
		};
		const initial = await fresh(current, site);
		let reviews = 0;
		const accepted:string[]=[];
  const sync=millSync(site);
		for (const { id, command, time } of data.pending) {
			if (!deviceActions.includes(command.action)) throw Error("denied");
			const response = await request<{ review?: boolean }>(
				current,
				sync.path(path(site),command.action),
				{
					id,
					command: { ...command, recordedAt: time },
				},
				site.role,
			);
			if (sync.acknowledge(response,id,command.action)) reviews++;
			else if(command.action==="sell"||command.action==="transfer")accepted.push(id);
		}
		const replacement = data.pending.length ? await fresh(current, site, accepted,sync) : initial;
		await write(replacement, key, locked.salt, locked.rev);
		return { ...replacement.sheet, reviews };
	} catch (e) {
		if (e instanceof Error && e.message === "denied") await suspend(locked.rev);
		throw e;
	}
}

export function checkShell(): Promise<boolean> {
	if (bundled) return checkBundle();
	const worker = navigator.serviceWorker?.controller;
	if (!worker || typeof MessageChannel === "undefined")
		return Promise.resolve(false);
	return new Promise((resolve) => {
		const channel = new MessageChannel();
		const done = (ready: boolean) => {
			clearTimeout(timer);
			channel.port1.close();
			resolve(ready);
		};
		const timer = setTimeout(() => done(false), 12000);
		channel.port1.onmessage = (event) => done(event.data === true);
		try {
			worker.postMessage("factory-check-shell", [channel.port2]);
		} catch {
			done(false);
		}
	});
}
