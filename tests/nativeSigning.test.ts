import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

const { verifyAndroid, verifyWindows } = createRequire(import.meta.url)("../checks/nativeSigning.cjs");
const pin = "af".repeat(32);
const other = "10".repeat(32);

test("staging APK checks require a new package version and one approved non-debug signer", () => {
	const app = "package: name='com.netvibe.factory.staging' versionCode='20' versionName='test'";
	const cert = "Signer #1 certificate SHA-256 digest: "+pin+"\n";
	assert.equal(verifyAndroid(app,cert,pin.toUpperCase(),"19"),"20");
	assert.throws(()=>verifyAndroid(app.replace("staging","other"),cert,pin,"0"));
	assert.throws(()=>verifyAndroid(app+"\napplication-debuggable",cert,pin,"0"));
	assert.throws(()=>verifyAndroid(app,"Signer #1 certificate DN: CN=Android Debug\n"+cert,pin,"0"));
	assert.throws(()=>verifyAndroid(app,cert+cert,pin,"0"));
	assert.throws(()=>verifyAndroid(app,cert,other,"0"));
	assert.throws(()=>verifyAndroid(app,"",pin,"0"));
	for(const prior of ["20","21","-1","","1.1"])assert.throws(()=>verifyAndroid(app,cert,pin,prior));
});

test("Windows checks require a trusted signature from the pinned publisher", () => {
	verifyWindows({status:"Valid",cert:pin.toUpperCase()},pin);
	assert.throws(()=>verifyWindows({status:"Valid",cert:other},pin));
	assert.throws(()=>verifyWindows({status:"Valid",cert:""},pin));
	for(const status of ["NotSigned","NotTrusted","HashMismatch","UnknownError"])
		assert.throws(()=>verifyWindows({status,cert:pin},pin));
});
