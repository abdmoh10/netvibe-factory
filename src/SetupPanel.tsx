import { useEffect, useState } from "react";
import type { Scope } from "./access";
import { request, type Session } from "./session";
import type { Team } from "./setup";

type Props = {
	user: Session;
	site?: Scope;
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	refresh: (scopes: Scope[], target?: Partial<Scope>) => void;
};
export function SetupPanel({ user, site, t, w, refresh }: Props) {
	const [inbox, setInbox] = useState<Team[]>([]);
	const [staff, setStaff] = useState<Team[]>([]);
	const [error, say] = useState("");
	const [busy, wait] = useState(false);
	const [version, reload] = useState(0);
	useEffect(() => {
		let active = true;
		if (version >= 0)
			request<{ staff: Team[]; inbox: Team[] }>(user, "/api/setup")
				.then((v) => {
					if (active) {
						setInbox(v.inbox);
						setStaff(v.staff);
					}
				})
				.catch(() => say("retry"));
		return () => {
			active = false;
		};
	}, [user, version]);
	async function send(action: string, data: object, form?: HTMLFormElement) {
		wait(true);
		say("");
		try {
			const target = await request<Partial<Scope>>(user, "/api/setup", {
				action,
				...data,
				...(site && action !== "accept"
					? { tenant: site.tenant, branch: site.branch }
					: {}),
			});
			form?.reset();
			reload((n) => n + 1);
			refresh(await request<Scope[]>(user, "/api"), target);
		} catch {
			say("setupError");
		} finally {
			wait(false);
		}
	}
	function submit(action: string) {
		return (e: React.FormEvent<HTMLFormElement>) => {
			e.preventDefault();
			void send(
				action,
				Object.fromEntries(new FormData(e.currentTarget)),
				e.currentTarget,
			);
		};
	}
	const location = (
		<label>
			{t("Branch name", "የቅርንጫፍ ስም")}
			<input required name="location" maxLength={70} />
		</label>
	);
	return (
		<>
			{inbox.map((i) => (
				<article key={i.id}>
					{i.company} / {i.location} · {w(i.role)}{" "}
					<button
						disabled={busy}
						type="button"
						onClick={() => send("accept", { id: i.id })}
					>
						{t("Accept invitation", "ግብዣ ይቀበሉ")}
					</button>
				</article>
			))}
			{!site && (
				<form onSubmit={submit("start")}>
					<h2>{t("Register a factory", "ፋብሪካ ይመዝግቡ")}</h2>
					<p>
						{t(
							"Staff should accept their invitation instead.",
							"ሠራተኞች የተላከላቸውን ግብዣ ይቀበሉ።",
						)}
					</p>
					<label>
						{t("Business name", "የድርጅት ስም")}
						<input required maxLength={70} name="company" />
					</label>
					<label>
						{t("Factory type", "የፋብሪካ ዓይነት")}
						<select name="industry">
							{["bakery", "mill", "dairy"].map((i) => (
								<option key={i} value={i}>
									{w(i)}
								</option>
							))}
						</select>
					</label>
					{location}
					<button disabled={busy} type="submit">
						{t("Create factory", "ፋብሪካ ይፍጠሩ")}
					</button>
				</form>
			)}
			{site?.role === "owner" && site.company && (
				<details>
					<summary>{t("Staff and branches", "ሠራተኞችና ቅርንጫፎች")}</summary>
					<form onSubmit={submit("invite")}>
						<h2>{site.location}</h2>
						<p>
							{t(
								"Invitations appear at sign-in for seven days. No email is sent.",
								"ግብዣው ለሰባት ቀናት ሲገቡ ይታያል። ኢሜይል አይላክም።",
							)}
						</p>
						<label>
							{t("Staff email", "የሠራተኛ ኢሜይል")}
							<input name="email" type="email" required />
						</label>
						<label>
							{t("Role", "ሚና")}
							<select name="role">
								{["store", "operator", "sales", "quality"].map((r) => (
									<option key={r} value={r}>
										{w(r)}
									</option>
								))}
							</select>
						</label>
						<button disabled={busy} type="submit">
							{t("Invite staff", "ሠራተኛ ይጋብዙ")}
						</button>
					</form>
					{staff
						.filter((i) => i.branch === site.branch && i.tenant === site.tenant)
						.map((i) => (
							<article key={i.id}>
								{i.email} · {w(i.role)} ·{" "}
								{i.accepted
									? t("Active", "ንቁ")
									: i.expires <= Date.now()
										? t("Expired", "ጊዜው አልፏል")
										: t("Pending", "በመጠባበቅ ላይ")}
								{!i.accepted && i.expires <= Date.now() && (
									<button
										disabled={busy}
										type="button"
										onClick={() => void send("renew", { id: i.id })}
									>
										{t("Renew for 7 days", "ግብዣውን ለ7 ቀናት ያድሱ")}
									</button>
								)}
								<button
									disabled={busy}
									type="button"
									onClick={() => {
										if (
											confirm(t("Remove access for ", "መዳረሻ ይወገድ? ") + i.email)
										)
											void send("revoke", { id: i.id });
									}}
								>
									{t("Remove access", "መዳረሻ ያስወግዱ")}
								</button>
							</article>
						))}
					<form onSubmit={submit("expand")}>
						{location}
						<button disabled={busy} type="submit">
							{t("Add branch", "ቅርንጫፍ ያክሉ")}
						</button>
					</form>
				</details>
			)}
			{error && <p role="alert">{w(error)}</p>}
		</>
	);
}
