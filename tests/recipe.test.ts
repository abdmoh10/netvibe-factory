import assert from "node:assert/strict";
import test from "node:test";
import { apply, type Command, type State, scale } from "../src/domain";
import { local } from "./local";

const recipe = {
	action: "recipe" as const,
	name: "Small roll",
	loaves: 10,
	flour: 500,
	yeast: 15,
};
test("only bakery owner can save a recipe and only branch production staff and owner see it", async () => {
	const db = local();
	const call = (role: string, branch: string, write = false) =>
		db.request(`/api/demo/${branch}`, {
			headers: { Authorization: role },
			...(write
				? {
						method: "POST",
						body: JSON.stringify({ command: recipe, id: crypto.randomUUID() }),
					}
				: {}),
		});
	assert.equal((await call("operator", "bakery", true)).status, 403);
	assert.equal((await call("owner", "dairy", true)).status, 422);
	assert.equal((await call("owner", "bakery", true)).status, 200);
	assert.equal((await call("owner", "bakery", true)).status, 422);
	for (const role of ["owner", "operator", "sales", "quality", "store"]) {
		const result = (await (await call(role, "bakery")).json()) as {
			presets?: unknown[];
		};
		assert.deepEqual(
			result.presets,
			["owner", "operator"].includes(role) ? [recipe] : undefined,
		);
	}
	assert(!(await (await call("owner", "mill")).text()).includes(recipe.name));
});
test("scale upward to whole grams, reject changed amounts and shortages before consuming", () => {
	const state: State = { events: [], lots: [] };
	const run = (command: Command) =>
		apply(
			{ industry: "bakery", tenant: "a", branch: "one", role: "owner" },
			state,
			{ command, id: crypto.randomUUID(), actor: "a", time: "2026-01-01" },
		);
	run(recipe);
	const expiry = "2027-01-01";
	for (const ingredient of ["flour", "yeast"] as const) {
		run({
			action: "receive",
			ingredient,
			lot: ingredient,
			supplier: "farm",
			qty: ingredient === "flour" ? 1000 : 10,
			cents: 500,
			expiry,
		});
		run({ action: "release", lot: ingredient, record: "checked" });
	}
	assert.deepEqual(scale(recipe, 5), [
		{ item: "flour", used: 250 },
		{ item: "yeast", used: 8 },
	]);
	const make = {
		action: "make" as const,
		lot: "B",
		preset: recipe.name,
		qty: 5000,
		source: "flour",
		used: 250,
		extras: [{ source: "yeast", used: 8 }],
		expiry,
	};
	assert.throws(() => run({ ...make, used: 249 }));
	assert.throws(() => run({ ...make, extras: [] }));
	run(make);
	assert.throws(() => run({ ...make, lot: "C" }));
	assert.equal(state.lots[0].qty, 750);
	assert.equal(state.lots[1].qty, 2);
});
