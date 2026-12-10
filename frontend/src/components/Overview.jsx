import { PageHead, useHotel } from "../HotelContext";
import { money } from "../data/hotelData";
import { ReservationTable } from "./Reservations";

function Stat({ label, value, detail }) {
  return (
    <div className="stat">
      <div>
        <p>{label}</p>
        <h2>{value}</h2>
        <small className="green">{detail}</small>
      </div>
    </div>
  );
}
export function Overview() {
  const { state, user, day, setActive, setModal } = useHotel();
  const own = state.reservations.filter((stay) => stay.customerId === user.id);
  const inHouse = state.reservations.filter(
    (stay) => stay.status === "Checked in",
  );
  const arrivals = state.reservations.filter(
    (stay) => stay.start === day && stay.status === "Upcoming",
  );
  const due = inHouse.filter((stay) => stay.end <= day);
  const customer = user.role === "customer";
  return (
    <main className="content">
      <PageHead
        eyebrow={customer ? "YOUR SEASIDE HOUSE" : "TODAY AT A GLANCE"}
        title={`Welcome, ${user.firstName}`}
        description={
          customer
            ? "Plan a stay, review your reservations, and travel at your own pace."
            : "Your property overview, calculated from saved hotel activity."
        }
      >
        <button
          className="outline"
          onClick={() =>
            customer ? setModal({ type: "new" }) : setActive("rooms")
          }
        >
          {customer ? "+ New Reservation" : "View room grid →"}
        </button>
      </PageHead>
      <section className="stats">
        {customer ? (
          <>
            <Stat
              label="Upcoming stays"
              value={own.filter((stay) => stay.status === "Upcoming").length}
              detail="Your confirmed reservations"
            />
            <Stat
              label="In progress"
              value={own.filter((stay) => stay.status === "Checked in").length}
              detail="Enjoy your stay"
            />
            <Stat
              label="Completed stays"
              value={own.filter((stay) => stay.status === "Checked out").length}
              detail="Thank you for visiting"
            />
            <Stat
              label="Starting rate"
              value="$100"
              detail="Per room, per night; date prices vary"
            />
          </>
        ) : (
          <>
            <Stat
              label="Occupancy"
              value={`${Math.round((inHouse.length / 60) * 100)}%`}
              detail={`${inHouse.length} of 60 rooms occupied`}
            />
            <Stat
              label="Arrivals today"
              value={arrivals.length}
              detail="Awaiting check-in"
            />
            <Stat
              label="Departures due"
              value={due.length}
              detail="Today and outstanding departures"
            />
            <Stat
              label="Recorded today"
              value={money(
                state.payments
                  .filter((payment) => payment.date === day)
                  .reduce((sum, payment) => sum + payment.total, 0),
              )}
              detail="Demo checkout totals"
            />
          </>
        )}
      </section>
      {due.length > 0 && !customer && (
        <p className="warning" role="status">
          {due.length} guest(s) must check out. Reservations cannot be extended;
          employees must complete checkout to release occupied rooms.
        </p>
      )}
      {user.role !== "admin" ? (
        <section className="panel">
          <div className="panel-title">
            <div>
              <h3>
                {customer
                  ? "Your recent reservations"
                  : "Today’s arrivals and due departures"}
              </h3>
              <p>
                {customer
                  ? "Open a stay to review its details or bill."
                  : "Search all guest names from Reservations or Guest lookup."}
              </p>
            </div>
            <button onClick={() => setActive("reservations")}>
              View all →
            </button>
          </div>
          <ReservationTable
            reservations={
              customer ? [...own].reverse().slice(0, 5) : [...arrivals, ...due]
            }
          />
        </section>
      ) : (
        <section className="panel admin-intro">
          <h2>Manage your hotel</h2>
          <p>
            Create employee logins and set nightly prices for a single room or
            all 60 rooms.
          </p>
          <button
            className="outline"
            onClick={() => setActive("administration")}
          >
            Open administration →
          </button>
        </section>
      )}
      <section className="split overview-notes">
        <div className="panel admin-intro">
          <p className="eyebrow">THE PROPERTY</p>
          <h3>Find your favorite view</h3>
          <p>
            Rooms X01–X06 face the ocean; X07–X12 face the pool. Odd room
            numbers have one king bed. Even room numbers have two queen beds.
          </p>
        </div>
        <div className="panel admin-intro">
          <p className="eyebrow">STAY POLICIES</p>
          <h3>Clear plans, easy arrivals</h3>
          <p>
            Cancel free before arrival day. Early checkout includes all reserved
            nights. Stays end on the booked departure date.
          </p>
        </div>
      </section>
    </main>
  );
}
