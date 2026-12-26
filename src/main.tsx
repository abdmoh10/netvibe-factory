import { useState } from "react";
import { createRoot } from "react-dom/client";
import { grants, type Scope } from "./access";
import { BillingPanel } from "./BillingPanel";
import { Brand } from "./Brand";
import { logo } from "./logo";
import { SetupPanel } from "./SetupPanel";
import { login, request, type Session } from "./session";
import { words } from "./words";
import "./style.css";

type T = (en: string, am: string) => string;
function App() {
	const [am, set] = useState(localStorage.lang === "am");
	const t: T = (en, et) => (am ? et : en);
	const w = (name: string) => words[name]?.[am ? 1 : 0] ?? name;
	const [loading, busy] = useState(false);
	const [Workspace, setWorkspace] =
		useState<typeof import("./Workspace").Workspace>();
	const [user, sign] = useState<Session>();
	const [sites, load] = useState<Scope[]>([]);
	const [index, pick] = useState(0);
	const [error, fail] = useState("");
	const [et, calendar] = useState(false);
	return (
		<main className={user ? "inside" : "entry"} lang={t("en", "am")}>
			<header>
				<strong>
					<span className="mark">
						<img src={logo} alt="" width="90" height="90" />
					</span>
					NetVibe<span>Factory</span>
				</strong>
				<button
					type="button"
					onClick={() => {
						localStorage.lang = t("am", "en");
						set(!am);
					}}
				>
					{t("አማርኛ", "English")}
				</button>
			</header>
			{!user ? (
				<div className="gate">
					<Brand title={t("Factory workspace", "የፋብሪካ የሥራ ቦታ")} />
					<form
						onSubmit={async (e) => {
							e.preventDefault();
							if (loading) return;
							busy(true);
							fail("");
							const d = new FormData(e.currentTarget);
							try {
								const u = await login(
									String(d.get("email")),
									String(d.get("password")),
									String(d.get("role")),
									(e.nativeEvent as SubmitEvent).submitter?.getAttribute(
										"value",
									) === "register",
								);
								if (!u) {
									fail("verify");
									return;
								}
								const [scopes, workspace] = await Promise.all([
									request<Scope[]>(u, "/api"),
									import("./Workspace"),
								]);
								setWorkspace(() => workspace.Workspace);

								load(scopes);
								pick(0);
								sign(u);
								fail("");
							} catch {
								fail(navigator.onLine === false ? "retry" : "signin");
							} finally {
								busy(false);
							}
						}}
					>
						<h1>{t("Welcome back", "እንኳን ደህና መጡ")}</h1>
						<p>
							{t("Sign in to your factory workspace.", "ወደ ፋብሪካዎ የሥራ ቦታ ይግቡ።")}
						</p>
						{import.meta.env.DEV ? (
							<label>
								{t("Practice role · sample data", "የልምምድ ሚና")}
								<select name="role">
									{[
										...Object.keys(grants),
										"newowner",
										"newstaff",
										"reviewer",
									].map((r) => (
										<option key={r} value={r}>
											{w(r)}
										</option>
									))}
								</select>
							</label>
						) : (
							<>
								<label>
									{t("Email", "ኢሜይል")}
									<input
										autoComplete="email"
										name="email"
										type="email"
										required
									/>
								</label>
								<label>
									{t("Password", "የይለፍ ቃል")}
									<input
										autoComplete="current-password"
										name="password"
										type="password"
										required
									/>
								</label>
							</>
						)}
						<button type="submit" disabled={loading}>
							{loading ? t("Loading…", "በመጫን ላይ…") : t("Sign in", "ይግቡ")}
						</button>
						{!import.meta.env.DEV && (
							<button type="submit" disabled={loading} value="register">
								{t("Create account", "መለያ ይፍጠሩ")}
							</button>
						)}
						<span role="alert">{w(error)}</span>
					</form>
				</div>
			) : (
				<>
					{sites.length > 0 && (
						<label>
							{t("Workplace", "የሥራ ቦታ")}
							<select
								value={index}
								onChange={(e) => pick(Number(e.target.value))}
							>
								{sites.map((s, i) => (
									<option key={JSON.stringify(s)} value={i}>
										{s.company ?? s.tenant} / {s.location ?? w(s.branch)} ·{" "}
										{w(s.role)}
									</option>
								))}
							</select>
						</label>
					)}
					<div className="row">
						<button type="button" onClick={() => calendar(!et)}>
							{et
								? t("Gregorian", "እ.ኤ.አ.")
								: t("Ethiopian dates", "የኢትዮጵያ ቀን")}
						</button>
						<button
							type="button"
							onClick={() => {
								sign(undefined);
								void user.logout();
							}}
						>
							{t("Sign out", "ይውጡ")}
						</button>
					</div>
					<BillingPanel
						key={sites[index]?.tenant}
						user={user}
						site={sites[index]}
						t={t}
						w={w}
					/>
					<SetupPanel
						key={`${sites[index]?.tenant}:${sites[index]?.branch}`}
						user={user}
						site={sites[index]}
						t={t}
						w={w}
						refresh={(next, target) => {
							const active = target?.tenant ? target : sites[index];
							load(next);
							pick(
								Math.max(
									0,
									next.findIndex(
										(s) =>
											s.tenant === active?.tenant &&
											s.branch === active?.branch,
									),
								),
							);
						}}
					/>
					{sites[index] && Workspace && (
						<Workspace
							key={JSON.stringify(sites[index])}
							user={user}
							site={sites[index]}
							t={t}
							w={w}
							et={et}
						/>
					)}
				</>
			)}
		</main>
	);
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
