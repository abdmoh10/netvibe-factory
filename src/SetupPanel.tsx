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
	const [register, showRegistration] = useState(false);
	const [inbox, setInbox] = useState<Team[]>([]);
	const [staff, setStaff] = useState<Team[]>([]);
	const [error, say] = useState("");
	const [busy, wait] = useState(true);
	const [uncertain, check] = useState(false);
	const [checked, mark] = useState(false);
	useEffect(() => {
		let active = true;
		async function read() {
			try {
				const team = await request<{ staff: Team[]; inbox: Team[] }>(user, "/api/setup");
				if (!active) return;
				setInbox(team.inbox);
				showRegistration(false);
				setStaff(team.staff);
				check(false);
				mark(true);
				say("");
			} catch {
				if (active) say("retry");
			} finally {
				if (active) wait(false);
			}
		}
		void read();
		return () => {
			active = false;
		};
	}, [user]);
	async function recheck() {
		wait(true);
		try {
			const team = await request<{ staff: Team[]; inbox: Team[] }>(user, "/api/setup");
			const scopes = await request<Scope[]>(user, "/api");
			setInbox(team.inbox);
			setStaff(team.staff);
			check(false);
			mark(true);
			say("");
			refresh(scopes);
		} catch {
			say("retry");
		} finally {
			wait(false);
		}
	}
	async function send(action: string, data: object, form?: HTMLFormElement) {
		if (busy || uncertain) return;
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
			const scopes = await request<Scope[]>(user, "/api");
			const team = await request<{ staff: Team[]; inbox: Team[] }>(user, "/api/setup");
			form?.reset();
			setStaff(team.staff);
			setInbox(team.inbox);
			mark(true);
			refresh(scopes, target);
		} catch (e) {
			if (e instanceof Error && e.message === "setupError") say("setupError");
			else check(true);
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
			{uncertain && <p role="alert">{t(
				"Change unconfirmed. Reconnect and check access before trying again.",
				"ለውጡ አልተረጋገጠም። እንደገና ከመሞከርዎ በፊት ይገናኙና መዳረሻዎን ያረጋግጡ።",
			)}</p>}
			{!site && checked && !inbox.length && !uncertain && <p role="status">{t(
				"No invitation found. Ask the owner to invite the email you verified, then check again.",
				"ግብዣ አልተገኘም። ባለቤቱ ባረጋገጡት ኢሜይል እንዲጋብዝዎ ይጠይቁና እንደገና ያረጋግጡ።",
			)}</p>}
			<button type="button" disabled={busy} onClick={recheck}>
				{t("Check invitations and access", "ግብዣዎችንና መዳረሻን ያረጋግጡ")}
			</button>
			{inbox.map((i) => (
				<article key={i.id}>
					{i.company} / {i.location} · {w(i.role)}{" "}
					<button
						disabled={busy || uncertain}
						type="button"
						onClick={() => send("accept", { id: i.id })}
					>
						{t("Accept invitation", "ግብዣ ይቀበሉ")}
					</button>
				</article>
			))}
			{!site && checked && !!inbox.length && !register && !uncertain && (
				<button type="button" disabled={busy} onClick={() => showRegistration(true)}>
					{t("I own a different factory", "ሌላ ፋብሪካ አለኝ")}
				</button>
			)}
			{!site && checked && (!inbox.length || register) && !uncertain && (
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
					<button disabled={busy || uncertain} type="submit">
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
								"Ask staff to sign in with this verified email within seven days and accept here. No invitation email is sent.",
								"ሠራተኛው በዚህ በተረጋገጠ ኢሜይል በሰባት ቀናት ውስጥ ገብቶ ግብዣውን እዚህ ይቀበል። የግብዣ ኢሜይል አይላክም።",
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
						<button disabled={busy || uncertain} type="submit">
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
										disabled={busy || uncertain}
										type="button"
										onClick={() => void send("renew", { id: i.id })}
									>
										{t("Renew for 7 days", "ግብዣውን ለ7 ቀናት ያድሱ")}
									</button>
								)}
								<button
									disabled={busy || uncertain}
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
						<button disabled={busy || uncertain} type="submit">
							{t("Add branch", "ቅርንጫፍ ያክሉ")}
						</button>
					</form>
				</details>
			)}
			{error && <p role="alert">{w(error)}</p>}
		</>
	);
}
