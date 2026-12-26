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
