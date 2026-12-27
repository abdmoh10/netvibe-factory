import assert from "node:assert/strict";
import test from "node:test";
import monitor, { checkArchives } from "../src/snapshots/monitor";

const now = Date.parse("2026-12-27T00:10:00Z");
const source = "netvibe-factory-drill";
const path = `${source}/2026-12-26/a.nvfs`;
function setup() {
	const marker = {
		created: new Date(now - 3600000).toISOString(),
		verified: new Date(now - 3000000).toISOString(),
		bytes: 45,
		path,
	};
	const bucket = {
		async list({ prefix, cursor }: { prefix: string; cursor?: string }) {
			if (!path.startsWith(prefix)) return { objects: [], truncated: false };
			if (!cursor) return { objects: [], truncated: true, cursor: "page2" };
			return {
				objects: [{ key: path, uploaded: new Date(marker.created) }],
				truncated: false,
			};
		},
		async head() {
			return { size: marker.bytes, version: "primary" };
		},
		async get() {
			return { size: 250, json: async () => marker };
		},
	} as unknown as R2Bucket;
	return {
		marker,
		env: {
			ARCHIVE: bucket,
			REPLICA: {
				...bucket,
				head: async () => ({ size: marker.bytes, version: "secondary" }),
			} as unknown as R2Bucket,
			FACTORY_SOURCE: source,
			MAX_AGE_HOURS: "1",
		},
	};
}
test("monitor handles pagination, midnight and exact cutoff", async () => {
	const { env } = setup();
	assert.equal((await checkArchives(env, now)).bytes, 45);
	await assert.rejects(checkArchives(env, now + 1), /overdue/);
	await assert.rejects(
		checkArchives({ ...env, MAX_AGE_HOURS: "0" }, now),
		/invalid-policy/,
	);
});
test("monitor rejects wrong evidence and future verification", async () => {
	const { marker, env } = setup();
	marker.path = "other";
	await assert.rejects(checkArchives(env, now), /primary-invalid/);
	marker.path = path;
	marker.verified = new Date(now + 1).toISOString();
	await assert.rejects(checkArchives(env, now), /primary-invalid/);
});
test("scheduled check sanitizes provider failures", async () => {
	const { env } = setup();
	env.ARCHIVE.list = async () => {
		throw Error("sensitive details");
	};
	await assert.rejects(monitor.scheduled({} as ScheduledController, env), {
		message: "Factory backup alert check-failed",
	});
});

test("snapshot warning starts at 75 percent excluding encryption overhead", async () => {
	const { env, marker } = setup();
	marker.bytes = 6 * 1024 * 1024 + 27;
	assert.equal((await checkArchives(env, now)).nearLimit, false);
	marker.bytes++;
	assert.equal((await checkArchives(env, now)).nearLimit, true);
});

test("an older healthy pair cannot hide loss of the newest primary and marker", async () => {
	const { env } = setup();
	const newest = `${source}/2026-12-27/new.nvfs`;
	const primary = env.ARCHIVE;
	env.ARCHIVE = {
		...primary,
		head: async (key) => (key === newest ? null : primary.head(key)),
	};
	env.REPLICA = {
		...primary,
		list: async (opts) =>
			opts?.prefix === `${source}/2026-12-27/`
				? ({
						objects: [{ key: newest, uploaded: new Date(now - 1000) }],
						truncated: false,
					} as R2Objects)
				: primary.list(opts),
	};
	await assert.rejects(checkArchives(env, now), /primary-missing/);
});

test("retention checks completed UTC days independently of primary expiry", async () => {
	const { env, marker } = setup();
	const older = `${source}/2026-12-25/older.nvfs`;
	const archive = env.ARCHIVE;
	let available = true;
	const evidence = {
		...marker,
		path: older,
		created: "2026-12-25T10:00:00Z",
		verified: "2026-12-25T10:00:02Z",
	};
	const replica = {
		...env.REPLICA,
		list: async (opts?: R2ListOptions) =>
			opts?.prefix === `${source}/2026-12-25/` && available
				? {
						objects: [{ key: older, uploaded: new Date(evidence.created) }],
						truncated: false,
					}
				: archive.list(opts),
		get: async (key: string) =>
			key === `${older}.verified`
				? { size: 250, json: async () => evidence }
				: archive.get(key),
	} as R2Bucket;
	const policy = { ...env, REPLICA: replica, REPLICA_DAYS: "2" };
	assert.equal((await checkArchives(policy, now)).bytes, 45);
	evidence.bytes++;
	await assert.rejects(checkArchives(policy, now), /retained-invalid/);
	available = false;
	await assert.rejects(checkArchives(policy, now), /retention-gap/);
	for (const invalid of ["0", "-1", "1.5", "32", "bad"])
		await assert.rejects(
			checkArchives({ ...policy, REPLICA_DAYS: invalid }, now),
			/invalid-policy/,
		);
});

test("an impossible snapshot size cannot refresh the successful check heartbeat", async (t) => {
	t.mock.method(Date, "now", () => now);
	const { env, marker } = setup();
	let writes = 0;
	const HEARTBEATS = {
		put: async () => {
			writes++;
			return {};
		},
	} as unknown as Pick<R2Bucket, "put">;
	const run = () =>
		monitor.scheduled({} as ScheduledController, { ...env, HEARTBEATS });
	const maximum = 8 * 1024 * 1024 + 28;
	for (const bytes of [1, 28, maximum + 1]) {
		marker.bytes = bytes;
		await assert.rejects(run(), {
			message: "Factory backup alert primary-invalid",
		});
	}
	assert.equal(writes, 0);
	marker.bytes = maximum;
	await run();
	assert.equal(writes, 1);
});

test("separate bindings to the same object fail even with legacy markers", async () => {
	const { env } = setup();
	await assert.rejects(
		checkArchives({ ...env, REPLICA: { ...env.ARCHIVE } }, now),
		/replica-duplicate/,
	);
});
