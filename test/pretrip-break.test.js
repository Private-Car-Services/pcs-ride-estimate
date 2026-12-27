/* v3.0b: returning from break/pause or logging back in mid-shift must not force a second pre-trip
   when the driver already has an open shift, even if today's DVIR never synced or /time is unreachable. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const SRC = fs.readFileSync(path.join(__dirname, "../app/app.js"), "utf8");
const ID = "mwragge_privatetaxiservices_net";
const PLATE = "DV10S12";
const DAY = "2026-12-26";
const YDAY = "2026-12-25";
const ct = function (s) { return Date.parse(s); };
const NOW = ct("2026-12-26T14:00:00-06:00");
const SHIFT_START = ct("2026-12-26T08:00:00-06:00");
const TODAY_PRE = ct("2026-12-26T07:55:00-06:00");
const YDAY_PRE = ct("2026-12-25T08:00:00-06:00");
const YDAY_POST = ct("2026-12-25T18:00:00-06:00");
const TODAY_POST = ct("2026-12-26T13:00:00-06:00");

function el() {
  return { style: {}, classList: { add: function () {}, remove: function () {}, contains: function () { return false; }, toggle: function () {} }, appendChild: function () {}, addEventListener: function () {}, removeEventListener: function () {}, setAttribute: function () {}, getAttribute: function () { return null; }, remove: function () {}, focus: function () {}, querySelector: function () { return null; }, querySelectorAll: function () { return []; } };
}

function openRow(extra) {
  return Object.assign({ startOdometer: 120000, shiftStartAt: SHIFT_START, startedAt: SHIFT_START, lastUpdate: NOW - 10 * 60000, shiftClosed: false, plate: PLATE }, extra || {});
}

function loadApp(storeExtra) {
  const store = Object.assign({
    "pcs-driver-session": "mwragge@privatetaxiservices.net",
    "pcs-driver-account": JSON.stringify({ carYear: 2020, carSeats: 6, carMake: "Cadillac", carModel: "Xt6", carPlate: PLATE, carColor: "Black" })
  }, storeExtra || {});
  class FakeDate extends Date { constructor(...a) { if (a.length === 0) super(NOW); else super(...a); } static now() { return NOW; } }
  const appEl = Object.assign(el(), { innerHTML: "", contains: function () { return false; }, children: [] });
  const sandbox = {
    console: console, Date: FakeDate, Math: Math, Intl: Intl, JSON: JSON, Promise: Promise,
    Number: Number, String: String, Object: Object, Array: Array, isFinite: isFinite, parseInt: parseInt, parseFloat: parseFloat,
    RegExp: RegExp, Error: Error, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    setTimeout: function () { return 0; }, clearTimeout: function () {}, setInterval: function () { return 0; }, clearInterval: function () {},
    requestAnimationFrame: function () { return 0; }, cancelAnimationFrame: function () {},
    navigator: { userAgent: "test", geolocation: null, maxTouchPoints: 0, language: "en-US" },
    location: { search: "", hostname: "localhost", href: "http://localhost/app/driver/", protocol: "http:", hash: "", pathname: "/app/driver/", replace: function () {} },
    history: { pushState: function () {}, replaceState: function () {}, back: function () {}, state: null },
    localStorage: { getItem: function (k) { return store[k] == null ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: function (k) { delete store[k]; } },
    sessionStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    addEventListener: function () {}, removeEventListener: function () {},
    fetch: function () { return Promise.resolve({ ok: false, status: 0, json: function () { return Promise.resolve(null); }, text: function () { return Promise.resolve(""); } }); },
    document: {
      readyState: "complete", currentScript: { src: "" }, visibilityState: "visible",
      getElementById: function (id) { return id === "app" ? appEl : null; }, querySelector: function () { return null; }, querySelectorAll: function () { return []; },
      addEventListener: function () {}, createElement: el,
      body: { getAttribute: function (n) { return n === "data-app" ? "driver" : ""; }, style: {}, appendChild: function () {}, classList: el().classList },
      head: el(), documentElement: el()
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: "app.js" });
  return sandbox;
}

function withDvir(dvir, miles) {
  const store = {};
  if (dvir) store["pcs-dl-dvir-" + ID] = JSON.stringify(dvir);
  if (miles) store["pcs-driver-miles-" + ID] = JSON.stringify(miles);
  return loadApp(store);
}

test("same-day clean pre-trip counts when srvNow() is null", function () {
  const box = withDvir({ [DAY]: { pre: { at: TODAY_PRE, plate: PLATE, unsafe: false } } });
  const st = box.__pcsPretrip.state(NOW);
  assert.strictEqual(st.ok, true);
  assert.strictEqual(st.why, "day");
});

test("returning from break/pause with open shift and stale DVIR -> open-shift", function () {
  const box = withDvir(
    { [YDAY]: { pre: { at: YDAY_PRE, plate: PLATE, unsafe: false }, post: { at: YDAY_POST, plate: PLATE } } },
    { [DAY]: openRow() }
  );
  const st = box.__pcsPretrip.state(NOW);
  assert.strictEqual(st.ok, true);
  assert.strictEqual(st.why, "open-shift");
});

test("returning from break/pause with open shift and missing DVIR -> open-shift", function () {
  const box = withDvir(null, { [DAY]: openRow() });
  const st = box.__pcsPretrip.state(NOW);
  assert.strictEqual(st.ok, true);
  assert.strictEqual(st.why, "open-shift");
});

test("no open shift + stale DVIR -> ok false", function () {
  const box = withDvir({ [YDAY]: { pre: { at: YDAY_PRE, plate: PLATE, unsafe: false }, post: { at: YDAY_POST, plate: PLATE } } });
  const st = box.__pcsPretrip.state(NOW);
  assert.strictEqual(st.ok, false);
});

test("unsafe defect -> ok false", function () {
  const box = withDvir(
    { [DAY]: { pre: { at: TODAY_PRE, plate: PLATE, unsafe: true, blocks: [{ k: "brakes", why: "defect" }] } } },
    { [DAY]: openRow() }
  );
  const st = box.__pcsPretrip.state(NOW);
  assert.strictEqual(st.ok, false);
});

test("closed shift / post-trip -> serverShiftRestoreFrom false", function () {
  const box = loadApp();
  const closed = openRow({ shiftClosed: true, endOdometer: 120040 });
  assert.strictEqual(box.__pcsShiftRestore.from({ at: TODAY_PRE, plate: PLATE }, null, closed, NOW), false);
  assert.strictEqual(box.__pcsShiftRestore.from({ at: TODAY_PRE, plate: PLATE }, { at: TODAY_POST, plate: PLATE }, openRow(), NOW), false);
});

test("open server shift with missing dvir/{today}/pre -> serverShiftRestoreFrom true", function () {
  const box = loadApp();
  assert.strictEqual(box.__pcsShiftRestore.from(null, null, openRow(), NOW), true);
});
