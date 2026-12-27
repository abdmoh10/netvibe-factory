import { envelopeBytes, maxBytes, validArchiveSize } from "./format";
import { heartbeatPath } from "./watchdog";

// Read-only monitor. No encryption key, database or network notification required.
type Bucket = Pick<R2Bucket, "list" | "get" | "head">;
type Env = {
	HEARTBEATS?: Pick<R2Bucket, "put">;
	ARCHIVE: Bucket;
	REPLICA: Bucket;
	FACTORY_SOURCE: string;
	MAX_AGE_HOURS: string;
	REPLICA_DAYS?: string;
};

export async function checkArchives(env: Env, now = Date.now()) {
	const hours = Number(env.MAX_AGE_HOURS);
	const source = env.FACTORY_SOURCE;
	const days = env.REPLICA_DAYS === undefined ? 0 : Number(env.REPLICA_DAYS);
	if (
		env.REPLICA_DAYS !== undefined &&
		(!Number.isInteger(days) || days < 1 || days > 31)
	)
		throw Error("invalid-policy");
	if (
		!Number.isInteger(hours) ||
		hours < 1 ||
		hours > 168 ||
		!/^netvibe-factory-[a-z0-9-]+$/.test(source) ||
		!Number.isFinite(now)
	)
		throw Error("invalid-policy");
	const cutoff = now - hours * 3600000;
	const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
	const files = new Map<string, number>();
	const retained = new Map<string, { path: string; time: number }>();
	const oldest = date(now - days * 86400000);
	for (const [bucket, secondary] of [
		[env.ARCHIVE, false],
		[env.REPLICA, true],
	] as const) {
		// Include the UTC day that contains the oldest acceptable snapshot.
		for (
			let day = now;
			date(day) >= date(cutoff) || (secondary && date(day) >= oldest);
			day -= 86400000
		) {
			const prefix = `${source}/${date(day)}/`;
			let cursor: string | undefined;
			do {
				const page: R2Objects = await bucket.list({ prefix, cursor });
				for (const obj of page.objects) {
					const path = obj.key.endsWith(".nvfs.verified")
						? obj.key.slice(0, -9)
						: obj.key;
					if (!path.startsWith(prefix) || !path.endsWith(".nvfs")) continue;
					const time = obj.uploaded.getTime();
					if (
						secondary &&
						day < now &&
						date(day) >= oldest &&
						time > (retained.get(prefix)?.time ?? 0)
					) {
						retained.set(prefix, { path, time });
					}
					// Historical replicas may legitimately outlive the primary.
					if (date(day) < date(cutoff)) continue;
					files.set(path, Math.max(files.get(path) ?? 0, time));
				}
				cursor = page.truncated ? page.cursor : undefined;
			} while (cursor);
		}
	}
	const [path] = [...files].sort((a, b) => b[1] - a[1])[0] ?? [];
	if (!path) throw Error("missing-or-overdue");
	async function inspect(bucket: Bucket, label: string, path: string) {
		const file = await bucket.head(path);
		if (!file) throw Error(`${label}-missing`);
		if (!file.version || !validArchiveSize(file.size))
			throw Error(`${label}-invalid`);
		const proof = await bucket.get(`${path}.verified`);
		if (!proof || proof.size > 2048) throw Error(`${label}-unverified`);
		const marker = await proof.json<{
			path: string;
			created: string;
			verified: string;
			bytes: number;
			objectVersion?: string;
		}>();
		const start = Date.parse(marker.created),
			end = Date.parse(marker.verified);
		if (
			marker.path !== path ||
			marker.bytes !== file.size ||
			(marker.objectVersion !== undefined &&
				marker.objectVersion !== file.version) ||
			!Number.isFinite(start) ||
			!Number.isFinite(end) ||
			start > end ||
			end > now ||
			!path.startsWith(`${source}/${date(start)}/`)
		)
			throw Error(`${label}-invalid`);
		if (label !== "retained" && start < cutoff) throw Error("overdue");
		return { created: marker.created, bytes: file.size, version: file.version };
	}
	const primary = await inspect(env.ARCHIVE, "primary", path);
	const replica = await inspect(env.REPLICA, "replica", path);
	// Separate bindings can still point to one bucket and the same object.
	if (primary.version === replica.version) throw Error("replica-duplicate");
	if (primary.created !== replica.created || primary.bytes !== replica.bytes)
		throw Error("replica-mismatch");
	if (retained.size !== days) throw Error("retention-gap");
	for (const entry of retained.values()) {
		if (entry.path !== path) await inspect(env.REPLICA, "retained", entry.path);
	}
	// The encrypted envelope adds a 12-byte IV and 16-byte authentication tag.
	return {
		created: primary.created,
		bytes: primary.bytes,
		nearLimit: primary.bytes - envelopeBytes >= maxBytes * 0.75,
	};
}
export default {
	async scheduled(_event: ScheduledController, env: Env) {
		try {
			const result = await checkArchives(env);
			if (
				env.HEARTBEATS &&
				!(await env.HEARTBEATS.put(heartbeatPath(env.FACTORY_SOURCE), "ok"))
			)
				throw Error("heartbeat write failed");
			if (result.nearLimit)
				console.warn("Factory snapshot capacity warning", result.bytes);
			console.info("Factory backup check passed", result.created);
		} catch (e) {
			const reason =
				e instanceof Error &&
				/^(replica-duplicate|invalid-policy|overdue|retention-gap|missing-or-overdue|(primary|replica|retained)-(missing|unverified|invalid|mismatch))$/.test(
					e.message,
				)
					? e.message
					: "check-failed";
			throw Error(`Factory backup alert ${reason}`);
		}
	},
};
