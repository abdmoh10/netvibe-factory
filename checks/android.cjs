const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { readFileSync, readdirSync } = require("node:fs");
const { join, resolve } = require("node:path");

const root = resolve(__dirname, "../native");
const generated = join(root, "android/app/src/main");
const expected = require("../native/capacitor.config.json");

function verifyFiles(manifest, files, read) {
	assert(files.some((name) => name.startsWith("Workspace-")));
	assert.deepEqual(
		Object.keys(manifest).sort(),
		files.map((name) => "/assets/" + name).sort(),
	);
	for (const [path, digest] of Object.entries(manifest)) {
		const file = read("public" + path);
		assert.equal(
			createHash("sha256").update(file).digest("base64"),
			digest,
			path,
		);
	}
}
function verifyAssets(read) {
	const config = JSON.parse(read("capacitor.config.json"));
	assert.deepEqual(config, expected);
	assert.equal(config.appId, "com.netvibe.factory.staging");
	assert.equal(config.server.url, undefined);
	assert.equal(config.server.cleartext, false);
	assert.equal(config.server.hostname, "netvibefactory.localhost");
	const bytes = read("public/factory-files.json");
	const manifest = JSON.parse(bytes);
	const pin = createHash("sha256").update(bytes).digest("base64");
	assert(read("public/index.html").toString().includes(
		`<meta name="factory-files" content="${pin}">`,
	));
	const files = readdirSync(join(root, "web/assets")).filter((name) =>
		/\.(css|js)$/.test(name),
	);
	verifyFiles(manifest, files, read);
	for (const file of [
		"index.html",
		"factory-files.json",
		"factory-512.png",
		"factory.webmanifest",
	]) {
		assert(read("public/" + file).equals(readFileSync(join(root, "web", file))),
			"Android bundle mismatch: " + file);
	}
}
async function verifyProject() {
	console.log("Checking Android project assets");
	verifyAssets((name) => readFileSync(join(generated, "assets", name)));
	assert.match(
		readFileSync(join(generated, "AndroidManifest.xml"), "utf8"),
		/android:allowBackup="false"/,
	);
	const sharp = require("sharp");
	const icon = join(generated, "res/mipmap-xxxhdpi/ic_launcher.png");
	const { width, height } = await sharp(icon).metadata();
	const logo = await sharp(join(root, "web/factory-512.png"))
		.resize(width, height)
		.ensureAlpha()
		.raw()
		.toBuffer();
	const actual = await sharp(icon).ensureAlpha().raw().toBuffer();
	assert(actual.equals(logo), "Android launcher pixels differ from Factory logo");
	console.log(
		"Android app identity, local files, launcher branding and backup exclusion verified",
	);
}
function verifyApk(path) {
	const entries = execFileSync("unzip", ["-Z1", path], { encoding: "utf8" })
		.trim()
		.split("\n");
	assert(
		entries.includes("AndroidManifest.xml") && entries.includes("classes.dex"),
	);
	assert(!entries.includes("assets/public/sw.js"));
	verifyAssets((name) =>
		execFileSync("unzip", ["-p", path, "assets/" + name], {
			maxBuffer: 4194304,
		}),
	);
	console.log("APK contains the expected offline interface");
}
if (require.main === module) {
	verifyProject()
		.then(() => {
			if (process.argv[2]) {
				verifyApk(process.argv[2]);
				if (process.env.GITHUB_ACTIONS === "true" && process.env.VITE_FIREBASE_API_KEY === "synthetic") {
					const { verifyAndroid, androidInfo } = require("./nativeSigning.cjs");
					const base = join(process.env.ANDROID_HOME, "build-tools");
					const tools = readdirSync(base).filter(name => /^\d+\.\d+\.\d+$/.test(name))
						.sort((a,b) => a.localeCompare(b,"en",{numeric:true})).at(-1);
					const info = androidInfo(process.argv[2], join(base,tools));
					assert.throws(() => verifyAndroid(...info, "0".repeat(64), "0"), /Debug APK|Debug certificate/);
					console.log("Synthetic debug APK rejected by the Android signing check");
				}
			}
		})
		.catch((e) => {
			console.error(e);
			process.exitCode = 1;
		});
}
module.exports = { verifyFiles, verifyAssets, verifyApk };
