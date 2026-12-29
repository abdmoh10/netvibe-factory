import {readFileSync} from "node:fs";
import {checkRetention} from "./retention";

try{
 const [source,folder,days,...extra]=process.argv.slice(2);
 if(extra.length||process.stdin.isTTY||!/^\d{1,3}$/.test(days))throw Error("Invalid arguments");
 const result=await checkRetention(source,folder,Number(days),readFileSync(0,"utf8").trim(),Date.now());
 console.log(JSON.stringify({status:"verified",...result}));
}catch(error){
 const detail=error instanceof Error&&/^Retention verification failed for \d{4}-\d{2}-\d{2}$/.test(error.message)
  ?error.message:"Check source, private folder, day count and key input";
 console.error(JSON.stringify({status:"failed",detail}));
 process.exitCode=1;
}
