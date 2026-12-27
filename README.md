# Gate Register

A mobile-first pilot for one staffed gate per workspace. Visitors request entry from a QR sign. A manager can approve a request and send directions. Only a separately recorded entry counts toward occupancy. The [PRD](Gate-Register-PRD.md) describes the workflow and release checks.

**Hosting on the WAG database** — follow the [Vercel deployment guide](docs/vercel.md). It uses a private schema, a dedicated database login and a separate Supabase Auth project. The local commands below are for a disposable development stack only.

## Quick start

Use Node.js 22.x (22.13 or later) and npm. The homepage and its interactive delivery example run without a database.

```sh
npm ci
npm run dev
```

Open [localhost on port 3000](http://localhost:3000). Select **See a sample visit** to try all six steps from gate setup to the visit history. Choose a step to explore it directly. The driver’s screen updates as you approve, record entry and check out. The sample shift log supports filters, visit timelines and CSV export. Reset starts the fictional delivery again. The demo stays in React state. See [homepage artwork and screenshots](docs/homepage-art.md). Operational screens require Supabase.

## Local staff and visitor flows

1. Install the Supabase CLI and start Docker. From the repository root, run the following commands for a new local project.

   ```sh
   cp .env.example .env.local
   supabase start
   supabase status
   ```

2. Fill in the local API URL, JWT `anon` key and JWT `service_role` key from the local stack in `.env.local`. The checked-in config points at port 54321. The application uses the project's Auth and PostgREST HTTP endpoints and the Realtime WebSocket protocol. The server keeps the service role key private. Use the same origin in the browser and `NEXT_PUBLIC_SITE_ORIGIN`. Localhost and 127.0.0.1 are different origins.
3. The SQL is a fresh baseline for the private `vms_mvp` schema. It does not import older `gate` data. Use a new local stack for this version. The seed command is separate.
4. Restart `npm run dev`. For a fresh owner, sign up, open the confirmation message in the local mail viewer printed by `supabase status`, and continue verification. Complete setup and choose the property's time zone. A setup draft survives a reload in the same tab.
5. Optionally run `npm run seed` to provision synthetic local identities, one example property and visits in four states. The script accepts only the local API on port 54321. It uses Auth and the same checked database functions as the app. Rerunning reuses the fixture request keys.

| Local fixture | Account |
| --- | --- |
| Owner | `owner@example.test` |
| Manager | `manager@example.test` |
| Guard | `guard@example.test` |

The local fixture password is `Local-fixture-123!`. Keep these accounts confined to a disposable local stack. Each staff member in a live workspace uses a separate verified account.

## Local Supabase configuration

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_PRODUCT_NAME` | Working name in navigation, metadata and the installation manifest |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Replace the placeholder with the operator's monitored address before sharing the pilot |
| `NEXT_PUBLIC_SITE_ORIGIN` | Exact canonical origin with scheme and optional port, without a path. Used for QR links, invites, auth and origin checks |
| `SUPABASE_URL` | Project API origin |
| `SUPABASE_ANON_KEY` | Project anon JWT for Auth, staff API requests and Realtime |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only service role JWT for the narrow visitor functions and local fixture bootstrap |

Use HTTPS for both origins outside localhost, 127.0.0.1 or IPv6 loopback. Enter canonical origins without credentials, paths, query strings or fragments. The server checks that the Realtime key is a public key and refuses to serve the configured service role key to a browser.

### Local or dedicated Supabase setup

- Enable email and password sign-in, email confirmation and recovery. Set the Auth Site URL to the canonical site. Allow the callback path with its query parameters on this origin, for example `https://gate.example.org/auth/callback**`. Use a separate project for previews.
- Install both [confirmation](supabase/templates/confirmation.html) and [recovery](supabase/templates/recovery.html) templates in the hosted project. Local config references these files. The app supplies a callback URL containing a validated internal return path. The templates append the token hash and verification type. A staff member explicitly continues verification in the browser. See [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates).
- Apply the SQL files in `supabase/migrations` in order. Keep `vms_mvp` outside the exposed schemas. Application tables have RLS enabled and default-deny direct reads. Checked functions resolve staff identity from the session, enforce role and property boundaries, and record events with each transition.
- Enable Realtime and disable public channel access for this project. The receive policy uses membership for the topic `VMS_MVP:<channel UUID>`. Removing a member rotates that workspace’s channel, so previously joined devices receive no further visit notifications there. The database broadcasts an empty change notification. Clients refetch through the API on changes and reconnect, with polling every 15 seconds while connected and every 4 seconds after disconnect. Review [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization), [database broadcast](https://supabase.com/docs/guides/realtime/broadcast) and [the socket protocol](https://supabase.com/docs/guides/realtime/protocol).
- Enable Supabase Cron. The Cron migration schedules `vms_mvp.cleanup()` at 04:15 UTC daily on a UTC database. Check the job and its run history after deployment. The default retention is 90 days. Cleanup deletes closed visits and their events after the chosen period, clears old credentials and counters, and preserves active visits. Receipt lookups stop 15 minutes after closure independently of the job.

```sql
select jobid, schedule, active from cron.job where jobname = 'VMS_MVP_retention';
select start_time, status, return_message from cron.job_run_details
where jobid in (select jobid from cron.job where jobname = 'VMS_MVP_retention')
order by start_time desc limit 5;
```

## Operating a gate

- **Print a sign.** Use Setup or Settings to preview the form, copy its link, download a PNG, or print on US Letter paper at actual size. Turn off browser headers and footers. Previewing creates no visit. A phone needs a reachable HTTPS origin. A localhost URL on a phone points to that phone. Replace posted signs immediately after rotating the code.
- **Invite staff.** Create a link under Settings, copy it and share it directly. Acceptance requires the invited verified email within 48 hours. Replacing the link invalidates its predecessor. Staff can belong to one property.
- **Record movement.** Guards can register a phone-free arrival and confirm actual entry and checkout. Owners and managers can approve, decline and revoke. Use a second browser profile for visitors. Keep the receipt page open for updates every five seconds. Retrying a committed request with its original details and credentials recovers the receipt without charging another arrival to the gate or client limit. Losing the receipt requires help from staff.
- **Vendor passes.** A manager issues and prints a pass. On the queue, scan using a browser that supports camera access and BarcodeDetector, or type the printed code. Confirm the human match before creating a new approved visit. Each crossing still requires entry and checkout.
- **Rescan and request another review.** Scan the same gate in the same browser profile to return to a waiting, approved or on-site visit. After a manager withdraws approval, use **Request entry again** on the [ticket](docs/screens/staff/withdrawn-390.png) within 15 minutes. This reuses the visitor details and sends a new waiting visit to staff. The original decision remains in history. After checkout the next scan starts a new visit. If the browser has lost the receipt, ask staff to find the record before submitting another request.
- **Review history.** Apply date and search filters before exporting. The count covers all result pages. If the count changes before export, review the refreshed results and export again. Select a visitor to see the event log or append a staff-only correction. CSV excludes internal notes and receipt data. The pilot generates each export in memory. Check large exports against the hosting response limit before scaling up.
- **Offline.** The production service worker stores only the offline explanation and public icons. No writes are queued offline. Reconnect and reconcile the list before acting. Staff can install the dashboard using the browser's Add to Home Screen action.

## Structure

| Directory | Responsibility |
| --- | --- |
| `src/app` | Next.js App Router pages, metadata, manifest and server route handlers |
| `src/components` | Shared brand, footer and service worker registration |
| `src/domain` | Shared TypeScript types, Zod validation, lifecycle display rules, times and CSV |
| `src/features` | Home, auth, setup, visitor and staff components, HTTP client and live subscription |
| `src/server` | Supabase transport, authentication, receipt cookies and public request boundaries |
| `supabase` | SQL migrations, local CLI configuration, mail templates and synthetic fixtures |
| `tests/unit` | Domain, component, cookie, offline and connectivity tests |
| `tests/integration` | PostgreSQL migrations, permissions, lifecycle and Next.js handler tests |
| `tests/smoke` | Production Next.js routes and compiled UI flows without a listening server |
| `tests/e2e` | Playwright desktop and mobile browser flows |
| `tests/localhost` | Optional Linux x64 PostgreSQL server, test adapters and transaction overlap checks |

## Verification

```sh
npm run test:unit
npm run test:integration
npm run check
npm run build
npm run test:smoke
npx playwright install chromium
npm run test:e2e
```

`npm run check` runs route type generation, strict TypeScript, ESLint and the full Vitest suite. Tests use React Testing Library and jsdom for UI behavior. PGlite runs the application SQL with test Auth identities, a Realtime transport stub and no scheduler. Tests invoke cleanup directly. The stale-version test submits two attempts to a single embedded database. The seeded Playwright test also submits two requests to the real local database through independent staff sessions.

After a local build, `npm run test:smoke` checks production route responses and private headers in process. It exercises verification, session renewal, setup and invite acceptance through the compiled handlers with a simulated mail and Auth provider. It discards an arrival response, submits the same request again and exercises the compiled visitor, manager, guard and history screens with jsdom and PGlite. It runs without opening a port. The Next.js request mock is version-specific, so check this harness when upgrading Next.js.

### Localhost tests without a container runtime

On Linux x64, use the following commands from the project root after installing the root dependencies and Chromium. Run as a regular user. Build with the local origin and keep ports 3000 and 54329 free.

```sh
npm ci --prefix tests/localhost
NEXT_PUBLIC_SITE_ORIGIN=http://localhost:3000 npm run build
npm run test:e2e -- --config tests/localhost/playwright.config.mjs
```

This configuration runs the production app on loopback, a disposable PostgreSQL 17 cluster on a private Unix socket and local adapters for password login, RPC transport and Realtime frames. The adapters only support the scenarios under test. Database functions, grants, role checks, row locks and commit notifications run in PostgreSQL. Playwright runs the same browser flows on desktop and mobile emulation. Three additional transaction tests wait for PostgreSQL to report an actual blocked backend. Test databases are removed at shutdown. The saved PNG and PDF files under `tests/localhost/test-results` contain temporary fixture URLs. Keep them out of the pilot.

### Supabase tests

The default `npm run test:e2e` runs public browser scenarios on port 3000. For the seeded staff, visitor, recovery and concurrent entry scenarios, start local Supabase, run the seed, build with the local variables and run `LOCAL_GATE_E2E=1 npm run test:e2e`. These scenarios write synthetic visits. Only the isolated fixture has the extra disposable guard used to test removal. CI runs the isolated PostgreSQL checks and separately starts a disposable Supabase stack with the [Supabase CLI action](https://github.com/supabase/setup-cli), seeds it and runs the browser checks. No hosted Supabase secrets are required. Use `npm run format` for the source and tests.

See [release verification](docs/release-verification.md) for test coverage and outstanding pilot checks.

## Vercel and pilot checklist

1. Use the [WAG deployment guide](docs/vercel.md) and the [production env template](.env.vercel.example). Only the private VMS schema and dedicated runtime login belong in the WAG database. Keep WAG credentials out of Preview and Development.
2. Import this directory as a Next.js project on Vercel with Node 22, `npm ci` and `npm run build`. Set each environment's values before building. Use a stable HTTPS domain for each environment and generate printed signs only on the intended domain. Rebuild after changing public values.
3. Review proxy and host logs. Redact gate and invitation path segments, callback queries, cookies, authorization headers and request bodies in any external logs. Keep client address headers under the trusted proxy's control. The app disables Next incoming request logging, but hosting logs need separate review.
4. Have the operator review Privacy, Terms, support contact, retention and backup procedures. Test email delivery, password recovery, wrong-email invites, real phone QR and PWA behavior, separate staff devices, simultaneous entry attempts, access removal, disconnect recovery and scheduled cleanup. Check the five-second update target on a healthy connection.
5. Use [the pilot release checks](Gate-Register-PRD.md#7-release-checks) before putting a gate into service. The screens are intentionally basic. Physical gate control, identity checks and outbound visitor notifications remain outside this pilot.
