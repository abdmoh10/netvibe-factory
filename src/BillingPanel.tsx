import { useEffect, useState } from "react";
import type { Scope } from "./access";
import { request, type Session } from "./session";

type Offer = { id: string; name: string; cents: number; months: number };
type Transfer = Offer & {
	owner: string;
	company: string;
	tenant: string;
	status: string;
	reference: string;
	plan: string;
	method: string;
	until_day?: string;
};
type Data = { admin: boolean; offers: Offer[]; transfers: Transfer[] };
export function BillingPanel({
	user,
	site,
	t,
	w,
}: {
	user: Session;
	site?: Scope;
	t: (en: string, am: string) => string;
	w: (k: string) => string;
}) {
	const [data, show] = useState<Data>();
	const [busy, wait] = useState(false);
	const [unconfirmed, track] = useState<string>();
	const [error, say] = useState(false);
	useEffect(() => {
		let active = true;
		request<Data>(user, "/api/billing")
			.then((d) => {
				if (active) show(d);
			})
			.catch(() => say(true));
		return () => {
			active = false;
		};
	}, [user]);
	async function send(body?: object, form?: HTMLFormElement) {
		const id =
			body && "action" in body && body.action === "review" && "id" in body
				? String(body.id)
				: unconfirmed;
		wait(true);
		say(false);
		try {
			if (body) {
				await request(user, "/api/billing", body);
				form?.reset();
			}
			const next = await request<Data>(
				user,
				id ? "/api/billing?review=" + encodeURIComponent(id) : "/api/billing",
			);
			show(next);
			track(undefined);
			if (id && !next.transfers.some((v) => v.id === id)) say(true);
		} catch {
			if (id) {
				track(id);
				show(undefined);
			}
			say(true);
		} finally {
			wait(false);
		}
	}
	if (
		!data?.admin &&
		(!site?.company || site.role !== "owner") &&
		!error &&
		!unconfirmed
	)
		return null;
	function price(o: Offer) {
		return [
			o.name,
			o.months + t(" months", " ወር"),
			(o.cents / 100).toFixed(2) + t(" ETB", " ብር"),
		].join(" · ");
	}
	return (
		<details>
			<summary>{t("Subscriptions", "የደንበኝነት ክፍያ")}</summary>
			<button type="button" disabled={busy} onClick={() => send()}>
				{unconfirmed
					? t("Check payment status", "የክፍያ ሁኔታ ያረጋግጡ")
					: t("Refresh", "ያድሱ")}
			</button>
			{error && (
				<p role="alert">
					{unconfirmed
						? t(
								"Decision unconfirmed. Reconnect and check before retrying.",
								"ውሳኔው አልተረጋገጠም። ከመድገምዎ በፊት እንደገና ይገናኙና ያረጋግጡ።",
							)
						: t(
								"Check your access, pending payments and transfer reference.",
								"መዳረሻዎን፣ ያልጸደቁ ክፍያዎችን እና የዝውውር መለያውን ያረጋግጡ።",
							)}
				</p>
			)}
			{data?.admin && (
				<>
					<form
						onSubmit={(e) => {
							e.preventDefault();
							const d = new FormData(e.currentTarget);
							void send(
								{
									action: "offer",
									name: d.get("name"),
									months: Number(d.get("months")),
									cents: Math.round(Number(d.get("price")) * 100),
								},
								e.currentTarget,
							);
						}}
					>
						<label>
							{t("Plan name", "የእቅዱ ስም")}
							<input required name="name" maxLength={80} />
						</label>
						<label>
							{t("Months", "ወራት")}
							<input required name="months" type="number" min="1" max="120" />
						</label>
						<label>
							{w("cents")}
							<input
								required
								name="price"
								type="number"
								min="0.01"
								step="0.01"
							/>
						</label>
						<button disabled={busy} type="submit">
							{t("Add plan", "ዕቅድ ይጨምሩ")}
						</button>
					</form>
					{data.offers.map((o) => (
						<article key={o.id}>
							{price(o)}{" "}
							<button
								disabled={busy}
								type="button"
								onClick={() => {
									if (confirm(t("Retire this plan?", "ይህ ዕቅድ ይቋረጥ?")))
										void send({ action: "retire", id: o.id });
								}}
							>
								{t("Retire", "ያቋርጡ")}
							</button>
						</article>
					))}
				</>
			)}
			{site?.company &&
				site.role === "owner" &&
				data &&
				data.offers.length > 0 && (
					<form
						onSubmit={(e) => {
							e.preventDefault();
							void send(
								{
									action: "submit",
									tenant: site.tenant,
									...Object.fromEntries(new FormData(e.currentTarget)),
								},
								e.currentTarget,
							);
						}}
					>
						<label>
							{t("Plan", "ዕቅድ")}
							<select name="offer">
								{data.offers.map((o) => (
									<option value={o.id} key={o.id}>
										{price(o)}
									</option>
								))}
							</select>
						</label>
						<label>
							{w("method")}
							<select name="method">
								{["bank", "telebirr"].map((v) => (
									<option key={v} value={v}>
										{w(v)}
									</option>
								))}
							</select>
						</label>
						<label>
							{w("reference")}
							<input name="reference" maxLength={80} required />
						</label>
						<button type="submit" disabled={busy}>
							{w("payment")}
						</button>
					</form>
				)}
			{data?.transfers
				.filter((v) => v.tenant === site?.tenant || data.admin)
				.map((v) => (
					<article key={v.id}>
						<strong>
							{v.company} ·{" "}
							{v.status === "rejected"
								? t("Rejected", "ውድቅ ተደርጓል")
								: w(v.status)}
						</strong>
						<div>{price({ ...v, name: v.plan })}</div>
						<div>
							{w(v.method)} · {v.reference}
						</div>
						{v.until_day && (
							<div>
								{t("Valid until", "የእድሳት ቀን")} {v.until_day}
							</div>
						)}
						{data.admin && v.owner !== user.uid && v.status === "pending" && (
							<div className="row">
								{["approved", "rejected"].map((decision) => (
									<button
										key={decision}
										type="button"
										disabled={busy}
										onClick={() => {
											if (
												confirm(
													`${t("Confirm after checking the transfer", "ዝውውሩን ካረጋገጡ በኋላ ያጽድቁ")} · ${w(decision)}`,
												)
											)
												void send({ action: "review", decision, id: v.id });
										}}
									>
										{decision === "approved"
											? t("Approve", "ያጽድቁ")
											: t("Reject", "ውድቅ ያድርጉ")}
									</button>
								))}
							</div>
						)}
					</article>
				))}
		</details>
	);
}
