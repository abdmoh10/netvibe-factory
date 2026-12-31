const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
process.chdir(__dirname);
if (!fs.existsSync("web/factory-files.json"))
	throw Error("Prepare the native web bundle first");
const cap = (command) =>
	execFileSync(
		process.execPath,
		["node_modules/@capacitor/cli/bin/capacitor", command, "android"],
		{ stdio: "inherit" },
	);
if (!fs.existsSync("android")) cap("add");
cap("sync");
const path = "android/app/src/main/AndroidManifest.xml";
const xml = fs
	.readFileSync(path, "utf8")
	.replace('android:allowBackup="true"', 'android:allowBackup="false"');
if (!xml.includes('android:allowBackup="false"'))
	throw Error("Unexpected Android manifest");
fs.writeFileSync(path, xml);
const sharp = require("sharp");
// Generate one raster at a time without retaining large splash intermediates.
sharp.cache(false);
sharp.concurrency(1);
async function brand() {
	const icons = new Map();
	let rendered = 0;
	console.log("Preparing Factory Android launcher and splash images");
	const res = "android/app/src/main/res";
	for (const folder of fs.readdirSync(res)) {
		if (!/^(mipmap|drawable)/.test(folder)) continue;
		for (const name of fs.readdirSync(res + "/" + folder)) {
			if (!/^(ic_launcher(_round|_foreground)?|splash)\.png$/.test(name))
				continue;
			const dest = res + "/" + folder + "/" + name;
			const { width, height } = await sharp(dest).metadata();
			const scale =
				name === "splash.png" ? 0.38 : name.includes("foreground") ? 0.6 : 1;
			const size = Math.round(Math.min(width, height) * scale);
			if (!Number.isSafeInteger(size) || size < 1 || width > 4096 || height > 4096)
				throw Error("Unexpected Android image dimensions");
			// Keep full-size launcher pixels, including alpha, identical to the web icon.
			if (scale === 1) {
				if (width !== height) throw Error("Expected square launcher");
				await sharp("web/factory-512.png").resize(width, height).ensureAlpha().png().toFile(dest);
				rendered++;
				continue;
			}
			if (!icons.has(size))
				icons.set(size, await sharp("web/factory-512.png").resize(size, size).png().toBuffer());
			const icon = icons.get(size);
			await sharp({
				create: { width, height, channels: 3, background: "#040a1f" },
			})
				.composite([{ input: icon }])
				.png()
				.toFile(dest);
			rendered++;
		}
	}
	if (!rendered) throw Error("No Android artwork generated");
	console.log("Factory Android images prepared", rendered);
}
brand().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});
