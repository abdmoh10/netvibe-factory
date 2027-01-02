import {startSession} from "./startSession";
import { bundled } from "./native";
import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { grants, type Scope } from "./access";
import { Brand } from "./Brand";
import { logo } from "./logo";
import { login, request, type Session } from "./session";
import {entryWords} from "./entryWords";
import {entryError} from "./entryError";
import "./style.css";

type T = (en: string, am: string) => string;
const MillDemo=import.meta.env.VITE_FIREBASE_PROJECT_ID==="netvibefactory-staging"?lazy(async()=>{
 try{
  const [{default:Demo},{words}]=await Promise.all([import("./MillDemo"),import("./words")]);
  const {demoMill}=await import("./demoMill");
  const examples=await Promise.all([demoMill(false),demoMill(true)]);
  return {default:(props:{t:T;w:(key:string)=>string;close:()=>void})=><Demo {...props} w={k=>words[k]?props.t(...words[k]):k} examples={examples}/>};
 }catch{
  return {default:({t,close}:{t:T;w:(key:string)=>string;close:()=>void})=><button type="button" onClick={close}>{t("Demo unavailable. Back to sign in","ማሳያው አይገኝም። ወደ መግቢያ ይመለሱ")}</button>};
 }
}):null;
const Offline = lazy(async () => {
	try {
		const [{default:Local},{words}]=await Promise.all([import("./Offline"),import("./words")]);
  return {default:({t,close}:{t:T;close:()=>void})=>
   <Local t={t} close={close} w={k=>words[k]?t(...words[k]):k}/>};
	} catch {
		return {
			default: ({ t }: { t: T }) => (
				<button type="button" onClick={() => window.location.reload()}>
					{t(
						"Offline files unavailable. Reconnect and reload.",
						"መረጃው አልተገኘም። ከኢንተርኔት ጋር ይገናኙና ያድሱ።",
					)}
				</button>
			),
		};
	}
});
function preferredLanguage() {
	try {
		return localStorage.getItem("lang") === "am";
	} catch {
		return false;
	}
}
function App() {
	const [demo,openDemo]=useState(false);
 const [local, openLocal] = useState(false);
	const [am, set] = useState(preferredLanguage);
	const t: T = (en, et) => (am ? et : en);
	const [words,setWords]=useState(entryWords);
	const w = (name: string) => words[name]?.[am ? 1 : 0] ?? name;
	const [offline, setOffline] = useState(false);
	const [cacheError, setCacheError] = useState(false);
	useEffect(() => {
		if (!import.meta.env.PROD) return;
		let active = true;
		const status = () => {
			setOffline(!navigator.onLine);
			if (!navigator.onLine) return;
			if (bundled) return;
			if (!("serviceWorker" in navigator)) {
				setCacheError(true);
				return;
			}
			navigator.serviceWorker
				.register("/sw.js", { updateViaCache: "none" })
				.then((registration) => {
					if (!active) return;
					setCacheError(false);
					const worker = registration.installing;
					worker?.addEventListener("statechange", () => {
						if (active && worker.state === "redundant" && !registration.active)
							setCacheError(true);
					});
				})
				.catch(() => {
					if (active) setCacheError(true);
				});
		};
		status();
		window.addEventListener("online", status);
		window.addEventListener("offline", status);
		return () => {
			active = false;
			window.removeEventListener("online", status);
			window.removeEventListener("offline", status);
		};
	}, []);
	const [loading, busy] = useState(false);
 const [panels,setPanels]=useState<typeof import("./OwnerPanels")>();
 const {BillingPanel,SetupPanel}=panels??{};
	const [Workspace, setWorkspace] =
		useState<typeof import("./Workspace").Workspace>();
	const [user, sign] = useState<Session>();
	const [sites, load] = useState<Scope[]>([]);
	const [index, pick] = useState(0);
	const [error, fail] = useState("");
	const [et, calendar] = useState(false);
	useEffect(() => {
		if (!user) return;
		let live = true,
			checking = false;
		const refresh = async () => {
			if (checking || document.hidden || navigator.onLine === false) return;
			checking = true;
			try {
				const scopes = await request<Scope[]>(user, "/api");
				if (!live) return;
				const lost = sites.some(
					(old) =>
						!scopes.some(
							(now) =>
								old.tenant === now.tenant &&
								old.branch === now.branch &&
								old.role === now.role &&
								old.industry === now.industry,
						),
				);
				if (lost) {
					sign(undefined);
					load([]);
					fail("denied");
					void user.logout();
				}
				await (await import("./device")).checkEnrollment(user.uid, scopes);
			} catch (e) {
				if (live && e instanceof Error && e.message === "signin") {
					sign(undefined);
					load([]);
					fail("signin");
					void user.logout();
				}
			} finally {
				checking = false;
			}
		};
		const timer = window.setInterval(refresh, 300000);
		window.addEventListener("online", refresh);
		document.addEventListener("visibilitychange", refresh);
		return () => {
			live = false;
			window.clearInterval(timer);
			window.removeEventListener("online", refresh);
			document.removeEventListener("visibilitychange", refresh);
		};
	}, [user, sites]);
	return (
		<main className={user || demo ? "inside" : "entry"} lang={t("en", "am")}>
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
						try {
							localStorage.setItem("lang", t("am", "en"));
						} catch {
							// The language can still change for this session with storage disabled.
						}
						set(!am);
					}}
				>
					{t("አማርኛ", "English")}
				</button>
			</header>
			{import.meta.env.VITE_FIREBASE_PROJECT_ID ===
				"netvibefactory-staging" && (
				<p
					role="note"
					style={{
						padding: "8px 12px",
						borderRadius: 8,
						background: "#fff3ce",
						color: "#573a05",
						fontSize: 14,
					}}
				>
					{t("Testing only. Use sample data.", "ለሙከራ ብቻ። የሙከራ መረጃ ይጠቀሙ።")}
 <small> · {t("Build","ስሪት")} {import.meta.env.VITE_FACTORY_REVISION||t("unknown","ያልታወቀ")}</small>
				</p>
			)}
			{offline && !local && (
				<p role="status">
					{user
						? t(
								"Offline. Check pending work when you reconnect.",
								"ከመስመር ውጭ። ሲገናኙ ያልተመሳሰለውን ሥራ ይፈትሹ።",
							)
						: t(
								"Offline. Reconnect to sign in or open a prepared device.",
								"ከመስመር ውጭ። ለመግባት ኢንተርኔት ያስፈልጋል።",
							)}
				</p>
			)}
			{cacheError && (
				<p role="status">
					{t(
						"Offline startup unavailable on this device.",
						"በዚህ መሣሪያ ያለ ኢንተርኔት መክፈት አይቻልም።",
					)}
				</p>
			)}
			{demo&&MillDemo&&!user ? <Suspense fallback={<p>{t("Loading…","በመጫን ላይ…")}</p>}><MillDemo t={t} w={w} close={()=>openDemo(false)}/></Suspense> : local ? (
				<Suspense fallback={<p>{t("Loading…", "በመጫን ላይ…")}</p>}>
					<Offline t={t} close={() => openLocal(false)} />
				</Suspense>
			) : !user ? (
				<div className="gate">
					<Brand title={t("Factory workspace", "የፋብሪካ የሥራ ቦታ")} />
     {MillDemo&&<div style={{padding:"16px 20px 0"}}><button type="button" disabled={loading} style={{width:"100%"}} onClick={()=>openDemo(true)}>{t("Try the flour mill demo","የዱቄት ፋብሪካ ማሳያን ይሞክሩ")}</button></div>}
					<form
						onSubmit={async (e) => {
							e.preventDefault();
							if (loading) return;
							busy(true);
							fail("");
							const d = new FormData(e.currentTarget);
                            const choice = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
                            const action = choice === "register" || choice === "resend" ? choice : "signin";
							try {
								const u = await login(
									String(d.get("email")),
									String(d.get("password")),
									String(d.get("role")),
									action,
								);
								if (!u) {
									fail("verify");
									return;
								}
								const {scopes,workspace}=await startSession(
         u,()=>request<Scope[]>(u,"/api"),()=>Promise.all([
          import("./Workspace"),
          u.staff?undefined:import("./OwnerPanels"),import("./words")
         ]),
         async(uid,branches)=>(await import("./device")).checkEnrollment(uid,branches)
        );
        setWorkspace(() => workspace[0].Workspace);
        setPanels(workspace[1]);
        setWords(workspace[2].words);

								load(scopes);
								pick(0);
								sign(u);
								fail("");
							} catch (reason) {
        fail(entryError(reason,action,navigator.onLine));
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
									{t(
										"Staff username or owner email",
										"የሠራተኛ መጠቀሚያ ስም ወይም የባለቤት ኢሜይል",
									)}
									<input
										autoComplete="username"
										autoCapitalize="none"
										spellCheck={false}
										name="email"
										type="text"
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
						<button type="submit" disabled={loading || offline}>
							{loading ? t("Loading…", "በመጫን ላይ…") : t("Sign in", "ይግቡ")}
						</button>
						{!import.meta.env.DEV && (
							<button
								type="submit"
								disabled={loading || offline}
								value="register"
							>
								{t("Create owner account", "የባለቤት መለያ ይፍጠሩ")}
							</button>
						)}
						<button
							disabled={loading}
							type="button"
							style={{ marginTop: 12, width: "100%" }}
							onClick={() => openLocal(true)}
						>
							{t("Open offline", "ያለ ኢንተርኔት ይክፈቱ")}
						</button>
						{!bundled &&
							!(navigator as Navigator & { standalone?: boolean }).standalone &&
							!window.matchMedia?.("(display-mode: standalone)").matches && (
								<details>
									<summary>
										{t("Install on iPhone or iPad", "በiPhone ወይም iPad ላይ ይጫኑ")}
									</summary>
									<ol>
										<li>
											{t(
												"Sync pending work before switching. Keep your browser data.",
												"ከመቀየርዎ በፊት በመጠባበቅ ላይ ያሉ መዝገቦችን ያመሳስሉ። የአሳሹን ውሂብ አያጥፉ።",
											)}
										</li>
										<li>
											{t(
												"In Safari, tap Share → Add to Home Screen. Turn on Open as Web App if shown, then tap Add.",
												"በSafari ውስጥ Share → Add to Home Screen ይጫኑ። Open as Web App ከታየ ያብሩትና Add ይጫኑ።",
											)}
										</li>
										<li>
											{t(
												"While online, open Factory from the Home Screen, sign in and set up Offline access there.",
												"ኢንተርኔት እያለ ከመነሻ ገጹ Factory ይክፈቱ፣ ይግቡና ያለ ኢንተርኔት መግቢያን ያዘጋጁ።",
											)}
										</li>
									</ol>
								</details>
							)}
						<span role="alert">{w(error)}</span>
                        {!import.meta.env.DEV && ["verify","unverified","verificationDelivery","ownerExists"].includes(error) && (
                          <button type="submit" value="resend" disabled={loading || offline}>
                            {t("Resend verification email", "የማረጋገጫ ኢሜይል ደግመው ይላኩ")}
                          </button>
                        )}
       {error==="workspaceUnavailable"&&<button type="button" disabled={loading}
        onClick={()=>window.location.reload()}>{t("Reload sign-in","መግቢያውን ያድሱ")}</button>}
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
					{!user.staff && BillingPanel && SetupPanel && (
						<>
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
						</>
					)}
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
