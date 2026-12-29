import type {Command} from "./domain";

// One synthetic business day shared by the API and encrypted recovery drills.
export async function millScenario(post:(role:import("./access").Role,command:Command,retry?:boolean)=>Promise<string>){
 const expiry="2099-01-01";
 await post("owner",{action:"openingFunds",funds:"cash",cents:20000,note:"Demo"});
 const invoice=await post("owner",{action:"receive",lot:"W",supplier:"Farm",qty:100000,cents:10000,paidCents:4000,expiry});
 await post("quality",{action:"release",lot:"W",record:"ok"});
 const batchId=await post("operator",{action:"make",source:"W",lot:"F",used:100000,qty:80000,bran:20000,expiry});
 await post("owner",{action:"batchCost",batchId,cents:2000,note:"Power",reference:"Energy-1"});
 for(const lot of ["F","F-B"])await post("quality",{action:"release",lot,record:"ok"});
 await post("owner",{action:"pack",product:"flour",packName:"Bag",size:10000});
 await post("owner",{action:"taxRates",flourRate:1500,branRate:0,note:"Synthetic rate"});
 const shop=await post("owner",{action:"destination",kind:"ownShop",name:"Outlet"});
 const buyer=await post("owner",{action:"destination",kind:"wholesaler",name:"Demo buyer",limitCents:6000});
 const dispatchId=await post("sales",{action:"transfer",customer:"Outlet",destinationId:shop,lot:"F",qty:20000,packs:2,packName:"Bag"},true);
 await post("owner",{action:"shopReturn",dispatchId,lot:"Returned",qty:10000});
 const sale=await post("sales",{action:"sell",customer:"Demo buyer",destinationId:buyer,lot:"F",qty:40000,packs:4,packName:"Bag",cents:9200,paidCents:5000,vatBps:1500},true);
 await post("owner",{action:"settle",direction:"in",invoice:sale,cents:2000,before:4200,reference:"C-1",funds:"mobile"});
 await post("owner",{action:"settle",direction:"out",invoice,cents:1000,before:6000,reference:"S-1"});
 await post("owner",{action:"expense",note:"Transport",cents:500});
 return {sale,invoice};
}
