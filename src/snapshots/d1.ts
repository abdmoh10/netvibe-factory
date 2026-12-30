import type { Destination } from "./worker";

const chunkSize = 512 * 1024;
const maximum = 8 * 1024 * 1024 + 28;

// Only install this schema on a dedicated archive, never the application DB.
export const archiveSchema = `CREATE TABLE factory_archive(
 path TEXT NOT NULL, part INTEGER NOT NULL, parts INTEGER NOT NULL,
 data BLOB NOT NULL, PRIMARY KEY(path,part),
 CHECK(parts BETWEEN 1 AND 17 AND part>=0 AND part<parts),
 CHECK(length(data) BETWEEN 1 AND 524288)
) WITHOUT ROWID;`;

export function d1Archive(db: D1Database): Destination {
	return {
		async write(path, data) {
			if (!data.length || data.length > maximum) throw Error("Invalid archive size");
			const count = Math.ceil(data.length / chunkSize);
			const inserts = Array.from({ length: count }, (_, part) =>
				db.prepare("INSERT INTO factory_archive(path,part,parts,data) VALUES (?,?,?,?)")
					.bind(path, part, count, data.slice(part * chunkSize, (part + 1) * chunkSize).buffer),
			);
			const results = await db.batch(inserts);
			if (results.length !== count || results.some(r => !r.success || r.meta.changes !== 1))
				throw Error("Incomplete archive write");
		},
		async read(path) {
			// Read individual blobs without expanding the entire archive into JSON numbers.
			const pieces: Uint8Array[] = [];
			let total = 0;
			let count = 1;
			for (let part = 0; part < count; part++) {
				const row = await db.prepare(`SELECT parts,data FROM factory_archive
					WHERE path=?1 AND part=?2 AND
					(part<>0 OR parts=(SELECT count(*) FROM factory_archive WHERE path=?1))`)
					.bind(path, part).first<{ parts: number; data: number[] | ArrayBuffer }>();
				if (!row || !Number.isInteger(row.parts) || row.parts < 1 || row.parts > 17 ||
					(part > 0 && row.parts !== count)) throw Error("Missing archive part");
				count = row.parts;
				const bytes = new Uint8Array(row.data);
				total += bytes.length;
				if (!bytes.length || bytes.length > chunkSize || total > maximum ||
					(part < count - 1 && bytes.length !== chunkSize)) throw Error("Invalid archive part");
				pieces.push(bytes);
			}
			const data = new Uint8Array(total);
			let offset = 0;
			for (const piece of pieces) {
				data.set(piece, offset);
				offset += piece.length;
			}
			return data;
		},
	};
}
