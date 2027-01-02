import { z } from "zod";
import type { Scope } from "./access";
import { apply, type State, schema } from "./domain";

const format = z.strictObject({
	version: z.literal(1),
	tenant: z.string().min(1),
	branch: z.string().min(1),
	industry: z.enum(["bakery", "mill", "dairy"]),
	created: z.iso.datetime(),
	events: z.array(
		z.strictObject({
			id: z.uuid(),
			time: z.iso.datetime(),
			actor: z.string().min(1),
			command: schema,
		}),
	),
});
export async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
	if (password.length < 12) throw Error("password");
	const material = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(password),
		"PBKDF2",
		false,
		["deriveKey"],
	);
	return crypto.subtle.deriveKey(
		{ name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
		material,
		{ name: "AES-GCM", length: 256 },
		false,
		["encrypt", "decrypt"],
	);
}
export async function backup(
	site: Scope,
	events: State["events"],
	password: string,
) {
	if (site.role !== "owner") throw Error("denied");
	const { tenant, branch, industry } = site;
	const doc = format.parse({
		version: 1,
		created: new Date().toISOString(),
		tenant,
		branch,
		industry,
		events,
	});
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const data = new TextEncoder().encode(JSON.stringify(doc));
	const encrypted = await crypto.subtle.encrypt(
		{ name: "AES-GCM", iv },
		await derive(password, salt),
		data,
	);
	const result = new Uint8Array(28 + encrypted.byteLength);
	result.set(salt);
	result.set(iv, 16);
	result.set(new Uint8Array(encrypted), 28);
	return result;
}
export async function recover(file: Uint8Array<ArrayBuffer>, password: string) {
	const key = await derive(password, file.slice(0, 16));
	const plain = await crypto.subtle.decrypt(
		{ name: "AES-GCM", iv: file.slice(16, 28) },
		key,
		file.slice(28),
	);
	const doc = format.parse(JSON.parse(new TextDecoder().decode(plain)));
	const state: State = { lots: [], events: [] };
	const ids = new Set<string>();
	for (const event of doc.events) {
		if (ids.has(event.id)) throw Error("duplicate");
		ids.add(event.id);
		apply({ ...doc, role: "owner" }, state, event);
	}
	return { doc, state };
}
