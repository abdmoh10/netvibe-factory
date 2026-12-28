import {recurringCosts} from "./accruals";
import {Funds} from "./Funds";
import { useMemo, useState } from "react";
import { fixedExpenses, type State, type Command } from "./domain";

export function FixedExpenses({
	events,
	today,
	t,
	w,
	money,
	date,
	blocked,
	post,
}: {
	events: State["events"];
	today: string;
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	money: (value: number) => string;
	date: (value: string) => string;
	blocked: boolean;
	post: (command: Command) => void;
}) {
	const [accounts,choose]=useState<Record<string,"cash"|"bank"|"mobile">>({});
 const plans = useMemo(
		() =>
			[...fixedExpenses(events).values()].sort((a, b) =>
				a.dueDate.localeCompare(b.dueDate),
			),
		[events],
	);
	const schedules=useMemo(()=>recurringCosts(events,today,today).plans,[events,today]);
 if (!plans.length) return null;
	const due = plans.filter((p) => p.dueDate <= today).length;
	return (
		<details>
			<summary>
				{t("Fixed expenses", "ቋሚ ወጪዎች")} · {due} {t("due", "የደረሱ")}
			</summary>
			<p>
				{t(
					"Confirm only after paying. Cash changes today. Skip a monthly payment only if no cost applies that month. Stop removes costs from the next unpaid month onward.",
					"ከከፈሉ በኋላ ብቻ ያረጋግጡ። ገንዘብ ዛሬ ይቀነሳል። ወርሃዊ ክፍያን የሚዘሉት ለዚያ ወር ወጪ ከሌለ ብቻ ነው። ሲያቆሙ ከመጀመሪያው ያልተከፈለ ወር ጀምሮ ወጪ አይቆጠርም።",
				)}
			</p>
			{plans.map(({ schedule, dueDate, frequency, cents, note }) => {
				const cost=schedules.get(schedule);
 const balance=cost?cost.opening+cost.period-cost.paidThrough:0;
 const ref = { schedule, dueDate };
				const label = note + " · " + money(cents) + " · " + date(dueDate);
				return (
					<article key={schedule}>
						<strong>
							{cost?.salary&&w("salary")+" · "}{note} · {money(cents)}
						</strong>
						<p>
							{w(frequency)} · {w("dueDate")} · {date(dueDate)}
						</p>
						{balance!==0&&<p>{balance>0?t("Accrued and unpaid","የተጠራቀመ ያልተከፈለ ወጪ"):t("Paid ahead","በቅድሚያ የተከፈለ")} · {money(Math.abs(balance))}</p>}
 {dueDate <= today && (
							<>
 <Funds t={t} change={v=>choose({...accounts,[schedule]:v})}/>
								<button
									type="button"
									disabled={blocked}
									onClick={() => {
										if (
											window.confirm(
												t("Record as paid today?", "ዛሬ እንደተከፈለ ይመዝገብ?") +
													" " +
													label,
											)
										)
											post({ ...ref, action: "expense", note, cents, ...(accounts[schedule]?{funds:accounts[schedule]}:{}) });
									}}
								>
									{t("Mark paid", "ተከፍሏል")}
								</button>
								<button
									type="button"
									disabled={blocked}
									onClick={() => {
										if (
											window.confirm(
												t("Skip this date?", "ይህ ቀን ይዘለል?") + " " + label,
											)
										)
											post({ ...ref, action: "skipExpense" });
									}}
								>
									{t("Skip", "ዝለል")}
								</button>
							</>
						)}
						<button
							type="button"
							disabled={blocked}
							onClick={() => {
								if (
									window.confirm(
										t("Stop all future reminders?", "ቀጣይ ማስታወሻዎች ይቁሙ?") +
											" " +
											label,
									)
								)
									post({ ...ref, action: "stopExpense" });
							}}
						>
							{t("Stop repeating", "ድግግሞሹን አቁም")}
						</button>
					</article>
				);
			})}
		</details>
	);
}
