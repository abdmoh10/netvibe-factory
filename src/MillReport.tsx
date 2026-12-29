import { useMemo, useState } from "react";
import type { State } from "./domain";
import { millReport, previousMonth } from "./millMetrics";

export function MillReport({
	state,
	today,
	t,
	w,
	money,
	date,
}: {
	state: State;
	today: string;
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	money: (n: number) => string;
	date: (s: string) => string;
}) {
	const [open, setOpen] = useState(false);
	const [start, setStart] = useState(today);
	const [end, setEnd] = useState(today);
	const [quintal, unit] = useState(false);
	const report = useMemo(
		() =>
			open && start && start <= end && end <= today
				? millReport(state, start, end)
				: null,
		[open, start, end, today, state],
	);
	const weight = (g: number) =>
		g / (quintal ? 100000 : 1000) +
		" " +
		(quintal ? t("quintals", "ኩንታል") : w("kg"));
	const yieldText = (flour: number, used: number) =>
		used ? ((flour * 100) / used).toFixed(2) + "%" : "—";
	return (
		<details onToggle={(e) => setOpen(e.currentTarget.open)}>
			<summary>{t("Flour mill report", "የዱቄት ፋብሪካ ሪፖርት")}</summary>
			{open && (
				<>
					<div className="row">
						<button
							type="button"
							onClick={() => {
								setStart(today);
								setEnd(today);
							}}
						>
							{t("Today", "ዛሬ")}
						</button>
						<button
							type="button"
							onClick={() => {
								setStart(today.slice(0, 8) + "01");
								setEnd(today);
							}}
						>
							{t("This month (Gregorian)", "ይህ ወር (እ.ኤ.አ.)")}
						</button>
					</div>
					<button type="button" onClick={() => {
						const period = previousMonth(today);
						setStart(period.start);
						setEnd(period.end);
					}}>
						{t("Last month (Gregorian)", "ያለፈው ወር (እ.ኤ.አ.)")}
					</button>
					<label>
						{t("From (Gregorian)", "ከ (እ.ኤ.አ.)")}
						<input
							type="date"
							max={today}
							value={start}
							onChange={(e) => setStart(e.target.value)}
						/>
					</label>
					<label>
						{t("Through (Gregorian)", "እስከ (እ.ኤ.አ.)")}
						<input
							type="date"
							min={start}
							max={today}
							value={end}
							onChange={(e) => setEnd(e.target.value)}
						/>
					</label>
					<button type="button" onClick={() => unit(!quintal)}>
						{quintal
							? t("Show kg", "በኪሎ ያሳዩ")
							: t("Show quintals (100 kg)", "በኩንታል ያሳዩ (100 ኪ.ግ)")}
					</button>
					{!report ? (
						<p role="alert">{t("Check both dates.", "ሁለቱን ቀኖች ያረጋግጡ።")}</p>
					) : (
						<>
							<p>
								{date(start)} – {date(end)}
							</p>
							<article>
								<strong>
									{t("Estimated operating result", "ግምታዊ የሥራ ውጤት")} ·{" "}
									{money(report.estimated)}
								</strong>
								<div>
									{t("Sales incl. credit, excl. VAT", "ብድርን ጨምሮ ከተ.እ.ታ በፊት")} ·{" "}
									{money(report.revenue)}
								</div>
								<div>
									{t("Production cost of goods sold", "የተሸጠ ምርት ወጪ")} ·{" "}
									{money(report.wheatCost)}
 {report.gain!==0&&<p>{t("Equipment gain or loss","የመሣሪያ ማስወገጃ ትርፍ ወይም ኪሳራ")} · {money(report.gain)}</p>}
 {report.interestPaid>0&&<p>{t("Interest paid","የተከፈለ ወለድ")} · {money(report.interestPaid)}</p>}
 {report.depreciation>0&&<p>{t("Depreciation","የዋጋ ቅናሽ")} · {money(report.depreciation)}</p>}
								</div>
								<details>
									<summary>
										{t("Operating expenses", "የሥራ ማስኬጃ ወጪዎች")} ·{" "}
										{money(report.operating)}
									</summary>
									{report.monthly > 0 && (
										<p>
											{t("Monthly costs included", "የተካተተ ወርሃዊ ወጪ")} ·{" "}
											{money(report.monthly)}
										</p>
									)}
									{report.expenses.map(([note, amount]) => (
										<div key={note}>
											{note} · {money(amount)}
										</div>
									))}
								</details>
								<small>
									{t(
										"Wheat and paid batch cost are shared by flour and bran weight. Monthly costs are spread over calendar days, even before payment. Cash changes only when paid.",
										"የስንዴና የምርት ወጪ በዱቄትና በፉርሽካ ክብደት ይከፋፈላል። ወርሃዊ ወጪ ከክፍያ በፊትም በወሩ ቀናት ይከፋፈላል። ገንዘብ የሚቀነሰው ሲከፈል ብቻ ነው።",
									)}
								</small>
							</article>
							<details>
								<summary>{t("Net cash for this period", "የዚህ ጊዜ የተጣራ ገንዘብ")} · {money(report.cash.net)}</summary>
								<p>{t("Cash received", "የገባ ገንዘብ")} · {money(report.cash.sales)}</p>
								<p>{t("Cash paid", "የተከፈለ ገንዘብ")} · {money(report.cash.costs)}</p>
								<p>{t("Includes collections and supplier payments on the payment date. Unpaid balances are excluded.", "የተሰበሰበ ዕዳና ለአቅራቢ የተከፈለው በክፍያው ቀን ይቆጠራል። ያልተከፈለ ቀሪ ሂሳብ አይካተትም።")}</p>
							</details>
							<strong>
								{t("Flour extraction", "የዱቄት ምርት መጠን")} ·{" "}
								{yieldText(report.products.flour.made, report.used)}
							</strong>
							<p>
								{t("Wheat received", "የገባ ስንዴ")} · {weight(report.received)} ·{" "}
								{money(report.purchases)}
							</p>
							<p>
								{t("Wheat milled", "የተፈጨ ስንዴ")} · {weight(report.used)}
							</p>
							{(["flour", "bran"] as const).map((k) => (
								<article key={k}>
									<strong>{w(k)}</strong>
									<div>
										{report.movement[k].sent>0&&<div>{t("Sent to shops","ወደ ሱቆች የተላከ")} · {weight(report.movement[k].sent)}</div>}
 {report.movement[k].returned>0&&<div>{t("Shop returns","ከሱቅ ተመላሽ")} · {weight(report.movement[k].returned)}</div>}
 {t("Produced", "የተመረተ")} · {weight(report.products[k].made)}
									</div>
									<div>
										{t("Sold", "የተሸጠ")} · {weight(report.products[k].sold)} ·{" "}
										{money(report.products[k].revenue)}
									</div>
									<div>
										{t("Cost of sales", "የተሸጠ ምርት ወጪ")} · {money(report.productCost[k])}
									</div>
									<div>
										{t("Gross profit", "ጠቅላላ ትርፍ")} · {money(report.products[k].revenue - report.productCost[k])}
									</div>
								</article>
							))}
							<p>
								{t("Unaccounted weight", "ያልተቆጠረ ክብደት")} · {weight(report.gap)}
							</p>
							<small>
								{t(
									"Synced activity only. Sales can include earlier batches. Production includes batches awaiting inspection.",
									"የተላኩ መዝገቦች ብቻ። ሽያጭ የቀድሞ ምርትን ሊያካትት ይችላል። ምርት ምርመራ የሚጠብቀውንም ያካትታል።",
								)}
							</small>
							<p>
								{t(
									"Completed batches show sales through the selected end date less production cost, before operating expenses.",
									"ሙሉ በሙሉ ለተሸጡ ምርቶች እስከተመረጠው የመጨረሻ ቀን ከተገኘው ሽያጭ የምርት ወጪ ተቀንሷል። የሥራ ማስኬጃ ወጪ አልተቀነሰም።",
								)}
							</p>
							{report.runs.map((r) => (
								<article key={r.lot}>
									<strong>
										{date(r.date)} · {r.source} → {r.lot}
									</strong>
									<div>
										{w("wheat")} · {weight(r.used)} ·{" "}
										{r.material!==undefined&&money(r.material)}
 {r.cost!==undefined&&r.perKg!==undefined&&<details>
 <summary>{t("Batch cost","የሎት ወጪ")} · {money(r.cost)} · {money(r.perKg)} / {w("kg")}</summary>
 <p>{t("Average per kg of flour and bran, rounded for display.","የዱቄትና የፉርሽካ አማካይ ወጪ በኪሎ ግራም።")}</p>
 {r.payments.map(p=><p key={p.reference}>{date(p.date)} · {p.reference} · {p.note}<br/>
 {t("Batch share","የሎቱ ድርሻ")} · {money(p.cents)}<br/>
 {t("Original payment","ጠቅላላ ክፍያ")} · {money(p.total)}</p>)}
 </details>}
										{r.margin !== null && (
											<div>
												{t("Sales less production cost", "ሽያጭ ሲቀነስ የምርት ወጪ")} ·{" "}
												{money(r.margin)}
											</div>
										)}
									</div>
									<div>
										{w("flour")} · {weight(r.flour)} ·{" "}
										{yieldText(r.flour, r.used)}
									</div>
									<div>
										{w("bran")} · {weight(r.bran)}
									</div>
									<div>
										{t("Unaccounted weight", "ያልተቆጠረ ክብደት")} · {weight(r.gap)}
									</div>
								</article>
							))}
						</>
					)}
				</>
			)}
		</details>
	);
}
