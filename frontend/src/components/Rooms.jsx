import { useState } from "react";
import { PageHead, useHotel } from "../HotelContext";
import { money, roomRate, rooms } from "../data/hotelData";

export function Rooms() {
  const { state, day, setModal } = useHotel();
  const [floor, setFloor] = useState(0);
  const [view, setView] = useState("");
  return (
    <main className="content">
      <PageHead
        eyebrow="PROPERTY"
        title="Room status"
        description="60 rooms · 5 floors · 6 ocean and 6 pool rooms on each floor. Prices shown are for tonight."
      />
      <div className="filters">
        {[0, 1, 2, 3, 4, 5].map((value) => (
          <button
            className={floor === value ? "selected" : ""}
            key={value}
            onClick={() => setFloor(value)}
          >
            {value ? `Floor ${value}` : "All floors"}
          </button>
        ))}
        <label className="field compact">
          <span className="sr-only">Filter by view</span>
          <select
            value={view}
            onChange={(event) => setView(event.target.value)}
          >
            <option value="">All views</option>
            <option>Ocean</option>
            <option>Pool</option>
          </select>
        </label>
      </div>
      <div className="room-list">
        {[1, 2, 3, 4, 5]
          .filter((value) => !floor || floor === value)
          .map((value) => (
            <section key={value} className="floor">
              <div className="floor-label">
                Floor {value}
                <small>{view ? "6" : "12"} rooms</small>
              </div>
              <div className="mini-rooms">
                {rooms
                  .filter(
                    (room) =>
                      room.floor === value && (!view || room.view === view),
                  )
                  .map((room) => {
                    const occupied = state.reservations.find(
                      (stay) =>
                        stay.room === room.number &&
                        stay.status === "Checked in",
                    );
                    const reserved = state.reservations.some(
                      (stay) =>
                        stay.room === room.number &&
                        stay.status === "Upcoming" &&
                        stay.start <= day &&
                        day < stay.end,
                    );
                    const status = occupied
                      ? "Occupied"
                      : reserved
                        ? "Reserved"
                        : "Available";
                    return (
                      <button
                        className={`mini ${status.toLowerCase()}`}
                        key={room.number}
                        onClick={() =>
                          setModal({ type: "room", number: room.number })
                        }
                      >
                        <b>
                          {room.number}{" "}
                          <span className="room-price">
                            {money(roomRate(state, room.number, day))}
                          </span>
                        </b>
                        <span>
                          {room.view} · {room.type}
                        </span>
                        <span className="room-state">
                          {status}
                          {occupied && day >= occupied.end
                            ? " · checkout due"
                            : ""}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </section>
          ))}
      </div>
    </main>
  );
}
