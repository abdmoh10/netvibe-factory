export const chart = {
 salary:["Salary expense","የደመወዝ ወጪ"],wagesDue:["Salary due","ተከፋይ ደመወዝ"],
 accrued:["Accrued expenses","ያልተከፈለ ወጪ"],prepaid:["Prepaid expenses","ቅድሚያ የተከፈለ ወጪ"],
 bank:["Bank","ባንክ"],mobile:["Mobile money","የሞባይል ገንዘብ"],capital:["Opening capital","መነሻ ካፒታል"],
 cash:["Cash","ጥሬ ገንዘብ"], receivable:["Customers due","ደንበኞች የሚከፍሉት"],
 wheat:["Wheat","ስንዴ"], goods:["Mill products","የወፍጮ ምርት"], shop:["Stock at shops","በሱቅ ያለ ክምችት"],
 payable:["Suppliers due","ለአቅራቢዎች የሚከፈል"], vat:["VAT payable","ተከፋይ ተ.እ.ታ"],
 revenue:["Net sales","የተጣራ ሽያጭ"], cost:["Cost of sales","የተሸጠ ምርት ወጪ"], expense:["Other expenses","ሌሎች ወጪዎች"]
} as const;
export type Account = keyof typeof chart;
export const accounts=Object.keys(chart) as Account[];

export const defaultCodes:Record<Account,string>={
 cash:"1010",bank:"1020",mobile:"1030",receivable:"1100",wheat:"1200",goods:"1210",
 shop:"1220",prepaid:"1300",payable:"2010",vat:"2020",accrued:"2030",wagesDue:"2040",
 capital:"3000",revenue:"4000",cost:"5000",salary:"6010",expense:"6020"
};
