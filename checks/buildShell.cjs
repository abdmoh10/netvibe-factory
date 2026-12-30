const dir = process.argv[2] === "native" ? "native/web" : "dist";
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync, readdirSync } = require("node:fs");
const sharp = require("sharp");
async function generate() {
	const logo = readFileSync("src/logo.ts", "utf8").match(
		/base64,([A-Za-z0-9+/=]+)/,
	);
	if (!logo) throw Error("Missing brand image");
	const sizes = [180, 192, 512];
	for (const size of sizes) {
		await sharp(Buffer.from(logo[1], "base64"))
			.extract({ left: 86, top: 43, width: 212, height: 170 })
			.resize(size, size, { fit: "contain", background: "#040a1f" })
			.png({ palette: true, colours: 32, dither: 0, compressionLevel: 9 })
			.toFile(`${dir}/factory-${size}.png`);
	}
	const paths = [
		"/",
		"/factory.webmanifest",
		...sizes.map((n) => `/factory-${n}.png`),
		...readdirSync(dir + "/assets")
			.filter((n) => /\.(js|css)$/.test(n))
			.sort()
			.map((n) => `/assets/${n}`),
	];
	const hash = createHash("sha256");
	const worker = readFileSync("checks/shell.js", "utf8");
	hash.update(worker);
	const digests = {};
	for (const path of paths) {
		const bytes = readFileSync(
			path === "/" ? dir + "/index.html" : `${dir}${path}`,
		);
		hash.update(path).update(bytes);
		digests[path] = createHash("sha256").update(bytes).digest("base64");
	}
	const name = `netvibe-factory-shell-${hash.digest("hex").slice(0, 24)}`;
	writeFileSync(
		dir + "/sw.js",
		`const version=${JSON.stringify(name)}, files=${JSON.stringify(paths)},digests=${JSON.stringify(digests)};\n${worker}`,
	);
	console.log("Built versioned public shell with", paths.length, "files");
}
generate().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});
