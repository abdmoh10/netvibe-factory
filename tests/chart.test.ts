import test from "node:test";
import assert from "node:assert/strict";
import {apply,branchCodes,type State,type Command} from "../src/domain";
import {ledger,staffStatement} from "../src/ledger";
import {accounts,defaultCodes} from "../src/chart";

test("branch codes are unique, versioned, owner-managed and preserve postings",()=>{
 const scope={tenant:"demo",branch:"a",industry:"mill",role:"owner"} as const;
 const state:State={events:[],lots:[]};
 function record(command:Command,role:"owner"|"sales"="owner",day="02"){
  apply({...scope,role},state,{command,id:crypto.randomUUID(),actor:"demo",time:"2026-12-"+day+"T09:00:00Z"});
 }
 assert.equal(new Set(Object.values(defaultCodes)).size,accounts.length);
 record({action:"openingFunds",funds:"cash",note:"Example",cents:12000},"owner","01");
 const change={action:"accountCode",account:"cash",previousCode:defaultCodes.cash,code:"0099"} as const;
 assert.throws(()=>record(change,"sales"),/denied/);
 assert.throws(()=>record({...change,code:"3e5"}));
 assert.throws(()=>record({...change,code:defaultCodes.bank}),/duplicate/);
 record(change);
 assert.throws(()=>record({...change,code:"1888"}),/changedJournal/);
 assert.equal(branchCodes([]).cash,"1010");
 const read=(to:string)=>ledger(scope,state.events,"2026-12-01",to);
 const earlier=read("2026-12-01"),later=read("2026-12-02");
 assert.equal(earlier.codes.cash,"1010");
 assert.equal(later.codes.cash,"0099");
 assert.deepEqual(earlier.trial,later.trial);
 assert.equal(later.assets,12000);
 const invitation=crypto.randomUUID();
 record({action:"financeAccess",invitation,enabled:true,previous:null});
 const report=staffStatement({...scope,role:"sales"},state.events,invitation,"2026-12-01","2026-12-02");
 assert.equal(report.codes.cash,"0099");
 assert.equal(report.result,0);
});
