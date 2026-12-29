import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import test from "node:test";
import {build} from "esbuild";
import {chromium} from "playwright-core";

const executablePath=[process.env.CHROME_BIN,"/usr/bin/google-chrome","/usr/bin/chromium"].find(p=>p&&existsSync(p));

test("mill demo keeps all summary steps legible on narrow English and Amharic screens",
 {skip:!executablePath&&!process.env.CI},async()=>{
 const bundle=await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
 import {createRoot} from "react-dom/client";
 import Demo from "./src/MillDemo";
 import {demoMill} from "./src/demoMill";
 const am=document.documentElement.lang==="am";
 Promise.all([demoMill(false),demoMill(true)]).then(examples=>{
  createRoot(document.querySelector("main")).render(<Demo examples={examples}
   t={(en,local)=>am?local:en} w={key=>key} close={()=>{}}/>);
 });
 `},bundle:true,write:false,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'}});
 const browser=await chromium.launch({executablePath,headless:true});
 try{
  for(const lang of ["en","am"]){
   const p=await browser.newPage({viewport:{width:320,height:720}});
   p.setDefaultTimeout(5000);
   await p.setContent(`<html lang="${lang}"><body><main class="inside" lang="${lang}"></main></body></html>`);
   await p.addStyleTag({path:"src/style.css"});
   await p.addScriptTag({content:bundle.outputFiles[0].text});
   const card=p.locator(".demo-summary");
   for(let step=1;step<=6;step++){
    await card.getByText(step+" / 6",{exact:false}).waitFor();
    assert.equal(await card.locator(".demo-metric").count(),6);
    if(step===5)await card.locator("select").selectOption("full");
    for(const width of [320,390]){
     await p.setViewportSize({width,height:720});
     const {issues,colors,background}=await card.evaluate(el=>{
      const problems:string[]=[];
      const colors=[];
      for(const node of Array.from(el.querySelectorAll("small,h2,p,span,b,label,select"))){
       colors.push({tag:node.nodeName,color:getComputedStyle(node).color});
      }
      for(const node of [el,...el.querySelectorAll("*"),...document.querySelectorAll(".demo-actions button")]){
       if(node.clientWidth&&node.scrollWidth>node.clientWidth+1)problems.push("overflow "+node.nodeName);
      }
      return {issues:problems,colors,background:getComputedStyle(el).backgroundColor};
     });
     const luminance=(color:string)=>Array.from(color.matchAll(/\d+/g)).slice(0,3).reduce((sum,[value],i)=>{
       const v=Number(value)/255;
       return sum+[0.2126,0.7152,0.0722][i]*(v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
      },0);
      const bg=luminance(background);
     for(const {tag,color} of colors){
      const fg=luminance(color);
      if((Math.max(bg,fg)+0.05)/(Math.min(bg,fg)+0.05)<4.5)issues.push(tag);
     }
     assert.deepEqual(issues,[],lang+" "+width+" step "+step);
    }
    if(step<6)await p.locator(".demo-actions button").last().click();
   }
   await p.close();
  }
 }finally{await browser.close();}
});
