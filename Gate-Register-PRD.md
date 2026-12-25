# Gate Register — product requirements

Version 1.0 · Pilot release · Working product name · US commercial properties

## 1. Product and scope

Replace the paper register at a staffed warehouse, trucking yard or industrial property. A driver scans a sign, submits a short form and waits. A manager approves the visit. A guard records actual entry and departure. At shift change, the next guard can see exactly who is still inside.

Build a mobile-first, installable web app with Next.js App Router, TypeScript, Vercel hosting and Supabase Auth, Postgres and Realtime. Use the separately supplied `design.md` for brand, layout and visual components. This PRD defines behavior, content and permissions. Keep the working name configurable.

Use [TruckCheckIn](https://www.truckcheckin.com/index.php) as the interaction reference for QR arrival, a live staff list, timestamped staff actions and checkout into history. Use original copy and assets. Add manager approval and separate physical entry for staffed gates. Deliver instructions on the visitor's open status page to avoid an SMS dependency.

**Pilot boundary.** One property and one shared queue per workspace. Multiple named staff accounts. A visitor needs only a mobile browser. Staff operate the physical gate. A QR scan cannot establish physical presence, identity or permission to enter.

**Success targets to test.** A manager prints the first sign within five minutes of signing in. A first-time driver submits within 45 seconds. A second connected staff device reflects a change within five seconds on a healthy connection. In a one-week pilot, compare recorded visits and departures with the guard's shift count. Ask the operator whether they would pay to keep the system after the pilot.

## 2. Homepage and routes

| Route | Audience | Required behavior |
| --- | --- | --- |
| `/` | Public | Explain the product and show a complete sample visit |
| `/signup`, `/login`, `/forgot-password`, `/reset-password`, `/auth/callback` | Staff | Registration, verification, login and recovery |
| `/join/[token]` | Invited staff | Authenticate and explicitly accept an invitation |
| `/setup` | New owner | Set up property and print sign |
| `/g/[code]` | Visitors | Property-specific request form |
| `/visit` | Visitor with receipt cookie | Current request, instructions and status |
| `/app` | All staff | Live queue and manual arrival |
| `/app/history` | Owner and manager | Search, visit details and CSV |
| `/app/vendors` | Owner and manager | Manage recurring passes |
| `/app/settings` | Owner | Property, gate sign, team, retention and account controls |
| `/privacy`, `/terms` | Public | Plain-language pilot policies, operator contact and actual data handling |

### Homepage acceptance criteria

- Header includes product name, How it works, Sign in and Set up my gate. Signed-in users see Open dashboard.
- Lead with “See who’s waiting at the gate and who’s still on site.” Explain that a printed QR code and staff phones are sufficient. Primary action opens signup. “See a sample visit” jumps to an interactive demo.
- Demo uses local fictional data. Let a prospect approve a waiting delivery, add “Proceed to Bay 3”, record entry, then check out and see the completed log. Include Reset. Show the corresponding visitor status alongside or below the staff view. Never write demo data to production.
- Follow with the three steps, a sample shift log and FAQs covering app installation, phone-free arrival, connectivity and who opens the gate. Repeat the signup action. Link policies and a configured support address.
- No invented customers, savings, reviews, pricing or payment screens. Use real page titles, descriptions and preview metadata. Exclude operational and invitation URLs from indexing.

## 3. Accounts and setup

Use Supabase email/password auth with email verification and password reset. Preserve a validated internal return path through verification. Show resend, expired-link and sign-out actions. Returning users land in their workspace. A verified user with no membership can accept an invitation or create a property. Resume incomplete setup after refresh.

1. Collect property name, street address, city, state, ZIP and confirmed IANA time zone. Allow short public arrival instructions, such as “Park in the waiting area before checking in.”
2. Create workspace, owner membership and random gate code atomically. A retry must reuse the completed setup.
3. Render the actual QR, readable property name, fallback web address and “Scan when safely parked. Wait for the guard before entering.” Provide a print-ready US Letter sign, PNG download, copy link and preview. Preview must not create a visit.
4. Offer invite staff or skip to dashboard. Owners may reprint or rotate the code after confirming that existing signs will stop working. Existing visits remain accessible.

| Capability | Owner | Manager | Guard |
| --- | --- | --- | --- |
| View active queue, register arrivals, record entry and exit | Yes | Yes | Yes |
| Approve, decline, revoke approval, manage passes | Yes | Yes | No |
| Search completed visits and export | Yes | Yes | No |
| Property, sign, retention, staff access | Yes | No | No |

Owners create a one-use invite link tied to a specified email and role, copy it and share it themselves. Expire after 48 hours. Store only the token digest. Require a matching verified email and explicit acceptance. Support revoke, resend via new link, role change and removal. Prevent removal of the sole owner. Enforce one workspace per staff account in v1. Removed staff lose access immediately on subsequent requests and the client clears restricted views. No shared guard password.

## 4. Arrival and approval

**Visitor form.** Open directly from the QR without login or installation. Show property name, city and instructions first. Include a short data-use notice and privacy link. Invalid or disabled signs show “Please speak to gate staff.” Never expose the roster or previous visitors.

| Input | Rule |
| --- | --- |
| Full name | Required, 1–100 characters |
| Purpose | Delivery, pickup, contractor, meeting or other |
| Company | Required for delivery, pickup and contractor, up to 100 characters |
| Vehicle plate or truck number | Required for delivery and pickup, optional otherwise, up to 30 characters |
| Host, reference or reason | Required for meeting and other, optional otherwise, up to 120 characters |

Trim and validate on both client and server. Preserve values on retry. Collect no ID scans, photos, phone numbers or signatures. On success show a short site-specific reference, current status, last refresh and instructions. Tell the visitor to keep the page open. Refresh automatically every five seconds while visible, on return to the tab and on manual refresh. Restore after reload with a scoped, opaque, HTTP-only receipt cookie. No public lookup by reference. Lost receipt or no smartphone means the guard can find or create the request manually.

**Staff queue.** Default to Waiting, oldest first. Provide counts and filters for Waiting, Approved and On site. Include overnight visits. Show name, company, vehicle, purpose, reference, elapsed time and the permitted next actions. Search active visits by name, company, vehicle or reference. Highlight new requests without stealing focus. Show clear empty, loading, error and disconnected states. Manual arrivals follow identical rules and record the staff creator.

### Authoritative visit lifecycle

| From | Action | Result | Visitor sees |
| --- | --- | --- | --- |
| New | Submit or staff registers | Waiting | Wait outside for approval |
| Waiting | Owner or manager approves, optional instruction up to 160 characters | Approved | Instruction and wait for guard |
| Waiting | Owner or manager declines | Declined | Entry declined, contact staff |
| Approved | Owner or manager revokes before entry | Declined | Approval withdrawn, contact staff |
| Waiting or Approved | Staff closes duplicate or no-show with reason | Cancelled | Request closed |
| Approved | Staff confirms visitor and records actual entry | On site | Entry recorded |
| On site | Staff confirms departure | Checked out | Visit complete |

Declined, cancelled and checked-out visits leave the live queue and remain in history. Decline reasons are staff-only. Never silently check out at midnight. Flag visits still on site after 24 hours for review. Require confirmation for decline, revoke, cancellation and checkout. A mistaken action must remain visible in the event log. Managers can append a correction note without rewriting timestamps.

**Recurring vendors.** A manager records vendor name, company, optional vehicle, start and end dates and issues a printable random pass QR. A signed-in guard scans the pass with the phone camera or enters its code. Display details for human verification. A valid pass lets the guard create an approved visit after confirming the match. Entry and checkout remain separate actions. Each use creates a new visit with a pass reference. Reject duplicate active use, expired, revoked or cross-property passes. Revocation cancels unused approvals from that pass and preserves on-site records. Record issuer and revocation time. Never reveal vendor details on a public scan.

## 5. History and export

Default to today's completed records by arrival date in the property time zone. Filter by inclusive date range, outcome and purpose. Search by name, company, vehicle or reference. Paginate newest first. Detail shows the timestamped event trail, actor, source, instructions and internal notes. Show wait time from request to entry and time on site from entry to departure. Leave missing intervals blank.

Export all filtered records across pages to UTF-8 CSV, one row per visit. Include property, reference, visitor fields, source, outcome, requested, approved, entered, closed and exited times, approver, entry and exit staff, time zone and duration minutes. Use ISO timestamps with offsets. Quote fields and neutralize spreadsheet formulas in user input. Exclude secrets and internal notes. Show the record count before export and log the export action.

## 6. Implementation contract

- Use Next.js server routes or server actions for writes. Use Supabase Auth sessions for staff and enforce workspace and role permissions in Postgres. Enable row-level security on every exposed table. Deny anonymous table access. Keep privileged keys server-only. Restrict public routes to minimal gate metadata, submission and receipt-specific status.
- Store UUID primary keys, UTC server timestamps and workspace IDs on all tenant records. Use tenant-scoped foreign keys. Never trust a client-supplied role, actor, time, status or workspace. Use checked database functions for transactional mutations. Restrict execution privileges explicitly.
- Model workspaces, memberships, invites, gate codes, vendor passes, visits, visit events and administrative audit events. Visits retain a snapshot of arrival data, source, current state, state timestamps, receipt digest, unique request key and version. Keep visit events append-only except scheduled retention deletion. Index workspace plus state and arrival time, and unique workspace plus visit reference.
- Make submission idempotent using a stable random request key across retries. Generate a separate random receipt secret on the device before submission and resend it on retry. Store only its digest server-side. Set the cookie after matching the request key and secret, then clear temporary client state. Guard transitions with expected state and version. Commit state and event together. When two staff act concurrently, only one wins. Refresh the other screen with an explanatory message.
- Use a private Supabase Realtime channel with workspace-scoped access and payload-free change notifications. Refetch permitted rows on every change and on reconnect and a 15-second polling fallback. Mark stale data prominently. Require online confirmation for every mutation. Never display success until committed.
- Rate-limit public writes by gate and client with shared server-side counters. Return retry guidance. Use high-entropy tokens, redact sensitive URL segments and personal data from logs, expire receipts after completion plus 15 minutes and enforce secure cookie settings. Serve private responses with no-store. Keep third-party tracking off visitor pages.
- Default completed-visit retention to 90 days. Allow owner selection of 30, 90 or 180 days. Explain the deletion impact before shortening. Schedule daily cleanup via Supabase Cron for closed visits, related events and expired credentials. Preserve active visits. Provide a support contact for deletion requests. Have the operator review policies before a live pilot.
- PWA includes manifest, icons, standalone mode and offline explanation. Cache only public static assets. Never cache visit data, authenticated HTML, tokens or API responses. Use accessible labels, keyboard navigation, text status cues and touch-friendly controls. Test phone browsers and desktop.
- Deliver SQL migrations, synthetic local seed data, automated tests, an environment example without secrets and a README covering local setup, Supabase auth redirects, Realtime, cleanup, Vercel deployment and sign printing. Separate preview and production data. Generate production QR URLs from the configured canonical origin.

## 7. Release checks

1. From the homepage, a new owner verifies email, creates a property, prints a working sign and invites a guard. An expired or wrong-email invite fails safely.
2. A real phone scans the sign. Retrying after an interrupted submission creates exactly one arrival. A second visitor cannot read the first receipt.
3. The manager approves with a bay instruction. The open visitor page updates. A guard cannot approve through either the UI or a direct request. Approval alone never increases occupancy.
4. Two guards attempt the same entry simultaneously. One entry event is stored. Checkout removes the visitor from all active lists. A declined visit cannot enter.
5. A guard completes a phone-free arrival. A valid vendor pass works twice on separate completed visits. A revoked or expired pass fails.
6. Two properties with similar visitor names cannot access one another's data, subscriptions, exports or passes. A removed guard can no longer read or mutate visits.
7. An overnight visit survives midnight. History and CSV agree across date boundaries, daylight-saving changes and multiple pages. Cleanup deletes expired records without affecting active visits.
8. Disconnect during approval, reconnect and reconcile with the server. Demonstrate no false admission, no duplicate event and no private data in offline cache.

## 8. Delivery order and exclusions

Build the homepage, authentication, setup and QR sign first. Then complete a real arrival through checkout on two devices. Add team permissions, history, passes and export. Finish with isolation tests, connectivity recovery and deployment checks. Ship the full pilot flow before adding integrations.

Defer billing, multi-site administration, native apps, SMS, WhatsApp, automated visitor email, physical barrier control, identity verification, license plate recognition, dock scheduling and warehouse software integrations. Authentication emails are in scope. No simulated production actions or controls for deferred features.
