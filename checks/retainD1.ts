import { readFileSync, statSync, writeFileSync } from "node:fs";
import { loadKey, openSnapshot, validArchiveSize } from "../src/snapshots/format";

// Accept a bounded, local JSON result only. Never execute SQL supplied by an archive.
const [source, expected, input, output, ...extra] = process.argv.slice(2);
if (!source || !/^netvibe-factory-[a-z0-9-]+$/.test(source) || !input || !output ||
    !expected || new Date(expected).toISOString() !== expected || extra.length || process.stdin.isTTY)
    throw Error("Supply source, exact UTC timestamp, input JSON, new output path and key via stdin");
const stat = statSync(input);
if (!stat.isFile() || stat.size > 18 * 1024 * 1024) throw Error("Invalid export size");
const result = JSON.parse(readFileSync(input,"utf8"));
if (!Array.isArray(result) || result.length !== 1 || result[0]?.success !== true)
    throw Error("Expected one successful D1 query");
const rows = result[0].results;
if (!Array.isArray(rows) || rows.length < 1 || rows.length > 17) throw Error("Invalid part count");
const path = rows[0]?.path;
const prefix = source + "/" + expected.slice(0,10) + "/";
if (typeof path !== "string" || !path.startsWith(prefix) ||
    !/^[0-9a-f-]{36}\.nvfs$/.test(path.slice(prefix.length))) throw Error("Unexpected archive path");
const chunks = rows.map((row,index)=>{
    if(row?.path !== path || row.part !== index || row.parts !== rows.length ||
        typeof row.payload !== "string" || !row.payload.length || row.payload.length > 1048576 ||
        row.payload.length % 2 || (index < rows.length-1 && row.payload.length !== 1048576) ||
        !/^[0-9a-f]+$/i.test(row.payload)) throw Error("Invalid or missing archive part");
    return Buffer.from(row.payload,"hex");
});
const bytes = new Uint8Array(Buffer.concat(chunks));
if (!validArchiveSize(bytes.length)) throw Error("Invalid snapshot size");
const key = await loadKey(readFileSync(0,"utf8").trim());
const snapshot = await openSnapshot(bytes,key,source);
if(snapshot.created !== expected) throw Error("Wrong recovery point");
writeFileSync(output,bytes,{flag:"wx",mode:0o600,flush:true});
console.log(JSON.stringify({source,created:snapshot.created,bytes:bytes.length}));
