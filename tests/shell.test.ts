import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

test("offline repair rejects silent cache loss and reuses verified files", async () => {
	let message!: (event: unknown) => void;
	let stored: Response | undefined;
	let discard = true;
	let downloads = 0;
	const cache = {
		match: async () => stored?.clone(),
		put: async (_path: string, response: Response) => {
			if (!discard) stored = response;
		},
	};
	runInNewContext(readFileSync("checks/shell.js", "utf8"), {
		self: {
			location: { origin: "https://factory.invalid" },
			addEventListener(name: string, handler: typeof message) {
				if (name === "message") message = handler;
			},
		},
		version: "synthetic",
		files: ["/"],
		digests: { "/": createHash("sha256").update("app").digest("base64") },
		caches: { open: async () => cache },
		crypto,
		btoa,
		URL,
		fetch: async () => {
			downloads++;
			return new Response("app");
		},
	});
	async function check() {
		let work!: Promise<void>;
		let result: boolean | undefined;
		message({
			data: "factory-check-shell",
			ports: [
				{
					postMessage(value: boolean) {
						result = value;
					},
				},
			],
			waitUntil(p: Promise<void>) {
				work = p;
			},
		});
		await work;
		return result;
	}
	assert.equal(await check(), false);
	discard = false;
	assert.equal(await check(), true);
	assert.equal(await check(), true);
	assert.equal(downloads, 2);
});
