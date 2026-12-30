// Read-only checks on a trusted build host. No signing keys or installation.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve, basename, join } = require("node:path");

function fingerprint(value) {
	assert.match(value, /^[0-9a-f]{64}$/i, "Supply a SHA-256 value as 64 hexadecimal digits");
	return value.toLowerCase();
}
function verifyAndroid(badging, signatures, approved, previous) {
	const id = badging.match(/^package: name='([^']+)' versionCode='(\d+)'/m);
	assert.equal(id?.[1], "com.netvibe.factory.staging", "Wrong Android package");
	assert(!/^application-debuggable\b/m.test(badging), "Debug APK");
	assert.match(previous, /^(0|[1-9]\d*)$/, "Expected previous version code or 0 for first install");
	assert(Number.isSafeInteger(Number(id[2])) && Number(id[2]) > Number(previous),
		"APK must advance the installed version code");
	const certificates = [...signatures.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]+)\s*$/gim)];
	assert.equal(certificates.length, 1, "Expected one APK signer");
	assert(!/CN=Android Debug/i.test(signatures), "Debug certificate");
	assert.equal(fingerprint(certificates[0][1]), fingerprint(approved), "Wrong APK signer");
	return id[2];
}
function verifyWindows(info, approved) {
	assert.equal(info.status, "Valid", "Untrusted or missing Windows signature");
	assert.equal(fingerprint(info.cert), fingerprint(approved), "Wrong Windows publisher");
}
function windowsInfo(file) {
	// Pass the path as data, never as PowerShell source.
	const command = [
		"$ErrorActionPreference='Stop'",
		"$env:PSModulePath=[IO.Path]::Combine($PSHOME,'Modules')",
		"Import-Module Microsoft.PowerShell.Security",
		"$s=Get-AuthenticodeSignature -LiteralPath $env:FACTORY_VERIFY_FILE",
		"$cert=''",
		"if ($s.SignerCertificate) { $cert=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($s.SignerCertificate.RawData)).Replace('-','') }",
		"@{status=$s.Status.ToString();cert=$cert} | ConvertTo-Json -Compress",
	].join("; ");
	return JSON.parse(execFileSync("pwsh.exe", ["-NoProfile","-NonInteractive","-Command",command], {
		encoding:"utf8", env:{...process.env,FACTORY_VERIFY_FILE:resolve(file)},
	}));
}
function androidInfo(file, tools) {
	const read = (tool,args) => execFileSync(join(tools,tool),[...args,resolve(file)],{encoding:"utf8"});
	return [read("aapt",["dump","badging"]),read("apksigner",["verify","--print-certs"])];
}
function digest(file) {
	return createHash("sha256").update(readFileSync(file)).digest("hex");
}
if (require.main === module) {
	const [platform, file, extra] = process.argv.slice(2);
	const approved = fingerprint(process.env.FACTORY_SIGNER_SHA256);
	const hashes = [digest(file)];
	// Bind approval to the exact artifacts, even if the publisher signs other products.
	assert.equal(hashes[0],fingerprint(process.env.FACTORY_PACKAGE_SHA256),"Unapproved package hash");
	if (platform === "android") {
		assert.match(file,/\.apk$/i);
		const info = androidInfo(file, process.env.FACTORY_ANDROID_BUILD_TOOLS);
		const version = verifyAndroid(...info, approved, extra);
		require("./android.cjs").verifyApk(resolve(file));
		console.log("Verified signed staging APK version",version);
	} else {
		assert.equal(platform,"windows");
		assert.equal(process.platform,"win32");
		assert.match(file,/\.exe$/i);
		assert.equal(basename(extra),"NetVibeFactory Staging.exe");
		hashes.push(digest(extra));
		assert.equal(hashes[1],fingerprint(process.env.FACTORY_EXE_SHA256),"Unapproved Windows executable hash");
		assert.notEqual(hashes[0],hashes[1],"Provide setup and unpacked application separately");
		verifyWindows(windowsInfo(file),approved);
		verifyWindows(windowsInfo(extra),approved);
		console.log("Both Windows signatures match the approved publisher");
	}
	assert.equal(digest(file),hashes[0]);
	if(platform==="windows")assert.equal(digest(extra),hashes[1]);
	console.log("Verified file SHA-256",...hashes);
}
module.exports = { verifyAndroid, verifyWindows, androidInfo, windowsInfo };
