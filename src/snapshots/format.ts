// Keep the recovery order stable. Never execute schema text from a backup.
export const tables = [
	"sites",
	"members",
	"workplaces",
	"invitations",
	"journal",
	"reviewers",
	"offers",
	"transfers",
] as const;
export type Row = Record<string, string | number | null>;
export type Snapshot = {
	version: 1;
	created: string;
	source: string;
	rows: Record<(typeof tables)[number], Row[]>;
};
export const maxBytes = 8 * 1024 * 1024;
export const envelopeBytes = 12 + 16; // IV and authentication tag
export function validArchiveSize(bytes: number) {
	return (
		Number.isSafeInteger(bytes) &&
		bytes > envelopeBytes &&
		bytes <= maxBytes + envelopeBytes
	);
}
const prefix = new TextEncoder().encode("NetVibeFactory/server/v1");
export async function loadKey(secret: string) {
	if (!/^[0-9a-f]{64}$/i.test(secret))
		throw Error("Invalid snapshot key configuration");
	const bytes = Uint8Array.from(secret.match(/../g) ?? [], (b) =>
		Number.parseInt(b, 16),
	);
	return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
		"encrypt",
		"decrypt",
	]);
}
export async function seal(data: Snapshot, key: CryptoKey) {
	const plaintext = new TextEncoder().encode(JSON.stringify(data));
	if (plaintext.length > maxBytes) throw Error("Snapshot limit exceeded");
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const encrypted = await crypto.subtle.encrypt(
		{ name: "AES-GCM", iv, additionalData: prefix },
		key,
		plaintext,
	);
	const file = new Uint8Array(iv.length + encrypted.byteLength);
	file.set(iv);
	file.set(new Uint8Array(encrypted), iv.length);
	return file;
}
export async function openSnapshot(
	file: Uint8Array<ArrayBuffer>,
	key: CryptoKey,
	source: string,
) {
	if (!validArchiveSize(file.length)) throw Error("Invalid snapshot length");
	const decrypted = await crypto.subtle.decrypt(
		{ name: "AES-GCM", iv: file.slice(0, 12), additionalData: prefix },
		key,
		file.slice(12),
	);
	const result: Snapshot = JSON.parse(new TextDecoder().decode(decrypted));
	if (
		result.version !== 1 ||
		!source ||
		result.source !== source ||
		new Date(result.created).toISOString() !== result.created ||
		Object.keys(result.rows).length !== tables.length ||
		tables.some((t) => !Array.isArray(result.rows[t]))
	)
		throw Error("Unexpected snapshot format or source");
	return result;
}
