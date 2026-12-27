const dir = process.argv[2] === "native" ? "native/web" : "dist";
const { readFileSync } = require("node:fs");
const { gzipSync } = require("node:zlib");
const html = readFileSync(dir + "/index.html", "utf8");
const assets = [
	...new Set([...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])),
];
if (!assets.some((a) => a.endsWith(".js"))) throw Error("Missing entry script");
const bytes = assets.reduce(
	(n, file) => n + gzipSync(readFileSync(`${dir}${file}`)).length,
	gzipSync(html).length,
);
console.log("Initial compressed bytes", bytes);
if (bytes > 100000) throw Error("Sign-in exceeds 100 KB gzip budget");
