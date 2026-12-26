import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { grants, type Scope } from "./access";
import { BillingPanel } from "./BillingPanel";
import {
	batches,
	ingredients,
	type Pack,
	type Recipe,
	recalledSales,
	recipes,
	type State,
	scale,
	schema,
	type summary,
} from "./domain";
import { reservedLots } from "./reservations";
import { SetupPanel } from "./SetupPanel";
import { login, queue, request, type Session } from "./session";
import { words } from "./words";
import "./style.css";

type View = Scope & {
	lots: State["lots"];
	confirmedSales?: string[];
	today: string;
	presets?: Recipe[];
	packOptions?: Pack[];
	events?: State["events"];
	totals?: ReturnType<typeof summary>;
};
type T = (en: string, am: string) => string;
function App() {
	const [am, set] = useState(localStorage.lang === "am");
	const t: T = (en, et) => (am ? et : en);
	const w = (name: string) => words[name]?.[am ? 1 : 0] ?? name;
	const [user, sign] = useState<Session>();
	const [sites, load] = useState<Scope[]>([]);
	const [index, pick] = useState(0);
	const [error, fail] = useState("");
	const [et, calendar] = useState(false);
	return (
		<main lang={t("en", "am")}>
			<header>
				<strong>NetVibeFactory</strong>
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
				<form
					onSubmit={async (e) => {
						e.preventDefault();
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
							const scopes = await request<Scope[]>(u, "/api");

							load(scopes);
							pick(0);
							sign(u);
							fail("");
						} catch {
							fail("signin");
						}
					}}
				>
					<h1>{t("Welcome", "እንኳን ደህና መጡ")}</h1>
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
								<input name="email" type="email" required />
							</label>
							<label>
								{t("Password", "የይለፍ ቃል")}
								<input name="password" type="password" required />
							</label>
						</>
					)}
					<button type="submit">{t("Sign in", "ይግቡ")}</button>
					{!import.meta.env.DEV && (
						<button type="submit" value="register">
							{t("Create account", "መለያ ይፍጠሩ")}
						</button>
					)}
					<span role="alert">{w(error)}</span>
				</form>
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
					{sites[index] && (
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
function Workspace({
	site,
	user,
	t,
	w,
	et,
}: {
	site: Scope;
	user: Session;
	t: T;
	w: (s: string) => string;
	et: boolean;
}) {
	const [q] = useState(() => queue<View>(user, site));
	const [view, show] = useState<View>();
	const [saleLot, setSaleLot] = useState("");
	const [packName, setPackName] = useState("");
	const [packCount, setPackCount] = useState("");
	const [presetName, setPreset] = useState("");
	const [count, setCount] = useState("");
	const [action, choose] = useState("");
	const [message, say] = useState("");
	const preset =
		action === "make"
			? view?.presets?.find((p) => p.name === presetName)
			: undefined;
	const plan = preset ? scale(preset, Number(count)) : [];
	const available = (i: (typeof plan)[number]) =>
		(view?.lots ?? [])
			.filter(
				(l) =>
					l.raw &&
					l.item === i.item &&
					l.status === "released" &&
					l.expiry > (view?.today ?? "") &&
					l.qty >= i.used,
			)
			.sort((a, b) => a.expiry.localeCompare(b.expiry));
	const shortage = plan.some((i) => !available(i).length);
	const syncing = useRef(false);
	const [busy, wait] = useState(false);
	const [pending, update] = useState<Awaited<ReturnType<typeof q.list>>>([]);
	useEffect(() => {
		let live = true;
		Promise.all([q.read(), q.list()])
			.then(([v, p]) => {
				if (live) {
					show(v);
					update(p);
				}
			})
			.catch(() => say("retry"));
		return () => {
			live = false;
		};
	}, [q]);
	useEffect(() => {
		const reconnect = async () => {
			if (syncing.current || !pending.length) return;
			syncing.current = true;
			wait(true);
			try {
				show(await q.sync());
				update(await q.list());
				say("saved");
			} catch {
				say("retry");
			} finally {
				syncing.current = false;
				wait(false);
			}
		};
		window.addEventListener("online", reconnect);
		return () => window.removeEventListener("online", reconnect);
	}, [pending, q]);
	async function save(data?: FormData) {
		if (syncing.current) return;
		syncing.current = true;
		wait(true);
		say("");
		try {
			if (data) {
				const obj: Record<string, unknown> = { action };
				const extras = [];
				for (const [k, v] of data.entries()) {
					if (k.startsWith("pick:")) continue;
					if (k === "loaves" || k === "packs") {
						obj[k] = Number(v);
						continue;
					}
					if (action === "recipe" && k !== "name") {
						if (v) obj[k] = Math.round(Number(v) * 1000);
						continue;
					}
					if (k.startsWith("extra:")) {
						if (v)
							extras.push({
								source: k.slice(6),
								used: Math.round(Number(v) * 1000),
							});
						continue;
					}
					if (k === "waste" && !v) continue;
					obj[k] = ["used", "qty", "bran", "cents", "waste", "size"].includes(k)
						? Math.round(Number(v) * (k === "cents" ? 100 : 1000))
						: String(v);
				}
				if (selectedPack) {
					obj.packName = selectedPack.packName;
					obj.qty = selectedPack.size * Number(obj.packs);
				}
				if (preset) {
					obj.preset = preset.name;
					for (const i of plan) {
						const source = String(data.get(`pick:${i.item}`));
						if (i.item === "flour") {
							obj.source = source;
							obj.used = i.used;
						} else extras.push({ source, used: i.used });
					}
				}
				if (extras.length) obj.extras = extras;
				const result = schema.safeParse(obj);
				if (!result.success) return say("fields");
				await q.add(result.data);
				choose("");
			}
			show(await q.sync());
			say(data || pending.length ? "saved" : "");
		} catch (e) {
			say(
				e instanceof Error && Object.hasOwn(words, e.message)
					? e.message
					: "retry",
			);
		} finally {
			syncing.current = false;
			wait(false);
			update(await q.list());
		}
	}
	const r = recipes[site.industry];
	const lots = reservedLots(view?.lots ?? [], pending, view?.confirmedSales);
	const queueSales =
		pending.length > 0 && pending.every((p) => p.command.action === "sell");
	const recalls =
		site.role === "owner" && view?.events
			? recalledSales({ lots, events: view.events })
			: [];
	const eligible = lots.filter((l) => {
		if (action === "release")
			return l.status === "hold" && l.expiry > (view?.today ?? "");
		if (action === "reject") return l.status !== "rejected";
		return (
			l.raw === (action === "make") &&
			(action !== "make" || l.item === r.input) &&
			l.qty > 0 &&
			l.status === "released" &&
			l.expiry > (view?.today ?? "")
		);
	});
	const activeLot = eligible.find((l) => l.lot === saleLot) ?? eligible[0];
	const choices =
		view?.packOptions?.filter((p) => p.product === activeLot?.item) ?? [];
	const selectedPack =
		action === "sell"
			? choices.find((p) => p.packName === packName)
			: undefined;
	const converted = (selectedPack?.size ?? 0) * Number(packCount);
	const insufficient = converted > (activeLot?.qty ?? 0);
	const select = ["make", "release", "reject", "sell"].includes(action);
	const date = (d: string) =>
		new Intl.DateTimeFormat(t("en-GB", "am-ET"), {
			calendar: et ? "ethiopic" : "gregory",
			timeZone: "Africa/Addis_Ababa",
			dateStyle: "medium",
		}).format(new Date(d));
	const money = (n: number) =>
		(n / 100).toLocaleString(t("en", "am"), { minimumFractionDigits: 2 }) +
		" " +
		t("ETB", "ብር");
	const field = (name: string, label = w(name), unit = "") => {
		const numeric = ["qty", "used", "bran", "cents", "size"].includes(name);
		const step = name === "cents" ? 0.01 : unit === "pcs" ? 1 : 0.001;
		return (
			<label>
				{label} {w(unit)}
				<input
					required
					name={name}
					type={numeric ? "number" : name === "expiry" ? "date" : "text"}
					step={numeric ? step : undefined}
					min={numeric ? step : undefined}
					maxLength={80}
				/>
			</label>
		);
	};
	return (
		<>
			<div className="row">
				<h1>{w(site.industry)}</h1>
				<button type="button" disabled={busy} onClick={() => save()}>
					{pending.length
						? t("Retry sync", "እንደገና ያመሳስሉ")
						: t("Refresh", "ያድሱ")}
				</button>
			</div>
			<p role="status">
				{message === "saved"
					? t("Saved", "ተቀምጧል")
					: message === "expiry"
						? t("Choose a future expiry date", "የወደፊት ቀን ይምረጡ")
						: w(message)}
			</p>
			{pending.map((p) => (
				<article key={p.id}>
					{t("Awaiting confirmation", "ማረጋገጫ በመጠበቅ ላይ")} · {w(p.command.action)}
					{p.command.action === "sell" && (
						<div>
							{p.command.lot} · {p.command.qty / 1000} · {p.command.customer} ·{" "}
							{money(p.command.cents)}
						</div>
					)}
					<button
						type="button"
						disabled={busy}
						onClick={async () => {
							if (
								confirm(
									t(
										"Remove local retry? Check history first.",
										"የአካባቢ ቅጂ ይወገድ? ታሪኩን ይመልከቱ።",
									),
								)
							) {
								try {
									show(await q.read());
									await q.discard(p.id);
								} catch {
									say("retry");
									return;
								}
								update(await q.list());
								say("");
							}
						}}
					>
						{t("Remove retry", "ከወረፋ ያስወግዱ")}
					</button>
				</article>
			))}
			{view && (
				<>
					{view.totals && (
						<section>
							{t("Cash in less cash out", "ገቢ ሲቀነስ ወጪ")}
							<h2>{money(view.totals.net)}</h2>
							{w("sales")} {money(view.totals.sales)} · {t("Costs", "ወጪ")}{" "}
							{money(view.totals.costs)}
						</section>
					)}
					{queueSales && (
						<p>
							{t(
								"Sales pending. Available stock includes local deductions. Totals update after sync.",
								"ሽያጮች በመጠባበቅ ላይ ናቸው። ክምችቱ ቀንሷል። ጠቅላላ ድምሩ ከማመሳሰል በኋላ ይታደሳል።",
							)}
						</p>
					)}
					{(!pending.length || queueSales) && !action && (
						<nav>
							{grants[site.role]
								.filter((a) => !queueSales || a === "sell")
								.filter((a) => a !== "payment" || !site.company)
								.filter((a) => a !== "recipe" || site.industry === "bakery")
								.map((a) => (
									<button
										type="button"
										key={a}
										disabled={busy}
										onClick={() => {
											setPreset("");
											setCount("");
											setSaleLot("");
											setPackName("");
											setPackCount("");
											choose(a);
											say("");
										}}
									>
										{w(a)}
									</button>
								))}
						</nav>
					)}
					{action && (
						<form
							key={action}
							onSubmit={(e) => {
								e.preventDefault();
								void save(new FormData(e.currentTarget));
							}}
						>
							<div className="row">
								<h2>{w(action)}</h2>
								<button type="button" onClick={() => choose("")}>
									{t("Cancel", "ይቅር")}
								</button>
							</div>
							{select && !eligible.length ? (
								<p>
									{t(
										"No eligible batch. Check stock and inspection status.",
										"ተስማሚ ምርት የለም። ክምችትና ምርመራ ያረጋግጡ።",
									)}
								</p>
							) : (
								<>
									{action === "pack" && (
										<>
											<label>
												{w("product")}
												<select name="product">
													{[
														r.product,
														...("secondary" in r ? [r.secondary] : []),
													].map((product) => (
														<option key={product} value={product}>
															{w(product)}
														</option>
													))}
												</select>
											</label>
											{field("packName")}
											{field("size", w("size"), r.output)}
											{site.industry === "dairy" && (
												<p>
													{t(
														"For a 500 ml bottle, enter 0.5 L.",
														"ለ500 ሚሊ ሊትር ጠርሙስ 0.5 ሊትር ያስገቡ።",
													)}
												</p>
											)}
										</>
									)}
									{action === "recipe" && (
										<>
											{field("name")}
											<label>
												{w("loaves")}
												<input
													name="loaves"
													type="number"
													min="1"
													max="1000000"
													required
												/>
											</label>
											{ingredients.map((i) => (
												<label key={i}>
													{w(i)} ({w("kg")}){" "}
													{i !== "flour" && t("optional", "አማራጭ")}
													<input
														name={i}
														type="number"
														min="0.001"
														step="0.001"
														required={i === "flour"}
													/>
												</label>
											))}
										</>
									)}
									{action === "make" && !!view.presets?.length && (
										<label>
											{w("preset")}
											<select
												value={presetName}
												onChange={(e) => {
													setPreset(e.target.value);
													setCount("");
												}}
											>
												<option value="">
													{t("Enter quantities manually", "መጠኑን በእጅ ያስገቡ")}
												</option>
												{view.presets.map((p) => (
													<option key={p.name} value={p.name}>
														{p.name}
													</option>
												))}
											</select>
										</label>
									)}
									{preset && (
										<>
											<label>
												{w("loaves")}
												<input
													name="qty"
													type="number"
													min="1"
													max="1000000"
													required
													value={count}
													onChange={(e) => setCount(e.target.value)}
												/>
											</label>
											{plan.map((i) => (
												<div key={i.item}>
													{w(i.item)} · {i.used / 1000} {w("kg")}
													{available(i).length ? (
														<select
															aria-label={w(i.item)}
															required
															name={`pick:${i.item}`}
														>
															{available(i).map((l) => (
																<option key={l.lot} value={l.lot}>
																	{l.lot} · {l.qty / 1000} {w("kg")} ·{" "}
																	{date(l.expiry)}
																</option>
															))}
														</select>
													) : (
														<b role="alert">
															{" "}
															{t(
																"No approved lot has enough stock.",
																"በቂ መጠን ያለው የጸደቀ ክምችት የለም።",
															)}
														</b>
													)}
												</div>
											))}
										</>
									)}
									{select && !preset && (
										<label>
											{w(action === "make" ? "source" : "lot")}
											<select
												name={action === "make" ? "source" : "lot"}
												value={action === "sell" ? activeLot?.lot : undefined}
												onChange={(e) => {
													if (action === "sell") {
														setSaleLot(e.target.value);
														setPackName("");
														setPackCount("");
													}
												}}
											>
												{eligible.map((l) => (
													<option value={l.lot} key={l.lot}>
														{l.lot} · {w(l.item)} · {l.qty / 1000}{" "}
														{l.unit === "pcs" && l.qty === 1000
															? t("piece", "ፍሬ")
															: w(l.unit)}
													</option>
												))}
											</select>
										</label>
									)}
									{action === "make" &&
										!preset &&
										field("used", w("used"), r.unit)}
									{action === "receive" && site.industry === "bakery" && (
										<label>
											{w("ingredient")}
											<select name="ingredient">
												{ingredients.map((i) => (
													<option key={i} value={i}>
														{w(i)}
													</option>
												))}
											</select>
										</label>
									)}
									{action === "make" && site.industry === "bakery" && (
										<>
											{!preset &&
												lots
													.filter(
														(l) =>
															l.raw &&
															l.item !== r.input &&
															l.qty > 0 &&
															l.status === "released" &&
															l.expiry > view.today,
													)
													.map((l) => (
														<label key={l.lot}>
															{w(l.item)} · {l.lot} ({l.qty / 1000} {w("kg")})
															<input
																name={`extra:${l.lot}`}
																type="number"
																step="0.001"
																min="0.001"
																max={l.qty / 1000}
															/>
														</label>
													))}
											<label>
												{w("waste")} ({w("kg")})
												<input
													type="number"
													name="waste"
													min="0"
													step="0.001"
												/>
											</label>
										</>
									)}
									{action === "receive" && field("supplier")}
									{["make", "receive"].includes(action) && (
										<>
											{field("lot")}
											{!preset &&
												field(
													"qty",
													w(
														action === "make"
															? r.product
															: site.industry === "bakery"
																? "qty"
																: r.input,
													),
													action === "make" ? r.output : r.unit,
												)}
											{action === "make" &&
												site.industry === "mill" &&
												field("bran", w("bran"), "kg")}
											{action === "make" &&
												site.industry === "dairy" &&
												field("record", w("process"))}
											{field("expiry")}
										</>
									)}
									{["release", "reject"].includes(action) && field("record")}
									{action === "sell" && (
										<>
											{field("customer")}
											{!!choices.length && (
												<label>
													{w("saleUnit")}
													<select
														value={packName}
														onChange={(e) => {
															setPackName(e.target.value);
															setPackCount("");
														}}
													>
														<option value="">{w(r.output)}</option>
														{choices.map((p) => (
															<option key={p.packName} value={p.packName}>
																{p.packName} · {p.size / 1000} {w(r.output)}
															</option>
														))}
													</select>
												</label>
											)}
											{selectedPack ? (
												<>
													<label>
														{w("packs")}
														<input
															name="packs"
															type="number"
															min="1"
															step="1"
															required
															value={packCount}
															onChange={(e) => setPackCount(e.target.value)}
														/>
													</label>
													{packCount && (
														<p role="status">
															{t("Stock to deduct", "ከክምችት የሚቀነስ")} ·{" "}
															{converted / 1000} {w(r.output)}{" "}
															{insufficient && w("stock")}
														</p>
													)}
												</>
											) : (
												field("qty", w("qty"), r.output)
											)}
										</>
									)}
									{action === "expense" && field("note")}
									{action === "payment" && (
										<>
											<label>
												{w("method")}
												<select name="method">
													<option value="bank">{w("bank")}</option>
													<option value="telebirr">{w("telebirr")}</option>
												</select>
											</label>
											{field("reference")}
											<p>{t("For manual review only", "ለእጅ ማረጋገጫ ብቻ")}</p>
										</>
									)}
									{["payment", "sell", "receive", "expense"].includes(action) &&
										field("cents")}
									<button
										type="submit"
										disabled={busy || shortage || insufficient}
									>
										{t("Save", "ያስቀምጡ")}
									</button>
								</>
							)}
						</form>
					)}
					{recalls.length > 0 && (
						<aside>
							<h2>
								{t(
									"Recall · customers to contact",
									"ምርት መሰብሰብ · ማነጋገር ያለብዎት ደንበኞች",
								)}
							</h2>
							<p>
								{t(
									"These sales include blocked batches. No notifications have been sent.",
									"እነዚህ ሽያጮች የታገዱ ምርቶችን ያካትታሉ። ማሳወቂያ አልተላከም።",
								)}
							</p>
							{recalls.map((row) => (
								<article key={row.id}>
									<strong>
										{row.customer} · {date(row.time)}
									</strong>
									<div>
										{w(row.item)} · {row.qty / 1000} {w(row.unit)}
									</div>
									{w("lot")} · {row.lot}
									<br />
									{w("source")} · {row.source}
								</article>
							))}
						</aside>
					)}
					<h2>{t("Stock", "ክምችት")}</h2>
					{!lots.length && <p>{t("No deliveries yet.", "ገና ዕቃ አልገባም።")}</p>}
					{lots
						.slice()
						.reverse()
						.map((l) => (
							<article key={l.lot}>
								<div className="row">
									<strong>
										{w(l.item)} · {l.lot}
									</strong>
									{l.qty / 1000}{" "}
									{l.unit === "pcs" && l.qty === 1000
										? t("piece", "ፍሬ")
										: w(l.unit)}
								</div>
								<b>{w(l.expiry <= view.today ? "expired" : l.status)}</b> ·{" "}
								{date(l.expiry)}
								<br />
								{l.source
									? `${w("source")} ${[l.source, ...(l.additional ?? [])].join(", ")}`
									: l.supplier}{" "}
								{l.check}
							</article>
						))}
					{view.events && site.role === "owner" && (
						<details>
							<summary>{t("Batch material costs", "የምርት ግብዓት ወጪ")}</summary>
							{batches(view.events)
								.reverse()
								.map((b) => (
									<article key={b.lot}>
										<strong>
											{b.lot} · {money(b.cost)}
										</strong>
										{site.industry === "bakery" ? (
											b.waste !== undefined && (
												<div>
													{w("waste")} · {b.waste / 1000} {w("kg")}
												</div>
											)
										) : (
											<div>
												{t("Unaccounted input", "ያልተቆጠረ ግብዓት")} · {b.gap / 1000}{" "}
												{w(r.unit)}
											</div>
										)}
									</article>
								))}
						</details>
					)}
					{view.events && (
						<details>
							<summary>{t("Activity and traceability", "የሥራ ታሪክ")}</summary>
							{view.events
								.slice()
								.reverse()
								.map((e) => (
									<article key={e.id}>
										<strong>
											{w(e.command.action)} · {date(e.time)}
										</strong>
										{Object.entries(e.command)
											.filter(([k]) => k !== "action")
											.map(([k, v]) => (
												<div key={k}>
													{w(
														k === "record" && e.command.action === "make"
															? "process"
															: k,
													)}{" "}
													·{" "}
													{Array.isArray(v)
														? v
																.map(
																	(i) =>
																		`${i.source} · ${i.used / 1000} ${w("kg")}`,
																)
																.join(", ")
														: k === "ingredient" || k === "product"
															? w(String(v))
															: k === "cents"
																? money(Number(v))
																: k === "loaves" || k === "packs"
																	? v
																	: typeof v === "number"
																		? v / 1000
																		: k === "method"
																			? w(v)
																			: v}
												</div>
											))}
									</article>
								))}
						</details>
					)}
				</>
			)}
		</>
	);
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
