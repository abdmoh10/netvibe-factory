import { runInThisContext } from "node:vm";
import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import { buildSync } from "esbuild";
import { JSDOM } from "jsdom";
import { local } from "./local";

test("storekeeper receives flour, loses response, retries once and switches language", async () => {
	const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost" });
	const { window } = dom;
	const { document, localStorage, FormData } = window;
	const app = local();
	let drop = true;
	Object.assign(globalThis, {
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
	await click("Save");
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
	await click("Save");
	await click("Save a recipe");
	await pause();
	fill("name", "Roll");
	fill("loaves", "10");
	fill("flour", "1");
	await click("Save");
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
	await click("Save");
	await click("Record production");
	assert.match(document.body.textContent, /19.5 kg/);
	dom.window.close();
});
