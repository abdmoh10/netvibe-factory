import {Funds} from "./Funds";
import { useMemo, useState } from "react";
import { balances, type State } from "./domain";
import type { Scope } from "./access";
import { creditStatements, matchesStatement } from "./millMetrics";
import { commandId } from "./queue";
import { request, type Session } from "./session";

export function MillBalances({
	events,
	site,
	user,
	t,
	money,
	date,
	blocked,
	refresh,
}: {
	events: State["events"];
	site: Scope;
	user: Session;
	t: (en: string, am: string) => string;
	money: (n: number) => string;
	date: (s: string) => string;
	blocked: boolean;
	refresh: () => Promise<void>;
}) {
	const rows = useMemo(() => Array.from(balances(events).values()), [events]);
	const statements = useMemo(() => creditStatements(events), [events]);
	const [query, setQuery] = useState("");
	const [limit, setLimit] = useState(20);
	const results = useMemo(
		() => statements.filter((row) => matchesStatement(row, query)),
		[statements, query],
	);
	const [busy, wait] = useState(false);
	const [message, say] = useState("");
	const [search, find] = useState("");
	const [uncertain, check] = useState("");
	async function reload(id: string) {
		wait(true);
		try {
			await refresh();
			check("");
			say(
				t(
					"Check the payment list before retrying.",
					"ከመድገምዎ በፊት የክፍያ ዝርዝሩን ያረጋግጡ።",
				),
			);
		} catch {
			check(id);
			say(t("Reconnect to verify payment.", "ክፍያውን ለማረጋገጥ ይገናኙ።"));
		} finally {
			wait(false);
		}
	}
	return (
		<details>
			<summary>
				{t("Customer and supplier balances", "የደንበኞችና የአቅራቢዎች ቀሪ ሂሳብ")} ·{" "}
				{rows.length}
			</summary>
			<p role="status">{message}</p>
			{uncertain && (
				<button type="button" disabled={busy} onClick={() => reload(uncertain)}>
					{t("Check payments", "ክፍያዎችን ያረጋግጡ")}
				</button>
			)}
			<label>
				{t("Find name or batch", "ስም ወይም የምርት ኮድ ይፈልጉ")}
				<input
					type="search"
					value={search}
					onChange={(e) => find(e.target.value)}
				/>
			</label>
			{(["in", "out"] as const).map((direction) => {
				const group = rows.filter(
					(r) =>
						r.direction === direction &&
						(r.party + " " + r.lot)
							.toLowerCase()
							.includes(search.trim().toLowerCase()),
				);
				return (
					<section key={direction}>
						<strong>
							{direction === "in"
								? t("Customers owe", "ከደንበኞች የሚሰበሰብ")
								: t("Due to suppliers", "ለአቅራቢዎች የሚከፈል")}{" "}
							· {money(group.reduce((n, r) => n + r.due, 0))}
						</strong>
						{group.map((row) => (
							<details key={row.id + "-" + row.due}>
								<summary>
									{row.party} · {row.lot} · {date(row.date)} · {money(row.due)}{" "}
									· {row.id.slice(0, 8)}
								</summary>
								<form
									onSubmit={async (e) => {
										e.preventDefault();
										if (busy || blocked || uncertain) return;
										const data = new FormData(e.currentTarget);
										const cents = Math.round(Number(data.get("amount")) * 100);
										const reference = String(data.get("receipt")).trim();
										if (!reference || cents < 1 || cents > row.due) return;
										if (
											!confirm(
												row.party +
													" · " +
													row.lot +
													" · " +
													money(cents) +
													" · " +
													reference,
											)
										)
											return;
										wait(true);
										const id = commandId();
										try {
											await request(
												user,
												"/api/" +
													encodeURIComponent(site.tenant) +
													"/" +
													encodeURIComponent(site.branch),
												{
													id,
													command: {
														action: "settle",
 funds:data.get("funds")??"cash",
														invoice: row.id,
														direction,
														before: row.due,
														cents,
														reference,
													},
												},
												site.role,
											);
											await refresh();
											say(
												t("Payment recorded", "ክፍያ ተመዝግቧል") + " · " + reference,
											);
										} catch {
											await reload(id);
										} finally {
											wait(false);
										}
									}}
								>
									<label>
										{t("Payment (ETB)", "ክፍያ (ብር)")}
										<input
											required
											type="number"
											name="amount"
											min="0.01"
											step="0.01"
											max={row.due / 100}
										/>
									</label>
									<Funds t={t}/><label>
										{t("Unique receipt number", "ልዩ የደረሰኝ ቁጥር")}
										<input required name="receipt" maxLength={80} />
									</label>
									<button
										disabled={busy || blocked || !!uncertain}
										type="submit"
									>
										{direction === "in"
											? t("Record collection", "የገባ ክፍያ ይመዝግቡ")
											: t("Record supplier payment", "ለአቅራቢ የተከፈለውን ይመዝግቡ")}
									</button>
								</form>
							</details>
						))}
					</section>
				);
			})}
			<details>
				<summary>{t("Payment history", "የክፍያ ታሪክ")}</summary>
				<label>
					{t(
						"Find credit invoice by name, lot, ID or receipt",
						"በስም፣ በምርት ኮድ፣ በመለያ ወይም በደረሰኝ ይፈልጉ",
					)}
					<input
						type="search"
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setLimit(20);
						}}
					/>
				</label>
				<p role="status">
					{t("Credit invoices", "የዱቤ ደረሰኞች")} · {results.length}
				</p>
				{results.slice(0, limit).map((row) => (
					<details key={row.id}>
						<summary>
							{row.incoming ? t("Sale", "ሽያጭ") : t("Purchase", "ግዢ")} ·{" "}
							{row.party} · {row.lot} · {date(row.date)} · {row.id.slice(0, 8)}{" "}
							·{" "}
							{row.due
								? t("Balance", "ቀሪ") + " " + money(row.due)
								: t("Paid in full", "ሙሉ በሙሉ ተከፍሏል")}
						</summary>
						<p>
							{t("Invoice total", "ጠቅላላ ሂሳብ")} · {money(row.total)}
						</p>
						<p>
							{t("Initial payment", "የመጀመሪያ ክፍያ")} · {money(row.initial)}
						</p>
						{row.payments.map((p) => (
							<article key={p.reference}>
								{date(p.date)} · {p.reference} · {row.incoming ? "+" : "−"}
								{money(p.cents)}
								<br />
								{t("Balance after payment", "ከክፍያ በኋላ የቀረ")} ·{" "}
								{money(p.remaining)}
							</article>
						))}
						<strong>
							{t("Total paid", "ጠቅላላ ክፍያ")} · {money(row.total - row.due)}
						</strong>
					</details>
				))}
				{results.length > limit && (
					<button type="button" onClick={() => setLimit(limit + 20)}>
						{t("Show more", "ተጨማሪ አሳይ")}
					</button>
				)}
			</details>
		</details>
	);
}
