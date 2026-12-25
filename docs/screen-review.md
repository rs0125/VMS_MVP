# Gate Register screen review

The visual check covered 38 states at 320, 390, 768, 1024 and 1366 CSS pixels in Chromium. Each state was checked for a main heading, labeled fields, horizontal overflow, clipped controls and a minimum height of 44 CSS pixels for visible buttons, inputs and selects. Screenshots use synthetic data from a disposable local property. The homepage has its [own walkthrough](homepage-art.md).

## Coverage

| Area | What was checked | Example |
| --- | --- | --- |
| Account | Sign in, invalid credentials, account creation, confirmation email state, valid and incomplete verification links, forgotten password and new password | [Desktop sign-in](screens/staff/login-1366.png) |
| Setup and access | Property form, printable gate sign, invitation, role-specific navigation and restricted settings | [Property setup](screens/staff/setup-390.png) |
| Staff queue | Empty queue, waiting, approval, entry and checkout, manual arrival and pass lookup | [Queue](screens/staff/active-390.png) and [approval dialog](screens/staff/approve-390.png) |
| Visitor | Arrival form and invalid gate, expired receipt, waiting, approved, on site and completed visits | [Check-in](screens/staff/arrival-390.png) and [approved visit](screens/staff/approved-390.png) |
| History | Filters, matching visits, visit details, elapsed times, event trail and corrections | [History](screens/staff/history-390.png), [filters](screens/staff/filters-390.png) and [visit details](screens/staff/detail-390.png) |
| Vendors and settings | Issue a pass, view a QR, property details, team links, retention and account | [Issued passes](screens/staff/savedpasses-390.png) and [Settings](screens/staff/settings-390.png) |
| Other public pages | Privacy, terms, offline fallback and missing page | [Offline cache tests](../tests/unit/offline.test.ts) |

## Mobile loading states

The comparison sheets show the actual interface at 390 × 844 with sample records. The browser paused each response independently to capture the access check, data fetch and final screen. The first gate view uses the streamed route fallback.

| Screen | Comparison |
| --- | --- |
| Queue, History and Vendors | [Access check, loading and ready](screens/staff/loading-staff.png) |
| Settings menu and all five sections | [Loading and ready](screens/staff/loading-settings.png) |
| Check-in, visitor ticket, setup and invitations | [Forms and receipts](screens/staff/loading-visitor.png) |
| Activity, team and gate lookup | [Intermediate states](screens/staff/loading-details.png) |

Chromium rendered the states at 320, 390, 430 and 1280 CSS pixels without horizontal overflow. In the 390px sample, the first History card started at 336px in all three stages. With one issued pass, the issue form stayed at 428px. The waiting receipt stayed 306px tall. Record counts, wrapped text, access level and optional directions can change the finished layout.

WebKitGTK at 390px measured less than 2px of change in the first queue card, first History row, issue form and waiting receipt as their requests completed. The [browser tests](../tests/e2e/loading.spec.ts) cover layout stability, reduced motion, keyboard-inaccessible placeholders and draft preservation. Unit tests cover retries, offline status and live queue updates.

## Mobile settings

At 320 × 690, all five destinations fit above the workspace navigation. Compare the [previous screen](screens/staff/settings-before-390.png) with the [menu and detail views](screens/staff/settings-sections.png) at 390px wide. The property address and email previews use at most two lines. Their full values remain available in each section.

The checks covered menu navigation, browser Back, the Settings tab, direct links to Team and Gate sign, unsaved edits within Settings, QR printing and downloading, invitation creation and revocation, and the confirmation before shortening retention. The local browser review used Chromium at 320, 360, 390, 430, 720, 721, 850 and 1280 CSS pixels. A second pass used long names and 150% text at 320 and 390px. WebKitGTK opened all five sections and returned to the menu at 390px.

## Reproduced problems

At 390px wide, the first visit moved from 385px down the [previous queue](screens/staff/queue-before-390.png) to 196px on the [compact queue](screens/staff/active-390.png). The [signed-in screens](screens/staff/navigation-mobile.png) share a header with the property name and staff account. The queue updates automatically and also reloads with the browser. [Arrival](screens/staff/arrivalmenu-390.png) opens manual registration or vendor pass lookup. Closing [search](screens/staff/search-390.png) restores the previous status filter. The [checkout confirmation](screens/staff/notice-390.png) disappears after 3.5 seconds. Disconnection warnings remain visible until the next successful read.

The queue review used sample visits at widths of 320, 360, 390, 430, 720, 721, 850, 851 and 1280 CSS pixels. At 320px with 150% text, all four search filters fit in two rows. An additional offscreen WebKitGTK check at 390px covered search, the arrival options, the manual form and the staff account.

At 390 CSS pixels wide, the first completed visit started about 680 pixels down the [old History screen](screens/staff/history-before-390.png). On the [new screen](screens/staff/history-390.png) the full card fits between approximately 335 and 465 pixels. Search, date shortcuts and the export count stay visible. The filter dialog keeps tentative edits separate from the results until staff apply them. The [browser tests](../tests/e2e/gate.spec.ts) check opening the visit near the bottom of the card, restoring focus, cancelling filter edits, exporting a filtered result and clearing an empty search.

At 390 × 740, opening a visit now places the activity heading about 282 pixels from the top. Opening a vendor pass places the QR code about 78 pixels from the top. A link scrolls directly between existing passes and the issue form. Sign-out and the role-specific workspace links remain available to staff.

The sample shift log previously split labels within words when the card narrowed. Compare the [original](screens/shift-log-before.png) and [corrected layout](screens/shift-log-after.png) at the same width. The regression test constrains the card separately from the viewport and checks the filter labels, reference times and open timeline, including at a 20px root font size.

The [withdrawn ticket](screens/staff/withdrawn-390.png) was checked separately at 320, 390, 768 and 1440 pixels. The [homepage demo](screens/withdrawn-mobile.png) includes the same action. Choose Entry, then Revoke approval, then Request entry again on the sample phone. The new request starts at manager review with no inherited directions.

## Touch and keyboard checks

The review used the W3C guidance on [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html), [keyboard focus visibility](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) and [modal dialogs](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). A second pass covered common phone sizes, reduced viewport height, landscape orientation and enlarged text on the homepage, setup and the four owner screens. Native dialogs return focus on close. Filled actions use a deeper orange for roughly 4.75 to 1 contrast against white text. Bright orange remains on navigation indicators and icons.

An off-screen WebKitGTK check at 390px covered sign-in, History, filters, visit details, vendor passes, settings, the gate queue and the homepage. These checks do not constitute an accessibility certification or physical device testing.

Additional local scenarios exercised real PostgreSQL membership removal, invitation acceptance, guard access restrictions, maximum-length names and instructions, declining and revoking approvals, staff-only corrections, a camera failure with typed fallback and printing a pass with two 100-character names on one Letter page.

The gate PDFs and corresponding PNGs from both profiles decoded to the fallback printed on the sign. The vendor pass PDF also decoded correctly. The PDF text extractor warned about a Type 3 glyph bounding box on the gate signs. Rasterized output retained the complete text and QR codes on a single US Letter page.

## Environment

The local browser tests use a Supabase-compatible test adapter with synthetic identities and a temporary PostgreSQL cluster. The email-sent and initial empty-account screenshots use simulated responses. The browser review also exercised an account with no membership. Mail delivery, physical phone scanning and printed sign readability still need a pilot check. See [release verification](release-verification.md).
