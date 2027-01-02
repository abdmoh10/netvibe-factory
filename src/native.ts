import { nativeTarget } from "./nativeTarget";
export const bundled = import.meta.env?.MODE === "factory-native";
export function stagingURL(origin: string, path: string) {
	if (
		!nativeTarget(origin, import.meta.env?.VITE_FIREBASE_APP_ID, import.meta.env?.VITE_FIREBASE_API_KEY) ||
		!/^\/api(?:\/|\?|$)/.test(path)
	)
		throw Error("Invalid Factory staging URL");
	const url = new URL(path, origin);
	if (url.origin !== origin || !/^\/api(?:\/|$)/.test(url.pathname))
		throw Error("Invalid Factory API path");
	return url.href;
}
async function digest(bytes: ArrayBuffer) {
	const hash = await crypto.subtle.digest("SHA-256", bytes);
	return btoa(String.fromCharCode(...new Uint8Array(hash)));
}
export async function checkBundle() {
	try {
		const manifest = await fetch("/factory-files.json");
		if (!manifest.ok) return false;
		const pin = document.querySelector<HTMLMetaElement>('meta[name="factory-files"]')?.content;
		const bytes = await manifest.arrayBuffer();
		if (!pin || (await digest(bytes)) !== pin) return false;
		const files: Record<string, string> = JSON.parse(new TextDecoder().decode(bytes));
		for (const [path, expected] of Object.entries(files)) {
			if (!/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/.test(path)) return false;
			const file = await fetch(path);
			if (!file.ok) return false;
			if ((await digest(await file.arrayBuffer())) !== expected)
				return false;
		}
		return true;
	} catch {
		return false;
	}
}
