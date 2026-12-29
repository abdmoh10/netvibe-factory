import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {loadKey} from "../src/snapshots/format";
import {readExport} from "./archiveExport";
import {drillArchive} from "./serverRecovery";

try {
 const [source,expected,primary,replica,destination,...extra]=process.argv.slice(2);
 if(extra.length||process.stdin.isTTY||!destination||!/^netvibe-factory-[a-z0-9-]+$/.test(source)||
    new Date(expected).toISOString()!==expected) throw Error("Invalid arguments");
 const a=readExport(source,expected,primary);
 const b=readExport(source,expected,replica);
 if((a.stat.dev===b.stat.dev && a.stat.ino===b.stat.ino)||a.path!==b.path||
    !Buffer.from(a.bytes).equals(b.bytes)) throw Error("Pair mismatch");
 const key=await loadKey(readFileSync(0,"utf8").trim());
 const point=await drillArchive(a.bytes,key,source,expected.slice(0,10),Date.now());
 if(point.created!==expected) throw Error("Wrong instant");
 const sha256=createHash("sha256").update(a.bytes).digest("hex");
 writeFileSync(destination,a.bytes,{flag:"wx",mode:0o600,flush:true});
 console.log(JSON.stringify({...point,sha256,bytes:a.bytes.length,status:"pair-restored-in-memory"}));
} catch {
 console.error("Pair drill failed. Check distinct exports, UTC instant, key, restore integrity and unused destination.");
 process.exitCode=1;
}
