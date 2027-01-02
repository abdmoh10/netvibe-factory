import { requiredArchiveDay } from "./deadline";
import { d1Archive } from "./d1";
import { loadKey, openSnapshot } from "./format";

type Env = {
	ARCHIVE_DB: D1Database;
	REPLICA_DB: D1Database;
	FACTORY_SOURCE: string;
	SNAPSHOT_KEY: string | { get(): Promise<string> };
};

class MissingDailyPair extends Error {
	constructor() {
		super("Factory archive verification failed. Daily pair missing by 01:30 UTC.");
	}
}

export async function verifyPair(env: Env, now: number) {
	const source = env.FACTORY_SOURCE;
	if (!/^netvibe-factory-[a-z0-9-]+$/.test(source) ||
		env.ARCHIVE_DB === env.REPLICA_DB) throw Error("Invalid archive configuration");
	const key = await loadKey(typeof env.SNAPSHOT_KEY === "string" ? env.SNAPSHOT_KEY : await env.SNAPSHOT_KEY.get());
	let path = "";
	let primary: Uint8Array | undefined;
	const due = requiredArchiveDay(now);
	for (const db of [env.ARCHIVE_DB, env.REPLICA_DB]) {
		const latest = await db.prepare(
			// UUIDs within a day do not sort by creation time. Only examine
            // verification markers on the most recent day, never the encrypted blobs.
            `WITH newest AS (
                SELECT substr(path,1,instr(path,'/')+10) AS prefix
                FROM factory_archive WHERE path GLOB ?1 AND part=0
                ORDER BY path DESC LIMIT 1
            )
            SELECT path FROM factory_archive, newest
            WHERE path GLOB ?1 AND part=0 AND substr(path,1,length(prefix))=prefix
            ORDER BY json_extract(CAST(data AS TEXT),'$.created') DESC, path DESC LIMIT 1`,
		).bind(source + "/*.nvfs.verified").first<string>("path");
		if (!latest || latest < source + "/" + due + "/") throw new MissingDailyPair();
		if (path && path !== latest) throw Error("Archive mismatch");
		path = latest;
		const store = d1Archive(db);
		const marker = JSON.parse(new TextDecoder().decode(await store.read(path)));
		const verified = Date.parse(marker.verified);
		if (marker.path + ".verified" !== path ||
			!Number.isFinite(verified) || new Date(verified).toISOString() !== marker.verified ||
			verified > now || verified < Date.parse(marker.created))
			throw Error("Invalid marker");
		const file = await store.read(marker.path);
		if (primary && (primary.length !== file.length ||
            !primary.every((byte,index)=>file[index]===byte))) throw Error("Archive contents differ");
        primary = file;
        const data = await openSnapshot(file, key, source);
		// The path and marker are unauthenticated. Check the encrypted date too.
		if (data.created.slice(0, 10) < due) throw new MissingDailyPair();
		const age = now - Date.parse(data.created);
		if (!Number.isFinite(age) || age < 0 || age > 36 * 3600000 ||
			data.created !== marker.created || file.length !== marker.bytes ||
			!path.startsWith(source + "/" + data.created.slice(0, 10) + "/"))
			throw Error("Stale or invalid archive");
	}
}

export default {
	async scheduled(_event: ScheduledController, env: Env) {
		try {
			await verifyPair(env, Date.now());
		} catch (error) {
			if (error instanceof MissingDailyPair) throw error;
			throw Error("Factory archive verification failed. Check both stores and snapshot schedule.");
		}
	},
};
