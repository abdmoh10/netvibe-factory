import assert from "node:assert/strict";
import test from "node:test";
import type { Scope } from "../src/access";
import { backup, recover } from "../src/backup";
import type { State } from "../src/domain";
import { local } from "./local";

test("owner-only report originals stay out of ordinary reads and survive encrypted export", async () => {
	const app = local(),
		id = crypto.randomUUID(),
		url = "/api/demo/bakery";
	const file = { type: "pdf", data: btoa(`%PDF-1.4\n${"a".repeat(65000)}`) };
	const command = {
		action: "archive",
		kind: "pastReport",
		documentRef: "2024",
		recordDate: "2024-12-31",
		details: "Sample",
		attachment: file,
	};
	const post = (attachment: object, role = "owner") =>
		app.request(`${url}?upload=report`, {
			method: "POST",
			headers: { Authorization: role },
			body: JSON.stringify({ id, command: { ...command, attachment } }),
		});
	assert.equal((await post(file, "sales")).status, 403);
	assert.equal((await post({ ...file, type: "png" })).status, 400);
	assert.equal(
		(await post({ ...file, data: btoa(`%PDF-${"x".repeat(65536)}`) })).status,
		400,
	);
	assert.equal((await post(file)).status, 200);
	assert.equal((await post(file)).status, 200);
	const get = (suffix: string, role = "owner", base = url) =>
		app.request(base + suffix, { headers: { Authorization: role } });
	const query = `?report=${id}`;
	assert.equal((await get(query, "sales")).status, 403);
	assert.equal((await get("?attachments=full", "store")).status, 403);
	assert.equal((await get(query, "owner", "/api/demo/mill")).status, 404);
	assert.equal((await get(query, "other")).status, 403);
	const brief = await (await get("")).text();
	assert(!brief.includes(file.data));
	assert.equal(JSON.parse(brief).reportTypes[id], "pdf");
	const original = await get(query);
	assert.equal(original.headers.get("cache-control"), "no-store");
	assert.deepEqual(await original.json(), file);
	const full = (await (await get("?attachments=full")).json()) as Scope & State;
	const pass = "test phrase for reports";
	const restored = await recover(await backup(full, full.events, pass), pass);
	assert.deepEqual(
		restored.doc.events.map((e) => e.command),
		[command],
	);
});
