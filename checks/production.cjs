const assert = require("node:assert/strict");
const config = require("../wrangler.production.json");

function verify(env, target = config) {
	const project = "netvibefactory-production";
	assert.equal(env.WORKERS_CI_BRANCH, "main", "Production requires main");
	assert.match(env.WORKERS_CI_COMMIT_SHA || "", /^[0-9a-f]{40}$/);
	assert.equal(env.FACTORY_RELEASE_SHA, env.WORKERS_CI_COMMIT_SHA,
		"Release evidence must match this commit");
	assert.equal(env.VITE_FIREBASE_PROJECT_ID, project);
	assert.match(env.VITE_FIREBASE_APP_ID || "", /^1:[0-9]+:web:[a-z0-9]+$/i);
	assert.ok(env.VITE_FIREBASE_API_KEY?.trim(), "Missing Firebase web client key");
	assert.ok(!env.VITE_FACTORY_API_ORIGIN, "Production web uses same-origin API");
	assert.deepEqual(target, {
		name: project,
		account_id: "a5a4634df8fa7c2986136e0c2cf198d5",
		main: "dist-worker/index.js",
		compatibility_date: "2025-06-01",
		workers_dev: true,
		preview_urls: false,
		assets: { directory: "./dist", run_worker_first: ["/api", "/api/*"] },
		vars: { FIREBASE_PROJECT_ID: project },
		d1_databases: [{
			binding: "DB",
			database_name: project,
			database_id: "331cff2c-e791-4932-9fd0-fb39039810d4",
		}],
	});
}
if (require.main === module) verify(process.env);
module.exports = verify;
