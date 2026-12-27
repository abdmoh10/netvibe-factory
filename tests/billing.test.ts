import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import test from "node:test";
import { billing, renew } from "../src/billing";
import { local } from "./local";

test("calendar month end", () => {
	assert.equal(renew("2028-01-31", 1), "2028-02-29");
	assert.equal(renew("2028-02-29", 12), "2029-02-28");
});
test("review is separate from ownership, single-use and retains submitted price", async () => {
	const storage = new DatabaseSync(":memory:");
	const db = local(storage);
	storage.exec("INSERT INTO reviewers VALUES ('second')");

	const call = (uid: string, body?: object, path = "/api/billing") =>
		db.request(path, {
			headers: { Authorization: uid },
			...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
		});
	const start = {
		action: "start",
		company: "Example",
		location: "A",
		industry: "mill",
	};
	const { tenant } = (await (
		await call("alice", start, "/api/setup")
	).json()) as { tenant: string };
	const report = {
		action: "submit",
		tenant,
		offer: "sample",
		method: "bank",
		reference: "Transfer123",
	};
	assert.equal((await call("eve", report)).status, 403);
	const { id } = (await (await call("alice", report)).json()) as { id: string };
	assert(id);
	assert.equal((await call("alice", report)).status, 403);
	assert.doesNotMatch(await (await call("eve")).text(), /TRANSFER123/);
	const decision = { action: "review", id, decision: "approved" };
	assert.equal((await call("alice", decision)).status, 403);
	assert.equal(
		(await call("reviewer", { action: "retire", id: "sample" })).status,
		200,
	);
	assert.equal((await call("reviewer", decision)).status, 200);
	assert.equal((await call("reviewer", decision)).status, 403);
	const check = "/api/billing?review=" + id;
	assert.doesNotMatch(
		await (await call("second", undefined, check)).text(),
		/TRANSFER123/,
	);
	assert.doesNotMatch(await (await call("reviewer")).text(), /TRANSFER123/);
	assert.match(
		await (await call("reviewer", undefined, check)).text(),
		/TRANSFER123/,
	);
	assert.doesNotMatch(
		await (await call("eve", undefined, check)).text(),
		/TRANSFER123/,
	);
	assert.equal(
		(await call("reviewer", undefined, "/api/billing?review=bad")).status,
		403,
	);
	const result = (await (await call("alice")).json()) as {
		transfers: { cents: number; until_day: string }[];
	};
	assert.equal(result.transfers[0].cents, 10000);
	assert(result.transfers[0].until_day);
	const own = (await (await call("reviewer", start, "/api/setup")).json()) as {
		tenant: string;
	};
	const plan = { action: "offer", name: "Three", months: 3, cents: 20000 };
	assert.equal((await call("alice", plan)).status, 403);
	const offer = (await (await call("reviewer", plan)).json()) as { id: string };
	const self = (await (
		await call("reviewer", {
			...report,
			tenant: own.tenant,
			offer: offer.id,
			reference: "T02",
		})
	).json()) as { id: string };
	assert(self.id);
	assert.equal(
		(await call("reviewer", { ...decision, id: self.id })).status,
		403,
	);
});

test("revocation during billing load prevents disclosure of pending transfers", async (t) => {
	const db = new DatabaseSync(":memory:");
	t.after(() => db.close());
	local(db);
	db.exec(
		"INSERT INTO workplaces VALUES ('tenant','main','Example','Main','alice','bakery'); INSERT INTO transfers(id,tenant,owner,plan,months,cents,method,reference,submitted) VALUES('test','tenant','alice','Demo',1,10000,'bank','PRIVATE','2026-12-27')",
	);
	let revoke = false;
	const read = () =>
		billing(
			{
				async query(sql, ...args) {
					const result = db.prepare(sql).all(...args);
					if (revoke && sql.includes("FROM offers"))
						db.exec("DELETE FROM reviewers");
					return result;
				},
			},
			"reviewer",
			undefined,
		);
	assert.match(JSON.stringify(await read()), /PRIVATE/);
	revoke = true;
	assert.doesNotMatch(JSON.stringify(await read()), /PRIVATE/);
});
