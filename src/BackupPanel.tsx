import { useState } from "react";
import type { Scope } from "./access";
import { downloadAttachment } from "./attachment";
import { backup } from "./backup";
import type { State } from "./domain";
import { request, type Session } from "./session";
export function BackupPanel({
	site,
	user,
	events,
	reportTypes,
	t,
	w,
	pending,
}: {
	site: Scope;
	user: Session;
	events: State["events"];
	reportTypes?: Record<string, string>;
	t: (en: string, am: string) => string;
	w: (k: string) => string;
	pending: boolean;
}) {
	const [busy, wait] = useState(false);
	const [msg, say] = useState("");
	const [downloadError, setDownloadError] = useState("");
	const [month, filter] = useState("");
	const history = events
		.flatMap((e) =>
			e.command.action === "archive" && e.command.recordDate.startsWith(month)
				? [{ ...e.command, id: e.id }]
				: [],
		)
		.sort((a, b) => b.recordDate.localeCompare(a.recordDate));
	return (
		<>
			<details>
				<summary>
					{t("Previous records and reports", "የቀድሞ መረጃዎችና ሪፖርቶች")}
				</summary>
				<label>
					{t("Filter by month", "በወር ይፈልጉ")}
					<input
						type="month"
						value={month}
						onChange={(e) => filter(e.target.value)}
					/>
				</label>
				{downloadError && <p role="alert">{downloadError}</p>}
				{!history.length && <p>{t("No matching records.", "መረጃ አልተገኘም።")}</p>}
				{history.map((c) => (
					<article key={JSON.stringify([c.kind, c.documentRef])}>
						<strong>
							{w(c.kind)} · {c.recordDate}
						</strong>
						<div>{c.documentRef}</div>
						{reportTypes?.[c.id] && (
							<button
								type="button"
								onClick={async () => {
									try {
										setDownloadError("");
										const file = await request(
											user,
											`/api/${encodeURIComponent(site.tenant)}/${encodeURIComponent(site.branch)}?report=${encodeURIComponent(c.id)}`,
											undefined,
											"owner",
										);
										downloadAttachment(file, c.id);
									} catch {
										setDownloadError(w("retry"));
									}
								}}
							>
								{t("Download original", "ዋናውን ፋይል ያውርዱ")} ·{" "}
								{reportTypes[c.id].toUpperCase()}
							</button>
						)}

						<p style={{ whiteSpace: "pre-wrap" }}>{c.details}</p>
						{c.cents !== undefined &&
							(c.cents / 100).toFixed(2) + t(" ETB", " ብር")}
					</article>
				))}
			</details>
			<details>
				<summary>{t("Back up this branch", "የቅርንጫፉን መረጃ ያስቀምጡ")}</summary>
				<form
					onSubmit={async (e) => {
						e.preventDefault();
						const form = e.currentTarget;
						const d = new FormData(form);
						const password = String(d.get("password"));
						if (password !== d.get("repeat"))
							return say(t("Passwords differ.", "የይለፍ ቃሎቹ ይለያያሉ።"));
						wait(true);
						say("");
						try {
							const fresh = await request<Scope & State>(
								user,
								`/api/${encodeURIComponent(site.tenant)}/${encodeURIComponent(site.branch)}?attachments=full`,
							);
							if (fresh.tenant !== site.tenant || fresh.branch !== site.branch)
								throw Error();
							const data = await backup(fresh, fresh.events, password);
							const link = document.createElement("a");
							link.href = URL.createObjectURL(
								new Blob([data], { type: "application/octet-stream" }),
							);
							link.download = `factory-${site.branch}-${Date.now()}.nvf`;
							document.body.appendChild(link);
							link.click();
							link.remove();
							setTimeout(() => URL.revokeObjectURL(link.href), 60000);
							form.reset();
							say(
								t(
									"Check your downloads and keep a copy on another device.",
									"የወረደውን ፋይል ይፈትሹና ቅጂውን በሌላ መሣሪያ ያስቀምጡ።",
								),
							);
						} catch {
							say(
								t(
									"Backup failed. Check your connection and access.",
									"መጠባበቂያ ቅጂ አልተሳካም። ግንኙነትና ፈቃድ ይፈትሹ።",
								),
							);
						} finally {
							wait(false);
						}
					}}
				>
					<p>
						{t(
							"Includes synced branch records only. Excludes staff accounts, subscription reviews and pending changes. Keep the password separately. It cannot be reset.",
							"የተመሳሰሉ የቅርንጫፍ መዝገቦች ብቻ። መለያዎች፣ የደንበኝነት ግምገማና ያልተመሳሰለ መረጃ አይካተቱም። የይለፍ ቃሉን ለብቻ ያስቀምጡ። አይቀየርም።",
						)}
					</p>
					{pending && (
						<p>{t("Sync pending changes first.", "በመጀመሪያ መረጃውን ያመሳስሉ።")}</p>
					)}
					<label>
						{t(
							"Backup password (12+ characters)",
							"የቅጂ ይለፍ ቃል (12 ፊደላት ወይም በላይ)",
						)}
						<input
							type="password"
							name="password"
							autoComplete="new-password"
							minLength={12}
							required
						/>
					</label>
					<label>
						{t("Repeat password", "የይለፍ ቃሉን ይድገሙ")}
						<input
							type="password"
							name="repeat"
							autoComplete="new-password"
							required
						/>
					</label>
					<button type="submit" disabled={busy || pending}>
						{t("Download encrypted backup", "የተጠበቀ ቅጂ ያውርዱ")}
					</button>
					<p role="status">{msg}</p>
				</form>
			</details>
		</>
	);
}
