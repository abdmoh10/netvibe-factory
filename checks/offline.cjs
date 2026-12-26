const assert = require("node:assert/strict");
const http = require("node:http");
const { readFileSync, existsSync } = require("node:fs");
const { chromium } = require("playwright-core");
const types = {
	html: "text/html",
	js: "text/javascript",
	css: "text/css",
	png: "image/png",
	webmanifest: "application/manifest+json",
};
const server = http.createServer((req, res) => {
	const path = req.url === "/" ? "/index.html" : req.url;
	if (path === "/api/probe")
		return res
			.writeHead(200, { "Cache-Control": "no-store" })
			.end("synthetic-private");
	if (
		!/^\/[\w./-]+$/.test(path) ||
		path.includes("..") ||
		!existsSync(`dist${path}`)
	)
		return res.writeHead(404).end();
	res.writeHead(200, {
		"Content-Type": types[path.split(".").pop()],
		"Cache-Control": "no-store",
	});
	res.end(readFileSync(`dist${path}`));
});
async function run() {
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const url = `http://127.0.0.1:${server.address().port}/`;
	const browser = await chromium.launch({
		executablePath: process.env.CHROME_BIN,
		headless: true,
		args: process.env.CHROME_ARGS ? JSON.parse(process.env.CHROME_ARGS) : [],
	});
	try {
		const context = await browser.newContext({
			viewport: { width: 320, height: 640 },
		});
		const page = await context.newPage();
		await page.goto(url);
		await page.waitForFunction(
			() => !!navigator.serviceWorker.controller,
			null,
			{ timeout: 10000 },
		);
		const cached = await page.evaluate(async () => {
			await fetch("/api/probe", {
				headers: { Authorization: "Bearer synthetic" },
			});
			const keys = await caches.keys();
			const entries = await (await caches.open(keys[0])).keys();
			return entries.map((req) => new URL(req.url).pathname);
		});
		assert(cached.includes("/index.html"));
		assert(cached.some((p) => p.includes("Workspace-")));
		assert(!cached.some((p) => p.startsWith("/api")));
		await page.getByRole("button", { name: "አማርኛ" }).click();
		await page.close();
		await context.setOffline(true);
		server.close();
		server.closeAllConnections();
		const second = await context.newPage();
		second.setDefaultTimeout(7000);
		const response = await second.goto(url);
		assert(response.fromServiceWorker());
		await second.getByRole("button", { name: "English" }).click();
		await second.getByText(/Reconnect to sign in/).waitFor();
		assert(await second.getByRole("button", { name: "Sign in" }).isDisabled());
		assert(
			await second.evaluate(() =>
				fetch("/api/probe").then(
					() => false,
					() => true,
				),
			),
		);
		assert(
			await second.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		);
		await context.setOffline(false);
		await second.locator("button[type=submit]:enabled").first().waitFor();
		console.log("Offline reopen, language, API isolation and reconnect passed");
	} finally {
		await browser.close();
	}
}
run().finally(() => {
	if (server.listening) server.close();
});
