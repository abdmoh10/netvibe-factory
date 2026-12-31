import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { verifySchema } from "../checks/verifySchema";
import { migrate } from "../checks/serverRecovery";
import { schemaPreflight } from "../checks/schemaPreflight";

test("Pinned production comparison requires every distinct protection and no writes",async()=>{
 const db=new DatabaseSync(":memory:");
 try {
  migrate(db);
  db.exec("PRAGMA query_only=ON");
  const commit="a".repeat(40);
  const run=(send:typeof fetch)=>verifySchema(commit,"synthetic",send);
  const rows=db.prepare(schemaPreflight()).all();
  const query={success:true,results:rows,meta:{rows_written:0}};
  const evidence=await run(async(url,init)=>{
   assert.equal(url,"https://api.cloudflare.com/client/v4/accounts/a5a4634df8fa7c2986136e0c2cf198d5/d1/database/331cff2c-e791-4932-9fd0-fb39039810d4/query");
   assert.equal(init?.redirect,"error");
   const {sql}=JSON.parse(String(init?.body));
   assert.equal(sql,schemaPreflight());
   return Response.json({success:true,result:[{...query,results:db.prepare(sql).all().reverse()}]});
  });
  assert.equal(evidence.matches,14);
  assert.equal(evidence.commit,commit);
  assert.match(evidence.querySha256,/^[a-f0-9]{64}$/);
  assert(!JSON.stringify(evidence).includes("synthetic"));
  for(const result of [[],[query,query],[{...query,success:false}],[{...query,meta:{rows_written:1}}],
   [{...query,results:rows.slice(1)}],[{...query,results:[rows[1],...rows.slice(1)]}],
   [{...query,results:[{...rows[0],result:"changed"},...rows.slice(1)]}]])
   await assert.rejects(run(async()=>Response.json({success:true,result})),/unverified/);
  await assert.rejects(run(async()=>{throw Error("synthetic");}),{message:/^Production schema unverified\. Check access and compare manually\.$/});
  db.exec("PRAGMA query_only=OFF");
  db.exec("CREATE TABLE extra(id INTEGER)");
  await assert.rejects(run(async()=>Response.json({success:true,result:[{...query,results:db.prepare(schemaPreflight()).all()}]})),/unverified/);
 } finally {db.close();}
});
