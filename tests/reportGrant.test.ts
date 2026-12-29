import test from "node:test";
import assert from "node:assert/strict";
import {activePermission,financeConfirmed,type AccessChange} from "../src/financeConfirmation";
import {demoSite} from "../src/demoMill";

const grant:AccessChange={action:"financeAccess",invitation:"staff",previous:null,enabled:true};
const revoke:AccessChange={...grant,previous:"first",enabled:false};
const first={command:grant,id:"first",actor:"owner",time:"2026-12-30T02:01:00Z"};
const second={...first,id:"second",command:revoke};
const view={...demoSite,events:[first]};
test("a lost permission response requires the owner's exact current branch entry",()=>{
 assert.ok(financeConfirmed(demoSite,view,"owner","first",grant));
 for(const stale of [{...view,tenant:"other"},{...view,branch:"other"},{...view,events:[]},
  {...view,events:[first,second]},{...view,events:[first,second,{...first,id:"third",command:{...grant,previous:"second"}}]}]){
  assert.equal(financeConfirmed(demoSite,stale,"owner","first",grant),false);
 }
 assert.equal(financeConfirmed(demoSite,view,"another","first",grant),false);
 assert.equal(financeConfirmed(demoSite,view,"owner","first",{...grant,previous:"other"}),false);
 assert.ok(financeConfirmed(demoSite,{...view,events:[first,second]},"owner","second",revoke));
});
test("confirm active staff separately after a grant or removal",()=>{
 const active:{id:string;previous:string|null;enabled:boolean}={id:"staff",previous:"first",enabled:true};
 assert.equal(activePermission([active],"first",grant),active);
 for(const team of [[],[active,active],[{...active,id:"other"}],[{...active,previous:null}],[{...active,enabled:false}]]){
  assert.equal(activePermission(team,"first",grant),undefined);
 }
 assert.ok(activePermission([{...active,previous:"second",enabled:false}],"second",revoke));
});
