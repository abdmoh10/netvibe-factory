import {createHash} from "node:crypto";
import {closeSync,constants,fstatSync,openSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {requiredArchiveDay} from "../src/snapshots/deadline";
import {coverageHash,readPoint} from "./retention";

// The independent check gives the 01:45 UTC pull until 02:00 UTC.
// No token or snapshot key is available to this process.
export function watchDaily(folder:string,days:number,now:number){
 if(process.platform!=="linux"||!constants.O_NOFOLLOW||!Number.isInteger(days)||days<1||days>366)
  throw Error("Invalid retention watch configuration");
 const due=(offset:number)=>requiredArchiveDay(now-30*60000,offset);
 const day=due(0);
 const fd=openSync(join(folder,day+".success"),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const stat=fstatSync(fd);
  if(!stat.isFile()||stat.size>1024||!stat.size)throw Error("Invalid receipt");
  const receipt=JSON.parse(readFileSync(fd,"utf8"));
  const valid=(value:string,date:string)=>new Date(value).toISOString()===value&&value.slice(0,10)===date;
  if(receipt.source!=="netvibe-factory-production"||receipt.days!==days||
     !["retained","unchanged"].includes(receipt.status)||
     !valid(receipt.latest,day)||!valid(receipt.oldest,due(days-1))||
     Date.parse(receipt.latest)>Date.parse(receipt.completed)||
     new Date(receipt.completed).toISOString()!==receipt.completed||
     Date.parse(receipt.completed)>now||requiredArchiveDay(Date.parse(receipt.completed))!==day||
     (days===1&&receipt.latest!==receipt.oldest))
   throw Error("Stale or incomplete receipt");
  const latest=readPoint(join(folder,day+".nvfs"));
  const digest=createHash("sha256").update(latest).digest("hex");
  if(digest!==receipt.sha256)throw Error("Changed retained file");
  const windowHash=coverageHash();
  windowHash.add(day,latest);
  for(let i=1;i<days;i++)windowHash.add(due(i),readPoint(join(folder,due(i)+".nvfs")));
  if(windowHash.finish()!==receipt.windowSha256)throw Error("Changed retention window");
  return day;
 }finally{closeSync(fd);}
}
