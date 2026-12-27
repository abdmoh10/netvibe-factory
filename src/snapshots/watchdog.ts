// A separate schedule checks the storage service's upload time, not a client clock.
type Env = {
	HEARTBEATS: Pick<R2Bucket, "get">;
	FACTORY_SOURCE: string;
	MAX_CHECK_MINUTES: string;
};
export function heartbeatPath(source: string) {
	if (!/^netvibe-factory-[a-z0-9-]+$/.test(source))
		throw Error("Invalid heartbeat source");
	return `${source}/monitor-ok`;
}
export async function checkHeartbeat(env: Env, now = Date.now()) {
	const minutes = Number(env.MAX_CHECK_MINUTES);
	if (!Number.isInteger(minutes) || minutes < 1 || minutes > 10080)
		throw Error("Invalid check interval");
	const latest = await env.HEARTBEATS.get(heartbeatPath(env.FACTORY_SOURCE));
	if (!latest) throw Error("Missing successful backup check");
	if (latest.size !== 2) {
		await latest.body.cancel();
		throw Error("Invalid backup heartbeat");
	}
	if ((await latest.text()) !== "ok") throw Error("Invalid backup heartbeat");
	const age = now - latest.uploaded.getTime();
	if (!Number.isFinite(age) || age < 0 || age > minutes * 60000)
		throw Error("Overdue backup check");
}
export default {
	async scheduled(_event: ScheduledController, env: Env) {
		try {
			await checkHeartbeat(env);
		} catch {
			throw Error("Factory backup monitor heartbeat unavailable or overdue");
		}
	},
};
