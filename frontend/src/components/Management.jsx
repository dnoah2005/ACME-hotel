import { useState } from "react";
import { ActionForm, Empty, Field, PageHead, useHotel } from "../HotelContext";
import {
  addDays,
  fullName,
  hashPassword,
  money,
  rooms,
  validateNewPassword,
} from "../data/hotelData";
import { AccountFields } from "./Auth";
import { PasswordForm } from "./PasswordChange";
import { ReservationTable } from "./Reservations";

export function Administration() {
  const { state, run, day, createEmployee } = useHotel();
  const employees = state.users.filter((user) => user.role === "employee");
  return (
    <main className="content">
      <PageHead
        eyebrow="ADMINISTRATOR"
        title="Administration"
        description="Create staff accounts, reset employee passwords, and manage prices for future bookings."
      />
      <div className="split management-grid">
        <section className="panel form-panel">
          <h2>Create employee</h2>
          <ActionForm
            submit="Create employee account"
            onSubmit={async (values, form) => {
              await createEmployee(values);
              form.reset();
            }}
          >
            <AccountFields />
          </ActionForm>
          <h3>Employee accounts</h3>
          {employees.length ? (
            <ul className="employee-list">
              {employees.map((user) => (
                <li key={user.id}>
                  {fullName(user)} <code>{user.login}</code>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No employees yet.</Empty>
          )}
          {employees.length > 0 && (
            <>
              <h3>Reset employee password</h3>
              <ActionForm
                submit="Reset employee password"
                onSubmit={async (values, form) => {
                  validateNewPassword(values.employeePassword, values.employeeConfirm);
                  await run("employeePassword", {
                    id: values.employeeId,
                    password: values.employeePassword,
                    credential: await hashPassword(values.employeePassword),
                  });
                  form.reset();
                }}
              >
                <Field label="Employee">
                  <select name="employeeId" required defaultValue="">
                    <option value="" disabled>Select an employee</option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {fullName(employee)} ({employee.login})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="New employee password (at least 8 characters)"
                  name="employeePassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                />
                <Field
                  label="Confirm new employee password"
                  name="employeeConfirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                />
                <p className="muted">
                  The employee's current password is not required. Give them the new
                  password to use at their next sign-in.
                </p>
              </ActionForm>
            </>
          )}
        </section>
        <section className="panel form-panel">
          <h2>Set nightly prices</h2>
          <ActionForm
            submit="Save price period"
            onSubmit={async (values, form) => {
              await run("rate", {
                ...values,
                amount: Math.round(Number(values.amount) * 100),
              });
              form.reset();
            }}
          >
            <Field label="Room">
              <select name="room">
                <option value="all">All 60 rooms</option>
                {rooms.map((room) => (
                  <option key={room.number} value={room.number}>
                    Room {room.number} · {room.view} · {room.type}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-row">
              <Field
                label="First night (included)"
                name="start"
                type="date"
                min={day}
                defaultValue={day}
              />
              <Field
                label="End date (excluded)"
                name="end"
                type="date"
                min={addDays(day, 1)}
                defaultValue={addDays(day, 1)}
              />
            </div>
            <Field
              label="Price per night (USD)"
              name="amount"
              type="number"
              min="0.01"
              max="1000000"
              step="0.01"
              placeholder="200.00"
            />
            <p className="muted">
              Default $100/night. The most recently saved matching price
              applies, including when single-room and all-room periods overlap.
              Existing reservations keep their quoted rates.
            </p>
          </ActionForm>
        </section>
      </div>
      <section className="panel">
        <div className="panel-title">
          <h3>Price periods · newest first</h3>
        </div>
        {state.rates.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>ROOMS</th>
                  <th>FIRST NIGHT</th>
                  <th>END (EXCLUDED)</th>
                  <th>PER NIGHT</th>
                </tr>
              </thead>
              <tbody>
                {[...state.rates].reverse().map((rate) => (
                  <tr key={rate.id}>
                    <td>{rate.room === "all" ? "All rooms" : rate.room}</td>
                    <td>{rate.start}</td>
                    <td>{rate.end}</td>
                    <td>{money(rate.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>All rooms start at $100 per night.</Empty>
        )}
      </section>
    </main>
  );
}
export function Settings() {
  const { user } = useHotel();
  return (
    <main className="content">
      <PageHead
        eyebrow="YOUR ACCOUNT"
        title="Account settings"
        description={`${fullName(user)} · ${user.login} · ${user.role}`}
      />
      <section className="panel form-panel settings-panel">
        <h2>Change password</h2>
        <PasswordForm />
        {user.role === "customer" && (
          <p className="muted account-summary">
            {user.email}
            <br />
            {user.address}
            <br />
            Demo card ending {user.cardLast4} · expires {user.expiry}
          </p>
        )}
      </section>
    </main>
  );
}
export function Guests() {
  const { state } = useHotel();
  const [search, setSearch] = useState("");
  return (
    <main className="content">
      <PageHead
        eyebrow="FRONT DESK"
        title="Guest lookup"
        description="Find a reservation by guest name, then open the stay to check in, add charges, or check out."
      />
      <label className="field guest-search">
        <span>Guest name</span>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Enter first or last name"
        />
      </label>
      <section className="panel">
        {search.trim() ? (
          <ReservationTable
            reservations={state.reservations.filter((stay) =>
              stay.guest.toLowerCase().includes(search.trim().toLowerCase()),
            )}
          />
        ) : (
          <Empty>Enter a guest name to find matching reservations.</Empty>
        )}
      </section>
    </main>
  );
}
export function Billing() {
  const { state, setModal } = useHotel();
  return (
    <main className="content">
      <PageHead
        eyebrow="CHECKOUT RECORDS"
        title="Billing"
        description="Saved itemized demo bills. Payment information is masked; no card is charged."
      />
      <section className="panel">
        {state.payments.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>RESERVATION / GUEST</th>
                  <th>CHECKOUT DATE</th>
                  <th>CARD</th>
                  <th>TOTAL</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...state.payments].reverse().map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <b>{payment.guest}</b>
                      <small className="cell-sub">
                        {payment.reservationId}
                      </small>
                    </td>
                    <td>{payment.date}</td>
                    <td>
                      •••• {payment.cardLast4}
                      <small className="cell-sub">
                        Expires {payment.expiry}
                      </small>
                    </td>
                    <td>{money(payment.total)}</td>
                    <td>
                      <button
                        className="outline"
                        onClick={() =>
                          setModal({ type: "stay", id: payment.reservationId })
                        }
                      >
                        Itemized bill
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            Checkout records will appear here after an employee completes a
            guest checkout.
          </Empty>
        )}
      </section>
    </main>
  );
}
