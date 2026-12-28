import assert from "node:assert/strict";
import test from "node:test";
import {apply,closedThrough,type State,type Command} from "../src/domain";
import {ledger} from "../src/ledger";
import {local} from "./local";

test("month close protects opening capital, costs and late journal movements",()=>{
 const owner={tenant:"demo",branch:"mill",industry:"mill",role:"owner"} as const;
 const state:State={lots:[],events:[]};
 function post(command:Command,day="2028-03-02",role:"owner"|"sales"="owner"){
  const id=crypto.randomUUID();
  apply({...owner,role},state,{id,command,time:day+"T10:00:00Z",actor:"demo"});
  return id;
 }
 const schedule=post({action:"expensePlan",note:"Wages",salary:true,frequency:"monthly",cents:29000},"2028-02-01");
 const close={action:"closePeriod",through:"2028-02-29",entries:1} as const;
 assert.throws(()=>post(close,undefined,"sales"),/denied/);
 assert.throws(()=>post({...close,entries:0}),/changedJournal/);
 assert.throws(()=>post({...close,through:"2028-02-28"}),/badPeriod/);
 assert.throws(()=>post({...close,through:"2028-03-31"}),/badPeriod/);
 const feb=()=>ledger(owner,state.events,"2028-02-01",close.through);
 const before=feb();
 post(close);
 assert.equal(closedThrough(state.events),close.through);
 assert.throws(()=>post({...close,entries:2}),/badPeriod/);
 assert.throws(()=>post({action:"openingFunds",funds:"bank",cents:100,note:"capital"}),/periodClosed/);
 const dueDate="2028-02-01";
 for(const action of ["stopExpense","skipExpense"] as const)
  assert.throws(()=>post({action,schedule,dueDate}),/periodClosed/);
 post({action:"expense",schedule,dueDate,note:"Wages",cents:29000});
 assert.deepEqual(feb(),before);
 assert.equal(ledger(owner,state.events,"2028-03-01","2028-03-02").netCash,-29000);
});

test("late offline cost goes to review once and blocks another close until resolved",async()=>{
 const app=local(),path="/api/demo/mill";
 const send=async(command:Command,id=crypto.randomUUID())=>app.request(path,{
  method:"POST",headers:{Authorization:"owner"},body:JSON.stringify({command,id})});
 assert.equal((await send({action:"closePeriod",entries:0,through:"2020-01-31"})).status,200);
 const id=crypto.randomUUID();
 const expense={action:"expense",note:"Fuel",cents:500,recordedAt:"2020-01-12T09:00:00Z"} as const;
 for(let i=0;i<2;i++)assert.deepEqual(await (await send(expense,id)).json(),{id,ok:true,review:true});
 const read=async()=>await (await app.request(path,{headers:{Authorization:"owner"}})).json() as State;
 const state=await read();
 assert.equal(state.events.length,2);
 const review=state.events[1]?.command;
 assert.ok(review?.action==="review"&&review.reason==="periodClosed");
 assert.equal((await send({action:"closePeriod",entries:2,through:"2020-02-29"})).status,422);
 assert.equal((await send({action:"resolve",reviewId:id,note:"Reviewed source document"})).status,200);
 assert.equal((await send({action:"closePeriod",entries:3,through:"2020-02-29"})).status,200);
});