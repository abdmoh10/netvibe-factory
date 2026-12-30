import {readFileSync,lstatSync} from "node:fs";
import {validArchiveSize} from "../src/snapshots/format";

export function readExport(source:string,expected:string,input:string){
const stat = lstatSync(input);
if (!stat.isFile() || stat.size > 18 * 1024 * 1024) throw Error("Invalid export size");
const result = JSON.parse(readFileSync(input,"utf8"));
if (!Array.isArray(result) || result.length !== 1 || result[0]?.success !== true)
    throw Error("Expected one successful D1 query");
return {...decodeParts(source,expected,result[0].results),stat};
}

export function decodeParts(source:string,expected:string,rows:unknown){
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

return {path,bytes};
}
