export const bundled = import.meta.env?.MODE === "factory-native";
export function stagingURL(origin: string, path: string) {
	if (
		!/^https:\/\/netvibefactory-staging\.[a-z0-9-]+\.workers\.dev$/.test(
			origin,
		) ||
		!/^\/api(?:\/|\?|$)/.test(path)
	)
		throw Error("Invalid Factory staging URL");
	const url = new URL(path, origin);
	if (url.origin !== origin || !/^\/api(?:\/|$)/.test(url.pathname))
		throw Error("Invalid Factory API path");
	return url.href;
}
export async function checkBundle() {
	try {
		const manifest = await fetch("/factory-files.json");
		if (!manifest.ok) return false;
		const files: Record<string, string> = await manifest.json();
		if (!Object.keys(files).some((path) => path.endsWith(".js"))) return false;
		for (const [path, expected] of Object.entries(files)) {
			if (!/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/.test(path)) return false;
			const file = await fetch(path);
			if (!file.ok) return false;
			const hash = await crypto.subtle.digest(
				"SHA-256",
				await file.arrayBuffer(),
			);
			if (btoa(String.fromCharCode(...new Uint8Array(hash))) !== expected)
				return false;
		}
		return true;
	} catch {
		return false;
	}
}
