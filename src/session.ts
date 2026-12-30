import { staffAddress, staffSuffix } from "./staffLogin";
import { bundled, stagingURL } from "./native";
export type Session = {
	uid: string;
	staff?: boolean;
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
	email = email.trim().toLowerCase();
	const staff = !email.includes("@");
	if (email.endsWith(staffSuffix) || (staff && register)) throw Error("signin");
	if (staff) email = staffAddress(email);
	const { initializeApp, getApps } = await import("@firebase/app");
	const {
		getAuth,
		signInWithEmailAndPassword,
		createUserWithEmailAndPassword,
		sendEmailVerification,
		signOut,
		setPersistence,
		browserSessionPersistence,
	} = await import("@firebase/auth");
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
		staff,
		token: () => user.getIdToken(),
		logout: () => signOut(auth),
	};
}
export async function request<T>(
	session: Session,
	path: string,
	body?: unknown,
	expectedRole?: string,
) {
	const token = await session.token();
	const url = bundled
		? stagingURL(import.meta.env.VITE_FACTORY_API_ORIGIN, path)
		: path;
	const r = await fetch(url, {
		redirect: "error",
		headers: {
			...(expectedRole ? { "X-Factory-Role": expectedRole } : {}),
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		},
		...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
	});
	const data = await r.json();
	if (!r.ok) throw Error((data as { error?: string }).error || "retry");
	return data as T;
}
