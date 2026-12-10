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
