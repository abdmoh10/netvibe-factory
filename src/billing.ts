import { z } from "zod";
import type { Store } from "./api";
import { day } from "./domain";

const label = z.string().trim().min(1).max(80);
const command = z.discriminatedUnion("action", [
	z.strictObject({
		action: z.literal("submit"),
		tenant: label,
		offer: label,
		method: z.enum(["bank", "telebirr"]),
		reference: label.toUpperCase(),
	}),
	z.strictObject({
		action: z.literal("review"),
		id: z.uuid(),
		decision: z.enum(["approved", "rejected"]),
	}),
	z.strictObject({
		action: z.literal("offer"),
		name: label,
		months: z.int().min(1).max(120),
		cents: z.int().positive().max(1e9),
	}),
	z.strictObject({ action: z.literal("retire"), id: label }),
]);
export function renew(start: string, months: number) {
	const date = new Date(start);
	const d = date.getUTCDate();
	date.setUTCDate(1);
	date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
	date.setUTCDate(Math.min(d, date.getUTCDate()));
	return date.toISOString().slice(0, 10);
}
const reviewer = "SELECT 1 FROM reviewers WHERE uid=?";
const business =
	"SELECT tenant,company,owner FROM workplaces WHERE branch='main'";
export async function billing(
	db: Store,
	uid: string,
	body: unknown,
	review?: string,
) {
	const admin = (await db.query(reviewer, uid)).length === 1;
	if (body === undefined) {
		if (review !== undefined && !z.uuid().safeParse(review).success)
			return null;
		const offers = await db.query(
			"SELECT * FROM offers WHERE active=1 ORDER BY months",
		);
		const transfers = await db.query(
			`SELECT t.*,b.company FROM transfers t JOIN (${business}) b USING(tenant) WHERE t.owner=? OR (EXISTS(${reviewer}) AND (t.status='pending' OR (t.id=? AND t.reviewer=?))) ORDER BY submitted DESC`,
			uid,
			uid,
			review ?? "",
			uid,
		);
		return { admin, offers, transfers };
	}
	const parsed = command.safeParse(body);
	if (!parsed.success) return null;
	const c = parsed.data;
	const now = new Date();
	const id = crypto.randomUUID();
	if (c.action === "submit") {
		const rows = await db.query(
			`INSERT OR IGNORE INTO transfers (id,tenant,owner,plan,months,cents,method,reference,submitted)
SELECT ?,b.tenant,b.owner,o.name,o.months,o.cents,?,?,? FROM (${business}) b CROSS JOIN offers o WHERE b.tenant=? AND b.owner=? AND o.id=? AND o.active=1 RETURNING id`,
			id,
			c.method,
			c.reference,
			now.toISOString(),
			c.tenant,
			uid,
			c.offer,
		);
		return rows[0] ?? null;
	}
	if (!admin) return null;
	if (c.action === "offer")
		return (
			(
				await db.query(
					`INSERT INTO offers SELECT ?,?,?,?,1 WHERE EXISTS(${reviewer}) RETURNING id`,
					id,
					c.name,
					c.months,
					c.cents,
					uid,
				)
			)[0] ?? null
		);
	if (c.action === "retire")
		return (
			(
				await db.query(
					`UPDATE offers SET active=0 WHERE id=? AND active=1 AND EXISTS(${reviewer}) RETURNING id`,
					c.id,
					uid,
				)
			)[0] ?? null
		);
	const [row] = await db.query(
		"SELECT months,(SELECT MAX(until_day) FROM transfers p WHERE p.tenant=t.tenant AND status='approved') AS prior FROM transfers t WHERE id=? AND status='pending' AND owner!=?",
		c.id,
		uid,
	);
	if (!row) return null;
	const today = day(now);
	const start =
		typeof row.prior === "string" && row.prior > today ? row.prior : today;
	const until =
		c.decision === "approved" ? renew(start, Number(row.months)) : "";
	return (
		(
			await db.query(
				`UPDATE transfers SET status=?,reviewer=?,reviewed=?,until_day=NULLIF(?,'') WHERE id=? AND owner!=? AND status='pending' AND EXISTS(${reviewer}) RETURNING id`,
				c.decision,
				uid,
				now.toISOString(),
				until,
				c.id,
				uid,
				uid,
			)
		)[0] ?? null
	);
}
