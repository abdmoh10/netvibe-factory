import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { migrate, recoverServer } from "../checks/serverRecovery";
import {
	loadKey,
	type Row,
	type Snapshot,
	seal,
	tables,
} from "../src/snapshots/format";
import {
	type Destination,
	queries,
	runSnapshot,
} from "../src/snapshots/worker";

function fixture() {
	const db = new DatabaseSync(":memory:");
	migrate(db);
	db.exec(`INSERT INTO workplaces VALUES ('a','main','Example A','East','alice','bakery'),('b','main','Example B','North','bob','dairy');
INSERT INTO invitations VALUES('inv','a','main','test@example.org','sales',2000000000000,NULL);
UPDATE invitations SET accepted='employee' WHERE id='inv';
INSERT INTO reviewers VALUES('tester');
INSERT INTO offers VALUES ('one','sample',1,10000,1);
INSERT INTO transfers(id,tenant,owner,plan,months,cents,method,reference,submitted) VALUES('t','a','alice','sample',1,10000,'bank','private-reference','2026-01-01');`);
	db.prepare(
		"INSERT INTO journal VALUES('a','main',1,?,'alice','2026-01-01T00:00:00.000Z',?)",
	).run(
		crypto.randomUUID(),
		JSON.stringify({ action: "expense", cents: 500, note: "test item" }),
	);
	const batch = async () => queries.map((q) => db.prepare(q).all() as Row[]);
	const bucket = new Map<string, Uint8Array<ArrayBuffer>>();
	const archive: Destination = {
		async write(path, data) {
			assert(!bucket.has(path));
			bucket.set(path, data.slice());
		},
		async read(path) {
			const v = bucket.get(path);
			assert(v);
			return v.slice();
		},
	};
	const secret = randomBytes(32).toString("hex");
	return { db, batch, bucket, archive, secret, source: "netvibe-factory-test" };
}
test("full snapshot restores all tables, preserves roles and reinstates triggers", async (t) => {
	const { db, batch, bucket, archive, secret, source } = fixture();
	const dir = mkdtempSync(join(tmpdir(), "factory-drill-"));
	t.after(() => {
		db.close();
		rmSync(dir, { force: true, recursive: true });
	});
	const first = await runSnapshot(batch, archive, source, secret);
	assert(bucket.has(`${first.path}.verified`));
	const file = await archive.read(first.path);
	assert(!new TextDecoder().decode(file).includes("private-reference"));
	const other = await runSnapshot(batch, archive, source, secret);
	assert.notEqual(other.path, first.path);
	assert.equal(bucket.size, 4);
	const path = join(dir, "restore.sqlite");
	await assert.rejects(
		recoverServer(file, secret, "netvibe-factory-other", path),
	);
	await assert.rejects(
		recoverServer(file, randomBytes(32).toString("hex"), source, path),
	);
	assert(!existsSync(path));
	const result = await recoverServer(file, secret, source, path);
	assert.equal(result.sites, 2);
	assert.equal(result.events, 1);
	await assert.rejects(recoverServer(file, secret, source, path), /EEXIST/);
	const restored = new DatabaseSync(path);
	t.after(() => restored.close());
	for (const table of tables) {
		const sql = `SELECT * FROM ${table} ORDER BY rowid`;
		assert.deepEqual(restored.prepare(sql).all(), db.prepare(sql).all());
	}
	restored.exec(
		"DELETE FROM invitations WHERE id='inv'; INSERT INTO workplaces VALUES ('a','two','Example A','West','alice','bakery')",
	);
	assert.equal(
		restored.prepare("SELECT * FROM members WHERE uid='employee'").all().length,
		0,
	);
	assert.equal(
		restored.prepare("SELECT role FROM members WHERE branch='two'").get()?.role,
		"owner",
	);
});
test("failed writes, corrupt reads, missing configuration and schema drift never publish success", async (t) => {
	const { db, batch, archive, bucket, secret, source } = fixture();
	t.after(() => db.close());
	await assert.rejects(runSnapshot(batch, archive, source, ""));
	await assert.rejects(
		runSnapshot(
			batch,
			{
				...archive,
				async write() {
					throw Error("destination down");
				},
			},
			source,
			secret,
		),
	);
	await assert.rejects(
		runSnapshot(
			batch,
			{
				...archive,
				async read(path) {
					const v = await archive.read(path);
					v[22] ^= 1;
					return v;
				},
			},
			source,
			secret,
		),
	);
	db.exec("CREATE TABLE unexpected (id TEXT)");
	await assert.rejects(runSnapshot(batch, archive, source, secret));
	db.exec("DROP TABLE unexpected; DROP TABLE reviewers");
	await assert.rejects(runSnapshot(batch, archive, source, secret));
	assert.equal(
		[...bucket.keys()].filter((k) => k.endsWith(".verified")).length,
		0,
	);
});
test("a journal gap blocks isolated recovery and leaves no output", async (t) => {
	const { db, batch, archive, secret, source } = fixture();
	const dir = mkdtempSync(join(tmpdir(), "factory-gap-"));
	t.after(() => {
		db.close();
		rmSync(dir, { force: true, recursive: true });
	});
	db.exec("UPDATE journal SET seq=3");
	await assert.rejects(
		runSnapshot(batch, archive, source, secret),
		/sequence gap/,
	);
	const snapshot = await rawCopy(db, source, secret);
	const path = join(dir, "bad.sqlite");
	await assert.rejects(
		recoverServer(snapshot, secret, source, path),
		/sequence gap/,
	);
	assert(!existsSync(path));
});
async function rawCopy(db: DatabaseSync, source: string, secret: string) {
	const rows = Object.fromEntries(
		tables.map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all()]),
	) as Snapshot["rows"];
	return seal(
		{ version: 1, source, created: new Date().toISOString(), rows },
		await loadKey(secret),
	);
}
test("added columns block incompatible snapshots even when a table is empty", async (t) => {
	const { db, batch, archive, bucket, secret, source } = fixture();
	t.after(() => db.close());
	db.exec("DELETE FROM transfers; ALTER TABLE transfers ADD COLUMN extra TEXT");
	await assert.rejects(runSnapshot(batch, archive, source, secret), /columns/);
	assert.equal(bucket.size, 0);
});

test("corrupt replica fails the job without losing the verified primary", async () => {
	const { batch, archive, secret, source, bucket, db } = fixture();
	try {
		const writes: string[] = [];
		await assert.rejects(
			runSnapshot(batch, archive, source, secret, {
				async write(name) {
					writes.push(name);
				},
				async read() {
					return new Uint8Array([1, 2, 3]);
				},
			}),
		);
		assert.equal(writes.length, 1);
		assert(writes[0].endsWith(".nvfs"));
		assert(bucket.has(`${writes[0]}.verified`));
	} finally {
		db.close();
	}
});

test("damaged primary falls back only to the requested recovery point", async (t) => {
	const { batch, archive, secret, source, db } = fixture();
	const dir = mkdtempSync(join(tmpdir(), "factory-copies-"));
	t.after(() => {
		db.close();
		rmSync(dir, { recursive: true, force: true });
	});
	const { recoverCopies } = await import("../checks/serverRecovery");
	const marker = await runSnapshot(batch, archive, source, secret);
	const clean = await archive.read(marker.path);
	const broken = clean.slice();
	broken[broken.length - 1] ^= 1;
	const path = join(dir, "copy.sqlite");
	const restore = (time: string) =>
		recoverCopies(
			source,
			secret,
			time,
			path,
			() => broken,
			() => clean,
		);
	await assert.rejects(restore("2000-01-01T00:00:00.000Z"), /Neither copy/);
	assert(!existsSync(path));
	const result = await restore(marker.created);
	assert.equal(result.copy, "replica");
	assert.equal(result.events, 1);
	let retried = false;
	await assert.rejects(
		recoverCopies(
			source,
			secret,
			marker.created,
			path,
			() => clean,
			() => {
				retried = true;
				return clean;
			},
		),
		/EEXIST/,
	);
	assert.equal(retried, false);
});

test("full server restore preserves the original report bytes", async (t) => {
	const { db, batch, archive, secret, source } = fixture();
	const dir = mkdtempSync(join(tmpdir(), "factory-reports-"));
	t.after(() => {
		db.close();
		rmSync(dir, { recursive: true, force: true });
	});
	const attachment = {
		type: "jpg",
		data: btoa("\xff\xd8\xffsynthetic\xff\xd9"),
	};
	const payload = JSON.stringify({
		action: "archive",
		kind: "pastReport",
		documentRef: "sample",
		recordDate: "2025-01-01",
		details: "Sample",
		attachment,
	});
	db.prepare(
		"INSERT INTO journal VALUES('a','main',2,?,'alice','2026-01-01T00:00:00.000Z',?)",
	).run(crypto.randomUUID(), payload);
	const marker = await runSnapshot(batch, archive, source, secret);
	const path = join(dir, "report.sqlite");
	await recoverServer(await archive.read(marker.path), secret, source, path);
	const copy = new DatabaseSync(path, { readOnly: true });
	try {
		assert.equal(
			copy
				.prepare("SELECT payload FROM journal WHERE tenant='a' AND seq=2")
				.get()?.payload,
			payload,
		);
	} finally {
		copy.close();
	}
});
