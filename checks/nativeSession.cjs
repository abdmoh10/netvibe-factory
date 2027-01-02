const assert = require("node:assert/strict");
const { local } = require("../tests/local.ts");

// Exercise the production client with synthetic identity responses and an in-memory API.
module.exports = async function session(page, origin, hideAsset, restart) {
	const { DatabaseSync } = require("node:sqlite");
	const db = new DatabaseSync(":memory:");
	try {
		const { staffAddress } = require("../src/staffLogin.ts");
		const username = "mill-sales";
		const staff = {uid:"test-sales",email:staffAddress(username)};
		const invitation = crypto.randomUUID();
		const api = local(db, staff);
		db.prepare("INSERT INTO invitations VALUES (?,'demo','mill',?,'sales',?,NULL)")
			.run(invitation,staff.email,Date.now()+60000);
		db.prepare("UPDATE invitations SET accepted=? WHERE id=?").run(staff.uid,invitation);
		const { demoMill, demoSite } = require("../src/demoMill.ts");
		const { ledger } = require("../src/ledger.ts");
		const prior = (await demoMill(false)).at(-1).snapshot.events;
		// Seed the completed demo in an earlier month so today's offline expense
		// must stay outside the closing balances.
		const insert = db.prepare("INSERT INTO journal VALUES ('demo','mill',?,?,?,?,?)");
		for (const [i, event] of prior.entries())
			insert.run(i + 1, event.id, event.actor, "2025-12-29T08:00:00.000Z", JSON.stringify(event.command));
		// Give this synthetic owner exactly one branch, independent of sort order.
		db.exec("INSERT INTO members VALUES ('mill-owner','demo','mill','owner')");
		let uid = "mill-owner",
			email = "mill-owner@example.org";
		const password = "synthetic passphrase";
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
					emailVerified: uid !== staff.uid,
					providerUserInfo: [],
				};
				if (url.pathname === "/v1/accounts:signInWithPassword") {
					assert.equal(req.postDataJSON().email, email);
					return route.fulfill({
						headers,
						json: {
							...profile,
							idToken: uid,
							refreshToken: "synthetic-only",
							expiresIn: "3600",
						},
					});
				}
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
				assert.equal(db.prepare("SELECT id FROM journal WHERE tenant='demo' AND branch='mill' ORDER BY seq DESC LIMIT 1").get().id, writes[0].id);
				return route.abort("failed");
			}
			if (req.method() === "POST" && writes.at(-1).command.action === "closePeriod") {
				assert(res.ok, "Month close rejected by local API");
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
		const summary = name => page.locator("summary").filter({hasText:name});
		await summary("General ledger").click();
		await page.getByRole("button", {name:/Next month to close/}).click();
		await summary("Close accounting period").click();
		const close = page.getByRole("button", {name:/Close accounting period.*2025-12-31/});
		const warning = page.getByText(/Sync this branch on this device/);
		await warning.waitFor();
		assert(await close.isDisabled());
		await click("Sync and renew");
		await page.getByText(/Sync not confirmed/).waitFor();
		assert(await close.isDisabled());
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
		const rows = db.prepare("SELECT * FROM journal WHERE seq > ?").all(prior.length);
		assert.equal(rows.length, 1);
		assert.equal(rows[0].actor, uid);
		assert.equal(rows[0].branch, "mill");
		assert.equal(rows[0].id, writes[0].id);
		await warning.waitFor({state:"hidden"});
		page.once("dialog", dialog => dialog.accept());
		await close.click();
		await page.getByText(/Closed through.*2025-12-31/).first().waitFor();
		assert.equal(writes.length, 3);
		const events = db.prepare("SELECT * FROM journal ORDER BY seq").all()
			.map(row => ({...row,command:JSON.parse(row.payload)}));
		assert.equal(events.length, prior.length + 2);
		assert.deepEqual(events.at(-1).command, {action:"closePeriod",through:"2025-12-31",entries:prior.length+1});
		const report = ledger({...demoSite,tenant:"demo",branch:"mill"},events,"2025-12-01","2025-12-31");
		assert.equal(report.debits, report.credits);
		assert.deepEqual([report.result,report.assets,report.liabilities,report.closingEquity],
			[2700,28900,6200,22700]);
		console.log("Pending shift blocked close. Lost close response recovered once and 289 = 62 + 227 ETB");
		await summary("Financial report access").click();
		await click("Show staff");
		page.once("dialog",dialog=>dialog.accept());
		await click("Allow reports");
		await page.getByText(/Report access granted/).waitFor();
		const grant = writes.at(-1);
		assert.equal(grant.command.invitation,invitation);
		await click("Sign out");
		await page.locator('input[name="email"]').waitFor();
		uid=staff.uid;
		email=staff.email;
		await fill("email",username);
		await fill("password",password);
		await click("Sign in");
		const monthly=summary("Monthly financial report");
		await monthly.click();
		assert.equal(await summary("General ledger").count(),0);
		assert.equal(await summary("Financial report access").count(),0);
		const panel=monthly.locator("..");
		await panel.locator('input[type="month"]').fill("2025-12");
		await click("View report");
		const profit=panel.getByText(/Profit or loss.*27\.00/).first();
		await profit.waitFor();
		await panel.getByText(/Assets.*289\.00/).waitFor();
		assert(!/Demo buyer|Energy-1|Staging delivery/.test(await panel.textContent()));
		await page.evaluate(()=>window.dispatchEvent(new Event("offline")));
		await profit.waitFor({state:"detached"});
		await click("View report");
		await profit.waitFor();
		const revoke = await api.request("/api/demo/mill",{
			method:"POST",headers:{Authorization:"Bearer mill-owner","Content-Type":"application/json"},
			body:JSON.stringify({id:crypto.randomUUID(),command:{...grant.command,enabled:false,previous:grant.id}}),
		});
		assert(revoke.ok);
		await click("View report");
		await panel.getByText(/Check access and reload/).waitFor();
		assert.equal(await profit.count(),0);
		await click("Refresh");
		await monthly.waitFor({state:"detached"});
		assert.equal(writes.length,4,"Staff report viewing must not post entries");
		console.log("Owner grant, username-only staff sign-in, aggregate report and revocation passed");
		assert.deepEqual(unexpected, []);
		console.log(
			"Mill offline restart and lost acknowledgement retry passed with one journal entry",
		);
	} finally {
		db.close();
	}
};
