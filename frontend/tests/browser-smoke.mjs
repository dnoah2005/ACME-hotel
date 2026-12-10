// Run from frontend/; uses Chrome's DevTools protocol without extra dependencies.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import path from "node:path";
import { addDays, today } from "../src/data/hotelData.js";
import { createApiFixture } from "./api-fixture.mjs";

const executable = process.env.CHROME_PATH || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find(existsSync);
if (!executable) throw new Error("Install Chrome or set CHROME_PATH to run this optional browser smoke test.");
const profile = await mkdtemp(path.join(tmpdir(), "acme-browser-test-"));
const viteCli = path.join(path.dirname(createRequire(import.meta.url).resolve("vite/package.json")), "bin", "vite.js");
const server = spawn(process.execPath, [viteCli, "--host", "127.0.0.1", "--port", "5179", "--strictPort"], { stdio: "ignore", windowsHide: true });
const browser = spawn(executable, ["--headless=new", "--disable-gpu", ...(process.env.CHROME_NO_SANDBOX === "1" ? ["--no-sandbox"] : []), "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=9239", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore", windowsHide: true });
let socket, protocol, protocolId = 0;
const pending = new Map();
const errors = [];
const apiFixture = await createApiFixture();
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
server.on("error", (error) => errors.push(error.message));
browser.on("error", (error) => errors.push(error.message));
async function until(callback, label, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) { try { if (await callback()) return; } catch {} await delay(100); }
  throw new Error(`Timed out: ${label}`);
}
async function evaluate(expression) {
  const response = await protocol("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text + ": " + response.exceptionDetails.exception?.description);
  return response.result.value;
}
const fill = (values) => evaluate(`(() => {
  for (const [name, value] of Object.entries(${JSON.stringify(values)})) {
    const input = document.querySelector('input[name="' + name + '"], select[name="' + name + '"]');
    if (!input) throw new Error('Missing input ' + name);
    const prototype = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', {bubbles:true}));
    input.dispatchEvent(new Event('change', {bubbles:true}));
  }
})()`);
const click = (label) => evaluate(`(() => {
  const button = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)});
  if (!button) throw new Error('Missing button: ' + ${JSON.stringify(label)});
  button.click();
})()`);
const waitText = (value) => until(() => evaluate(`document.body.innerText.includes(${JSON.stringify(value)})`), value);
const saved = () => evaluate('JSON.parse(localStorage.getItem("acme-hotel-demo-v1"))');
async function reload() {
  const previousPage = await evaluate("performance.timeOrigin");
  await protocol("Page.reload");
  await until(async () => (await evaluate("performance.timeOrigin")) !== previousPage, "reload navigation");
}
try {
  let tab;
  await until(async () => { const list = await (await fetch("http://127.0.0.1:9239/json/list")).json(); tab = list.find((item) => item.type === "page"); return !!tab; }, "Chrome startup");
  await until(async () => (await fetch("http://127.0.0.1:5179")).ok, "Vite startup");
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = (event) => {
    if (process.env.DEBUG_BROWSER === "1") console.log("CDP receive", String(event.data).slice(0, 200));
    const message = JSON.parse(event.data);
    if (message.id) { const waiter = pending.get(message.id); pending.delete(message.id); if (message.error) waiter.reject(new Error(message.error.message)); else waiter.resolve(message.result); }
    else if (message.method === "Fetch.requestPaused") {
      const { requestId, request } = message.params;
      apiFixture.handle(request).then(({ status, body }) => protocol("Fetch.fulfillRequest", {
        requestId, responseCode: status,
        responseHeaders: [{ name: "Content-Type", value: "application/json" }],
        body: body ? Buffer.from(JSON.stringify(body)).toString("base64") : "",
      })).catch((error) => errors.push(error.message));
    }
    else if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.text);
    else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") errors.push([message.params.entry.text, message.params.entry.url].filter(Boolean).join(" "));
  };
  protocol = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++protocolId;
    if (process.env.DEBUG_BROWSER === "1") console.log("CDP send", id, method);
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`DevTools timeout: ${method}`)); }, 10000);
    pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
  if (process.env.DEBUG_BROWSER === "1") console.log("Tab", tab.url, await protocol("Browser.getVersion"));
  await protocol("Page.enable");
  await protocol("Fetch.enable", { patterns: [{ urlPattern: "*/api/*" }] });
  await protocol("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await protocol("Page.navigate", { url: "http://127.0.0.1:5179" });
  await protocol("Runtime.enable"); await protocol("Log.enable");
  await waitText("Welcome back");
  assert.equal((await saved()).users[0].mustChangePassword, true);
  // An existing browser with the starter password must also enter setup.
  await evaluate(`(() => {
    const state = JSON.parse(localStorage.getItem("acme-hotel-demo-v1"));
    delete state.users[0].mustChangePassword;
    localStorage.setItem("acme-hotel-demo-v1", JSON.stringify(state));
  })()`);
  await reload(); await waitText("Welcome back");
  await fill({ login: "admin", password: "admin" }); await click("Sign in"); await waitText("Change your password to continue");
  assert.equal(await evaluate('!!document.querySelector(".sidebar")'), false);
  await reload(); await waitText("Change your password to continue");
  await click("Sign out"); await waitText("Welcome back");
  await fill({ login: "admin", password: "admin" }); await click("Sign in"); await waitText("Change your password to continue");
  await fill({ current: "wrong", password: "adminpass123", confirm: "adminpass123" }); await click("Update password"); await waitText("Current password is incorrect.");
  await fill({ current: "admin", confirm: "different123" }); await click("Update password"); await waitText("New passwords must match.");
  assert.equal((await saved()).users[0].mustChangePassword, true);
  // An API failure must be shown and must never unlock the dashboard.
  apiFixture.failPasswordUpdates = true;
  await fill({ confirm: "adminpass123" }); await click("Update password"); await waitText("Password update unavailable for test");
  assert.equal((await saved()).users[0].mustChangePassword, true);
  assert.equal(await evaluate('!!document.querySelector(".sidebar")'), false);
  apiFixture.failPasswordUpdates = false;
  await click("Update password"); await waitText("ADMIN PORTAL");
  assert.equal((await saved()).users[0].mustChangePassword, false);
  await reload(); await waitText("ADMIN PORTAL");
  await click("Sign out"); await waitText("Welcome back");
  await fill({ login: "admin", password: "admin" }); await click("Sign in"); await waitText("Incorrect login or password.");
  await fill({ password: "adminpass123" }); await click("Sign in"); await waitText("ADMIN PORTAL");
  // The backend remains authoritative after the local cache is cleared.
  await evaluate('localStorage.removeItem("acme-hotel-demo-v1")');
  await reload(); await waitText("ADMIN PORTAL");
  assert.equal((await saved()).users[0].mustChangePassword, false);
  assert.equal((await saved()).users[0].credential, undefined);
  await click("⚙Administration"); await waitText("Create employee");
  await fill({ login: "frontdesk", password: "staffpass123", firstName: "Alex", lastName: "Morgan" });
  await click("Create employee account"); await waitText("Employee account created.");
  await waitText("Reset employee password");
  const employeeId = (await saved()).users.find((user) => user.login === "frontdesk").id;
  await fill({ employeeId, employeePassword: "resetstaffpass123", employeeConfirm: "different123" });
  await click("Reset employee password"); await waitText("New passwords must match.");
  apiFixture.failEmployeePasswordResets = true;
  await fill({ employeeConfirm: "resetstaffpass123" });
  await click("Reset employee password"); await waitText("Employee password reset unavailable for test");
  apiFixture.failEmployeePasswordResets = false;
  await click("Reset employee password"); await waitText("Password updated for frontdesk.");
  await until(() => evaluate('document.querySelector("input[name=employeePassword]").value === ""'), "clear reset password fields");
  assert.equal(JSON.stringify(await saved()).includes("resetstaffpass123"), false);
  const day = today();
  await fill({ room: "all", start: day, end: addDays(day, 5), amount: "200.00" });
  await click("Save price period"); await waitText("Room prices updated");
  await click("Sign out"); await click("New here? Create new user"); await waitText("Create your account");
  await fill({ login: "guestdemo", password: "guestpass123", firstName: "Taylor", lastName: "River", email: "taylor@example.com", address: "123 Demo Street", card: "4111111111111111", expiry: `${Number(day.slice(0,4)) + 2}-12`, crc: "123" });
  await click("Create account"); await waitText("Account created.");
  await fill({ login: "guestdemo", password: "guestpass123" }); await click("Sign in"); await waitText("YOUR SEASIDE STAY");
  await click("+ New Reservation"); await waitText("Confirm reservation");
  await fill({ start: day, end: addDays(day, 2), view: "Ocean", type: "Single king" });
  await click("Confirm reservation"); await waitText("Reservation successful");
  assert.equal((await saved()).reservations[0].nightlyRates.reduce((sum, line) => sum + line.amount, 0), 40000);
  await click("+ New Reservation"); await waitText("Confirm reservation");
  await fill({ start: addDays(day, 3), end: addDays(day, 4), view: "Pool", type: "Double queen" });
  await click("Confirm reservation");
  await until(async () => (await saved()).reservations.length === 2, "second booking");
  await click("≡My reservations"); await waitText("View stay");
  await click("View stay"); await waitText("Cancel reservation"); await click("Cancel reservation"); await click("Confirm free cancellation"); await waitText("Cancelled · No charge.");
  await evaluate('document.querySelector(".close").click()');
  assert.equal((await saved()).reservations[1].status, "Cancelled");
  await click("Sign out"); await fill({ login: "frontdesk", password: "staffpass123" }); await click("Sign in"); await waitText("Incorrect login or password.");
  await fill({ password: "resetstaffpass123" }); await click("Sign in"); await waitText("EMPLOYEE PORTAL");
  await click("View stay"); await waitText("Check in guest");
  await fill({ name: "Taylor River" }); await click("Check in & display room number"); await waitText("Assigned room 101");
  await fill({ description: "Breakfast", amount: "28.00" }); await click("Add charge"); await waitText("$428.00");
  await click("Complete checkout · $428.00"); await waitText("Final itemized bill");
  const data = await saved();
  assert.equal(data.payments.length, 1); assert.equal(data.payments[0].total, 42800);
  assert.equal(data.payments[0].date, day); assert.equal(data.payments[0].cardLast4, "1111");
  assert.equal(JSON.stringify(data).includes("4111111111111111"), false);
  assert.equal(Object.hasOwn(data.users.find((u) => u.login === "guestdemo"), "crc"), false);
  const bill = await protocol("Page.captureScreenshot", { format: "png" });
  await writeFile(path.join(profile, "bill.png"), Buffer.from(bill.data, "base64"));
  await evaluate('document.querySelector(".close").click()');
  await click("$Billing"); await waitText("Itemized bill");
  const previousPage = await evaluate("performance.timeOrigin");
  await protocol("Page.reload");
  await until(async () => (await evaluate("performance.timeOrigin")) !== previousPage, "reload navigation");
  await waitText("EMPLOYEE PORTAL");
  assert.equal((await saved()).payments.length, 1);
  await click("▦Room status");
  await until(() => evaluate('document.querySelectorAll(".mini").length === 60'), "all room cards");
  const desktop = await protocol("Page.captureScreenshot", { format: "png" });
  await writeFile(path.join(profile, "desktop.png"), Buffer.from(desktop.data, "base64"));
  await protocol("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await delay(250);
  assert.equal(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), true, "mobile layout must not overflow horizontally");
  await click("Floor 2");
  await until(() => evaluate('document.querySelectorAll(".mini").length === 12'), "floor filtering");
  const mobile = await protocol("Page.captureScreenshot", { format: "png" });
  await writeFile(path.join(profile, "mobile.png"), Buffer.from(mobile.data, "base64"));
  await click("Exit"); await waitText("Welcome back");
  assert.equal(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), true, "mobile sign-in must fit viewport");
  const auth = await protocol("Page.captureScreenshot", { format: "png" });
  await writeFile(path.join(profile, "auth-mobile.png"), Buffer.from(auth.data, "base64"));
  // Exclude offline font requests, intentional API rejections, and the optional browser favicon.
  assert.deepEqual(errors.filter((error) => !/fonts\.(googleapis|gstatic)|ERR_|server responded with a status of (400|401|503)|status of 404.*\/favicon\.ico$/i.test(error)), []);
  console.log("PASS: required first admin password change, admin employee password resets and sign-in with the replacement password, validation, API failures, persistence without cached credentials, admin setup/pricing, customer registration/booking/cancellation, employee check-in/charges/early checkout, billing, 60 rooms, floor filtering, and mobile layout (isolated API fixture).");
  if (process.env.KEEP_BROWSER_ARTIFACTS === "1") console.log(`Screenshots: ${profile}`);
} finally {
  if (socket?.readyState === 1 && protocol) { try { await Promise.race([protocol("Browser.close"), delay(1000)]); } catch {} }
  socket?.close(); browser.kill(); server.kill();
  // Screenshots are retained only when requested for review.
  const relativeProfile = path.relative(path.resolve(tmpdir()), path.resolve(profile));
  if (process.env.KEEP_BROWSER_ARTIFACTS !== "1" && relativeProfile.startsWith("acme-browser-test-") && !relativeProfile.includes(path.sep)) {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
}
