import { useMemo } from "react";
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
	const plans = useMemo(
		() =>
			[...fixedExpenses(events).values()].sort((a, b) =>
				a.dueDate.localeCompare(b.dueDate),
			),
		[events],
	);
	if (!plans.length) return null;
	const due = plans.filter((p) => p.dueDate <= today).length;
	return (
		<details>
			<summary>
				{t("Fixed expenses", "ቋሚ ወጪዎች")} · {due} {t("due", "የደረሱ")}
			</summary>
			<p>
				{t(
					"Confirm only after paying. Payments count today. Skip moves to the next date without recording a payment.",
					"ከከፈሉ በኋላ ብቻ ያረጋግጡ። ክፍያው ዛሬ ይመዘገባል። ዝለል ያለ ክፍያ ወደ ቀጣዩ ቀን ያሸጋግራል።",
				)}
			</p>
			{plans.map(({ schedule, dueDate, frequency, cents, note }) => {
				const ref = { schedule, dueDate };
				const label = note + " · " + money(cents) + " · " + date(dueDate);
				return (
					<article key={schedule}>
						<strong>
							{note} · {money(cents)}
						</strong>
						<p>
							{w(frequency)} · {w("dueDate")} · {date(dueDate)}
						</p>
						{dueDate <= today && (
							<>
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
											post({ ...ref, action: "expense", note, cents });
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
