import { useEffect, useRef, useState } from "react";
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
	const generation = useRef(0);
	const formRef = useRef<HTMLFormElement>(null);
	useEffect(() => {
		function lock() {
			generation.current++;
			formRef.current?.reset();
			set(undefined);
		}
		function visibility() {
			if (document.hidden) lock();
		}
		document.addEventListener("visibilitychange", visibility);
		window.addEventListener("pagehide", lock);
		return () => {
			generation.current++;
			document.removeEventListener("visibilitychange", visibility);
			window.removeEventListener("pagehide", lock);
		};
	}, []);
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
			// A late failure from a previous session must not lock a new one.
			shift.read().catch(() => set(current => current === shift ? undefined : current));
		}, 30000);
		reset();
		window.addEventListener("pointerdown", reset);
		window.addEventListener("keydown", reset);
		return () => {
			clearInterval(verify);
			clearTimeout(timer);
			window.removeEventListener("pointerdown", reset);
			window.removeEventListener("keydown", reset);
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
					ref={formRef}
					onSubmit={async (e) => {
						e.preventDefault();
						if (busy || document.hidden) return;
						const attempt = generation.current;
						const form = e.currentTarget;
						const pass = String(new FormData(form).get("unlock"));
						form.reset();
						wait(true);
						say("");
						try {
							const unlocked = await localShift(pass);
							if (attempt !== generation.current || document.hidden) return;
							set(unlocked);
						} catch (e) {
							if (attempt !== generation.current) return;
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
							readOnly={busy}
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
