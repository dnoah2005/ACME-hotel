# ACME Hotel User Manual

## Purpose and setup

This application demonstrates ACME Hotel's customer, administrator, and employee workflows. Data stays in the same browser profile on the same local website. Use fictitious names, addresses, passwords, and card details. Checkout records a demo bill; it does not charge a real card or write to PostgreSQL. The separate service in `backend/` is not connected to these screens, and its accounts and reservations are independent of the browser demo.

1. Install Node.js 22.12 or newer and npm.
2. Open a terminal in the project's `frontend` folder (`cd frontend` from the repository root).
3. Run `npm ci`, then `npm run dev`.
4. Open the URL printed in the terminal, usually `http://localhost:5173`.
5. Keep the terminal running while using the application.

To review a production build locally, run `npm run build`, then `npm run preview` and open the printed URL. Development and preview URLs use different browser storage when their ports differ.

## Initial logins and navigation

| Role | Initial login | Initial password | How the account is created |
| --- | --- | --- | --- |
| Administrator | `admin` | `admin` | Initialized on first use |
| Employee | None | None | Administrator creates the account |
| Customer | None | None | Customer selects Create new user |

On the administrator's first sign-in, **Change your password to continue** appears. Enter the current starter password (`admin`), choose a different password of 8–128 characters, confirm it, and select **Update password**. The dashboard stays unavailable until the change is saved. Refreshing or signing out does not skip this step. Future sign-ins require the new password. This also applies to existing saved administrator accounts that still use `admin`; accounts with an already changed password keep that password.

The new password persists in this browser across refreshes and application restarts. Clearing this site's browser data resets the demo, including the administrator password.

Sign in using the login and password. Logins ignore letter case and surrounding spaces; passwords are case sensitive. The sidebar shows pages available to your role. Select Sign out before switching roles; on a narrow screen, use Exit at the bottom of the sidebar. Refreshing retains saved data and your tab's session. Separate browser profiles, devices, and website origins do not share records.

## Customer registration

1. On the sign-in screen, select **New here? Create new user**.
2. Enter a unique login, password, first name, last name, email, and postal address.
3. Enter a fictitious card number, expiration month, and CRC/security code.
4. Select **Create account**. A success message appears and the sign-in form returns.
5. Sign in with the new login and password.

Logins contain 3–40 letters, digits, dots, underscores, or hyphens. New passwords require at least eight characters. Card numbers contain 13–19 digits, with optional spaces or hyphens. The security code contains three or four digits. Expiration must be the current month or later. For this demo, `4111 1111 1111 1111`, a future expiration month, and `123` work as fictitious payment details. Validation checks format, not whether a real account exists. Only the last four digits and expiration month are retained; the full card number and security code are discarded.

## Create a reservation

1. Select **+ New reservation** or **Plan a stay**.
2. Choose arrival and departure dates. Arrival can be today or later; departure must follow arrival. A stay may contain at most 366 nights.
3. Choose **Ocean** or **Pool** and **Single king** or **Double queen**. All four combinations are supported.
4. Review the room assignment, number of nights, and total displayed in the quote.
5. Select **Confirm reservation**. A success message gives the confirmation number, assigned room, and room total. The reservation appears in My reservations.

If no matching room is available, change your dates or preferences. A failed booking does not create a reservation. Arrival is included and departure is excluded: December 6–9 is three nights. The quote uses each night's applicable rate. By assumption, there are no taxes or automatic fees. Prices already saved on a reservation remain fixed when the administrator changes rates later.

## Review or cancel a reservation

Open **My reservations**, use its status filters or search field, and select **View stay**. You can see room details, dates, status, and an itemized bill preview. Service charges added by employees appear here. After checkout, the final bill includes the recorded date and masked demo card; select **Print final bill** to print or save it as a PDF through your browser.

To cancel, open an Upcoming reservation before its arrival date, select **Cancel reservation**, then **Confirm free cancellation**. You may choose Keep reservation before confirming. A successful cancellation releases the room and shows No charge. Cancellation is unavailable starting on arrival day and after check-in. An early checkout still includes every originally reserved night.

## Administrator tasks

### Create an employee

1. Sign in as `admin` / `admin` on a fresh installation.
2. Open **Administration**.
3. Under Create employee, enter a unique login, password, first name, and last name.
4. Select **Create employee account**. The account appears in the employee list.
5. Give the employee their chosen demo credentials outside the application. The UI does not display the saved password.

### Reset an employee password

1. Sign in as administrator and open **Administration**.
2. Under **Reset employee password**, select the employee by name and login.
3. Enter and confirm a new password of 8–128 characters.
4. Select **Reset employee password** and wait for the success message.
5. Give the employee the new password outside the application. Their previous password will no longer work at sign-in.

The employee's current password is not required. Only administrators can reset employee passwords; customer and administrator accounts cannot be targeted by this form. With the backend running, the replacement is saved to the account in PostgreSQL and survives browser data resets and server restarts.

### Change room prices

1. Open **Administration**, then Set nightly prices.
2. Select one room or **All 60 rooms**.
3. Enter the first night, end date, and price per night in USD. The first date is included and the end date is excluded.
4. Select **Save price period** and review the saved rule below the forms.

All rooms initially cost $100/night. For example, a $200 rule from March 15 to March 22 applies to the seven nights March 15–21. If periods overlap, the most recently saved matching rule wins, even across single-room and all-room rules. Outside matching periods the default applies. Rates apply to new reservations; they do not recalculate existing bookings. Price periods cannot begin in the past and can contain at most 366 nights.

### Change the administrator password

Open **Account settings**, enter the current password, enter and confirm a new password of at least eight characters, and select **Update password**. The previous password will no longer sign in. Employees and customers can use the same page to change their own passwords.

## Employee tasks

### Find a guest and check in

1. Sign in using an employee account created by the administrator.
2. Open **Guest lookup** and enter a first or last name, or use the search field in **Reservations**. Multiple matches remain separate reservations.
3. Select **View stay** for the correct reservation.
4. During its valid check-in dates, enter the guest's full name under Check in guest.
5. Select **Check in & display room number**. The modal displays the assigned room number and departure date. Use **Print room assignment / bill** for a paper copy.

The name must match the reservation, ignoring case and repeated spaces. Check-in is allowed on arrival day through the day before departure. A guest cannot check in if the previous occupant has not been checked out. Use the reservation number and dates to distinguish guests with identical names.

### Add charges

Open a Checked in stay before its departure date. Under Add a charge, enter a description such as Breakfast or WiFi and a positive USD amount, then select **Add charge**. Each charge appears separately in the bill. There is no charge editing or refund workflow in this demo; verify the amount before adding it.

### Check out and review the bill

1. Find the checked-in guest and open the stay.
2. Review the itemized bill. It contains a separate line for each reserved night and each service charge.
3. Select **Complete checkout**, which also displays the total.
4. The status changes to Checked out. The final bill and masked card details appear, and a record is saved under **Billing**.
5. Select **Print final bill** to print or save as PDF.

Early checkout bills all reserved nights, plus service charges. A second checkout cannot create a duplicate bill. On or after departure day, the overview and room grid flag checkout as due. Additional service charges and reservation extensions are unavailable; staff must complete checkout to release an occupied room. The application cannot physically remove a guest from a room.

## Room status and billing pages

Employees and administrators can open **Room status** to view all 60 rooms, filter by floor and view, and open room details. Available means unoccupied and not reserved for the current hotel date; future availability is checked separately during booking. Reserved means an upcoming reservation covers tonight; Occupied means staff have checked in the guest and have not completed checkout. Prices on room cards apply to tonight.

Employees can open **Billing** to review completed checkout dates, reservation references, masked cards, and totals. Select Itemized bill to reopen the corresponding final bill. The administrator manages employee accounts and pricing; employee credentials are required for front-desk actions and billing.

## Storage and troubleshooting

- **Incorrect login or password:** check the login and password case. `admin/admin` works only before its password has been changed in this browser's saved data.
- **No matching rooms:** try different dates, view, or bed type. Each view/bed combination has 15 rooms in total.
- **Can't cancel:** cancellation requires an Upcoming stay whose arrival date is after today.
- **Can't check in:** verify the full name, dates, status, and previous occupant's checkout.
- **Checkout due:** complete checkout; a reservation cannot be extended in this interface.
- **Saved data missing:** return to the same browser profile, URL, and port. Private browsing or cleared storage starts a separate demo.
- **Storage unavailable or full:** allow site storage or free browser storage space. A failed save is reported as an error rather than a successful booking.
- **Another tab changed hotel data:** review the update or reload before retrying. Cross-tab updates are best effort; the demo is intended for sequential use and provides no database transaction guarantees.
- **Password hashing unavailable:** open the app through localhost or HTTPS in a modern browser.

To reset a disposable demo, sign out, close other hotel tabs, clear this site's local and session storage through browser developer tools, and reload. This permanently removes that browser's accounts, bookings, price rules, and checkout records and restores the initial administrator. Do not reset data you need to retain.
