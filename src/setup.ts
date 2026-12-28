import { staffSuffix, staffName } from "./staffLogin";
import { z } from "zod";
import type { Store } from "./api";

const name = z.string().trim().min(1).max(70);
const scope = { tenant: name, branch: name };
const invitationLifetime = 7 * 86400000;
const input = z.discriminatedUnion("action", [
	z.strictObject({
		action: z.literal("start"),
		company: name,
		location: name,
		industry: z.enum(["bakery", "mill", "dairy"]),
	}),
	z.strictObject({ action: z.literal("expand"), ...scope, location: name }),
	z.strictObject({
		action: z.literal("invite"),
		...scope,
		email: z.email().max(254).toLowerCase(),
		role: z.enum(["store", "operator", "quality", "sales"]),
	}),
	z.strictObject({ action: z.literal("renew"), ...scope, id: z.uuid() }),
	z.strictObject({ action: z.literal("revoke"), ...scope, id: z.uuid() }),
	z.strictObject({
		action: z.literal("createStaff"),
		...scope,
		role: z.enum(["store", "operator", "quality", "sales"]),
		proof: z.string().min(1).max(6000),
	}),
	z.strictObject({ action: z.literal("accept"), id: z.uuid() }),
]);
export type Team = {
	tenant?: string;
	branch?: string;
	id: string;
	company: string;
	location: string;
	role: string;
	email?: string;
	accepted?: string | null;
	expires: number;
};
const owner =
	"SELECT 1 FROM members WHERE uid=? AND tenant=? AND branch=? AND role='owner'";
export async function setup(
	db: Store,
	uid: string,
	email: string,
	body: unknown,
	staff?: { uid: string; email: string },
) {
	const now = Date.now();
	if (body === undefined) {
		const inbox = email
			? await db.query(
					"SELECT id,company,location,role,expires FROM invitations JOIN workplaces USING(tenant,branch) WHERE email=? AND accepted IS NULL AND expires>?",
					email,
					now,
				)
			: [];
		const staff = await db.query(
			"SELECT id,tenant,branch,email,role,expires,accepted,company,location FROM invitations JOIN workplaces USING(tenant,branch) WHERE owner=?",
			uid,
		);
		return { inbox, staff };
	}
	const parsed = input.safeParse(body);
	if (!parsed.success) return null;
	const c = parsed.data;
	const id = crypto.randomUUID();
	let rows: Record<string, unknown>[];
	if (c.action === "start") {
		rows = await db.query(
			"INSERT INTO workplaces SELECT ?,'main',?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM workplaces WHERE owner=?) RETURNING tenant,branch",
			id,
			c.company,
			c.location,
			uid,
			c.industry,
			uid,
		);
	} else if (c.action === "accept") {
		if (!email) return null;
		rows = await db.query(
			"UPDATE invitations SET accepted=? WHERE id=? AND email=? AND expires>? AND accepted IS NULL AND NOT EXISTS(SELECT 1 FROM members m WHERE m.uid=? AND m.tenant=invitations.tenant AND m.branch=invitations.branch) RETURNING tenant,branch",
			uid,
			c.id,
			email,
			now,
			uid,
		);
	} else {
		const args = [uid, c.tenant, c.branch];
		if (c.action === "createStaff") {
			if (!staff || !staffName(staff.email)) return null;
			// Existing grant trigger inserts the membership in the same transaction
			// as activation. An interrupted first step has no access.
			const pending = await db.query(
				`INSERT INTO invitations SELECT ?,tenant,branch,?,?,?,NULL FROM workplaces WHERE owner=? AND tenant=? AND branch=? AND EXISTS(${owner}) AND NOT EXISTS(SELECT 1 FROM invitations WHERE email=?) RETURNING id`,
				id,
				staff.email,
				c.role,
				now + invitationLifetime,
				...args,
				...args,
				staff.email,
			);
			if (!pending.length) return null;
			rows = await db.query(
				`UPDATE invitations SET accepted=? WHERE id=? AND tenant=? AND branch=? AND accepted IS NULL AND EXISTS(${owner}) RETURNING tenant,branch`,
				staff.uid,
				id,
				c.tenant,
				c.branch,
				...args,
			);
		} else if (c.action === "expand") {
			rows = await db.query(
				`INSERT INTO workplaces SELECT tenant,?,company,?,owner,industry FROM workplaces WHERE owner=? AND tenant=? AND branch=? AND EXISTS(${owner}) AND NOT EXISTS(SELECT 1 FROM workplaces WHERE tenant=? AND location=?) RETURNING tenant,branch`,
				id,
				c.location,
				...args,
				...args,
				c.tenant,
				c.location,
			);
		} else if (c.action === "renew") {
			rows = await db.query(
				`UPDATE invitations SET id=?, expires=? WHERE id=? AND tenant=? AND branch=? AND accepted IS NULL AND expires<=? AND EXISTS(${owner}) RETURNING id`,
				id,
				now + invitationLifetime,
				c.id,
				c.tenant,
				c.branch,
				now,
				...args,
			);
		} else if (c.action === "invite") {
			if (email === c.email || c.email.endsWith(staffSuffix)) return null;
			rows = await db.query(
				`INSERT INTO invitations SELECT ?,tenant,branch,?,?,?,NULL FROM workplaces WHERE owner=? AND tenant=? AND branch=? AND EXISTS(${owner}) AND NOT EXISTS(SELECT 1 FROM invitations WHERE tenant=? AND branch=? AND email=?) RETURNING id`,
				id,
				c.email,
				c.role,
				now + invitationLifetime,
				...args,
				...args,
				c.tenant,
				c.branch,
				c.email,
			);
		} else {
			rows = await db.query(
				`DELETE FROM invitations WHERE id=? AND tenant=? AND branch=? AND EXISTS(${owner}) RETURNING id`,
				c.id,
				c.tenant,
				c.branch,
				...args,
			);
		}
	}
	return rows[0] ?? null;
}
