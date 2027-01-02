# Development status · 2 January 2027

Post-flour draft only: Bakery and Dairy owners can open a bilingual period report with inputs received and used, products made and sold, total production material cost, allocated cost of sales, recorded expenses and an estimated operating result. Dairy volume differences and bakery waste coverage remain distinct from financial totals. Cost allocations replay in accepted journal order, and sales belong to their Ethiopian business dates. Archived and disputed entries do not enter the estimate. This is not full accounting or food-safety certification. Local TypeScript and lint passed (existing diagnostics remain). The 178-test suite passed except one mobile regression due to the missing system Chromium executable; that test passed on its single rerun with a compatible Chromium. Synthetic staging-configured startup bundle measured 97,840 compressed bytes (under 100,000). A rendered bakery-to-dairy branch switch checked allocated cost, estimate, volume difference, Amharic labels and role visibility. No schema, cloud, or mill release changes; signed-in staging and physical acceptance remain separate.

Isolated mill recovery verifies running balances for each account at recorded closes and the snapshot date. Adjacent periods must carry forward every account, cash and equity, including December to January. Skipped months require separate review because intervening movements can change balances. Synthetic checks do not establish live independent retention or alert delivery.

The mill browser drill now reuses the sale form for two buyers after a failed storage write. Four 2 kg bags leave 2 kg from 10 kg. Check 50/20/30 and 65/40/25 ETB for total, paid and due. Verify the first receipt after reopening and the second after the Chromium shell update, including print copies and locking. WebKit covers reopening separately. Physical and authenticated acceptance remain open.

Mill retries now compare all queued IDs after token refresh, including before retry inspection. Replacing a different sale in another tab stops the stale request even if the count stays constant. Refresh and retry from the current queue. Previously sent writes may still arrive. The queue copies payment details and reservation IDs before encryption. Verify two-tab reconnect on signed-in staging and installed devices.

The anonymous production health check now recomputes the offline shell ID and checks startup dependencies and the 100,000-byte gzip limit using the same downloaded assets. PR #110 verified staging base 6a5ccf04572c at 97,887 bytes on 31 December. Production coverage is synthetic until release. Keep the dedicated Worker private pending signed-in, device, recovery, schema and rollback evidence.

The staging-read job on client verification PRs targeting feat/factory-web now checks the deployed integration commit from the GitHub event. It fails on mismatched revisions instead of accepting an older banner. Record the tested base separately from any later merge. A public pass still requires separate signed-in and physical device acceptance.

Pinned staging checks now recompute the shell identifier from the served service worker body and ordered assets, then apply the same 100,000-byte gzip sign-in limit as the build. They reuse the downloaded files and reject missing startup dependencies. The public banner for PR #108 matched 291e0cf3fe47. A full pinned probe and signed-in physical checks remain pending.

Offline screens receive separate copies of stock and pending receipts. The synthetic mill test edits displayed quantities, holds, pack options, shop settings and payment amounts before saving and reopening. Physical device and signed-in staging checks remain open.

Offline entries now copy the submitted command before the first asynchronous read. Reusing a form cannot change a prior sale in the next encrypted save. The synthetic reconnect drill includes partial mobile payment, own-shop transfer and a suspended retry. Verify the resulting journal, stock, balances and cash flow on signed-in staging and physical devices before release.

Encrypted offline reconciliation checks the device revision after each token refresh. A change in another tab stops subsequent requests. Already sent records can still reach the server. Reopen the current copy and retry with the same account and branch. Synthetic mill coverage suspends the copy between production and sale, then checks each ID posts once in the journal. Physical reconnect acceptance remains open.

Three CI runners stopped after Capacitor sync before confirming Android assets. Android artwork generation now limits Sharp to one thread, reuses resized icons and logs completion. Asset checks still compare every byte but omit large binary diffs. The bounded assertion exposed a launcher pixel mismatch. Full-size square and round icons now preserve the resized Factory PNG including alpha. The splash and inset foreground keep their background. Physical installation and upgrade tests remain separate.

Offline unlock clears the password on submit and ignores delayed verification failures from a previous shift. The mill browser drill checks a rejected unlock, the same pending receipt and print copy before and after reopening, and removal of both on lock. Check these on physical devices separately.

From a clean trusted release checkout run `node --import tsx checks/verifySchema.ts "$FULL_CANDIDATE_SHA" 3<"$PRIVATE_D1_READ_TOKEN_FILE"` with an existing Factory D1 Read token file outside the repository. This optional alternative to console comparison sends only the generated schema query to the pinned production D1. Save the resulting commit, UTC time, account, database, match count and query digest privately. On failure use the manual comparison and keep publication blocked. Synthetic tests exercise SQLite and simulated responses. Live compatibility, backup and rollback still require evidence.

The independent watchdog now compares every retained day against a single digest computed from the ciphertext used for each restore. Upgrade pull and watchdog together before the next UTC pull. Older receipts lack this digest and fail closed. Preserve them. Live independent retention and alert delivery still require verification.

After a successful mill retry, the home screen links to confirmed receipts and internal transfer notes from that batch. Staff see only their own entries still in the latest twenty dispatches. Dismissing the links leaves history intact. Synthetic tests cover scope and partial payments. Check a dropped acknowledgement on signed-in staging and physical devices before release.

Mill reconnect checks pending entries before sending each retry and compares the ordered queue inside the transaction that clears it. If another tab changes the queue, reload the branch and retry remaining entries. Removing a local copy cannot cancel a request already sent. Synthetic tests simulate removal, a new sale during refresh and competing syncs. Confirm on physical devices separately.

The [retention watchdog](RECOVERY.md#missed-daily-copy) detects missing daily results, incorrect coverage and changed ciphertext without a snapshot key. External scheduling and alert delivery remain unverified.

The startup screen and sign-in panel use a night skyline palette. The skyline animation respects reduced motion. [CI for 6810a78c8f1a](https://github.com/abdmoh10/netvibe-factory/actions/runs/52828331956) passed 166 tests and built a 97,272-byte compressed entry. Physical device rendering remains open.

The daily copy command uses read-only queries against the two pinned Factory archive databases, validates the due UTC pair and restores in memory before publishing ciphertext. A synthetic SQLite transport tests the request and retry paths. The command has not run against live stores. Next verify independent custody, scheduled execution, missing-run detection and actual alert delivery on an approved host. See [recovery](RECOVERY.md#daily-off-account-copy).

The D1 reader checks the stored part count against the first part before joining bytes. The local scheduled drill includes thirteen 64 KiB synthetic report attachments across three encrypted parts. It simulates primary loss, rejects incomplete, duplicate, reordered and altered exports, then restores the replica and checks owner file contents, staff restrictions and the mill ledger together. This leaves the live snapshot and monitor Workers unchanged. Before release verify an independently retained service copy in isolation and confirm failure notification delivery. A manual owner export cannot satisfy either check.

Routine branch reads and sync now leave private report files in D1. Owners can download one report or include all files in a manual encrypted export. Each export query loads at most twelve files and checks ownership again. If a page fails, the API withholds the entire export. A retry compares the original file bytes. Synthetic checks cover 25 maximum-size reports and interrupted access. Manual exports remain separate from scheduled service backups. Verify a signed-in staging export and reopen it on the intended device before release.

The API pins username-based staff requests to their original invitation during journal replay. Replacing a worker at the same role interrupts an in-flight read, retry check, duplicate acknowledgement or append. A fresh authorized request can retry the same operation ID. Preserve pending records and confirm the account and branch before syncing. This does not revoke offline access on a disconnected device. The owner report roster checks membership and journal revision together. Finance changes also require the target invitation at append. Synthetic race tests cover these cases. Signed-in staging acceptance remains pending.

The D1 monitor in source requires today's authenticated UTC snapshot on both stores from 01:30 UTC (04:30 EAT). Before the deadline it also accepts yesterday's pair. The 36-hour ceiling still applies. A verification timestamp must fall between creation and the check. Synthetic tests cover the year boundary and missing copies. The existing live monitor requires a separate verified update. Alert delivery remains unverified.

Isolated recovery checks workplace owners, industry, staff roles and accepted invitations before committing a restored copy. The synthetic replica drill exercises owner access, restricted staff statements, attachment denial and revocation through the API with simulated identities. Before reconnecting users, compare restored permissions with current approvals, including revocations after the snapshot. A valid older archive can still restore obsolete access. Live recovery and authenticated staging acceptance require separate evidence.

Record the full approved main commit, the Factory production release ID printed by the successful production build, the deployed Worker version and the previous version. After all gates pass and the dedicated production app is published on its verified workers.dev hostname, run `node checks/productionHealth.cjs <full-main-commit> <release-id>`. The read-only check uses anonymous GET and OPTIONS requests. It verifies the API release identifier on both denied requests, the service worker against the approved commit and ID, and every listed public file against its digest. Never use values taken from the live response as the approval record. On mismatch stop rollout, keep customer traffic off and follow the recorded Worker rollback plan without changing D1. The placeholder can only restore the prelaunch state. This check does not establish authenticated access, database compatibility or backup recovery. CI exercises an isolated fixture only.

Before testing signed staging packages, use the [installer verification steps](OFFLINE.md#signed-staging-packages). Debug APKs and unsigned Windows setup files remain disposable CI fixtures. No signing materials or distributable builds are included.

Mill staff with report permission can view monthly totals online. Reports clear when hidden, disconnected, refreshed or after five minutes. Choose View report to reload with a fresh permission check. The server checks active membership and the journal boundary together before returning totals. Revocation blocks a new read. An already displayed snapshot can remain visible until it clears. The synthetic client drill covers owner sharing, staff username sign-in and revocation. Live staging acceptance and physical device tests remain separate.

Mill month close now checks pending offline work for this branch in the current device profile. The enrolled user must sign in and choose Offline access → Sync and renew. An unconfirmed sync keeps closing blocked. The local marker contains no amounts, records or staff names. Older copies without the marker require renewal when the enrolled owner matches. Check all other devices and browser profiles separately, including older staff copies. The server still checks the journal length, reviews and balances. The synthetic native drill exercises the close after a lost expense response and drops the close response too. Live owner and staff acceptance remains separate.

30 December · Before release, run `node --import tsx checks/schemaPreflight.ts` at the candidate revision. It emits one read-only SQL query. In the Factory account select production D1 `331cff2c-e791-4932-9fd0-fb39039810d4`, confirm the ID independently and run only that query. Expect 14 matches across eight tables, three indexes and three triggers. Record the target, UTC time, commit and result. Missing, changed or unexpected objects require investigation, including formatting differences. Never auto-apply migrations. This compares stored definitions only and does not read business records or verify backup contents. The production build compares Git HEAD with the approved commit and rejects the known CI Firebase fixtures. Confirm real project credentials separately.

[PR #86 Windows evidence](https://github.com/abdmoh10/netvibe-factory/actions/runs/52718837271/job/163159190993) confirmed installation and same-version reinstall with pending mill data on a disposable Windows host. One expense was posted after two identical attempts. Signed device and cross-version checks remain open.

The native mill drill saves an expense offline and drops the first response after the server commits it. Retrying must send the same request and leave exactly one journal entry. The disposable hosted Windows runner also installs the synthetic per-user NSIS package, compares the EXE and app archive with the build, and reinstalls the same version while the encrypted entry is pending. No installer is distributed. Trusted signing, cross-version upgrades, physical devices and authenticated staging still need separate evidence.

PR #84 cleared the unchanged 100,000-byte sign-in limit at 95,420 compressed bytes in the staging-configured build. The [staging check](https://github.com/abdmoh10/netvibe-factory/actions/runs/52703212157/job/163110388964) matched revision 2db2b5e5b165 across API and shell and verified all 20 files.

Android and Windows staging builds use only https://netvibefactory-staging.netvibefactory.workers.dev for the Factory API. The intercepted synthetic host requires both fixture settings. Node 24 packaging pins the complete script and stylesheet list to the local page with SHA-256. An incomplete or mismatched list fails the offline check. Preserve the app profile and pending records if this happens. Do not clear storage. This check detects inconsistent files and still requires a trusted signed installer. Real owner and staff staging sessions, installed device restarts, recovery evidence and production checks remain open.

30 December · PR #83 passed 152 tests, the synthetic client login, offline checks, Android debug assembly and local recovery. The root audit returned zero findings. Its 99,313-byte staging-configured build left only 687 bytes below the 100,000-byte cap. Optimize the 180 px Apple touch icon separately and verify the decoded dimensions and per-channel difference against the resized source. This does not change the logo used inside the app or the startup threshold.

The dependency update cleared the root npm audit but its first web build exceeded the sign-in limit at 103,971 bytes. The entry now keeps only sign-in labels. Demo, offline and authenticated screens load their complete bilingual labels on demand. The generated install icons use a smaller palette. The original in-app logo is unchanged. CI reports each initial asset separately.

The 30 December staging check for PR #82 matched API and shell a766018bcb74, with all 20 files verified. The staging-configured web entry measured 97,167 gzip bytes. The synthetic API drill passed the sharing and revocation checks, chart configuration and the 200 / 481 / 342 ETB trial totals. Authenticated staging, physical devices and live recovery remain separate.

For Miniflare 4.20260730.0, the root package pins the development-only Sharp 0.35.5, Undici 7.30.5 and ws 8.23.0 fixes. Recheck these overrides when updating Miniflare. The audit covers the root lockfile only. No major framework upgrades or forced fixes.

30 December 2026 · Factory uses Firebase App and Auth directly at the same locked versions. The umbrella Firebase package pulled in unused Firestore, compatibility and gRPC packages. The root audit attributed four high findings to this chain and four to development tooling. No database or authentication policy changes.

The dedicated production Worker already exists as a private placeholder, version 38c9f17f. Keep its public routes off until release approval checks pass. Never create a second target. Use the production D1 already specified in wrangler.production.json only after schema, restore and rollback verification. No application was published by this change.

Sign-in keeps the 100,000-byte gzip limit. Owner setup and billing load together with the workspace after authentication, with the same sign-out path if files are unavailable. Offline installation still includes the complete shell. Mobile CI uses synthetic staging settings for the web build. Review high and critical npm findings against actual bundled code before release.

Mill owners and staff with report access → Trial balance. Check debit and credit totals for opening balances, period movements and closing balances separately. Unused accounts are hidden until selected. Income and expense balances carry forward in the journal, while monthly profit uses only that period’s activity. Delegated reports show the profit breakdown using existing aggregate accounts. No journal access or posting rights are added. Account codes must be unique and every opening balance plus debits less credits must equal its closing balance. The synthetic customer example has 200 ETB per side at opening, 481 ETB per side in activity and 342 ETB per side at closing. Closing assets are 289 ETB because the trial balance also includes 53 ETB in costs and expenses.

Run `node checks/stageHealth.cjs <expected-commit>` with the 12- or 40-character merged revision for staging acceptance. The check compares the digest-checked client banner with that revision and requires both anonymous API responses to report the same shell ID as sw.js. The staging Worker embeds this public identifier during the web build. Missing or mixed identifiers fail the pinned check. Without an argument the probe can still report a legacy deployment, which is insufficient for acceptance. A matching identifier does not attest server source, authenticate users or verify schema compatibility.

PR #80 passed 150 tests, isolated synthetic recovery, Android debug packaging, Windows checks and bilingual browser checks. Public staging still served da21c31a6495 at 08:09 EAT on 30 December. Verify the merged release before using it with a customer.

Mill owner → General ledger → Own-shop dispatches and returns. Search by shop, dispatch ID, original batch or a return lot from the selected period. Opening and closing balances are book stock at cost. Check actual shop counts separately. A return moves the original dispatch cost back to held factory stock with cumulative rounding. Transfers and returns create no revenue, VAT, cash or debt. Closing and isolated recovery now match each dispatch and return against its journal and remaining stock. The return form shows remaining kg and excludes blocked, expired and exhausted dispatches. Refresh before entering a correction.

Mill owner → Offline entries to review → Compare saved entries. Expand a held entry to compare posted records from this branch snapshot by operation and lot, plus exact customer or shop name for dispatches, or exact note for expenses. Check original payment account, credit and sales VAT before correcting. A similar entry does not prove duplication and a missing match does not prove nothing was saved. Refresh and check physical records. Comparison does not post, retry, link or close anything. A resolution note still leaves corrections separate.

Mill owner → General ledger → Sales by VAT rate → Check individual sales. Search the selected period by receipt, customer, lot or date. The original credit stays visible even after collection. VAT is included in the sale price and rounded per receipt. Later collections and own-shop movements add no VAT. This is an internal sales check only. Close and recovery compare individual revenue, tax, immediate receipts and VAT payments with journal lines. Payment references and confirmed balances follow acceptance order, while reporting uses business dates. Delegated summaries omit receipt details.

Mill pending entries → Check if saved. A read-only check compares the signed-in user, branch, request ID and original entry with the journal. It never submits the entry for posting. Confirmed saves and owner reviews can leave the local retry list without replaying unrelated entries. Missing entries stay pending unless the user explicitly abandons the local retry. Removing a retry cannot cancel an in-flight request. Check history before entering anything again. An unavailable, mismatched or unsupported response keeps the local copy. Offline shifts still use Sync and renew.

PR #76 passed 142 tests, synthetic recovery, bilingual Chromium and WebKit checks, Android debug packaging and Windows checks. These automated checks do not establish physical device acceptance.

Mill owner → General ledger → Wheat by supplier lot. Find a wheat delivery by supplier, wheat lot or this period's flour or bran batch. Review the intake date, expiry and quality decisions through the cutoff, then opening, purchased, milled and closing weights and costs. Milling lines show material cost before overhead. Held and blocked wheat still carries value. Month close and isolated recovery check wheat received and used against the mill report and compare each remaining lot's weight and value with the ledger. Late sync preserves the original journal rounding order.

PR #75 passed 139 tests with synthetic recovery and public staging revision 2d7f8f9680df. Signed-in staging and physical-device acceptance remain outstanding.

Mill reconnect now waits for the refreshed sheet to include the signed-in user's acknowledged journal count for the same branch. This covers stock, production, overhead and expense writes in the encrypted queue and offline shifts. Sales and transfers retain their individual ID checks. The count belongs only to that account, includes recorded reviews, and uses existing requests. A missing or stale count leaves the original pending IDs on the device. Retry sync after reconnecting without re-entering records. An older API must be updated before new clients can finish these retries.

PR #74 passed 136 tests, synthetic recovery, Android debug packaging, Windows checks and bilingual Chromium and WebKit checks after removing a duplicate React key that left a stale panel on period change. Physical device acceptance remains outstanding.

Mill owner → General ledger → Production payments by batch. Find a payment by reference, note or batch and open it to see the funding account, flour plus bran weight and allocated cost for every selected batch. The payment date determines the period even when production was earlier. Each cumulative share is checked against its exact weight quota with half cents rounded up. Month close and isolated recovery compare the factory and own-shop value of each original batch, including stock returned under another lot number. No additional staff entries or changes to historical costs.

PR #73 passed 133 tests and synthetic recovery. The public staging shell served revision 42f8364a4a44. Signed-in staging acceptance remains separate.

Mill owner → General ledger → Receipts and payments → Cash, bank and mobile money. Each account shows its opening balance, external receipts and payments, transfers and closing balance. Close and isolated recovery cross-check gross movements per account against accepted commands, even if offsetting mistakes leave the same net cash. Internal transfers never count as external income or expense. Compare these books with actual counts and provider statements separately.

PR #72 passed 132 tests, bilingual mobile checks, Windows checks and Android debug build. The synthetic D1 recovery drill restored three closed periods after simulated archive loss and verified equipment disposal, depreciation, loan principal and interest. This does not verify off-account retention or a live restore.

Mill owner → General ledger → Equipment, loans and capital. See opening principal, borrowing, repayments, interest and remaining principal per loan, including loans paid off this period. Equipment shows opening value, purchases, depreciation, disposal proceeds, gain or loss and closing value. A separate elapsed-month calculation checks the monthly postings at close and recovery. Straight-line charges start at the end of the first month after acquisition and exclude the disposal month. Paid interest is operating cash, principal is financing and equipment cash is investing. No new entries or changes to staff reports.

PRs #70 and #71 passed combined CI with 130 tests and synthetic restore. Public staging revision 6776a96f9bd1 verified. Signed-in staging, signed packages, physical devices, independent retention and live alert delivery remain separate release checks.

Mill owner → General ledger → Customer and supplier statements. Search by name or period entry (lot, record ID or settlement reference). The selected period shows opening debt, gross sales including recorded VAT or wheat purchases, immediate payments, settlements and running amounts due. Fully paid activity stays visible. Registered buyers use their ID. Other names, including imported opening debt, group by exact spelling and direction only, so check namesakes against individual records. Own-shop movements are excluded. Branch close and recovery check the movements against receivables and payables and compare each outstanding invoice. Only unpaid purchases enter payables. No changes to staff reports, stored records or sync.

PR #68 passed 124 tests and synthetic restore after correcting the shop reference and required bran in test fixtures. Staging and production acceptance remain separate.

Online mill owners can open Close accounting period to compare the ledger, production and shop stock, income and cash before confirming. Resolve open reviews and any differences first. These checks use the loaded branch data. The server repeats them against the current journal. Close and account-code changes are confirmed against the refreshed owner record, including branch, actor, request ID and exact change. If confirmation is unavailable, refresh and inspect the closed date or account code before retrying. These actions are never queued offline. No changes to previously closed periods or staff permissions.

Mill report access changes use the same online owner save lock as closing. After a lost response Factory checks the branch journal for the owner's exact change, then checks the active staff list for that request and permission. A later change overrides an earlier confirmation. If uncertain, choose Show staff and check the current permission before trying again. Grants and removals are never queued offline.

Mill owners → Flour mill report → Batch sales and remaining stock. Search by original batch, including production from earlier months. This period's gross profit uses sales excluding VAT less the actual rounded cost sold. Factory and own-shop stock carry separately at cost through repeated returns. Payments added to an earlier held batch affect only their own period onward. Zero-value rows with no monetary movement are omitted. Close and isolated recovery compare opening and closing factory and shop values, wheat purchases and usage, paid production costs, dispatches, returns, sales and cost sold to the ledger. No stock adjustments or new staff steps. Signed-in staging and physical device checks remain pending.

If sign-in succeeds but branch access, workspace files or offline enrollment checks fail, Factory attempts sign-out before allowing another attempt. An empty staff assignment denies entry. Owners can still set up a new workplace. Missing workspace files offer a manual reload. A failed sign-out warns the user to close the app or tab. The synthetic packaged client drill drops the first branch request, checks that no workspace opened or records were sent, then retries sign-in. No queued records are discarded. Physical acceptance remains separate.

PR #65 staging check passed on retry for client 86fbde238abe after a missing demo chunk on the first attempt. Verified 19 public files and unauthenticated API rejection. Mobile and Windows CI passed. Signed-in acceptance, signed installers, physical devices, off-account recovery and failure notification evidence remain pending. No production web target confirmed.

Mill owners can expand Salary and fixed expenses under Profit and loss. Each schedule carries its own opening amount, cost for the period, payment and closing advance or unpaid amount. One-time expenses stay separate. Scheduled payments can settle prior costs without reducing profit again. Close and isolated recovery compare schedule movements against wages, operating expenses, payments, advances and unpaid balances. Delegated reports exclude names and schedule detail. No change to posting dates, saved entries or staff input.

The 320px mill browser drill exercises the owner ledger in English and Amharic on the local synthetic shell. It checks a one-gram bran shortage, filters the row out, confirms closing stays blocked, corrects the count, checks 175 ETB cash and captures the December close date without submitting it. Run with `node checks/offline.cjs --mill` and separately with `--mill --webkit`. API tests cover the actual close. Signed-in staging, physical devices and production remain separate gates.

Mill sync checks the Ethiopian business day of wheat use, sale or own-shop dispatch against the lot's approval day. Earlier dates go to owner stock review once, with no stock or financial posting. Check the device date and original documents before resolving. Same-day processing still requires a released lot. Historical entries remain unchanged.

Owner → General ledger → Stock at cost → Count stock compares optional kg counts to the selected end date. Enter flour and bran separately, and each shop dispatch by reference. Differences or invalid entries block the close button even when filtered out. Blank means unchecked. Counts stay in the open screen only, never change records and are excluded from exports and backups. Signed-in staging and physical-device acceptance remain pending.

Delegated monthly reports now split net cash movement into operating, investing and financing totals without sending private journals. Closing the panel, hiding the page or disconnecting clears both the report and staff list, including late replies. Reopen and request a fresh online check. Owner grants still require server confirmation. Synthetic coverage includes equipment bought with loan funds and a delayed report on a shared screen. Signed-in device acceptance remains pending.

Mill owners can open General ledger → Account activity to trace debit, credit, counterpart and running balance by business date. Same-day postings preserve journal order. Period accruals appear at the reporting cutoff. Next month to close selects the earliest unclosed month with financial activity, then advances one month at a time, including months carrying balances. The API rejects skipping ahead, even after an earlier reconciliation failure. Prior closes remain replayable. Sync all devices before closing.


Equipment, loans and capital → Sell or retire equipment. Owner selects a purchased asset, enters cash proceeds (zero for retirement), a reason and a unique reference. Confirm the book value and gain or loss. Stops depreciation before the disposal month, removes cost and accumulated depreciation and classifies receipts as investing cash. Only fully settled transactions without a separate VAT component are supported. No automatic tax treatment, sales on credit or partial disposals. Update all clients before use.

Online mill owners can record partial or full sales VAT payments with a unique payment reference and funding account. The entry reduces VAT payable and liquid funds, leaving profit unchanged. The ledger compares receipt tax, payments and outstanding VAT across period boundaries. Only record actual payments once. No purchase credits, filing, money transfer or statutory certification. Update clients before use.

Mill owners see the weight and share for every selected lot before recording a split production payment. The mill report separates wheat cost from the full batch cost. Expand a production run for payment dates, references, original totals and amounts allocated through the report cutoff. Average cost per kg uses combined flour and bran output. Display rounding never changes inventory valuation.

New mill closes and isolated recovery compare ledger balances with the production report for sales after VAT, flour and bran cost of sales, profit, depreciation, paid interest and both cash directions. A disagreement blocks acceptance. Synthetic API coverage combines the demo with equipment, loan and owner flows, retries, two closing dates and an encrypted in-memory restore. Live signed-in acceptance and independent backup evidence remain outstanding.

Mill owners online → Equipment, loans and capital. Record owner contributions and withdrawals separately from sales and operating costs. A loan payment uses total paid including interest. Optional interest is expensed on payment, with principal classified as financing. Confirm the split and do not also enter an expense. Earlier principal-only entries remain unchanged. Interest does not accrue automatically. Owner movements reconcile to capital and financing cash flow. This assumes a single owner capital account. Use updated clients before posting.

Online mill owners can record fully paid equipment and principal borrowed or repaid under Equipment, loans and capital. Use separate references for each transaction. Equipment is assumed ready at purchase, with zero residual and straight-line depreciation at each month end from the next month (1–600 months). General ledger shows book values, outstanding principal, depreciation, operating, investing and financing flows. These internal statements exclude automatic interest and tax depreciation. No statutory claim.

Mill owners can split a single paid production overhead across up to 50 held batches in Paid batch cost. Total flour and bran weight determines each share, with cumulative rounding in production order. The payment reduces funds once. Do not also record it as an expense. Unpaid overhead and allocation of existing expenses are excluded. Update clients before using shared costs so older readers cannot assign all cost to the first batch. Statement access ignores duplicate grants after revocation.

Paired service archive exports can now be compared and restored in memory before retention. See the paired archive drill in docs/RECOVERY.md. Live evidence remains pending.

### Factory release evidence · 29 December 2026, 16:10 EAT

Owner dashboard evidence confirms scheduled production archive and replica objects at the same path (237 bytes each plus 177-byte markers), one successful invocation each for snapshot and monitor, and staging build 6ddb4ca1be7c with staging D1. Public walkthrough balances matched. Independent retention, isolated restore of a real copy, failure notification delivery, signed clients, physical devices and authenticated staging remain unverified. The web Worker was subsequently created on 30 December as a private placeholder. Do not create services or deploy to the snapshot, monitor or staging Worker as a substitute. Confirm the dedicated web target, current schema, Firebase settings and first-release rollback before publishing.

### Independent retention verification · 29 December 2026

On a trusted Linux host, store each encrypted service archive as YYYY-MM-DD.nvfs in a private directory outside the Factory Cloudflare account. Use the authenticated UTC date and keep the key separate. Run `node --import tsx checks/checkRetention.ts "$SOURCE" "$PRIVATE_DIRECTORY" "$DAYS" < "$KEY_FILE"` with the exact snapshot source and an explicit retention window of 1–366 days using one key. The required day advances at 01:30 UTC (04:30 Addis Ababa). Each point must authenticate and restore into a fresh in-memory SQLite database with mill reconciliation. A missing or invalid day returns nonzero. Monitor both failure and absence of a scheduled result externally. No transfer, scheduling, deletion or alert delivery is performed here. A one-day check cannot establish longer retention. Manual exports are excluded.

### Mill service recovery checks · 29 December 2026

Before committing a new isolated SQLite recovery, the server recovery tool rechecks each mill close against its original journal prefix and reconciles the snapshot month through the Ethiopian local business date of the archive. It compares replayed lot quantities with ledger holdings, including flour, bran, returned stock and outstanding shop dispatches. Unmatched journal rows or reconciliation failures reject the new copy. Preserve the encrypted source for investigation. This local check neither restores a live service nor proves independent retention or alert delivery. Manual exports remain separate.

### Mill reconnect and stock confirmation · 29 December 2026

A successful sale or own-shop dispatch stays pending until the refreshed branch snapshot confirms the operation ID for that user. Retry sync with the same ID if a read is stale. Do not enter the sale again. The prepared shift also rejects malformed stock before replacing its encrypted copy. Review responses remain separate from accepted sales. Synthetic API checks cover a lost reply, stale read, retry and final ledger for both prepared and signed-in sales. Physical devices and authenticated staging still need verification.

### Mill demo readability · 29 December 2026

The white step card now sets its own dark foreground inside the blue panel. The metric labels and values can wrap independently. The synthetic Chromium check exercises all six steps in English and Amharic at 320 and 390 CSS pixels, including the payment selector. It requires Chrome in CI and skips locally if no browser is found. Physical device and authenticated staging checks remain separate.

### Mill sales and cash reconciliation · 29 December 2026

Owner → General ledger → Sales by VAT rate groups sales including credit by the recorded rate, rounding per receipt. No recorded VAT implies no tax classification. This is an internal summary only. Receipts and payments separates collections, supplier settlements, purchases, batch costs, wages and other payments across cash, bank and mobile. Internal movements are excluded. Closing checks compare both breakdowns with the journal. The mill report retains journal allocation order for late offline entries while filtering sales by business day. Verify on staging with sample records before release.

### Mill invoice reconciliation · 29 December 2026

Owner → General ledger → Balance sheet → Open customer and supplier balances. The selected end date determines remaining amounts after partial payments. Age uses elapsed days since purchase or sale, not overdue days. Opening debt stays separate because the original invoice date is unknown. Search filters detail only. A missing invoice, wrong direction, stale prior balance or excess settlement blocks reconciliation and new closes. Staff statements remain aggregate only. Verify with synthetic staging accounts before release.

### Mill gross profit by product · 29 December 2026

The mill report shows flour and bran cost of sales and gross profit separately. Sales exclude included VAT. Costs follow actual lot withdrawals including shop returns. Operating expenses stay at branch level. A completed batch shows its margin through the selected end date, excluding later sales and direct costs. Synthetic check in minor units: 100 wheat plus 10 power splits 73 and 37, producing 27 flour and 3 bran gross profit. Live verification remains separate.

### Mill stock reconciliation · 29 December 2026

The mill report follows the journal’s cost allocation through own-shop dispatches and returns, including movements before the selected period. A synthetic 100-cent lot split three ways assigns 33 cents to the shop, 34 to the next sale and 33 to the returned stock. Dispatch alone earns no revenue. The staging demo opens the receipt at the sale step. Device and authenticated release checks remain separate.

### Staging walkthrough · 29 December 2026

On the staging sign-in page choose Try the flour mill demo. Follow six steps from wheat intake through the daily result. Switch between partial and full at sale. Compare 195 ETB liquid funds and 22 receivable with 217 ETB and zero receivable. Both yield 27 ETB profit. Sample receipts use a demo branch label. No authentication bypass, customer data, uploads or database writes. This client-only rehearsal does not verify authenticated staging, device sync or live backups.

### Mill chart of accounts · 29 December 2026

Online owner → General ledger → Through today → Account code. Select the account and enter a unique 3–8 digit code. Changes apply to reports ending on or after the business day of entry, including authorized staff statements. Earlier reports retain their codes. Only codes change. Fixed account classifications and posting rules protect past amounts. Pending offline operations must sync first. Validate live staging and physical devices separately.

### Mill recovery acceptance · 29 December 2026

The isolated encrypted D1 drill uses the same sample transactions as the customer demonstration. After simulated primary loss, retain the secondary archive and restore into a new local database. Verify exact journal order, actor, identifiers, amounts and the whole ledger. Expected ETB totals include 27 profit, 195 liquid funds, 22 receivable, 50 supplier debt, 12 VAT, 60 mill stock and 12 shop stock. This exercise does not establish live backup execution, independent storage, alert delivery or device recovery. A manual branch export cannot restore the service.

### Customer demonstration · synthetic branch only

Compare the staging banner with the first 12 characters of the merged commit. Unknown or older builds require verification. The banner identifies the client only. Use tests/millCustomer.test.ts as the local API rehearsal. Start with 200 ETB cash, buy 100 kg wheat for 100 and pay 40. Approve, mill 80 kg flour and 20 kg bran, record 20 power and approve both lots. Send two 10 kg bags to the own shop and return one. Sell four bags to a wholesaler for 92 including 12 illustrative VAT. Collect 50 now and 20 by mobile later. Pay the supplier 10 and record 5 transport. Expect 22 receivable, 50 payable to supplier, 12 VAT, 72 stock including 12 at shop, 27 profit and 195 liquid funds. Repeat on staging before sign-off. No live or device verification implied.

### Delegated mill statements · 29 December 2026

Owner → Financial report access → Show staff. Enable monthly totals for an accepted branch invitation. Refresh the staff workspace to view reports. Access includes prior months, salary totals, profit, trial movements and balances. No journal, attachments, close or posting privileges are granted. Removing permission blocks subsequent requests, not information already viewed. Reinvitation requires a fresh grant. Changes require a current revision and use the existing branch journal. Only use online. Never store delegated reports in shift data. Verify with two signed-in staging accounts and a separate branch before release.

### Profit to cash · 29 December 2026

The owner ledger bridges profit to net operating cash using changes in customer balances, inventory including shops, prepayments, supplier obligations, accruals and VAT. Opening equity plus period earnings must match closing equity. These controls assume no financing or investing transactions beyond opening balances. No indirect overhead, dividends or fixed asset accounting is inferred. Synthetic example in ETB: 55 profit minus 40 receivables and 60 stock plus 50 payables and 15 VAT gives 20 cash growth. Compare with actual accounts before close. Staging evidence is pending.

### Direct production payments · 29 December 2026

After recording production, sync and use Paid batch cost as the online mill owner before either output is released. Record each actual direct payment once with its own reference. Exclude scheduled salaries, general overhead and anything already expensed. Payment debits finished inventory and credits the selected account. Flour and bran share the cost by weight. No automatic payroll or indirect overhead allocation. Existing batches without these payments retain their previous cost. Demo in ETB: 100 wheat plus 20 power produces 80 kg flour and 20 kg bran. Sell 40 kg for 80 and send 10 kg to the shop. Expect 48 cost of sales, 32 margin, 12 shop inventory and 60 remaining at the mill. Verify on staging before pilot.

### Mill release checklist · 29 December 2026

- [x] Development includes opening debt, payment accounts, internal transfers, stock valuation, accruals and owner statements. Direct payments are optional. Only newly paid production overhead can be split.
- [ ] Verify month close on staging with synced synthetic records. The API checks the selected closing date for stock, payments, outstanding invoices and the balance sheet before append. Optional physical counts remain local. Check earlier months individually.
- [ ] Complete finance permissions, account configuration and production cost review. Reconcile the customer scenario including taxes and returns before release.
- [ ] Verify signed installer availability and disconnected startup, retry and reconnect on iOS, Android and Windows separately.
- [ ] Confirm scheduled encrypted backup, independent retention, failure alert and isolated restore evidence. Manual exports do not satisfy this check.
- [ ] Record staging build ID, schema compatibility, isolated production target and rollback version before deployment. Verify health after release.

### Mill stock at cost · 29 December 2026

Owner → General ledger → Stock at cost shows closing quantities and material values for wheat, combined flour and bran batches, dispatched stock and returns. Search by lot, supplier, shop or event ID. Filtering keeps the full batch value. Staff screens are unchanged. Cost follows accepted journal order with cumulative rounding and business-day cutoffs. Production overhead is excluded. Reconcile with physical stock before close. Impossible negative positions flag the closing screen. Synthetic example uses 101 cents for 3 kg, consumes 2 kg, then sells 0.5 kg bran and 1.5 kg flour. Expect 34 cents wheat and 67 cents cost of sales. Staging, physical devices and live recovery remain separate checks.

### Mill closing checks · 29 December 2026

Open General ledger → Check closing balances. The owner can compare cash, bank and mobile balances with actual amounts in ETB, including cents. These optional inputs are temporary and never post adjustments. The screen blocks closing for entered differences or a mismatch between the ledger and the branch payment and invoice records through the selected date. This UI check cannot verify external statements, missing transactions or unsynced devices. Sync before closing. Synthetic coverage includes partial payments, date cutoffs, unmatched collections and decimal input. Next verify staging, recovery and physical devices separately.

### Mill account transfers · 29 December 2026

Sync all devices first. The online owner records a completed cash, bank or mobile money transfer with a unique branch reference. This records no external payment instruction. Fees require a separate expense. Book balances exclude pending work. The server rejects duplicate references, identical accounts and transfers above the recorded source balance. The journal debits the destination and credits the source. Cash flow excludes both legs. Synthetic check in ETB starts with 100 cash, deposits 80 and moves 30 from bank to mobile. Expect 20 cash, 50 bank, 30 mobile and zero profit or net flow. Live recovery and device checks remain separate.

### Mill opening balances

Before first close, the online owner can enter the outstanding part of each legacy customer or supplier document once per direction and branch. Use unique references. Exclude transactions already captured. Entry date is the statement registration date. The ledger offsets opening receivables and payables against opening capital without sales, VAT, purchases or cash movement. Settle through balances. These unlinked amounts do not count toward registered wholesale limits. Synthetic example in ETB: 100 due in, 30 due out, collect 40 and pay 30 via bank. Expect 60 due in, 10 bank, 70 capital and zero profit. Device and live recovery verification remain separate.

### Product VAT rates · 29 December

Online mill owners can configure separate inclusive rates for flour and bran. Both percentages are required. Zero means no VAT amount. Confirm applicable rates with a qualified local accountant. Prices are gross and posting rounds tax once per sale. Existing receipts and transfers are unchanged. Before configuration, optional owner-entered VAT still works.

Sync all devices before changing rates and renew shifts afterward. Sales staff see rates without owner notes. The server checks the rate against the lot. Mismatched timestamped offline sales go to owner review without automatic repricing. Reconcile the provisional receipt, money and stock before recording a correction. Internal receipts are not certified fiscal invoices.

### Mill month close · 29 December

Online owners can select a completed Gregorian month in General ledger and close through its last day. Reconcile opening balances and all earlier periods, sync every device and resolve pending reviews first. Closing is cumulative and irreversible in this version. A stale journal count rejects the request. The audit event retains the date and actor. There is no automatic year-end equity transfer.

Late timestamped device operations for a closed period are retained for owner review without changing the closed journal balances. Review does not post a correction. Confirm stock and cash before recording any necessary current-period adjustment. Old-period skips, stops and new opening funds are blocked. Paying an existing obligation in the open period is allowed. Historical imports stay separate.

### Starting unpaid costs · 29 December

Mill owners can choose Add expense → Daily or Monthly → Unpaid while online, including salary schedules. The first installment is due on the entry date. The schedule creates no payment. Fixed expenses shows accrued unpaid costs or advances separately from the installment amount. Mark paid only after paying the full installment. A monthly payment before month end can leave a prepaid balance until the remaining days accrue. No payroll remittance or statutory deductions are performed.

### Mill recurring costs and salaries · 29 December

Add expense defaults to a paid schedule. Choose daily or monthly and optionally mark salary. The first scheduled amount covers its full Gregorian month or first day. Monthly amounts accrue by calendar day with cumulative cent rounding. Daily plans accrue once per active date. Skip excludes the specified service period and stop excludes periods from its due date. Both can restate earlier estimates. Existing untagged plans remain general expenses.

The owner ledger and mill estimate share the schedule calculation. Payments reduce the obligation through the chosen account. A schedule paid ahead is shown as a prepaid asset separately from unpaid schedules. Journal accruals summarize the selected interval at its end. Prior payments and charges carry into opening balances. No automatic money transfer, payroll deductions, employee tax filing or statutory certification. Period locking and qualified accounting review remain outstanding.

### Mill payment accounts and opening capital

Owners may record positive opening owner funds once per account, before all trading activity. Do not include loans, invoices or inventory. This affects the opening balance and capital only. The audit history retains entry time. Purchases, sales, settlements and expenses use cash, bank or mobile money. Existing data defaults to cash. No external payment is initiated. Cash flow combines these accounts. Noncash opening balances, finance delegation and period closing remain release requirements.

### Mill accounting · owner preview

The ledger replays one authorized branch journal in integer cents. Each source ID posts once. Select dates to inspect carried balances, debit and credit totals, cash movement and results. Wheat cost follows input lots and is allocated by combined output weight with cumulative rounding. Shop transfers carry inventory cost only. Returns bring that cost back. Gross invoices include any specified VAT. Collections clear balances. Legacy payments assume cash. One-time expenses use payment date. Historical imports and subscription payments do not post.

See the current release checklist above. No statutory or fiscal certification.

### Dispatch during a connection interruption

The signed-in retry queue reserves both sales and own-shop transfers. Unconfirmed wholesale debt reduces available credit locally. Confirmed IDs prevent double deductions after a lost response. The server remains authoritative. If another tab changes the queue, refresh before trying again and check the pending reference first. This does not reserve stock on other devices. Physical device verification remains pending.

### Retaining a D1 recovery point outside Cloudflare

The D1 monitor compares both encrypted files and selects the newest marker by creation time within a day. The local retention tool authenticates one D1 JSON export before writing a new encrypted file. It does not schedule off-account transfers or send alerts. See docs/RECOVERY.md for the procedure. Synthetic evidence is separate from a live recovery.

### Offline mill dispatch

After online enrollment or Sync and renew, owners and sales staff can select existing own shops and wholesalers during an encrypted shift. The encrypted directory stores names, IDs, types and remaining wholesale credit at renewal. Sales staff can accept partial payment. Only owners may grant full credit. The device subtracts pending debt. The server rechecks credit at sync and sends conflicts to owner review without posting stock, cash or debt. Check sync before releasing goods on credit. Older shifts require renewal for credit. Pending transfer notes are provisional. Reconnect and sync with the same account and branch, then check for stock conflicts before relying on a note. Registration and returns require online access. Existing shifts need renewal to pick up destinations. Physical device checks remain open.

### Flour mill dispatch

Owners register branch destinations online under **Register shop or wholesaler**. Choose a destination during sale entry. Own shops receive a transfer note and factory stock decreases without cash, sales or customer debt. Returned quantities reference the original note and require a new batch and inspection. Sent less returned is not shop inventory. No shop-side sales are tracked.

Independent wholesalers use normal receipts and collections. Optional credit limits apply to linked invoices only. Direct sales remain separate. Optional VAT is included in the entered price and excluded from mill revenue for margin estimates. These are internal records, not certified tax invoices. Registration requires an online connection. No remote migration or device verification included.

Production web release preparation · 28 December 2026

The dedicated production D1 schema was initialized with migrations 0001–0003 and verified empty with eight tables, three triggers and three application indexes. Firebase Spark password authentication is enabled. The Worker configuration is prepared only. Keep staging on its current configuration.

Use npm run build:production for production Workers Builds on main. Set the production Firebase web client variables in the build environment. Verify the app ID and public client key against the production console separately. Pin FACTORY_RELEASE_SHA to the reviewed main commit only after verifying staging, independent encrypted recovery, alerts and rollback. Run node checks/production.cjs again immediately before deploying with wrangler.production.json. The guard checks configuration and commit identity only. It cannot verify operational evidence. Do not enable unattended deployment or use staging native builds for production.

Journal sync requires a positive acknowledgement with the original operation ID and explicit review status. Missing or mismatched confirmations retain encrypted entries. Retry with the same account and branch after the connection recovers. Never re-enter the sale. Upgrade the API before distributing clients. Rolling back to an older API pauses new-client sync until matching responses return. Physical device confirmation remains pending.

Mill owners can select Last month (Gregorian) or a custom range and expand Net cash for this period. Cash includes payments and collections on their actual dates. Estimated operating profit includes invoiced sales and monthly allocations. Synthetic coverage includes leap February and late salary payments. Physical phone verification remains pending.

Mill owners can use Add expense → One time, Daily or Monthly online. Saving records the first payment today. Use distinct notes for separate schedules. Fixed expenses shows the next unpaid date per schedule. Refresh after midnight. Confirm each payment once, skip an unpaid occurrence or stop future repeats. No automatic debit or cash entry. Gregorian months use the original day or the last available day. Daily cash follows payment dates in Ethiopia. Estimated operating profit spreads monthly costs across every day of each Gregorian month from the first payment month, including days before payday. This month includes only elapsed days through today. A full month counts exactly once. Late payments affect cash only. Skip excludes that month and Stop ends allocations from the next unpaid month. These actions can revise historical estimates. One-time and daily expenses still count on payment dates. Offline expenses remain one-time. Physical device verification pending.

Tap Stock to show or hide batches. It starts collapsed online and expanded on an unlocked offline device. The count includes all listed batches.

Activity groups by Addis Ababa business date, including offline records synced later. Only one day renders its entries at a time. Synthetic tests cover midnight and late sync. Physical phone verification pending.

Daily cash uses dark text on its white panel, with the selected date visible when collapsed. The blue total covers all time. Verify both states on a physical phone. No calculation changes.

Mill checkout opens the matching internal receipt after save. Staff and owners can take positive partial payments. Zero-payment credit and later collections remain owner-only. Verify physical printing separately.

Record forms now have a fixed Home and Back bar, unsaved-change confirmation, Save & Return and Save & Add Another. A failed local save retains the draft. A pending online submission returns to the sync list. Test navigation and safe-area spacing on physical phones separately.

Owner-created staff usernames are available for Firebase clients. The local role simulator keeps invitations. Synthetic UI and isolated Worker tests check owner enrollment, sales access, rejection of unrelated identities and revocation. No migration. Verify a real Firebase account on staging before customer use. In-place password reset is not implemented. See README for replacement and offline safeguards.

Staff onboarding now prioritizes pending invitations over factory creation. A read-only refresh reconciles membership after an interrupted acceptance. Synthetic UI coverage includes a late invitation and lost confirmation at a mill sales desk. No change to authentication or offline enrollment.

Client validation passed in [run 52248908741](https://github.com/abdmoh10/netvibe-factory/actions/runs/52248908741) including Windows restart, Android debug assembly and mill offline Chromium and WebKit drills. No installers distributed. Use checks/stageHealth.cjs for the separate public staging check. Authenticated access, independent backup retention, real device installs and production rollback remain separate gates.

Prepared mill devices can display provisional sale copies while offline. Synthetic two-bag retry test checks the same ID and remaining stock after a lost response. Confirmed history stays outside the encrypted device snapshot.

Mill sales staff can reprint their latest 20 confirmed branch sales online. Synthetic multi-role shift covers wheat intake, quality release, flour and bran production, two sellers and idempotent retries. Still verify live staging, device printing, production isolation, backups and rollback before release.

Mill owners can search confirmed sales and print individual internal copies with original amounts and lot details. Verify native printing and physical printers separately. No schema change.

Mill owners can now search credit invoices by receipt, party, lot or ID and see each remaining balance after payment, including fully paid invoices. Verify with a mill owner on a small phone. No schema change.
Staging infrastructure partially provisioned. No production deployment.
To conserve usage, start from the last verified commit and review changes relevant to the next task. Batch related edits and run the full required checks once per batch. Repeat only for changed code or a failed check.
The mill report now estimates period results using sales, wheat cost allocated by output weight and recorded expenses grouped by note. The allocation method is provisional pending mill owner feedback.

Mill owner pilot · Credit sales and wheat purchases, receipt history, stock by status, bag equivalents and completed batch material margin are included. Next, verify deployment compatibility and run a mill-specific customer pilot. No real customer records were used.

Flour mill priority — owners can view wheat intake and cost, milling runs, extraction, weight differences and separate flour and bran sales by date. Next, verify the workflow with a mill owner on an older phone.

The Worker validates sign-in and issuance times. The isolated staging drill checks every public shell file against the build digest. Next, verify live sign-in and installed clients after staging deployment is authorized.


Interrupted payment reviews now offer a read-only status check in English and Amharic. The synthetic UI test loses the approval response and verifies a single submission. The selected ID stays in memory only. Real billing policy and device checks remain pending.

Owners can renew expired pending invitations with a new ID for seven days. A synthetic boundary test covers stale links, repeated requests, active staff and other branches. The billing query now checks reviewer access when reading pending transfers, including when access changes during loading. Next, verify the bilingual staff flow on physical devices.

CSV imports now check for an exact match after lost confirmation. Owners can repeat the read after reconnecting without sending a second import. This check is available while the preview stays open.

The bilingual owner CSV preview groups counts and known amounts by record type. The simulated owner workflow confirms two sales and blocks a duplicate upload. Next, check readability on an older phone with an Amharic spreadsheet.

The backup watchdog checks the exact success value and upload time. The local storage drill covers empty, incorrect and oversized values followed by a successful monitor run. External alert delivery still needs verification.

Backup monitoring now rejects duplicate object versions across the primary and replica. The isolated storage drill checks that two bindings to one bucket leave the previous success heartbeat unchanged. Independent retention and alert delivery still require staging verification.

The service backup monitor, download reader and decryptor share the same size limits. Synthetic checks cover empty payloads, oversize files and the maximum allowed size. Next, verify alert routing and retention in an authorized isolated environment. External notifications remain unconfigured.

Offline reads now recheck shift time after storage access. Writes recheck it inside the transaction after encryption. The synthetic expiry test verifies that a late expense is rejected and the two earlier entries survive reopening.

Offline access now cancels an unfinished unlock and clears the password when the page is hidden. The browser drill checks that private stock stays hidden and a fresh unlock recovers the pending sale.

Offline readiness now detects damaged cached files and unconfirmed repair writes. This checks public app files only. It does not change encrypted branch records. The persistent WebKit test timed out once waiting for unlock during concurrent checks and passed on a separate rerun. The cause remains unconfirmed.

Linux WebKit recovered a pending synthetic sale and the correct stock after a browser restart with the API disconnected and static files available. Full offline cold startup remains unverified in persistent WebKit. Next, verify the installed Home Screen app after an offline device restart on iOS.

| Phase | Implemented | Evidence |
| --- | --- | --- |
| Foundation | Bilingual React shell, five roles, Hono API, local SQLite and D1 adapter | Anonymous, foreign tenant, unassigned branch, privilege and financial redaction checks |
| Inventory and production | Supplier lots, inspection holds, expiry, batch consumption, flour and bran, bread, milk process reference, customer sale, cascading block | Three industry lifecycle tests, yield and stock checks, concurrent sales test |
| Finance and interrupted connections | Owner cash summary, expenses, manual transfer reports, persistent scoped retries | Duplicate reference and cash separation tests, simulated storekeeper in jsdom with lost response, language switch and single delivery |

Clean Node 24 install, lint, strict TypeScript, 21 automated tests and both bundles passed locally. Vite reports removable third-party Zod annotations. A replacement Chromium executable passed the separate mobile checks at 360 px. No physical device, novice user, native-language reviewer, live Firebase token or remote D1 tests yet. GitHub CI is separate from local evidence.

## Next work before pilot

1. Bakery owners can save branch recipes. The simulated form test checks scaling, shortages and final stock. API and domain tests cover role restrictions and mismatched quantities. Branch owners can define product-specific sales packs. Tests cover all four products, cross-branch isolation, invalid quantities and a simulated pack sale. Saved recipes currently require one lot per ingredient and a new name for revisions. Bakery now supports a flour lot plus up to 12 approved yeast, sugar or salt lots, optional waste within the total consumed weight and recall by any ingredient. A regression test covers failed draws, cost and yeast recall. Owner material costs allocate purchase cents by cumulative usage. Mill and dairy show input differences separately. Validate inspections, process records and recall procedures with qualified factory staff. Current manual references alone cannot establish food safety. Owner reports now list affected sales, including fully sold bran. Contact and resolution tracking remain manual.
2. Decide access policy and real prices before enforcing subscriptions. Cash totals assume paid transactions and exclude subscriptions. No accounting ledger or profit calculation.
3. Verify offline startup and revocation on real devices. Use separate browser profiles. Dates display in both calendars but entry uses Gregorian dates. Review Amharic and test real novice workflows.
4. Verify separate staging authentication, permissions, rate limits, D1 compatibility, backup recovery, journal growth and concurrency under load. Introduce bounded snapshots before scaling. No production actions without explicit approval. Android and Windows follow web validation.

### Phase 5 · setup

Added Firebase registration UI, one factory per founding account in this prototype, branch creation, scoped in-app invitations, acceptance and removal. SQLite API tests cover wrong-account claims, cross-branch access and revocation. Firebase email delivery is unverified. No production decisions on pricing or entitlement enforcement.

### Phase 5 · billing

Added separate plan administration, manual review, one pending report per factory, reference deduplication, reviewer identity, no self-approval and calendar-month renewal. Pricing is synthetic only. No payment gateway, receipt uploads or subscription lockout. Legacy demo branches retain the earlier report action. New factories use Subscriptions. 

### Phase 6 · interrupted sales

Ordered, user/branch/role-scoped retry queue with automatic reconnect and local reservations. Confirmed sale IDs prevent double deduction after a partial replay. Multiple queued entries are enabled for sales only. Browser test covers owner setup, second branch, invitation, language switch, reviewer approval and two offline sales followed by reconnection. Local data is not protected from another person with access to the same browser profile. Device-wide stock cannot be guaranteed offline.

### Next task

Phase 7. Validate the built application on isolated staging with synthetic accounts. Test large branches and snapshot-based replay before scaling. Check bilingual errors and small screens. Use synthetic fixtures. Separate staging configuration, real food process validation and any production action remain pending.

### Branding and startup performance

Keep the supplied NetVibe branding, bilingual mobile-first layouts and low-bandwidth budget in all future phases. The local gzip estimate for the sign-in page dropped from 140,799 to 88,261 bytes including branding. It excludes Firebase login and authenticated workspace downloads. Local Chromium with 500 kbps download, 300 ms latency and 4× CPU slowdown reached the email field in about 2.25 seconds. No horizontal overflow at widths 320, 360, 768 and 1200. Mobile scenarios and 21 automated tests passed. Actual older phones and production networking remain unverified. Next continue phase 7.

### Required offline platform milestones

Follow [the offline delivery plan](OFFLINE.md) during phase 7 and packaging. Reopening offline after initial setup is required on every platform. Chromium tests cover interrupted sales and private offline relaunch. Physical device verification remains open.

- [x] Shared persistent branch data, offline unlock and multiple operational workflows in the web prototype
- [ ] Installable iPhone and iPad PWA with offline relaunch
- [ ] Android APK with offline relaunch
- [ ] Windows desktop .exe installer with offline relaunch
- [ ] Device-specific restart, upgrade, isolation and reconciliation evidence

### Historical entry and recovery

Owner-only historical records, month filtering, short text report import, manual encrypted branch downloads and isolated SQLite recovery are implemented in development. Local lint, TypeScript, 23 tests and both builds passed. Tests covered report import in a simulated form, access isolation, unchanged balances, failed decryption, refusal to overwrite and successful journal reconstruction. No live backups or remote restores were performed. See [recovery plan](RECOVERY.md) for automation, CSV, original attachments and recovery drills still needed. Continue phase 7 with those requirements and docs/OFFLINE.md.

### Bulk history and backup checks

Implemented bilingual owner CSV template, preview, issue list, explicit confirmation, all-or-nothing branch journal insertion and read-only local .nvf verification. Verified 26 automated tests, lint, typecheck, web and Worker builds. A 360 px Chromium run imported a report, downloaded the encrypted journal and reopened it for comparison. Synthetic local SQLite only. No real backup storage, device recovery, original attachments or direct Excel workbook support yet. Next prioritize automated backup preparation and isolated restore drills under docs/RECOVERY.md, plus the open phase 7 and offline milestones.

### Server snapshot preparation

A separate scheduled Worker now encrypts all eight application tables and reads back each object before writing a verification marker. A local recovery tool restores a new database and replays each branch. Clean install, lint, strict TypeScript, 30 tests, three builds, simulated 360 px browser flows and an isolated Miniflare D1/R2 scheduled invocation passed. Tests covered cross-tenant table fidelity, corrupted storage, incorrect keys, schema changes, journal gaps, trigger behavior and overwrite refusal.

There is no deployed timer, independent live archive or notification channel. The current implementation buffers up to 8 MiB of serialized data. See docs/RECOVERY.md. Next continue offline startup and bounded session recovery per docs/OFFLINE.md. Keep monitoring, retention decisions, large-data drills and private attachment coverage open before live use.

### Public offline relaunch

Added a manifest, branded icons, versioned public shell and bilingual disconnected state. Production-build Chromium test at 320 px verified a second page after the first closed with server stopped, language persistence, no API caching and reconnect controls. Clean install, lint, typecheck, 30 automated tests, builds, Miniflare recovery and mobile flows passed. Startup budget is 92,780 compressed bytes including linked icon and manifest. Background installation of the offline files uses additional bandwidth. No iOS hardware test, offline branch unlock or native builds yet. Next implement protected device enrollment and expiring offline access with user and branch isolation.

### Private offline access

Encrypted branch enrollment, shift-limited unlock, local stock validation and authenticated sync are available for a single prepared device profile. Online access is required for safety releases and account administration. Provisional limits are 12 hours from enrollment and a 10-minute idle lock. See docs/OFFLINE.md for recovery and security limits.

Offline stock, expiry and duplicate batch conflicts now go to owner review without posting balances. The competing sale test covers retry, recall tracing, owner-only closure and encrypted restore. Mobile Chromium verified a later expense synced and the resolution appeared in activity.

38 automated tests, lint, typecheck, client and Worker builds, local snapshot drill and both Chromium checks passed. The production-build offline check seeded enrollment from a synthetic API, stopped the server, reopened, recorded a sale, reloaded and verified persisted stock. The separate mobile check covered enrollment through the UI, local expense entry and authenticated sync. Initial compressed budget is 94,065 bytes.

Owner daily cash, activity and recall dates now use Ethiopian local days for synced transactions. Tests cover midnight, future clock fallback, disputed entries and mobile date selection. Device clocks remain unverified.

### Storage, access changes and staging preparation

- Encrypted ordinary retries passed a migration test with existing work, tampered ciphertext and a missing key. Scope and ordering metadata remain visible. Staff still need separate profiles.
- The browser test simulated membership removal on reconnect and verified sign-out and denial of offline unlock. Tests also covered changed roles, retained work and reauthorization. A first test run hung on a Node timer. Using the browser timer tied to the app window fixed teardown.
- Chromium recovered a missing public file and rejected content from a different build. Checks ran at 320 and 360 px using Chromium 133 on Linux.
- Journal reads use 200-row pages with a fixed upper sequence. A 402-entry test covered totals, missing records and sales privacy. The Worker still holds the replayed state in memory and sends full history to the owner. Large branches need snapshots and load tests.
- The compiled API Worker passed local signed identity, verified email, audience, authorization, duplicate write, D1 and revocation checks. All keys and accounts were synthetic. Live Firebase sign-in and HTTPS installation remain unverified.

### Isolated staging

The dedicated NetVibeFactory Cloudflare account has a new netvibefactory-staging D1 database. Console migrations 0001–0003 were verified against eight tables, three triggers and three application indexes. The Firebase Spark project with the same ID has email/password enabled and one Web app. Cloudflare lists the Factory repository. The initial build selected main and stopped because staging files were absent. Workers Builds now follows feat/factory-web on the isolated staging Worker with other branch previews disabled. The staging UI identifies the environment in both languages.

Wrangler dry run confirmed the staging bindings. The local Wrangler server could not enumerate host interfaces in the sandbox. Miniflare instead verified static assets, missing files and API authentication. Chromium passed offline reopening with a redirect on /index.html after the cache was changed to request / directly.

Next verify the live Worker and test synthetic sign-in. Validate installed iOS and older hardware before pilot. Native APK and Windows .exe builds remain pending.

### 27 December 2026 · Secondary archive drill

Optional encrypted replica support verified locally with synthetic D1 and two simulated R2 buckets. The isolated recovery drill restored the replica. A corrupt secondary copy failed the job while retaining the verified primary. Lint, typecheck, 39 tests, build and local Worker drills passed. No remote configuration changed. Next add stale-marker and missing-copy detection. Independent retention policies and alert delivery remain unconfigured.

### 27 December 2026 · Backup monitoring

Added a separate read-only monitor for missing or overdue snapshot copies and invalid verification markers. Lint, typecheck, 42 tests, build, local Worker checks and the isolated replica restore passed. The synthetic monitor drill detected a missing replica after restoration. No live schedule, alert destination, retention rule or infrastructure change. Next verify monitoring of missed check runs and recovery from damaged copies.

### 27 December 2026 · Missed checks and damaged primary recovery

The local recovery tool can select a matching replica when primary authentication fails. A separate watchdog checks the storage timestamp of successful monitor runs. Synthetic drills covered missing and overdue status, unchanged status after replica loss, refusal of mismatched recovery dates and overwrite protection. Lint, typecheck, 43 tests, build and local Worker drills passed. External monitoring, retention and notifications remain unconfigured. Next address private historical report attachments and their backup coverage. Device sign-off and native installers remain pending.

### 27 December 2026 · Private historical originals

Owners can attach one PDF, JPEG or PNG up to 64 KiB to a manual historical record. The normal workspace omits file contents. On-demand downloads recheck branch ownership. Encrypted branch exports and full server restores preserve the original bytes. The monitor logs a warning at 75% of the 8 MiB plaintext snapshot ceiling. Large archives still require separate storage and coordinated recovery.

46 automated tests, lint, typecheck and builds passed. Mobile Chromium downloaded a synthetic PNG byte for byte, verified a branch export and reopened offline. Tests covered restricted roles, cross-branch access, invalid formats, size limits, retry and isolated full recovery. No real files or remote data were used. Next verify device-specific offline installation and upgrade paths. Native packages, physical devices, independent retention and external alert delivery remain pending.

### Offline app updates

The bilingual sign-in screen now explains Home Screen setup. New service workers validate each cached file before activation. Local 320px Chromium checks rejected a mismatched update and rotated the shell version with unchanged app assets. With the server stopped, reopening required unlock and retained one pending sale and six remaining units. Lint, typecheck, 46 tests, build, snapshot drill and mobile browser checks passed locally.

Next verify actual Home Screen installation, device restart, update and sync on iOS. Android APK and Windows installer packaging and device verification remain open. Independent backup retention and external alert delivery still need verification.

### Resuming interrupted sales

The signed-in retry queue now resumes on workspace load and return to the foreground as well as reconnect. A mobile Chromium test queued two synthetic sales of three units each, interrupted writes on reconnect and simulated foreground return, checked the same operation ID and signed in again. The queue cleared and four of ten units remained. This covers browser retries only. Physical iOS suspension, installed app upgrades, Android and Windows remain unverified. Next check device-specific startup and the authenticated offline copy renewal flow.

### Offline renewal on weak connections

The bilingual renewal screen now explains when sync is in progress and how to retry an unconfirmed request. The mobile Chromium drill dropped a response after the synthetic server accepted an expense. After reload and sign-in, retry sent an identical payload and activity showed one expense. Empty renewals now use one authorized snapshot request, covered by a request-count assertion.

Lint, typecheck, all 46 tests, build, snapshot recovery, mobile browser and offline checks passed locally. Next verify installed app lifecycle and storage persistence. Physical iOS, Android APK and Windows installer checks remain pending.

### 27 December 2026 · Browser restart and backup monitoring

Added optional persistent storage with English and Amharic guidance. A synthetic sale survived a complete Linux Chromium process restart with the server stopped. Unlock showed one pending sale and six remaining units. Mobile checks simulated denial and approval. The monitor now scans both archives. A test verified that an older healthy pair cannot mask a missing newest primary when the replica survives.

Lint, typecheck, 47 tests, build, isolated snapshot restore, Worker and both browser drills passed locally. Next verify physical iOS installation and storage pressure. Android APK and Windows installer work remains open. Independent retention and external alert delivery are unverified. No live configuration changed.

### 27 December 2026 · Storage exhaustion and backup replacement

The bilingual workspace distinguishes a failed local write from an unconfirmed sync. A simulated IndexedDB quota failure left the customer field intact and the queue empty. Retrying once and restarting Chromium offline showed one pending sale and the expected six units. New R2 snapshot markers include the destination object version. The local recovery drill restored a synthetic replica, then detected a same-size replacement and a missing copy.

Lint, typecheck, 47 tests, build, snapshot and Worker drills, mobile browser and offline checks passed. Next test storage pressure during device renewal. Physical devices, iOS installation, Android APK and Windows installer remain unverified. Independent retention and external alert delivery remain unconfigured.

### 27 December 2026 · Interrupted renewal

Added bilingual recovery guidance for a full device during preparation or renewal. The mobile drill lost an accepted expense response, reloaded, simulated a quota failure while persisting the renewed copy, then reloaded and retried. All three payloads matched and the journal showed one expense. Lint, typecheck, 47 tests, build, recovery, Worker and browser checks passed locally. Next verify installed app lifecycle and physical storage behavior separately.

### 27 December 2026 · Secondary archive history

The optional REPLICA_DAYS monitor checks the most recent evidence for each requested completed UTC day. Synthetic tests covered older replica history without a matching primary, invalid markers, a missing day and invalid settings. The local storage drill verified a missing day prevents heartbeat renewal even with a healthy recent pair. Lint, typecheck, 48 tests, build, isolated recovery, Worker and Chromium checks passed locally.

No retention period was selected. Live retention enforcement and external notification delivery remain unconfigured. Next verify recovery of a historical secondary snapshot after primary expiry. Installed device checks and native packaging remain open.

### 27 December 2026 · Historical service recovery

Added an optional --at UTC check for restoring a single encrypted service snapshot. The isolated Worker drill simulated primary expiry, rejected a newer file, restored the older location from the retained replica and refused to overwrite the restored SQLite file. The synthetic source retained its newer location. Lint, typecheck, 48 tests, build, Worker, recovery and Chromium checks passed locally.

Next test recovery when a retained file is truncated or unavailable. Live retention enforcement, alert delivery and device verification remain open. No remote database or storage operations were performed.

### 27 December 2026 · Recovery file checks

The local service recovery command now limits file reads before allocation. The isolated drill rejected a missing file and a truncated file without creating an output database, then completed the valid historical recovery. All 48 tests, lint, typecheck, build, Worker, recovery and browser checks passed locally. Next verify installed device workflows and plan independent retention enforcement separately from monitoring.

### 27 December 2026 · Native staging clients

Added an isolated native build, Capacitor Android generation, a sandboxed Electron desktop client, staging-only API routing and restricted preflight handling. Synthetic builds passed the local file comparison, Chromium startup with no external requests and missing-file rejection. The web entry measured 94,603 compressed bytes. Lint, typecheck, 50 tests, build, recovery, Worker and browser drills passed locally.

- Windows x64: the standard NSIS workflow stopped on missing Wine. Direct NSIS compilation produced an unsigned staging installer using synthetic settings. Verified the packaged application archive against the built assets. Installation, real sign-in, offline restart and upgrade remain untested on Windows.
- Android: generated and synced the branded project. Gradle could not download its distribution and this host lacks an Android SDK and full JDK. No APK was produced. Device checks remain open.
- iOS: Home Screen installation and physical offline verification remain pending.

Next compile on an Android build host and validate the three installed clients separately. Rebuild with the approved Factory staging public settings before authenticated testing. No live deployment, signing, release or remote migration was performed.

### 27 December 2026 · Android package integrity

The generated staging project passed identity, icon, offline asset and backup exclusion checks. An archive fixture exercised the ZIP reader. Negative tests rejected damaged, missing and unlisted interface files. Lint, typecheck, 51 tests, builds, isolated restore, Worker and Chromium drills passed locally. The local host still lacks Android build tools. Verify debug assembly and signature separately before hardware testing. No release or deployment.

### 27 December 2026 · Packaged session checks

The previous Android CI step assembled and verified a synthetic debug APK without uploading it. Added a Chromium session drill for the shared native bundle. It tests sign-in with intercepted identity responses, encrypted enrollment, two disconnected reloads, one expense write and renewal with a missing asset. The packaged client now gives app-specific instructions in English and Amharic. The 320px check passed in both languages. Local lint, typecheck, 51 tests, builds, recovery, Worker and browser checks passed.

Next verify authenticated sessions with the separately approved staging configuration. Real Android, Windows and iOS installation, restart and upgrade checks remain open. No production resources or credentials were used.

### 27 December 2026 · Desktop restarts

The Windows entry now requests one process per profile and restores the current window on repeated launches. A simulated Windows test checked the duplicate exit and window behavior. This environment blocks the local socket used by Electron's Linux single-instance lock. The lock is Windows-specific and remains unverified on a real Windows host.

The Linux Electron drill ran the actual desktop entry with a temporary profile, intercepted sign-in and local API. Two process restarts preserved the encrypted pending expense, required unlock and produced one server write. Lint, typecheck, 52 tests, build, isolated recovery, Worker, Chromium and native bundle checks passed. Next rebuild and verify the installer on Windows, including second launch, restart and upgrade. No live services were used.

### 27 December 2026 · Mobile WebKit

Blocked language preference storage no longer prevents startup or switching languages. Standalone sessions hide installation help. The Linux WebKit mobile drill reopened offline with the local server stopped, required unlock and retained a pending sale across page reopen. A separate persistent WebKit profile failed a basic cache readback. Full WebKit restart and physical iOS checks remain open.

Lint, typecheck, 52 tests, builds, recovery, Chromium, packaged session and Linux Electron drills passed locally. Initial compressed web entry was 94,679 bytes. Next validate Home Screen persistence and hardware-specific upgrades separately.

## Free-plan D1 service archive option

The scheduled snapshot Worker can use ARCHIVE_DB and REPLICA_DB instead of R2. Keep both R2 bindings absent. Bind two separate, empty archive databases with different IDs from each other and from the application DB. Install only archiveSchema from src/snapshots/d1.ts on each archive. Never expose these bindings to the web Worker. Keep the random SNAPSHOT_KEY outside the databases with a separate recovery copy. Each encrypted file is inserted in ordered 512 KiB parts and read back before writing its verification marker. Duplicate paths fail. Branch exports are separate.

Development only. No automatic deletion. Check storage headroom before scheduling and monitor growth. Same-account copies share quota and administrator risk. The existing R2 monitor does not cover D1. Require an independent recovery copy, missed-run detection and a staging restore before activation. SQLite simulations do not verify Cloudflare Worker CPU or database limits.

D1 monitor · Use the separate scheduled dist-worker/d1Monitor.js with both archive bindings, matching source and key, and no application database. The monitor authenticates the newest dated pair and fails on missing data, mismatched paths or age over 36 hours. Paths within a UTC day sort by random ID, so schedule one snapshot per day. A failed Worker invocation needs a separate alert channel. No live monitoring or paging has been configured. The local Miniflare drill uses synthetic data and removes only its temporary primary copy to exercise replica recovery.

## Factory archive setup · 28 December 2026

The archive databases were initially empty. See the dated evidence above for subsequent scheduled runs. The snapshot job runs at 00:15 UTC and the independent check at 01:30 UTC after deployment. Neither exposes a public URL. Only the writer binds the application database. Both use the Workers-scoped FACTORY_PRODUCTION_SNAPSHOT_KEY from Secrets Store. The operator must preserve the same 64 hexadecimal characters outside Cloudflare before saving the secret. Never rotate it without retaining older recovery keys.

Before release, verify the scheduled execution, recover an authenticated copy in isolation, check storage and free-plan limits, and establish independent retention and missed-run alerts. These databases share an account. No live recovery or notification delivery is implied.
