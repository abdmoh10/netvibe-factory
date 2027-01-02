import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const verify = createRequire(import.meta.url)("../checks/staging.cjs");
test("staging accepts only Factory branch and configured Firebase client", () => {
	const valid = {
		WORKERS_CI_BRANCH: "feat/factory-web",
		VITE_FIREBASE_PROJECT_ID: "netvibefactory-staging",
		VITE_FIREBASE_APP_ID: "1:123:web:abc",
		VITE_FIREBASE_API_KEY: "synthetic",
	};
	verify(valid);
	for (const change of [
		{ WORKERS_CI_BRANCH: "main" },
		{ VITE_FIREBASE_PROJECT_ID: "other" },
		{ VITE_FIREBASE_APP_ID: "" },
		{ VITE_FIREBASE_API_KEY: "" },
	])
		assert.throws(() => verify({ ...valid, ...change }));
});

test("sign-in budget counts each linked asset once and rejects oversized builds", () => {
	const startup = createRequire(import.meta.url)("../checks/startup.cjs");
	const html = '<script src="/entry.js"></script><img src="/icon.png"><link href="/icon.png">';
	const seen: string[] = [];
	startup(html, (path: string) => {
		seen.push(path);
		return Buffer.from("small");
	});
	assert.deepEqual(seen, ["/entry.js", "/icon.png"]);
	assert.throws(() => startup("<html/>", () => ""), /Missing entry/);
	const large = Buffer.alloc(120000);
	let seed = 12345;
	for (let i = 0; i < large.length; i++) {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		large[i] = seed >>> 24;
	}
	assert.throws(() => startup(html, () => large), /gzip budget/);
});

test("pinned mill probe detects a changed worker even with intact asset digests", async () => {
	const check = createRequire(import.meta.url)("../checks/stageHealth.cjs");
	const revision = "abcdef123456";
	const assets = {
		"/": '<script src="/assets/Workspace-test.js"></script>',
		"/factory.webmanifest": '{"display":"standalone","start_url":"/"}',
		"/factory-180.png": "180",
		"/factory-192.png": "192",
		"/factory-512.png": "512",
		"/assets/Workspace-test.js": '["Testing only. Use sample data.","Build","abcdef123456","Sales awaiting sync"]',
	};
	const hash = createHash("sha256").update("// worker");
	const digests: Record<string,string> = {};
	for (const [path, body] of Object.entries(assets)) {
		hash.update(path).update(body);
		digests[path] = createHash("sha256").update(body).digest("base64");
	}
	const version = "netvibe-factory-shell-" + hash.digest("hex").slice(0,24);
	let worker = `const version="${version}", files=${JSON.stringify(Object.keys(assets))},digests=${JSON.stringify(digests)};\n// worker`;
	const send = async (path: string, init?: RequestInit) => {
		if (init?.method === "OPTIONS") return new Response(null, {status:204, headers:{
			"access-control-allow-origin": new Headers(init.headers).get("origin") ?? "",
			"access-control-allow-headers":"authorization,content-type,x-factory-role",
		}});
		if (path.startsWith("/api")) return Response.json({error:"signin"}, {status:401,
			headers:{"cache-control":"no-store","x-factory-shell":version}});
		return new Response(path === "/sw.js" ? worker : assets[path as keyof typeof assets]);
	};
	assert.equal(await check(send,revision),revision);
	worker += " changed";
	await assert.rejects(check(send,revision), /shell ID differs/);
});

test("staging acceptance pins the deployed Factory base and rejects substitutions", () => {
	const { stagingTarget } = createRequire(import.meta.url)("../checks/stageHealth.cjs");
	const env = { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "pull_request",
		GITHUB_BASE_REF: "feat/factory-web", GITHUB_EVENT_PATH: "fixture" };
	const base = { sha: "a".repeat(40), ref: env.GITHUB_BASE_REF,
		repo: { full_name: "abdmoh10/netvibe-factory" } };
	const read = () => JSON.stringify({pull_request:{base, head:{sha:"b".repeat(40)}}});
	assert.equal(stagingTarget([], env, read), base.sha);
	assert.equal(stagingTarget([base.sha.slice(0,12)], {}), base.sha.slice(0,12));
	assert.throws(() => stagingTarget(["b".repeat(40)], env, read));
	for (const change of [{sha:"abc"}, {ref:"other"}, {repo:{full_name:"other"}}]) {
		assert.throws(() => stagingTarget([], env, () =>
			JSON.stringify({pull_request:{base:{...base,...change}}})));
	}
});

test("production verifies the deployed offline shell and login dependencies without staging headers", async () => {
	const { checkProduction, releaseId } = createRequire(import.meta.url)("../checks/productionHealth.cjs");
	const commit = "c".repeat(40);
	async function run(entry: string, changeWorker = false, mixedApi = false) {
		const assets = {
			"/": entry,
			"/factory.webmanifest": '{"display":"standalone","start_url":"/"}',
			"/factory-180.png": "180",
			"/factory-192.png": "192",
			"/factory-512.png": "512",
			"/assets/Workspace-test.js": '["Sales awaiting sync"]',
		};
		const hash = createHash("sha256").update("// worker");
		const digests: Record<string,string> = {};
		for (const [path, body] of Object.entries(assets)) {
			hash.update(path).update(body);
			digests[path] = createHash("sha256").update(body).digest("base64");
		}
		const version = "netvibe-factory-shell-" + hash.digest("hex").slice(0,24);
		let worker = `const version="${version}", files=${JSON.stringify(Object.keys(assets))},digests=${JSON.stringify(digests)};\n// worker`;
		if (changeWorker) worker += " changed";
		const approved = releaseId(commit, Buffer.from(worker));
		const send = async (path: string, init?: RequestInit) => {
			if (init?.method === "OPTIONS") return new Response(null, {status:204, headers:{
				"access-control-allow-origin": new Headers(init.headers).get("origin") ?? "",
				"access-control-allow-headers":"authorization,content-type,x-factory-role",
			}});
			if (path.startsWith("/api")) return Response.json({error:"signin"}, {status:401,
				headers:{"cache-control":"no-store","x-factory-release":mixedApi && path === "/api/demo/mill" ? "0".repeat(64) : approved}});
			return new Response(path === "/sw.js" ? worker : assets[path as keyof typeof assets]);
		};
		await checkProduction(send,commit,approved);
	}
	const entry = '<script src="/assets/Workspace-test.js"></script>';
	await run(entry);
	await assert.rejects(run(entry,true), /shell ID differs/);
	await assert.rejects(run(entry,false,true), /mixed production API/);
	await assert.rejects(run(entry + '<link href="/assets/missing.css">'), /Startup asset missing/);
});
