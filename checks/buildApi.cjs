const {readFileSync}=require("node:fs");
const {buildSync}=require("esbuild");
const assert=require("node:assert/strict");

// Use the exact shell emitted in this build, including the visible staging
// revision. Never read an account ID, Firebase credential or customer data.
const {releaseId}=require("./productionHealth.cjs");
const sw=readFileSync("dist/sw.js");
const manifest=sw.toString("utf8").split("\n",1)[0];
let release="";
if(process.env.VITE_FIREBASE_PROJECT_ID==="netvibefactory-production"){
 const {execFileSync}=require("node:child_process");
 const commit=execFileSync("git",["rev-parse","--verify","HEAD"],{encoding:"utf8"}).trim();
 require("./production.cjs")(process.env,undefined,commit);
 release=releaseId(commit,sw);
 console.log("Factory production release ID",release);
}
const shell=manifest.match(/^const version="(netvibe-factory-shell-[a-f0-9]{24})",/);
assert(shell,"Build the versioned web shell before the API");
buildSync({
 entryPoints:["src/worker.ts"],
 bundle:true,format:"esm",platform:"browser",conditions:["workerd"],
 define:{__FACTORY_RELEASE__:JSON.stringify(release||"FACTORY_UNRELEASED"),__FACTORY_SHELL__:JSON.stringify(shell[1])},
 outfile:"dist-worker/index.js"
});
