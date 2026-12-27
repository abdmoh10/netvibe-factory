async function verifyFile(path, result) {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		await result.arrayBuffer(),
	);
	if (btoa(String.fromCharCode(...new Uint8Array(digest))) !== digests[path])
		throw Error("Different build");
}
// The build prepends version and files. Only these same-origin public assets are cached.
self.addEventListener("install", (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(version);
			try {
				await cache.addAll(
					files.map(
						(path) =>
							new Request(new URL(path, self.location.origin), {
								cache: "reload",
								credentials: "omit",
								redirect: "error",
							}),
					),
				);
				for (const path of files) {
					const response = await cache.match(path);
					if (
						!response ||
						(path !== "/" &&
							response.headers.get("content-type")?.includes("text/html"))
					)
						throw Error("Missing app file");
					await verifyFile(path, response);
				}
			} catch (error) {
				await caches.delete(version);
				throw error;
			}
		})(),
	);
});
self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			const keys = await caches.keys();
			await Promise.all(
				keys
					.filter(
						(k) => k.startsWith("netvibe-factory-shell-") && k !== version,
					)
					.map((k) => caches.delete(k)),
			);
			await self.clients.claim();
		})(),
	);
});
self.addEventListener("fetch", (event) => {
	const request = event.request;
	const url = new URL(request.url);
	if (
		request.method !== "GET" ||
		url.origin !== self.location.origin ||
		url.search ||
		request.headers.has("authorization") ||
		request.headers.has("range")
	)
		return;
	const path =
		url.pathname === "/index.html" && request.mode === "navigate"
			? "/"
			: url.pathname;
	if (!files.includes(path)) return;
	event.respondWith(
		(async () => {
			const cache = await caches.open(version);
			return (await cache.match(path)) ?? fetch(request);
		})(),
	);
});

async function intact(cache, path) {
	const saved = await cache.match(path);
	if (!saved || saved.status !== 200) return false;
	try {
		await verifyFile(path, saved);
		return true;
	} catch {
		return false;
	}
}

// Only repair files from this build. Never mix a newer index with an older bundle.
self.addEventListener("message", (event) => {
	const port = event.ports[0];
	if (!port || event.data !== "factory-check-shell") return;
	event.waitUntil(
		(async () => {
			try {
				const cache = await caches.open(version);
				for (const path of files) {
					if (await intact(cache, path)) continue;
					const result = await fetch(new URL(path, self.location.origin), {
						credentials: "omit",
						redirect: "error",
						cache: "reload",
					});
					if (result.status !== 200) throw Error("Unavailable");
					await verifyFile(path, result.clone());
					await cache.put(path, result);
					// A resolved write alone does not confirm readable storage.
					if (!(await intact(cache, path))) throw Error("Repair unavailable");
				}
				port.postMessage(true);
			} catch {
				port.postMessage(false);
			}
		})(),
	);
});
