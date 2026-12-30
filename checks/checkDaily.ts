import {watchDaily} from "./watchDaily";

try{
 const [folder,days,...extra]=process.argv.slice(2);
 if(!folder||extra.length||!/^\d{1,3}$/.test(days))throw Error("Invalid arguments");
 console.log("Factory daily retention receipt verified",watchDaily(folder,Number(days),Date.now()));
}catch{
 console.error("Factory retention alert. Missing or invalid daily result or retained file.");
 process.exitCode=1;
}
