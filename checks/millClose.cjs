const assert = require("node:assert/strict");
const {buildSync} = require("esbuild");

// Exercise the actual owner controls with no credentials or write endpoint.
// Use the same 320px viewport and styles as the packaged shell.
module.exports = async function checkClose(context,url){
 const fixture=buildSync({
  stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
   import {createRoot} from "react-dom/client";
   import {demoMill,demoSite} from "./src/demoMill";
   import {MillLedger} from "./src/MillLedger";
   import {words} from "./src/words";
   const root=createRoot(document.body.appendChild(document.createElement("main")));
   export async function show(lang){
    const steps=await demoMill(false);
    const events=steps[steps.length-1].snapshot.events;
    const loanId="31000000-0000-4000-8000-000000000001";
    const add=(id,command)=>events.push({id,actor:"owner",time:"2026-12-30T10:00:00Z",command});
    const flow={action:"capitalFlow",note:"Synthetic",funds:"bank"};
    add(loanId,{...flow,kind:"borrow",cents:10000,reference:"Bank"});
    add("31000000-0000-4000-8000-000000000002",{...flow,kind:"repay",loanId,cents:2300,interestCents:300,reference:"Payment"});
    add("31000000-0000-4000-8000-000000000003",{...flow,kind:"equipment",cents:7000,months:10,reference:"Scale"});
    root.render(<MillLedger lots={steps[steps.length-1].snapshot.lots} key={lang} site={demoSite} events={events} today="2027-01-02"
     t={(en,am)=>lang?am:en} w={key=>words[key]?.[lang]??key}
     money={v=>(v/100).toFixed(2)+" ETB"} blocked={false}
     closeMonth={date=>document.body.dataset.closed=date} saveCode={()=>{}}/>);
   }`},
  bundle:true,write:false,jsx:"automatic",format:"iife",globalName:"millClose",
  define:{"process.env.NODE_ENV":'"production"'}
 });
 const page=await context.newPage();
 page.setDefaultTimeout(8000);
 try{
  await page.goto(url);
  await page.addScriptTag({content:fixture.outputFiles[0].text});
  for(const lang of [0,1]){
   await page.evaluate(i=>window.millClose.show(i),lang);
   const summary=name=>page.locator("summary").filter({hasText:name});
   await summary(lang?"ዋና መዝገብ":"General ledger").click();
   await page.getByRole("button",{name:lang?/ቀጥሎ የሚዘጋው/:/Next month to close/}).click();
   const trial=summary(lang?"የሙከራ ሚዛን":"Trial balance");
   await trial.click();
   const panel=trial.locator("..");
   await panel.getByText(lang?"መዝጊያ ሂሳቦች":"Closing balances").waitFor();
   await panel.getByLabel(lang?"ጥቅም ላይ ያልዋሉ ሂሳቦችን አካትት":"Include unused accounts").check();
   await panel.getByText(/1510 · /).waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await trial.click();
   const rates=summary(lang?"ሽያጭ በተጨማሪ እሴት ታክስ መጠን":"Sales by VAT rate");
   await rates.click();
   await summary(lang?"እያንዳንዱን ሽያጭ ያረጋግጡ":"Check individual sales").click();
   const receipt=page.getByLabel(lang?"ደረሰኝ፣ ደንበኛ፣ የምርት ቡድን ወይም ቀን":"Receipt, customer, batch or date");
   await receipt.fill("missing-sale");
   await page.getByText(lang?"ተዛማጅ ሽያጭ የለም":"No matching sales").waitFor();
   await receipt.fill("Demo buyer");
   await page.getByText(lang?/የመጀመሪያ ዱቤ.*42\.00/:/Original credit.*42\.00/).waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await rates.click();
   await summary(lang?"የደንበኛና የአቅራቢ ሂሳብ ዝርዝር":"Customer and supplier statements").click();
   await page.getByLabel(lang?"የሂሳብ ዝርዝር ይፈልጉ":"Search statements").fill("C-1");
   await page.getByRole("button",{name:/Demo buyer.*22\.00/}).click();
   await page.getByText(lang?/ወዲያው የተከፈለ.*50\.00/:/Paid immediately.*50\.00/).waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await summary(lang?"መሣሪያ፣ ብድርና ካፒታል":"Equipment, loans and capital").click();
   await page.getByText(lang?/ቀሪ ዋና ዕዳ.*80\.00/:/Principal remaining.*80\.00/).waitFor();
   await page.getByText(lang?/መዝጊያ የመዝገብ ዋጋ.*70\.00/:/Closing book value.*70\.00/).waitFor();
   await summary(lang?"የራስ ሱቅ ጭነቶችና ተመላሾች":"Own-shop dispatches and returns").click();
   await page.getByLabel(lang?"ሱቅ፣ ጭነት ወይም ባች ይፈልጉ":"Find shop, dispatch or batch").fill("Returned");
   await page.getByText(lang?/በሱቅ ያለ · 10 ኪግ · 12\.00/:/At shop · 10 kg · 12\.00/).waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await summary(lang?"ስንዴ በአቅራቢ ሎት":"Wheat by supplier lot").click();
   await page.getByLabel(lang?"የስንዴ ሎት፣ አቅራቢ ወይም የምርት ባች ይፈልጉ":"Find wheat lot, supplier or output batch").fill("F-B");
   await page.getByRole("button",{name:/W · Farm · 0 /}).click();
   await page.getByText(lang?/ፉርሽካ · F-B · 20 ኪግ/:/Bran · F-B · 20 kg/).waitFor();
   await page.getByText(lang?/ጸድቋል · ok/:/Approved · ok/).waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await summary(lang?"የምርት ክፍያዎች በባች":"Production payments by batch").click();
   await page.getByLabel(lang?"ክፍያ፣ ማስታወሻ ወይም ባች ይፈልጉ":"Find payment, note or batch").fill("power");
   await page.getByRole("button",{name:/Energy-1.*20\.00/}).click();
   await page.getByText(/F · 100 (kg|ኪግ) · 20\.00 ETB/).waitFor();
   await summary(lang?"የክምችት ዋጋ":"Stock at cost").click();
   await page.getByRole("button",{name:lang?/ክምችት ይቁጠሩ/:/Count stock/}).click();
   const bran=page.getByLabel(/F-B · /);
   await bran.fill("19,999");
   await summary(lang?"የሂሳብ ጊዜ ዝጋ":"Close accounting period").click();
   await page.getByText(lang?/የምርትና የሱቅ ክምችት.*ይዛመዳል/:/Production and shop stock.*Matches/).waitFor();
   const close=page.locator("button").filter({hasText:"2026-12-31"});
   assert.equal(await close.isEnabled(),false);
   const search=page.getByLabel(lang?/ሎት፣ አቅራቢ ወይም ሱቅ/:/Find lot, supplier or shop/);
   await search.fill("Outlet");
   assert.equal(await bran.count(),0);
   assert.equal(await close.isEnabled(),false);
   await search.fill("");
   await bran.fill("20");
   assert.equal(await close.isEnabled(),true);
   await summary(lang?"የሂሳብ እንቅስቃሴ":"Account activity").click();
   await page.getByText(lang?/ከምዝገባው በኋላ ያለ ቀሪ.*175\.00/:/Balance after entry.*175\.00/).waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   page.once("dialog",dialog=>dialog.accept());
   await close.click();
   assert.equal(await page.evaluate(()=>document.body.dataset.closed),"2026-12-31");
   await page.evaluate(()=>{delete document.body.dataset.closed;});
  }
  console.log("Mill owner stock, hidden discrepancy, cash activity and close callback passed in both languages");
 }finally{await page.close();}
};
