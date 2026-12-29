import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { local } from "./local";

const url = "/api/demo/bakery";
const app = local();
function request(role: string, path = url, body?: unknown) {
	return app.request(path, {
		headers: { Authorization: role },
		...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
	});
}
const data = {
	id: crypto.randomUUID(),
	command: {
		action: "receive",
		lot: "A",
		supplier: "farm",
		qty: 5000,
		cents: 200,
		expiry: "2099-02-01",
	},
};
test("authentication, foreign tenant and inaccessible branch", async () => {
	assert.equal((await request("")).status, 401);
	for (const path of ["/api/other/bakery", "/api/demo/private"]) {
		for (const body of [undefined, data])
			assert.equal((await request("owner", path, body)).status, 403);
	}
	assert.equal((await request("sales", url, data)).status, 403);
	assert.equal(
		(await request("store", url, { ...data, role: "owner" })).status,
		400,
	);
});
test("retries, redaction and stock isolation", async () => {
	for (let i = 0; i < 2; i++)
		assert.equal((await request("store", url, data)).status, 200);
	const read = async (role: string, path?: string) =>
		(await (await request(role, path)).json()) as StateView;
	type StateView = { lots: unknown[]; events?: unknown[]; totals?: unknown };
	assert.equal((await read("owner")).events?.length, 1);
	const sales = await read("sales");
	assert.equal(sales.lots.length, 1);
	assert(!sales.events && !sales.totals);
	assert.equal((await read("other", "/api/other/bakery")).lots.length, 0);
	assert.equal((await read("owner", "/api/demo/mill")).lots.length, 0);
});
test("concurrent sales cannot consume the same remaining bread", async () => {
	const db = local();
	const write = (command: object) =>
		db.request(url, {
			method: "POST",
			headers: { Authorization: "owner" },
			body: JSON.stringify({ id: crypto.randomUUID(), command }),
		});
	for (const command of [
		data.command,
		{ action: "release", lot: "A", record: "checked" },
		{
			action: "make",
			source: "A",
			lot: "B",
			used: 3000,
			qty: 10000,
			expiry: "2099-01-01",
		},
		{ action: "release", lot: "B", record: "checked" },
	])
		assert.equal((await write(command)).status, 200);
	const sale = {
		action: "sell",
		lot: "B",
		customer: "shop",
		qty: 8000,
		cents: 1000,
	};
	const results = await Promise.all([write(sale), write(sale)]);
	assert.equal(results.filter((r) => r.ok).length, 1);
	assert.equal((await write(sale)).status, 422);
});
test("subscription reports do not alter operating cash and cannot reuse a reference", async () => {
	const db = local();
	const write = (command: object) =>
		db.request(url, {
			method: "POST",
			headers: { Authorization: "owner" },
			body: JSON.stringify({ id: crypto.randomUUID(), command }),
		});
	const report = {
		action: "payment",
		reference: "T01",
		method: "telebirr",
		cents: 50000,
	};
	assert.equal((await write(report)).status, 200);
	assert.equal((await write(report)).status, 422);
	assert.equal(
		(await write({ action: "expense", note: "transport", cents: 400 })).status,
		200,
	);
	const res = await db.request(url, { headers: { Authorization: "owner" } });
	assert.deepEqual(((await res.json()) as { totals: unknown }).totals, {
		sales: 0,
		costs: 400,
		net: -400,
	});
});

test("an old role cannot replay a command after a role change even with overlapping grants", async () => {
	const db = local();
	const headers = { Authorization: "owner", "X-Factory-Role": "store" };
	for (const options of [
		{ headers },
		{ headers, method: "POST", body: JSON.stringify(data) },
	]) {
		assert.equal((await db.request(url, options)).status, 403);
	}
	const response = await db.request(url, {
		headers: { Authorization: "owner", "X-Factory-Role": "owner" },
	});
	assert.equal(
		((await response.json()) as { events: unknown[] }).events.length,
		0,
	);
});

test("paged journals preserve totals, minimize sales data and reject gaps", async () => {
	const db = new DatabaseSync(":memory:");
	try {
		const app = local(db);
		const insert = db.prepare(
			"INSERT INTO journal VALUES ('demo','bakery',?,?,'owner',?,?)",
		);
		for (let i = 1; i <= 401; i++) {
			insert.run(
				i,
				crypto.randomUUID(),
				"2026-01-01T00:00:00Z",
				JSON.stringify({ action: "expense", note: "Fuel", cents: 10 }),
			);
		}
		const post = () =>
			app.request(url, {
				method: "POST",
				headers: { Authorization: "owner" },
				body: JSON.stringify(data),
			});
		assert.equal((await post()).status, 200);
		const read = (role: string) =>
			app.request(url, { headers: { Authorization: role } });
		const owner = (await (await read("owner")).json()) as {
			events: unknown[];
			totals: { costs: number };
			lots: { supplier: string }[];
		};
		assert.equal(owner.events.length, 402);
		assert.equal(owner.totals.costs, 4210);
		assert.equal(owner.lots[0].supplier, "farm");
		const clerk = (await (await read("sales")).json()) as { lots: unknown[] };
		assert.deepEqual(Object.keys(clerk.lots[0] as object).sort(), [
			"expiry",
			"item",
			"lot",
			"qty",
			"raw",
			"status",
			"unit",
		]);
		db.exec("DELETE FROM journal WHERE seq=201");
		assert.equal((await read("owner")).status, 503);
		assert.equal((await post()).status, 503);
	} finally {
		db.close();
	}
});

test("mill shift limits receipt copies to the latest 20 personal confirmed sales", async () => {
	const db = new DatabaseSync(":memory:");
	const mill = local(db);
	db.exec("INSERT INTO members VALUES ('second','demo','mill','sales')");
	const path = "/api/demo/mill";
	async function post(role: string, command: unknown) {
		const id = crypto.randomUUID();
		const body = JSON.stringify({ id, command });
		const send = () =>
			mill.request(path, {
				method: "POST",
				headers: { Authorization: role },
				body,
			});
		assert.equal((await send()).status, 200);
		if (role === "sales") assert.equal((await send()).status, 200);
		return id;
	}
	const expiry = "2099-02-01";
	await post("store", {
		action: "receive",
		lot: "W",
		qty: 100000,
		cents: 987654,
		supplier: "Private farm",
		expiry,
	});
	const release = (lot: string) =>
		post("quality", { action: "release", lot, record: "ok" });
	await release("W");
	await post("operator", {
		action: "make",
		source: "W",
		used: 100000,
		qty: 75000,
		bran: 20000,
		lot: "F",
		expiry,
	});
	await release("F");
	await release("F-B");
	await post("owner", {
		action: "pack",
		product: "flour",
		packName: "Bag",
		size: 3000,
	});
	const sale = {
		action: "sell",
		lot: "F",
		qty: 3000,
		packName: "Bag",
		packs: 1,
		cents: 300,
	};
	const ids = [];
	for (let i = 0; i < 21; i++)
		ids.push(await post("sales", { ...sale, customer: "Demo-" + i }));
	await post("second", {
		action: "sell",
		lot: "F-B",
		qty: 1000,
		cents: 50,
		customer: "Other buyer",
	});
	async function read(role: string, route = path) {
		const response = await mill.request(route, {
			headers: { Authorization: role },
		});
		assert.equal(response.status, 200);
		return (await response.json()) as {
			ownSales?: { id: string }[];
			events?: unknown[];
			totals?: unknown;
			lots: { lot: string; qty: number }[];
		};
	}
	const clerk = await read("sales");
	assert.deepEqual(
		clerk.ownSales?.map((e) => e.id),
		ids.slice(1),
	);
	assert.equal(clerk.lots.find((l) => l.lot === "F")?.qty, 12000);
	assert(!clerk.events && !clerk.totals);
	assert.doesNotMatch(JSON.stringify(clerk), /Other buyer|Private farm|987654/);
	assert.equal((await read("second")).ownSales?.length, 1);
	for (const role of ["owner", "store", "quality", "operator"])
		assert.equal((await read(role)).ownSales, undefined);
	assert.equal((await read("sales", "/api/demo/bakery")).ownSales, undefined);
	db.close();
});

test("mill close checks cutoff stock on the server, preserves journal and supports retries",async()=>{
 const db=new DatabaseSync(":memory:");
 const mill=local(db);
 const send=(command:object,id=crypto.randomUUID(),role="owner")=>mill.request("/api/demo/mill",{
  method:"POST",headers:{Authorization:role},body:JSON.stringify({id,command})
 });
 const expiry="2099-02-01";
 for(const command of [
  {action:"receive",lot:"W",qty:100000,cents:10000,supplier:"Demo",expiry},
  {action:"release",lot:"W",record:"ok"},
  {action:"make",source:"W",lot:"F",used:100000,qty:75000,bran:20000,expiry},
  {action:"release",lot:"F",record:"ok"},
  {action:"sell",lot:"F",qty:3000,cents:400,customer:"Demo"}
 ]){
  const response=await send(command);
  assert.equal(response.status,200,await response.text());
 }
 // Simulate historical device dates in isolated SQLite only.
 db.exec("UPDATE journal SET time=CASE WHEN seq=5 THEN '2025-01-30T10:00:00Z' ELSE '2025-02-01T10:00:00Z' END WHERE tenant='demo' AND branch='mill'");
 const jan={action:"closePeriod",through:"2025-01-31",entries:5};
 const refused=await send(jan);
 assert.equal(refused.status,422);
 assert.deepEqual(await refused.json(),{error:"closeMismatch"});
 const feb={...jan,through:"2025-02-28"};
 assert.equal((await send(feb,crypto.randomUUID(),"sales")).status,403);
 const skipped=await send(feb);
 assert.equal(skipped.status,422);
 assert.deepEqual(await skipped.json(),{error:"earlierPeriod"});
 assert.equal(db.prepare("SELECT count(*) AS n FROM journal WHERE tenant='demo' AND branch='mill'").get()?.n,5);
 // Use a consistent synthetic February fixture for the successful retry.
 db.exec("UPDATE journal SET time='2025-02-02T10:00:00Z' WHERE tenant='demo' AND branch='mill' AND seq=5");
 const id=crypto.randomUUID();
 assert.equal((await send(feb,id)).status,200);
 assert.equal((await send(feb,id)).status,200);
 assert.equal(db.prepare("SELECT count(*) AS n FROM journal WHERE tenant='demo' AND branch='mill'").get()?.n,6);
 db.close();
});

test("mill report grants bind to current invitation, branch and revision",async()=>{
 const db=new DatabaseSync(":memory:");
 const mill=local(db);
 const path="/api/demo/mill";
 const invite=()=>{
  const id=crypto.randomUUID();
  db.prepare("INSERT INTO invitations VALUES (?,'demo','mill','reader@example.org','sales',0,'reader')").run(id);
  return id;
 };
 db.exec("INSERT INTO members VALUES ('reader','demo','mill','sales'),('reader','other','bakery','sales')");
 const invitation=invite();
 const get=(role:string,query="2025-01",base=path)=>mill.request(base+"?finance="+query,{headers:{Authorization:role}});
 function post(command:unknown,role="owner",id=crypto.randomUUID()){
  return mill.request(path,{method:"POST",headers:{Authorization:role},body:JSON.stringify({id,command})});
 }
 const grant={action:"financeAccess",invitation,enabled:true,previous:null};
 assert.equal((await get("reader")).status,403);
 assert.equal((await get("reader","team")).status,403);
 assert.equal((await post(grant,"reader")).status,403);
 assert.equal((await post({...grant,invitation:crypto.randomUUID()})).status,403);
 assert.equal((await post({action:"openingFunds",funds:"bank",cents:7000,note:"private note"})).status,200);
 const id=crypto.randomUUID();
 assert.equal((await post(grant,"owner",id)).status,200);
 assert.equal((await post(grant,"owner",id)).status,200);
 assert.equal((await post(grant)).status,422);
 assert.equal((await get("sales")).status,403);
 assert.equal((await get("reader","2025-01","/api/other/bakery")).status,403);
 assert.equal((await get("reader","2025-13")).status,400);
 const response=await get("reader");
 assert.equal(response.status,200);
 assert.match(response.headers.get("Cache-Control")??"",/no-store/);
 const body=await response.text();
 const totals=JSON.parse(body);
 assert.equal(totals.assets,7000);
 assert.deepEqual([totals.operatingCash,totals.investing,totals.financing,totals.netCash],[0,0,0,0]);
 assert.equal(totals.flow.opening+totals.netCash,totals.flow.closing);
 assert.doesNotMatch(body,/private note|reader@example|events|rows|attachment|actor|invitation/);
 assert.equal((await post({action:"closePeriod",entries:2,through:"2025-01-31"},"reader")).status,403);
 assert.equal((await post({...grant,enabled:false,previous:id})).status,200);
 assert.equal((await get("reader")).status,403);
 assert.equal((await post(grant)).status,422);
 db.close();
});
