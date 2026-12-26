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
