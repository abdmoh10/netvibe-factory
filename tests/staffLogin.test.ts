import test from "node:test";
import assert from "node:assert/strict";
import { staffAddress, staffName } from "../src/staffLogin";
test("staff usernames normalize without aliasing owner emails", () => {
	assert.equal(staffName(staffAddress(" Mill22 ")), "mill22");
	assert.equal(staffName("owner@example.org"), "");
	for (const bad of [
		"",
		"ab",
		"staff user",
		"owner@example.org",
		"a".repeat(33),
		"a@staff.netvibefactory.invalid",
	])
		assert.throws(() => staffAddress(bad));
});
