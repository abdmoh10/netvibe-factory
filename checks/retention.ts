import {createHash} from "node:crypto";
import {closeSync,constants,fstatSync,openSync,readSync} from "node:fs";
import {requiredArchiveDay} from "../src/snapshots/deadline";
import {join} from "node:path";
import {loadKey,validArchiveSize} from "../src/snapshots/format";
import {drillArchive} from "./serverRecovery";

export function readPoint(path:string){
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const stat=fstatSync(fd);
  if(!stat.isFile()||!validArchiveSize(stat.size))throw Error("Invalid archive");
  const bytes=new Uint8Array(stat.size);
  for(let offset=0;offset<bytes.length;){
   const n=readSync(fd,bytes,offset,bytes.length-offset,null);
   if(!n)throw Error("Short archive");
   offset+=n;
  }
  if(fstatSync(fd).size!==bytes.length)throw Error("Changed archive");
  return bytes;
 }finally{closeSync(fd);}
}

// Fixed-width UTC day and binary digest, newest first.
export function coverageHash(){
 const hash=createHash("sha256").update("Factory coverage v1\n");
 return {
  add(day:string,bytes:Uint8Array){
   hash.update(day).update(createHash("sha256").update(bytes).digest());
  },
  finish(){return hash.digest("hex");}
 };
}

// Run after the 01:30 UTC pair check. The caller must specify the retention
// window explicitly. An older file can never substitute for a missing day.
export async function checkRetention(source:string,folder:string,days:number,secret:string,now:number,coverage?:ReturnType<typeof coverageHash>){
 if(!/^netvibe-factory-[a-z0-9-]+$/.test(source)||!folder||!Number.isInteger(days)||days<1||days>366||
    !Number.isFinite(now)||!constants.O_NOFOLLOW)throw Error("Invalid retention configuration");
 const key=await loadKey(secret);
 const points=[];
 for(let offset=0;offset<days;offset++){
  const date=requiredArchiveDay(now,offset);
  try{
   const bytes=readPoint(join(folder,date+".nvfs"));
   coverage?.add(date,bytes);
   const point=await drillArchive(bytes,key,source,date,now);
   if(!offset&&now-Date.parse(point.created)>36*3600000)throw Error("Stale");
   points.push(point);
  }catch{
   // Never surface private journal data, key material, or filesystem paths.
   throw Error("Retention verification failed for "+date);
  }
 }
 return {source,days,latest:points[0].created,oldest:points[points.length-1].created};
}
