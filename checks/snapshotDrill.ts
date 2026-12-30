import { api } from "../src/api";
import { openSnapshot, seal } from "../src/snapshots/format";
import {drillArchive} from "./serverRecovery";
import {loadKey as retentionKey} from "../src/snapshots/format";
import {millScenario} from "../tests/millScenario";
import {balances,type State} from "../src/domain";
import {ledger} from "../src/ledger";
import { archiveSchema, d1Archive } from "../src/snapshots/d1";
import d1Monitor, { verifyPair } from "../src/snapshots/d1Monitor";
// No account, network storage, or production configuration is used by this drill.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Miniflare } from "miniflare";
import monitor, { checkArchives } from "../src/snapshots/monitor";
import { migrate, recoverServer } from "./serverRecovery";

const key = randomBytes(32).toString("hex");
const source = "netvibe-factory-local";
const mf = new Miniflare({
	modules: true,
	scriptPath: "dist-worker/snapshot.js",
	compatibilityDate: "2025-06-01",
	d1Databases: ["DB"],
	r2Buckets: ["ARCHIVE", "REPLICA", "HEARTBEATS"],
	bindings: { FACTORY_SOURCE: source, SNAPSHOT_KEY: key },
});
const dir = mkdtempSync(join(tmpdir(), "factory-worker-"));
try {
	const db = await mf.getD1Database("DB");
	const bucket = await mf.getR2Bucket("ARCHIVE");
	const local = new DatabaseSync(":memory:");
	migrate(local);
	const statements = local
		.prepare(
			"SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY rowid",
		)
		.all();
	local.close();
	await db.batch(statements.map((row) => db.prepare(String(row.sql))));
	await db
		.prepare(
			"INSERT INTO workplaces VALUES ('demo','main','Sample','North','owner','mill')",
		)
		.run();
	const pilot = new Miniflare({
		modules: true,
		scriptPath: "dist-worker/snapshot.js",
		compatibilityDate: "2025-06-01",
		d1Databases: ["DB", "ARCHIVE_DB", "REPLICA_DB"],
		bindings: { FACTORY_SOURCE: source, SNAPSHOT_KEY: key },
	});
	try {
		const app = await pilot.getD1Database("DB");
		await app.batch(statements.map(row => app.prepare(String(row.sql))));
		await app.prepare("INSERT INTO workplaces VALUES ('mill','main','Demo','East','owner','mill')").run();
		const journal:State["events"]=[];
  async function append(actor:string,command:State["events"][number]["command"],date:string){
   const id=crypto.randomUUID();
   const time=date+"T08:00:00Z";
   await app.prepare("INSERT INTO journal (tenant,branch,seq,id,actor,time,payload) VALUES ('mill','main',?,?,?,?,?)")
    .bind(journal.length+1,id,actor,time,JSON.stringify(command)).run();
   journal.push({id,actor,time,command});
   return id;
  }
  // A completed financing cycle before the operating demo leaves bank cash at zero.
  const flow={action:"capitalFlow",funds:"bank",note:"Synthetic"} as const;
  const loanId=await append("owner",{...flow,kind:"borrow",reference:"L1",cents:10000},"2026-09-12");
  const assetId=await append("owner",{...flow,kind:"equipment",reference:"A1",cents:9000,months:3},"2026-09-13");
  await append("owner",{action:"disposeEquipment",funds:"bank",assetId,note:"Synthetic",reference:"D1",cents:9500},"2026-11-14");
  await append("owner",{...flow,kind:"repay",loanId,reference:"R1",cents:10500,interestCents:500},"2026-11-15");
  const {sale,invoice}=await millScenario((actor,command)=>append(actor,command,"2026-12-01"));
  for(const through of ["2026-09-30","2026-10-31","2026-11-30"]){
   await append("owner",{action:"closePeriod",through,entries:journal.length},"2026-12-02");
  }
  const grant = crypto.randomUUID();
  const revoked = crypto.randomUUID();
  for (const [id, uid] of [[grant,"clerk"],[revoked,"former"]] as const) {
   await app.prepare("INSERT INTO invitations VALUES (?,'mill','main',?,'sales',1,NULL)")
    .bind(id,uid+"@staff.netvibefactory.invalid").run();
   await app.prepare("UPDATE invitations SET accepted=? WHERE id=?").bind(uid,id).run();
   await append("owner",{action:"financeAccess",invitation:id,enabled:true,previous:null},"2026-12-03");
  }
  // Revoking membership leaves the old report grant in the immutable journal.
  await app.prepare("DELETE FROM invitations WHERE id=?").bind(revoked).run();
  // Cross both the archive chunk boundary and the owner export page boundary.
  const files = new Map<string,string>();
  for (let i=0;i<13;i++) {
   const data=btoa("%PDF-"+String(i).padStart(2,"0")+"x".repeat(65529));
   const id=await append("owner",{
    action:"archive",kind:"pastReport",recordDate:"2024-01-01",
    documentRef:"P-"+i,details:"Sample",attachment:{type:"pdf",data},
   },"2026-12-04");
   files.set(id,data);
  }
  const scope={tenant:"mill",branch:"main",industry:"mill",role:"owner"} as const;
  const before=ledger(scope,journal,"2026-12-01","2026-12-31");
  assert.equal(before.reconciled,true);
  const primary = await pilot.getD1Database("ARCHIVE_DB");
		const secondary = await pilot.getD1Database("REPLICA_DB");
		for (const dest of [primary, secondary]) await dest.prepare(archiveSchema).run();
		const bindings = { ARCHIVE_DB: primary, REPLICA_DB: secondary, FACTORY_SOURCE: source, SNAPSHOT_KEY: key };
		await assert.rejects(verifyPair(bindings, Date.now()));
		await (await pilot.getWorker()).scheduled();
		await verifyPair(bindings, Date.now());
		// A lexically later ID from an earlier run must not replace the latest pair.
        const earlier = new Date(0).toISOString();
        const oldPath = source+"/"+new Date().toISOString().slice(0,10)+"/zzzz.nvfs";
        await d1Archive(primary).write(oldPath+".verified",new TextEncoder().encode(JSON.stringify({
            created:earlier.slice(0,10)+"T00:00:00.000Z",path:oldPath,
        })));
        await verifyPair({ ...bindings, SNAPSHOT_KEY: { get: async () => key } }, Date.now());
		await assert.rejects(verifyPair({
			...bindings,
			SNAPSHOT_KEY: { get: async () => "invalid" },
		}, Date.now()), /Invalid snapshot key/);
		await assert.rejects(verifyPair(bindings, Date.now() + 37 * 3600000));
        // A shortened first-row declaration must never hide trailing BLOBs.
        const path = await primary.prepare("SELECT path FROM factory_archive WHERE path LIKE '%.nvfs'").first<string>("path");
        assert(path);
        await primary.prepare("UPDATE factory_archive SET parts=1 WHERE path=? AND part=0").bind(path).run();
        await assert.rejects(d1Archive(primary).read(path),/Missing archive part/);
        await primary.prepare("UPDATE factory_archive SET parts=3 WHERE path=? AND part=0").bind(path).run();
        await primary.prepare("DELETE FROM factory_archive WHERE path=? AND part=1").bind(path).run();
        await assert.rejects(d1Archive(primary).read(path),/Missing archive part/);
        await primary.prepare("DELETE FROM factory_archive WHERE path LIKE '%.nvfs'").run();
		await assert.rejects(verifyPair(bindings, Date.now()));
		const name = await secondary.prepare("SELECT path FROM factory_archive WHERE path LIKE '%.nvfs'").first<string>("path");
		assert(name);
		const bytes = await d1Archive(secondary).read(name);
		const metadata = JSON.parse(new TextDecoder().decode(await d1Archive(secondary).read(name+".verified")));
        const exportRows = await secondary.prepare(
            "SELECT path,part,parts,hex(data) AS payload FROM factory_archive WHERE path=? ORDER BY part"
        ).bind(name).all();
        const exported = join(dir,"replica.json");
        const retained = join(dir,"independent.nvfs");
        const retain = (timestamp:string) => spawnSync(process.execPath,
            ["--import","tsx","checks/retainD1.ts",source,timestamp,exported,retained],
            {input:key,encoding:"utf8"});
        const rows=exportRows.results;
        assert.equal(rows.length,3);
        const saveRows=(results:unknown[])=>writeFileSync(exported,JSON.stringify([{success:true,results}]));
        const hex=String(rows[1].payload);
        const changed={...rows[1],payload:(hex[0]==="0"?"1":"0")+hex.slice(1)};
        for(const invalid of [
         [rows[0],rows[2]], [rows[0],rows[0],rows[2]],
         [rows[1],rows[0],rows[2]], [rows[0],changed,rows[2]],
        ]){
         saveRows(invalid);
         const rejected=retain(metadata.created);
         assert.equal(rejected.status,1);
         assert(!existsSync(retained));
        }
        saveRows(rows);
        assert.notEqual(retain(new Date(Date.parse(metadata.created)+1).toISOString()).status,0);
        assert(!existsSync(retained));
        const saved = retain(metadata.created);
        assert.equal(saved.status,0,saved.stderr);
        assert.notEqual(retain(metadata.created).status,0);
        assert.deepEqual(new Uint8Array(readFileSync(retained)),bytes);
        const memory=await drillArchive(new Uint8Array(readFileSync(retained)),await retentionKey(key),source,metadata.created.slice(0,10),Date.now());
        assert.equal(memory.events,journal.length);
        assert.equal(memory.sites,1);
        const fixtureKey = await retentionKey(key);
        const original = await openSnapshot(bytes,fixtureKey,source);
        // Isolated namespace in the temporary stores. Only synthetic empty
        // snapshots are needed to exercise the UTC boundary and marker checks.
        const clockSource="netvibe-factory-deadline";
        const clockEnv={...bindings,FACTORY_SOURCE:clockSource};
        const cutoff=Date.parse("2027-01-01T01:30:00.000Z");
        async function point(created:string,verified:string,folder=created.slice(0,10)) {
         const data=structuredClone(original);
         data.created=created;
         data.source=clockSource;
         for(const rows of Object.values(data.rows)) rows.length=0;
         const file=await seal(data,fixtureKey);
         const path=clockSource+"/"+folder+"/"+crypto.randomUUID()+".nvfs";
         const marker=new TextEncoder().encode(JSON.stringify({created,verified,path,bytes:file.length}));
         return async (store:typeof primary)=>{
          const archive=d1Archive(store);
          await archive.write(path,file);
          await archive.write(path+".verified",marker);
         };
        }
        const yesterday=await point("2026-12-31T00:15:00.000Z","2026-12-31T00:15:01.000Z");
        await yesterday(primary);
        await yesterday(secondary);
        await verifyPair(clockEnv,cutoff-1);
        await assert.rejects(verifyPair(clockEnv,cutoff),/Daily pair missing/);
        const disguised=await point("2026-12-31T00:16:00.000Z","2026-12-31T00:16:01.000Z","2027-01-01");
        await disguised(primary);
        await disguised(secondary);
        await assert.rejects(verifyPair(clockEnv,cutoff),/Daily pair missing/);
        const today=await point("2027-01-01T00:15:00.000Z","2027-01-01T00:15:01.000Z");
        await today(primary);
        await assert.rejects(verifyPair(clockEnv,cutoff),/Archive mismatch/);
        await today(secondary);
        await verifyPair(clockEnv,cutoff);
        const early=await point("2027-01-01T00:16:00.000Z","2027-01-01T00:15:00.000Z");
        await early(primary);
        await assert.rejects(verifyPair(clockEnv,cutoff),/Invalid marker/);
        const future=await point("2027-01-01T00:17:00.000Z","2027-01-01T01:30:00.001Z");
        await future(primary);
        await assert.rejects(verifyPair(clockEnv,cutoff),/Invalid marker/);
        await assert.rejects(d1Monitor.scheduled({} as ScheduledController,{
         ...bindings, FACTORY_SOURCE:"netvibe-factory-absent",
        }),{message:"Factory archive verification failed. Daily pair missing by 01:30 UTC."});
        console.log("Daily D1 deadline, shifted date, mismatched copies and marker chronology passed");
        for (const problem of ["owner","role","branch","orphan","duplicate","extraOwner"]) {
         const snapshot = structuredClone(original);
         const {members,invitations,workplaces} = snapshot.rows;
         const invitation = invitations[0];
         if (problem==="owner") workplaces[0].owner="stranger";
         if (problem==="role") invitation.role="store";
         if (problem==="branch") workplaces[0].branch="other";
         if (problem==="orphan") invitations.length=0;
         if (problem==="duplicate") invitations.push({...invitation,id:crypto.randomUUID(),email:"other@example.invalid"});
         if (problem==="extraOwner") members.push({...members[0],uid:"stranger",role:"owner"});
         const invalid = await seal(snapshot,fixtureKey);
         const destination = join(dir,"invalid-access.sqlite");
         await assert.rejects(recoverServer(invalid,key,source,destination),/Inconsistent recovered access/);
         assert(!existsSync(destination));
        }
        const result = await recoverServer(new Uint8Array(readFileSync(retained)), key, source, join(dir, "d1-recovery.sqlite"),metadata.created);
		assert.equal(result.sites, 1);
  assert.equal(result.events,journal.length);
  // Exercise the actual authorization queries on the disposable recovery only.
  const isolated = new DatabaseSync(join(dir,"d1-recovery.sqlite"));
  try {
   const service = api({
    async query(sql,...args){ return isolated.prepare(sql).all(...args); },
   },async uid=>uid==="owner"?uid:{uid,email:uid+"@staff.netvibefactory.invalid",staff:true});
   const read = (uid:string,query="finance=2026-11",branch="main") =>
    service.request("/api/mill/"+branch+"?"+query,{headers:{Authorization:uid}});
   const full = await read("owner","attachments=full");
   assert.equal(full.status,200);
   const exportedState = await full.json() as State;
   const ordinary = await read("owner","");
   assert.equal(ordinary.status,200);
   const summary = await ordinary.json() as State & {reportTypes:Record<string,string>};
   for(const [id,data] of files){
    const file=exportedState.events.find(event=>event.id===id)?.command;
    assert(file?.action==="archive" && file.attachment?.type==="pdf" && file.attachment.data===data);
    const record=summary.events.find(event=>event.id===id)?.command;
    assert(record?.action==="archive" && !record.attachment);
    assert.equal(summary.reportTypes[id],"pdf");
   }
   const lastId=journal[journal.length-1].id;
   const query="report="+lastId;
   const download=await read("owner",query);
   assert.equal(download.status,200);
   const single=await download.json() as {type:string;data:string};
   assert(single.type==="pdf" && single.data===files.get(lastId));
   for(const uid of ["clerk","former"]) assert.equal((await read(uid,query)).status,403);
   assert.equal((await read("owner",query,"other")).status,403);
   console.log("Recovered multipart private reports, exact owner downloads and staff restrictions passed");
   const team = await read("owner","finance=team");
   assert.equal(team.status,200);
   const roster = await team.json() as {team:{id:string;enabled:boolean}[]};
   assert.deepEqual(roster.team.map(row=>[row.id,row.enabled]),[[grant,true]]);
   const report = await read("clerk");
   assert.equal(report.status,200);
   const totals = await report.json() as Record<string,unknown>;
   assert.deepEqual([totals.result,totals.investing,totals.financing,totals.operatingCash],[3000,9500,-10000,-500]);
   for (const field of ["events","reportTypes","lots","team"]) assert(!Object.hasOwn(totals,field));
   assert.equal((await read("clerk","attachments=full")).status,403);
   assert.equal((await read("clerk","finance=2026-11","other")).status,403);
   assert.equal((await read("former")).status,403);
   isolated.exec("BEGIN");
   try {
    isolated.prepare("DELETE FROM invitations WHERE id=?").run(grant);
    assert.equal((await read("clerk")).status,403);
    assert.equal(isolated.prepare("SELECT count(*) AS n FROM members WHERE uid='clerk'").get()?.n,0);
   } finally { isolated.exec("ROLLBACK"); }
   assert.equal((await read("clerk")).status,200);
   console.log("Recovered owner, scoped staff totals, revoked grants and access consistency passed");
  } finally { isolated.close(); }
  const recovered=new DatabaseSync(join(dir,"d1-recovery.sqlite"),{readOnly:true});
  try{
   const events:State["events"]=recovered.prepare(
    "SELECT id,actor,time,payload FROM journal WHERE tenant=? AND branch=? ORDER BY seq"
   ).all(scope.tenant,scope.branch).map(row=>({
    id:String(row.id),actor:String(row.actor),time:String(row.time),command:JSON.parse(String(row.payload))
   }));
   assert.deepEqual(events,journal);
   const october=ledger(scope,events,"2026-10-01","2026-10-31");
   assert.equal(october.reconciled,true);
   assert.equal(october.movement.assets[0].closing,6000);
   const november=ledger(scope,events,"2026-11-01","2026-11-30");
   assert.equal(november.reconciled,true);
   assert.deepEqual([november.gain,november.result,november.investing,november.financing,november.operatingCash],[3500,3000,9500,-10000,-500]);
   assert.equal(november.flow.closing,20000);
   console.log("Recovered closed mill periods, depreciation, disposal, principal and interest passed");
   const after=ledger(scope,events,"2026-12-01","2026-12-31");
   assert.deepEqual(after,before);
   assert.equal(after.result,2700);
   assert.equal(after.flow.closing,19500);
   assert.equal(after.trial.shop.closing,1200);
   assert.equal(after.trial.goods.closing,6000);
   assert.equal(after.trial.vat.closing,-1200);
   assert.equal(balances(events).get(sale)?.due,2200);
   assert.equal(balances(events).get(invoice)?.due,5000);
   console.log("Recovered mill journal, ledger, VAT, balances and stock match after primary loss");
  }finally{recovered.close();}
		console.log("D1-only scheduled archive, stale-copy detection and replica recovery passed");
	} finally {
		await pilot.dispose();
	}
	const worker = await mf.getWorker();
	await worker.scheduled();
	const objects = await bucket.list();
	assert.equal(objects.objects.length, 2);
	const file = objects.objects.find((o) => o.key.endsWith(".nvfs"));
	assert(file);
	const marker = await bucket.get(`${file.key}.verified`);
	assert(marker);
	assert.equal(JSON.parse(await marker.text()).path, file.key);
	const replica = await mf.getR2Bucket("REPLICA");
	assert(await replica.get(`${file.key}.verified`));
	const stored = await replica.get(file.key);
	assert(stored);
	const restored = await recoverServer(
		new Uint8Array(await stored.arrayBuffer()),
		key,
		source,
		join(dir, "drill.sqlite"),
	);
	assert.equal(restored.sites, 1);
	const env = {
		ARCHIVE: bucket,
		REPLICA: replica,
		FACTORY_SOURCE: source,
		MAX_AGE_HOURS: "24",
	};
	const { checkHeartbeat } = await import("../src/snapshots/watchdog");
	const HEARTBEATS = await mf.getR2Bucket("HEARTBEATS");
	const watch = { HEARTBEATS, FACTORY_SOURCE: source, MAX_CHECK_MINUTES: "15" };
	await assert.rejects(checkHeartbeat(watch), /Missing/);
	const heartbeatKey = `${source}/monitor-ok`;
	for (const invalid of ["no", "failed", ""]) {
		await HEARTBEATS.put(heartbeatKey, invalid);
		await assert.rejects(checkHeartbeat(watch), /Invalid backup heartbeat/);
	}
	await monitor.scheduled({} as ScheduledController, { ...env, HEARTBEATS });
	await checkHeartbeat(watch);

	const beforeGap = await HEARTBEATS.head(heartbeatKey);
	assert(beforeGap);
	// Read the primary twice through separate bindings. A single copy cannot prove redundancy.
	const alias = await mf.getR2Bucket("ARCHIVE");
	await assert.rejects(
		monitor.scheduled({} as ScheduledController, {
			...env,
			REPLICA: alias,
			HEARTBEATS,
		}),
		{ message: "Factory backup alert replica-duplicate" },
	);
	assert.equal(
		(await HEARTBEATS.head(heartbeatKey))?.version,
		beforeGap.version,
	);
	// A fresh pair must not mask missing historical recovery points.
	await assert.rejects(
		monitor.scheduled({} as ScheduledController, {
			...env,
			HEARTBEATS,
			REPLICA_DAYS: "2",
		}),
		/retention-gap/,
	);
	assert.equal(
		(await HEARTBEATS.head(heartbeatKey))?.version,
		beforeGap.version,
	);
	await assert.rejects(
		checkHeartbeat(watch, Date.now() + 16 * 60000),
		/Overdue/,
	);
	const current = await checkArchives(env);
	assert.equal(current.bytes, stored.size);
	await assert.rejects(
		checkArchives(env, Date.now() + 25 * 3600000),
		/overdue/,
	);
	// Replace only a synthetic replica with equal-length bytes, preserving its marker.
	const altered = new Uint8Array(stored.size);
	await replica.put(file.key, altered);
	await assert.rejects(checkArchives(env), /replica-invalid/);
	console.log(
		"Replacement of a verified replica detected without downloading it",
	);
	await replica.delete(file.key);
	const stamp = () => HEARTBEATS.head(`${source}/monitor-ok`);
	const previous = await stamp();
	assert(previous);
	await assert.rejects(
		monitor.scheduled({} as ScheduledController, { ...env, HEARTBEATS }),
		/replica-missing/,
	);
	assert.equal((await stamp())?.version, previous.version);
	await assert.rejects(checkArchives(env), /replica-missing/);
	console.log("Backup freshness and missing replica detection passed");
	// Produce two distinct recovery points in the isolated simulated buckets.
	async function capture(location: string) {
		const previous = new Set((await replica.list()).objects.map((o) => o.key));
		await db
			.prepare("UPDATE workplaces SET location=? WHERE tenant='demo'")
			.bind(location)
			.run();
		await worker.scheduled();
		const path = (await replica.list()).objects.find(
			(o) => !previous.has(o.key) && o.key.endsWith(".nvfs"),
		)?.key;
		assert(path);
		const proof = await replica.get(path + ".verified");
		assert(proof);
		const { created } = await proof.json<{ created: string }>();
		return { path, created };
	}
	const older = await capture("East");
	const newer = await capture("West");
	assert.notEqual(older.created, newer.created);
	await bucket.delete([older.path, older.path + ".verified"]);
	assert.equal(await bucket.head(older.path), null);
	const output = join(dir, "historical.sqlite");
	const input = join(dir, "retained.nvfs");
	async function replay(path?: string) {
		if (path) {
			const copy = await replica.get(path);
			assert(copy);

			writeFileSync(input, new Uint8Array(await copy.arrayBuffer()), {
				mode: 0o600,
			});
		}
		return spawnSync(
			process.execPath,
			[
				"--import",
				"tsx",
				"checks/recoverServer.ts",
				source,
				input,
				output,
				"--at",
				older.created,
			],
			{ input: key, encoding: "utf8" },
		);
	}
	assert.match((await replay()).stderr, /ENOENT/);
	assert(!existsSync(output));
	writeFileSync(input, new Uint8Array(20), { mode: 0o600 });
	assert.match((await replay()).stderr, /Invalid snapshot length/);
	assert(!existsSync(output));
	const wrong = await replay(newer.path);
	assert.match(wrong.stderr, /Wrong recovery point/);
	assert(!existsSync(output));
	const right = await replay(older.path);
	assert.equal(right.status, 0, right.stderr);
	assert.match((await replay(older.path)).stderr, /EEXIST/);
	const historical = new DatabaseSync(output, { readOnly: true });
	try {
		assert.equal(
			historical.prepare("SELECT location FROM workplaces").get()?.location,
			"East",
		);
	} finally {
		historical.close();
	}
	assert.equal(
		await db.prepare("SELECT location FROM workplaces").first("location"),
		"West",
	);
	console.log(
		"Historical replica restored after simulated primary expiry without changing source",
	);
	console.log("Local scheduled Worker, D1, R2 and isolated restore passed");
} finally {
	await mf.dispose();
	rmSync(dir, { recursive: true, force: true });
}
