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
						(path !== "/index.html" &&
							response.headers.get("content-type")?.includes("text/html"))
					)
						throw Error("Missing app file");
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
		url.pathname === "/" && request.mode === "navigate"
			? "/index.html"
			: url.pathname;
	if (!files.includes(path)) return;
	event.respondWith(
		(async () => {
			const cache = await caches.open(version);
			return (await cache.match(path)) ?? fetch(request);
		})(),
	);
});
