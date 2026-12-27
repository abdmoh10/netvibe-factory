const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
process.chdir(__dirname);
const entries = fs.readdirSync("dist/win-unpacked", {
	recursive: true,
	withFileTypes: true,
});
const actions = [];
for (const item of entries.reverse()) {
	const path = require("node:path")
		.relative(
			"dist/win-unpacked",
			require("node:path").join(item.parentPath, item.name),
		)
		.replaceAll("/", "\\");
	if (
		!/^[a-zA-Z0-9_ .()\\-]+$/.test(path) ||
		path.includes("..") ||
		item.isSymbolicLink()
	)
		throw Error("Unexpected package file");
	actions.push(
		(item.isDirectory() ? "RMDir" : "Delete") + ' "$INSTDIR\\' + path + '"',
	);
}
fs.writeFileSync("dist/remove-files.nsh", actions.join("\n"));
execFileSync(process.env.MAKENSIS || "makensis", ["setup.nsi"], {
	stdio: "inherit",
});
