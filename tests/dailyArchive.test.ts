import {watchDaily} from "../checks/watchDaily";
import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync,readdirSync,statSync,readFileSync,writeFileSync,chmodSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes,randomUUID} from "node:crypto";
import {dailyArchive} from "../checks/dailyArchive";
import {archiveSchema} from "../src/snapshots/d1";
import {loadKey,seal,type Snapshot} from "../src/snapshots/format";

test("daily off-account pull verifies both pinned stores, restores and safely retries",{skip:process.platform!=="linux"},async()=>{
 const folder=mkdtempSync(join(tmpdir(),"factory-daily-"));
 const stores=[new DatabaseSync(":memory:"),new DatabaseSync(":memory:")];
 const secret=randomBytes(32).toString("hex");
 const key=await loadKey(secret);
 const source="netvibe-factory-production";
 const day="2026-12-30";
 const created=day+"T00:15:00.000Z";
 const now=Date.parse(day+"T01:31:00.000Z");
 const rows:Snapshot["rows"]={sites:[],members:[],workplaces:[],invitations:[],journal:[],reviewers:[],offers:[],transfers:[]};
 const bytes=await seal({source,created,version:1,rows},key);
 const path=source+"/"+day+"/"+randomUUID()+".nvfs";
 const file=join(folder,day+".nvfs");
 const ids=["76170743-f065-4ea2-864e-f0202a4a9e75","f7c8c014-9fe1-4d66-8663-209c760a0eb1"];
 const calls=new Set<number>();
 const send=async(url:string,init:RequestInit)=>{
  const index=ids.findIndex(id=>url==="https://api.cloudflare.com/client/v4/accounts/a5a4634df8fa7c2986136e0c2cf198d5/d1/database/"+id+"/query");
  assert(index>=0);
  calls.add(index);
  assert.equal(init.redirect,"error");
  assert.equal(init.method,"POST");
  assert.equal(new Headers(init.headers).get("Authorization"),"Bearer synthetic");
  const {sql,params}=JSON.parse(String(init.body));
  assert.match(sql,/^SELECT /);
  assert(!sql.includes(";"));
  const results=stores[index].prepare(sql).all(...params);
  return Response.json({success:true,result:[{success:true,results}]});
 };
 const run=(days=1,time=now)=>dailyArchive(folder,days,"synthetic",secret,time,send);
 try{
  for(const [index,db] of stores.entries()){
   db.exec(archiveSchema);
   const insert=db.prepare("INSERT INTO factory_archive VALUES (?,0,1,?)");
   insert.run(path,bytes);
   const verified=day+"T00:15:0"+(index+1)+".000Z";
   insert.run(path+".verified",Buffer.from(JSON.stringify({created,verified,path,bytes:bytes.length})));
  }
  chmodSync(folder,0o755);
  await assert.rejects(run(),/configuration/);
  chmodSync(folder,0o700);
  assert.equal(calls.size,0);
  await assert.rejects(run(1,now-120000),/Incomplete archive/);
  await assert.rejects(dailyArchive(folder,1,"synthetic",secret,now,async()=>new Response("",{status:403})),/read failed/);
  const update=stores[1].prepare("UPDATE factory_archive SET data=? WHERE path=?");
  update.run(randomBytes(bytes.length),path);
  await assert.rejects(run(),/pair mismatch/);
  update.run(bytes,path);
  await assert.rejects(dailyArchive(folder,1,"synthetic",randomBytes(32).toString("hex"),now,send));
  assert.deepEqual(readdirSync(folder),[]);
  const saved=await run();
  assert.equal(calls.size,2);
  assert.equal(saved.latest,created);
  assert.equal(saved.status,"retained");
  assert.equal(statSync(file).mode&0o777,0o600);
  assert(Buffer.from(bytes).equals(readFileSync(file)));
  const inode=statSync(file).ino;
  assert.equal((await run()).status,"unchanged");
  assert.equal(statSync(file).ino,inode);
  await assert.rejects(run(2),/2026-12-29/);
  const previous=await seal({source,created:"2026-12-29T00:15:00.000Z",version:1,rows},key);
  writeFileSync(join(folder,"2026-12-29.nvfs"),previous,{mode:0o600});
  const pair=await run(2);
  assert.equal(pair.days,2);
  // A failed pull and a missed invocation must both be visible at the deadline.
  const deadline=Date.parse(day+"T02:00:00.000Z");
  const receipt=join(folder,day+".success");
  const good={...saved,completed:day+"T01:45:10.000Z"};
  assert.throws(()=>watchDaily(folder,1,deadline));
  for(const invalid of [{...good,completed:day+"T02:01:00.000Z"},{...good,source:"staging"},
   {...good,sha256:"0".repeat(64)},{...good,latest:good.latest.replace("30T","29T")}]){
   writeFileSync(receipt,JSON.stringify(invalid));
   assert.throws(()=>watchDaily(folder,1,deadline));
  }
  writeFileSync(receipt,JSON.stringify(good));
  assert.equal(watchDaily(folder,1,deadline),day);
  assert.throws(()=>watchDaily(folder,2,deadline));
  assert.equal(watchDaily(folder,1,deadline+86400000-1),day);
  assert.throws(()=>watchDaily(folder,1,deadline+86400000));
  writeFileSync(receipt,JSON.stringify({...pair,completed:good.completed}));
  assert.equal(watchDaily(folder,2,deadline),day);
  const pathYesterday=join(folder,"2026-12-29.nvfs");
  writeFileSync(pathYesterday,randomBytes(previous.length));
  assert.throws(()=>watchDaily(folder,2,deadline),/Changed retention window/);
  writeFileSync(pathYesterday,previous);
  assert.equal(watchDaily(folder,2,deadline),day);
  writeFileSync(receipt,JSON.stringify(good));
  const other=randomBytes(bytes.length);
  writeFileSync(file,other);
  await assert.rejects(run(),/Existing point differs/);
  assert(other.equals(readFileSync(file)));
  assert.throws(()=>watchDaily(folder,1,deadline));
  assert.equal(readdirSync(folder).length,3);
 }finally{
  for(const db of stores)db.close();
  rmSync(folder,{recursive:true,force:true});
 }
});
