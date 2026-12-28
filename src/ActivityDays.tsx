import { useMemo, useState, type ReactNode } from "react";
import { businessDay, type State } from "./domain";

type Events = State["events"];

export function groupDays(events: Events) {
	const groups = new Map<string, Events>();
	for (let i = events.length - 1; i >= 0; i--) {
		const event = events[i];
		const key = businessDay(event);
		const rows = groups.get(key);
		if (rows) rows.push(event);
		else groups.set(key, [event]);
	}
	return [...groups].sort(([a], [b]) => (a > b ? -1 : a < b ? 1 : 0));
}

export function ActivityDays({
	events,
	date,
	t,
	children,
}: {
	events: Events;
	date: (value: string) => string;
	t: (en: string, am: string) => string;
	children: (event: Events[number]) => ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const [selected, select] = useState<string>();
	const [limit, setLimit] = useState(14);
	const days = useMemo(() => (open ? groupDays(events) : []), [open, events]);
	const active = selected ?? days[0]?.[0];
	return (
		<details onToggle={(e) => setOpen(e.currentTarget.open)}>
			<summary>{t("Activity and traceability", "የሥራ ታሪክ")}</summary>
			{open && !days.length && (
				<p>{t("No activity yet", "እስካሁን ምንም እንቅስቃሴ የለም")}</p>
			)}
			{days.slice(0, limit).map(([day, rows]) => (
				<div key={day}>
					<button
						type="button"
						aria-expanded={active === day}
						onClick={() => select(active === day ? "" : day)}
					>
						{active === day ? "▾" : "▸"} {date(day)} · {rows.length}
					</button>
					{active === day && rows.map(children)}
				</div>
			))}
			{days.length > limit && (
				<button type="button" onClick={() => setLimit(limit + 14)}>
					{t("Show older dates", "የቀድሞ ቀናትን አሳይ")}
				</button>
			)}
		</details>
	);
}
