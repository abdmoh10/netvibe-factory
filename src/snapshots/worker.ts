import { d1Archive } from "./d1";
import {
	loadKey,
	openSnapshot,
	type Row,
	type Snapshot,
	seal,
	tables,
} from "./format";
export type Destination = {
	write: (
		name: string,
		data: Uint8Array<ArrayBuffer>,
	) => Promise<void> | Promise<string>;
	read: (name: string) => Promise<Uint8Array<ArrayBuffer>>;
};
const columns = {
	sites: "tenant branch industry",
	members: "uid tenant branch role",
	workplaces: "tenant branch company location owner industry",
	invitations: "id tenant branch email role expires accepted",
	journal: "tenant branch seq id actor time payload",
	reviewers: "uid",
	offers: "id name months cents active",
	transfers:
		"id tenant owner plan months cents method reference status submitted reviewer reviewed until_day",
};
export const queries = [
	"SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name!='d1_migrations'",
	...tables.map((t) => `PRAGMA table_info(${t})`),
	"PRAGMA foreign_key_check",
	"SELECT 1 AS gap FROM journal GROUP BY tenant,branch HAVING MIN(seq)!=1 OR MAX(seq)!=COUNT(*) LIMIT 1",
	...tables.map((t) => `SELECT * FROM ${t} ORDER BY rowid`),
];
export async function runSnapshot(
	readBatch: () => Promise<Row[][]>,
	archive: Destination,
	source: string,
	secret: string,
	replica?: Destination,
) {
	if (!/^netvibe-factory-[a-z0-9-]+$/.test(source))
		throw Error("Invalid factory source");
	const key = await loadKey(secret);
	const [inventory, ...results] = await readBatch();
	const shape = results.slice(0, tables.length);
	const [orphans, gaps, ...sets] = results.slice(tables.length);
	if (
		tables.some(
			(table, index) =>
				shape[index]?.map((x) => x.name).join(" ") !== columns[table],
		)
	)
		throw Error("Unexpected factory columns");
	if (orphans.length || gaps.length)
		throw Error("Journal sequence gap or broken relationship");
	if (
		!inventory ||
		sets.length !== tables.length ||
		inventory.length !== tables.length ||
		tables.some((t) => !inventory.some((r) => r.name === t))
	)
		throw Error("Unexpected factory schema");
	const data: Snapshot = {
		version: 1,
		source,
		created: new Date().toISOString(),
		rows: Object.fromEntries(
			tables.map((t, i) => [t, sets[i]]),
		) as Snapshot["rows"],
	};
	const file = await seal(data, key);
	const path = `${source}/${data.created.slice(0, 10)}/${crypto.randomUUID()}.nvfs`;
	const publish = async (target: Destination) => {
		const objectVersion = await target.write(path, file);
		const restored = await openSnapshot(await target.read(path), key, source);
		if (JSON.stringify(restored) !== JSON.stringify(data))
			throw Error("Snapshot verification failed");
		// Publish immutable verification markers only after an authenticated round trip.
		const marker = {
			path,
			created: data.created,
			verified: new Date().toISOString(),
			bytes: file.length,
			objectVersion,
		};
		await target.write(
			`${path}.verified`,
			new TextEncoder().encode(JSON.stringify(marker)),
		);
		return marker;
	};
	const primary = await publish(archive);
	if (replica) await publish(replica);
	return primary;
}
const destination = (bucket: R2Bucket): Destination => ({
	async write(path, data) {
		const stored = await bucket.put(path, data, {
			onlyIf: { etagDoesNotMatch: "*" },
		});
		if (!stored) throw Error("Archive write failed");
		return stored.version;
	},
	async read(path) {
		const object = await bucket.get(path);
		if (!object) throw Error("Missing archive");
		return new Uint8Array(await object.arrayBuffer());
	},
});
type Env = {
	REPLICA?: R2Bucket;
	DB: D1Database;
	ARCHIVE?: R2Bucket;
	ARCHIVE_DB?: D1Database;
	REPLICA_DB?: D1Database;
	FACTORY_SOURCE: string;
	SNAPSHOT_KEY: string | { get(): Promise<string> };
};
export default {
	async scheduled(_event: ScheduledController, env: Env) {
		try {
			const primary = env.ARCHIVE_DB;
			const secondary = env.REPLICA_DB;
			if (primary || secondary) {
				if (!primary || !secondary || env.ARCHIVE || env.REPLICA ||
					primary === secondary || primary === env.DB || secondary === env.DB)
					throw Error("Invalid archive isolation");
			} else if (!env.ARCHIVE) throw Error("Missing archive");
			const marker = await runSnapshot(
				async () => {
					const results = await env.DB.batch<Row>(
						queries.map((sql) => env.DB.prepare(sql)),
					);
					if (results.some((r) => !r.success)) throw Error("Read failed");
					return results.map((r) => r.results);
				},
				primary ? d1Archive(primary) : destination(env.ARCHIVE!),
				env.FACTORY_SOURCE,
				typeof env.SNAPSHOT_KEY === "string" ? env.SNAPSHOT_KEY : await env.SNAPSHOT_KEY.get(),
				secondary ? d1Archive(secondary) : env.REPLICA ? destination(env.REPLICA) : undefined,
			);
			console.info("Factory snapshot verified", marker.verified, marker.bytes);
		} catch {
			console.error(
				"Factory snapshot failed. Check source, schema, limits, key and destination.",
			);
			throw Error("Factory snapshot failed");
		}
	},
};
