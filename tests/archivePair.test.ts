import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {loadKey,seal,type Snapshot} from "../src/snapshots/format";

test("paired export drill requires matching, restorable copies before retaining ciphertext",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"factory-pair-"));
 try {
  const source="netvibe-factory-test",created="2025-02-01T00:15:00.000Z",secret="ab".repeat(32);
  const snapshot:Snapshot={source,created,version:1,rows:{sites:[],members:[],workplaces:[],invitations:[],journal:[],reviewers:[],offers:[],transfers:[]}};
  const key=await loadKey(secret);
  const a=join(dir,"a"),b=join(dir,"b"),out=join(dir,"point");
  const save=(file:string,data:Uint8Array)=>writeFileSync(file,JSON.stringify([{success:true,results:[{
   path:source+"/2025-02-01/11111111-1111-4111-8111-111111111111.nvfs",part:0,parts:1,payload:Buffer.from(data).toString("hex")
  }]}]));
  const run=(second=b)=>spawnSync(process.execPath,["--import","tsx","checks/drillPair.ts",source,created,a,second,out],{input:secret,encoding:"utf8"});
  const bytes=await seal(snapshot,key);
  save(a,bytes);
  save(b,await seal(snapshot,key));
  assert.equal(run().status,1);
  assert.equal(run(a).status,1);
  snapshot.rows.sites.push({invalid:"private"});
  const bad=await seal(snapshot,key);
  save(a,bad);save(b,bad);
  const failed=run();
  assert.equal(failed.status,1);
  assert.ok(!failed.stderr.includes("private"));
  assert.ok(!existsSync(out));
  save(a,bytes);save(b,bytes);
  const result=run();
  assert.equal(result.status,0,result.stderr);
  assert.equal(JSON.parse(result.stdout).created,created);
  assert.equal(run().status,1);
  assert.deepEqual(readFileSync(out),Buffer.from(bytes));
 } finally { rmSync(dir,{recursive:true,force:true}); }
});
