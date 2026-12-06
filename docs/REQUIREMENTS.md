# ACME Hotel Requirements and Verification

## Coverage

The frontend supports the flows below using local browser state. Backend-dependent requirements remain incomplete until a Java/PostgreSQL service is integrated.

| Assignment requirement | Frontend behavior or artifact | Remaining work |
| --- | --- | --- |
| Five floors and 12 correctly classified rooms per floor | Deterministic 60-room inventory, room grid, view/floor filters | Verify SQL seed on PostgreSQL |
| Login and create customer | Role-aware login and registration with every requested field | Server authentication, sessions, and database writes |
| Customer details and credit-card fields | Name/email/address and demo card fields; only masked data retained | Confirm masked-card interpretation; integrate payment tokenization if required |
| View and create reservations | Customer-only reservation list, dates/view/bed form, nightly quote, immediate success or unavailability | Transactional API booking and shared availability |
| Cancel before start day without charges | Owner-only free cancellation before arrival | Equivalent server-side validation and transaction |
| Initial admin/admin and password change | Seeded admin, current-password validation, own password update | Backend seed and password endpoints |
| Create named employees | Admin employee form and list | Server authorization and persistence |
| $100 default and date-specific single/all-room prices | Price-period form, nightly calculation, retained booked rates | Client approval of precedence; backend queries |
| Employee check-in by guest name, display room | Name search, exact-name confirmation, assigned-room display and print | Server lookup, state transitions, and occupancy locks |
| Add breakfast/WiFi/service charges | Description/amount form and itemized lines | Server validation and persistence |
| Checkout itemized bill | Nightly lines, service lines, full total, printable final bill | Atomic server checkout and payment integration if required |
| Store checkout date, card info, total in database | Local masked checkout snapshot; proposed SQL tables | Actual PostgreSQL checkout insert and line snapshots |
| Early checkout still pays full reservation | Total always includes all reserved nightly prices | Verify same rule in API |
| Guest cannot overstay | No extension workflow; due alerts; charges blocked on/after departure; occupied room protected until checkout | Confirm operational policy; server enforcement |
| User Manual | `docs/USER_MANUAL.md` | Team review after integration |
| Log File | `docs/WORK_LOG.md` outline | Team fills actual names, tasks, and time, per user request |
| Assumptions | `docs/ASSUMPTIONS.md` | Instructor/client confirmation during lab |
| ER diagram | Excluded as requested | Separate deliverable |
| All CREATE TABLE commands | Existing backend schema in `backend/src/main/resources/schema.sql`; alternative design in `database/schema.sql` | Reconcile designs and final ER diagram; validate the selected runtime schema |
| Slides | Excluded as requested | Separate deliverable |
| Team size and Canvas ZIP | Submission instructions in README; frontend handoff ZIP in `deliverables/` | Team membership/approval, completed-project archive, and upload |

## Automated domain checks

Run `npm test`. Tests cover:

1. All 60 room numbers, view assignments, and bed parity, including three rooms for each preference on each floor.
2. Leap-day/night arithmetic and invalid, reversed, zero-length, and excessive date ranges.
3. Overlapping reservation allocation and reuse of the same room for adjacent stays.
4. Exhaustion of all 15 matching rooms and no partial booking on failure.
5. All-room and single-room rate precedence, exclusive end dates, and preservation of existing quoted rates.
6. Owner-only cancellation strictly before arrival, no checkout charge, and released inventory.
7. Name and date validation at check-in, with assigned-room confirmation.
8. Full-stay plus service billing on early checkout, final masked checkout record, and rejection of duplicate checkout/late charges.
9. Charges disabled on departure and prevention of a second check-in before the previous guest checks out.
10. Role checks, past-date rejection, and invalid monetary amounts.
11. Registration uniqueness, expired-card rejection, and exclusion of raw card/security code fields from saved state.
12. Initial administrator authentication and salted password verification/change.

Run `npm run build` to verify that the React application compiles for production. These checks do not validate a deployed service or real payment processing.

## Browser acceptance scenarios

`npm run test:browser` automates the principal sequence below in a separate temporary Chrome/Edge profile, including desktop/mobile layouts and persistence after refresh. Repeat manually after changes that affect layout, server integration, or browser compatibility.

1. Sign in as `admin/admin`. Create employee `frontdesk` with a chosen password and name.
2. Set all rooms to $200/night from today through an exclusive date five days later. Verify the rule appears and room cards show that nightly price.
3. Sign out. Register a fictitious customer and verify duplicate-login and malformed-input errors when testing separately.
4. Sign in as the customer. Reserve an ocean single-king room from today until two days later; verify the quoted room total is $400 and the saved reservation has two nightly lines.
5. Create a future pool double-queen booking. Open it and confirm free cancellation. Verify Cancelled status and no payment record.
6. Sign out, sign in as the employee, find the current reservation, enter the matching guest name, and check in. Verify assigned room 101.
7. Add a $28 breakfast charge. Verify the itemized total is $428.
8. Complete checkout today, before the reserved departure. Verify two $200 nightly lines plus the $28 breakfast, today's date, masked card, Checked out status, and one checkout record.
9. Open Billing and the final bill. Refresh and verify saved records remain. Confirm raw card numbers and security codes are absent from stored data.
10. Open Room status, verify 60 room cards, change to a narrow/mobile viewport, and select Floor 2 to verify 12 cards with no page-wide horizontal overflow.

Additional manual checks: keyboard-only navigation; modal Escape/Tab behavior and focus return; printed bill layout; password changes; sold-out booking errors; same-day cancellation rejection; checkout-due alerts; no-show warnings; storage failure handling; role-specific page visibility; and simultaneous-session behavior after a real backend is available.

## Release gaps

Frontend verification on December 6, 2026: all 12 domain tests passed, the production build passed, and the automated browser sequence passed with desktop and mobile screenshots reviewed. Chrome required the optional `CHROME_NO_SANDBOX=1` flag inside this restricted workspace. The remote branch supplies a separate Java backend, preserved during the rebase. Its PostgreSQL setup and API integration have not been verified here.

The assignment is not complete as a full database project with this frontend alone. Required work includes connecting the frontend to the existing backend, reconciling their data models and business rules, validating server authorization and transactional allocation/checkout, client decisions on assumptions, ER diagram, slides, team time log, and submission packaging. No instructor approval, successful database deployment, or real charge is implied by the browser demo.
