import assert from "node:assert/strict";
import {createRequire} from "node:module";
import test from "node:test";
const {stageRevision,verifyRevision}=createRequire(import.meta.url)("../checks/stageHealth.cjs");

test("staging release evidence uses the displayed revision and rejects ambiguous or stale bundles",()=>{
 const revision="a26084b0c92f";
 const bytes=Buffer.from('["Testing only. Use sample data.",t("Build","ስሪት")," ","'+revision+'"]');
 assert.equal(stageRevision(bytes),revision);
 assert.equal(stageRevision(Buffer.from('["Build","'+revision+'"]')),undefined);
 const single=new Set([revision]);
 assert.equal(verifyRevision(single,revision+"0".repeat(28)),revision);
 assert.throws(()=>verifyRevision(single,"0".repeat(12)));
 assert.throws(()=>verifyRevision(single,"a260"));
 assert.throws(()=>verifyRevision(new Set()));
 assert.throws(()=>verifyRevision(new Set([revision,"1".repeat(12)])));
});
