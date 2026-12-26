# Development status · 26 December 2026

Local prototype only. No remote migrations, staging provisioning or production deployment.

| Phase | Implemented | Evidence |
| --- | --- | --- |
| Foundation | Bilingual React shell, five roles, Hono API, local SQLite and D1 adapter | Anonymous, foreign tenant, unassigned branch, privilege and financial redaction checks |
| Inventory and production | Supplier lots, inspection holds, expiry, batch consumption, flour and bran, bread, milk process reference, customer sale, cascading block | Three industry lifecycle tests, yield and stock checks, concurrent sales test |
| Finance and interrupted connections | Owner cash summary, expenses, manual transfer reports, persistent scoped retries | Duplicate reference and cash separation tests, simulated storekeeper in jsdom with lost response, language switch and single delivery |

Clean Node 24 install, lint, strict TypeScript, 17 automated tests and both bundles passed locally. Vite reports removable third-party Zod annotations. Browser launch failed in the development environment. No physical device, novice user, native-language reviewer, live Firebase token or remote D1 tests yet. GitHub CI is separate from local evidence.

## Next work before pilot

1. Bakery owners can save branch recipes. The simulated form test checks scaling, shortages and final stock. API and domain tests cover role restrictions and mismatched quantities. Branch owners can define product-specific sales packs. Tests cover all four products, cross-branch isolation, invalid quantities and a simulated pack sale. Next add onboarding and staff management. Saved recipes currently require one lot per ingredient and a new name for revisions. Bakery now supports a flour lot plus up to 12 approved yeast, sugar or salt lots, optional waste within the total consumed weight and recall by any ingredient. A regression test covers failed draws, cost and yeast recall. Owner material costs allocate purchase cents by cumulative usage. Mill and dairy show input differences separately. Validate inspections, process records and recall procedures with qualified factory staff. Current manual references alone cannot establish food safety. Owner reports now list affected sales, including fully sold bran. Contact and resolution tracking remain manual.
2. Add business and staff onboarding, audited subscription review and access periods. Current transfer reports are recorded only. Cash totals assume paid transactions and exclude subscriptions. No accounting ledger or profit calculation.
3. Improve recovery beyond one pending submission at a time, handle offline startup, stale sessions and shared-device storage. Dates display in both calendars but entry uses Gregorian dates. Review Amharic and test real novice workflows.
4. Verify separate staging authentication, permissions, rate limits, D1 compatibility, backup recovery, journal growth and concurrency under load. Introduce bounded snapshots before scaling. No production actions without explicit approval. Android and Windows follow web validation.

### Phase 5 · setup

Added Firebase registration UI, one factory per founding account in this prototype, branch creation, scoped in-app invitations, acceptance and removal. SQLite API tests cover wrong-account claims, cross-branch access and revocation. Firebase email delivery is unverified. Next implement platform review of payment reports and configurable plans, then offline recovery. No production decisions on pricing or entitlement enforcement.

### Phase 5 · billing

Added separate plan administration, manual review, one pending report per factory, reference deduplication, reviewer identity, no self-approval and calendar-month renewal. Pricing is synthetic only. No payment gateway, receipt uploads or subscription lockout. Legacy demo branches retain the earlier report action. New factories use Subscriptions. Next test offline recovery and shared device isolation.
