import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";
const { verifyFiles } = createRequire(import.meta.url)("../checks/android.cjs");
test("Android rejects damaged, missing and unlisted offline assets", () => {
	const file = Buffer.from("synthetic");
	const path = "/assets/Workspace-test.js";
	const manifest = {
		[path]: createHash("sha256").update(file).digest("base64"),
	};
	const names = ["Workspace-test.js"];
	verifyFiles(manifest, names, () => file);
	assert.throws(() =>
		verifyFiles(manifest, names, () => Buffer.from("damaged")),
	);
	assert.throws(() => verifyFiles({}, names, () => file));
	assert.throws(() =>
		verifyFiles(manifest, [...names, "unexpected.js"], () => file),
	);
});
