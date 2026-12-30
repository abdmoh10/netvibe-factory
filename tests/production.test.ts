import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const read = createRequire(import.meta.url);
const verify = read("../checks/production.cjs");
const prod = read("../wrangler.production.json");
const stage = read("../wrangler.staging.json");

test("Factory production build rejects unapproved commits and cross-environment bindings", () => {
	const env = {
		WORKERS_CI_BRANCH: "main",
		WORKERS_CI_COMMIT_SHA: "a".repeat(40),
		FACTORY_RELEASE_SHA: "a".repeat(40),
		VITE_FIREBASE_PROJECT_ID: "netvibefactory-production",
		VITE_FIREBASE_APP_ID: "1:456:web:abc",
		VITE_FIREBASE_API_KEY: "local-test-value",
	};
	verify(env, prod, "a".repeat(40));
	assert.throws(() => verify(env, prod, "b".repeat(40)));
	for (const change of [
		{ WORKERS_CI_BRANCH: "feat/factory-web" },
		{ FACTORY_RELEASE_SHA: "b".repeat(40) },
		{ WORKERS_CI_COMMIT_SHA: "", FACTORY_RELEASE_SHA: "" },
		{ VITE_FIREBASE_PROJECT_ID: stage.name },
		{ VITE_FIREBASE_APP_ID: "" },
		{ VITE_FIREBASE_API_KEY: " " },
		{ VITE_FIREBASE_API_KEY: " synthetic " },
		{ VITE_FIREBASE_APP_ID: "1:123:web:abc" },
		{ VITE_FACTORY_API_ORIGIN: "https://example.invalid" },
	]) assert.throws(() => verify({ ...env, ...change }));
	for (const change of [
		{ name: stage.name },
		{ vars: stage.vars },
		{ account_id: "other" },
		{ d1_databases: stage.d1_databases },
		{ d1_databases: [...prod.d1_databases, ...stage.d1_databases] },
		{ routes: ["example.invalid/*"] },
		{ assets: { directory: "./dist" } },
	]) assert.throws(() => verify(env, { ...prod, ...change }));
});
