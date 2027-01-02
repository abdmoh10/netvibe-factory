import { useMemo, useState } from "react";
import type { State } from "./domain";
import { foodReport } from "./foodMetrics";
import { recipes } from "./domain";

export function FoodReport({
	industry,
	events,
	today,
	t,
	w,
	money,
	date,
}: {
	industry: "bakery" | "dairy";
	events: State["events"];
	today: string;
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	money: (n: number) => string;
	date: (s: string) => string;
}) {
	const [open, setOpen] = useState(false);
	const [from, setFrom] = useState(today);
	const [to, setTo] = useState(today);
	const recipe = recipes[industry];
	const report = useMemo(() => {
		if (!open || !from || !to || from > to || to > today) return null;
		try {
			return foodReport(industry, { events }, from, to);
		} catch {
			return undefined;
		}
	}, [open, from, to, today, events, industry]);
	const quantity = (amount: number, unit: string) =>
		amount / 1000 + " " + w(unit);
	return (
		<details onToggle={(e) => setOpen(e.currentTarget.open)}>
			<summary>
				{industry === "bakery"
					? t("Bakery report", "የዳቦ ፋብሪካ ሪፖርት")
					: t("Dairy report", "የወተት ፋብሪካ ሪፖርት")}
			</summary>
			{open && (
				<>
					<div className="row">
						<button
							type="button"
							onClick={() => {
								setFrom(today);
								setTo(today);
							}}
						>
							{t("Today", "ዛሬ")}
						</button>
						<button
							type="button"
							onClick={() => {
								setFrom(today.slice(0, 8) + "01");
								setTo(today);
							}}
						>
							{t("This month (Gregorian)", "ይህ ወር (እ.ኤ.አ.)")}
						</button>
					</div>
					<label>
						{t("From (Gregorian)", "ከ (እ.ኤ.አ.)")}
						<input
							type="date"
							max={today}
							value={from}
							onChange={(e) => setFrom(e.target.value)}
						/>
					</label>
					<label>
						{t("Through (Gregorian)", "እስከ (እ.ኤ.አ.)")}
						<input
							type="date"
							min={from}
							max={today}
							value={to}
							onChange={(e) => setTo(e.target.value)}
						/>
					</label>
					{report === null ? (
						<p role="alert">{t("Check both dates.", "ሁለቱን ቀኖች ያረጋግጡ።")}</p>
					) : report === undefined ? (
						<p role="alert">
							{t(
								"Could not reconcile this report. Refresh and check the production records.",
								"ሪፖርቱን ማመሳሰል አልተቻለም። ያድሱና የምርት መዝገቦችን ያረጋግጡ።",
							)}
						</p>
					) : (
						<>
							<p>
								{date(from)} – {date(to)}
							</p>
							<article>
								<strong>
									{t("Estimated operating result", "ግምታዊ የሥራ ውጤት")} ·{" "}
									{money(report.estimated)}
								</strong>
								<div>
									{t("Sales", "ሽያጭ")} · {money(report.revenue)}
								</div>
								<div>
									{t("Material cost of products sold", "የተሸጡ ምርቶች የግብዓት ወጪ")} ·{" "}
									{money(report.materialCost)}
								</div>
								<div>
									{t("Recorded expenses", "የተመዘገቡ ወጪዎች")} ·{" "}
									{money(report.expenses)}
								</div>
								<div>
									{t("Net cash", "የተጣራ ገንዘብ")} · {money(report.cash.net)}
								</div>
								<p>
									{t(
										"Sales less allocated material cost and recorded expenses. Not full accounting or tax profit; excludes unrecorded overhead and stock write-offs. Pending and disputed records are excluded.",
										"ሽያጭ ሲቀነስ የተሸጡ ምርቶች ግብዓት ወጪና የተመዘገቡ ወጪዎች። ሙሉ የሂሳብ ወይም የግብር ትርፍ አይደለም፤ ያልተመዘገበ ተጨማሪ ወጪና የክምችት ኪሳራ አይካተቱም። በመጠባበቅና ግምገማ ላይ ያሉ ግብይቶች አይካተቱም።",
									)}
								</p>
							</article>
							<article>
								<strong>{w(recipe.product)}</strong>
								<div>
									{t("Produced", "የተመረተ")} ·{" "}
									{quantity(report.produced, recipe.output)}
								</div>
								<div>
									{t("Sold", "የተሸጠ")} · {quantity(report.sold, recipe.output)}
								</div>
								<div>
									{t("Recorded batches", "የተመዘገቡ ባቾች")} · {report.batchesMade}
								</div>
								<div>
									{t("Material cost of production", "የምርት የግብዓት ወጪ")} ·{" "}
									{money(report.productionCost)}
								</div>
								{report.produced > 0 && (
									<div>
										{industry === "bakery"
											? t("Material cost per loaf", "የአንድ ዳቦ ግብዓት ወጪ")
											: t("Material cost per litre", "የአንድ ሊትር ግብዓት ወጪ")}{" "}
										·{" "}
										{money(
											Math.round(
												(report.productionCost * 1000) / report.produced,
											),
										)}
									</div>
								)}
								{industry === "dairy" ? (
									<>
										<div>
											{t("Unaccounted input", "ያልተቆጠረ ግብዓት")} ·{" "}
											{quantity(report.gap, recipe.unit)}
										</div>
										<p>
											{t(
												"Investigate volume differences; these do not certify food safety.",
												"የመጠን ልዩነትን ይመርምሩ፤ ይህ የምግብ ደህንነትን አያረጋግጥም።",
											)}
										</p>
									</>
								) : (
									<>
										<div>
											{t("Reported waste", "የተመዘገበ ብክነት")} ·{" "}
											{quantity(report.waste, recipe.unit)}
										</div>
										<div>
											{t("Batches with a waste record", "ብክነት የተመዘገበባቸው ባቾች")} ·{" "}
											{report.wasteRecords} / {report.batchesMade}
										</div>
									</>
								)}
							</article>
							{report.inputs.map((row) => (
								<article key={row.item}>
									<strong>{w(row.item)}</strong>
									<div>
										{t("Received", "የገባ")} ·{" "}
										{quantity(row.received, recipe.unit)}
									</div>
									<div>
										{t("Used in production", "ለምርት የዋለ")} ·{" "}
										{quantity(row.used, recipe.unit)}
									</div>
									<div>
										{t("Purchases", "ግዢ")} · {money(row.purchases)}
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
