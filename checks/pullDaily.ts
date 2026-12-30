import {readFileSync} from "node:fs";
import {dailyArchive} from "./dailyArchive";

try {
 const [folder,days,...extra]=process.argv.slice(2);
 if(extra.length||process.stdin.isTTY||!/^\d{1,3}$/.test(days))throw Error("Invalid arguments");
 const token=readFileSync(3,"utf8").trim();
 const secret=readFileSync(0,"utf8").trim();
 console.log(JSON.stringify(await dailyArchive(folder,Number(days),token,secret,Date.now(),fetch)));
} catch {
 console.error("Factory daily retention failed. Check archive pair, private directory, credentials and previous days.");
 process.exitCode=1;
}
