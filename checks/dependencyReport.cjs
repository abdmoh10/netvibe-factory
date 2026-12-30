// Report only. Installation scope alone does not prove browser or Worker inclusion.
const {spawnSync}=require("node:child_process");
const {packages}=require("../package-lock.json");
const audit=spawnSync("npm",["audit","--json"],{encoding:"utf8",timeout:45000});
let report;
try{ report=JSON.parse(audit.stdout); }catch{ report=null; }
if(!report?.vulnerabilities||![0,1].includes(audit.status)){
 console.warn("::warning::Dependency report unavailable. Review before release.");
}else{
 console.log("npm audit counts",JSON.stringify(report.metadata.vulnerabilities));
 for(const [name,v] of Object.entries(report.vulnerabilities)){
  if(!["critical","high"].includes(v.severity))continue;
  const installed=v.nodes.map(path=>{
   const pkg=packages[path];
   return [path,pkg?.version,pkg?.dev?"dev":"runtime tree"];
  });
  console.log("Dependency review",JSON.stringify({name,installed,via:v.via.map(a=>typeof a==="string"?a:[a.title,a.range,a.url]),fix:v.fixAvailable}));
 }
}
