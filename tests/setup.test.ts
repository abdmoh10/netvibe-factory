import assert from "node:assert/strict";
import test from "node:test";
import { local } from "./local";

test("onboarding, scoped invitation, acceptance and revocation", async () => {
	const db = local();
	const call = (uid: string, body?: object, url = "/api/setup") =>
		db.request(url, {
			headers: { Authorization: uid },
			...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
		});
	const start = {
		action: "start",
		company: "A",
		location: "One",
		industry: "bakery",
	};
	const site = (await (await call("alice", start)).json()) as {
		tenant: string;
		branch: string;
	};
	assert(site.tenant);
	assert.equal((await call("alice", start)).status, 403);
	assert.equal(
		(await call("alice", { ...site, action: "expand", location: "Two" }))
			.status,
		200,
	);
	const invite = {
		...site,
		action: "invite",
		email: "BOB@example.org",
		role: "sales",
	};
	assert.equal((await call("eve", invite)).status, 403);
	assert.equal((await call("alice", { ...invite, role: "owner" })).status, 403);
	const { id } = (await (await call("alice", invite)).json()) as { id: string };
	assert(id);
	assert.match(await (await call("bob")).text(), /One/);
	const accept = { action: "accept", id };
	assert.equal((await call("eve", accept)).status, 403);
	assert.equal((await call("bob", accept)).status, 200);
	assert.equal((await call("bob", accept)).status, 403);
	const path = `/api/${site.tenant}/main`;
	assert.equal((await call("bob", undefined, path)).status, 200);
	assert.doesNotMatch(
		await (await call("bob", undefined, "/api")).text(),
		/Two/,
	);
	assert.equal(
		(await call("bob", { ...site, action: "expand", location: "Three" }))
			.status,
		403,
	);
	const revoke = { ...site, action: "revoke", id };
	assert.equal((await call("eve", revoke)).status, 403);
	assert.equal((await call("alice", revoke)).status, 200);
	assert.equal((await call("bob", undefined, path)).status, 403);
});
