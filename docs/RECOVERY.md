# Historical records and branch recovery

Isolated mill recovery verifies running balances for each account at recorded closes and the snapshot date. Adjacent periods must carry forward every account, cash and equity, including December to January. Skipped months require separate review because intervening movements can change balances. Synthetic checks do not establish live independent retention or alert delivery.

From a clean trusted release checkout run `node --import tsx checks/verifySchema.ts "$FULL_CANDIDATE_SHA" 3<"$PRIVATE_D1_READ_TOKEN_FILE"` with an existing Factory D1 Read token file outside the repository. This optional alternative to console comparison sends only the generated schema query to the pinned production D1. Save the resulting commit, UTC time, account, database, match count and query digest privately. On failure use the manual comparison and keep publication blocked. Synthetic tests exercise SQLite and simulated responses. Live compatibility, backup and rollback still require evidence.

The independent watchdog now compares every retained day against a single digest computed from the ciphertext used for each restore. Upgrade pull and watchdog together before the next UTC pull. Older receipts lack this digest and fail closed. Preserve them. Live independent retention and alert delivery still require verification.

## Missed daily copy

Add `--receipt` after the day count in the daily pull command below. After successful verification it publishes YYYY-MM-DD.success in the private directory and preserves existing receipts. A failed retry still requires immediate investigation.

Run `node --import tsx checks/checkDaily.ts "$PRIVATE_DIRECTORY" "$DAYS"` independently at 02:00 UTC (05:00 Addis Ababa) from the repository root. The watchdog needs read access alone. It checks the due date, completion time, coverage, latest ciphertext digest and digest of the full retention window. The pull performs the authenticated restores. Protect the directory since anyone able to replace both files could forge a success signal. Feed nonzero exits from both commands and absence of the watchdog itself into existing approved monitoring. Confirm receipt of an alert using a disposable empty directory before relying on delivery. No notification is sent by these commands.

## Daily off-account copy

On an existing trusted independent Linux host with Node 24 and installed repository dependencies, use an owner-only directory outside the repository with an absolute canonical path, mode 0700 and hard link support. Keep the snapshot key and Factory D1 Read token separate from retained files. Supply them through private file descriptors. Use only existing approved credentials. Never place them in arguments, logs or GitHub. Run from the repository root after the 01:30 UTC monitor, for example at 01:45 UTC (04:45 Addis Ababa).

```sh
node --import tsx checks/pullDaily.ts "$PRIVATE_DIRECTORY" "$DAYS" 3< "$READ_TOKEN_FILE" < "$KEY_FILE"
```

The command uses the [D1 query API](https://developers.cloudflare.com/api/d1/methods/query/) with fixed SELECT statements against the production archive and replica only. Each request reads a marker or one part. It checks the newest verified point for the due UTC day in both stores, compares ciphertext and restores in memory. It publishes only the encrypted YYYY-MM-DD.nvfs using a new file and a hard link. An identical retry preserves the original. A different point for the same day requires investigation. Keep both versions separately using the paired drill. No files expire automatically.

DAYS is the required 1–366 day window under one key. A gap returns failure even after saving today's valid copy. Use the paired drill for historical gaps. Monitor nonzero exits and missing daily success independently on the approved host. Keep the digest and coverage result private. Verify actual delivery with an approved synthetic exercise. No host, scheduler, token or notification channel is configured by this command. Manual owner exports remain separate.

The D1 reader checks the stored part count against the first part before joining bytes. The local scheduled drill includes thirteen 64 KiB synthetic report attachments across three encrypted parts. It simulates primary loss, rejects incomplete, duplicate, reordered and altered exports, then restores the replica and checks owner file contents, staff restrictions and the mill ledger together. This leaves the live snapshot and monitor Workers unchanged. Before release verify an independently retained service copy in isolation and confirm failure notification delivery. A manual owner export cannot satisfy either check.

Routine branch reads and sync now leave private report files in D1. Owners can download one report or include all files in a manual encrypted export. Each export query loads at most twelve files and checks ownership again. If a page fails, the API withholds the entire export. A retry compares the original file bytes. Synthetic checks cover 25 maximum-size reports and interrupted access. Manual exports remain separate from scheduled service backups. Verify a signed-in staging export and reopen it on the intended device before release.

The D1 monitor in source requires today's authenticated UTC snapshot on both stores from 01:30 UTC (04:30 EAT). Before the deadline it also accepts yesterday's pair. The 36-hour ceiling still applies. A verification timestamp must fall between creation and the check. Route the fixed “Daily pair missing” failure and generic verification failures to the approved alert channel. Monitor a missed invocation separately. On failure, check both stores, the 00:15 UTC writer and its bindings. Preserve earlier copies. A later successful pair does not fill a historical gap. Run the independent retention check over the affected days. Synthetic tests cover the year boundary and missing copies. The existing live monitor requires a separate verified update. Alert delivery remains unverified.

Isolated recovery checks workplace owners, industry, staff roles and accepted invitations before committing a restored copy. The synthetic replica drill exercises owner access, restricted staff statements, attachment denial and revocation through the API with simulated identities. An inconsistent grant stops recovery. Preserve the original archive, investigate the discrepancy and check another authenticated recovery point in isolation. Legacy sites without a workplace may have manual memberships. Review those separately. Before reconnecting users, compare restored permissions with current approvals, including revocations after the snapshot. A valid older archive can still restore obsolete access. Live recovery and authenticated staging acceptance require separate evidence.

Record the full approved main commit, the Factory production release ID printed by the successful production build, the deployed Worker version and the previous version. After all gates pass and the dedicated production app is published on its verified workers.dev hostname, run `node checks/productionHealth.cjs <full-main-commit> <release-id>`. The read-only check uses anonymous GET and OPTIONS requests. It verifies the API release identifier on both denied requests, the service worker against the approved commit and ID, and every listed public file against its digest. Never use values taken from the live response as the approval record. On mismatch stop rollout, keep customer traffic off and follow the recorded Worker rollback plan without changing D1. The placeholder can only restore the prelaunch state. This check does not establish authenticated access, database compatibility or backup recovery. CI exercises an isolated fixture only.

30 December · Before release, run `node --import tsx checks/schemaPreflight.ts` at the candidate revision. It emits one read-only SQL query. In the Factory account select production D1 `331cff2c-e791-4932-9fd0-fb39039810d4`, confirm the ID independently and run only that query. Expect 14 matches across eight tables, three indexes and three triggers. Record the target, UTC time, commit and result. Missing, changed or unexpected objects require investigation, including formatting differences. Never auto-apply migrations. This compares stored definitions only and does not read business records or verify backup contents. The production build compares Git HEAD with the approved commit and rejects the known CI Firebase fixtures. Confirm real project credentials separately.

30 December 2026 · Factory uses Firebase App and Auth directly at the same locked versions. The umbrella Firebase package pulled in unused Firestore, compatibility and gRPC packages. The root audit attributed four high findings to this chain and four to development tooling. No database or authentication policy changes.

The dedicated production Worker already exists as a private placeholder, version 38c9f17f. Keep its public routes off until release approval checks pass. Never create a second target. Use the production D1 already specified in wrangler.production.json only after schema, restore and rollback verification. No application was published by this change.

Mill owner → General ledger → Own-shop dispatches and returns. Search by shop, dispatch ID, original batch or a return lot from the selected period. Opening and closing balances are book stock at cost. Check actual shop counts separately. A return moves the original dispatch cost back to held factory stock with cumulative rounding. Transfers and returns create no revenue, VAT, cash or debt. Closing and isolated recovery now match each dispatch and return against its journal and remaining stock. The return form shows remaining kg and excludes blocked, expired and exhausted dispatches. Refresh before entering a correction.

Mill owner → General ledger → Sales by VAT rate → Check individual sales. Search the selected period by receipt, customer, lot or date. The original credit stays visible even after collection. VAT is included in the sale price and rounded per receipt. Later collections and own-shop movements add no VAT. This is an internal sales check only. Close and recovery compare individual revenue, tax, immediate receipts and VAT payments with journal lines. Payment references and confirmed balances follow acceptance order, while reporting uses business dates. Delegated summaries omit receipt details.

Mill owner → General ledger → Wheat by supplier lot. Find a wheat delivery by supplier, wheat lot or this period's flour or bran batch. Review the intake date, expiry and quality decisions through the cutoff, then opening, purchased, milled and closing weights and costs. Milling lines show material cost before overhead. Held and blocked wheat still carries value. Month close and isolated recovery check wheat received and used against the mill report and compare each remaining lot's weight and value with the ledger. Late sync preserves the original journal rounding order.

Mill owner → General ledger → Production payments by batch. Find a payment by reference, note or batch and open it to see the funding account, flour plus bran weight and allocated cost for every selected batch. The payment date determines the period even when production was earlier. Each cumulative share is checked against its exact weight quota with half cents rounded up. Month close and isolated recovery compare the factory and own-shop value of each original batch, including stock returned under another lot number. No additional staff entries or changes to historical costs.

Mill owner → General ledger → Receipts and payments → Cash, bank and mobile money. Each account shows its opening balance, external receipts and payments, transfers and closing balance. Close and isolated recovery cross-check gross movements per account against accepted commands, even if offsetting mistakes leave the same net cash. Internal transfers never count as external income or expense. Compare these books with actual counts and provider statements separately.

Mill owner → General ledger → Equipment, loans and capital. See opening principal, borrowing, repayments, interest and remaining principal per loan, including loans paid off this period. Equipment shows opening value, purchases, depreciation, disposal proceeds, gain or loss and closing value. A separate elapsed-month calculation checks the monthly postings at close and recovery. Straight-line charges start at the end of the first month after acquisition and exclude the disposal month. Paid interest is operating cash, principal is financing and equipment cash is investing. No new entries or changes to staff reports.

Mill owner → General ledger → Customer and supplier statements. Search by name or period entry (lot, record ID or settlement reference). The selected period shows opening debt, gross sales including recorded VAT or wheat purchases, immediate payments, settlements and running amounts due. Fully paid activity stays visible. Registered buyers use their ID. Other names, including imported opening debt, group by exact spelling and direction only, so check namesakes against individual records. Own-shop movements are excluded. Branch close and recovery check the movements against receivables and payables and compare each outstanding invoice. Only unpaid purchases enter payables. No changes to staff reports, stored records or sync.

Mill owners → Flour mill report → Batch sales and remaining stock. Search by original batch, including production from earlier months. This period's gross profit uses sales excluding VAT less the actual rounded cost sold. Factory and own-shop stock carry separately at cost through repeated returns. Payments added to an earlier held batch affect only their own period onward. Zero-value rows with no monetary movement are omitted. Close and isolated recovery compare opening and closing factory and shop values, wheat purchases and usage, paid production costs, dispatches, returns, sales and cost sold to the ledger. No stock adjustments or new staff steps. Signed-in staging and physical device checks remain pending.

Mill owners can expand Salary and fixed expenses under Profit and loss. Each schedule carries its own opening amount, cost for the period, payment and closing advance or unpaid amount. One-time expenses stay separate. Scheduled payments can settle prior costs without reducing profit again. Close and isolated recovery compare schedule movements against wages, operating expenses, payments, advances and unpaid balances. Delegated reports exclude names and schedule detail. No change to posting dates, saved entries or staff input.

New mill closes and isolated recovery compare ledger balances with the production report for sales after VAT, flour and bran cost of sales, profit, depreciation, paid interest and both cash directions. A disagreement blocks acceptance. Synthetic API coverage combines the demo with equipment, loan and owner flows, retries, two closing dates and an encrypted in-memory restore. Live signed-in acceptance and independent backup evidence remain outstanding.

### Paired archive drill

For the read-only SQL under “Operator recovery” in docs/RECOVERY.md, export the same object separately from archive and replica. On a trusted private host outside the account run:

```sh
node --import tsx checks/drillPair.ts "$SOURCE" "$UTC" "$PRIMARY_JSON" "$REPLICA_JSON" "$PRIVATE_DIRECTORY/${UTC%%T*}.nvfs" < "$KEY_FILE"
```

Record both database identities independently. Distinct files cannot prove origin. The drill checks path and byte equality, authenticates the exact UTC instant, restores once in memory and retains only ciphertext at an unused path. Record the digest and counts privately. Use checkRetention for ongoing coverage. Synthetic checks do not establish live restore, off-account custody or alert delivery.

### Factory release evidence · 29 December 2026, 16:10 EAT

Owner dashboard evidence confirms scheduled production archive and replica objects at the same path (237 bytes each plus 177-byte markers), one successful invocation each for snapshot and monitor, and staging build 6ddb4ca1be7c with staging D1. Public walkthrough balances matched. Independent retention, isolated restore of a real copy, failure notification delivery, signed clients, physical devices and authenticated staging remain unverified. The web Worker was subsequently created on 30 December as a private placeholder. Do not create services or deploy to the snapshot, monitor or staging Worker as a substitute. Confirm the dedicated web target, current schema, Firebase settings and first-release rollback before publishing.

### Independent retention verification · 29 December 2026

On a trusted Linux host, store each encrypted service archive as YYYY-MM-DD.nvfs in a private directory outside the Factory Cloudflare account. Use the authenticated UTC date and keep the key separate. Run `node --import tsx checks/checkRetention.ts "$SOURCE" "$PRIVATE_DIRECTORY" "$DAYS" < "$KEY_FILE"` with the exact snapshot source and an explicit retention window of 1–366 days using one key. The required day advances at 01:30 UTC (04:30 Addis Ababa). Each point must authenticate and restore into a fresh in-memory SQLite database with mill reconciliation. A missing or invalid day returns nonzero. Monitor both failure and absence of a scheduled result externally. No transfer, scheduling, deletion or alert delivery is performed here. A one-day check cannot establish longer retention. Manual exports are excluded.

### Mill service recovery checks · 29 December 2026

Before committing a new isolated SQLite recovery, the server recovery tool rechecks each mill close against its original journal prefix and reconciles the snapshot month through the Ethiopian local business date of the archive. It compares replayed lot quantities with ledger holdings, including flour, bran, returned stock and outstanding shop dispatches. Unmatched journal rows or reconciliation failures reject the new copy. Preserve the encrypted source for investigation. This local check neither restores a live service nor proves independent retention or alert delivery. Manual exports remain separate.

### Mill recovery acceptance · 29 December 2026

The isolated encrypted D1 drill uses the same sample transactions as the customer demonstration. After simulated primary loss, retain the secondary archive and restore into a new local database. Verify exact journal order, actor, identifiers, amounts and the whole ledger. Expected ETB totals include 27 profit, 195 liquid funds, 22 receivable, 50 supplier debt, 12 VAT, 60 mill stock and 12 shop stock. This exercise does not establish live backup execution, independent storage, alert delivery or device recovery. A manual branch export cannot restore the service.

## Available in development

An owner can record historical sales, purchases, production, stock counts, expenses and report summaries. The branch journal retains original date, server entry time and actor. References must be unique within a type and branch, ignoring case. Text files supply up to 1,000 characters of editable summary. The text importer retains the summary only. Owners can separately attach one original PDF, PNG or JPEG of up to 65,536 bytes per manual record. Use unique references for each period. Do not re-enter historical sales as current sales.

## Manual backup

Use the owner's branch backup over HTTPS or localhost. Finish syncing every device first. The server rechecks ownership. A new server read supplies that branch's recorded operations including history, quality decisions, production, sales and settings recorded as events. Each file contains a single branch. No unsynced transactions, login credentials, team memberships, platform subscription reviews or other branches are included. The password is required for recovery. Store a separate copy and verify that the download completed.

## Isolated recovery drill

Use Node 24 and the repository version that produced the backup. On a private machine with dependencies installed, run the following in Bash. The password is read without echo and piped through standard input. Use a new target path. The restored database contains plaintext business records and must stay in protected storage.

```bash
read -r -s -p 'Backup password ' backup_password
printf '%s' "$backup_password" | npm run recover -- branch.nvf recovered.sqlite
unset backup_password
```

The utility authenticates and decrypts the file, checks its schema and replays events. It creates a separate SQLite database with the site and ordered journal and checks integrity. Existing files are refused. Compare branch, event counts, batch history and financial totals before any further action. This drill grants no access rights and cannot write to the production API. Live recovery requires a separate authorized procedure.

## Remaining before pilot

- Scale private attachments beyond the small-file limit and add native workbook support. CSV preview and duplicate checks are available. Keep opening balances distinct from historical summaries.
- Validate the scheduled Worker against a separate staging destination, define retention, surface last success and configure missed-run and failure alerts. Decide retention and cost before provisioning anything.
- Test device replacement, partial loss, corruption and branch-specific restore without exposing another tenant. Add authorized recovery after read-only verification and reconcile outstanding offline queues.

## Verification and bulk history

The owner can decrypt a branch file locally and replay its journal without uploading the file or overwriting anything. A match compares ordered IDs, actors, timestamps and commands against the loaded journal. Refresh and finish syncing before comparing. The check covers neither unsynced devices nor independent server backups.

If import confirmation fails, the app requests current owner records. It checks type, reference, date, details and amount for every previewed row. A blank amount differs from zero. If the read fails, reconnect and choose Check saved records. This only reads the branch. If records differ, review the updated preview and resolve any duplicates before confirming again. The preview is held in memory. After closing the app, reload the branch and select the original file to check for duplicates.

Check the preview against the original spreadsheet. Each type has its own count and subtotal for known amounts. A blank amount is unknown and a zero is included. A group with no amounts shows no subtotal. Errors hide the summary and disable confirmation until the corrected file is selected. These historical figures do not change current stock or cash.

CSV history preview accepts up to 100 rows and 65,536 input bytes. The server independently parses and validates the entire batch, checks branch ownership again at insertion and rejects stale journal positions. Each imported record is a normal archive event and survives encrypted export. A retry with duplicate references is rejected. Check history before trying again after a lost response.

## Server snapshots

Development only. The separate scheduled entry point in dist-worker/snapshot.js has no HTTP handler. It is not deployed. Its service identity is separate from factory owners. A .nvfs snapshot contains **all tenants** and must never be sent to an individual owner or placed in public storage. The existing .nvf download remains a single-branch journal.

The Worker reads the eight application tables in one D1 batch. It checks the table inventory, column names, foreign keys and per-branch journal sequences. Each run uses a new AES-GCM nonce, encrypts the snapshot and writes to a unique object path. It reads the object back, decrypts it and compares it to the source data. Only then does it create a .verified marker with the object path, time and byte count. The marker confirms a storage round trip. Separate restore drills are needed to establish recoverability.

### Before activation

- Prepare dedicated NetVibeFactory staging resources and an approved schedule. DB must be the intended D1 instance and ARCHIVE a private, independently protected R2 bucket. Verify the source binding manually. FACTORY_SOURCE is an environment label beginning with netvibe-factory-, not proof of database identity.
- Supply SNAPSHOT_KEY as a secret with 32 random bytes encoded in hexadecimal. Preserve recovery copies of keys separately from archives. Record key rotation dates and retain access to historical keys. No production secrets belong in this repository.
- Choose retention and independent storage protections. The worker never deletes old backups. Configure monitoring for execution failures and missing verification markers. No live alerts or timers have been configured.
- Validate data size. This first version buffers the batch and rejects serialized snapshots above 8 MiB. Platform limits may be reached earlier. Test larger datasets and implement consistent chunking before scaling. Firebase identities, secrets, deployments, pending device transactions and external files are outside these tables.

### Operator recovery

Use a private Node 24 environment with the matching repository version. Obtain the verified object and corresponding key separately. Use a new output path on encrypted local storage. In Bash replace the example source label and file paths with those for the drill.

```bash
read -r -s -p 'Snapshot key ' snapshot_key
printf '%s' "$snapshot_key" | npm run recover:server -- netvibe-factory-staging archive.nvfs restored.sqlite
unset snapshot_key
```

The tool restores a new, private plaintext database from the repository's migrations. It uses fixed table names and bound values, restores triggers, replays each journal and checks integrity. It refuses existing destinations. Verify the source, time, membership, inventory and finance totals against expected figures. Never connect this drill copy to live services. A live recovery requires explicit authorization, identity reconciliation and a separate cutover plan.

### Optional secondary archive

The scheduled full-service snapshot Worker accepts an optional REPLICA bucket. When configured, it stores the same encrypted file under the same path after primary verification. It reads each copy back, verifies the decoded data and only then publishes that destination's marker. A failed secondary write or verification fails the job. The valid primary remains available. A primary failure prevents replication for that run.

Monitor both destinations separately. Compare paths and timestamps, and treat a missing or stale secondary marker as an incomplete backup. Both copies need the same recovery key. Store that key separately. Independent permissions, retention and failure notifications require separate setup and approval. An extra bucket alone cannot protect against loss of the entire account. The local drill restores from the replica. No bucket or timer is provisioned by these tests.

### Read-only backup monitor

The build emits dist-worker/monitor.js separately from the snapshot writer. It needs read access to ARCHIVE and REPLICA, the same FACTORY_SOURCE and an explicit MAX_AGE_HOURS from 1 to 168. No database or decryption key is required. Set the allowed age above the approved backup interval plus normal completion time. Run the check independently after the expected completion window. An in-progress copy can trigger an unverified result.

The monitor checks the size of each selected primary, replica and historical copy against the service recovery limits. Files must exceed 28 bytes of encryption overhead and contain at most 8 MiB of encrypted payload. Even if the marker agrees with an invalid size, the check fails without refreshing the success heartbeat. Passing this check alone cannot confirm recovery. Use an isolated restore to verify the contents.

A replica-duplicate alert means both bindings returned the same object version for the selected backup. Check the bucket assignments before trusting redundancy. A missing object version also fails the check. The monitor compares storage versions even for legacy markers. Distinct versions alone cannot establish independent retention or separate administrative access. Verify those policies separately and keep testing isolated restores.

The monitor lists recent UTC prefixes in both buckets and checks the most recently uploaded snapshot or verification marker against both copies. Both archive bindings need list access. If only the secondary retains the latest snapshot, the missing primary triggers a failure even when an older pair remains healthy. If all evidence disappears from both buckets, the age check can still pass until the surviving pair expires. It checks marker paths, sizes and timestamps. It fails the scheduled invocation on missing, overdue or inconsistent evidence. A storage outage yields a generic error without provider details. New R2 verification markers record the individual object version returned by each write. A changed version fails the check even when the size matches. Earlier markers without versions still use the original checks. A matching version cannot prove the contents are readable. Keep running authenticated isolated restores. Independent monitoring of missed checks and external alert delivery remain unconfigured.

### Recovering with a damaged primary

For a local drill, obtain both encrypted files from the same archive path and independently confirm the expected snapshot creation time in UTC. Supply the key via stdin as above. Append the replica filename and the exact creation timestamp to the normal recovery command. This example uses fictional data.

```sh
printf '%s' "$snapshot_key" | npm run recover:server -- netvibe-factory-staging primary.nvfs drill.sqlite replica.nvfs 2026-12-27T00:00:00.000Z
```

The tool reports which copy it restored. If the primary is missing, damaged or has a different source or creation time, it tries the secondary. Both must pass the same checks to qualify. An existing destination or a replay failure stops the drill. Keep the recovered plaintext file private.

### Detect a stopped monitor

Optionally bind HEARTBEATS to a separate private status bucket. Only a successful check of both archives updates the source-specific monitor-ok object. The watchdog reads only the two-byte success value `ok` and uses the storage upload time for freshness. Empty, oversized or incorrect values fail even when recently uploaded. Restrict writes to the monitor. The value itself does not authenticate the writer. The independently built dist-worker/watchdog.js needs only read access to HEARTBEATS, the same FACTORY_SOURCE and MAX_CHECK_MINUTES (1 to 10080). Use a threshold longer than the intended monitoring interval plus expected delays. The watchdog fails on absent, future, unreadable or overdue storage timestamps. Schedule it separately and monitor its own execution externally. No live schedule or notification channel is enabled.

### Historical report originals

The API checks the owner and branch for uploads, downloads and full exports. Normal branch responses include only file types keyed by record ID. Original bytes are stored as base64 in the private archive event. No public media URLs or uploaded filenames are retained. Format signatures and sizes are checked, but the application does not scan for malware. Only attach trusted documents. CSV imports do not carry attachments.

Use the updated client for backup and verification. The encrypted branch export requests the full journal. The encrypted server snapshot covers the same bytes through the journal table. The downloaded original and restored SQLite file are plaintext. Do not share either file on an unprotected device.

This design is for small synthetic datasets. Every record is still replayed on the server. Base64 adds about a third to file size. Attachments count toward the 8 MiB full snapshot ceiling across all branches. The monitor logs a capacity warning at 6 MiB of plaintext (75% of this limit) without invalidating the successful check. Before larger imports or a pilot, add separate private storage with coordinated restore tests. No storage services were provisioned.

### Check retained daily copies

The monitor can check daily recovery points independently of primary retention. Leave REPLICA_DAYS unset until the secondary archive has accumulated the intended history. For daily schedules, set it to the approved number of completed UTC days from 1 through 31. The current partial day is excluded. Monitoring adds list requests for older replica prefixes and metadata and marker reads for up to one candidate per day.

For each day the latest uploaded replica file or verification marker identifies the snapshot to check. A missing day raises retention-gap. Missing, replaced or inconsistent evidence fails the check even if an older snapshot exists that day. The monitor withholds its success heartbeat on failure. Investigate the archive and run an isolated authenticated restore before relying on it.

This setting only audits evidence. It never expires files, locks storage, configures lifecycle rules or sends notifications. Independent access controls, retention enforcement and alert routing still require separate setup.

### Recover a retained copy after primary expiry

When only one encrypted service snapshot remains, confirm its source and exact creation timestamp against a trusted record from the backup run. Use the UTC creation time including milliseconds, distinct from the upload or verification time. The following local example uses a fictional recovery point.

```sh
read -r -s -p 'Snapshot key ' snapshot_key
printf '%s' "$snapshot_key" | npm run recover:server -- netvibe-factory-staging retained.nvfs historical.sqlite --at 2026-12-27T00:00:00.000Z
unset snapshot_key
```

The tool authenticates the encrypted snapshot and checks its creation time before creating a new private SQLite file. A different timestamp or existing destination stops the drill. Keep the resulting plaintext offline in a protected location. Check expected historical records there. This command never writes to D1. Manual branch exports use the separate branch recovery command.

The synthetic Worker drill changes a sample location between two backups and removes only the older simulated primary and its marker. It rejects the newer file for the historical request, restores the earlier location from the replica and checks that the source still has the newer location.

Use a completed local download. The service recovery command checks the opened file type and size before allocating memory. It rejects incomplete reads and size changes. A missing or truncated single copy leaves no output database. Obtain another verified copy for that same recovery point.

Mill credit balances are reconstructed from purchase, sale and settlement entries. Use a recovery build that understands settlement entries. A branch export contains only synced events from that branch. It cannot recover pending device work.

## Free-plan D1 service archive option

The scheduled snapshot Worker can use ARCHIVE_DB and REPLICA_DB instead of R2. Keep both R2 bindings absent. Bind two separate, empty archive databases with different IDs from each other and from the application DB. Install only archiveSchema from src/snapshots/d1.ts on each archive. Never expose these bindings to the web Worker. Keep the random SNAPSHOT_KEY outside the databases with a separate recovery copy. Each encrypted file is inserted in ordered 512 KiB parts and read back before writing its verification marker. Duplicate paths fail. Branch exports are separate.

Development only. No automatic deletion. Check storage headroom before scheduling and monitor growth. Same-account copies share quota and administrator risk. The existing R2 monitor does not cover D1. Require an independent recovery copy, missed-run detection and a staging restore before activation. SQLite simulations do not verify Cloudflare Worker CPU or database limits.

D1 monitor · Use the separate scheduled dist-worker/d1Monitor.js with both archive bindings, matching source and key, and no application database. The monitor authenticates the newest dated pair and fails on missing data, mismatched paths or age over 36 hours. Within the most recent day, compare marker creation time, then path for ties. Require identical encrypted bytes across both stores. A failed Worker invocation needs a separate alert channel. Cloudflare showed scheduled Workers for 00:15 and 01:30 UTC on December 29. See the dated evidence above for live execution. Alert delivery remains unverified. The local Miniflare drill uses synthetic data and removes only its temporary primary copy to exercise replica recovery.

## Factory archive setup · 28 December 2026

The archive databases were initially empty. See the dated evidence above for subsequent scheduled runs. The snapshot job runs at 00:15 UTC and the independent check at 01:30 UTC after deployment. Neither exposes a public URL. Only the writer binds the application database. Both use the Workers-scoped FACTORY_PRODUCTION_SNAPSHOT_KEY from Secrets Store. The operator must preserve the same 64 hexadecimal characters outside Cloudflare before saving the secret. Never rotate it without retaining older recovery keys.

Before release, verify the scheduled execution, recover an authenticated copy in isolation, check storage and free-plan limits, and establish independent retention and missed-run alerts. These databases share an account. No live recovery or notification delivery is implied.

### Retaining a D1 recovery point outside Cloudflare

The D1 monitor compares both encrypted files and selects the newest marker by creation time within a day. The local retention tool authenticates one D1 JSON export before writing a new encrypted file. It does not schedule off-account transfers or send alerts. See docs/RECOVERY.md for the procedure. Synthetic evidence is separate from a live recovery.

Choose a verified service snapshot from the dedicated archive or replica. Record its exact UTC creation time and path from trusted run evidence. Export a single read-only D1 query in Wrangler JSON format to a private local file outside the repository. Substitute the exact .nvfs path, without the .verified suffix. Never query the application database for this operation.

```sql
SELECT path,part,parts,hex(data) AS payload
FROM factory_archive WHERE path='<exact snapshot path>' ORDER BY part;
```

Use a protected key file containing only the 64 hexadecimal characters. Keep the key separate from the retained file. Use new output paths in private directories.

```sh
node --import tsx checks/retainD1.ts "$SOURCE" "$UTC" "$EXPORT_JSON" "$NEW_ARCHIVE" < "$KEY_FILE"
npm run recover:server -- "$SOURCE" "$NEW_ARCHIVE" "$NEW_ISOLATED_DB" --at "$UTC" < "$KEY_FILE"
```

The first command accepts one complete ordered result, verifies source and timestamp against authenticated contents, and refuses overwrite. Keep the encrypted file in independently administered storage. The second command creates a plaintext local database for an isolated drill. Never use a live destination. Review site and journal counts and record drill evidence without private rows. A branch export cannot substitute for this archive.
