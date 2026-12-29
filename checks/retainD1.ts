import { readFileSync, writeFileSync } from "node:fs";
import { loadKey, openSnapshot } from "../src/snapshots/format";

import {readExport} from "./archiveExport";
// Accept a bounded, local JSON result only. Never execute SQL supplied by an archive.
const [source, expected, input, output, ...extra] = process.argv.slice(2);
if (!source || !/^netvibe-factory-[a-z0-9-]+$/.test(source) || !input || !output ||
    !expected || new Date(expected).toISOString() !== expected || extra.length || process.stdin.isTTY)
    throw Error("Supply source, exact UTC timestamp, input JSON, new output path and key via stdin");
const {bytes}=readExport(source,expected,input);
const key = await loadKey(readFileSync(0,"utf8").trim());
const snapshot = await openSnapshot(bytes,key,source);
if(snapshot.created !== expected) throw Error("Wrong recovery point");
writeFileSync(output,bytes,{flag:"wx",mode:0o600,flush:true});
console.log(JSON.stringify({source,created:snapshot.created,bytes:bytes.length}));
