export function Sidebar({ active, setActive, user, signOut }) {
  const items = [
    ["overview", "⌂", "Overview"],
    ...(user.role !== "customer" ? [["rooms", "▦", "Room status"]] : []),
    ...(user.role !== "admin"
      ? [
          [
            "reservations",
            "≡",
            user.role === "customer" ? "My reservations" : "Reservations",
          ],
        ]
      : []),
    ...(user.role === "employee"
      ? [
          ["guests", "♧", "Guest lookup"],
          ["billing", "$", "Billing"],
        ]
      : []),
    ...(user.role === "admin"
      ? [["administration", "⚙", "Administration"]]
      : []),
    ["settings", "⚿", "Account settings"],
  ];
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">A</span>
        <span>
          ACME
          <br />
          <b>HOTELS</b>
        </span>
      </div>
      <nav className="nav" aria-label="Main navigation">
        {items.map(([id, icon, label]) => (
          <button
            title={label}
            key={id}
            className={active === id ? "active" : ""}
            aria-current={active === id ? "page" : undefined}
            onClick={() => setActive(id)}
          >
            <span className="icon" aria-hidden="true">
              {icon}
            </span>
            <span className="nav-label">{label}</span>
          </button>
        ))}
      </nav>
      <div className="side-bottom">
        <button onClick={signOut}>Sign out</button>
        <div className="profile">
          <div className="avatar">
            {user.firstName[0]}
            {user.lastName[0]}
          </div>
          <div>
            <b>
              {user.firstName} {user.lastName}
            </b>
            <small>{user.role}</small>
          </div>
        </div>
      </div>
      <button className="mobile-signout" onClick={signOut} title="Sign out">
        Exit
      </button>
    </aside>
  );
}
