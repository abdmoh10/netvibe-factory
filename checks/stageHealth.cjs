const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const staging = "https://netvibefactory-staging.netvibefactory.workers.dev";
// Read the public staging banner from the already digest-checked JS.
function stageRevision(bytes){
 const js=bytes.toString("utf8");
 if(!js.includes("Testing only. Use sample data."))return;
 const matches=Array.from(js.matchAll(/["']Build["'][^;]{0,140}?["']([0-9a-f]{12})["']/g),m=>m[1]);
 assert(new Set(matches).size<=1,"Conflicting banner revisions");
 return matches[0];
}
function verifyRevision(revisions,expected){
 assert.equal(revisions.size,1,"Missing or conflicting staging banner revisions");
 const [actual]=revisions;
 console.log("Staging banner revision",actual);
 if(expected!==undefined){
  assert.match(expected,/^(?:[0-9a-f]{12}|[0-9a-f]{40})$/,"Expected a 12 or 40 digit commit");
  assert.equal(actual,expected.slice(0,12),"Unexpected staging revision");
 }
 return actual;
}
function verifyApiShell(observed,shell,required){
 if(!required&&observed.every(value=>value===null))return false;
 assert(observed.length===2&&observed.every(value=>value===shell),
  "Staging API and web shell do not match or the API build identifier is missing");
 return true;
}
async function checkStage(send, expected, { production = false } = {}) {
 const verifyAssets = production || expected !== undefined;
 const observed=[];
 const revisions=new Set();
	for (const path of ["/api", "/api/demo/mill"]) {
		const denied = await send(path);
  observed.push(denied.headers.get("x-factory-shell"));
		assert.equal(denied.status, 401, path);
		assert.match(denied.headers.get("cache-control") || "", /no-store/);
		assert.equal((await denied.json()).error, "signin");
		for (const origin of [
			"https://netvibefactory.localhost",
			"factory://desktop",
		]) {
			const preflight = await send(path, {
				method: "OPTIONS",
				headers: {
					Origin: origin,
					"Access-Control-Request-Method": "POST",
					"Access-Control-Request-Headers":
						"authorization,content-type,x-factory-role",
				},
			});
			assert.equal(preflight.status, 204, path);
			assert.equal(
				preflight.headers.get("access-control-allow-origin"),
				origin,
			);
			const allowed = preflight.headers
				.get("access-control-allow-headers")
				?.toLowerCase()
				.split(/,\s*/);
			for (const key of ["authorization", "content-type", "x-factory-role"])
				assert(allowed?.includes(key), key);
		}
	}
	console.log("Anonymous API rejection and native preflight passed");
	const sw = await send("/sw.js");
	assert.equal(sw.status, 200, "service worker");
	const script = await sw.text();
	const header = script.split("\n", 1)[0];
	const hash = createHash("sha256").update(script.slice(header.length + 1));
	const assets = new Map();
	let html;
	const match = header.match(
		/^const version="(netvibe-factory-shell-[a-f0-9]{24})", files=(\[.*\]),digests=(\{.*\});$/,
	);
	assert(match, "Unexpected offline manifest");
	const files = JSON.parse(match[2]),
		digests = JSON.parse(match[3]);
	assert.deepEqual(files, Object.keys(digests));
	assert(files.length <= 50);
	for (const path of [
		"/",
		"/factory.webmanifest",
		"/factory-180.png",
		"/factory-192.png",
		"/factory-512.png",
	])
		assert(files.includes(path), path);
	let mill = false;
	let workspace = false;
	for (const path of files) {
		assert(
			/^\/(?:factory(?:-\d+\.png|\.webmanifest)|assets\/[\w.-]+\.(?:css|js))?$/.test(
				path,
			),
			"Unexpected public file path",
		);
		const res = await send(path);
		assert.equal(res.status, 200, path);
		const bytes = Buffer.from(await res.arrayBuffer());
		assert.equal(
			createHash("sha256").update(bytes).digest("base64"),
			digests[path],
			path,
		);
		if (verifyAssets) {
			hash.update(path).update(bytes);
			if (path === "/") html = bytes.toString("utf8");
			else assets.set(path, bytes);
		}
		if(path.endsWith(".js")){
   const revision=stageRevision(bytes);
   if(revision)revisions.add(revision);
  }
  if (path === "/factory.webmanifest") {
			const manifest = JSON.parse(bytes.toString());
			assert.equal(manifest.display, "standalone");
			assert.equal(manifest.start_url, "/");
		}
		if (path.startsWith("/assets/Workspace-") && path.endsWith(".js")) workspace = true;
		// The demo and workspace share the receipt component in a split chunk.
		if (
			path.endsWith(".js") &&
			bytes.includes("Sales awaiting sync")
		)
			mill = true;
	}
	if (verifyAssets) {
		assert.equal(match[1], "netvibe-factory-shell-" + hash.digest("hex").slice(0, 24),
			"Offline shell ID differs from deployed worker and assets");
		require("./startup.cjs")(html, path => {
			assert(assets.has(path), "Startup asset missing from offline shell");
			return assets.get(path);
		});
	}
	console.log("Public shell verified", match[1], files.length);
	assert(workspace && mill, "Missing pending mill receipt screen on this build");
 const matched=verifyApiShell(observed,match[1],expected!==undefined);
 if(matched)console.log("Staging API matches web shell",match[1]);
 else if(require.main===module)console.log("API build unverified. Legacy staging response.");
 if(expected!==undefined||require.main===module)return verifyRevision(revisions,expected);
}
module.exports = checkStage;
module.exports.verifyApiShell=verifyApiShell;
module.exports.stageRevision=stageRevision;
module.exports.verifyRevision=verifyRevision;
// Staging follows the integration branch. The candidate PR itself is not deployed.
function stagingTarget(args, env, read = require("node:fs").readFileSync) {
	assert(args.length <= 1, "Expected at most one staging commit");
	if (env.GITHUB_ACTIONS === "true" && env.GITHUB_EVENT_NAME === "pull_request" &&
		env.GITHUB_BASE_REF === "feat/factory-web") {
		const base = JSON.parse(read(env.GITHUB_EVENT_PATH, "utf8")).pull_request.base;
		assert.equal(base.repo.full_name, "abdmoh10/netvibe-factory");
		assert.equal(base.ref, "feat/factory-web");
		assert.match(base.sha, /^[a-f0-9]{40}$/);
		if (args.length) assert.equal(args[0], base.sha, "Cannot override staging base");
		console.log("Expected deployed Factory base", base.sha);
		return base.sha;
	}
	return args[0];
}
module.exports.stagingTarget = stagingTarget;
if (require.main === module)
	checkStage((path, init) =>
		fetch(staging + path, {
			...init,
			redirect: "error",
			signal: AbortSignal.timeout(15000),
		}),stagingTarget(process.argv.slice(2), process.env),
	).catch((error) => {
		console.error(error.message);
		process.exitCode = 1;
	});
