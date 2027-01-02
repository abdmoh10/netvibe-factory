import { closeSync, openSync, readFileSync, unlinkSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {reconcileMill} from "./reconcileMill";
import { apply, day, type State } from "../src/domain";
import { loadKey, openSnapshot, tables } from "../src/snapshots/format";
export function migrate(db: DatabaseSync) {
	for (const file of ["0001_factory", "0002_setup", "0003_billing"])
		db.exec(
			readFileSync(
				new URL(`../migrations/${file}.sql`, import.meta.url),
				"utf8",
			),
		);
}
export async function recoverServer(
	file: Uint8Array<ArrayBuffer>,
	secret: string,
	source: string,
	destination: string,
	expected?: string,
) {
	const snapshot = await openSnapshot(file, await loadKey(secret), source);
	if (
		expected !== undefined &&
		(snapshot.created !== expected ||
			new Date(expected).toISOString() !== expected)
	)
		throw Error("Wrong recovery point");
	return restore(snapshot, destination);
}

export async function recoverCopies(
	source: string,
	secret: string,
	expected: string,
	destination: string,
	primary: () => Uint8Array<ArrayBuffer>,
	replica: () => Uint8Array<ArrayBuffer>,
) {
	const key = await loadKey(secret);
	if (new Date(expected).toISOString() !== expected)
		throw Error("Expected UTC snapshot creation time");
	const read = async (load: typeof primary) => {
		const snapshot = await openSnapshot(load(), key, source);
		if (snapshot.created !== expected) throw Error("Wrong recovery point");
		return snapshot;
	};
	let snapshot: Awaited<ReturnType<typeof read>>;
	let copy = "primary";
	try {
		snapshot = await read(primary);
	} catch {
		copy = "replica";
		try {
			snapshot = await read(replica);
		} catch {
			throw Error("Neither copy matches the authenticated recovery point");
		}
	}
	// Never retry a local write or replay error against a second copy.
	return { ...restore(snapshot, destination), copy };
}
// A retention drill never accepts a destination and never opens a live DB.
export async function drillArchive(bytes:Uint8Array<ArrayBuffer>,key:CryptoKey,source:string,utcDay:string,now:number){
 const snapshot=await openSnapshot(bytes,key,source);
 if(!Number.isFinite(now)||snapshot.created.slice(0,10)!==utcDay||Date.parse(snapshot.created)>now)
  throw Error("Wrong retention date");
 return restore(snapshot,null);
}
// The schema predates onboarding. Sites without workplaces may have manual
// memberships. Validate trigger-managed relationships without rewriting them.
function checkAccess(db: DatabaseSync) {
	const inconsistent = db.prepare(`
		SELECT 1 FROM workplaces w
		LEFT JOIN sites s USING (tenant,branch)
		LEFT JOIN members m ON m.tenant=w.tenant AND m.branch=w.branch
			AND m.uid=w.owner AND m.role='owner'
		WHERE s.industry IS NOT w.industry OR m.uid IS NULL
		UNION ALL
		SELECT 1 FROM members m JOIN workplaces w USING (tenant,branch)
		WHERE (m.role='owner' AND m.uid<>w.owner)
			OR (m.role<>'owner' AND NOT EXISTS (
				SELECT 1 FROM invitations i WHERE i.tenant=m.tenant AND i.branch=m.branch
				AND i.accepted=m.uid AND i.role=m.role
			))
		UNION ALL
		SELECT 1 FROM invitations i LEFT JOIN members m
			ON m.tenant=i.tenant AND m.branch=i.branch AND m.uid=i.accepted AND m.role=i.role
		WHERE i.accepted IS NOT NULL AND m.uid IS NULL
		UNION ALL
		SELECT 1 FROM invitations WHERE accepted IS NOT NULL
		GROUP BY tenant,branch,accepted HAVING COUNT(*)>1
		LIMIT 1
	`).get();
	if (inconsistent) throw Error("Inconsistent recovered access");
}

function restore(
	snapshot: Awaited<ReturnType<typeof openSnapshot>>,
	destination: string | null,
) {
	const source = snapshot.source;
	if(destination!==null)closeSync(openSync(destination, "wx", 0o600));
	let complete = false;
	try {
		const db = new DatabaseSync(destination??":memory:");
		try {
			db.exec("PRAGMA foreign_keys=ON; BEGIN");
			migrate(db);
			// The snapshot already contains generated sites and memberships.
			const triggers = db
				.prepare("SELECT sql FROM sqlite_schema WHERE type='trigger'")
				.all();
			db.exec(
				"DROP TRIGGER create_workplace; DROP TRIGGER grant_staff; DROP TRIGGER revoke_staff",
			);
			for (const table of tables) {
				const columns = db
					.prepare(`PRAGMA table_info(${table})`)
					.all()
					.map((c) => String(c.name));
				const insert = db.prepare(
					`INSERT INTO ${table} VALUES(${columns.map(() => "?").join(",")})`,
				);
				for (const row of snapshot.rows[table]) {
					if (
						Object.keys(row).length !== columns.length ||
						columns.some((c) => !Object.hasOwn(row, c))
					)
						throw Error("Incompatible columns");
					insert.run(...columns.map((c) => row[c]));
				}
			}
			for (const trigger of triggers) db.exec(String(trigger.sql));
			checkAccess(db);
			const asOf=day(new Date(snapshot.created));
			let replayed=0;
			for (const site of snapshot.rows.sites) {
				const state: State = { lots: [], events: [] };
				const entries = db
					.prepare(
						"SELECT * FROM journal WHERE tenant=? AND branch=? ORDER BY seq",
					)
					.all(site.tenant, site.branch);
				for (const [index, row] of entries.entries()) {
					if (row.seq !== index + 1) throw Error("Journal sequence gap");
					const industry = site.industry;
					if (
						industry !== "mill" &&
						industry !== "bakery" &&
						industry !== "dairy"
					)
						throw Error("Invalid industry");
					apply(
						{
							tenant: String(site.tenant),
							branch: String(site.branch),
							industry,
							role: "owner",
						},
						state,
						{
							id: String(row.id),
							time: String(row.time),
							actor: String(row.actor),
							command: JSON.parse(String(row.payload)),
						},
					);
				}
				replayed+=state.events.length;
				if(site.industry==="mill"){
					reconcileMill(String(site.tenant),String(site.branch),state,asOf);
				}
			}
			if(replayed!==snapshot.rows.journal.length)throw Error("Unmatched journal entries");
			if (
				db.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok" ||
				db.prepare("PRAGMA foreign_key_check").all().length
			)
				throw Error("Recovery validation failed");
			db.exec("COMMIT");
			complete = true;
			return {
				source,
				created: snapshot.created,
				sites: snapshot.rows.sites.length,
				events: snapshot.rows.journal.length,
			};
		} finally {
			db.close();
		}
	} finally {
		if (!complete && destination!==null) unlinkSync(destination);
	}
}
