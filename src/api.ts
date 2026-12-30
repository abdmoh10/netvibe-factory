import { attachment } from "./attachment";
import {nextClose} from "./closing";
import {staffName} from "./staffLogin";
import {businessDay,financePermissions,monthEnd} from "./domain";
import {reconcilePeriod} from "./reconcilePeriod";
import {staffStatement} from "./ledger";
import { cors } from "hono/cors";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { Scope } from "./access";
import { billing } from "./billing";
import {
	apply,
	day,
	type State,
	savedPacks, shiftDirectory, latestRates,
	savedRecipes,
	schema,
	summary,
} from "./domain";
import { preview } from "./history";
import { setup } from "./setup";
function publicRates(events:State["events"]){
 const rates=latestRates(events);
 return rates?{...rates,note:"policy"}:undefined;
}
export interface Store {
	query(
		sql: string,
		...args: (string | number)[]
	): Promise<Record<string, unknown>[]>;
}
const activeStaff = `SELECT i.id,i.email,i.role,i.accepted FROM invitations i
 JOIN members m ON m.tenant=i.tenant AND m.branch=i.branch AND m.role=i.role AND m.uid=i.accepted
 WHERE i.tenant=? AND i.branch=?`;
const membership =
	"SELECT tenant,branch,industry,role FROM members JOIN sites USING(tenant,branch) WHERE uid=?";
export function api(
	db: Store,
	authenticate: (
		auth: string,
	) => Promise<string | { uid: string; email: string; staff?: boolean }>,
) {
	const app = new Hono();
	app.use(
		"/api/*",
		cors({
			origin: ["https://netvibefactory.localhost", "factory://desktop"],
			allowMethods: ["GET", "POST"],
			allowHeaders: ["Authorization", "Content-Type", "X-Factory-Role"],
			maxAge: 600,
		}),
	);
	app.use("*", (c, next) =>
		bodyLimit({
			maxSize:
				c.req.query("import") === "history"
					? 140000
					: c.req.query("upload") === "report"
						? 100000
						: 8192,
			onError: (c) => c.json({ error: "fields" }, 413),
		})(c, next),
	);
	app.all("/api/:tenant?/:branch?", async (c) => {
		c.header("Cache-Control", "no-store");
		const identity = await authenticate(
			c.req.header("Authorization") || "",
		).catch(() => "");
		const uid = typeof identity === "string" ? identity : identity.uid;
		const email =
			typeof identity === "string" ? "" : identity.email.toLowerCase();
		if (!uid) return c.json({ error: "signin" }, 401);
		const { tenant, branch } = c.req.param();
		let linked: Record<string, unknown>[] | undefined;
		if (typeof identity !== "string" && identity.staff) {
			if (tenant === "setup" || tenant === "billing")
				return c.json({ error: "denied" }, 403);
			linked = await db.query(
				"SELECT id,tenant,branch,role FROM invitations WHERE accepted=? AND email=?",
				uid,
				email,
			);
			if (!linked.length) {
				if (!tenant && c.req.method === "GET") return c.json([]);
				return c.json({ error: "denied" }, 403);
			}
		}
		if ((tenant === "setup" || tenant === "billing") && !branch) {
			if (!["GET", "POST"].includes(c.req.method))
				return c.json({ error: "denied" }, 405);
			const body =
				c.req.method === "GET"
					? undefined
					: await c.req.json().catch(() => null);
			if (tenant === "setup" && body?.action === "createStaff") {
				const proof =
					typeof body.proof === "string"
						? await authenticate("Bearer " + body.proof).catch(() => "")
						: "";
				if (typeof proof === "string" || !proof.staff || proof.uid === uid)
					return c.json({ error: "setupError" }, 403);
				const result = await setup(db, uid, email, body, proof);
				return result ? c.json(result) : c.json({ error: "setupError" }, 403);
			}
			const result =
				tenant === "billing"
					? await billing(
							db,
							uid,
							body,
							c.req.method === "GET" ? c.req.query("review") : undefined,
						)
					: await setup(db, uid, email, body);
			return result ? c.json(result) : c.json({ error: "setupError" }, 403);
		}
		let scopes = (await db.query(
			`SELECT m.*,company,location FROM (${membership}) m LEFT JOIN workplaces USING(tenant,branch)`,
			uid,
		)) as Scope[];
		if (linked)
			scopes = scopes.filter(
				(s) =>
					s.role !== "owner" &&
					linked.some(
						(i) =>
							i.tenant === s.tenant &&
							i.branch === s.branch &&
							i.role === s.role,
					),
			);
		if (!tenant && c.req.method === "GET") return c.json(scopes);
		const s = scopes.find((a) => a.tenant === tenant && a.branch === branch);
		if (!s || !tenant || !branch) return c.json({ error: "denied" }, 403);
		// The client may narrow a request to its original role, never grant one.
		const expectedRole = c.req.header("X-Factory-Role");
		if (expectedRole && expectedRole !== s.role)
			return c.json({ error: "denied" }, 403);
		// A username can be removed and re-added during replay. The replacement
		// invitation must not authorize the previous request, even at the same role.
		const link = linked?.find(i => i.tenant === tenant && i.branch === branch && i.role === s.role);
		const access = `${membership} AND tenant=? AND branch=? AND role=? AND industry=?` +
			(link ? ` AND EXISTS (${activeStaff} AND i.id=? AND i.accepted=? AND i.email=? AND i.role=?)` : "");
		const accessArgs = [uid, tenant, branch, s.role, s.industry,
			...(link ? [tenant, branch, String(link.id), uid, email, s.role] : [])];
		const stillAllowed = async () => (await db.query(access, ...accessArgs)).length === 1;
		const state: State = { lots: [], events: [] };
		const reports = new Map<string, string>();
		// Ordinary journal pages carry report metadata only. Load at most
		// twelve 64 KiB originals per query, even for a full owner backup.
		const loadReports = async (ids: string[]) => {
			if (s.role !== "owner") return false;
			const requested = new Set(ids);
			const events = new Map(state.events.filter(e => requested.has(e.id)).map(e => [e.id,e]));
			for (let offset = 0; offset < ids.length; offset += 12) {
				const page = ids.slice(offset, offset + 12);
				const rows = await db.query(
					`SELECT id,payload FROM journal WHERE tenant=? AND branch=?
					 AND id IN (SELECT value FROM json_each(?)) AND EXISTS (${access})`,
					tenant, branch, JSON.stringify(page), ...accessArgs,
				);
				if (rows.length !== page.length) return false;
				for (const row of rows) {
					const id = String(row.id);
					const event = events.get(id);
					if (!event || event.command.action !== "archive" || !requested.delete(id)) return false;
					const original = JSON.parse(String(row.payload));
					const file = attachment.safeParse(original.attachment);
					if (!file.success || file.data.type !== reports.get(id)) return false;
					// Keep the original field order for exact retry comparison.
					event.command = original;
				}
			}
			return requested.size === 0;
		};
		// Pin the append-only journal boundary so concurrent writers cannot extend this read.
		const [head] = await db.query(
			"SELECT COALESCE(MAX(seq),0) AS last FROM journal WHERE tenant=? AND branch=?",
			tenant,
			branch,
		);
		const last = Number(head.last);
		if (!Number.isSafeInteger(last) || last < 0)
			return c.json({ error: "retry" }, 503);
		while (state.events.length < last) {
			const rows = await db.query(
				`SELECT seq,id,actor,time,
				 CASE WHEN instr(payload,'"attachment"') THEN json_remove(payload,'$.attachment') ELSE payload END AS payload,
				 CASE WHEN instr(payload,'"attachment"') THEN json_extract(payload,'$.attachment.type') END AS report_type
				 FROM journal WHERE tenant=? AND branch=? AND seq>? AND seq<=? ORDER BY seq LIMIT 200`,
				tenant,
				branch,
				state.events.length,
				last,
			);
			if (!rows.length) return c.json({ error: "retry" }, 503);
			for (const row of rows) {
				if (row.seq !== state.events.length + 1)
					return c.json({ error: "retry" }, 503);
				if (typeof row.report_type === "string") reports.set(String(row.id), row.report_type);
				apply({ ...s, role: "owner" }, state, {
					id: String(row.id),
					actor: String(row.actor),
					time: String(row.time),
					command: JSON.parse(String(row.payload)),
				});
			}
		}
		// Opt-in read barrier for the append-only mill journal. Never expose a
		// branch-wide sequence or other staff activity. Count only this actor.
		const sync=s.industry==="mill"&&c.req.query("sync")==="1";
		const ownCount=sync?state.events.reduce((n,e)=>n+Number(e.actor===uid),0):0;
		const inspect=c.req.query("inspect")==="retry";
		if (c.req.method === "GET"||inspect) {
   // Inspect without posting. A distinct body also fails closed on older Workers.
   let retryCheck:{id:string;status:"saved"|"review"|"missing"}|undefined;
   if(inspect){
    if(s.industry!=="mill"||c.req.method!=="POST")return c.json({error:"denied"},403);
    const input=z.strictObject({checkId:z.uuid(),command:schema}).safeParse(await c.req.json().catch(()=>null));
    if(!input.success)return c.json({error:"fields"},400);
    const {checkId:id,command}=input.data;
    const event=state.events.find(e=>e.id===id);
    if(event){
     if(reports.has(id)&&!(await loadReports([id])))return c.json({error:"denied"},403);
     const stored=event.command.action==="review"?event.command.original:event.command;
     if(event.actor!==uid||JSON.stringify(stored)!==JSON.stringify(command))return c.json({error:"retry"},409);
    }
    if((await db.query("SELECT 1 FROM journal WHERE tenant=? AND branch=? AND seq>? LIMIT 1",tenant,branch,last)).length)
     return c.json({error:"retry"},409);
    if(event?.command.action==="archive")delete event.command.attachment;
    retryCheck={id,status:!event?"missing":event.command.action==="review"?"review":"saved"};
   }
			const finance=c.req.query("finance");
   const permissions=financePermissions(state.events);
   const delegated=s.industry==="mill"&&s.role!=="owner"&&permissions.size>0&&
    (await db.query(activeStaff+" AND i.accepted=? AND i.role=?",tenant,branch,uid,s.role))
     .find(row=>(!link || row.id===link.id) && permissions.get(String(row.id))?.enabled);
   if(finance!==undefined){
    c.header("Cache-Control","private, no-store");
    if(s.industry!=="mill")return c.json({error:"retry"},409);
    // Membership can be revoked without appending a journal record.
    // Read the current grant and journal boundary in the same D1 statement.
    if(finance==="team"&&s.role==="owner"){
     // One snapshot for owner access, grant revision and roster, including an empty team.
     const rows=await db.query(
      `SELECT guard.*, staff.* FROM
       (SELECT EXISTS(${access}) AS authorized,
        EXISTS(SELECT 1 FROM journal WHERE tenant=? AND branch=? AND seq>?) AS advanced) guard
       LEFT JOIN (${activeStaff}) staff ON guard.authorized=1 AND guard.advanced=0`,
      ...accessArgs,tenant,branch,last,tenant,branch);
     if(rows[0]?.authorized!==1)return c.json({error:"denied"},403);
     if(rows[0].advanced!==0)return c.json({error:"retry"},409);
     const team=rows.filter(row=>row.id!=null).map(row=>{
      const id=String(row.id),email=String(row.email);
      const prior=permissions.get(id);
      return {id,name:staffName(email)||email,role:String(row.role),enabled:prior?.enabled??false,previous:prior?.id??null};
     });
     return c.json({team});
    }
    if(!delegated)return c.json({error:"denied"},403);
     const [guard]=await db.query(
      `SELECT EXISTS(${activeStaff} AND i.accepted=? AND i.role=? AND i.id=? AND i.email=?) AS authorized,
       EXISTS(SELECT 1 FROM journal WHERE tenant=? AND branch=? AND seq>?) AS advanced`,
      tenant,branch,uid,s.role,String(delegated.id),String(delegated.email),tenant,branch,last);
     if(guard?.authorized!==1)return c.json({error:"denied"},403);
     if(guard.advanced!==0)return c.json({error:"retry"},409);
    const today=day(new Date());
    if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(finance)||finance>today.slice(0,7))return c.json({error:"fields"},400);
    const from=finance+"-01",to=monthEnd(from)<today?monthEnd(from):today;
    try{
     // Only aggregate fields leave this authenticated branch. Never serialize the journal.
     return c.json(staffStatement(s,state.events,String(delegated.id),from,to));
    }catch{return c.json({error:"closeMismatch"},422);}
   }
   if (!(await stillAllowed())) return c.json({ error: "denied" }, 403);
			const report = c.req.query("report");
			const full = c.req.query("attachments") === "full";
			if ((report || full) && s.role !== "owner")
				return c.json({ error: "denied" }, 403);
			if (report) {
				if (reports.has(report) && !(await loadReports([report]))) return c.json({error:"denied"},403);
				const record = state.events.find((e) => e.id === report)?.command;
				if (record?.action !== "archive" || !record.attachment)
					return c.json({ error: "missing" }, 404);
				return c.json(record.attachment);
			}
			if (full && reports.size && !(await loadReports([...reports.keys()])))
				return c.json({error:"denied"},403);
			const reportTypes = full || s.role !== "owner" ? {} : Object.fromEntries(reports);
			return c.json({
				...s,
    ...(delegated?{financeRead:true}:{}),
    ...(sync?{ownCount}:{}),
    ...(retryCheck?{retryCheck}:{}),
				lots:
					s.role === "sales"
						? state.lots.map(
								({ lot, item, unit, qty, expiry, raw, status }) => ({
									lot,
									item,
									unit,
									qty,
									expiry,
									raw,
									status,
								}),
							)
						: state.lots,
				...(s.industry === "mill" && s.role === "sales"
					? {
							rates:publicRates(state.events),
 destinations:shiftDirectory(state.events),
ownSales: state.events
								.filter((e) => e.actor === uid && (e.command.action === "sell" || e.command.action==="transfer"))
								.slice(-20),
						}
					: {}),
				confirmedSales: state.events
					.filter((e) => e.actor === uid && (e.command.action === "sell" || e.command.action === "transfer"))
					.map((e) => e.id),
				...(s.role === "owner" || s.role === "sales"
					? { packOptions: savedPacks(state) }
					: {}),
				...(s.industry === "bakery" &&
				(s.role === "owner" || s.role === "operator")
					? { presets: savedRecipes(state) }
					: {}),
				today: day(new Date()),
				...(s.role === "owner"
					? { events: state.events, reportTypes, totals: summary(state) }
					: {}),
			});
		}
		if (c.req.method !== "POST") return c.json({ error: "denied" }, 405);
		if (c.req.query("import") === "history") {
			if (s.role !== "owner") return c.json({ error: "denied" }, 403);
			const body = z
				.strictObject({ csv: z.string() })
				.safeParse(await c.req.json().catch(() => null));
			if (!body.success) return c.json({ error: "fields" }, 400);
			const now = new Date();
			const { records, issues } = preview(
				body.data.csv,
				day(now),
				state.events,
			);
			if (issues.length) return c.json({ error: "fields", issues }, 422);
			const entries = records.map((command) => ({
				id: crypto.randomUUID(),
				command,
			}));
			// A single statement prevents partial imports. A concurrent append invalidates the preview.
			const saved = await db.query(
				`INSERT INTO journal(tenant,branch,seq,id,actor,time,payload)
SELECT ?,?,?+j.key,json_extract(j.value,'$.id'),?,?,json_extract(j.value,'$.command')
FROM json_each(?) j WHERE EXISTS (${membership} AND tenant=? AND branch=? AND role='owner' AND industry=?)
AND (SELECT COALESCE(MAX(seq),0) FROM journal WHERE tenant=? AND branch=?)=?
RETURNING seq`,
				tenant,
				branch,
				last + 1,
				uid,
				now.toISOString(),
				JSON.stringify(entries),
				uid,
				tenant,
				branch,
				s.industry,
				tenant,
				branch,
				last,
			);
			return saved.length === records.length
				? c.json({ imported: saved.length })
				: c.json({ error: "retry" }, 409);
		}
		const parsed = z
			.strictObject({ id: z.uuid(), command: schema })
			.safeParse(await c.req.json().catch(() => null));
		if (!parsed.success) return c.json({ error: "fields" }, 400);
		const { command, id } = parsed.data;
		if (command.action === "review") return c.json({ error: "denied" }, 403);
		let payload = JSON.stringify(command);
		let review = false;
		const previous = state.events.find((e) => e.id === id);
		if (previous) {
			if (reports.has(id) && !(await loadReports([id]))) return c.json({error:"denied"},403);
			if (!(await stillAllowed())) return c.json({ error: "denied" }, 403);
			const stored =
				previous.command.action === "review"
					? previous.command.original
					: previous.command;
			// Pre-upgrade devices may have lost the response before timestamps were added.
			const withoutTime =
				"recordedAt" in command
					? JSON.stringify({ ...command, recordedAt: undefined })
					: payload;
			const prior = JSON.stringify(stored);
			return previous.actor === uid &&
				(prior === payload || prior === withoutTime)
				? c.json({ id, ok: true, review: previous.command.action === "review",...(sync?{ownCount}:{}) })
				: c.json({ error: "duplicate" }, 409);
		}
		const time = new Date().toISOString();
		try {
			apply(s, state, { command, time, id, actor: uid });
   // Only validate new submissions. Replay and duplicate acknowledgements
   // retain their original outcome. No in-memory stock is persisted on review.
   if(s.industry==="mill" &&
      (command.action==="sell"||command.action==="transfer"||command.action==="make") &&
      command.recordedAt){
    const lot=command.action==="make"?command.source:command.lot;
    const date=businessDay({command,time});
    if(state.events.some(e=>e.command.action==="release"&&e.command.lot===lot&&businessDay(e)>date))
     throw Error("stock");
   }
   if(command.action==="financeAccess"&&!(await db.query(activeStaff+" AND i.id=?",tenant,branch,command.invitation)).length)
    return c.json({error:"denied"},403);
   // Validate only new closes. Replay stays linear and preserves prior decisions.
   if(command.action==="closePeriod"){
    const end=command.through;
    // apply() just appended the pending close to this in-memory state.
    const required=nextClose(state.events.slice(0,-1));
    if(required&&end>required)return c.json({error:"earlierPeriod"},422);
    try{
     reconcilePeriod(s,state,end);
    }catch{
     return c.json({error:"closeMismatch"},422);
    }
   }
		} catch (e) {
			const error = e instanceof Error ? e.message : "fields";
			if (
				"recordedAt" in command &&
				command.recordedAt &&
				(error === "stock" || error === "duplicate" || error === "expiry" || error === "creditLimit" || error === "periodClosed" || error === "taxChanged")
			) {
				payload = JSON.stringify({
					action: "review",
					reason: error,
					original: command,
				});
				review = true;
			} else return c.json({ error }, error === "denied" ? 403 : 422);
		}
		// A revocation does not advance the journal. Guard the target invitation
		// inside the append as well as the caller's current authority.
		const target = command.action === "financeAccess" ? command.invitation : null;
		const result = await db.query(
			`INSERT OR IGNORE INTO journal
SELECT ?,?,?,?,?,?,? WHERE EXISTS (${access})
${target ? `AND EXISTS (${activeStaff} AND i.id=?)` : ""} RETURNING seq`,
			tenant,
			branch,
			last + 1,
			id,
			uid,
			time,
			payload,
			...accessArgs,
			...(target ? [tenant, branch, target] : []),
		);
		return result.length
			? c.json({ id, ok: true, review,...(sync?{ownCount:ownCount+1}:{}) })
			: c.json({ error: "retry" }, 409);
	});
	return app;
}
