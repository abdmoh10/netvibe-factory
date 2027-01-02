import { runInThisContext } from "node:vm";
import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import { buildSync } from "esbuild";
import { JSDOM } from "jsdom";
import { local } from "./local";

test("storekeeper retries a delivery, owner makes bread and sells packs", async () => {
	const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost" });
	const { window } = dom;
	const { document, localStorage, FormData } = window;
	const app = local();
	let drop = true;
	Object.assign(globalThis, {
		HTMLInputElement: window.HTMLInputElement,
		window,
		document,
		localStorage,
		FormData,
		fetch: async (path: string, init: RequestInit) => {
			const res = await app.request(path, init);
			if (init.method === "POST" && drop) {
				drop = false;
				throw Error("offline");
			}
			return res;
		},
	});
	const bundle = buildSync({
		entryPoints: ["src/main.tsx"],
		bundle: true,
		write: false,
		loader: { ".css": "empty" },
		define: { "import.meta.env": '{"DEV":true}' },
		jsx: "automatic",
		format: "iife",
	});
	runInThisContext(bundle.outputFiles[0].text);
	async function click(text: string) {
		for (let i = 0; i < 150; i++) {
			const btn = Array.from(document.querySelectorAll("button")).find(
				(b) => b.textContent === text && !b.disabled,
			);
			if (btn) {
				btn.click();
				return;
			}
			await new Promise((r) => setTimeout(r, 15));
		}
		throw Error(`${text} missing ${document.body.textContent}`);
	}
	await new Promise((r) => setTimeout(r, 100));
	const role = document.querySelector("select");
	assert(role);
	role.value = "store";
	await click("Sign in");
	await click("Receive stock");
	await new Promise((r) => setTimeout(r, 30));
	assert(!document.body.textContent.includes("Record sale"));
	assert(!document.body.textContent.includes("Bakery report"));
	for (const [k, v] of Object.entries({
		supplier: "Farm",
		lot: "F2",
		qty: "20",
		expiry: "2099-01-01",
		cents: "300",
	})) {
		const input = document.querySelector<HTMLInputElement>(`input[name=${k}]`);
		assert(input);
		input.value = v;
	}
	await click("Save & Return");
	await click("Retry sync");
	await click("Receive stock");
	assert.match(document.body.textContent, /20 kg/);
	await click("አማርኛ");
	await click("English");
	const r = await app.request("/api/demo/bakery", {
		headers: { Authorization: "owner" },
	});
	assert.equal(((await r.json()) as { events: unknown[] }).events.length, 1);
	await click("Sign out");
	await click("Sign in");
	await click("Approve batch");
	const pause = () => new Promise((r) => setTimeout(r, 40));
	await pause();
	function fill(name: string, value: string) {
		const input = document.querySelector<HTMLInputElement>(
			`input[name="${name}"]`,
		);
		assert(input);
		Object.getOwnPropertyDescriptor(
			window.HTMLInputElement.prototype,
			"value",
		)?.set?.call(input, value);
		input.dispatchEvent(new window.Event("input", { bubbles: true }));
	}
	fill("record", "OK");
	await click("Save & Return");
	await click("Save a recipe");
	await pause();
	fill("name", "Roll");
	fill("loaves", "10");
	fill("flour", "1");
	await click("Save & Return");
	await click("Record production");
	await pause();
	const presets = document.querySelector("form")?.querySelector("select");
	assert(presets);
	presets.value = "Roll";
	presets.dispatchEvent(new window.Event("change", { bubbles: true }));
	await pause();
	fill("qty", "250");
	await pause();
	assert.match(document.body.textContent, /No approved lot/);
	fill("qty", "5");
	await pause();
	assert.match(document.body.textContent, /Flour · 0.5 kg/);
	fill("lot", "R1");
	fill("expiry", "2099-01-01");
	await click("Save & Return");
	await click("Record production");
	assert.match(document.body.textContent, /19.5 kg/);
	await click("Back");
	await click("Approve batch");
	await pause();
	fill("record", "Pass");
	await click("Save & Return");
	await click("Add pack size");
	await pause();
	fill("packName", "Pair");
	fill("size", "2");
	await click("Save & Return");
	await click("Record sale");
	await pause();
	const unit = document.querySelector("form")?.querySelectorAll("select")[1];
	assert(unit);
	unit.value = "Pair";
	unit.dispatchEvent(new window.Event("change", { bubbles: true }));
	await pause();
	fill("packs", "3");
	await pause();
	assert(document.querySelector("form button[type=submit]:disabled"));
	fill("packs", "2");
	fill("customer", "Shop");
	fill("cents", "40");
	await pause();
	assert.match(document.body.textContent, /Stock to deduct · 4 pieces/);
	await click("Save & Add Another");
	for (
		let n = 0;
		n < 100 &&
		document.querySelector<HTMLInputElement>('input[name="customer"]')
			?.value !== "";
		n++
	)
		await pause();
	assert.equal(
		document.querySelector<HTMLInputElement>('input[name="customer"]')?.value,
		"",
	);
	assert.equal(document.querySelector('input[name="packs"]'), null);
	assert.equal(
		document.querySelector("form option")?.textContent,
		"R1 · Bread · 1 piece",
	);
	fill("customer", "Unsaved");
	window.confirm = () => false;
	await click("Home");
	await pause();
	assert.equal(
		document.querySelector<HTMLInputElement>('input[name="customer"]')?.value,
		"Unsaved",
	);
	window.confirm = () => true;
	await click("Home");
	await pause();
	const bakeryReport = Array.from(document.querySelectorAll("summary")).find(
		(s) => s.textContent === "Bakery report",
	)?.parentElement;
	assert(bakeryReport instanceof window.HTMLDetailsElement);
	bakeryReport.querySelector("summary")?.click();
	await pause();
	assert.match(bakeryReport.textContent ?? "", /Estimated operating result · 34.00 ETB/);
	assert.match(bakeryReport.textContent ?? "", /Material cost of products sold · 6.00 ETB/);
	assert.match(bakeryReport.textContent ?? "", /Produced · 5 pieces/);
	assert.match(bakeryReport.textContent ?? "", /Sold · 4 pieces/);
	bakeryReport.querySelector("summary")?.click();
	for (const command of [
		{action:"receive",lot:"D1",supplier:"Sample dairy",qty:10000,cents:10000,expiry:"2099-01-01"},
		{action:"release",lot:"D1",record:"Sample receipt check"},
		{action:"make",lot:"D2",source:"D1",used:9000,qty:8000,expiry:"2099-01-01",record:"Sample process"},
		{action:"release",lot:"D2",record:"Sample quality check"},
		{action:"sell",lot:"D2",customer:"Sample shop",qty:4000,cents:8000},
	]) {
		assert.equal((await app.request("/api/demo/dairy", {
			headers:{Authorization:"owner"},method:"POST",
			body:JSON.stringify({id:crypto.randomUUID(),command}),
		})).status, 200);
	}
	function workplace(name: string) {
		const select = document.querySelector("select");
		assert(select);
		const option = Array.from(select.options).find(o => o.textContent?.includes(name));
		assert(option);
		select.value = option.value;
		select.dispatchEvent(new window.Event("change", { bubbles: true }));
	}
	workplace("Dairy");
	for (let i = 0; i < 100 && !document.body.textContent.includes("Dairy report"); i++) await pause();
	const dairyReport = Array.from(document.querySelectorAll("summary")).find(
		(s) => s.textContent === "Dairy report",
	)?.parentElement;
	assert(dairyReport instanceof window.HTMLDetailsElement);
	assert(!document.body.textContent.includes("Bakery report"));
	dairyReport.querySelector("summary")?.click();
	await pause();
	assert.match(dairyReport.textContent ?? "", /Estimated operating result · 35.00 ETB/);
	assert.match(dairyReport.textContent ?? "", /Unaccounted input · 1 L/);
	assert.match(dairyReport.textContent ?? "", /Produced · 8 L/);
	await click("አማርኛ");
	await pause();
	assert.match(document.body.textContent, /የወተት ፋብሪካ ሪፖርት/);
	assert.match(document.body.textContent, /ያልተቆጠረ ግብዓት · 1 ሊትር/);
	await click("English");
	await pause();
	workplace("Bakery");
	for (let i = 0; i < 100 && !document.body.textContent.includes("Bakery report"); i++) await pause();
	assert(!document.body.textContent.includes("Dairy report"));
	const stock = Array.from(document.querySelectorAll("summary")).find((s) =>
		s.textContent?.startsWith("Stock · "),
	)?.parentElement;
	assert(stock instanceof window.HTMLDetailsElement);
	assert.equal(stock.open, false);
	stock.querySelector("summary")?.click();
	assert(stock.open && stock.querySelector("article"));
	stock.querySelector("summary")?.click();
	assert.equal(stock.open, false);
	const history = Array.from(document.querySelectorAll("summary")).find(
		(s) => s.textContent === "Activity and traceability",
	)?.parentElement;
	assert(history);
	history.querySelector("summary")?.click();
	await pause();
	const firstDay = history.querySelector("button");
	assert(firstDay);
	assert.equal(firstDay.getAttribute("aria-expanded"), "true");
	assert(history.querySelector("article"));
	firstDay.click();
	await pause();
	assert.equal(history.querySelector("article"), null);
	await click("Add past record");
	await pause();
	fill("recordDate", "2024-03-01");
	fill("documentRef", "March-24");
	const kind = document
		.querySelector("form")
		?.querySelector("select[name=kind]");
	assert(kind instanceof window.HTMLSelectElement);
	kind.value = "pastReport";
	const file = document.querySelector("input[type=file]");
	assert(file);
	Object.defineProperty(file, "files", {
		value: [new File(["March production summary"], "March.txt")],
	});
	file.dispatchEvent(new window.Event("change", { bubbles: true }));
	await pause();
	assert.equal(
		document.querySelector("textarea")?.value,
		"March production summary",
	);
	await click("Save & Return");
	await click("Add past record");
	assert.match(document.body.textContent, /March production summary/);
	await click("Back");
	await pause();
	const input = document.querySelector('input[accept=".csv,text/csv"]');
	assert(input);
	const csv =
		"date,type,reference,details,etb\n2024-03-01,sale,Old1,Old shop,12.50\n2024-03-02,sale,Old2,Other shop,";
	Object.defineProperty(input, "files", {
		configurable: true,
		value: [new File([csv], "records.csv")],
	});
	const selectCsv = async () => {
		input.dispatchEvent(new window.Event("change", { bubbles: true }));
		await pause();
	};
	await selectCsv();
	assert.match(document.body.textContent, /Known total 12.50 ETB/);
	assert.match(document.body.textContent, /Amount unknown 1/);
	await click("Confirm import");
	for (
		let i = 0;
		i < 100 && !document.body.textContent.includes("Records saved");
		i++
	)
		await pause();
	assert.match(document.body.textContent, /Records saved · 2/);
	await pause();
	await selectCsv();
	assert.match(document.body.textContent, /Fix all errors/);
	assert.equal(
		Array.from(document.querySelectorAll("button")).find(
			(b) => b.textContent === "Confirm import",
		)?.disabled,
		true,
	);
	await click("Cancel import");
	await pause();
	const originalFetch = globalThis.fetch;
	let posts = 0;
	let disconnected = false;
	globalThis.fetch = async (url, init) => {
		if (disconnected) throw Error("offline");
		const response = await originalFetch(url, init);
		if (String(url).includes("import=history") && init?.method === "POST") {
			posts++;
			disconnected = true;
			throw Error("offline");
		}
		return response;
	};
	Object.defineProperty(input, "files", {
		value: [new File([csv.replaceAll("Old", "New")], "new.csv")],
	});
	await selectCsv();
	await click("Confirm import");
	for (
		let i = 0;
		i < 100 && !document.body.textContent.includes("Save unconfirmed");
		i++
	)
		await pause();
	assert.match(document.body.textContent, /Save unconfirmed/);
	disconnected = false;
	await click("Check saved records");
	for (
		let i = 0;
		i < 100 &&
		!document.body.textContent.includes("All rows are already saved");
		i++
	)
		await pause();
	assert.match(document.body.textContent, /All rows are already saved/);
	assert.equal(posts, 1);
	globalThis.fetch = originalFetch;
	await click("Sign out");
	const post = async (path: string, body: object) =>
		app.request(path, {
			headers: { Authorization: "sampleowner" },
			method: "POST",
			body: JSON.stringify(body),
		});
	const { tenant } = (await (
		await post("/api/setup", {
			action: "start",
			company: "Practice",
			industry: "mill",
			location: "East",
		})
	).json()) as { tenant: string };
	assert(
		(
			await post("/api/billing", {
				action: "submit",
				tenant,
				offer: "sample",
				method: "bank",
				reference: "DEMO987",
			})
		).ok,
	);
	const selector = document.querySelector("select");
	assert(selector);
	selector.value = "reviewer";
	Object.assign(globalThis, { confirm: () => true });
	let decisions = 0;
	globalThis.fetch = async (url, init) => {
		const response = await originalFetch(url, init);
		if (String(url) === "/api/billing" && init?.method === "POST") {
			decisions++;
			throw Error("offline");
		}
		return response;
	};
	await click("Sign in");
	await click("Approve");
	await click("Check payment status");
	for (
		let i = 0;
		i < 100 && !document.body.textContent.includes("Practice · Approved");
		i++
	)
		await pause();
	assert.match(document.body.textContent, /Practice · Approved/);
	assert.equal(decisions, 1);
	globalThis.fetch = originalFetch;
	await click("Sign out");
	await pause();
	const staffRole = document.querySelector("select");
	assert(staffRole);
	staffRole.value = "newstaff";
	await click("Sign in");
	await click("Check invitations and access");
	assert(
		(
			await post("/api/setup", {
				action: "invite",
				tenant,
				branch: "main",
				role: "sales",
				email: "newstaff@example.org",
			})
		).ok,
	);
	await click("Check invitations and access");
	let acceptances = 0;
	globalThis.fetch = async (url, init) => {
		const result = await originalFetch(url, init);
		if (String(url) === "/api/setup" && init?.method === "POST") {
			acceptances++;
			throw Error("lost confirmation");
		}
		return result;
	};
	await click("Accept invitation");
	await pause();
	assert.match(document.body.textContent, /Change unconfirmed/);
	assert.doesNotMatch(document.body.textContent, /Create factory/);
	await click("Check invitations and access");
	await click("Record sale");
	assert.equal(acceptances, 1);
	assert.doesNotMatch(
		document.body.textContent,
		/Accept invitation|Change unconfirmed/,
	);
	globalThis.fetch = originalFetch;
	dom.window.close();
});
