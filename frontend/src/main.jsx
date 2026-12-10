import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { HotelContext } from "./HotelContext";
import {
  addDays,
  execute,
  hashPassword,
  initialState,
  migrateAccounts,
  requiresPasswordChange,
  today,
  verifyPassword,
} from "./data/hotelData";
import { Auth } from "./components/Auth";
import { FirstLoginPasswordChange } from "./components/PasswordChange";
import { Sidebar } from "./components/Sidebar";
import { Topbar } from "./components/Topbar";
import { Overview } from "./components/Overview";
import { Reservations } from "./components/Reservations";
import { Rooms } from "./components/Rooms";
import {
  Administration,
  Billing,
  Guests,
  Settings,
} from "./components/Management";
import { Modal } from "./components/Modal";
import "./styles.css";

const KEY = "acme-hotel-demo-v1";
const SESSION = "acme-hotel-session-v1";
const API_SESSION = "acme-hotel-api-session-v1";
function readState(raw) {
  const parsed = JSON.parse(raw);
  if (
    parsed.version !== 1 ||
    !["users", "reservations", "rates", "payments"].every((key) =>
      Array.isArray(parsed[key]),
    )
  )
    throw new Error(
      "Saved demo data is not in a supported format. Export or clear this site's browser storage before restarting.",
    );
  return parsed;
}
function App() {
  const [state, setState] = useState(null);
  const stateRef = useRef(null);
  const snapshot = useRef(null);
  const [userId, setUserId] = useState(null);
  const [active, setActive] = useState("overview");
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");
  const [fatal, setFatal] = useState("");
  const [day, setDay] = useState(today());
  const [apiSession, setApiSession] = useState(null);
  const closeModal = useCallback(() => setModal(null), []);
  const user = state?.users.find((item) => item.id === userId);
  useEffect(() => {
    let disposed = false;
    async function load() {
      try {
        let raw = localStorage.getItem(KEY);
        if (!raw) {
          const seed = await initialState();
          raw = localStorage.getItem(KEY) || JSON.stringify(seed);
          localStorage.setItem(KEY, raw);
        }
        const loaded = await migrateAccounts(readState(raw));
        // Keep migration and password changes subject to the same cross-tab check.
        if (localStorage.getItem(KEY) !== raw) {
          if (!disposed) await load();
          return;
        }
        const migrated = JSON.stringify(loaded);
        if (migrated !== raw) { localStorage.setItem(KEY, migrated); raw = migrated; }
        if (!disposed) {
          snapshot.current = raw;
          stateRef.current = loaded;
          setState(loaded);
          setUserId(sessionStorage.getItem(SESSION));
          setApiSession(sessionStorage.getItem(API_SESSION));
        }
      } catch (error) {
        if (!disposed)
          setFatal(`Unable to open demo storage. ${error.message}`);
      }
    }
    load();
    const refresh = () => setDay(today());
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function api(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(apiSession ? { "X-Session-Token": apiSession } : {}),
        ...options.headers,
      },
    });
    if (response.ok) return response;
    const body = await response.json().catch(() => null);
    throw new Error(
      body?.error || "The server could not complete that request.",
    );
  }
  async function refreshDatabaseState(token = apiSession) {
    const response = await fetch("/api/state", {
      headers: { "X-Session-Token": token },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || "Could not load the current hotel data.");
    }
    const fresh = await response.json();
    const raw = JSON.stringify(fresh);
    localStorage.setItem(KEY, raw);
    snapshot.current = raw;
    stateRef.current = fresh;
    setState(fresh);
  }
  useEffect(() => {
    if (!apiSession) return;
    const refresh = () => {
      refreshDatabaseState().catch((error) =>
        setNotice(`Could not refresh hotel data: ${error.message}`),
      );
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [apiSession]);
  useEffect(() => {
    function sync(event) {
      if (event.key !== KEY) return;
      if (!event.newValue) {
        setFatal(
          "Demo data was cleared in another tab. Reload to initialize the hotel.",
        );
        return;
      }
      try {
        const updated = readState(event.newValue);
        snapshot.current = event.newValue;
        stateRef.current = updated;
        setState(updated);
        setNotice(
          "Hotel data updated from another tab. Review changes before continuing.",
        );
      } catch (error) {
        setFatal(error.message);
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const run = useCallback(
    async (action, values) => {
      if (localStorage.getItem(KEY) !== snapshot.current)
        throw new Error(
          "Hotel data changed in another tab. Reload and try again.",
        );
      // Validate locally before sending a mutation to the server.
      const outcome = execute(stateRef.current, userId, action, values);
      let reservation;
      if (apiSession || action === "register") {
        if (action === "register")
          await api("/api/auth/register", {
            method: "POST",
            body: JSON.stringify({
              login: values.login,
              password: values.password,
              firstName: values.firstName,
              lastName: values.lastName,
              email: values.email,
              postalAddress: values.address,
              creditCardNumber: values.card,
              cardExpiration: values.expiry,
              cardCrc: values.crc,
            }),
          });
        else if (action === "reserve") {
          const response = await api("/api/customer/reservations", {
            method: "POST",
            body: JSON.stringify({
              startDate: values.start,
              endDate: values.end,
              view: values.view.toUpperCase(),
              bedType:
                values.type === "Single king" ? "SINGLE_KING" : "DOUBLE_QUEEN",
            }),
          });
          reservation = await response.json();
        } else if (action === "cancel")
          await api(`/api/customer/reservations/${values.id}`, {
            method: "DELETE",
          });
        else if (action === "rate")
          await api("/api/admin/prices", {
            method: "POST",
            body: JSON.stringify({
              roomNumber: values.room === "all" ? "" : values.room,
              startDate: values.start,
              endDate: addDays(values.end, -1),
              nightlyPrice: values.amount / 100,
            }),
          });
        else if (action === "checkin")
          await api(
            `/api/employee/check-in?guestName=${encodeURIComponent(values.name)}`,
            {
              method: "POST",
            },
          );
        else if (action === "charge")
          await api(`/api/employee/reservations/${values.id}/charges`, {
            method: "POST",
            body: JSON.stringify({
              description: values.description,
              amount: values.amount / 100,
            }),
          });
        else if (action === "checkout")
          await api(`/api/employee/reservations/${values.id}/check-out`, {
            method: "POST",
          });
        else if (action === "employeePassword")
          await api(`/api/admin/employees/${encodeURIComponent(values.id)}/password`, {
            method: "PUT",
            body: JSON.stringify({ newPassword: values.password }),
          });
        else if (action === "password")
          await api("/api/auth/password", {
            method: "PUT",
            body: JSON.stringify({
              oldPassword: values.current,
              newPassword: values.password,
            }),
          });
      }
      if (reservation && outcome.result)
        outcome.result.id = String(reservation.id);
      const raw = JSON.stringify(outcome.state);
      // Persist before reporting success, so a storage failure cannot look like a completed booking.
      localStorage.setItem(KEY, raw);
      snapshot.current = raw;
      stateRef.current = outcome.state;
      setState(outcome.state);
      setNotice(outcome.message);
      if (apiSession) await refreshDatabaseState();
      return outcome;
    },
    [apiSession, userId],
  );
  async function signIn(login, password) {
    let remote;
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: login.trim().toLowerCase(), password }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Incorrect login or password.");
      }
      remote = await response.json();
    } catch (error) {
      // Keep the standalone browser demo usable when the Spring server is not running.
      if (!(error instanceof TypeError)) throw error;
    }
    if (remote) {
      sessionStorage.setItem(API_SESSION, remote.token);
      setApiSession(remote.token);
      await refreshDatabaseState(remote.token);
      sessionStorage.setItem(SESSION, String(remote.id));
      setUserId(String(remote.id));
      setActive("overview");
      setNotice("");
      return;
    }
    const account = stateRef.current.users.find(
      (item) => item.login === login.trim().toLowerCase(),
    );
    if (!account || !(await verifyPassword(password, account.credential)))
      throw new Error("Incorrect login or password.");
    sessionStorage.setItem(SESSION, account.id);
    setUserId(account.id);
    setActive("overview");
    setNotice("");
  }
  async function createEmployee(values) {
    if (!apiSession)
      throw new Error(
        "The database server is unavailable. Start the backend, then sign in again as administrator.",
      );
    await api("/api/admin/employees", {
      method: "POST",
      body: JSON.stringify({
        login: values.login,
        password: values.password,
        firstName: values.firstName,
        lastName: values.lastName,
      }),
    });
    await run("employee", {
      login: values.login,
      firstName: values.firstName,
      lastName: values.lastName,
      credential: await hashPassword(values.password),
    });
  }
  function signOut() {
    sessionStorage.removeItem(SESSION);
    sessionStorage.removeItem(API_SESSION);
    setUserId(null);
    setApiSession(null);
    setModal(null);
    setNotice("");
    setActive("overview");
  }
  if (fatal)
    return (
      <main className="startup">
        <h1>Demo storage unavailable</h1>
        <p role="alert">{fatal}</p>
        <button className="outline" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    );
  if (!state)
    return (
      <main className="startup" role="status">
        Opening ACME Hotel…
      </main>
    );
  const context = {
    state,
    user,
    run,
    setModal,
    setActive,
    day,
    signIn,
    signOut,
    createEmployee,
    apiSession,
  };
  let content;
  if (!user) content = <Auth />;
  else if (requiresPasswordChange(user)) content = <FirstLoginPasswordChange />;
  else {
    const permitted =
      user.role === "customer"
        ? ["overview", "reservations", "settings"]
        : user.role === "admin"
          ? ["overview", "rooms", "administration", "settings"]
          : [
              "overview",
              "rooms",
              "reservations",
              "guests",
              "billing",
              "settings",
            ];
    const page = permitted.includes(active) ? active : "overview";
    const pages = {
      overview: <Overview />,
      reservations: <Reservations />,
      rooms: <Rooms />,
      guests: <Guests />,
      billing: <Billing />,
      administration: <Administration />,
      settings: <Settings />,
    };
    content = (
      <div className="app">
        <Sidebar
          active={page}
          setActive={setActive}
          user={user}
          signOut={signOut}
        />
        <div className="workspace">
          <Topbar
            user={user}
            day={day}
            onAction={() => setModal({ type: "new" })}
          />
          <div className="demo-banner">
            Browser demo · Saved on this browser only · Use fictitious personal
            and payment details.
          </div>
          {notice && (
            <div className="notice" role="status">
              <span>{notice}</span>
              <button
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                ×
              </button>
            </div>
          )}
          {pages[page]}
        </div>
        {modal && <Modal item={modal} close={closeModal} />}
      </div>
    );
  }
  return (
    <HotelContext.Provider value={context}>
      {!user && notice && (
        <div role="status" className="notice auth-notice">
          {notice}
        </div>
      )}
      {content}
    </HotelContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
