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
let upgrade = "";
let mismatch = false;
const server = http.createServer((req, res) => {
	if (req.url === "/api/synthetic/bakery")
		return res
			.writeHead(200, {
				"Content-Type": "application/json",
				"Cache-Control": "no-store",
			})
			.end(
				JSON.stringify({
					tenant: "synthetic",
					branch: "bakery",
					industry: "bakery",
					role: "sales",
					today: "2026-01-01",
					lots: [
						{
							lot: "Private-rolls",
							item: "bread",
							unit: "pcs",
							qty: 10000,
							expiry: "2099-01-01",
							raw: false,
							status: "released",
						},
					],
				}),
			);
	if (req.url === "/index.html")
		return res.writeHead(307, { Location: "/" }).end();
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
	if (upgrade && path === "/sw.js")
		return res.end(
			readFileSync("dist/sw.js", "utf8").replace(
				/netvibe-factory-shell-[a-f0-9]+/,
				upgrade,
			),
		);
	if (mismatch && path === "/index.html") return res.end("other version");
	res.end(readFileSync(`dist${path}`));
});
async function run() {
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const url = `http://127.0.0.1:${server.address().port}/`;
	const { mkdtempSync, rmSync } = require("node:fs");
	const profile = mkdtempSync(
		require("node:path").join(require("node:os").tmpdir(), "factory-drill-"),
	);
	const launch = (offline) =>
		chromium.launchPersistentContext(profile, {
			offline,
			viewport: { width: 320, height: 640 },
			executablePath: process.env.CHROME_BIN,
			headless: true,
			args: process.env.CHROME_ARGS ? JSON.parse(process.env.CHROME_ARGS) : [],
		});
	let context;
	try {
		context = await launch(false);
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
		assert(cached.includes("/"));
		assert(cached.some((p) => p.includes("Workspace-")));
		assert(!cached.some((p) => p.startsWith("/api")));
		// Seed only the encrypted device slot via the real enrollment module.
		const fixture = require("esbuild").buildSync({
			entryPoints: ["src/device.ts"],
			write: false,
			bundle: true,
			format: "iife",
			globalName: "fixture",
			define: { "import.meta.env": "{}" },
		});
		await page.addScriptTag({ content: fixture.outputFiles[0].text });
		const verify = () => page.evaluate(() => window.fixture.checkShell());
		assert.equal(await verify(), true);
		await page.evaluate(async () => {
			const cache = await caches.open((await caches.keys())[0]);
			await cache.delete("/");
		});
		mismatch = true;
		assert.equal(await verify(), false);
		mismatch = false;
		assert.equal(await verify(), true);
		console.log("Offline file repair and mixed-version rejection passed");
		await page.evaluate(() =>
			window.fixture.enroll(
				{ uid: "clerk", token: async () => "test" },
				{
					tenant: "synthetic",
					branch: "bakery",
					industry: "bakery",
					role: "sales",
				},
				"test only password",
			),
		);
		await page.getByRole("button", { name: "አማርኛ" }).click();
		await page.getByText("በiPhone ወይም iPad ላይ ይጫኑ").click();
		await page.getByText(/በSafari/).waitFor();
		assert(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		);
		await page.close();
		await context.setOffline(true);
		server.close();
		server.closeAllConnections();
		let second = await context.newPage();
		second.setDefaultTimeout(7000);
		const response = await second.goto(url);
		assert(response.fromServiceWorker());
		await second.getByRole("button", { name: "English" }).click();
		await second.getByText("Install on iPhone or iPad").click();
		await second.getByText(/In Safari/).waitFor();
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
		const click = (name) =>
			second.getByRole("button", { name, exact: true }).click();
		const fill = (name, v) => second.locator(`input[name="${name}"]`).fill(v);
		const openCopy = async () => {
			await click("Open offline");
			await fill("unlock", "test only password");
			await click("Unlock branch");
			await second
				.getByText(/Private-rolls/)
				.first()
				.waitFor();
			assert.equal(await second.getByText("Approve batch").count(), 0);
		};
		await openCopy();
		await click("Record sale");
		await fill("customer", "Market");
		await fill("qty", "4");
		await fill("cents", "50");
		// Simulate a full disk at the encrypted write, after stock validation.
		await second.evaluate(() => {
			const original = IDBObjectStore.prototype.put;
			IDBObjectStore.prototype.put = function (...args) {
				if (this.name === "slot") {
					IDBObjectStore.prototype.put = original;
					throw new DOMException(
						"Synthetic storage pressure",
						"QuotaExceededError",
					);
				}
				return original.apply(this, args);
			};
		});
		await click("Save");
		await second.getByText(/Not saved. Free space/).waitFor();
		await second.getByText(/Pending sync · 0/).waitFor();
		assert.equal(
			await second.locator('input[name="customer"]').inputValue(),
			"Market",
		);
		await click("Save");
		await second.getByText(/Pending sync · 1/).waitFor();
		await context.close();
		context = await launch(true);
		second = await context.newPage();
		second.setDefaultTimeout(7000);
		assert((await second.goto(url)).fromServiceWorker());
		await second.getByText(/Reconnect to sign in/).waitFor();
		assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		await openCopy();
		await second
			.getByText(/6 pieces/)
			.first()
			.waitFor();
		await click("Lock and return to sign-in");
		assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		console.log("Private offline unlock, sale, restart and lock passed");
		await context.setOffline(false);
		await second.locator("button[type=submit]:enabled").first().waitFor();
		await new Promise((resolve) =>
			server.listen(Number(new URL(url).port), "127.0.0.1", resolve),
		);
		const update = () =>
			second.evaluate(async () => {
				const reg = await navigator.serviceWorker.ready;
				await reg.update();
				const worker = reg.installing || reg.waiting;
				if (!worker) throw Error("Expected updated worker");
				return new Promise((resolve) => {
					const check = () => {
						if (["installed", "redundant"].includes(worker.state))
							resolve(worker.state);
					};
					worker.addEventListener("statechange", check);
					check();
				});
			});
		upgrade = "netvibe-factory-shell-broken";
		mismatch = true;
		assert.equal(await update(), "redundant");
		assert(!(await second.evaluate(() => caches.keys())).includes(upgrade));
		mismatch = false;
		upgrade = "netvibe-factory-shell-upgraded";
		assert.equal(await update(), "installed");
		await second.goto("about:blank");
		await context.setOffline(true);
		server.close();
		server.closeAllConnections();
		assert((await second.goto(url)).fromServiceWorker());
		await second.waitForFunction(async (name) => {
			const keys = (await caches.keys()).filter((k) =>
				k.startsWith("netvibe-factory-shell-"),
			);
			return keys.length === 1 && keys[0] === name;
		}, upgrade);
		await second.getByText(/Reconnect to sign in/).waitFor();
		assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		await openCopy();
		await second.getByText(/Pending sync · 1/).waitFor();
		await second
			.getByText(/6 pieces/)
			.first()
			.waitFor();
		console.log(
			"Rejected mixed install and retained queued sale across shell upgrade",
		);
		console.log("Offline reopen, language, API isolation and reconnect passed");
	} finally {
		await context?.close();
		rmSync(profile, { recursive: true, force: true });
	}
}
run().finally(() => {
	if (server.listening) server.close();
});
