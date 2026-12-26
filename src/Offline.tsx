import { useEffect, useState } from "react";
import { localShift, type Shift } from "./device";
import { Workspace } from "./Workspace";
export default function Offline({
	t,
	w,
	close,
}: {
	t: (en: string, am: string) => string;
	w: (key: string) => string;
	close: () => void;
}) {
	const [shift, set] = useState<Shift>();
	const [error, say] = useState("");
	const [busy, wait] = useState(false);
	useEffect(() => {
		if (!shift) return;
		let last = Date.now();
		let timer: ReturnType<typeof setTimeout>;
		function reset() {
			const now = Date.now();
			if (now >= shiftEnd || now < last || now - last >= 600000) {
				set(undefined);
				return;
			}
			last = now;
			clearTimeout(timer);
			timer = setTimeout(
				() => set(undefined),
				Math.min(600000, shiftEnd - now),
			);
		}
		const shiftEnd = shift.expires;
		const verify = setInterval(() => {
			shift.read().catch(() => set(undefined));
		}, 30000);
		reset();
		window.addEventListener("pointerdown", reset);
		window.addEventListener("keydown", reset);
		function visibility() {
			if (document.hidden) set(undefined);
			else reset();
		}
		document.addEventListener("visibilitychange", visibility);
		window.addEventListener("pagehide", visibility);
		return () => {
			clearInterval(verify);
			clearTimeout(timer);
			window.removeEventListener("pointerdown", reset);
			window.removeEventListener("keydown", reset);
			document.removeEventListener("visibilitychange", visibility);
			window.removeEventListener("pagehide", visibility);
		};
	}, [shift]);
	return (
		<>
			<button type="button" onClick={close}>
				{shift
					? t("Lock and return to sign-in", "ቆልፈው ወደ መግቢያ ይመለሱ")
					: t("Back to sign-in", "ወደ መግቢያ ይመለሱ")}
			</button>
			{!shift ? (
				<form
					onSubmit={async (e) => {
						e.preventDefault();
						const form = e.currentTarget;
						const pass = String(new FormData(form).get("unlock"));
						wait(true);
						say("");
						try {
							const unlocked = await localShift(pass);
							form.reset();
							set(unlocked);
						} catch (e) {
							say(
								w(
									e instanceof Error &&
										["expiredDevice", "noDevice", "denied"].includes(e.message)
										? e.message
										: "unlockError",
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
							autoComplete="off"
							name="unlock"
							required
							minLength={12}
						/>
					</label>
					<button disabled={busy} type="submit">
						{t("Unlock branch", "ቅርንጫፍ ይክፈቱ")}
					</button>
					<p role="alert">{error}</p>
				</form>
			) : (
				<>
					<h2>
						{shift.site.company ?? shift.site.tenant} /{" "}
						{shift.site.location ?? shift.site.branch} · {w(shift.site.role)}
					</h2>
					<p>
						{t("Offline copy saved", "ቅጂው የተቀመጠው")} ·{" "}
						{new Date(shift.created).toLocaleString()}
						<br />
						{t("Locks at", "የሚቆለፍበት ሰዓት")} ·{" "}
						{new Date(shift.expires).toLocaleTimeString()}
					</p>
					<Workspace
						site={shift.site}
						device={shift}
						user={{
							uid: "offline",
							token: async () => {
								throw Error("denied");
							},
							logout: async () => {},
						}}
						t={t}
						w={w}
						et={false}
					/>
				</>
			)}
		</>
	);
}
