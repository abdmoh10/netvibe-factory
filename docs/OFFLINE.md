# Offline delivery plan

All three platforms are required. Track each independently until verified on its target device. Keep the existing lightweight bilingual interface, NetVibe branding and role-specific controls.

| Deliverable | Installation and storage | Evidence needed |
| --- | --- | --- |
| iOS PWA | HTTPS installation from Safari to Home Screen. Provide manifest, icons, simple install instructions, versioned service worker and local data store. | Launch from Home Screen in airplane mode after closing Safari and the app. Test suspension, storage pressure and foreground sync. |
| Android APK | Package local web assets with Capacitor. Use a dedicated app identity and durable app-private storage. | Install a test APK, force stop, reboot offline, resume, then upgrade with pending records. Verify signing before release. |
| Windows desktop | Package local assets with Electron and an installable .exe. Isolate the renderer and use per-user persistent storage. | Install as a standard user, restart Windows offline, reopen from the desktop and upgrade with pending records. |

## Build sequence

1. Extend the shared offline engine during phase 7. After online sign-in and initial download, show Offline ready only when the app and permitted branch data have been stored and checked. Cache the complete required interface including lazy modules, translations, logo and styles. Keep private API responses out of generic HTTP caches.
2. Allow a previously authorized user to unlock a prepared device offline under a bounded access policy. Protect local records and separate users, businesses, branches and roles. Hide data on sign-out without discarding pending work. Require online access for initial enrollment, permission changes, subscription approvals and access renewal.
3. Enable stock lookup, receiving, production, waste, quality observations, sales and expenses offline. Preserve lot traceability and use approved, unexpired stock. Keep new batches on hold until validated. Require online confirmation for safety-critical releases. Show last sync, pending count and conflicts in English and Amharic.
4. Persist each operation before showing success. Retry in order on launch, foreground, reconnect or manual sync without requiring background execution. Recheck membership, stock, expiry and quality on the server. Use stable operation IDs. Keep conflicts visible for resolution without silently losing work. Test disconnected devices competing for the same stock and revoked access.
5. Validate the iOS PWA, then package and verify Android and Windows using the same business rules. Use separate factory configuration and synthetic test data. Keep production publication and signing credentials subject to explicit authorization.

## Release checks for every platform

Prepare online, disconnect, close completely, restart offline, record multiple operations, restart again, reconnect with an interrupted response and verify one server record per operation. Check totals, traceability, wrong-user isolation and pending records across updates. Test low storage, stale data, weak networks and older devices. If local data is unavailable, require recovery online and explain the limitation. Never claim unsynced data survives clearing device storage or uninstalling the app.

Record device, OS, build and results in STATUS.md. Browser simulation alone cannot complete device sign-off.

## Current implementation

The production build creates a manifest, 180/192/512 px branded icons and a versioned service worker for an origin dedicated to NetVibeFactory at its root. Publish the whole dist directory together when staging is authorized. Use HTTPS and ensure /sw.js is JavaScript and missing assets return errors. The browser caches only the listed application files, including the lazy workspace. The cache excludes API requests, bearer-authenticated requests and query strings. A new worker waits for the prior app windows to close before retiring older caches.

On an iPhone test device, open the prepared site in Safari while online, use Share and Add to Home Screen, then open the installed app. Confirm startup in airplane mode and repeat with an update. This is a test procedure awaiting device verification.

## Prepared private branch

One encrypted IndexedDB slot per browser profile holds a minimal branch snapshot (stock, permitted packs and recipes, scope, user ID and timestamps) and new offline commands. It excludes account passwords, Firebase tokens, owner cash reports and journal history. Each save checks the previous revision, validates role and stock, and persists the updated projection and queue together. A stale tab must reopen. The existing ordinary online retry queue remains separate and must be emptied before preparing or renewing a device.

The offline password unlocks the copy for up to 12 hours from its last online preparation. This provisional time bound relies on the device clock. Backgrounding and 10 minutes idle lock the view. An offline device cannot learn about server-side revocation immediately. Protect the physical device, use a strong unique password and do not share browser profiles. The ordinary retry queue still needs at-rest protection before shared-device use.

After restart, reconnecting alone does not authenticate the device. The original user signs in online to the same role and branch and explicitly selects Sync and renew. This is possible even after offline access expires. The server rechecks each operation and deduplicates retries by ID. Stock, expiry and duplicate batch conflicts are saved in the branch journal for owner review. Later operations can still sync. Other failures, including lost permissions, stop sync. The encrypted queue stays in place until the entire replay and refresh succeed. Do not re-enter pending transactions.

Review entries preserve the original device time and details without affecting inventory, cash or sales totals. Daily cash, activity and recall dates use the device timestamp in Ethiopia for synced operations. Missing or future timestamps fall back to the server date. The device clock is unverified and can misdate entries. Journal order, stock validation and expiry checks still use server acceptance time. Check the physical batch, payment and related entries before closing with a note. Handle corrections separately. Potential customers from disputed sales remain in recall tracing even after closure.

Devices cannot reserve stock across disconnected copies. Server backups exclude unsynced changes. Hardware testing remains pending.
