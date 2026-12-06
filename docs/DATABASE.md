# ACME Hotel Database Notes

## Status and setup

The existing Java service uses [`backend/src/main/resources/schema.sql`](../backend/src/main/resources/schema.sql), with `users`, `rooms`, `reservations`, `room_prices`, `charges`, and `checkout_records` tables. Preserve that schema when running the existing backend. The frontend remains an independent browser demo.

[`database/schema.sql`](../database/schema.sql) is an **alternative design for review**, containing proposed PostgreSQL table definitions, constraints, indexes, and initial data. It is not a migration or a drop-in replacement for the backend schema: table names, statuses, and credential formats differ. It was not generated from an existing ER diagram. The remaining notes describe this alternative and proposed integration behavior, not verified behavior of the existing service.

Run the script once in an empty PostgreSQL database with a role allowed to create tables and the `btree_gist` extension. For example, after PostgreSQL and `psql` are installed and credentials configured:

```powershell
createdb -U postgres acme_design_review
psql -U postgres -d acme_design_review -v ON_ERROR_STOP=1 -f database/schema.sql
```

The script runs in one transaction. It creates 60 rooms, each with a default rate of 10,000 cents, and one development administrator with `admin` / `admin`. It does not create an application database role, database server, Java service, employee, customer, or reservation. It is intentionally not rerunnable over existing tables. The SQL has not been executed against a PostgreSQL server in this workspace.

## Table dictionary

| Table | Primary key | Purpose and principal relationships |
| --- | --- | --- |
| `user_account` | `user_id` | Unique normalized login, salted password hash, name, and role for every account |
| `customer_profile` | `customer_id` | Email/address; one-to-one with a customer-role account |
| `employee_profile` | `employee_id` | Employee-role account and creator reference; name lives in `user_account` |
| `payment_profile` | `payment_profile_id` | One current masked payment profile per customer, with optional provider token |
| `room` | `room_number` | Floor/position, generated view and bed type, and default nightly rate |
| `room_rate_period` | `rate_period_id` | Single-room or all-room dated prices; creator and creation time |
| `reservation` | `reservation_id` | Customer, assigned room, guest-name snapshot, date range, status, and lifecycle timestamps |
| `reservation_night` | `(reservation_id, night_date)` | Each reserved night's quoted price, fixed at booking |
| `guest_charge` | `charge_id` | Named service charges linked to a reservation and adding employee |
| `checkout_record` | `checkout_id` | One final checkout per reservation; date, employee, masked card snapshot, and total |
| `checkout_line` | `(checkout_id, line_number)` | Snapshot of nightly and service bill lines at checkout |

Customers have many reservations, rooms have many reservations across nonoverlapping active dates, and reservations have many nightly prices and service charges. A reservation has at most one final checkout record, which has many itemized lines. Price rules target one room or all rooms when `room_number` is NULL. These relationships are described here for implementation; this is not the requested ER diagram.

SQL identifiers are numeric identities except room numbers and composite line keys. The browser demo uses UUIDs/short confirmation strings instead. A backend adapter must map these identifiers and map UI statuses (`Upcoming`, `Checked in`, `Checked out`, `Cancelled`) to SQL values (`upcoming`, `checked_in`, `checked_out`, `cancelled`).

## Rules covered by schema constraints

- Unique normalized login and allowed account roles.
- Role-qualified foreign keys for employee and customer profile ownership.
- Room positions limited to five floors and twelve positions, with view and bed type derived from position.
- Valid positive amounts and ordered date ranges of at most 366 nights.
- Active reservation date conflicts prevented by a GiST exclusion constraint on room plus a half-open date range.
- Only one Checked in reservation per room, even if an earlier guest's reserved dates have expired.
- One stored quote per reservation/night and one final checkout per reservation.
- Referential integrity for customer, room, charge, checkout, and employee references.

Foreign keys and column checks do not enforce every operational rule. In particular, `created_by` references an account but does not by itself prove the account is an administrator. PostgreSQL permissions and server authorization must enforce that restriction.

## Required handwritten SQL and transaction behavior

The existing service in `backend/` supplies a controller, service, and JDBC repository with handwritten queries. Preserve that work during integration. The frontend must be connected to the service, and its business rules and database transactions need review against the scenarios below. The assignment requires explicit parameterized SQL rather than Spring Data JPA or JdbcTemplate.

### Registration and authentication

Validate fields server-side. Insert the account, customer profile, and payment profile in one transaction. Enforce eight-character minimum passwords when creating/changing passwords; the seeded admin is the stated exception. Hash passwords with per-password random salts; the development SQL seed uses the same PBKDF2-HMAC-SHA256 format as the frontend (100,000 iterations, 32-byte output, lowercase hexadecimal encoding, UTF-8 input). Its fixed seed salt is for the initial demo account only.

Use secure server sessions rather than accepting an arbitrary actor ID from a browser. Verify the current password before changing it. Never return password hashes or salts in a user-facing API response. Payment tokenization, if adopted, belongs in the integrated payment flow; the frontend demo has no processor.

### New reservation

1. Authorize the customer and validate dates/preferences using the agreed hotel timezone.
2. Find matching rooms with no overlapping Upcoming/Checked in reservation using `[start, end)` dates, in room-number order.
3. Lock the candidate room in the transaction, then recheck availability. All room-allocation paths must follow the same locking strategy.
4. For each night, select the latest matching `room_rate_period` by descending `rate_period_id`; fall back to `room.base_rate_cents`.
5. Insert the reservation and exactly one `reservation_night` per reserved night.
6. Commit before returning confirmation. Handle exclusion conflicts by retrying another candidate or reporting unavailability.

The server must enforce nightly quote completeness and that each `night_date` lies within the reservation. Those cross-row rules are not enforced by the supplied DDL.

### Cancellation and check-in

Lock the reservation row before changing its status. Cancellation requires ownership, Upcoming status, and today's date strictly before arrival. Check-in requires an employee, matching guest name, Upcoming status, and today within `[arrival, departure)`. Verify actual room occupancy as well as booked dates. Update status/timestamps atomically. The schema's partial unique index prevents two guests from being checked into one room.

### Charges and checkout

Every charge-add and checkout path should lock the same reservation row first, so a charge cannot race with final billing. A charge requires an employee and a currently Checked in stay before departure. Reject changes after checkout.

For checkout, lock and verify the Checked in reservation, total all `reservation_night` prices plus `guest_charge` amounts, and insert `checkout_record` plus a complete set of `checkout_line` snapshots. Include every reserved night even if checkout is early. Copy the current masked payment details into the final record, set the checkout date/timestamps, change the reservation status, and commit together. The unique reservation reference prevents duplicate checkout records. Server logic must ensure the line sum matches `total_charge_cents`; the DDL alone cannot guarantee this aggregate equality. Preserve final records as read-only through server permissions and routes.

Overdue guests must be processed through checkout. Do not silently release an occupied room when its departure date arrives, because a later guest must not be checked into the same occupied room. There is no stay-extension command in the frontend.

## Verification after backend integration

Confirm table creation and 60 seeded rooms, verify seeded administrator authentication, then run the acceptance scenarios in [Requirements and Verification](REQUIREMENTS.md) against the actual API and database. Include simultaneous booking and charge-versus-checkout tests using separate sessions. The Node tests validate the frontend domain model only; they do not establish PostgreSQL or Java correctness.
