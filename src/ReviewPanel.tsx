import { useState } from "react";
import type { Scope } from "./access";
import type { Command, State } from "./domain";
import { commandId } from "./queue";
import { request, type Session } from "./session";

type Labels = {
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	lots: State["lots"];
};
type Review = Extract<Command, { action: "review" }>;
export function ReviewItem({
	id,
	command,
	lots,
	t,
	w,
}: Labels & { id: string; command: Review }) {
	const c = command.original;
	const lot = "lot" in c ? lots.find((l) => l.lot === c.lot) : undefined;
	return (
		<>
			<strong>
				{w(c.action)} · {"lot" in c && c.lot}
			</strong>
			<p>
				{command.reason === "expiry"
					? t("Expiry date passed", "የማብቂያ ቀኑ አልፏል")
					: w(command.reason)}
			</p>
			<div>
				{w("recordedAt")} ·{" "}
				{c.recordedAt && new Date(c.recordedAt).toLocaleString()}
			</div>
			{"qty" in c && (
				<div>
					{w("qty")} · {c.qty / 1000}{" "}
					{c.action === "sell" && lot ? w(lot.unit) : ""}
				</div>
			)}
			{c.action === "sell" && (
				<div>
					{w("customer")} · {c.customer} {c.packName} {c.packs}
				</div>
			)}
			{c.action === "receive" && (
				<div>
					{w("supplier")} · {c.supplier} {c.ingredient && w(c.ingredient)}
				</div>
			)}
			{c.action === "make" && (
				<div>
					{w("source")} · {c.source} ({c.used / 1000}){" "}
					{c.extras?.map((i) => `${i.source} (${i.used / 1000})`).join(", ")}{" "}
					{c.bran && `${w("bran")} ${c.bran / 1000}`} {c.record}
				</div>
			)}
			{"paidCents" in c && c.paidCents !== undefined && (
				<div>
					{t("Paid at entry", "በምዝገባ ጊዜ የተከፈለ")} ·{" "}
					{(c.paidCents / 100).toFixed(2)} {t("ETB", "ብር")}
				</div>
			)}
			{"cents" in c && (
				<div>
					{(c.cents / 100).toFixed(2)} {t("ETB", "ብር")}
				</div>
			)}
			{lot && (
				<div>
					{t("Current stock", "የአሁኑ ክምችት")} · {lot.qty / 1000} {w(lot.unit)} ·{" "}
					{w(lot.status)}
				</div>
			)}
			<small>
				{w("reviewId")} · {id}
			</small>
		</>
	);
}
export function ReviewPanel({
	events,
	user,
	site,
	t,
	w,
	lots,
	refresh,
}: Labels & {
	events: State["events"];
	user: Session;
	site: Scope;
	refresh: () => Promise<void>;
}) {
	const [busy, wait] = useState(false);
	const [error, say] = useState(false);
	const closed = new Set(
		events.flatMap((e) =>
			e.command.action === "resolve" ? [e.command.reviewId] : [],
		),
	);
	const open = events.flatMap((e) =>
		e.command.action === "review" && !closed.has(e.id)
			? [{ id: e.id, command: e.command }]
			: [],
	);
	if (!open.length) return null;
	return (
		<details>
			<summary>
				{t("Offline entries to review", "የሚገመገሙ መረጃዎች")} · {open.length}
			</summary>
			<p>
				{t(
					"These entries did not change stock or cash. Check the physical stock and payment. Record any correction separately before closing.",
					"እነዚህ መዝገቦች ክምችትና ገንዘብ አልቀየሩም። ክምችትና ክፍያውን ይፈትሹ። ከመዝጋትዎ በፊት ማስተካከያውን ለብቻ ይመዝግቡ።",
				)}
			</p>
			{error && (
				<p role="alert">
					{t("Refresh and check review status.", "ያድሱና የግምገማ ሁኔታን ያረጋግጡ።")}
				</p>
			)}
			{open.map((item) => (
				<form
					key={item.id}
					onSubmit={async (e) => {
						e.preventDefault();
						const note = String(
							new FormData(e.currentTarget).get("resolution"),
						).trim();
						if (!note) return;
						wait(true);
						say(false);
						try {
							await request(
								user,
								`/api/${encodeURIComponent(site.tenant)}/${encodeURIComponent(site.branch)}`,
								{
									id: commandId(),
									command: { action: "resolve", reviewId: item.id, note },
								},
							);
							await refresh();
						} catch {
							say(true);
						} finally {
							wait(false);
						}
					}}
				>
					<ReviewItem {...item} t={t} w={w} lots={lots} />
					<label>
						{t("How was this resolved?", "እንዴት ተፈታ?")}
						<input name="resolution" required maxLength={400} />
					</label>
					<button type="submit" disabled={busy}>
						{t("Close review", "ግምገማውን ይዝጉ")}
					</button>
				</form>
			))}
		</details>
	);
}
