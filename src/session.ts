import Dexie, { type Table } from "dexie";
import type { Scope } from "./access";
import type { Command } from "./domain";
export type Session = {
	uid: string;
	token: () => Promise<string>;
	logout: () => Promise<void>;
};
export async function login(
	email: string,
	password: string,
	role: string,
	register = false,
): Promise<Session | null> {
	if (import.meta.env.DEV)
		return { uid: role, token: async () => role, logout: async () => {} };
	const { initializeApp, getApps } = await import("firebase/app");
	const {
		getAuth,
		signInWithEmailAndPassword,
		createUserWithEmailAndPassword,
		sendEmailVerification,
		signOut,
		setPersistence,
		browserSessionPersistence,
	} = await import("firebase/auth");
	const app =
		getApps()[0] ??
		initializeApp({
			apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
			projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
			appId: import.meta.env.VITE_FIREBASE_APP_ID,
		});
	const auth = getAuth(app);
	await setPersistence(auth, browserSessionPersistence);
	if (register) {
		const { user } = await createUserWithEmailAndPassword(
			auth,
			email,
			password,
		);
		try {
			await sendEmailVerification(user);
		} finally {
			await signOut(auth);
		}
		return null;
	}
	const { user } = await signInWithEmailAndPassword(auth, email, password);
	return {
		uid: user.uid,
		token: () => user.getIdToken(),
		logout: () => signOut(auth),
	};
}
export async function request<T>(
	session: Session,
	path: string,
	body?: unknown,
) {
	const token = await session.token();
	const r = await fetch(path, {
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		},
		...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
	});
	const data = await r.json();
	if (!r.ok) throw Error((data as { error?: string }).error || "retry");
	return data as T;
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
				const order = Math.max(Date.now(), (existing.at(-1)?.order ?? 0) + 1);
				await db.pending.add({ id: crypto.randomUUID(), key, command, order });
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
