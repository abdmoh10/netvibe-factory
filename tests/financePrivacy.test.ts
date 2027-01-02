import test from "node:test";
import assert from "node:assert/strict";
import {JSDOM} from "jsdom";
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {FinanceAccess} from "../src/FinanceAccess";
import {demoSite,demoDay,demoMill} from "../src/demoMill";
import {staffStatement} from "../src/ledger";

test("delegated report clears on hide, disconnect or late response after closing",async()=>{
 const steps=await demoMill(false);
 const events=steps[steps.length-1].snapshot.events;
 const site={...demoSite,role:"sales" as const};
 events.push({id:"grant",actor:"owner",time:demoDay+"T09:00:00Z",
  command:{action:"financeAccess",enabled:true,invitation:"reader",previous:null}});
 const base={actor:"owner",time:demoDay+"T10:00:00Z"};
 events.push({...base,id:"borrow",command:{action:"capitalFlow",kind:"borrow",reference:"Synthetic loan",funds:"bank",cents:5000,note:"private lender"}});
 events.push({...base,id:"machine",command:{action:"capitalFlow",kind:"equipment",reference:"Synthetic mill",funds:"bank",cents:3000,months:12,note:"private supplier"}});
 const report=staffStatement(site,events,"reader",demoDay.slice(0,7)+"-01",demoDay);
 assert.equal(report.operatingCash+report.investing+report.financing,report.netCash);
 assert.deepEqual([report.operatingCash,report.investing,report.financing],[-500,-3000,5000]);
 assert.equal(report.flow.opening+report.netCash,21500);
 assert.doesNotMatch(JSON.stringify(report),/private lender|private supplier|Synthetic loan|Synthetic mill/);
 const dom=new JSDOM("<main></main>",{pretendToBeVisual:true});
 const {window}=dom;
 const {document}=window;
 const original=globalThis.fetch;
 let pending=false;
 let finish=()=>{};
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true});
 Object.assign(globalThis,{fetch:async()=>{
  if(pending)await new Promise<void>(resolve=>{finish=resolve;});
  return Response.json(report);
 }});
 const main=document.querySelector("main");
 assert.ok(main);
 const root=createRoot(main);
 try{
  await act(async()=>root.render(createElement(FinanceAccess,{
   site,user:{uid:"reader",token:async()=>"sample",logout:async()=>{}},
   today:demoDay,t:en=>en,w:key=>key,money:String,blocked:false,changeAccess:async()=>undefined
  })));
  const panel=main.querySelector("details");
  const button=main.querySelector("button");
  assert.ok(panel&&button);
  panel.open=true;
  for(const event of ["offline","pagehide","visibilitychange"]){
   await act(async()=>button.click());
   assert.match(main.textContent,/Net cash movement/);
   await act(async()=>{
    if(event==="visibilitychange"){
     Object.defineProperty(document,"hidden",{value:true,configurable:true});
     document.dispatchEvent(new window.Event(event));
     Object.defineProperty(document,"hidden",{value:false,configurable:true});
    }else window.dispatchEvent(new window.Event(event));
   });
   assert.doesNotMatch(main.textContent,/Net cash movement/);
  }
  pending=true;
  await act(async()=>button.click());
  await act(async()=>{
   panel.open=false;
   panel.dispatchEvent(new window.Event("toggle"));
  });
  await act(async()=>finish());
  panel.open=true;
  assert.doesNotMatch(main.textContent,/Net cash movement/);
  assert.equal(button.disabled,false);
 }finally{
  await act(async()=>root.unmount());
  globalThis.fetch=original;
  window.close();
 }
});
