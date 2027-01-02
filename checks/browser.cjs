const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");

const { chromium: engine } = require("playwright-core");
(async () => {
	const server = spawn(
		process.execPath,
		[
			"node_modules/vite/bin/vite.js",
			"--host",
			"127.0.0.1",
			"--port",
			"5187",
			"--strictPort",
		],
		{ stdio: ["ignore", "pipe", "inherit"] },
	);
	try {
		await new Promise((resolve, reject) => {
			server.once("exit", () => reject(Error("Test server unavailable")));
			server.stdout.on("data", (data) => {
				if (String(data).includes("5187")) resolve();
			});
		});
		const b = await engine.launch({
			executablePath: process.env.CHROME_BIN,
			headless: true,
			args: process.env.CHROME_ARGS ? JSON.parse(process.env.CHROME_ARGS) : [],
		});
		try {
			const p = await b.newPage({ viewport: { width: 360, height: 780 } });
			p.setDefaultTimeout(8000);
			p.on("pageerror", (err) => console.log(err));
			p.on("response", (r) => {
				if (r.status() >= 400) console.log(r.status(), r.url());
			});
			const click = (name) =>
				p.getByRole("button", { name, exact: true }).click();
			const input = (key, val) => p.locator(`input[name=${key}]`).fill(val);
			const login = async (role) => {
				await p.locator("select[name=role]").selectOption(role);
				await click("Sign in");
				await p.getByText("Sign out").waitFor();
			};
			const details = (name) =>
				p.locator("summary").filter({ hasText: name }).click();
			const check = async (name) => {
				if (
					await p.evaluate(
						() => document.documentElement.scrollWidth > innerWidth,
					)
				)
					throw Error(`overflow ${name}`);
				console.log(name, "ok");
			};
			try {
				await p.goto("http://127.0.0.1:5187/");
				await login("newowner");
				await input("company", "Test Factory");
				await input("location", "East");
				await click("Create factory");
				await details("Staff and branches");
				await input("email", "newstaff@example.org");
				await click("Invite staff");
				await p.getByText("Remove access").waitFor();
				await check("invited");
				await input("location", "West");
				await click("Add branch");
				await p
					.locator("option")
					.filter({ hasText: "West" })
					.first()
					.waitFor({ state: "attached" });
				await details("Subscriptions");
				await input("reference", "ABC");
				await click("Report subscription payment");
				await p.getByText("Test Factory · Pending").waitFor();
				await check("billing");
				await click("Sign out");
				await login("newstaff");
				await click("Accept invitation");
				await p.getByText("Receive stock").waitFor();
				await check("staff");
				await click("አማርኛ");
				await check("Amharic");
				await click("English");
				await click("Sign out");
				await login("reviewer");
				await details("Subscriptions");
				p.on("dialog", (d) => d.accept());
				await click("Approve");
				await p
					.getByText("Test Factory · Pending")
					.waitFor({ state: "detached" });
				await check("review");
				await click("Sign out");
				await login("owner");
				await click("Receive stock");
				await input("supplier", "Mill");
				await input("lot", "F");
				await input("qty", "5");
				await input("expiry", "2099-01-01");
				await input("cents", "20");
				await click("Save & Return");
				const approve = async () => {
					await click("Approve batch");
					await input("record", "checked");
					await click("Save & Return");
				};
				await approve();
				await click("Record production");
				await input("used", "2");
				await input("qty", "10");
				await input("lot", "Bread1");
				await input("expiry", "2099-01-01");
				await click("Save & Return");
				await approve();
				await p
					.locator("nav button:enabled")
					.filter({ hasText: "Record sale" })
					.waitFor();
				await p.context().setOffline(true);
				for (const customer of ["Shop1", "Shop2"]) {
					await click("Record sale");
					await input("customer", customer);
					await input("qty", "3");
					await input("cents", "10");
					await click("Save & Return");
					await p.getByText(customer, { exact: false }).first().waitFor();
				}
				await p.getByText("4 pieces", { exact: false }).first().waitFor();
				// Simulate a reachable network with an unavailable write endpoint.
				const attempts = [];
				const blockWrites = async (route) => {
					const req = route.request();
					if (req.method() !== "POST") return route.continue();
					attempts.push(req.postDataJSON().id);
					await route.abort();
				};
				await p.route("**/api/**", blockWrites);
				const waitForRetry = async (trigger) => {
					const failed = p.waitForEvent(
						"requestfailed",
						(req) => req.method() === "POST",
					);
					await trigger();
					await failed;
					await p
						.locator("button:enabled")
						.filter({ hasText: "Retry sync" })
						.waitFor();
				};
				await waitForRetry(() => p.context().setOffline(false));
				await waitForRetry(() =>
					p.evaluate(() =>
						document.dispatchEvent(new Event("visibilitychange")),
					),
				);
				assert.equal(attempts.length, 2);
				assert(attempts[0] && attempts[0] === attempts[1]);
				await p.unroute("**/api/**", blockWrites);
				await p.reload();
				await login("owner");
				await p
					.getByRole("button", { name: "Refresh", exact: true })
					.first()
					.waitFor();
				await p.getByText("Retry sync").waitFor({ state: "detached" });
				await p.getByText("4 pieces", { exact: false }).first().waitFor();
				await check("two disconnected sales reconciled");
				await details("Import previous records");
				const upload = p.locator('input[accept*=".csv"]');
				const csv =
					"date,type,reference,details,etb\n2024-04-01,report,APR-24,April records,100.25";
				await upload.setInputFiles({
					name: "history.csv",
					mimeType: "text/csv",
					buffer: Buffer.from(csv),
				});
				await p.getByText("Review before saving", { exact: false }).waitFor();
				await click("Confirm import");
				await p.getByText("Records saved", { exact: false }).waitFor();
				await details("Previous records and reports");
				await p.getByText("APR-24", { exact: true }).first().waitFor();
				await check("CSV preview and save");
				await click("Add past record");
				await p.locator("select[name=kind]").selectOption("pastReport");
				await input("recordDate", "2024-05-01");
				await input("documentRef", "MAY-24");
				await p.locator("textarea[name=details]").fill("May sample");
				const image = require("node:fs").readFileSync("dist/factory-180.png");
				await p.locator("input[name=attachment]").setInputFiles({
					name: "sample.png",
					mimeType: "image/png",
					buffer: image,
				});
				await click("Save & Return");
				const originalDownload = p.waitForEvent("download");
				await p.getByRole("button", { name: /Download original/ }).click();
				const original = await originalDownload;
				if (
					!image.equals(require("node:fs").readFileSync(await original.path()))
				)
					throw Error("Wrong report bytes");
				await check("private original round trip");
				await details("Back up this branch");
				const password = "synthetic mobile test only";
				await input("password", password);
				await input("repeat", password);
				const download = p.waitForEvent("download");
				await click("Download encrypted backup");
				const file = await download;
				await details("Check a backup");
				await p.locator("input[name=copy]").setInputFiles(await file.path());
				await input("secret", password);
				await click("Verify file");
				await p
					.getByText("Matches the loaded journal.", { exact: false })
					.waitFor();
				await check("encrypted download and local verification");
				await details("Offline access");
				await input("deviceSecret", password);
				await input("deviceRepeat", password);
				await p.evaluate(() => {
					navigator.storage.persisted = async () => false;
				});
				await click("Prepare this device");
				await p.getByText(/Encrypted branch saved/).waitFor();
				// Exercise both browser decisions without requesting a real permission.
				await p.evaluate(() => {
					navigator.storage.persist = async () => false;
				});
				await click("Request persistent storage");
				await p.getByText(/storage was not confirmed/).waitFor();
				await p.evaluate(() => {
					navigator.storage.persist = async () => true;
				});
				await click("Request persistent storage");
				await p.getByText(/Persistent storage enabled/).waitFor();
				await click("Sign out");
				await click("Open offline");
				await input("unlock", password);
				await click("Unlock branch");
				await click("Add expense");
				await input("note", "Offline transport");
				await input("cents", "10");
				await click("Save & Return");
				await p.getByText(/Pending sync · 1/).waitFor();
				await click("Lock and return to sign-in");
				await login("owner");
				await details("Offline access");
				await input("deviceSecret", password);
				// Commit the expense on the synthetic server, then lose only its response.
				const sent = [];
				const interrupt = async (route) => {
					const req = route.request();
					if (req.method() !== "POST") return route.continue();
					sent.push(req.postDataJSON());
					if (sent.length !== 1) return route.continue();
					const accepted = await route.fetch();
					assert(accepted.ok());
					await route.abort();
				};
				await p.route("**/api/**", interrupt);
				await click("Sync and renew");
				await p.getByText(/Sync not confirmed/).waitFor();
				await p.reload();
				await login("owner");
				await details("Offline access");
				await input("deviceSecret", password);
				await require("./storage.cjs")(p);
				await click("Sync and renew");
				await p.getByText(/Offline copy not renewed/).waitFor();
				await p.reload();
				await login("owner");
				await details("Offline access");
				await input("deviceSecret", password);
				await click("Sync and renew");
				await p.getByText(/Encrypted branch saved/).waitFor();
				await details("Activity and traceability");
				await p
					.getByText(/Offline transport/)
					.first()
					.waitFor();
				await p.unroute("**/api/**", interrupt);
				assert.equal(sent.length, 3);
				assert.deepEqual(sent[1], sent[2]);
				assert(sent[0].id);
				assert.deepEqual(sent[0], sent[1]);
				assert.equal(await p.getByText(/Offline transport/).count(), 1);
				await check(
					"lost expense acknowledgement, restart and authenticated retry",
				);
				await click("Sign out");
				await click("Open offline");
				await input("unlock", password);
				await click("Unlock branch");
				const sell = async (qty, customer) => {
					await click("Record sale");
					await input("customer", customer);
					await input("qty", qty);
					await input("cents", "10");
					await click("Save & Return");
				};
				await sell("3", "Offline shop");
				await p.getByText(/Pending sync · 1/).waitFor();
				await click("Add expense");
				await input("note", "After conflict");
				await input("cents", "2");
				await click("Save & Return");
				await p.getByText(/Pending sync · 2/).waitFor();
				await click("Lock and return to sign-in");
				await login("owner");
				await sell("2", "Other device");
				await p
					.getByText(/2 pieces/)
					.first()
					.waitFor();
				await details("Offline access");
				await input("deviceSecret", password);
				await click("Sync and renew");
				await p.getByText(/Sent for owner review/).waitFor();
				await details("Offline entries to review");
				await p
					.getByText(/Offline shop/)
					.first()
					.waitFor();
				await check("mobile owner conflict details");
				await input("resolution", "Payment returned");
				await click("Close review");
				await p
					.getByText(/Offline entries to review/)
					.waitFor({ state: "detached" });
				await details("Activity and traceability");
				await p
					.getByText(/After conflict/)
					.first()
					.waitFor();
				await p
					.getByText(/Payment returned/)
					.first()
					.waitFor();
				await check("owner review and subsequent expense");
				await details("Daily cash");
				await input("cashDate", "2000-01-01");
				await p.getByText(/Net cash · 0.00 ETB/).waitFor();
				await check("mobile daily cash");
				await p.route("**/api", (route) => route.fulfill({ json: [] }));
				await p.evaluate(() => window.dispatchEvent(new Event("online")));
				await p.getByText("Access denied", { exact: true }).waitFor();
				await click("Open offline");
				await input("unlock", password);
				await click("Unlock branch");
				await p.getByText("Access denied", { exact: true }).waitFor();
				await check("membership removed, session and offline access locked");
			} catch (e) {
				console.log((await p.locator("body").innerText()).slice(0, 750));
				throw e;
			}
		} finally {
			await b.close();
		}
	} finally {
		server.kill();
	}
})();
