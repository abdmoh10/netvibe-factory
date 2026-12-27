import { maxBytes } from "./format";
import { heartbeatPath } from "./watchdog";

// Read-only monitor. No encryption key, database or network notification required.
type Bucket = Pick<R2Bucket, "list" | "get" | "head">;
type Env = {
	HEARTBEATS?: Pick<R2Bucket, "put">;
	ARCHIVE: Bucket;
	REPLICA: Bucket;
	FACTORY_SOURCE: string;
	MAX_AGE_HOURS: string;
};

export async function checkArchives(env: Env, now = Date.now()) {
	const hours = Number(env.MAX_AGE_HOURS);
	const source = env.FACTORY_SOURCE;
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
	for (const bucket of [env.ARCHIVE, env.REPLICA]) {
		// Include the UTC day that contains the oldest acceptable snapshot.
		for (let day = now; date(day) >= date(cutoff); day -= 86400000) {
			const prefix = `${source}/${date(day)}/`;
			let cursor: string | undefined;
			do {
				const page: R2Objects = await bucket.list({ prefix, cursor });
				for (const obj of page.objects) {
					const path = obj.key.endsWith(".nvfs.verified")
						? obj.key.slice(0, -9)
						: obj.key;
					if (!path.endsWith(".nvfs")) continue;
					files.set(
						path,
						Math.max(files.get(path) ?? 0, obj.uploaded.getTime()),
					);
				}
				cursor = page.truncated ? page.cursor : undefined;
			} while (cursor);
		}
	}
	const [path] = [...files].sort((a, b) => b[1] - a[1])[0] ?? [];
	if (!path) throw Error("missing-or-overdue");
	async function inspect(bucket: Bucket, label: string) {
		const file = await bucket.head(path);
		if (!file) throw Error(label + "-missing");
		const proof = await bucket.get(path + ".verified");
		if (!proof || proof.size > 2048) throw Error(label + "-unverified");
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
			file.size <= 0 ||
			!Number.isFinite(start) ||
			!Number.isFinite(end) ||
			start > end ||
			end > now ||
			!path.startsWith(source + "/" + date(start) + "/")
		)
			throw Error(label + "-invalid");
		if (start < cutoff) throw Error("overdue");
		return { created: marker.created, bytes: file.size };
	}
	const primary = await inspect(env.ARCHIVE, "primary");
	const replica = await inspect(env.REPLICA, "replica");
	if (primary.created !== replica.created || primary.bytes !== replica.bytes)
		throw Error("replica-mismatch");
	// The encrypted envelope adds a 12-byte IV and 16-byte authentication tag.
	return { ...primary, nearLimit: primary.bytes - 28 >= maxBytes * 0.75 };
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
				/^(invalid-policy|overdue|missing-or-overdue|(primary|replica)-(missing|unverified|invalid|mismatch))$/.test(
					e.message,
				)
					? e.message
					: "check-failed";
			throw Error("Factory backup alert " + reason);
		}
	},
};
