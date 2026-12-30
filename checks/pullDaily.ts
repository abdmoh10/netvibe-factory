import {writeFileSync,linkSync,unlinkSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {join} from "node:path";
import {readFileSync} from "node:fs";
import {dailyArchive} from "./dailyArchive";

try {
 const [folder,days,...extra]=process.argv.slice(2);
 if((extra.length&&!(extra.length===1&&extra[0]==="--receipt"))||process.stdin.isTTY||!/^\d{1,3}$/.test(days))throw Error("Invalid arguments");
 const token=readFileSync(3,"utf8").trim();
 const secret=readFileSync(0,"utf8").trim();
 const result=await dailyArchive(folder,Number(days),token,secret,Date.now(),fetch);
 const output=JSON.stringify({...result,completed:new Date().toISOString()});
 if(extra.length){
  const path=join(folder,result.latest.slice(0,10)+".success");
  const temp=join(folder,"."+randomUUID()+".tmp");
  writeFileSync(temp,output,{flag:"wx",mode:0o600,flush:true});
  try{linkSync(temp,path);}
  catch(error){
   if((error as NodeJS.ErrnoException).code!=="EEXIST")throw error;
   const prior=JSON.parse(readFileSync(path,"utf8"));
   for(const field of ["source","latest","oldest","sha256","windowSha256","days"] as const)
    if(prior[field]!==result[field])throw Error("Receipt conflict");
  }finally{unlinkSync(temp);}
 }
 console.log(output);
} catch {
 console.error("Factory daily retention failed. Check archive pair, private directory, credentials and previous days.");
 process.exitCode=1;
}
