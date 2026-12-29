const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const staging = "https://netvibefactory-staging.netvibefactory.workers.dev";
async function checkStage(send) {
	for (const path of ["/api", "/api/demo/mill"]) {
		const denied = await send(path);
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
	const header = (await sw.text()).split("\n", 1)[0];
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
	console.log("Public shell verified", match[1], files.length);
	assert(workspace && mill, "Missing pending mill receipt screen on this build");
}
module.exports = checkStage;
if (require.main === module)
	checkStage((path, init) =>
		fetch(staging + path, {
			...init,
			redirect: "error",
			signal: AbortSignal.timeout(15000),
		}),
	).catch((error) => {
		console.error(error.message);
		process.exitCode = 1;
	});
