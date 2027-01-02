import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { api } from "../src/api";
import { local } from "./local";

function fixture() {
	const db=new DatabaseSync(":memory:");
	local(db);
	const ids:string[]=[];
	const pages:number[]=[];
	let revoke=false;
	const app=api({
		async query(sql,...args){
			const files=sql.includes("SELECT id,payload FROM journal");
			if(files && revoke && pages.length===1)
				db.exec("DELETE FROM members WHERE tenant='demo' AND branch='mill' AND uid='owner'");
			const rows=db.prepare(sql).all(...args);
			if(files) pages.push(rows.length);
			else if(sql.includes("FROM journal"))
				for(const row of rows) assert(!String(row.payload).includes('"attachment":'));
			return rows;
		}
	},async uid=>uid);
	const data=btoa("%PDF-"+"x".repeat(65531));
	const file={type:"pdf",data};
	const record=(i:number)=>({action:"archive",kind:"pastReport",recordDate:"2024-07-01",
		documentRef:"Q-"+i,details:"Sample",attachment:file});
	for(let i=0;i<25;i++){
		const id=crypto.randomUUID();
		ids.push(id);
		db.prepare("INSERT INTO journal VALUES ('demo','mill',?,?,'owner',?,?)")
			.run(i+1,id,"2025-01-01T00:00:00.000Z",JSON.stringify(record(i)));
	}
	function read(query="",uid="owner",body?:object){
		return app.request("/api/demo/mill"+query,{
			headers:{Authorization:uid},...(body?{method:"POST",body:JSON.stringify(body)}:{}),
		});
	}
	return {db,read,ids,pages,file,record,revoke:()=>{revoke=true;}};
}

test("mill replay leaves large private files in storage and limits full backup pages",async t=>{
	const f=fixture();
	t.after(()=>f.db.close());
	const listing=await (await f.read()).json() as {reportTypes:Record<string,string>};
	assert.deepEqual(Object.keys(listing.reportTypes),f.ids);
	assert(!JSON.stringify(listing).includes(f.file.data));
	assert.equal((await f.read("?sync=1","sales")).status,200);
	assert.equal((await f.read("?attachments=full","sales")).status,403);
	assert.equal((await f.read("?report="+f.ids[1],"store")).status,403);
	assert.equal((await f.read("?report="+crypto.randomUUID())).status,404);
	assert.deepEqual(f.pages,[]);
	assert.deepEqual(await (await f.read("?report="+f.ids[2])).json(),f.file);
	const backup=await (await f.read("?attachments=full")).json() as {events:{id:string;command:unknown}[]};
	assert.deepEqual(f.pages,[1,12,12,1]);
	assert.equal(backup.events.length,25);
	backup.events.forEach((event,i)=>{
		assert.equal(event.id,f.ids[i]);
		assert.deepEqual(event.command,f.record(i));
	});
});

test("revocation between pages withholds the entire owner backup",async t=>{
	const f=fixture();
	t.after(()=>f.db.close());
	f.revoke();
	const response=await f.read("?attachments=full");
	assert.equal(response.status,403);
	assert.deepEqual(await response.json(),{error:"denied"});
	assert.deepEqual(f.pages,[12,0]);
});

test("a lost report response requires identical file bytes and keeps inspection private",async t=>{
	const db=new DatabaseSync(":memory:");
	t.after(()=>db.close());
	const app=local(db);
	const id=crypto.randomUUID();
	const command={action:"archive",kind:"pastReport",recordDate:"2024-01-01",documentRef:"M",details:"Sample",
		attachment:{type:"pdf",data:btoa("%PDF-A")}};
	const send=(body:object,query="")=>app.request("/api/demo/mill?upload=report"+query,{
		method:"POST",headers:{Authorization:"owner"},body:JSON.stringify(body),
	});
	for(let i=0;i<2;i++)assert.equal((await send({id,command})).status,200);
	const changed={...command,attachment:{type:"pdf",data:btoa("%PDF-B")}};
	assert.equal((await send({id,command:changed})).status,409);
	assert.equal((await send({id,command:{...command,attachment:undefined}})).status,409);
	const check=await send({checkId:id,command},"&inspect=retry");
	assert.equal(check.status,200);
	const result=await check.text();
	assert.match(result,/"status":"saved"/);
	assert(!result.includes(command.attachment.data));
	assert.equal((await send({checkId:id,command:changed},"&inspect=retry")).status,409);
	assert.equal(db.prepare("SELECT COUNT(*) AS n FROM journal").get()?.n,1);
});
