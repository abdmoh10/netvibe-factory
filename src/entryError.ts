export function entryError(reason:unknown,action:"signin"|"register"|"resend",online:boolean){
 const message=reason instanceof Error?reason.message:"";
 const code=(reason as {code?:string}|null)?.code??"";
 if(["denied","workspaceUnavailable","sessionCleanup","retry","ownerEmail","ownerPassword","unverified","alreadyVerified","verificationDelivery"].includes(message))return message;
 if(!online||reason instanceof TypeError||code==="auth/network-request-failed")return "retry";
 if(code==="auth/too-many-requests"||code==="auth/quota-exceeded")return "authLimited";
 if(action==="register"){
  if(code==="auth/email-already-in-use")return "ownerExists";
  if(code==="auth/invalid-email")return "ownerEmail";
  if(code==="auth/weak-password"||code==="auth/password-does-not-meet-requirements")return "ownerPassword";
  return "registrationUnavailable";
 }
 return "signin";
}
