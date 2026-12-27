const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
process.chdir(path.join(__dirname, ".."));
const env = process.env;
if (
	!/^https:\/\/netvibefactory-staging\.[a-z0-9-]+\.workers\.dev$/.test(
		env.VITE_FACTORY_API_ORIGIN || "",
	) ||
	env.VITE_FIREBASE_PROJECT_ID !== "netvibefactory-staging" ||
	!/^1:[0-9]+:web:[a-z0-9]+$/i.test(env.VITE_FIREBASE_APP_ID || "") ||
	!env.VITE_FIREBASE_API_KEY?.trim()
)
	throw Error("Missing or invalid Factory staging configuration");
const run = (...args) =>
	execFileSync(process.execPath, args, { stdio: "inherit" });
run(
	"node_modules/vite/bin/vite.js",
	"build",
	"--mode",
	"factory-native",
	"--outDir",
	"native/web",
	"--emptyOutDir",
);
run("checks/buildShell.cjs", "native");
run("checks/startup.cjs", "native");
const files = {};
for (const name of fs.readdirSync("native/web/assets")) {
	if (!/\.(js|css)$/.test(name)) continue;
	files["/assets/" + name] = createHash("sha256")
		.update(fs.readFileSync("native/web/assets/" + name))
		.digest("base64");
}
fs.unlinkSync("native/web/sw.js");
fs.writeFileSync("native/web/factory-files.json", JSON.stringify(files));
fs.rmSync("native/windows/web", { force: true, recursive: true });
fs.cpSync("native/web", "native/windows/web", { recursive: true });
