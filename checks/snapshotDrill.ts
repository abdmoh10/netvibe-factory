// No account, network storage, or production configuration is used by this drill.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Miniflare } from "miniflare";
import monitor, { checkArchives } from "../src/snapshots/monitor";
import { migrate, recoverServer } from "./serverRecovery";

const key = randomBytes(32).toString("hex");
const source = "netvibe-factory-local";
const mf = new Miniflare({
	modules: true,
	scriptPath: "dist-worker/snapshot.js",
	compatibilityDate: "2025-06-01",
	d1Databases: ["DB"],
	r2Buckets: ["ARCHIVE", "REPLICA", "HEARTBEATS"],
	bindings: { FACTORY_SOURCE: source, SNAPSHOT_KEY: key },
});
const dir = mkdtempSync(join(tmpdir(), "factory-worker-"));
try {
	const db = await mf.getD1Database("DB");
	const bucket = await mf.getR2Bucket("ARCHIVE");
	const local = new DatabaseSync(":memory:");
	migrate(local);
	const statements = local
		.prepare(
			"SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY rowid",
		)
		.all();
	local.close();
	await db.batch(statements.map((row) => db.prepare(String(row.sql))));
	await db
		.prepare(
			"INSERT INTO workplaces VALUES ('demo','main','Sample','North','owner','mill')",
		)
		.run();
	const worker = await mf.getWorker();
	await worker.scheduled();
	const objects = await bucket.list();
	assert.equal(objects.objects.length, 2);
	const file = objects.objects.find((o) => o.key.endsWith(".nvfs"));
	assert(file);
	const marker = await bucket.get(`${file.key}.verified`);
	assert(marker);
	assert.equal(JSON.parse(await marker.text()).path, file.key);
	const replica = await mf.getR2Bucket("REPLICA");
	assert(await replica.get(`${file.key}.verified`));
	const stored = await replica.get(file.key);
	assert(stored);
	const restored = await recoverServer(
		new Uint8Array(await stored.arrayBuffer()),
		key,
		source,
		join(dir, "drill.sqlite"),
	);
	assert.equal(restored.sites, 1);
	const env = {
		ARCHIVE: bucket,
		REPLICA: replica,
		FACTORY_SOURCE: source,
		MAX_AGE_HOURS: "24",
	};
	const { checkHeartbeat } = await import("../src/snapshots/watchdog");
	const HEARTBEATS = await mf.getR2Bucket("HEARTBEATS");
	const watch = { HEARTBEATS, FACTORY_SOURCE: source, MAX_CHECK_MINUTES: "15" };
	await assert.rejects(checkHeartbeat(watch), /Missing/);
	await monitor.scheduled({} as ScheduledController, { ...env, HEARTBEATS });
	await checkHeartbeat(watch);
	const heartbeatKey = `${source}/monitor-ok`;
	const beforeGap = await HEARTBEATS.head(heartbeatKey);
	assert(beforeGap);
	// A fresh pair must not mask missing historical recovery points.
	await assert.rejects(
		monitor.scheduled({} as ScheduledController, {
			...env,
			HEARTBEATS,
			REPLICA_DAYS: "2",
		}),
		/retention-gap/,
	);
	assert.equal(
		(await HEARTBEATS.head(heartbeatKey))?.version,
		beforeGap.version,
	);
	await assert.rejects(
		checkHeartbeat(watch, Date.now() + 16 * 60000),
		/Overdue/,
	);
	const current = await checkArchives(env);
	assert.equal(current.bytes, stored.size);
	await assert.rejects(
		checkArchives(env, Date.now() + 25 * 3600000),
		/overdue/,
	);
	// Replace only a synthetic replica with equal-length bytes, preserving its marker.
	const altered = new Uint8Array(stored.size);
	await replica.put(file.key, altered);
	await assert.rejects(checkArchives(env), /replica-invalid/);
	console.log(
		"Replacement of a verified replica detected without downloading it",
	);
	await replica.delete(file.key);
	const stamp = () => HEARTBEATS.head(`${source}/monitor-ok`);
	const previous = await stamp();
	assert(previous);
	await assert.rejects(
		monitor.scheduled({} as ScheduledController, { ...env, HEARTBEATS }),
		/replica-missing/,
	);
	assert.equal((await stamp())?.version, previous.version);
	await assert.rejects(checkArchives(env), /replica-missing/);
	console.log("Backup freshness and missing replica detection passed");
	console.log("Local scheduled Worker, D1, R2 and isolated restore passed");
} finally {
	await mf.dispose();
	rmSync(dir, { recursive: true, force: true });
}
