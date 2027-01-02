// Anonymous post-release checks only. Never follow redirects or accept a supplied host.
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const checkShell = require("./stageHealth.cjs");
const origin = "https://netvibefactory-production.netvibefactory.workers.dev";

function releaseId(commit, bytes) {
	assert.match(commit,/^[0-9a-f]{40}$/, "Use the full reviewed main commit");
	return createHash("sha256").update("factory-web-v1\n").update(commit).update("\n").update(bytes).digest("hex");
}

async function checkProduction(send, commit, approved) {
	assert.match(approved,/^[0-9a-f]{64}$/, "Use the release ID recorded by the production build");
	assert.match(commit, /^[0-9a-f]{40}$/, "Use the full reviewed main commit");
	const observed = [];
	await checkShell(async (path, init) => {
		const response = await send(path, init);
		if (path === "/sw.js") {
			const bytes = Buffer.from(await response.clone().arrayBuffer());
			assert.equal(releaseId(commit, bytes), approved, "Service worker or release commit mismatch");
		} else if (path.startsWith("/api") && !init?.method) {
			const id=response.headers.get("x-factory-release");
			assert.equal(id,approved,"Missing or mixed production API release");
			observed.push(id);
			assert.equal(response.headers.get("x-factory-shell"),null,"Staging API on production");
		}
		return response;
	}, undefined, { production: true });
	assert.deepEqual(observed,[approved,approved],"Missing or mixed production API release");
	console.log("Anonymous API and shell match supplied release", approved);
}
module.exports = {releaseId,checkProduction};
if (require.main === module) {
	const [, , commit, approved] = process.argv;
	assert.match(commit,/^[0-9a-f]{40}$/);
	checkProduction((path,init) => fetch(origin+path,{
		...init,redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(15000),
	}),commit,approved).catch(error=>{
		console.error(error.message);
		process.exitCode=1;
	});
}
