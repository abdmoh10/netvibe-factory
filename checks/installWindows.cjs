// Restricted to the disposable hosted Windows runner with fixture settings.
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { existsSync, readdirSync, readFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { createHash } = require("node:crypto");
const sha = file => createHash("sha256").update(readFileSync(file)).digest("hex");

module.exports = async function install() {
	const env = process.env;
	assert.equal(process.platform, "win32");
	assert.equal(env.RUNNER_ENVIRONMENT, "github-hosted");
	assert.equal(env.GITHUB_REPOSITORY, "abdmoh10/netvibe-factory");
	assert.equal(env.VITE_FIREBASE_API_KEY, "synthetic");
	assert.equal(env.VITE_FIREBASE_APP_ID, "1:123:web:abc");
	assert.equal(env.VITE_FACTORY_API_ORIGIN, "https://netvibefactory-staging.synthetic.workers.dev");
	const dist = resolve("native/windows/dist");
	const setups = readdirSync(dist).filter(name => name.endsWith(".exe"));
	assert.equal(setups.length, 1);
	const setup = join(dist, setups[0]);
	const { verifyWindows, windowsInfo } = require("./nativeSigning.cjs");
	const signing = windowsInfo(setup);
	assert.equal(signing.status,"NotSigned");
	assert.throws(() => verifyWindows(signing,"0".repeat(64)), /missing Windows signature/);
	console.log("Unsigned synthetic setup rejected by the Windows signing check");
	const programs = join(env.LOCALAPPDATA, "Programs");
	const name = "NetVibeFactory Staging.exe";
	const find = () => existsSync(programs)
		? readdirSync(programs).map(dir => join(programs, dir, name)).filter(file => existsSync(file))
		: [];
	assert.equal(find().length, 0, "Refusing to replace an existing installation");
	const installOnce = async () => {
		await promisify(execFile)(setup, ["/S"], { timeout: 90000 });
		const matches = find();
		assert.equal(matches.length, 1, "Expected one per-user Factory staging installation");
		const exe = matches[0];
		for (const file of [name, "resources/app.asar"]) {
			assert.equal(sha(join(exe, "..", file)), sha(join(dist, "win-unpacked", file)), file);
		}
		return exe;
	};
	const exe = await installOnce();
	console.log("Windows setup installed the expected staging executable and application archive");
	return {
		exe,
		async reinstall() {
			assert.deepEqual(find(), [exe]);
			assert.equal(await installOnce(), exe);
		},
	};
};
