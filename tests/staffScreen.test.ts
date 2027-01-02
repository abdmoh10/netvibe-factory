import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { runInThisContext } from "node:vm";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { DatabaseSync } from "node:sqlite";
import { local } from "./local";
import { api } from "../src/api";
test("owner creates a mill login without sending a password to Factory, clerk signs in by name", async () => {
	const db = new DatabaseSync(":memory:");
	local(db);
	db.exec(
		"INSERT INTO workplaces VALUES ('example','main','Practice','East','founder','mill')",
	);
	const app = api(
		{
			async query(sql, ...args) {
				return db.prepare(sql).all(...args);
			},
		},
		async (auth) => {
			if (auth === "Bearer owner-proof")
				return { uid: "founder", email: "founder@example.org" };
			if (auth === "Bearer clerk-proof")
				return {
					uid: "staff01",
					email: "desk22@staff.netvibefactory.invalid",
					staff: true,
				};
			return "";
		},
	);
	const { window } = new JSDOM('<div id="root"></div>', {
		url: "https://localhost",
	});
	const { document, FormData, localStorage } = window;
	const requests: string[] = [];
	Object.assign(globalThis, {
		window,
		document,
		FormData,
		localStorage,
		fetch: async (path: string, init: RequestInit) => {
			requests.push(String(init.body));
			return app.request(path, init);
		},
	});
	const bundle = await build({
		entryPoints: ["src/main.tsx"],
		bundle: true,
		write: false,
		loader: { ".css": "empty" },
		define: { "import.meta.env": "{}" },
		jsx: "automatic",
		format: "iife",
		plugins: [
			{
				name: "test-identity",
				setup(b) {
					b.onResolve({ filter: /^@firebase\/(app|auth)$/ }, (args) => ({
						path: args.path,
						namespace: "test",
					}));
					b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
						contents: `
 export const getApps=()=>[],getApp=()=>({options:{}}),initializeApp=(_,name)=>({name}),deleteApp=async()=>{},getAuth=()=>({}),setPersistence=async()=>{},initializeAuth=a=>a,browserSessionPersistence={},inMemoryPersistence={};
 let created=false;
 // Owner fixture is verified; staff deliberately has no verified email.
 const identity=id=>({user:{uid:id,emailVerified:id==="owner",getIdToken:async()=>id+"-proof"}});
 export async function createUserWithEmailAndPassword(app,email,password){
 if(!app.name||email!=="desk22@staff.netvibefactory.invalid"||password!=="synthetic staff pass")throw Error();
 created=true;return identity("clerk");
 }
 export async function signInWithEmailAndPassword(_,email,password){
 if(email==="founder@example.org")return identity("owner");
 if(!created||email!=="desk22@staff.netvibefactory.invalid"||password!=="synthetic staff pass")throw Error();
 return identity("clerk");
 }
 export async function signOut(){}
 export async function sendEmailVerification(){throw Error("unexpected verification")}
 `,
					}));
				},
			},
		],
	});
	runInThisContext(bundle.outputFiles[0].text);
	async function button(label: string) {
		for (let n = 0; n < 150; n++) {
			const btn = Array.from(document.querySelectorAll("button")).find(
				(b) => !b.disabled && b.textContent === label,
			);
			if (btn) return btn;
			await new Promise((r) => setTimeout(r, 20));
		}
		throw Error("Missing " + label);
	}
	const fill = (name: string, value: string) => {
		const input = document.querySelector<HTMLInputElement>(
			'[name="' + name + '"]',
		);
		assert(input);
		input.value = value;
	};
	const signin = async (name: string) => {
		const btn = await button("Sign in");
		fill("email", name);
		fill("password", "synthetic staff pass");
		btn.click();
	};
	try {
		await signin("founder@example.org");
		const add = await button("Create staff login");
		fill("username", "Desk22");
		fill("password", "synthetic staff pass");
		fill("role", "sales");
		add.click();
		await button("Remove access");
		assert(requests.some((v) => v.includes("createStaff")));
		assert(!requests.some((v) => v.includes("synthetic staff pass")));
		(await button("Sign out")).click();
		await signin("desk22");
		await button("Record sale");
		assert.doesNotMatch(
			document.body.textContent,
			/Create staff login|Register a factory|Accept invitation/,
		);
		(await button("Sign out")).click();
		await button("Sign in");
	} finally {
		window.close();
		db.close();
	}
});
