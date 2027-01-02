import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { schemaPreflight } from "../checks/schemaPreflight";
import { migrate } from "../checks/serverRecovery";

test("Factory schema comparison detects changed protections even at identical object counts", () => {
	const db = new DatabaseSync(":memory:");
	try {
		const sql = schemaPreflight();
		assert.doesNotMatch(sql, /;|\b(?:insert|delete|update|create|alter|drop|pragma|attach)\b/i);
		const check = () => db.prepare(sql).all();
		assert.equal(check().length, 14);
		assert(check().every(row => row.result === "missing"));
		migrate(db);
		db.exec("CREATE TABLE _cf_KV(k TEXT); CREATE TABLE _cf_METADATA(k TEXT); CREATE TABLE d1_migrations(id INTEGER);");
		db.exec("INSERT INTO reviewers VALUES('private-synthetic-value')");
		db.exec("PRAGMA query_only=ON");
		assert(check().every(row => row.result === "match"));
		assert(!JSON.stringify(check()).includes("private-synthetic-value"));
		db.exec("PRAGMA query_only=OFF");
		db.exec("DROP INDEX one_pending; CREATE INDEX one_pending ON transfers(tenant)");
		db.exec("DROP TRIGGER revoke_staff; CREATE TRIGGER revoke_staff AFTER DELETE ON invitations BEGIN SELECT 1; END");
		db.exec("ALTER TABLE offers ADD COLUMN missing_review TEXT");
		assert.deepEqual(check().filter(row=>row.result==="changed").map(row=>row.object_name),
			["one_pending","offers","revoke_staff"]);
		db.exec("CREATE TRIGGER additional AFTER INSERT ON members BEGIN SELECT 1; END");
		assert.equal(check().find(row=>row.object_name==="additional")?.result, "unexpected");
	} finally {
		db.close();
	}
});
