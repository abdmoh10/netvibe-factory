export type Industry = "bakery" | "mill" | "dairy";
export type Role = "owner" | "store" | "operator" | "quality" | "sales";
export type Scope = {
	tenant: string;
	company?: string;
	location?: string;
	branch: string;
	industry: Industry;
	role: Role;
};
export const grants = {
	owner: [
		"receive",
		"make",
		"release",
		"reject",
		"sell",
		"expense",
		"payment",
		"recipe",
		"pack",
		"archive",
	],
	store: ["receive"],
	operator: ["make"],
	quality: ["release", "reject"],
	sales: ["sell"],
};
export function millFinance(s:Scope){
 return s.industry==="mill"&&s.role==="owner";
}
export function allowed(s: Scope, action: string) {
	if (
		action === "settle" ||
		action === "stopExpense" ||
		action === "skipExpense"
	)
		return s.industry === "mill" && s.role === "owner";
	if(action==="disposeEquipment"||action==="vatPayment"||action==="capitalFlow"||action==="accountCode"||action==="financeAccess"||action==="batchCost"||action==="taxRates"||action==="closePeriod"||action==="expensePlan"||action==="moveFunds"||action==="openingDebt"||action==="openingFunds"||action==="destination"||action==="shopReturn")return millFinance(s);
 if(action==="transfer")return s.industry==="mill"&&(s.role==="owner"||s.role==="sales");
 if (action === "review" || action === "resolve") return s.role === "owner";
	return (
		Object.keys(grants).includes(s.role) && grants[s.role].includes(action)
	);
}
