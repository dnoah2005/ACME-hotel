import { useEffect, useRef, useState } from "react";
import { ActionForm, Empty, Field, useHotel } from "../HotelContext";
import {
  addDays,
  money,
  quote,
  rooms,
  roomRate,
  statusClass,
  total,
} from "../data/hotelData";

export function Modal({ item, close }) {
  const { state, user } = useHotel();
  const container = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    container.current?.focus();
    function keydown(event) {
      if (event.key === "Escape") close();
      if (event.key === "Tab") {
        const targets = [
          ...container.current.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select, [tabindex="0"]',
          ),
        ];
        const first = targets[0],
          last = targets.at(-1);
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === container.current)
        ) {
          event.preventDefault();
          last?.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === container.current)
        ) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", keydown);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, [close]);
  const stay = state.reservations.find((entry) => entry.id === item.id);
  const permitted =
    user.role === "employee" ||
    (user.role === "customer" && stay?.customerId === user.id);
  const title =
    item.type === "new"
      ? "New reservation"
      : item.type === "room"
        ? `Room ${item.number}`
        : "Reservation & bill";
  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        className="modal"
        ref={container}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <button className="close" onClick={close} aria-label="Close dialog">
          ×
        </button>
        <p className="eyebrow">ACME · SEASIDE HOUSE</p>
        <h2 id="dialog-title">{title}</h2>
        {item.type === "new" && user.role === "customer" ? (
          <NewReservation close={close} />
        ) : item.type === "room" && user.role !== "customer" ? (
          <RoomDetails number={item.number} />
        ) : stay && permitted ? (
          <StayDetails stay={stay} />
        ) : (
          <Empty>This information is unavailable.</Empty>
        )}
      </section>
    </div>
  );
}
function NewReservation({ close }) {
  const { state, user, run, day } = useHotel();
  const [preferences, setPreferences] = useState({
    start: day,
    end: addDays(day, 1),
    view: "Ocean",
    type: "Single king",
  });
  let offer, issue;
  try {
    offer = quote(
      state,
      preferences.start,
      preferences.end,
      preferences.view,
      preferences.type,
    );
  } catch (error) {
    issue = error.message;
  }
  const update = (event) => {
    if (event.target.name)
      setPreferences((current) => ({
        ...current,
        [event.target.name]: event.target.value,
      }));
  };
  return (
    <div onChange={update}>
      <p className="muted">
        Booking for {user.firstName} {user.lastName}. Your room is assigned
        immediately when you confirm.
      </p>
      <ActionForm
        submit="Confirm reservation"
        onSubmit={async (values) => {
          await run("reserve", values);
          close();
        }}
      >
        <div className="form-row">
          <Field
            label="Arrival"
            name="start"
            type="date"
            min={day}
            defaultValue={preferences.start}
          />
          <Field
            label="Departure"
            name="end"
            type="date"
            min={addDays(preferences.start || day, 1)}
            defaultValue={preferences.end}
          />
        </div>
        <div className="form-row">
          <Field label="View">
            <select name="view" defaultValue="Ocean">
              <option>Ocean</option>
              <option>Pool</option>
            </select>
          </Field>
          <Field label="Room type">
            <select name="type" defaultValue="Single king">
              <option>Single king</option>
              <option>Double queen</option>
            </select>
          </Field>
        </div>
        <div className="quote" role="status">
          {issue ? (
            issue
          ) : offer ? (
            <>
              <b>{money(offer.amount)}</b>
              <span>
                {offer.nightlyRates.length} night(s) · room {offer.room.number}
                <br />
                Includes all reserved nights. No taxes or additional fees
                assumed.
              </span>
            </>
          ) : (
            "No matching rooms available. Try another date range or room preference."
          )}
        </div>
        <p className="muted">
          Free cancellation until the day before arrival. Early checkout still
          bills the full reserved stay.
        </p>
      </ActionForm>
    </div>
  );
}
function RoomDetails({ number }) {
  const { state, day, setModal, user } = useHotel();
  const room = rooms.find((entry) => entry.number === number);
  const stays = state.reservations.filter(
    (stay) =>
      stay.room === number && ["Upcoming", "Checked in"].includes(stay.status),
  );
  return (
    <>
      <div className="detail-grid">
        <span>
          View<b>{room.view}</b>
        </span>
        <span>
          Beds<b>{room.type}</b>
        </span>
        <span>
          Tonight’s price<b>{money(roomRate(state, number, day))}</b>
        </span>
        <span>
          Floor<b>{room.floor}</b>
        </span>
      </div>
      <h3>Assigned reservations</h3>
      {user.role === "employee" ? (
        stays.length ? (
          stays.map((stay) => (
            <button
              key={stay.id}
              className="stay-link"
              onClick={() => setModal({ type: "stay", id: stay.id })}
            >
              <b>{stay.guest}</b>
              <span>
                {stay.start} → {stay.end} · {stay.status}
              </span>
            </button>
          ))
        ) : (
          <Empty>No active or upcoming reservations.</Empty>
        )
      ) : (
        <p className="muted">
          {stays.length} active or upcoming reservation(s). Manage room prices
          in Administration.
        </p>
      )}
    </>
  );
}
function Bill({ stay, payment }) {
  const lines = payment?.lines || [
    ...stay.nightlyRates.map((line) => ({
      ...line,
      description: `Room ${stay.room} · reserved night`,
    })),
    ...stay.charges,
  ];
  return (
    <section className="bill">
      <h3>{payment ? "Final itemized bill" : "Itemized bill preview"}</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>DATE</th>
              <th>DESCRIPTION</th>
              <th>AMOUNT</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={`${line.date}-${index}`}>
                <td>{line.date}</td>
                <td>{line.description}</td>
                <td>{money(line.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>
                <b>Total {payment ? "recorded" : "due at checkout"}</b>
              </td>
              <td>
                <b>{money(payment?.total ?? total(stay))}</b>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {payment && (
        <p className="muted">
          Checkout date: {payment.date} · Demo card •••• {payment.cardLast4} ·
          Expires {payment.expiry}
          <br />
          Record: {payment.id}
          <br />
          Demo record only; no payment has been processed.
        </p>
      )}
      <p className="muted">
        All {stay.nightlyRates.length} reserved nights are included, even for
        early checkout.
      </p>
    </section>
  );
}
function StayDetails({ stay }) {
  const { state, user, day, run } = useHotel();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const payment = state.payments.find(
    (entry) => entry.reservationId === stay.id,
  );
  const room = rooms.find((entry) => entry.number === stay.room);
  return (
    <>
      <div className="reservation-heading">
        <b>{stay.guest}</b>
        <small>{stay.id}</small>
        <span className={`pill ${statusClass(stay.status)}`}>
          {stay.status}
        </span>
      </div>
      <div className="detail-grid">
        <span>
          Assigned room
          <b>
            {stay.room} · {room.view} view
          </b>
        </span>
        <span>
          Beds<b>{room.type}</b>
        </span>
        <span>
          Arrival<b>{stay.start}</b>
        </span>
        <span>
          Departure<b>{stay.end}</b>
        </span>
      </div>
      {stay.status === "Cancelled" ? (
        <p className="notice">Cancelled · No charge.</p>
      ) : (
        <Bill stay={stay} payment={payment} />
      )}
      {user.role === "customer" &&
        stay.status === "Upcoming" &&
        day < stay.start && (
          <section className="stay-actions">
            {!confirmCancel ? (
              <button
                className="outline danger"
                onClick={() => setConfirmCancel(true)}
              >
                Cancel reservation
              </button>
            ) : (
              <ActionForm
                submit="Confirm free cancellation"
                onSubmit={async () => {
                  await run("cancel", { id: stay.id });
                  setConfirmCancel(false);
                }}
              >
                <p>
                  Cancel {stay.id}? Your room will be released and no charge
                  will apply.
                </p>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setConfirmCancel(false)}
                >
                  Keep reservation
                </button>
              </ActionForm>
            )}
          </section>
        )}
      {user.role === "customer" &&
        stay.status === "Upcoming" &&
        day >= stay.start && (
          <p className="warning">
            Cancellation is no longer available on or after arrival day.
          </p>
        )}
      {user.role === "employee" &&
        stay.status === "Upcoming" &&
        day >= stay.start &&
        day < stay.end && (
          <section className="stay-actions">
            <h3>Check in guest</h3>
            <ActionForm
              submit="Check in & display room number"
              onSubmit={(values) => run("checkin", { id: stay.id, name: values.name })}
            >
              <Field
                label="Enter guest’s full name"
                name="name"
                placeholder="Match the name on this reservation"
              />
            </ActionForm>
          </section>
        )}
      {user.role === "employee" && stay.status === "Checked in" && (
        <section className="stay-actions">
          <p className="notice">
            Guest checked in · Assigned room <strong>{stay.room}</strong> ·
            Departure {stay.end}
          </p>
          <button className="outline" onClick={() => window.print()}>
            Print room assignment / bill
          </button>
          {day >= stay.end ? (
            <p className="warning">
              Checkout is due. This stay cannot be extended and new service
              charges are disabled. Complete checkout to release the room.
            </p>
          ) : (
            <>
              <h3>Add a charge</h3>
              <ActionForm
                submit="Add charge"
                onSubmit={async (values, form) => {
                  await run("charge", {
                    id: stay.id,
                    description: values.description,
                    amount: Math.round(Number(values.amount) * 100),
                  });
                  form.reset();
                }}
              >
                <div className="form-row">
                  <Field
                    label="Description"
                    name="description"
                    placeholder="Breakfast, WiFi…"
                    maxLength={200}
                  />
                  <Field
                    label="Amount (USD)"
                    name="amount"
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                  />
                </div>
              </ActionForm>
            </>
          )}
          <h3>Complete checkout</h3>
          <ActionForm
            submit={`Complete checkout · ${money(total(stay))}`}
            onSubmit={() => run("checkout", { id: stay.id })}
          >
            <p className="muted">
              Review the itemized bill above. Checkout records today’s date, the
              masked demo card, and the full total.
            </p>
          </ActionForm>
        </section>
      )}
      {payment && (
        <button className="outline print-button" onClick={() => window.print()}>
          Print final bill
        </button>
      )}
    </>
  );
}
