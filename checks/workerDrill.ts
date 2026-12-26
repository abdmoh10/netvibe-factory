// Local-only keys, database and identity provider. No external requests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { Response as LocalResponse, Miniflare } from "miniflare";
import { migrate } from "./serverRecovery";

const project = "factory-synthetic";
const { privateKey, publicKey } = await generateKeyPair("RS256");
const kid = "local";
const keys = [
	{ ...(await exportJWK(publicKey)), kid, alg: "RS256", use: "sig" },
];
const stage = JSON.parse(readFileSync("wrangler.staging.json", "utf8"));
const mf = new Miniflare({
	modules: true,
	scriptPath: stage.main,
	assets: {
		directory: stage.assets.directory,
		routerConfig: {
			has_user_worker: true,
			static_routing: { user_worker: stage.assets.run_worker_first },
		},
	},
	compatibilityDate: stage.compatibility_date,
	d1Databases: ["DB"],
	bindings: { FIREBASE_PROJECT_ID: project },
	outboundService: async (req) => {
		assert.equal(
			req.url,
			"https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
		);
		return LocalResponse.json({ keys });
	},
});
const token = async (uid: string, verified = true, audience = project) =>
	new SignJWT({
		email_verified: verified,
		email: `${uid}@example.org`,
		auth_time: Math.floor(Date.now() / 1000),
	})
		.setProtectedHeader({ alg: "RS256", kid })
		.setIssuer(`https://securetoken.google.com/${project}`)
		.setAudience(audience)
		.setSubject(uid)
		.setIssuedAt()
		.setExpirationTime("5m")
		.sign(privateKey);
const request = async (auth: string, body?: unknown) =>
	mf.dispatchFetch("https://factory.invalid/api/demo/main", {
		headers: {
			Authorization: `Bearer ${auth}`,
			"Content-Type": "application/json",
		},
		...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
	});
try {
	for (const [path, status] of Object.entries({
		"/": 200,
		"/sw.js": 200,
		"/factory.webmanifest": 200,
		"/missing.js": 404,
		"/api": 401,
		"/api/demo/main": 401,
	})) {
		const response = await mf.dispatchFetch(`https://factory.invalid${path}`, {
			redirect: "manual",
		});
		assert.equal(response.status, status, path);
		await response.text();
	}
	const db = await mf.getD1Database("DB");
	const source = new DatabaseSync(":memory:");
	migrate(source);
	const schema = source
		.prepare(
			"SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY rowid",
		)
		.all();
	source.close();
	await db.batch(schema.map((row) => db.prepare(String(row.sql))));
	await db
		.prepare(
			"INSERT INTO workplaces VALUES ('demo','main','Sample','North','owner','mill')",
		)
		.run();
	for (const bad of [
		"owner",
		await token("owner", false),
		await token("owner", true, "unrelated"),
	])
		assert.equal((await request(bad)).status, 401);
	const owner = await token("owner");
	const entry = {
		id: crypto.randomUUID(),
		command: { action: "expense", note: "Synthetic transport", cents: 350 },
	};
	for (let i = 0; i < 2; i++)
		assert.equal((await request(owner, entry)).status, 200);
	const result = await request(owner);
	assert.equal(result.status, 200);
	assert.equal(result.headers.get("cache-control"), "no-store");
	assert.equal(
		((await result.json()) as { totals: { costs: number } }).totals.costs,
		350,
	);
	const sales = await token("sales");
	await db
		.prepare("INSERT INTO members VALUES ('sales','demo','main','sales')")
		.run();
	const branch = await request(sales);
	assert.equal(branch.status, 200);
	assert(!("events" in ((await branch.json()) as object)));
	await db.prepare("DELETE FROM members WHERE uid='sales'").run();
	assert.equal((await request(sales)).status, 403);
	console.log(
		"Built Worker passed local signed identity, D1, duplicate, privacy and revocation checks",
	);
} finally {
	await mf.dispose();
}
