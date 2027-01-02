import test from "node:test";
import assert from "node:assert/strict";
import { nativeTarget } from "../src/nativeTarget";
import { stagingURL } from "../src/native";
import { local } from "./local";
test("bundled clients pin requests to the staging Worker", () => {
	const origin = "https://netvibefactory-staging.netvibefactory.workers.dev";
	const fixture = "https://netvibefactory-staging.synthetic.workers.dev";
	assert(nativeTarget(fixture, "1:123:web:abc", "synthetic"));
	assert(!nativeTarget(origin, "1:123:web:abc", "synthetic"));
	assert(!nativeTarget(fixture, "1:123:web:abc", "other"));
	assert(!nativeTarget(fixture, "1:456:web:abc", "synthetic"));
	assert(!nativeTarget(fixture, "1:456:web:abc", "other"));
	assert.equal(
		stagingURL(origin, "/api/demo/main?upload=report"),
		origin + "/api/demo/main?upload=report",
	);
	for (const url of [
		fixture,
		"https://netvibefactory-staging.other.workers.dev",
		origin + ".example.com",
		origin.replace("https", "http"),
		"https://example.com",
	])
		assert.throws(() => stagingURL(url, "/api"));
	for (const path of [
		"/api/../private",
		"//example.com",
		"https://example.com",
		"/other",
	])
		assert.throws(() => stagingURL(origin, path));
});
test("native preflight permits only Factory origins and still requires authentication", async () => {
	const api = local();
	for (const origin of [
		"https://netvibefactory.localhost",
		"factory://desktop",
		"null",
		"https://other.localhost",
	]) {
		for (const path of ["/api", "/api/demo/bakery"]) {
			const headers = {
				Origin: origin,
				"Access-Control-Request-Method": "POST",
				"Access-Control-Request-Headers": "authorization,x-factory-role",
			};
			const res = await api.request(path, { method: "OPTIONS", headers });
			assert.equal(
				res.headers.get("Access-Control-Allow-Origin"),
				origin === "null" || origin === "https://other.localhost"
					? null
					: origin,
			);
			assert.equal((await api.request(path, { headers })).status, 401);
		}
	}
});
