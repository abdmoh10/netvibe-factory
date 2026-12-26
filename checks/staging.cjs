const config = require("../wrangler.staging.json");
const assert = require("node:assert/strict");
function verify(env) {
	assert.equal(
		env.WORKERS_CI_BRANCH,
		"feat/factory-web",
		"Unexpected staging branch",
	);
	assert.equal(config.name, "netvibefactory-staging");
	assert.equal(config.vars.FIREBASE_PROJECT_ID, config.name);
	assert.equal(
		env.VITE_FIREBASE_PROJECT_ID,
		config.name,
		"Incorrect Firebase staging project",
	);
	assert.match(
		env.VITE_FIREBASE_APP_ID || "",
		/^1:[0-9]+:web:[a-z0-9]+$/i,
		"Missing Firebase web app ID",
	);
	if (!env.VITE_FIREBASE_API_KEY?.trim())
		throw Error("Missing Firebase web API key");
	assert.equal(config.account_id, "a5a4634df8fa7c2986136e0c2cf198d5");
	assert.deepEqual(config.d1_databases, [
		{
			binding: "DB",
			database_name: config.name,
			database_id: "5ea56df1-c7e5-48ba-99c3-a1ce502f8980",
		},
	]);
}
if (require.main === module) verify(process.env);
module.exports = verify;
