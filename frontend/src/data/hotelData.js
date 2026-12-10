export const rooms = Array.from({ length: 60 }, (_, index) => {
  const floor = Math.floor(index / 12) + 1;
  const position = (index % 12) + 1;
  return {
    number: `${floor}${String(position).padStart(2, "0")}`,
    floor,
    view: position <= 6 ? "Ocean" : "Pool",
    type: position % 2 ? "Single king" : "Double queen",
  };
});
export function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function addDays(day, amount) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
export function nights(start, end) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end))
    throw new Error("Enter valid arrival and departure dates.");
  const length =
    (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
    86400000;
  if (
    !Number.isInteger(length) ||
    length <= 0 ||
    length > 366 ||
    addDays(start, 0) !== start ||
    addDays(end, 0) !== end
  )
    throw new Error(
      "Departure must follow arrival; stays can be at most 366 nights.",
    );
  return Array.from({ length }, (_, index) => addDays(start, index));
}
export const money = (cents) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
export const fullName = (user) => `${user.firstName} ${user.lastName}`.trim();
export const overlaps = (a, b, c, d) => a < d && c < b;
export const total = (reservation) =>
  [...reservation.nightlyRates, ...reservation.charges].reduce(
    (sum, line) => sum + line.amount,
    0,
  );
export const statusClass = (status) => status.toLowerCase().replaceAll(" ", "");
export function roomRate(state, room, date) {
  const rule = [...state.rates]
    .reverse()
    .find(
      (rate) =>
        (rate.room === "all" || rate.room === room) &&
        rate.start <= date &&
        date < rate.end,
    );
  return rule?.amount ?? 10000;
}
export function availableRooms(state, start, end, view, type) {
  nights(start, end);
  return rooms.filter(
    (room) =>
      room.view === view &&
      room.type === type &&
      !state.reservations.some(
        (stay) =>
          stay.room === room.number &&
          stay.status !== "Cancelled" &&
          stay.status !== "Checked out" &&
          overlaps(start, end, stay.start, stay.end),
      ),
  );
}
export function quote(state, start, end, view, type) {
  const dates = nights(start, end);
  const room = availableRooms(state, start, end, view, type)[0];
  if (!room) return null;
  const nightlyRates = dates.map((date) => ({
    date,
    amount: roomRate(state, room.number, date),
  }));
  return {
    room,
    nightlyRates,
    amount: nightlyRates.reduce((sum, line) => sum + line.amount, 0),
  };
}
function required(value, label) {
  if (typeof value !== "string" || !value.trim())
    throw new Error(`${label} is required.`);
  return value.trim();
}
function positiveCents(value) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 100000000)
    throw new Error("Enter an amount between $0.01 and $1,000,000.00.");
  return value;
}

export const requiresPasswordChange = (user) => user?.role === "admin" && user.mustChangePassword !== false;

// Upgrade saved accounts without resetting hotel data or an already changed password.
export async function migrateAccounts(state) {
  const next = structuredClone(state);
  for (const user of next.users) {
    if (user.role === "admin" && user.mustChangePassword === undefined) {
      user.mustChangePassword = user.credential ? await verifyPassword("admin", user.credential) : true;
    }
  }
  return next;
}

export async function preparePasswordChange(user, { current, password, confirm }) {
  // Database accounts omit credentials; the password endpoint verifies them.
  if (user.credential && !(await verifyPassword(current, user.credential))) throw new Error("Current password is incorrect.");
  validateNewPassword(password, confirm);
  if (password === current) throw new Error("Choose a different password from your current password.");
  return hashPassword(password);
}

export function validateNewPassword(password, confirm) {
  if (typeof password !== "string" || !password.trim() || password.length < 8 || password.length > 128) throw new Error("New password must contain 8 to 128 characters.");
  if (password !== confirm) throw new Error("New passwords must match.");
}

// A production API must enforce these rules again inside database transactions.
export function execute(state, actorId, action, input, day = today()) {
  const next = structuredClone(state);
  const actor = next.users.find((user) => user.id === actorId);
  if (requiresPasswordChange(actor) && action !== "password") throw new Error("Change your password before continuing.");
  const requireRole = (...roles) => {
    if (!actor || !roles.includes(actor.role))
      throw new Error("You do not have permission to perform this action.");
  };
  const uniqueLogin = (login) => {
    const value = required(login, "Login").toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(value))
      throw new Error(
        "Login must be 3–40 letters, numbers, dots, underscores, or hyphens.",
      );
    if (next.users.some((user) => user.login === value))
      throw new Error("That login is already in use.");
    return value;
  };
  let message = "Changes saved.";
  let result;
  if (action === "register") {
    const login = uniqueLogin(input.login);
    if (!input.credential) throw new Error("Password is required.");
    const email = required(input.email, "Email");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new Error("Enter a valid email address.");
    if (!/^\d{4}$/.test(input.cardLast4))
      throw new Error("Enter a valid card number.");
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.expiry) ||
      input.expiry < day.slice(0, 7)
    )
      throw new Error(
        "The card expiration month must be current or in the future.",
      );
    result = {
      id: crypto.randomUUID(),
      login,
      credential: input.credential,
      role: "customer",
      firstName: required(input.firstName, "First name"),
      lastName: required(input.lastName, "Last name"),
      email,
      address: required(input.address, "Postal address"),
      cardLast4: input.cardLast4,
      expiry: input.expiry,
    };
    next.users.push(result);
    message = "Account created. Sign in to reserve your stay.";
  } else if (action === "employee") {
    requireRole("admin");
    const login = uniqueLogin(input.login);
    if (!input.credential) throw new Error("Password is required.");
    next.users.push({
      id: crypto.randomUUID(),
      role: "employee",
      login,
      credential: input.credential,
      firstName: required(input.firstName, "First name"),
      lastName: required(input.lastName, "Last name"),
    });
    message = "Employee account created.";
  } else if (action === "employeePassword") {
    requireRole("admin");
    const employee = next.users.find((user) => user.id === input.id && user.role === "employee");
    if (!employee) throw new Error("Select a valid employee account.");
    if (!input.credential) throw new Error("A new password is required.");
    employee.credential = input.credential;
    message = `Password updated for ${employee.login}.`;
  } else if (action === "password") {
    requireRole("admin", "customer", "employee");
    if (!input.credential) throw new Error("A new password is required.");
    actor.credential = input.credential;
    actor.mustChangePassword = false;
    message = "Password updated.";
  } else if (action === "rate") {
    requireRole("admin");
    nights(input.start, input.end);
    if (input.start < day)
      throw new Error("Rate periods cannot start in the past.");
    if (
      input.room !== "all" &&
      !rooms.some((room) => room.number === input.room)
    )
      throw new Error("Select a valid room.");
    next.rates.push({
      id: crypto.randomUUID(),
      room: input.room,
      start: input.start,
      end: input.end,
      amount: positiveCents(input.amount),
    });
    message =
      "Room prices updated for new reservations. Existing bookings retain their quoted prices.";
  } else if (action === "reserve") {
    requireRole("customer");
    if (input.start < day) throw new Error("Arrival cannot be in the past.");
    if (actor.expiry < day.slice(0, 7))
      throw new Error(
        "Your demo payment card has expired. Create a new demo account with a valid expiration month.",
      );
    const offer = quote(next, input.start, input.end, input.view, input.type);
    if (!offer)
      throw new Error(
        "No matching rooms are available for those dates. Try another view, bed type, or date range.",
      );
    result = {
      id: `ACM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      customerId: actor.id,
      guest: fullName(actor),
      room: offer.room.number,
      start: input.start,
      end: input.end,
      status: "Upcoming",
      nightlyRates: offer.nightlyRates,
      charges: [],
    };
    next.reservations.push(result);
    message = `Reservation successful: ${result.id}, room ${result.room}. ${money(offer.amount)} for ${offer.nightlyRates.length} night(s).`;
  } else {
    const stay = next.reservations.find(
      (reservation) => reservation.id === input.id,
    );
    if (!stay) throw new Error("Reservation not found.");
    if (action === "cancel") {
      requireRole("customer");
      if (
        stay.customerId !== actor.id ||
        stay.status !== "Upcoming" ||
        day >= stay.start
      )
        throw new Error(
          "You can cancel your own upcoming reservation only before its arrival date.",
        );
      stay.status = "Cancelled";
      message = "Reservation cancelled. No charge.";
    } else {
      requireRole("employee");
      if (action === "checkin") {
        if (stay.status !== "Upcoming" || day < stay.start || day >= stay.end)
          throw new Error(
            "Check-in is allowed from arrival day until the day before departure.",
          );
        if (
          required(input.name, "Guest name")
            .toLowerCase()
            .replace(/\s+/g, " ") !==
          stay.guest.toLowerCase().replace(/\s+/g, " ")
        )
          throw new Error("The guest name must match the reservation.");
        if (
          next.reservations.some(
            (other) =>
              other.id !== stay.id &&
              other.room === stay.room &&
              other.status === "Checked in",
          )
        )
          throw new Error(
            "The previous guest must be checked out before this room can be assigned.",
          );
        stay.status = "Checked in";
        stay.checkedInOn = day;
        message = `${stay.guest} checked in. Assigned room: ${stay.room}. Departure: ${stay.end}.`;
      } else if (action === "charge") {
        if (stay.status !== "Checked in" || day >= stay.end)
          throw new Error(
            "Charges can be added only during an active stay before its departure date.",
          );
        stay.charges.push({
          id: crypto.randomUUID(),
          date: day,
          description: required(input.description, "Charge description"),
          amount: positiveCents(input.amount),
        });
        message = "Charge added to the itemized bill.";
      } else if (action === "checkout") {
        if (stay.status !== "Checked in")
          throw new Error("Only a checked-in guest can check out.");
        const customer = next.users.find((user) => user.id === stay.customerId);
        stay.status = "Checked out";
        stay.checkedOutOn = day;
        result = {
          id: crypto.randomUUID(),
          reservationId: stay.id,
          guest: stay.guest,
          room: stay.room,
          date: day,
          cardLast4: customer.cardLast4,
          expiry: customer.expiry,
          total: total(stay),
          lines: [
            ...stay.nightlyRates.map((line) => ({
              ...line,
              description: `Room ${stay.room} · reserved night`,
            })),
            ...stay.charges,
          ],
        };
        next.payments.push(result);
        message = `Checkout recorded. Total: ${money(result.total)}. All reserved nights are included.`;
      } else throw new Error("Unknown action.");
    }
  }
  return { state: next, message, result };
}
export async function hashPassword(password, salt = crypto.randomUUID()) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 100000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return {
    salt,
    hash: Array.from(new Uint8Array(bits), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join(""),
  };
}
export async function verifyPassword(password, credential) {
  return (
    (await hashPassword(password, credential.salt)).hash === credential.hash
  );
}
export async function initialState() {
  return {
    version: 1,
    users: [
      {
        id: "admin",
        login: "admin",
        role: "admin",
        firstName: "Hotel",
        lastName: "Administrator",
        mustChangePassword: true,
        credential: await hashPassword("admin"),
      },
    ],
    reservations: [],
    rates: [],
    payments: [],
  };
}
