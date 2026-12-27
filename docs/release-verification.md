# Gate Register release verification

Use this checklist alongside the [PRD release checks](../Gate-Register-PRD.md#7-release-checks). Local checks include the production build in Chromium on desktop and mobile emulation, with PostgreSQL 17 running through a private Unix socket. The separate Supabase suite needs a container runtime. Physical phones, the deployed domain and printed signs still need a pilot check.

## Review findings and regression coverage

| PRD check | Verified locally | Still to verify on a running pilot stack |
| --- | --- | --- |
| 1. Owner and team | Atomic setup, draft recovery, return paths through verification and reset, PNG and single-page US Letter PDF downloads, single-use invitations, revocation and wrong-email handling | Deliver verification and reset emails, confirm callbacks on the intended domain, print a sign within five minutes |
| 2. QR and retry | Gate and pass QR grids decoded correctly at 320, 1,000 and 1,200 px. A discarded submission response and retry yielded one waiting visit. Edited requests cannot reuse the old visit. Receipts are isolated and expire 15 minutes after closure | Scan a paper sign on iOS and Android, retry after a real network interruption, time first-time submission against 45 seconds |
| 3. Approval | Separate visitor, manager and guard screens used the production bundle. The instruction appeared after refresh. Guard approval was denied and approval left entry time blank | Check the five-second staff update target with live Realtime and visitor polling on a phone |
| 4. Entry and checkout | Two overlapping guard transactions yielded one entry event and one conflict. A stale version was rejected. A forced event-write error rolled back the state change. Checkout moved the visit into history | Run the seeded concurrent request test against Supabase, then repeat from two guard devices |
| 5. Manual arrivals and passes | Manual creator identity, repeated use after checkout, duplicate use, expiry, wrong property and revocation before and after entry | Check camera permission, low light, printed vendor passes and typed fallback |
| 6. Isolation | Matching names and request keys at different properties, private event trails, role changes, connected guard removal, RLS and channel rotation | Keep a removed account connected on a second device and confirm it clears the restricted view |
| 7. Dates, CSV and cleanup | Inclusive local dates, both DST transitions, multi-page counts, formula escaping, export audit and changed-count rejection. Direct cleanup preserved active visits | Confirm scheduled Cron runs, open CSV in the operator’s spreadsheet app and verify an overnight handoff |
| 8. Reconnection and PWA | After an approval reply was lost, the browser reconciled a single decision and no entry. Failed approvals showed no success. Offline and reconnect events, socket timeout, five-second visitor refresh and service worker cache allowlist were tested | Install the app, interrupt a live approval, reconnect, inspect browser storage and check the event count |

## Vercel preparation

The local checks passed type checking, lint and 115 Vitest cases. Fifty browser scenarios passed on ports 3100 and 54339. The PostgreSQL suite passed all four tests after correcting JSON encoding in the hosted database client. The new test installs the [private WAG schema](vercel.md) on a disposable server, verifies denied table reads, runs a visit through checkout with the restricted login and confirms unrelated data survives cleanup. Separate checks cover schema and role collisions and rollback on inherited table permissions.

The production build used synthetic credentials. Verify real Auth delivery and redirects, the hosted pooler connection, queue refresh and the Vercel cleanup schedule after deployment.

## Earlier local screen and QR checks

The [screen review](screen-review.md) covers all 15 page routes outside the homepage, plus offline and missing pages. The two-tab test checks that sign-out clears the queue in a second tab while preserving the initiating tab’s intended destination.

The local run passed type checking, lint, 106 Vitest cases across 14 files, the optimized Next.js build and the in-process smoke test. The smoke test also exercised the typed pass fallback after camera detection failed, a second use after checkout, revocation before entry, and manual registration and cancellation. Both QR grids decoded correctly at all three sizes.

All 53 tests in the [localhost suite](../README.md#localhost-tests-without-a-container-runtime) passed with no skips. Twenty-five browser scenarios ran in each of two Chromium profiles. The [loading checks](screen-review.md#mobile-loading-states) pause session and data responses to compare History, the pass form and the visitor receipt before and after loading. The queue checks cover search, restoring the selected tab, opening both arrival options, returning focus, reloading in the browser and signing out. Header checks cover the four workspace pages, setup, invitations, changing passwords, accounts without a property and the invitation redirect after sign-out. Settings tests cover preserving an edit across mobile sections, opening a direct link, updating and restoring the property, creating and revoking an invitation, and confirming or cancelling a shorter retention period. The mobile profile also checks the search filters at 320px with 150% text. The browser tests used isolated ports 3100 and 54339 to leave the preview on 3000 available. The six-step sample covers the QR link, manager instructions, entry and checkout, declined or revoked requests, long text, filtering and CSV download. No sample requests wrote to the register. The three PostgreSQL concurrency tests checked `pg_blocking_pids` before releasing the first transaction. Two overlapping requests with matching credentials created one arrival and charged each rate limit once. Two guards entering the same visit recorded one entry. Concurrent replacements of a withdrawn approval created one new waiting visit and charged the limits once for that replacement. Removing a connected guard cleared the queue and subsequent reads and writes returned HTTP 403.

For each browser profile, the downloaded 1,700 × 2,200 PNG and rasterized single-page US Letter PDF decoded to the exact fallback URL on the sign. The local adapters use synthetic identities and translate HTTP requests and WebSocket frames. The tests still need a live Supabase run to check Auth, PostgREST, Realtime and scheduled Cron. The mobile profile emulates a phone.

## Additional failure cases

- A second scan of the same gate restores a waiting, approved or on-site visit in the same browser profile. Even an old open form checks the receipt before creating a visit. Checkout allows the next check-in. A different browser profile or a scanner with separate cookie storage cannot recover the ticket.
- The [VMS baseline](../supabase/migrations/20261227000100_vms_mvp.sql) includes receipt recovery. The [withdrawn ticket](screens/staff/withdrawn-390.png) offers a new request for 15 minutes. The database copies the original visitor fields into a fresh waiting visit, keeps the previous event trail intact and excludes old approvals, directions and staff notes. An expired receipt, a normal decline, a cancellation or a completed checkout cannot use this action.

- A delayed read after a disconnect previously made the staff queue look current. Disconnected staff now see a stale warning, and visitors lose the approval and directions until the next successful refresh. A burst of broadcasts during a slow read schedules one follow-up.
- Matching retries can recover the committed receipt even if a shared client has used its arrival budget. A new request still receives retry guidance. The [VMS baseline](../supabase/migrations/20261227000100_vms_mvp.sql) also enforces required text and finite pass dates for direct staff calls.
- The production smoke test follows the callback URL, checks cookie flags, renews an owner session and exercises property setup and invitation acceptance. Its mail and token provider is simulated. Another tab now clears its staff view and rechecks access on sign-out in browsers supporting BroadcastChannel. Focus and polling provide fallback checks.
- The server rejects incomplete sessions, privileged public-key configuration and insecure remote origins. A failed vendor list can recover on reconnect without discarding a draft. Repeated clicks during a pending correction submit it once.
- An intentionally failed smoke assertion returned exit code 1. This verifies that CI detects a failed assertion even when the Next.js process has its own exception handler.

## Repeating the checks

Run `npm run check`, `npm run build` and `npm run test:smoke` from the project root with the local origin. Follow the [local setup](../README.md#local-staff-and-visitor-flows) to run `LOCAL_GATE_E2E=1 npm run test:e2e` with the seeded Supabase stack. For a container-free run on Linux x64, follow the [localhost instructions](../README.md#localhost-tests-without-a-container-runtime). Use synthetic data only. The seeded browser tests register and complete visits.

For the independent QR check, set `GATE_QR_VERIFY` to an existing directory when running `npm run test:unit`. The sign test writes the canvas module grids as `gate.pgm` and `pass.pgm`. Use a QR reader on nearest-neighbor enlargements of each grid. The gate value should be the configured origin followed by `/g/32a94dc67f5a492a8eb966e4ca459418`. The pass value should be just that 32-character code. These checks use a synthetic fixture.

Before launch, replace the placeholder contact, have the operator review the policies and confirm that hosting logs exclude sensitive paths and personal data. During the first week, compare arrivals and departures against independent shift counts. Record discrepancies and ask the operator whether they would pay to continue using the service.
