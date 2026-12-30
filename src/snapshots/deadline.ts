// The 00:15 UTC writer has until the 01:30 UTC monitor run. Use UTC
// arithmetic for both the Worker and off-account retention checks.
export function requiredArchiveDay(now: number, daysAgo = 0) {
	if (!Number.isFinite(now) || !Number.isSafeInteger(daysAgo) || daysAgo < 0)
		throw Error("Invalid clock");
	return new Date(now - 90 * 60000 - daysAgo * 86400000).toISOString().slice(0, 10);
}
