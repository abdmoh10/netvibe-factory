import { useEffect, useState } from "react";
import type { Scope } from "./access";
import { checkShell, deviceExists, enroll, reconcile } from "./device";
import { bundled } from "./native";
import type { Session } from "./session";
export function DeviceForm({
	user,
	site,
	t,
	w,
	refresh,
}: {
	user: Session;
	site: Scope;
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	refresh: () => Promise<void>;
}) {
	const [exists, set] = useState<boolean>();
	const [storage, setStorage] = useState<
		"unknown" | "checking" | "granted" | "unconfirmed"
	>("unknown");
	const [busy, wait] = useState(false);
	const [message, say] = useState("");
	useEffect(() => {
		if (!exists || !navigator.storage?.persisted) return;
		let current = true;
		navigator.storage
			.persisted()
			.then((granted) => {
				if (current && granted) setStorage("granted");
			})
			.catch(() => {});
		return () => {
			current = false;
		};
	}, [exists]);
	useEffect(() => {
		deviceExists()
			.then(set)
			.catch(() => say(w("deviceError")));
	}, [w]);
	return (
		<details>
			<summary>{t("Offline access", "ያለ ኢንተርኔት መግቢያ")}</summary>
			<p>
				{t(
					"One user and branch on this device. Access lasts 12 hours. Keep your separate offline password safe. Use this screen after signing in to sync and renew.",
					"በዚህ መሣሪያ አንድ ተጠቃሚና አንድ ቅርንጫፍ ለ12 ሰዓት። የተለየ የይለፍ ቃል ይጠቀሙ። ለማመሳሰልና ለማደስ መልሰው ይግቡ።",
				)}
			</p>
			{exists !== undefined && (
				<form
					onSubmit={async (e) => {
						e.preventDefault();
						const form = e.currentTarget;
						const d = new FormData(form);
						const pass = String(d.get("deviceSecret"));
						const forget =
							(e.nativeEvent as SubmitEvent).submitter?.getAttribute(
								"value",
							) === "forget";
						if (
							forget &&
							!confirm(
								t(
									"Remove offline access from this device?",
									"ያለ ኢንተርኔት መግቢያ ይወገድ?",
								),
							)
						)
							return;
						if (!exists && pass !== d.get("deviceRepeat"))
							return say(t("Passwords differ.", "የይለፍ ቃሎቹ ይለያያሉ።"));
						wait(true);
						say(
							exists && !forget
								? t(
										"Syncing… Keep this screen open.",
										"በማመሳሰል ላይ… ይህን ገጽ አይዝጉ።",
									)
								: "",
						);
						try {
							if (import.meta.env.PROD && !exists && !(await checkShell())) {
								if (bundled) {
									say(
										t(
											"App files are missing or damaged. Stay online and update the app. Do not uninstall or clear app data.",
											"የመተግበሪያው ፋይሎች ጎድለዋል ወይም ተበላሽተዋል። ኢንተርኔት ሳያቋርጡ መተግበሪያውን ያዘምኑ። መተግበሪያውን አያራግፉ፣ ውሂቡንም አያጥፉ።",
										),
									);
									return;
								}
								throw Error("cacheFirst");
							}
							let reviews = 0;
							if (exists)
								reviews =
									(await reconcile(user, site, pass, forget))?.reviews ?? 0;
							else await enroll(user, site, pass);
							const filesReady =
								forget ||
								!exists ||
								!import.meta.env.PROD ||
								(await checkShell());
							form.reset();
							set(!forget);
							say(
								reviews
									? t(
											"Sent for owner review. Do not enter again.",
											"ለባለቤት ግምገማ ተልኳል። እንደገና አይመዝግቡ።",
										) +
											" · " +
											reviews
									: forget
										? t("Device removed", "ተወግዷል")
										: t(
												"Encrypted branch saved. Sign out and choose Open offline.",
												"መረጃው ተቀምጧል። ወጥተው ያለ ኢንተርኔት ይክፈቱ።",
											),
							);
							if (exists && !forget) {
								if (!filesReady) {
									say(
										(previous) =>
											(reviews ? previous + " " : "") +
											(bundled
												? t(
														"Sync complete. Update the app before working offline. Do not uninstall or clear app data.",
														"መረጃው ተመሳስሏል። ያለ ኢንተርኔት ከመሥራትዎ በፊት መተግበሪያውን ያዘምኑ። መተግበሪያውን አያራግፉ፣ ውሂቡንም አያጥፉ።",
													)
												: t(
														"Sync complete. Offline files are missing. Stay online, close all app windows and reopen. Keep browser data.",
														"መረጃው ተመሳስሏል። የመስመር ውጭ ፋይሎች ጎድለዋል። ኢንተርኔት ሳያቋርጡ ሁሉንም የመተግበሪያውን መስኮቶች ዘግተው እንደገና ይክፈቱ። የአሳሹን መረጃ አያጥፉ።",
													)),
									);
								}
								await refresh().catch(() =>
									say((previous) => previous + " " + w("retry")),
								);
							}
						} catch (e) {
							if (
								!forget &&
								e instanceof Error &&
								e.name === "QuotaExceededError"
							) {
								say(
									exists
										? t(
												"Offline copy not renewed. Records may already be synced. Free space without clearing app data, then retry Sync and renew. Do not re-enter records.",
												"የመስመር ውጭ ቅጂው አልታደሰም። መዝገቦቹ ተልከው ሊሆን ይችላል። የመተግበሪያውን ውሂብ ሳያጠፉ ቦታ ያስለቅቁና ያመሳስሉና ያድሱ የሚለውን እንደገና ይጫኑ። መዝገቦችን ደግመው አያስገቡ።",
											)
										: w("storageFull"),
								);
								return;
							}
							if (
								exists &&
								!forget &&
								(e instanceof TypeError ||
									e instanceof SyntaxError ||
									(e instanceof Error &&
										(e.message === "retry" || e.name === "AbortError")))
							) {
								say(
									t(
										"Sync not confirmed. Reconnect and choose Sync and renew again. Do not enter the records again.",
										"መመሳሰሉ አልተረጋገጠም። ኢንተርኔት ሲመለስ ያመሳስሉና ያድሱ የሚለውን እንደገና ይጫኑ። መዝገቦቹን ደግመው አያስገቡ።",
									),
								);
								return;
							}
							say(
								w(
									e instanceof Error &&
										[
											"signin",
											"pendingFirst",
											"deviceChanged",
											"denied",
											"cacheFirst",
											"stock",
											"duplicate",
										].includes(e.message)
										? e.message
										: "deviceError",
								),
							);
						} finally {
							wait(false);
						}
					}}
				>
					<label>
						{w("devicePassword")}
						<input
							type="password"
							required
							autoComplete="off"
							minLength={12}
							name="deviceSecret"
						/>
					</label>
					{!exists && (
						<label>
							{t("Repeat password", "የይለፍ ቃል ይድገሙ")}
							<input
								type="password"
								name="deviceRepeat"
								required
								autoComplete="off"
							/>
						</label>
					)}
					<button type="submit" disabled={busy}>
						{exists
							? t("Sync and renew", "ያመሳስሉና ያድሱ")
							: t("Prepare this device", "መሣሪያውን ያዘጋጁ")}
					</button>
					{exists && (
						<button type="submit" value="forget" disabled={busy}>
							{t("Remove offline access", "የመስመር ውጭ መግቢያ ያስወግዱ")}
						</button>
					)}
				</form>
			)}
			<p role="status">{message}</p>
			{exists && (
				<>
					<p role="status">
						{storage === "granted"
							? t(
									"Persistent storage enabled. Sync often. Clearing app data still erases unsent records.",
									"ቋሚ ማከማቻ ነቅቷል። ቶሎ ቶሎ ያመሳስሉ። የመተግበሪያውን ውሂብ ማጥፋት ያልተላኩ መዝገቦችን ያጠፋል።",
								)
							: t(
									"Low storage can erase unsent records. Sync often and keep browser data.",
									"የማከማቻ ቦታ ሲያንስ ያልተላኩ መዝገቦች ሊጠፉ ይችላሉ። ቶሎ ቶሎ ያመሳስሉ፣ የአሳሹን ውሂብ አያጥፉ።",
								)}
						{storage === "unconfirmed" &&
							t(" Persistent storage was not confirmed.", " ቋሚ ማከማቻ አልተረጋገጠም።")}
					</p>
					{typeof navigator.storage?.persist === "function" &&
						storage !== "granted" && (
							<button
								type="button"
								disabled={busy || storage === "checking"}
								onClick={async () => {
									setStorage("checking");
									try {
										setStorage(
											(await navigator.storage.persist())
												? "granted"
												: "unconfirmed",
										);
									} catch {
										setStorage("unconfirmed");
									}
								}}
							>
								{t("Request persistent storage", "ቋሚ ማከማቻ ይጠይቁ")}
							</button>
						)}
				</>
			)}
		</details>
	);
}
