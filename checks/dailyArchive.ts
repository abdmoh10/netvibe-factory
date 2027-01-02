import {randomUUID,createHash} from "node:crypto";
import {lstatSync,linkSync,unlinkSync,writeFileSync,realpathSync} from "node:fs";
import {join,isAbsolute} from "node:path";
import {requiredArchiveDay} from "../src/snapshots/deadline";
import {validArchiveSize,loadKey} from "../src/snapshots/format";
import {decodeParts} from "./archiveExport";
import {drillArchive} from "./serverRecovery";
import {coverageHash,checkRetention,readPoint} from "./retention";

const source="netvibe-factory-production";
const account="a5a4634df8fa7c2986136e0c2cf198d5";
// Pinned archive destinations only. Never accept an endpoint or SQL from a marker.
const stores=["76170743-f065-4ea2-864e-f0202a4a9e75","f7c8c014-9fe1-4d66-8663-209c760a0eb1"];

type Transport=(url:string,init:RequestInit)=>Promise<Response>;

async function download(id:string,token:string,day:string,now:number,send:Transport){
 const url="https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+id+"/query";
 async function one(sql:string,params:string[]){
  const response=await send(url,{
   method:"POST",redirect:"error",signal:AbortSignal.timeout(30000),
   headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
   body:JSON.stringify({sql,params}),
  });
  if(!response.ok)throw Error("Archive read failed");
  const body=await response.json() as {success:boolean;result:{success:boolean;results:Record<string,unknown>[]}[]};
  const query=body.result?.[0];
  if(body.success!==true||!Array.isArray(body.result)||body.result.length!==1||
     query?.success!==true||!Array.isArray(query.results)||query.results.length!==1)
   throw Error("Incomplete archive response");
  return query.results[0];
 }
 const prefix=source+"/"+day+"/";
 const row=await one(`SELECT path,parts,CAST(data AS TEXT) AS marker FROM factory_archive
  WHERE path GLOB ? AND part=0
  ORDER BY json_extract(CAST(data AS TEXT),'$.created') DESC,path DESC LIMIT 1`,[prefix+"*.nvfs.verified"]);
 if(row.parts!==1||typeof row.marker!=="string"||row.marker.length>2048)throw Error("Invalid marker");
 const m=JSON.parse(row.marker);
 if(typeof m.path!=="string"||!m.path.startsWith(prefix)||!/^[-0-9a-f]{36}\.nvfs$/.test(m.path.slice(prefix.length))||
    row.path!==m.path+".verified"||!validArchiveSize(m.bytes)||
    new Date(m.created).toISOString()!==m.created||m.created.slice(0,10)!==day||
    new Date(m.verified).toISOString()!==m.verified||m.verified<m.created||Date.parse(m.verified)>now)
  throw Error("Wrong marker");
 const count=Math.ceil(m.bytes/524288);
 const rows=[];
 for(let i=0;i<count;i++){
  const part=await one(`SELECT path,part,parts,hex(data) AS payload FROM factory_archive
   WHERE path=? AND part=? AND (part<>0 OR parts=(SELECT count(*) FROM factory_archive WHERE path=?))`,
   [m.path,String(i),m.path]);
  rows.push(part);
 }
 const point=decodeParts(source,m.created,rows);
 if(point.bytes.length!==m.bytes)throw Error("Wrong archive length");
 return {...point,created:m.created};
}

function publish(folder:string,day:string,bytes:Uint8Array){
 const path=join(folder,day+".nvfs");
 const temporary=join(folder,"."+randomUUID()+".tmp");
 writeFileSync(temporary,bytes,{flag:"wx",mode:0o600,flush:true});
 try{
  try {linkSync(temporary,path);}
  catch(error){
   if((error as NodeJS.ErrnoException).code!=="EEXIST")throw error;
   if(!Buffer.from(bytes).equals(readPoint(path)))throw Error("Existing point differs");
   return "unchanged";
  }
  return "retained";
 }finally{unlinkSync(temporary);}
}

export async function dailyArchive(folder:string,days:number,token:string,secret:string,now:number,send:Transport){
 const stat=lstatSync(folder);
 if(process.platform!=="linux"||!isAbsolute(folder)||realpathSync(folder)!==folder||
    !stat.isDirectory()||stat.uid!==process.getuid?.()||(stat.mode&0o077)!==0||
    !Number.isInteger(days)||days<1||days>366||!token||/\s/.test(token))
  throw Error("Invalid retention configuration");
 const key=await loadKey(secret);
 const day=requiredArchiveDay(now);
 const a=await download(stores[0],token,day,now,send);
 const b=await download(stores[1],token,day,now,send);
 if(a.path!==b.path||a.created!==b.created||!Buffer.from(a.bytes).equals(b.bytes))
  throw Error("Archive pair mismatch");
 const point=await drillArchive(a.bytes,key,source,day,now);
 if(point.created!==a.created||now-Date.parse(point.created)>36*3600000)throw Error("Wrong snapshot time");
 const status=publish(folder,day,a.bytes);
 // Preserve today's verified point even when an earlier day is missing.
 const windowHash=coverageHash();
 const coverage=await checkRetention(source,folder,days,secret,now,windowHash);
 return {...coverage,windowSha256:windowHash.finish(),status,sha256:createHash("sha256").update(a.bytes).digest("hex")};
}
