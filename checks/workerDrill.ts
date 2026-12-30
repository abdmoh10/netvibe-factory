// Local-only keys, database and identity provider. No external requests.
import checkStage from "./stageHealth.cjs";
import health from "./productionHealth.cjs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { Response as LocalResponse, Miniflare } from "miniflare";
import { schemaPreflight } from "./schemaPreflight";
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
const token = async (
	uid: string,
	verified = true,
	audience = project,
	issued = Math.floor(Date.now() / 1000),
	signedIn: unknown = issued,
	alias?: string,
	provider = "password",
) =>
	new SignJWT({
		email_verified: verified,
		email: alias ?? `${uid}@example.org`,
		firebase: { sign_in_provider: provider },
		auth_time: signedIn,
	})
		.setProtectedHeader({ alg: "RS256", kid })
		.setIssuer(`https://securetoken.google.com/${project}`)
		.setAudience(audience)
		.setSubject(uid)
		.setIssuedAt(issued)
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
 const anonymous=await mf.dispatchFetch("https://factory.invalid/api");
 assert.equal(anonymous.headers.get("x-factory-shell"),null);
 await checkStage((path: string, init: RequestInit) =>
		mf.dispatchFetch("https://factory.invalid" + path, {
			...init,
			redirect: "manual",
		}),
	);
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
	const worker = readFileSync("dist/sw.js", "utf8");
	const served = await mf.dispatchFetch("https://factory.invalid/sw.js", {
		redirect: "manual",
	});
	assert.equal(await served.text(), worker);
	const header = worker.split("\n", 1)[0];
	const digests: Record<string, string> = JSON.parse(
		header.slice(header.indexOf("digests=") + 8, -1),
	);
	for (const required of [
		"/",
		"/factory.webmanifest",
		"/factory-180.png",
		"/factory-192.png",
		"/factory-512.png",
	])
		assert(Object.hasOwn(digests, required));
	assert(
		Object.keys(digests).some((path) => path.startsWith("/assets/Offline-")),
	);
	for (const [path, digest] of Object.entries(digests)) {
		assert(path === "/" || /^\/(factory[-.]|assets\/)/.test(path));
		const asset = await mf.dispatchFetch("https://factory.invalid" + path, {
			redirect: "manual",
		});
		assert.equal(asset.status, 200, path);
		assert.equal(
			createHash("sha256")
				.update(new Uint8Array(await asset.arrayBuffer()))
				.digest("base64"),
			digest,
			path,
		);
	}
	console.log("Verified routed shell files", Object.keys(digests).length);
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
	const comparison = await db.prepare(schemaPreflight()).all();
	assert.equal(comparison.results.length, schema.length, JSON.stringify(comparison.results));
	assert(comparison.results.every(row => row.result === "match"), JSON.stringify(comparison.results));
	console.log("Local D1 schema matches Factory tables, indexes and triggers");
	await db
		.prepare(
			"INSERT INTO workplaces VALUES ('demo','main','Sample','North','owner','mill')",
		)
		.run();
	const now = Math.floor(Date.now() / 1000);
	for (const bad of [
		"owner",
		await token("owner", false),
		await token("owner", true, project, now + 600),
		await token("owner", true, project, now, now + 600),
		await token("owner", true, project, now, "invalid"),
		await token("owner", true, project, now, 0),
		await token("owner", true, "unrelated"),
	])
		assert.equal((await request(bad)).status, 401);
	const owner = await token("owner", true, project, now, now - 86400);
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
	const reportId = crypto.randomUUID();
	const reportFile = {type:"pdf",data:btoa("%PDF-synthetic")};
	const upload = {id:reportId,command:{action:"archive",kind:"pastReport",
		documentRef:"D1-1",details:"Synthetic",recordDate:"2025-01-01",attachment:reportFile}};
	assert.equal((await request(owner,upload)).status,200);
	assert.equal((await request(owner,upload)).status,200);
	const listing = await (await request(owner)).text();
	assert(listing.includes(reportId) && !listing.includes(reportFile.data));
	const download = await mf.dispatchFetch("https://factory.invalid/api/demo/main?report="+reportId,{
		headers:{Authorization:"Bearer "+owner},
	});
	assert.equal(download.status,200);
	assert.deepEqual(await download.json(),reportFile);
	console.log("Private D1 report metadata, exact retry and single download passed");
	const alias = "millclerk@staff.netvibefactory.invalid";
	const clerk = await token("clerk", false, project, now, now, alias);
	const setup = (jwt: string, body?: unknown, path = "/api/setup") =>
		mf.dispatchFetch("https://factory.invalid" + path, {
			headers: {
				Authorization: "Bearer " + jwt,
				"Content-Type": "application/json",
			},
			...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
		});
	const grant = {
		action: "createStaff",
		tenant: "demo",
		branch: "main",
		role: "sales",
		proof: clerk,
	};
	assert.equal((await request(clerk)).status, 403);
	assert.equal((await setup(owner, { ...grant, role: "owner" })).status, 403);
	assert.equal((await setup(owner, { ...grant, proof: owner })).status, 403);
	assert.equal((await setup(await token("stranger"), grant)).status, 403);
	assert.equal((await setup(owner, grant)).status, 200);
	const mine = await setup(clerk, undefined, "/api");
	assert.deepEqual(
		((await mine.json()) as { role: string }[]).map((s) => s.role),
		["sales"],
	);
	assert.equal((await request(clerk)).status, 200);
	assert.equal(
		(await request(await token("other", false, project, now, now, alias)))
			.status,
		403,
	);
	assert.equal(
		(
			await request(
				await token("clerk", false, project, now, now, alias, "anonymous"),
			)
		).status,
		401,
	);
	assert.equal((await setup(clerk, grant)).status, 403);
	assert.equal((await setup(clerk, undefined, "/api/billing")).status, 403);
	assert.equal((await setup(clerk, undefined, "/api/demo/other")).status, 403);
	const team = (await (await setup(owner)).json()) as {
		staff: { id: string }[];
	};
	assert.equal(team.staff.length, 1);
	assert.equal(
		(
			await setup(owner, {
				action: "revoke",
				tenant: "demo",
				branch: "main",
				id: team.staff[0].id,
			})
		).status,
		200,
	);
	assert.equal((await request(clerk)).status, 403);
	assert.deepEqual(await (await setup(clerk, undefined, "/api")).json(), []);
	console.log(
		"Owner-created username, role isolation, revoked session and unverified account denial passed",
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

// Exercise the built staging header in an isolated runtime with no external calls.
const probe=new Miniflare({
 modules:true,scriptPath:stage.main,compatibilityDate:stage.compatibility_date,
 d1Databases:["DB"],bindings:{FIREBASE_PROJECT_ID:stage.vars.FIREBASE_PROJECT_ID},
 outboundService:async()=>{throw Error("External call during anonymous shell check");}
});
try{
 const version=readFileSync("dist/sw.js","utf8").match(/^const version="([^"]+)"/)?.[1];
 assert(version);
 const headers=[];
 for(const path of ["/api","/api/demo/mill"]){
  const result=await probe.dispatchFetch("https://factory.invalid"+path);
  assert.equal(result.status,401);
  headers.push(result.headers.get("x-factory-shell"));
 }
 assert.equal(checkStage.verifyApiShell(headers,version,true),true);
 assert.throws(()=>checkStage.verifyApiShell([version,"old"],version,false));
 assert.throws(()=>checkStage.verifyApiShell([null,null],version,true));
 assert.equal(checkStage.verifyApiShell([null,null],version,false),false);
 console.log("Staging API identity and mixed shell rejection passed");
}finally{
 await probe.dispose();
}

// Inject a synthetic build identity into an in-memory copy only. Never deploy
// the fixture or call a real host. Exercise the same anonymous routes as release.
const revision = "a".repeat(40);
const approved = health.releaseId(revision,readFileSync("dist/sw.js"));
const script = readFileSync(stage.main,"utf8");
assert(script.includes("FACTORY_UNRELEASED"));
const candidate = new Miniflare({
 modules:true,script:script.replaceAll("FACTORY_UNRELEASED",approved),
 assets:{directory:stage.assets.directory,routerConfig:{
  has_user_worker:true,static_routing:{user_worker:stage.assets.run_worker_first},
 }},
 compatibilityDate:stage.compatibility_date,
 d1Databases:["DB"],bindings:{FIREBASE_PROJECT_ID:"netvibefactory-production"},
 outboundService:async()=>{throw Error("Unexpected call from local release fixture");},
});
try{
 const send=(path:string,init?:RequestInit)=>candidate.dispatchFetch("https://factory.invalid"+path,{...init,redirect:"manual"});
 await health.checkProduction(send,revision,approved);
 await assert.rejects(health.checkProduction(send,"b".repeat(40),approved),/commit mismatch/);
 await assert.rejects(health.checkProduction(async(path:string,init?:RequestInit)=>{
  if(path==="/api/demo/mill"&&!init)return new Response(null,{status:401});
  return send(path,init);
 },revision,approved),/mixed production API/);
 console.log("Isolated production health drill rejected incorrect commit and missing API identity");
}finally{
 await candidate.dispose();
}
