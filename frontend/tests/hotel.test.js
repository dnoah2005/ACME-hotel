// Run from frontend/ with npm test.
import test from "node:test";
import assert from "node:assert/strict";
import { addDays, availableRooms, execute, hashPassword, initialState, migrateAccounts, nights, preparePasswordChange, quote, requiresPasswordChange, roomRate, rooms, total, verifyPassword } from "../src/data/hotelData.js";

const day = "2026-12-06";
function fixture() {
  return { version: 1, users: [{ id: "admin", role: "admin", mustChangePassword: false }, { id: "employee", role: "employee" },
    { id: "guest", role: "customer", firstName: "Taylor", lastName: "River", expiry: "2030-12", cardLast4: "1111" },
    { id: "other", role: "customer", firstName: "Other", lastName: "Guest", expiry: "2030-12", cardLast4: "2222" }], reservations: [], rates: [], payments: [] };
}
const booking = { start: day, end: "2026-12-09", view: "Ocean", type: "Single king" };
function command(state, actor, action, values, date = day) { return execute(state, actor, action, values, date); }
function reserved(input = booking) { return command(fixture(), "guest", "reserve", input); }

test("room inventory matches every floor, view, and bed parity", () => {
  assert.equal(new Set(rooms.map((room) => room.number)).size, 60);
  for (let floor = 1; floor <= 5; floor++) {
    for (const view of ["Ocean", "Pool"]) for (const type of ["Single king", "Double queen"]) {
      assert.equal(rooms.filter((room) => room.floor === floor && room.view === view && room.type === type).length, 3);
    }
  }
  for (const room of rooms) {
    assert.equal(room.view, Number(room.number.slice(1)) <= 6 ? "Ocean" : "Pool");
    assert.equal(room.type, Number(room.number) % 2 ? "Single king" : "Double queen");
  }
});
test("date arithmetic handles leap days and rejects malformed, reversed, and excessive stays", () => {
  assert.deepEqual(nights("2028-02-28", "2028-03-01"), ["2028-02-28", "2028-02-29"]);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  for (const [start, end] of [[day, day], [day, "2026-12-05"], ["2026-02-30", "2026-03-04"], ["", day], [day, "2028-01-01"]]) assert.throws(() => nights(start, end));
});
test("overlapping bookings allocate distinct matching rooms; adjacent dates reuse a room", () => {
  let { state, result } = reserved();
  assert.equal(result.room, "101");
  const second = command(state, "other", "reserve", booking);
  assert.equal(second.result.room, "103");
  const adjacent = command(second.state, "other", "reserve", { ...booking, start: booking.end, end: "2026-12-10" });
  assert.equal(adjacent.result.room, "101");
  assert.equal(total(result), 30000);
  assert.equal(state.reservations.length, 1);
});
test("all 15 rooms of a preference can sell out without mutating state on failure", () => {
  let state = fixture();
  for (let index = 0; index < 15; index++) state = command(state, "guest", "reserve", booking).state;
  assert.equal(availableRooms(state, booking.start, booking.end, booking.view, booking.type).length, 0);
  assert.equal(quote(state, booking.start, booking.end, booking.view, booking.type), null);
  assert.throws(() => command(state, "guest", "reserve", booking), /No matching rooms/);
  assert.equal(state.reservations.length, 15);
});
test("last matching price wins, including single-room overrides, and booked rates remain fixed", () => {
  let { state, result } = reserved();
  state = command(state, "admin", "rate", { room: "all", start: day, end: "2026-12-10", amount: 20000 }).state;
  state = command(state, "admin", "rate", { room: "103", start: day, end: "2026-12-07", amount: 15000 }).state;
  const next = command(state, "other", "reserve", booking);
  assert.equal(total(next.result), 55000);
  assert.equal(total(next.state.reservations.find((stay) => stay.id === result.id)), 30000);
  assert.equal(roomRate(state, "103", "2026-12-10"), 10000);
  assert.equal(roomRate(state, "105", day), 20000);
});
test("cancellation is free, limited to owner before arrival day, and releases inventory", () => {
  const future = { ...booking, start: "2026-12-07" };
  const { state, result } = reserved(future);
  assert.throws(() => command(state, "other", "cancel", { id: result.id }), /own upcoming/);
  assert.throws(() => command(state, "guest", "cancel", { id: result.id }, future.start), /before its arrival/);
  const cancelled = command(state, "guest", "cancel", { id: result.id });
  assert.equal(cancelled.state.payments.length, 0);
  assert.equal(command(cancelled.state, "guest", "reserve", future).result.room, "101");
});
test("check-in matches a guest name and only occurs within the reserved date range", () => {
  const { state, result } = reserved();
  assert.throws(() => command(state, "employee", "checkin", { id: result.id, name: "Wrong Guest" }), /must match/);
  assert.throws(() => command(state, "employee", "checkin", { id: result.id, name: result.guest }, "2026-12-05"), /Check-in is allowed/);
  assert.throws(() => command(state, "employee", "checkin", { id: result.id, name: result.guest }, booking.end), /Check-in is allowed/);
  const checked = command(state, "employee", "checkin", { id: result.id, name: " taylor   river " });
  assert.equal(checked.state.reservations[0].status, "Checked in");
  assert.match(checked.message, /Assigned room: 101/);
});
test("early checkout bills every booked night plus charges and produces one immutable record", () => {
  const { state, result } = reserved();
  let current = command(state, "employee", "checkin", { id: result.id, name: result.guest }).state;
  current = command(current, "employee", "charge", { id: result.id, description: "Breakfast", amount: 2800 }).state;
  const out = command(current, "employee", "checkout", { id: result.id });
  assert.equal(out.result.total, 32800);
  assert.equal(out.result.lines.length, 4);
  assert.equal(out.result.cardLast4, "1111");
  assert.equal(out.result.date, day);
  assert.equal(out.state.payments.length, 1);
  assert.equal(out.state.reservations[0].status, "Checked out");
  assert.equal(current.reservations[0].status, "Checked in");
  assert.throws(() => command(out.state, "employee", "checkout", { id: result.id }), /Only a checked-in/);
  assert.throws(() => command(out.state, "employee", "charge", { id: result.id, description: "WiFi", amount: 500 }), /active stay/);
});
test("departure disables charges; overdue occupancy blocks a second check-in until checkout", () => {
  const { state, result } = reserved();
  let current = command(state, "employee", "checkin", { id: result.id, name: result.guest }).state;
  assert.throws(() => command(current, "employee", "charge", { id: result.id, description: "WiFi", amount: 500 }, booking.end), /before its departure/);
  const next = command(current, "other", "reserve", { ...booking, start: booking.end, end: "2026-12-10" });
  assert.throws(() => command(next.state, "employee", "checkin", { id: next.result.id, name: next.result.guest }, booking.end), /previous guest/);
  current = command(next.state, "employee", "checkout", { id: result.id }, booking.end).state;
  assert.equal(command(current, "employee", "checkin", { id: next.result.id, name: next.result.guest }, booking.end).state.reservations[1].status, "Checked in");
});
test("commands enforce roles, date restrictions, and valid amounts", () => {
  const { state, result } = reserved();
  assert.throws(() => command(state, "admin", "reserve", booking), /permission/);
  assert.throws(() => command(state, "guest", "checkin", { id: result.id, name: result.guest }), /permission/);
  assert.throws(() => command(state, "employee", "rate", { room: "all", start: day, end: booking.end, amount: 20000 }), /permission/);
  assert.throws(() => command(state, "guest", "reserve", { ...booking, start: "2026-12-05" }), /past/);
  for (const amount of [0, -1, 2.5, NaN, Infinity]) assert.throws(() => command(state, "admin", "rate", { room: "all", start: day, end: booking.end, amount }));
});
test("customer registration validates unique logins and keeps only masked card data", () => {
  const input = { login: "New.Guest", credential: { salt: "demo", hash: "demo" }, firstName: "New", lastName: "Guest", email: "new@example.com", address: "123 Demo St", expiry: "2030-12", cardLast4: "1111", card: "4111111111111111", crc: "123" };
  const registered = command(fixture(), null, "register", input);
  assert.equal(registered.result.login, "new.guest");
  assert.equal(registered.result.card, undefined);
  assert.equal(registered.result.crc, undefined);
  assert.throws(() => command(registered.state, null, "register", input), /already in use/);
  assert.throws(() => command(fixture(), null, "register", { ...input, expiry: "2020-01" }), /expiration/);
});
test("initial admin uses admin/admin and passwords use salted verification", async () => {
  const state = await initialState();
  assert.equal(state.users.length, 1);
  assert.equal(state.users[0].login, "admin");
  assert.equal(requiresPasswordChange(state.users[0]), true);
  assert.equal(await verifyPassword("admin", state.users[0].credential), true);
  assert.equal(await verifyPassword("wrong", state.users[0].credential), false);
  const credential = await hashPassword("new-password");
  assert.notEqual(credential.hash, "new-password");
  const updated = command(state, "admin", "password", { credential });
  assert.equal(await verifyPassword("new-password", updated.state.users[0].credential), true);
  assert.equal(await verifyPassword("admin", updated.state.users[0].credential), false);
  const restored = JSON.parse(JSON.stringify(updated.state));
  assert.equal(requiresPasswordChange(restored.users[0]), false);
  assert.doesNotThrow(() => command(restored, "admin", "employee", { login: "staff", credential, firstName: "Front", lastName: "Desk" }));
});

test("admin actions stay blocked until the required password change is saved", async () => {
  const state = await initialState();
  assert.throws(() => command(state, "admin", "employee", { login: "staff", credential: {}, firstName: "Front", lastName: "Desk" }), /Change your password/);
  assert.throws(() => command(state, "admin", "rate", { room: "all", start: day, end: booking.end, amount: 20000 }), /Change your password/);
  assert.throws(() => command(state, "admin", "password", {}), /new password is required/);
  assert.equal(requiresPasswordChange(state.users[0]), true);
  assert.equal(requiresPasswordChange({ role: "employee" }), false);
  assert.equal(requiresPasswordChange({ role: "customer" }), false);
});

test("password changes verify current password, length, confirmation, and reuse", async () => {
  const credential = await hashPassword("existing-password");
  const user = { role: "admin", credential };
  const values = { current: "existing-password", password: "replacement-password", confirm: "replacement-password" };
  await assert.rejects(preparePasswordChange(user, { ...values, current: "wrong" }), /Current password is incorrect/);
  await assert.rejects(preparePasswordChange(user, { ...values, confirm: "different" }), /must match/);
  for (const password of ["short", " ".repeat(8), "a".repeat(129)]) {
    await assert.rejects(preparePasswordChange(user, { ...values, password, confirm: password }), /8 to 128/);
  }
  await assert.rejects(preparePasswordChange(user, { ...values, password: values.current, confirm: values.current }), /different password/);
  const replacement = await preparePasswordChange(user, values);
  assert.equal(await verifyPassword(values.password, replacement), true);
  assert.equal(await verifyPassword(values.current, replacement), false);
});

test("saved admin migration requires a change only for an unchanged starter password", async () => {
  const state = await initialState();
  delete state.users[0].mustChangePassword;
  state.users.push({ id: "guest", role: "customer" });
  const migrated = await migrateAccounts(state);
  assert.equal(requiresPasswordChange(migrated.users[0]), true);
  assert.equal(state.users[0].mustChangePassword, undefined);
  state.users[0].credential = await hashPassword("already-changed");
  const changed = await migrateAccounts(state);
  assert.equal(requiresPasswordChange(changed.users[0]), false);
  assert.deepEqual((await migrateAccounts(changed)), changed);
  assert.equal(changed.users[1].mustChangePassword, undefined);
});

test("database accounts can change passwords without exposing saved credentials", async () => {
  const user = { id: "1", role: "admin", mustChangePassword: true };
  const state = { ...fixture(), users: [user] };
  assert.deepEqual(await migrateAccounts(state), state);
  const credential = await preparePasswordChange(user, { current: "admin", password: "new-admin-password", confirm: "new-admin-password" });
  assert.equal(await verifyPassword("new-admin-password", credential), true);
  const updated = command(state, user.id, "password", { credential });
  assert.equal(requiresPasswordChange(updated.state.users[0]), false);
});

test("admins can reset only employee passwords without changing other accounts", async () => {
  const state = fixture();
  state.users[0].credential = await hashPassword("admin-password");
  state.users[1].credential = await hashPassword("old-staff-password");
  const credential = await hashPassword("new-staff-password");
  const input = { id: "employee", credential };
  for (const actor of [null, "guest", "employee"]) {
    assert.throws(() => command(state, actor, "employeePassword", input), /permission/);
  }
  for (const id of ["admin", "guest", "missing"]) {
    assert.throws(() => command(state, "admin", "employeePassword", { ...input, id }), /valid employee/);
  }
  assert.throws(() => command(state, "admin", "employeePassword", { id: "employee" }), /new password is required/);
  const pending = structuredClone(state);
  pending.users[0].mustChangePassword = true;
  assert.throws(() => command(pending, "admin", "employeePassword", input), /Change your password/);
  const updated = command(state, "admin", "employeePassword", input);
  const restored = JSON.parse(JSON.stringify(updated.state));
  assert.match(updated.message, /Password updated/);
  assert.equal(await verifyPassword("new-staff-password", restored.users[1].credential), true);
  assert.equal(await verifyPassword("old-staff-password", restored.users[1].credential), false);
  assert.equal(await verifyPassword("old-staff-password", state.users[1].credential), true);
  assert.deepEqual(restored.users.filter((user) => user.id !== "employee"), state.users.filter((user) => user.id !== "employee"));
});
