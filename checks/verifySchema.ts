import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { schemaPreflight } from "./schemaPreflight";
import { migrate } from "./serverRecovery";

const account = "a5a4634df8fa7c2986136e0c2cf198d5";
const database = "331cff2c-e791-4932-9fd0-fb39039810d4";
const url = `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`;

export async function verifySchema(commit: string, token: string, send: typeof fetch) {
 if (!/^[a-f0-9]{40}$/.test(commit) || !token || /\s/.test(token))
  throw Error("Invalid input");
 const sql = schemaPreflight();
 const reference = new DatabaseSync(":memory:");
 const expected = new Set<string>();
 try {
  migrate(reference);
  for (const row of reference.prepare(sql).all()) {
   if (row.result !== "match") throw Error("Invalid local reference");
   expected.add(JSON.stringify([row.kind,row.object_name]));
  }
 } finally {
  reference.close();
 }
 const count = expected.size;
 if (!count) throw Error("Empty schema");
 try {
  const response = await send(url, {
   method:"POST", redirect:"error", signal:AbortSignal.timeout(30000),
   headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
   body:JSON.stringify({sql,params:[]}),
  });
  if (!response.ok || response.redirected) throw Error();
  const body = await response.json() as {
   success:boolean; result:{success:boolean;results:Record<string,unknown>[];meta?:{rows_written?:number}}[];
  };
  const query = body.result?.[0];
  if (body.success !== true || !Array.isArray(body.result) || body.result.length !== 1 ||
      query?.success !== true || !Array.isArray(query.results) || query.results.length !== count ||
      query.meta?.rows_written !== 0) throw Error();
  for (const row of query.results) {
   if (row.result !== "match" || !expected.delete(JSON.stringify([row.kind,row.object_name]))) throw Error();
  }
  if (expected.size) throw Error();
 } catch {
  throw Error("Production schema unverified. Check access and compare manually.");
 }
 return {account,database,commit,checkedAt:new Date().toISOString(),matches:count,
  querySha256:createHash("sha256").update(sql).digest("hex")};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 try {
  const git = (...args:string[]) => execFileSync("git",args,{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
  const commit=git("rev-parse","--verify","HEAD");
  if (process.argv.length!==3 || process.argv[2]!==commit || git("status","--porcelain"))
   throw Error();
  const evidence=await verifySchema(commit,readFileSync(3,"utf8").trim(),fetch);
  if (git("rev-parse","--verify","HEAD")!==commit || git("status","--porcelain")) throw Error();
  console.log(JSON.stringify(evidence));
 } catch {
  console.error("Factory production schema unverified. Check clean checkout, revision, read access and schema.");
  process.exitCode=1;
 }
}
