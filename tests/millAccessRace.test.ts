import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { api } from "../src/api";
import { local } from "./local";

const path = "/api/demo/mill";
const email = "wheatstore@staff.netvibefactory.invalid";

function fixture() {
	const db = new DatabaseSync(":memory:");
	local(db);
	function enroll() {
		const id = crypto.randomUUID();
		db.prepare("INSERT INTO invitations VALUES (?,'demo','mill',?,'store',0,NULL)").run(id,email);
		db.prepare("UPDATE invitations SET accepted='clerk' WHERE id=?").run(id);
		return id;
	}
	const invitation = enroll();
	const revoke = () => db.prepare("DELETE FROM invitations WHERE id=?").run(invitation);
	let before: ((sql:string) => void) | undefined;
	const app = api({
		async query(sql,...args) {
			before?.(sql);
			return db.prepare(sql).all(...args);
		},
	}, async uid => uid==="clerk" ? {uid,email,staff:true} : uid);
	return {
		db, invitation, revoke, enroll,
		interleave(when:string, change:()=>void) {
			before = sql => {
				if (!sql.includes(when)) return;
				before = undefined;
				change();
			};
		},
		request(uid:string, query:string, body?:object) {
			return app.request(path+query,{
				headers:{Authorization:uid},
				...(body ? {method:"POST",body:JSON.stringify(body)} : {}),
			});
		},
		count:()=>db.prepare("SELECT COUNT(*) AS n FROM journal").get()?.n,
	};
}

test("revoked invitation cannot receive a report grant between validation and append",async t=>{
	const f=fixture();
	t.after(()=>f.db.close());
	const grant={id:crypto.randomUUID(),command:{
		action:"financeAccess",invitation:f.invitation,enabled:true,previous:null,
	}};
	f.interleave("INSERT OR IGNORE INTO journal",()=>{f.revoke();f.enroll();});
	assert.equal((await f.request("owner","",grant)).status,409);
	assert.equal(f.count(),0);
	assert.equal((await f.request("owner","",grant)).status,403);
	assert.equal((await f.request("clerk","?finance=2026-01")).status,403);
});

test("owner roster checks access and journal revision with the team read",async t=>{
	const f=fixture();
	t.after(()=>f.db.close());
	f.revoke();
	assert.deepEqual(await (await f.request("owner","?finance=team")).json(),{team:[]});
	const id=f.enroll();
	f.interleave("SELECT guard.",()=>{
		f.db.prepare("INSERT INTO journal VALUES ('demo','mill',1,?,'owner',?,?)")
			.run(crypto.randomUUID(),new Date().toISOString(),JSON.stringify({
				action:"financeAccess",invitation:id,enabled:true,previous:null,
			}));
	});
	assert.equal((await f.request("owner","?finance=team")).status,409);
	const current=await f.request("owner","?finance=team");
	assert.equal(current.status,200);
	assert.match(await current.text(),/"enabled":true/);
	f.interleave("SELECT guard.",()=>{
		f.db.exec("DELETE FROM members WHERE tenant='demo' AND branch='mill' AND uid='owner'");
	});
	const denied=await f.request("owner","?finance=team");
	assert.equal(denied.status,403);
	assert.doesNotMatch(await denied.text(),/wheatstore/);
});

const intake=()=>({id:crypto.randomUUID(),command:{
	action:"receive",lot:"W",qty:100000,cents:10000,supplier:"Demo",expiry:"2099-02-01",
}});
test("same-role replacement during a wheat purchase cannot authorize the old request",async t=>{
	const f=fixture();
	t.after(()=>f.db.close());
	const purchase=intake();
	f.interleave("INSERT OR IGNORE INTO journal",()=>{f.revoke();f.enroll();});
	assert.equal((await f.request("clerk","?sync=1",purchase)).status,409);
	assert.equal(f.count(),0);
	for(let i=0;i<2;i++) assert.equal((await f.request("clerk","?sync=1",purchase)).status,200);
	assert.equal(f.count(),1);
});

for(const mode of ["read","inspect","duplicate"]) {
	test("revocation during journal replay blocks "+mode,async t=>{
		const f=fixture();
		t.after(()=>f.db.close());
		const purchase=intake();
		assert.equal((await f.request("clerk","",purchase)).status,200);
		f.interleave("ORDER BY seq LIMIT 200",()=>{f.revoke();f.enroll();});
		const result=mode==="inspect"
			? await f.request("clerk","?inspect=retry&sync=1",{checkId:purchase.id,command:purchase.command})
			: await f.request("clerk","?sync=1",mode==="duplicate"?purchase:undefined);
		assert.equal(result.status,403);
		assert.deepEqual(await result.json(),{error:"denied"});
		assert.equal(f.count(),1);
	});
}
