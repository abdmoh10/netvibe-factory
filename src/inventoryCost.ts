// Allocate cumulative rounded cents so the last withdrawal exhausts the exact carrying cost.
export type Pool={qty:number;cost:number;used:number};
export function draw(pool:Pool|undefined,qty:number){
 if(!pool || qty<=0 || pool.used+qty>pool.qty)throw Error("stock");
 const amount=({cost,qty,used}:Pool)=>Number((BigInt(cost)*BigInt(used)+BigInt(Math.floor(qty/2)))/BigInt(qty));
 const previous=amount(pool);
 pool.used+=qty;
 return amount(pool)-previous;
}
