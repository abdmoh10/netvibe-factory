import { useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { State } from "./domain";
import { saleCopies } from "./millMetrics";

export function MillReceipts({
	events,
	lots,
	t,
	w,
	date,
	money,
	branch,
	staff,
	autoOpen = false,
	pending = false,
	initialId = "",
	proceed,
}: State & {
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	date: (s: string) => string;
	money: (n: number) => string;
	branch: string;
	staff: boolean;
	autoOpen?: boolean;
	pending?: boolean;
	initialId?: string;
	proceed?: { label: string; run: () => void };
}) {
	const [query, search] = useState("");
	const [limit, show] = useState(15);
	const [selected, choose] = useState(initialId);
	const copies = useMemo(() => saleCopies({ events, lots }), [events, lots]);
	const results = useMemo(() => {
		const key = query.trim().toLowerCase();
		return copies.filter((r) =>
			[r.customer, r.lot, r.id, date(r.date)].some((field) =>
				field.toLowerCase().includes(key),
			),
		);
	}, [copies, query, date]);
	const row = results.find((r) => r.id === selected);
	useLayoutEffect(() => {
		if (!row) return;
		document.body.classList.add("printing-sale");
		return () => document.body.classList.remove("printing-sale");
	}, [row]);
	const slip = row && (
		<article className="sale-slip">
 <header><b>{branch}</b><h3>{row.transfer?t("Transfer note","የዝውውር ሰነድ"):t("Sales receipt","የሽያጭ ደረሰኝ")} · #{row.id.slice(0,8).toUpperCase()}</h3></header>
			<strong>
				NetVibeFactory ·{" "}
				{pending
					? row.transfer?t("Pending sync · unconfirmed transfer","ማመሳሰል ይጠብቃል · ያልተረጋገጠ ዝውውር"):t("Pending sync · unconfirmed sale", "ማመሳሰል ይጠብቃል · ያልተረጋገጠ ሽያጭ")
					: row.transfer?w("ownShop"):t("Sale copy", "የሽያጭ ቅጂ")}
			</strong>
			<div>
				{row.sale?.sellerTin&&<div>{w("sellerTin")} · {row.sale.sellerTin}</div>}
			</div>
			<div>
				{date(row.date)} · {row.id}
			</div>
			<h3>{row.customer}</h3>{row.sale?.buyerTin&&<div>{w("buyerTin")} · {row.sale.buyerTin}</div>}
			<div>
				{row.item && w(row.item)} · {row.lot}
			</div>
			{row.packs && (
				<div>
					{row.packs} × {row.packName} ({row.qty / row.packs / 1000} {w("kg")})
				</div>
			)}
			<div>
				{row.qty / 1000} {w("kg")}
			</div>
			<hr/>
 {row.transfer?<><b>{t("Internal transfer · no payment","የውስጥ ዝውውር · ክፍያ የለም")}</b>
 {row.transfer.vehicle&&<div>{w("vehicle")} · {row.transfer.vehicle}</div>}
 {row.transfer.receiver&&<div>{w("receiver")} · {row.transfer.receiver}</div>}
 <p>{row.transfer.note}</p><p>{t("Receiver signature","የተቀባይ ፊርማ")} __________</p></>:<>
 {row.sale?.vatBps&&<><div>{t("Before VAT","ከተ.እ.ታ በፊት")} · {money(row.total-row.tax)}</div><div>VAT {row.sale.vatBps/100}% · {money(row.tax)}</div></>}
 <strong>
				{t("Total", "ድምር")} · {money(row.total)}
			</strong>
			<div>
				{t("Paid at sale", "በሽያጭ ጊዜ የተከፈለ")} · {money(row.paid)} {row.paid>0&&w(row.sale?.funds??"cash")}
			</div>
			<div>
				{t("Balance at sale", "በሽያጭ ጊዜ የቀረ")} · {money(row.due)}
			</div>
			<small>
				{t(
					"Internal copy only. Later payments excluded.",
					"ለውስጥ አገልግሎት ብቻ። በኋላ የተከፈለውን አያካትትም።",
				)}
			</small></>}
		</article>
	);
	return (
		<details
			open={autoOpen || undefined}
			id={initialId ? "saved-sale" : undefined}
			tabIndex={-1}
			className="entry-target"
			onToggle={(e) => {
				if (!e.currentTarget.open) choose("");
			}}
		>
			<summary>
				{pending
					? copies.some(r=>r.transfer)?t("Dispatches awaiting sync","ማመሳሰል የሚጠብቁ ስርጭቶች"):t("Sales awaiting sync", "ማመሳሰል የሚጠብቁ ሽያጮች")
					: staff
						? t("My latest receipts (up to 20)", "የቅርብ ጊዜ ደረሰኞቼ (እስከ 20)")
						: t("Receipts & transfer notes", "ደረሰኞችና የዝውውር ሰነዶች")}{" "}
				· {copies.length}
			</summary>
			<label>
				{t("Customer, lot, date or ID", "ደንበኛ፣ የምርት ኮድ፣ ቀን ወይም መለያ")}
				<input
					type="search"
					value={query}
					onChange={(e) => {
						search(e.target.value);
						choose("");
						show(15);
					}}
				/>
			</label>
			{slip ? (
				<>
					{slip}
					{proceed && selected === initialId && (
						<button type="button" onClick={proceed.run}>
							{proceed.label}
						</button>
					)}{" "}
					<button type="button" onClick={() => window.print()}>
						{t("Print copy", "ቅጂ ያትሙ")}
					</button>
					<button type="button" onClick={() => choose("")}>
						{t("Back to sales", "ወደ ሽያጭ ዝርዝር")}
					</button>
					{createPortal(
						<div className="print-sale">{slip}</div>,
						document.body,
					)}
				</>
			) : (
				<>
					{!results.length && <p>{t("No sales found", "ሽያጭ አልተገኘም")}</p>}
					{results.slice(0, limit).map((r) => (
						<button key={r.id} type="button" onClick={() => choose(r.id)}>
							{date(r.date)} · {r.customer} · {r.lot} · {r.transfer?w("transfer"):money(r.total)} ·{" "}
							{r.id.slice(0, 8)}
						</button>
					))}
					{results.length > limit && (
						<button type="button" onClick={() => show(limit + 15)}>
							{t("Show more", "ተጨማሪ አሳይ")}
						</button>
					)}
				</>
			)}
		</details>
	);
}
