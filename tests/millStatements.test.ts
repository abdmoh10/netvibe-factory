import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {local} from "./local";
import {millScenario} from "../src/millScenario";
import {day,type Command} from "../src/domain";
import {trialBalance,verifyStatement} from "../src/trialBalance";
import type {staffStatement} from "../src/ledger";
import {demoMill} from "../src/demoMill";

test("owner shares reconciled mill totals, then withdraws access without exposing the journal",async()=>{
 const db=new DatabaseSync(":memory:");
 try{
  const app=local(db);
  const url="/api/demo/mill";
  const invitation=crypto.randomUUID();
  db.prepare("INSERT INTO invitations VALUES (?, 'demo','mill','sales@example.org','sales',?, 'sales')").run(invitation,Date.now()+86400000);
  const send=(role:string,command:Command,id=crypto.randomUUID())=>app.request(url,{
   method:"POST",headers:{Authorization:role},body:JSON.stringify({id,command})});
  async function post(role:string,command:Command,retry=false){
   const id=crypto.randomUUID();
   for(let i=0;i<(retry?2:1);i++){
    const response=await send(role,command,id);
    assert.equal(response.status,200,command.action+" "+await response.text());
   }
   return id;
  }
  const month=day(new Date()).slice(0,7);
  const read=(role:string)=>app.request(url+"?finance="+month,{headers:{Authorization:role}});
  const change={action:"accountCode",account:"goods",previousCode:"1210",code:"12345"} as const;
  await post("owner",change);
  await millScenario(post);
  const grant={action:"financeAccess",invitation,previous:null,enabled:true} as const;
  assert.equal((await read("sales")).status,403);
  assert.notEqual((await send("sales",grant)).status,200);
  const previous=await post("owner",grant,true);
  assert.equal((await read("quality")).status,403);
  const result=await read("sales");
  assert.equal(result.status,200);
  assert.match(result.headers.get("cache-control")??"",/no-store/);
  const report=await result.json() as ReturnType<typeof staffStatement>;
  assert.doesNotMatch(JSON.stringify(report),/Demo buyer|Outlet|Energy-1|Farm|Transport|register|invoices|rows|shopFlow/);
  assert.equal(report.codes.goods,"12345");
  assert.equal(report.result,2700);
  assert.equal(report.assets,28900);
  assert.equal(report.equity,22700);
  verifyStatement(report);
  assert.deepEqual(trialBalance(report.trial,report.codes),{
   opening:{debit:20000,credit:20000},activity:{debit:48100,credit:48100},closing:{debit:34200,credit:34200}
  });
  assert.throws(()=>verifyStatement({...report,result:2701}));
  assert.throws(()=>verifyStatement({...report,flow:{...report.flow,opening:0}}));
  assert.throws(()=>verifyStatement({...report,assets:29000,liabilities:6300}));
  assert.notEqual((await send("sales",{...change,previousCode:"12345",code:"12346"})).status,200);
  await post("owner",{...grant,previous,enabled:false});
  assert.equal((await read("sales")).status,403);
 }finally{db.close();}
});

test("trial controls detect offsetting account errors, repeated codes and unsafe amounts",async()=>{
 const steps=await demoMill(false);
 const {trial,codes}=steps[steps.length-1].statement;
 const bad=structuredClone(trial);
 bad.cash.closing++;
 bad.bank.closing--;
 assert.throws(()=>trialBalance(bad,codes),/balance/);
 assert.throws(()=>trialBalance(trial,{...codes,bank:codes.cash}),/balance/);
 assert.throws(()=>trialBalance({...trial,cash:{...trial.cash,opening:2**53}},codes),/balance/);
});
