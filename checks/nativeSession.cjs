const assert = require("node:assert/strict");
const { local } = require("../tests/local.ts");

// Exercise the production client with synthetic identity responses and an in-memory API.
module.exports = async function session(page, origin, hideAsset, restart) {
	const { DatabaseSync } = require("node:sqlite");
	const db = new DatabaseSync(":memory:");
	try {
		const api = local(db);
		// Give this synthetic owner exactly one branch, independent of sort order.
		db.exec("INSERT INTO members VALUES ('mill-owner','demo','mill','owner')");
		const uid = "mill-owner",
			email = "mill-owner@example.org",
			password = "synthetic passphrase";
		let offline = false;
	 let dropFirstScope = true;
		const unexpected = [];
		const writes = [];
		const apiOrigin = "https://netvibefactory-staging.synthetic.workers.dev";
		const intercept = async (route) => {
			const req = route.request(),
				url = new URL(req.url());
			if (url.protocol + "//" + url.host === origin) return route.fallback();
			if (offline) {
				unexpected.push(url.host);
				return route.abort();
			}
			if (url.origin === "https://identitytoolkit.googleapis.com") {
				const headers = {
					"access-control-allow-origin": origin,
					"access-control-allow-headers":
						req.headers()["access-control-request-headers"] || "*",
					"access-control-allow-methods": "POST",
				};
				if (req.method() === "OPTIONS")
					return route.fulfill({ headers, status: 204 });
				const profile = {
					localId: uid,
					email,
					emailVerified: true,
					providerUserInfo: [],
				};
				if (url.pathname === "/v1/accounts:signInWithPassword")
					return route.fulfill({
						headers,
						json: {
							...profile,
							idToken: uid,
							refreshToken: "synthetic-only",
							expiresIn: "3600",
						},
					});
				if (url.pathname === "/v1/accounts:lookup")
					return route.fulfill({ headers, json: { users: [profile] } });
			}
			if (url.origin !== apiOrigin) {
				unexpected.push(url.host);
				return route.abort();
			}
			const headers = req.headers();
			if (
				req.method() !== "OPTIONS" &&
				headers.authorization !== "Bearer " + uid
			) {
				unexpected.push("unauthenticated");
				return route.abort();
			}
			if(dropFirstScope&&req.method()==="GET"&&url.pathname==="/api"){
	   dropFirstScope=false;
	   return route.abort("failed");
	  }
	  if (req.method() === "POST") writes.push(req.postDataJSON());
			const res = await api.request(url.pathname + url.search, {
				method: req.method(),
				headers,
				body: req.postData() ?? undefined,
			});
			if (req.method() === "POST" && writes.length === 1) {
				// Commit on the server, then lose only the acknowledgement.
				assert.equal(res.ok, true);
				assert.equal(db.prepare("SELECT id FROM journal WHERE tenant='demo' AND branch='mill'").get().id, writes[0].id);
				return route.abort("failed");
			}
			return route.fulfill({
				status: res.status,
				headers: Object.fromEntries(res.headers),
				body: await res.text(),
			});
		};
		await page.route("**/*", intercept);
		page.setDefaultTimeout(10000);
		const click = (name) =>
			page.getByRole("button", { name, exact: true }).click();
		const fill = (name, value) =>
			page.locator('input[name="' + name + '"]').fill(value);
		const signIn = async () => {
			await fill("email", email);
			await fill("password", password);
			await click("Sign in");
			await page.getByText("Offline access", { exact: true }).click();
			await fill("deviceSecret", password);
		};
	 await fill("email",email);
	 await fill("password",password);
	 await click("Sign in");
	 await page.getByText("Check connection and retry.",{exact:true}).waitFor();
	 assert.equal(await page.getByText("Offline access",{exact:true}).count(),0);
	 assert.equal(writes.length,0);
	 console.log("Interrupted sign-in stayed outside the workspace with no writes");
	 await signIn();
	 await fill("deviceRepeat", password);
		if (hideAsset) {
			hideAsset(true);
			await click("Prepare this device");
			await page.getByText(/App files are missing or damaged/).waitFor();
			await click("አማርኛ");
			await click("መሣሪያውን ያዘጋጁ");
			await page.getByText(/የመተግበሪያው ፋይሎች ጎድለዋል/).waitFor();
			assert(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= innerWidth,
				),
			);
			await click("English");
			hideAsset(false);
		}

		await click("Prepare this device");
		await page.getByText(/Encrypted branch saved/).waitFor();
		await click("Sign out");
		offline = true;
		if (restart) {
			page = await restart();
			page.setDefaultTimeout(10000);
			await page.route("**/*", intercept);
			await page.getByRole("button", { name: "Open offline" }).waitFor();
			assert.equal(await page.getByText(/Staging delivery/).count(), 0);
		} else await page.reload();
		await click("Open offline");
		await fill("unlock", password);
		await click("Unlock branch");
		await click("Add expense");
		await fill("note", "Staging delivery");
		await fill("cents", "12");
		await click("Save & Return");
		await page.getByText(/Pending sync · 1/).waitFor();
		if (restart) {
			page = await restart();
			page.setDefaultTimeout(10000);
			await page.route("**/*", intercept);
			await page.getByRole("button", { name: "Open offline" }).waitFor();
			assert.equal(await page.getByText(/Staging delivery/).count(), 0);
		} else await page.reload();
		await click("Open offline");
		await fill("unlock", password);
		await click("Unlock branch");
		await page.getByText(/Pending sync · 1/).waitFor();
		await click("Lock and return to sign-in");
		offline = false;
		await signIn();
		await click("Sync and renew");
		await page.getByText(/Sync not confirmed/).waitFor();
		assert.equal(writes.length, 1);
		await fill("deviceSecret", password);
		if (hideAsset) {
			hideAsset(true);
			await click("Sync and renew");
			await page.getByText(/Sync complete. Update the app/).waitFor();
			hideAsset(false);
			await fill("deviceSecret", password);
		}
		await click("Sync and renew");
		await page.getByText(/Encrypted branch saved/).waitFor();
		await page.getByText("Activity and traceability", { exact: true }).click();
		await page
			.getByText(/Staging delivery/)
			.first()
			.waitFor();
		assert.equal(writes.length, 2);
		assert.deepEqual(writes[1], writes[0]);
		const rows = db.prepare("SELECT * FROM journal").all();
		assert.equal(rows.length, 1);
		assert.equal(rows[0].actor, uid);
		assert.equal(rows[0].branch, "mill");
		assert.equal(rows[0].id, writes[0].id);
		assert.deepEqual(unexpected, []);
		console.log(
			"Mill offline restart and lost acknowledgement retry passed with one journal entry",
		);
	} finally {
		db.close();
	}
};
