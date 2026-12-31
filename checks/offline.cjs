const assert = require("node:assert/strict");
const http = require("node:http");
const { readFileSync, existsSync } = require("node:fs");
const mill = process.argv.includes("--mill");
const industry = mill ? "mill" : "bakery";
const persistent = process.argv.includes("--webkit-profile");
let disconnectApi = false;
const useWebKit = persistent || process.argv.includes("--webkit");
const { chromium, webkit } = require("playwright-core");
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
	if (disconnectApi && req.url.startsWith("/api/")) return req.socket.destroy();
	if (req.url === "/api/synthetic/" + industry)
		return res
			.writeHead(200, {
				"Content-Type": "application/json",
				"Cache-Control": "no-store",
			})
			.end(
				JSON.stringify({
					tenant: "synthetic",
					branch: industry,
					industry,
					role: "sales",
					today: "2026-01-01",
					packOptions: mill
						? [
								{
									action: "pack",
									packName: "Bag",
									size: 2000,
									product: "flour",
								},
							]
						: [],
					lots: [
						{
							lot: "Private-rolls",
							item: mill ? "flour" : "bread",
							unit: mill ? "kg" : "pcs",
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
	const engine = useWebKit && !persistent ? await webkit.launch() : null;
	const launch = (offline) =>
		persistent
			? webkit.launchPersistentContext(profile, {
					viewport: { width: 320, height: 640 },
					isMobile: true,
					hasTouch: true,
				})
			: useWebKit
				? engine.newContext({
						offline,
						viewport: { width: 320, height: 640 },
						isMobile: true,
						hasTouch: true,
					})
				: chromium.launchPersistentContext(profile, {
						offline,
						viewport: { width: 320, height: 640 },
						executablePath: process.env.CHROME_BIN,
						headless: true,
						args: process.env.CHROME_ARGS
							? JSON.parse(process.env.CHROME_ARGS)
							: [],
					});
	let context;
	try {
		context = await launch(false);
		const restricted = await context.newPage();
		await restricted.addInitScript(() => {
			Object.defineProperty(window, "localStorage", {
				get() {
					throw new DOMException("Storage blocked", "SecurityError");
				},
			});
			Object.defineProperty(navigator, "standalone", { value: true });
		});
		restricted.on("pageerror", (error) => console.error(error.message));
		context.on("requestfailed", (req) =>
			console.log(
				"Request failed",
				new URL(req.url()).pathname,
				req.failure()?.errorText,
			),
		);
		await restricted.goto(url);
		await restricted
			.getByRole("button", { name: "አማርኛ" })
			.click({ timeout: 10000 });
		await restricted.getByRole("button", { name: "English" }).waitFor();
		assert.equal(await restricted.getByText(/iPhone/).count(), 0);
		// Let installation finish before removing the first client. Closing it
		// mid-install can leave the next navigation outside the worker's scope.
		if (!persistent)
			await restricted.waitForFunction(
				() => !!navigator.serviceWorker.controller,
				null,
				{ timeout: 30000 },
			);
		await restricted.close();
  if(mill&&!persistent)await require("./millClose.cjs")(context,url);
		const page = await context.newPage();
		await page.goto(url);
		if (!persistent) {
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
		}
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
		if (!persistent) {
			const verify = () => page.evaluate(() => window.fixture.checkShell());
			assert.equal(await verify(), true);
			await page.evaluate(async () => {
				const cache = await caches.open((await caches.keys())[0]);
				await cache.delete("/");
			});
			mismatch = true;
			assert.equal(await verify(), false);
			await page.evaluate(async () => {
				const cache = await caches.open((await caches.keys())[0]);
				await cache.put("/", new Response("damaged"));
			});
			assert.equal(await verify(), false);
			mismatch = false;
			assert.equal(await verify(), true);
			assert.equal(
				await page.evaluate(async () => {
					const cache = await caches.open((await caches.keys())[0]);
					return (await (await cache.match("/")).text()).includes("<html");
				}),
				true,
			);
			console.log("Offline file repair and mixed-version rejection passed");
		}
		await page.evaluate(
			(industry) =>
				window.fixture.enroll(
					{ uid: "clerk", token: async () => "test" },
					{
						tenant: "synthetic",
						branch: industry,
						industry,
						role: "sales",
					},
					"test only password",
				),
			industry,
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
		// WebKit automation can block navigation before service worker dispatch.
		// Stop the server for both engines and additionally simulate airplane mode in Chromium.
		if (!useWebKit) await context.setOffline(true);
		if (persistent) {
			disconnectApi = true;
			await context.close();
			context = await launch(false);
		} else {
			server.close();
			server.closeAllConnections();
		}
		let second = await context.newPage();
		second.setDefaultTimeout(7000);
		const response = await second.goto(url);
		if (!useWebKit) assert(response.fromServiceWorker());
		if (!persistent)
			assert(await second.evaluate(() => !!navigator.serviceWorker.controller));
		await second.getByRole("button", { name: "English" }).click();
		await second.getByText("Install on iPhone or iPad").click();
		await second.getByText(/In Safari/).waitFor();
		if (!useWebKit) await second.getByText(/Reconnect to sign in/).waitFor();
		if (!useWebKit)
			assert(
				await second.getByRole("button", { name: "Sign in" }).isDisabled(),
			);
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
				.filter({ visible: true })
				.first()
				.waitFor();
			assert.equal(await second.getByText("Approve batch").count(), 0);
		};
		const assertLocked = async () => {
			assert.equal(await second.locator(".sale-slip, .print-sale, body.printing-sale").count(), 0);
			assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		};
		const receiptText = async (later = false) => {
			const slip = second.locator("#root .sale-slip");
			await slip.getByText(/unconfirmed sale/).waitFor();
			const content = await slip.textContent();
			for (const value of [later ? "Valley" : "Market", "Private-rolls", "2 × Bag",
				later ? "Total · 65.00" : "Total · 50.00",
				later ? "Paid at sale · 40.00" : "Paid at sale · 20.00",
				later ? "Balance at sale · 25.00" : "Balance at sale · 30.00", "Internal copy only"])
				assert(content.includes(value), "Missing receipt detail: " + value);
			assert(!content.includes(later ? "Market" : "Valley"));
			assert.equal(await second.locator(".print-sale .sale-slip").textContent(), content);
			return content;
		};
		let savedReceipt, laterReceipt;
		const pendingCount = mill ? /Pending sync · 2/ : /Pending sync · 1/;
		await openCopy();
		await click("Record sale");
		for (const name of ["Home", "Back"]) {
			const button = second.getByRole("button", { name, exact: true });
			const box = await button.boundingBox();
			assert(
				box &&
					box.y >= 0 &&
					box.y + box.height <= 640 &&
					box.x >= 0 &&
					box.x + box.width <= 320,
			);
		}
		await click("Back");
		await click("Record sale");
		await fill("customer", "Market");
		if (mill) {
			await second.getByLabel("Sell by").selectOption("Bag");
			await fill("packs", "2");
		} else await fill("qty", "4");
		await fill("cents", "50");
		if (mill) {
			await second
				.getByRole("combobox", { name: "Payment", exact: true })
				.selectOption("partial");
			await fill("paidCents", "20");
		}
		// Simulate a full disk at the encrypted write, after stock validation.
		await require("./storage.cjs")(second);
		await click("Save & Return");
		await second.getByText(/Not saved. Free space/).waitFor();
		await second.getByText(/Pending sync · 0/).waitFor();
		assert.equal(
			await second.locator('input[name="customer"]').inputValue(),
			"Market",
		);
		await click("Save & Add Another");
		if (mill) {
			const slip = second.locator("#root .sale-slip");
			await slip
				.getByText(/Balance at sale · 30.00/)
				.waitFor({ timeout: 5000 });
			savedReceipt = await receiptText();
			await click("Next sale");
		}

		await second.waitForFunction(
			() => document.querySelector('input[name="customer"]')?.value === "",
		);
		if (mill) {
			// Reuse the form before locking. A second payment must never edit the first.
			await fill("customer", "Valley");
			await second.getByLabel("Sell by").selectOption("Bag");
			await fill("packs", "2");
			await fill("cents", "65");
			await second.getByRole("combobox", { name: "Payment", exact: true }).selectOption("partial");
			await fill("paidCents", "40");
			await click("Save & Add Another");
			laterReceipt = await receiptText(true);
			await click("Next sale");
		}
		await click("Home");
		await second.getByText(pendingCount).waitFor();
		if (useWebKit && !persistent) {
			await second.close();
		} else {
			await context.close();
			context = await launch(true);
		}
		second = await context.newPage();
		second.setDefaultTimeout(7000);
		const reopened = await second.goto(url);
		if (!useWebKit) assert(reopened.fromServiceWorker());
		if (!useWebKit) await second.getByText(/Reconnect to sign in/).waitFor();
		assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		if (mill) {
			await click("Open offline");
			await fill("unlock", "wrong synthetic password");
			await click("Unlock branch");
			await second.locator("form:has(input[name=unlock]) [role=alert]").filter({hasText:/\S/}).waitFor();
			assert.equal(await second.locator("input[name=unlock]").inputValue(), "");
			await assertLocked();
			await click("Back to sign-in");
		}
		await openCopy();
		await second
			.getByText(mill ? /2 kg/ : /6 pieces/)
			.filter({ visible: true })
			.first()
			.waitFor();
		await second.getByText(pendingCount).waitFor();
		if (mill) {
			await second.getByText(/Sales awaiting sync/).click();
			await second.getByRole("button", { name: /Valley/ }).waitFor();
			await second.getByRole("button", { name: /Market/ }).click();
			await second
				.locator("#root .sale-slip")
				.getByText(/unconfirmed sale/)
				.waitFor();
			await second
				.locator("#root .sale-slip")
				.getByText(/2 × Bag/)
				.waitFor();
			assert.equal(await receiptText(), savedReceipt);
		}
		await second.evaluate(() => window.dispatchEvent(new Event("pagehide")));
		const password = second.locator('input[name="unlock"]');
		await password.waitFor();
		await assertLocked();
		assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		await fill("unlock", "test only password");
		// Leave during password derivation, before the asynchronous unlock can resolve.
		await password.evaluate((input) => {
			input.form.requestSubmit();
			window.dispatchEvent(new Event("pagehide"));
		});
		await second
			.getByRole("button", { name: "Unlock branch", disabled: false })
			.waitFor();
		assert.equal(await password.inputValue(), "");
		assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		await fill("unlock", "test only password");
		await click("Unlock branch");
		await second.getByText(pendingCount).waitFor();
		await click("Lock and return to sign-in");
		assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		if (useWebKit) {
			console.log(
				persistent
					? "WebKit encrypted sale survived process restart with static files online and API disconnected"
					: "WebKit offline page reopen, encrypted sale and lock passed in one context",
			);
			return;
		}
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
		if (!useWebKit) await second.getByText(/Reconnect to sign in/).waitFor();
		assert.equal(await second.getByText(/Private-rolls/).count(), 0);
		await openCopy();
		await second.getByText(pendingCount).waitFor();
		await second
			.getByText(mill ? /2 kg/ : /6 pieces/)
			.filter({ visible: true })
			.first()
			.waitFor();
		if (mill) {
			await second.getByText(/Sales awaiting sync/).click();
			await second.getByRole("button", { name: /Market/ }).waitFor();
			await second.getByRole("button", { name: /Valley/ }).click();
			assert.equal(await receiptText(true), laterReceipt);
			await second.evaluate(() => window.dispatchEvent(new Event("pagehide")));
			await second.locator('input[name="unlock"]').waitFor();
			await assertLocked();
		}
		console.log(
			"Rejected mixed install and retained queued sale across shell upgrade",
		);
		console.log("Offline reopen, language, API isolation and reconnect passed");
	} finally {
		await context?.close();
		await engine?.close();
		rmSync(profile, { recursive: true, force: true });
	}
}
run().finally(() => {
	if (server.listening) server.close();
});
