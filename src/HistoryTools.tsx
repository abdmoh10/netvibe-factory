import { useMemo, useState } from "react";
import type { Scope } from "./access";
import { recover } from "./backup";
import { historicalTypes, type State } from "./domain";
import {
	historyMatches,
	preview,
	summarizeHistory,
	template,
	types,
} from "./history";
import { request, type Session } from "./session";

type Props = {
	hasFiles: boolean;
	site: Scope;
	user: Session;
	events: State["events"];
	today: string;
	t: (en: string, am: string) => string;
	w: (s: string) => string;
	refresh: () => Promise<State["events"] | undefined>;
	blocked: boolean;
};
export function HistoryTools({
	site,
	user,
	hasFiles,
	events,
	today,
	t,
	w,
	refresh,
	blocked,
}: Props) {
	const [csv, setCsv] = useState("");
	const [msg, say] = useState("");
	const [busy, wait] = useState(false);
	const [check, result] = useState("");
	const { records, issues } = useMemo(
		() => (csv ? preview(csv, today, events) : { records: [], issues: [] }),
		[csv, today, events],
	);
	const path = `/api/${encodeURIComponent(site.tenant)}/${encodeURIComponent(site.branch)}`;
	const errors: Record<string, string> = {
		format: t(
			"Check column names, commas and quotes.",
			"የዓምድ ስሞችንና ኮማዎችን ያረጋግጡ።",
		),
		limit: t(
			"Use at most 100 records and 64 KB.",
			"እስከ 100 መዝገቦችና 64 ኪባ ይጠቀሙ።",
		),
		amount: t(
			"Use ETB with up to two decimal places.",
			"የብር መጠን እስከ ሁለት አስርዮሽ ቦታ ያስገቡ።",
		),
	};
	const [uncertain, pending] = useState<typeof records>();
	async function verify(batch: typeof records) {
		wait(true);
		try {
			const latest = await refresh();
			if (!latest) throw Error("Unavailable");
			pending(undefined);
			if (historyMatches(batch, latest)) {
				setCsv("");
				say(t("All rows are already saved.", "ሁሉም መዝገቦች ተቀምጠዋል።"));
			} else
				say(
					t(
						"Check the updated preview before retrying.",
						"ከመድገምዎ በፊት የተዘመነውን ቅድመ እይታ ያረጋግጡ።",
					),
				);
		} catch {
			pending(batch);
			say(
				t(
					"Save unconfirmed. Reconnect and check before retrying.",
					"መቀመጡ አልተረጋገጠም። እንደገና ይገናኙና ከመድገምዎ በፊት ያረጋግጡ።",
				),
			);
		} finally {
			wait(false);
		}
	}
	async function save() {
		if (blocked || busy || issues.length || !records.length) return;
		wait(true);
		try {
			const { imported } = await request<{ imported: number }>(
				user,
				`${path}?import=history`,
				{ csv },
			);
			setCsv("");
			say(`${t("Records saved", "የተመዘገቡ መረጃዎች")} · ${imported}`);
			try {
				await refresh();
			} catch {
				say(t("Saved. Refresh to see records.", "ተቀምጧል። ለማየት ያድሱ።"));
			}
		} catch {
			await verify(records);
		} finally {
			wait(false);
		}
	}
	return (
		<>
			<details>
				<summary>
					{t("Import previous records (CSV)", "የቀድሞ መረጃዎች ያስገቡ (CSV)")}
				</summary>
				<p>
					{t(
						"Save your spreadsheet as CSV UTF-8. Use YYYY-MM-DD dates. Leave ETB blank if unknown. Stock and cash will stay unchanged.",
						"ሠንጠረዡን በCSV UTF-8 ያስቀምጡ። ቀኑን YYYY-MM-DD ይጻፉ። መጠኑ ካልታወቀ ባዶ ይተዉ። ክምችትና ገንዘብ አይቀየሩም።",
					)}
				</p>
				<a
					download="factory-history.csv"
					href={`data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${template}\r\n`)}`}
				>
					{t("Download blank template", "ባዶ ቅጽ ያውርዱ")}
				</a>
				<p>
					{types.map((v, i) => `${v} = ${w(historicalTypes[i])}`).join(" · ")}
				</p>
				<label>
					{t(
						"Select CSV · 100 records, 64 KB maximum",
						"CSV ይምረጡ · እስከ 100 መዝገቦች፣ 64 ኪባ",
					)}
					<input
						type="file"
						disabled={busy || !!uncertain}
						accept=".csv,text/csv"
						onChange={async (e) => {
							const file = e.currentTarget.files?.[0];
							e.currentTarget.value = "";
							if (!file) return;
							setCsv("");
							say("");
							wait(true);
							try {
								if (file.size > 65536) return say(errors.limit);
								const data = new TextDecoder("utf-8", { fatal: true }).decode(
									await file.arrayBuffer(),
								);
								if (!data.trim()) return say(errors.format);
								setCsv(data);
							} catch {
								say(errors.format);
							} finally {
								wait(false);
							}
						}}
					/>
				</label>
				{issues.map((i) => (
					<p role="alert" key={i.row}>
						{t("Record", "መዝገብ")} {i.row} · {errors[i.reason] ?? w(i.reason)}
					</p>
				))}
				{csv && (
					<>
						<p>
							{t("Review before saving", "ከማስቀመጥዎ በፊት ያረጋግጡ")} ·{" "}
							{site.location ?? site.branch} · {records.length}
						</p>
						{issues.length ? (
							<p role="status">
								{t(
									"Fix all errors and select the file again. This preview cannot be saved.",
									"ሁሉንም ስህተቶች ያርሙና ፋይሉን እንደገና ይምረጡ። ይህን ቅድመ እይታ ማስቀመጥ አይቻልም።",
								)}
							</p>
						) : (
							<ul>
								{summarizeHistory(records).map(
									({ kind, count, missing, cents }) => (
										<li key={kind}>
											{w(kind)} · {count}
											{missing < count && (
												<>
													{" "}
													· {t("Known total", "የታወቀ ድምር")}{" "}
													{(cents / 100).toFixed(2)} ETB
												</>
											)}
											{missing > 0 && (
												<>
													{" "}
													· {t("Amount unknown", "መጠኑ ያልታወቀ")} {missing}
												</>
											)}
										</li>
									),
								)}
							</ul>
						)}
						<div style={{ maxHeight: 300, overflow: "auto" }}>
							{records.map((c) => (
								<article key={JSON.stringify([c.kind, c.documentRef])}>
									{c.recordDate} · {w(c.kind)} · {c.documentRef}
									<br />
									{c.details}{" "}
									{c.cents === undefined
										? t("Amount unknown", "መጠኑ ያልታወቀ")
										: `${(c.cents / 100).toFixed(2)} ETB`}
								</article>
							))}
						</div>
						<button
							type="button"
							disabled={
								blocked ||
								busy ||
								(!uncertain && (!!issues.length || !records.length))
							}
							onClick={uncertain ? () => verify(uncertain) : save}
						>
							{uncertain
								? t("Check saved records", "የተቀመጡ መዝገቦችን ያረጋግጡ")
								: t("Confirm import", "ማስገባት ያረጋግጡ")}
						</button>
						<button
							type="button"
							disabled={busy}
							onClick={() => {
								setCsv("");
								pending(undefined);
								say("");
							}}
						>
							{t("Cancel import", "ያቋርጡ")}
						</button>
					</>
				)}
				<p role="status">{msg}</p>
			</details>
			<details>
				<summary>{t("Check a backup", "መጠባበቂያ ቅጂ ይፈትሹ")}</summary>
				{hasFiles && (
					<p>
						{t(
							"Comparing originals downloads the branch files again. Your backup stays on this device.",
							"ለማነጻጸር የቅርንጫፉ ዋና ፋይሎች እንደገና ይወርዳሉ። ቅጂዎ በዚህ መሣሪያ ይቆያል።",
						)}
					</p>
				)}
				<p>
					{t(
						"Checks this branch’s file on this device. No data will be replaced.",
						"የዚህን ቅርንጫፍ ቅጂ በዚህ መሣሪያ ይፈትሻል። መረጃ አይቀየርም።",
					)}
				</p>
				<form
					onChange={() => result("")}
					onSubmit={async (e) => {
						e.preventDefault();
						const form = e.currentTarget;
						const d = new FormData(form);
						const file = d.get("copy");
						if (!(file instanceof File)) return;
						wait(true);
						result("");
						try {
							const { doc, state } = await recover(
								new Uint8Array(await file.arrayBuffer()),
								String(d.get("secret")),
							);
							if (
								doc.tenant !== site.tenant ||
								doc.branch !== site.branch ||
								doc.industry !== site.industry
							)
								throw Error();
							const original = hasFiles
								? (
										await request<State>(
											user,
											`${path}?attachments=full`,
											undefined,
											"owner",
										)
									).events
								: events;
							const matches =
								doc.events.length === original.length &&
								doc.events.every(
									(e, i) =>
										e.id === original[i].id &&
										e.time === original[i].time &&
										e.actor === original[i].actor &&
										JSON.stringify(e.command) ===
											JSON.stringify(original[i].command),
								);
							form.reset();
							result(
								[
									t("Readable backup", "ሊነበብ የሚችል ቅጂ"),
									doc.created,
									`${t("Records", "መዝገቦች")} ${doc.events.length}`,
									`${t("Batches", "ምርቶች")} ${state.lots.length}`,
									matches
										? t("Matches the loaded journal.", "ከተጫነው መዝገብ ጋር ይዛመዳል።")
										: t("Differs from the loaded journal.", "ከተጫነው መዝገብ ይለያል።"),
								].join(" · "),
							);
						} catch {
							result(
								t(
									"Check the file, password and branch.",
									"ፋይሉን፣ የይለፍ ቃሉንና ቅርንጫፉን ያረጋግጡ።",
								),
							);
						} finally {
							wait(false);
						}
					}}
				>
					<label>
						{t("Backup file", "የቅጂ ፋይል")}
						<input required type="file" name="copy" accept=".nvf" />
					</label>
					<label>
						{t("Backup password", "የቅጂ ይለፍ ቃል")}
						<input type="password" required name="secret" autoComplete="off" />
					</label>
					<button disabled={busy} type="submit">
						{t("Verify file", "ፋይል ያረጋግጡ")}
					</button>
					<p role="status">{check}</p>
				</form>
			</details>
		</>
	);
}
