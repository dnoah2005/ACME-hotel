import { useState } from "react";
import { Empty, PageHead, useHotel } from "../HotelContext";
import { money, statusClass, total } from "../data/hotelData";

export function ReservationTable({ reservations }) {
  const { setModal, day } = useHotel();
  if (!reservations.length)
    return <Empty>No reservations match this view.</Empty>;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>RESERVATION / GUEST</th>
            <th>ROOM</th>
            <th>ARRIVAL → DEPARTURE</th>
            <th>TOTAL</th>
            <th>STATUS</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {reservations.map((stay) => (
            <tr key={stay.id}>
              <td>
                <b>{stay.guest}</b>
                <small className="cell-sub">{stay.id}</small>
              </td>
              <td>#{stay.room}</td>
              <td>
                {stay.start}
                <br />
                {stay.end}
              </td>
              <td>
                {stay.status === "Cancelled" ? money(0) : money(total(stay))}
              </td>
              <td>
                <span className={`pill ${statusClass(stay.status)}`}>
                  {stay.status}
                </span>
                {stay.status === "Checked in" && day >= stay.end && (
                  <small className="due">Checkout due · no extension</small>
                )}
                {stay.status === "Upcoming" && day >= stay.end && (
                  <small className="due">Missed arrival</small>
                )}
              </td>
              <td>
                <button
                  className="outline"
                  onClick={() => setModal({ type: "stay", id: stay.id })}
                >
                  View stay
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Reservations() {
  const { state, user, day, setModal } = useHotel();
  const [filter, setFilter] = useState("All stays");
  const [search, setSearch] = useState("");
  const list = state.reservations.filter(
    (stay) =>
      (user.role !== "customer" || stay.customerId === user.id) &&
      `${stay.guest} ${stay.room} ${stay.id}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "All stays" ||
        (filter === "Arriving today" &&
          stay.start === day &&
          stay.status === "Upcoming") ||
        (filter === "In house" && stay.status === "Checked in") ||
        (filter === "Departing / due" &&
          stay.end <= day &&
          stay.status === "Checked in") ||
        stay.status === filter),
  );
  return (
    <main className="content">
      <PageHead
        eyebrow="GUEST STAYS"
        title={user.role === "customer" ? "My reservations" : "Reservations"}
        description="Arrival is included; departure is excluded. Every reserved night is billed."
      >
      </PageHead>
      <section className="table-panel">
        <div className="table-filters">
          {(user.role === "customer"
            ? [
                "All stays",
                "Upcoming",
                "Checked in",
                "Checked out",
                "Cancelled",
              ]
            : ["All stays", "Arriving today", "In house", "Departing / due"]
          ).map((name) => (
            <button
              key={name}
              className={filter === name ? "selected" : ""}
              onClick={() => setFilter(name)}
            >
              {name}
            </button>
          ))}
          <label className="filter-search">
            <span className="sr-only">Search reservations</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Guest, room, or reservation"
            />
          </label>
        </div>
        <ReservationTable reservations={[...list].reverse()} />
      </section>
    </main>
  );
}
