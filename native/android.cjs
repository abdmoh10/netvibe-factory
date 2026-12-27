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
async function brand() {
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
			const icon = await sharp("web/factory-512.png")
				.resize(size, size)
				.png()
				.toBuffer();
			await sharp({
				create: { width, height, channels: 3, background: "#040a1f" },
			})
				.composite([{ input: icon }])
				.png()
				.toFile(dest);
		}
	}
}
brand().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});
