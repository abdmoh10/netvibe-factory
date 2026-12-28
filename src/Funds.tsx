export function Funds({t,change}:{t:(a:string,b:string)=>string;change?:(v:"cash"|"bank"|"mobile")=>void}){
 return <label>{t("Payment account","የክፍያ ሂሳብ")}
 <select name="funds" onChange={e=>change?.(e.currentTarget.value as "cash"|"bank"|"mobile")}>
 <option value="cash">{t("Cash","ጥሬ ገንዘብ")}</option>
 <option value="bank">{t("Bank","ባንክ")}</option>
 <option value="mobile">{t("Mobile money","የሞባይል ገንዘብ")}</option>
 </select></label>
}