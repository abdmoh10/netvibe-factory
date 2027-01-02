const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {chromium}=require("playwright-core");
(async()=>{
 const origin="http://127.0.0.1:5191";
 const server=spawn(process.execPath,["node_modules/vite/bin/vite.js","preview","--host","127.0.0.1","--port","5191","--strictPort"],{stdio:["ignore","pipe","inherit"]});
 try{
  await new Promise((resolve,reject)=>{server.once("exit",()=>reject(Error("Server failed")));server.stdout.on("data",d=>{if(String(d).includes("5191"))resolve();});});
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  try{
   const page=await browser.newPage({viewport:{width:360,height:780},serviceWorkers:"block"});
   const email="owner@example.org",password="test registration password";
   let created=false,verified=false,deliveryFails=true,sends=0,apiCalls=0;
   await page.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin){
     if(url.pathname.startsWith("/api")){apiCalls++;return route.fulfill({json:url.pathname==="/api"?[]:{staff:[],inbox:[]}});}
     return route.fallback();
    }
    if(url.origin!=="https://identitytoolkit.googleapis.com")return route.abort();
    const headers={"access-control-allow-origin":origin,"access-control-allow-headers":req.headers()["access-control-request-headers"]||"*","access-control-allow-methods":"POST"};
    if(req.method()==="OPTIONS")return route.fulfill({headers,status:204});
    const profile={localId:"owner",email,emailVerified:verified,providerUserInfo:[]};
    const token={...profile,idToken:"synthetic-owner",refreshToken:"synthetic-only",expiresIn:"3600"};
    const error=message=>route.fulfill({headers,status:400,json:{error:{code:400,message}}});
    if(url.pathname==="/v1/accounts:signUp"){
     assert.equal(req.postDataJSON().email,email);
     if(created)return error("EMAIL_EXISTS");
     created=true;return route.fulfill({headers,json:token});
    }
    if(url.pathname==="/v1/accounts:lookup")return route.fulfill({headers,json:{users:[profile]}});
    if(url.pathname==="/v1/accounts:signInWithPassword")return route.fulfill({headers,json:token});
    if(url.pathname==="/v1/accounts:sendOobCode"){
     sends++;assert.equal(req.postDataJSON().requestType,"VERIFY_EMAIL");
     if(deliveryFails)return error("TOO_MANY_ATTEMPTS_TRY_LATER");
     return route.fulfill({headers,json:{email}});
    }
    return route.abort();
   });
   await page.goto(origin);
   const click=n=>page.getByRole("button",{name:n,exact:true}).click();
   const wait=n=>page.getByText(n,{exact:true}).waitFor();
   await page.locator("[name=email]").fill("staffuser");
   await page.locator("[name=password]").fill(password);
   await click("Create owner account");
   await wait("Enter a valid owner email address, not a staff username.");
   assert(!created);
   await page.locator("[name=email]").fill(email);
   await click("Create owner account");
   await wait("Could not send verification. Wait a moment and resend using the same email and password.");
   assert(created);assert.equal(sends,1);assert.equal(apiCalls,0);
   await click("Create owner account");
   await wait("This email already has an account. Sign in or resend verification.");
   deliveryFails=false;
   await click("Resend verification email");
   await wait("Verify your email, then sign in.");
   assert.equal(sends,2);assert.equal(apiCalls,0);
   await click("Sign in");
   await wait("Check your inbox or spam for the verification link. Then sign in.");
   assert.equal(apiCalls,0);
   verified=true;
   await click("Sign in");
   await wait("Register a factory");
   assert(apiCalls>0);
   console.log("Mobile owner signup: invalid email, verification delivery failure, existing owner, resend, unverified denial, verified owner onboarding passed.");
  }finally{await browser.close();}
 }finally{server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
