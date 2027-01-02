import assert from "node:assert/strict";
import test from "node:test";
import {entryError} from "../src/entryError";
test("owner registration and verification errors are actionable without loosening authentication",()=>{
 const error=(code:string)=>Object.assign(Error("provider error"),{code});
 assert.equal(entryError(error("auth/email-already-in-use"),"register",true),"ownerExists");
 assert.equal(entryError(error("auth/invalid-email"),"register",true),"ownerEmail");
 assert.equal(entryError(error("auth/weak-password"),"register",true),"ownerPassword");
 assert.equal(entryError(error("auth/operation-not-allowed"),"register",true),"registrationUnavailable");
 assert.equal(entryError(error("auth/too-many-requests"),"resend",true),"authLimited");
 assert.equal(entryError(Error("unverified"),"signin",true),"unverified");
 assert.equal(entryError(Error("verificationDelivery"),"register",true),"verificationDelivery");
 assert.equal(entryError(Error("alreadyVerified"),"resend",true),"alreadyVerified");
 assert.equal(entryError(error("auth/network-request-failed"),"register",true),"retry");
 assert.equal(entryError(error("auth/invalid-credential"),"signin",true),"signin");
});
