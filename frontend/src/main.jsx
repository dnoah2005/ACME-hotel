import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { HotelContext } from "./HotelContext";
import { execute, initialState, migrateAccounts, requiresPasswordChange, today, verifyPassword } from "./data/hotelData";
import { Auth } from "./components/Auth";
import { FirstLoginPasswordChange } from "./components/PasswordChange";
import { Sidebar } from "./components/Sidebar";
import { Topbar } from "./components/Topbar";
import { Overview } from "./components/Overview";
import { Reservations } from "./components/Reservations";
import { Rooms } from "./components/Rooms";
import { Administration, Billing, Guests, Settings } from "./components/Management";
import { Modal } from "./components/Modal";
import "./styles.css";

const KEY = "acme-hotel-demo-v1";
const SESSION = "acme-hotel-session-v1";
function readState(raw) {
  const parsed = JSON.parse(raw);
  if (parsed.version !== 1 || !["users", "reservations", "rates", "payments"].every((key) => Array.isArray(parsed[key]))) throw new Error("Saved demo data is not in a supported format. Export or clear this site's browser storage before restarting.");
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
          snapshot.current = raw; stateRef.current = loaded; setState(loaded);
          setUserId(sessionStorage.getItem(SESSION));
        }
      } catch (error) { if (!disposed) setFatal(`Unable to open demo storage. ${error.message}`); }
    }
    load();
    const refresh = () => setDay(today());
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => { disposed = true; clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  useEffect(() => {
    function sync(event) {
      if (event.key !== KEY) return;
      if (!event.newValue) { setFatal("Demo data was cleared in another tab. Reload to initialize the hotel."); return; }
      try {
        const updated = readState(event.newValue);
        snapshot.current = event.newValue; stateRef.current = updated; setState(updated);
        setNotice("Hotel data updated from another tab. Review changes before continuing.");
      } catch (error) { setFatal(error.message); }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const run = useCallback((action, values) => {
    if (localStorage.getItem(KEY) !== snapshot.current) throw new Error("Hotel data changed in another tab. Reload and try again.");
    const outcome = execute(stateRef.current, userId, action, values);
    const raw = JSON.stringify(outcome.state);
    // Persist before reporting success, so a storage failure cannot look like a completed booking.
    localStorage.setItem(KEY, raw);
    snapshot.current = raw; stateRef.current = outcome.state; setState(outcome.state);
    setNotice(outcome.message);
    return outcome;
  }, [userId]);
  async function signIn(login, password) {
    const account = stateRef.current.users.find((item) => item.login === login.trim().toLowerCase());
    if (!account || !(await verifyPassword(password, account.credential))) throw new Error("Incorrect login or password.");
    sessionStorage.setItem(SESSION, account.id); setUserId(account.id);
    setActive("overview"); setNotice("");
  }
  function signOut() { sessionStorage.removeItem(SESSION); setUserId(null); setModal(null); setNotice(""); setActive("overview"); }
  if (fatal) return <main className="startup"><h1>Demo storage unavailable</h1><p role="alert">{fatal}</p><button className="outline" onClick={() => location.reload()}>Reload</button></main>;
  if (!state) return <main className="startup" role="status">Opening ACME Hotel…</main>;
  const context = { state, user, run, setModal, setActive, day, signIn, signOut };
  let content;
  if (!user) content = <Auth />;
  else if (requiresPasswordChange(user)) content = <FirstLoginPasswordChange />;
  else {
    const permitted = user.role === "customer" ? ["overview", "reservations", "settings"] : user.role === "admin" ? ["overview", "rooms", "administration", "settings"] : ["overview", "rooms", "reservations", "guests", "billing", "settings"];
    const page = permitted.includes(active) ? active : "overview";
    const pages = { overview: <Overview />, reservations: <Reservations />, rooms: <Rooms />, guests: <Guests />, billing: <Billing />, administration: <Administration />, settings: <Settings /> };
    content = <div className="app"><Sidebar active={page} setActive={setActive} user={user} signOut={signOut} />
      <div className="workspace"><Topbar user={user} day={day} onAction={() => setModal({ type: "new" })} />
        <div className="demo-banner">Browser demo · Saved on this browser only · Use fictitious personal and payment details.</div>
        {notice && <div className="notice" role="status"><span>{notice}</span><button aria-label="Dismiss notification" onClick={() => setNotice("")}>×</button></div>}
        {pages[page]}
      </div>{modal && <Modal item={modal} close={closeModal} />}</div>;
  }
  return <HotelContext.Provider value={context}>{!user && notice && <div role="status" className="notice auth-notice">{notice}</div>}{content}</HotelContext.Provider>;
}
createRoot(document.getElementById("root")).render(<App />);
