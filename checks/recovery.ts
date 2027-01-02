import { closeSync, openSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { recover } from "../src/backup";
import { summary } from "../src/domain";
export async function restoreCopy(
	input: Uint8Array<ArrayBuffer>,
	password: string,
	destination: string,
) {
	const { doc, state } = await recover(input, password);
	closeSync(openSync(destination, "wx", 0o600));
	const db = new DatabaseSync(destination);
	try {
		db.exec("BEGIN");
		db.exec(
			readFileSync(
				new URL("../migrations/0001_factory.sql", import.meta.url),
				"utf8",
			),
		);
		db.prepare("INSERT INTO sites VALUES(?,?,?)").run(
			doc.tenant,
			doc.branch,
			doc.industry,
		);
		const insert = db.prepare("INSERT INTO journal VALUES(?,?,?,?,?,?,?)");
		for (const [i, event] of doc.events.entries()) {
			insert.run(
				doc.tenant,
				doc.branch,
				i + 1,
				event.id,
				event.actor,
				event.time,
				JSON.stringify(event.command),
			);
		}
		const integrity = db.prepare("PRAGMA integrity_check").get();
		if (
			integrity?.integrity_check !== "ok" ||
			db.prepare("PRAGMA foreign_key_check").all().length
		)
			throw Error("Invalid copy");
		db.exec("COMMIT");
		return {
			created: doc.created,
			tenant: doc.tenant,
			branch: doc.branch,
			events: doc.events.length,
			lots: state.lots.length,
			totals: summary(state),
		};
	} finally {
		db.close();
	}
}
