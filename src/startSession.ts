import type {Scope} from "./access";
import type {Session} from "./session";

// A successful identity check alone does not grant access to a workspace.
// Still recheck the encrypted branch when the UI download fails.
export async function startSession<T>(
 user:Pick<Session,"uid"|"staff"|"logout">,read:()=>Promise<Scope[]>,load:()=>Promise<T>,
 check:(uid:string,scopes:Scope[])=>Promise<void>
){
 try{
  const [scopes,workspace]=await Promise.all([read(),load().catch(()=>undefined)]);
  if(!Array.isArray(scopes))throw Error("retry");
  await check(user.uid,scopes);
  if(user.staff&&!scopes.length)throw Error("denied");
  if(!workspace)throw Error("workspaceUnavailable");
  return {scopes,workspace};
 }catch(error){
  try{await user.logout();}catch{throw Error("sessionCleanup");}
  const code=error instanceof Error?error.message:"";
  throw Error(["denied","signin","workspaceUnavailable"].includes(code)?code:"retry");
 }
}
