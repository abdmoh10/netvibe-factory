const {readFileSync}=require("node:fs");
const {buildSync}=require("esbuild");
const assert=require("node:assert/strict");

// Use the exact shell emitted in this build, including the visible staging
// revision. Never read an account ID, Firebase credential or customer data.
const manifest=readFileSync("dist/sw.js","utf8").split("\n",1)[0];
const shell=manifest.match(/^const version="(netvibe-factory-shell-[a-f0-9]{24})",/);
assert(shell,"Build the versioned web shell before the API");
buildSync({
 entryPoints:["src/worker.ts"],
 bundle:true,format:"esm",platform:"browser",conditions:["workerd"],
 define:{__FACTORY_SHELL__:JSON.stringify(shell[1])},
 outfile:"dist-worker/index.js"
});
