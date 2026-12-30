import assert from "node:assert/strict";
import test from "node:test";
import {retryReceipts} from "../src/retryReceipts";
import {saleCopies} from "../src/millMetrics";
import type {State} from "../src/domain";

test("recovered mill receipts require matching actor, role, branch and visible confirmation",()=>{
 const site={tenant:"demo",branch:"main",industry:"mill",role:"sales"} as const;
 const event={id:"one",actor:"clerk",time:"2026-12-30T12:00:00Z",
  command:{action:"sell",lot:"F",customer:"Sample",qty:1000,cents:9200,paidCents:5000}} as const;
 const events:State["events"]=[event,{...event,id:"two",actor:"other"},{...event,id:"three"}];
 const view={...site,ownSales:events,confirmedSales:["one","two","outside"]};
 const ids=["one","two","three","outside","one"];
 const result=retryReceipts(site,"clerk",view,ids);
 assert.deepEqual(result,[{id:"one",customer:"Sample",transfer:false}]);
 const copy=saleCopies({events,lots:[]}).find(row=>row.id===result[0].id);
 assert.deepEqual([copy?.total,copy?.paid,copy?.due],[9200,5000,4200]);
 for(const change of [{tenant:"else"},{branch:"west"},{role:"owner" as const},{confirmedSales:[]},{ownSales:undefined,events}]){
  assert.deepEqual(retryReceipts(site,"clerk",{...view,...change},ids),[]);
 }
 const owner={...site,role:"owner"} as const;
 assert.deepEqual(retryReceipts(owner,"clerk",{...view,...owner,events},ids),result);
});
