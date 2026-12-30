import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { api } from "../src/api";
import { staffAddress } from "../src/staffLogin";
import { local } from "./local";

test("a staff invitation removed during a mill report read invalidates the result", async () => {
	const db = new DatabaseSync(":memory:");
	try {
		const staff = {uid:"sales-reader",email:staffAddress("reports"),staff:true};
		const invitation = crypto.randomUUID();
		const owner = local(db);
		const path = "/api/demo/mill";
		db.prepare("INSERT INTO invitations VALUES (?,'demo','mill',?,'sales',?,NULL)")
			.run(invitation,staff.email,Date.now()+60000);
		db.prepare("UPDATE invitations SET accepted=? WHERE id=?").run(staff.uid,invitation);
		const response = await owner.request(path,{
			method:"POST",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},
			body:JSON.stringify({id:crypto.randomUUID(),command:{
				action:"financeAccess",invitation,enabled:true,previous:null,
			}}),
		});
		assert.equal(response.status,200);
		let revoked = false;
		const app = api({
			async query(sql,...args) {
				const rows = db.prepare(sql).all(...args);
				if (!revoked && sql.startsWith("SELECT i.id,i.email") && rows.length) {
					// Revoking an invitation removes the membership without a journal append.
					db.prepare("DELETE FROM invitations WHERE id=?").run(invitation);
					revoked = true;
				}
				return rows;
			},
		}, async () => staff);
		const report = await app.request(path+"?finance=2025-12",{
			headers:{Authorization:"Bearer sales-reader","X-Factory-Role":"sales"},
		});
		assert(revoked);
		assert.equal(report.status,403);
		assert.deepEqual(await report.json(),{error:"denied"});
		assert.equal(report.headers.get("Cache-Control"),"private, no-store");
	} finally {
		db.close();
	}
});
