# ACME Hotel Assumptions

These are the rules implemented in the frontend and proposed for the database. **They have not been approved by the instructor/client.** Review the open decisions during lab before presenting them as agreed requirements.

## Requirements taken directly from the assignment

- The hotel has five floors with twelve rooms per floor, numbered 101–112 through 501–512.
- Positions 01–06 face the ocean; 07–12 face the pool. Odd room numbers contain a single king bed; even room numbers contain two queen beds.
- Customers must register and log in before managing reservations.
- Registration requests login, password, first and last names, email, postal address, credit card number, expiration, and CRC code.
- Customers select arrival, departure, view, and bed type and receive an immediate booking result.
- Customers may cancel without charge before arrival day.
- The initial administrator is `admin` / `admin`, can change their password, create named employees, and change room prices for date periods.
- Rooms initially cost $100 per night. Employees check guests in/out and add charges. Checkout includes an itemized bill, and early departure still bills all reserved nights.

## Proposed operational rules to confirm

| Topic | Implemented assumption | Client decision |
| --- | --- | --- |
| Hotel identity | ACME Hotel uses the existing Seaside House property label. | Pending |
| Date boundaries | Arrival date is included; departure is excluded. December 6–9 is three nights. | Pending |
| Hotel time | Today is the device's local calendar date. A deployed server should use one agreed hotel timezone. | Pending: choose hotel timezone |
| Booking horizon | Same-day reservations are allowed; past arrivals are rejected. Maximum stay and individual price period length are 366 nights. | Pending |
| Guest identity | One registered customer is the named guest on each reservation. Multiple reservations per customer are allowed; booking for other people and multi-room group bookings are not separate workflows. | Pending |
| Room allocation | The first available room in room-number order matching view and bed type is assigned at confirmation. Customers cannot choose a floor or exact room. | Pending |
| Availability | Active Upcoming/Checked in reservations block overlapping dates. Cancelled and Checked out stays do not. Back-to-back reservations are allowed. | Pending |
| Early checkout inventory | An early checkout releases the room for subsequent bookings even though the original guest pays all reserved nights. | Pending |
| Check-in window | Check-in is allowed on or after arrival day and before departure day. No hourly check-in/check-out times are modeled. | Pending |
| Name matching | Employee name entry must match the reservation's full name, ignoring case and repeated spaces. Confirmation number and dates disambiguate identical names. | Pending |
| Overstay handling | No extension workflow exists. Charges are disabled from departure day; staff see checkout-due alerts. The room remains physically occupied in the UI until an employee records checkout, preventing a second check-in to it. | Pending |
| Missed arrivals | A missed arrival remains Upcoming with a warning after its date range. No automatic no-show charge, cancellation, or checkout is created. | Pending: define no-show policy |
| Cancellation cutoff | Cancellation is allowed only while Upcoming and only when today is earlier than arrival. Same-day cancellation is unavailable. | Pending |
| Pricing conflicts | The most recently saved matching price rule wins for each room/night. A later all-room rule can override an earlier single-room rule. | Pending |
| Rate protection | Nightly prices are copied into a reservation at booking and never recalculated because of later price rules. | Pending |
| Currency and rounding | USD only. Prices and service charges are stored as integer cents, with positive amounts up to $1,000,000 per line. | Pending |
| Fees | No taxes, deposits, resort fees, discounts, occupancy surcharges, penalties, or automatic charges are added. | Pending |
| Additional charges | Employees may add positive description/amount entries during an active checked-in stay before departure. Quantity is included in the description/amount if needed. Charge editing, refunds, and negative adjustments are outside the current frontend. | Pending |
| Checkout record | One final record per reservation, containing date, masked card details, full total, and a snapshot of every bill line. Staff review the bill before completing checkout. | Pending |
| Role separation | Administrators manage employees and prices and view aggregate room information. Employees perform front-desk and billing actions. Customers access only their own stays. | Pending |
| Account changes | All roles can change their own password. Profile editing, card replacement, employee removal, password recovery, and creating additional administrators are outside this frontend. | Pending |
| Login rules | Logins are unique regardless of case and normalized to lowercase; new passwords require at least eight characters. Only the initial seeded password is `admin`. | Pending |

## Payment interpretation requiring confirmation

The assignment's CRC field is interpreted as the card security code, commonly labeled CVV/CVC. Registration accepts it for the demonstration but never saves it. Only the last four card digits and expiration month are retained. The demo validates card format rather than contacting a bank, performing a card-number checksum check, or charging a card.

The phrase “credit card information” in the checkout table is interpreted as masked card information, expiration, and an eventual processor reference. The database design provides a payment-provider token field for server integration; it does not store raw card numbers or security codes. Confirm this interpretation with the instructor before final submission. No tokenization service is implemented in this repository.

## Implementation boundaries

The repository contains a React/Vite frontend under `frontend/` and a separate Spring Boot/JDBC service under `backend/`. The frontend's records remain local to a browser origin and profile; it does not use the service yet. Local role checks and salted password hashes support the demo, but anyone with access to that browser's developer tools can inspect or modify its storage. These frontend checks are not server-enforced authentication.

Cross-tab storage notifications and stale-data checks help sequential demos, but cannot guarantee atomic booking across simultaneous tabs or devices. Real reservation allocation, role checks, and checkout persistence require server transactions and database constraints. Staff cannot enforce a physical checkout automatically through software.

`backend/src/main/resources/schema.sql` is the existing service's schema. `database/schema.sql` is an alternative implementation model written from the requirements and frontend model, not generated from an ER diagram. The two schemas and their credential formats differ; adopting the alternative requires deliberate backend changes. The ER diagram and slides remain separate deliverables, as requested. Backend integration and verification, deployment, real payments, and Canvas upload are outside the frontend work completed here. The included ZIP is a frontend/documentation handoff and needs the remaining course deliverables before submission.

## Client review record

| Date | Assumption or requirement | Client response | Follow-up |
| --- | --- | --- | --- |
| To complete during lab | To complete | Pending | To complete |
