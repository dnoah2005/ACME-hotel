// In-memory API for browser checks; no requests reach the shared hotel database.
import { addDays, execute, hashPassword, initialState, verifyPassword } from "../src/data/hotelData.js";

export async function createApiFixture() {
  let database = await initialState();
  database.users[0].id = "1";
  const sessions = new Map();
  let reservationId = 0;
  const fixture = {
    failPasswordUpdates: false,
    failEmployeePasswordResets: false,
    async handle(request) {
      const url = new URL(request.url);
      const input = request.postData ? JSON.parse(request.postData) : {};
      const token = Object.entries(request.headers).find(([key]) => key.toLowerCase() === "x-session-token")?.[1];
      const actorId = sessions.get(token);
      const actor = database.users.find((user) => user.id === actorId);
      const command = (action, values, id = actorId) => {
        const outcome = execute(database, id, action, values);
        database = outcome.state;
        return outcome.result;
      };
      try {
        if (url.pathname === "/api/auth/login") {
          const user = database.users.find((item) => item.login === input.login);
          if (!user || !(await verifyPassword(input.password, user.credential)))
            return { status: 401, body: { error: "Incorrect login or password." } };
          const session = crypto.randomUUID();
          sessions.set(session, user.id);
          return { status: 200, body: { token: session, id: user.id } };
        }
        if (url.pathname === "/api/auth/register") {
          command("register", {
            ...input, address: input.postalAddress, expiry: input.cardExpiration,
            cardLast4: input.creditCardNumber.slice(-4), credential: await hashPassword(input.password),
          }, null);
          return { status: 201 };
        }
        if (!actor) return { status: 401, body: { error: "Sign in is required" } };
        if (url.pathname === "/api/state") {
          const state = structuredClone(database);
          for (const user of state.users) delete user.credential;
          return { status: 200, body: state };
        }
        if (url.pathname === "/api/auth/password") {
          if (fixture.failPasswordUpdates)
            return { status: 503, body: { error: "Password update unavailable for test" } };
          if (!(await verifyPassword(input.oldPassword, actor.credential)))
            return { status: 400, body: { error: "Current password is incorrect." } };
          command("password", { credential: await hashPassword(input.newPassword) });
        } else if (/^\/api\/admin\/employees\/[^/]+\/password$/.test(url.pathname) && request.method === "PUT") {
          if (fixture.failEmployeePasswordResets)
            return { status: 503, body: { error: "Employee password reset unavailable for test" } };
          command("employeePassword", { id: decodeURIComponent(url.pathname.split("/").at(-2)), credential: await hashPassword(input.newPassword) });
        } else if (url.pathname === "/api/admin/employees") {
          command("employee", { ...input, credential: await hashPassword(input.password) });
        } else if (url.pathname === "/api/admin/prices") {
          command("rate", { room: input.roomNumber || "all", start: input.startDate, end: addDays(input.endDate, 1), amount: Math.round(input.nightlyPrice * 100) });
        } else if (url.pathname === "/api/customer/reservations" && request.method === "POST") {
          const stay = command("reserve", { start: input.startDate, end: input.endDate, view: input.view === "OCEAN" ? "Ocean" : "Pool", type: input.bedType === "SINGLE_KING" ? "Single king" : "Double queen" });
          stay.id = String(++reservationId);
          return { status: 201, body: { id: reservationId } };
        } else if (/^\/api\/customer\/reservations\/[^/]+$/.test(url.pathname) && request.method === "DELETE") {
          command("cancel", { id: url.pathname.split("/").at(-1) });
        } else if (url.pathname === "/api/employee/check-in") {
          const stay = database.reservations.find((item) => item.guest === url.searchParams.get("guestName") && item.status === "Upcoming");
          command("checkin", { id: stay.id, name: stay.guest });
        } else if (/^\/api\/employee\/reservations\/[^/]+\/charges$/.test(url.pathname)) {
          command("charge", { id: url.pathname.split("/").at(-2), description: input.description, amount: Math.round(input.amount * 100) });
        } else if (/^\/api\/employee\/reservations\/[^/]+\/check-out$/.test(url.pathname)) {
          command("checkout", { id: url.pathname.split("/").at(-2) });
        } else {
          throw new Error(`Unhandled test API request: ${request.method} ${url.pathname}`);
        }
        return { status: 204 };
      } catch (error) {
        return { status: 400, body: { error: error.message } };
      }
    },
  };
  return fixture;
}
