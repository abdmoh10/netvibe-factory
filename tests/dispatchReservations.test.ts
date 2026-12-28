import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {queue} from "../src/queue";
import {checkDispatch,reservedLots} from "../src/reservations";

test("mixed pending transfers and credit sales reserve only unconfirmed amounts",()=>{
 const lots=[{lot:"F",item:"flour",qty:50000,unit:"kg",status:"released",raw:false,expiry:"2099-01-01"}] as const;
 const stock=[...lots];
 const transfer={action:"transfer",destinationId:crypto.randomUUID(),customer:"Outlet",qty:20000,lot:"F"} as const;
 const sale={action:"sell",destinationId:crypto.randomUUID(),customer:"Shop",qty:10000,lot:"F",cents:1500,paidCents:900} as const;
 const pending=[{id:"t",key:"k",command:transfer},{id:"s",key:"k",command:sale}];
 assert.equal(reservedLots(stock,pending)[0]?.qty,20000);
 assert.equal(reservedLots(stock,pending,["t"])[0]?.qty,40000);
 assert.throws(()=>checkDispatch({...transfer,qty:20001},stock,pending),/stock/);
 checkDispatch(transfer,stock,pending);
 assert.throws(()=>checkDispatch(sale,stock,pending,[],1199),/creditLimit/);
 checkDispatch(sale,stock,pending,[],1200);
 checkDispatch(sale,stock,pending,["s"],600);
 checkDispatch({...sale,destinationId:crypto.randomUUID()},stock,pending,[],600);
 assert.equal(stock[0]?.qty,50000);
});
test("two tabs cannot both reserve the same pending snapshot",async()=>{
 const user={uid:"synthetic",token:async()=>"demo",logout:async()=>{}};
 const scope={tenant:"demo",branch:"mill",role:"sales",industry:"mill"} as const;
 const first=queue(user,scope),second=queue(user,scope);
 const command={action:"transfer",destinationId:crypto.randomUUID(),customer:"Outlet",qty:10000,lot:"F"} as const;
 const id=await first.add(command,[]);
 await assert.rejects(second.add(command,[]),/deviceChanged/);
 assert.deepEqual((await second.list()).map(r=>r.id),[id]);
 await second.add(command,[id]);
 assert.equal((await first.list()).length,2);
});
