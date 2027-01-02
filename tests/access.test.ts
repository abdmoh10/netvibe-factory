import assert from "node:assert/strict";
import test from "node:test";
import { allowed, type Scope } from "../src/access";

const s: Scope = {
	tenant: "a",
	branch: "one",
	industry: "mill",
	role: "store",
};
test("store can receive but cannot approve, sell or edit billing", () => {
	assert(allowed(s, "receive"));
	for (const action of ["release", "sell", "payment", "unknown"])
		assert(!allowed(s, action));
});
