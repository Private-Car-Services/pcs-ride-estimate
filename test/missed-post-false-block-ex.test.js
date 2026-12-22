/* v2.0m-ex: a post-trip completed yesterday (this phone's stale localStorage, or another device) must not raise a
   next-morning missed-post block. driverFlagMissing checks Firebase dvir/{d}/post.json before writing missedPost/{d};
   missedPostDay() treats that day's completed post-trip as satisfying a later auto-flag unless a newer shift started. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");
const { execFileSync } = require("child_process");

const SRC = fs.readFileSync(path.join(__dirname, "../app/app.js"), "utf8");
const DB = "https://example.test";
const ID = "mwragge_privatetaxiservices_net";
const DAY = "2026-12-21";
const ct = function (s) { return Date.parse(s); };
const T = {
  shiftStart: ct("2026-12-21T08:10:00-06:00"),
  postAt: ct("2026-12-21T15:52:00-06:00"), /* yesterday afternoon, Matthew's real post-trip */
  secondShift: ct("2026-12-21T17:05:00-06:00"),
  loginAt: ct("2026-12-21T08:05:00-06:00"),
  flagAt: ct("2026-12-22T05:47:00-06:00"), /* next-morning auto-flag */
  now: ct("2026-12-22T05:47:00-06:00")
};

function el() {
  return { style: {}, classList: { add: function () {}, remove: function () {}, contains: function () { return false; }, toggle: function () {} }, appendChild: function () {}, addEventListener: function () {}, removeEventListener: function () {}, setAttribute: function () {}, getAttribute: function () { return null; }, remove: function () {}, focus: function () {}, querySelector: function () { return null; }, querySelectorAll: function () { return []; } };
}

function loadApp(opts) {
  opts = opts || {};
  const store = {
    "pcs-driver-session": "mwragge@privatetaxiservices.net",
    "pcs-driver-account": JSON.stringify({ carYear: 2020, carSeats: 6, carMake: "Cadillac", carModel: "Xt6", carPlate: "DV10S12", carColor: "Black" })
  };
  const writes = [];
  const gets = [];
  const NOW = T.now;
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
    fetch: function (url, fetchOpts) {
      const u = String(url || "");
      const m = (fetchOpts && fetchOpts.method) || "GET";
      if (m === "GET") gets.push(u);
      else writes.push({ url: u, method: m, body: fetchOpts && fetchOpts.body ? JSON.parse(fetchOpts.body) : null });
      if (opts.fetchFail && /\/dvir\/[^/]+\/post\.json$/.test(u) && m === "GET") {
        return Promise.reject(new Error("network"));
      }
      let payload = null;
      if (m === "GET" && typeof opts.onGet === "function") payload = opts.onGet(u);
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(payload); }, text: function () { return Promise.resolve(JSON.stringify(payload)); } });
    },
    PCS_SYNC: { databaseURL: DB },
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
  return { win: sandbox, writes: writes, gets: gets, store: store };
}

function flush() {
  return new Promise(function (r) { setImmediate(r); }).then(function () {
    return new Promise(function (r) { setImmediate(r); });
  }).then(function () {
    return new Promise(function (r) { setImmediate(r); });
  });
}

function missedWrites(a) {
  return a.writes.filter(function (w) { return /\/missedPost\//.test(w.url); });
}
function missingWrites(a) {
  return a.writes.filter(function (w) { return /\/DVRMSSNG\//.test(w.url); });
}
function postGets(a) {
  return a.gets.filter(function (u) { return /\/dvir\/2026-12-21\/post\.json$/.test(u); });
}
function seedOvernightSession(a) {
  a.store["pcs-login-at"] = String(T.loginAt);
  a.store["pcs-driver-miles-" + ID] = JSON.stringify({
    [DAY]: { startOdometer: 254395, endOdometer: 254510, shiftClosed: true, shiftStartAt: T.shiftStart, startedAt: T.shiftStart, lastUpdate: T.postAt }
  });
}
function seedMissed(a, extra) {
  a.store["pcs-dl-missed-" + ID] = JSON.stringify({ [DAY]: Object.assign({ at: T.flagAt, by: "app v75u" }, extra || {}) });
  a.store["pcs-driver-miles-" + ID] = JSON.stringify({
    [DAY]: { startOdometer: 254395, endOdometer: 254510, shiftClosed: true, shiftStartAt: T.shiftStart, startedAt: T.shiftStart }
  });
}
function postRec() {
  return { kind: "post", at: T.postAt, day: DAY, plate: "DV10S12", shiftStart: T.shiftStart, odometer: 254510 };
}

test("node --check app/app.js and node --check app/version.js pass", function () {
  execFileSync(process.execPath, ["--check", path.join(__dirname, "../app/app.js")]);
  execFileSync(process.execPath, ["--check", path.join(__dirname, "../app/version.js")]);
});

test("driverFlagMissing checks Firebase dvir/{d}/post.json and skips missedPost/{d} when that day's post-trip is already on the server", async function () {
  const post = postRec();
  const a = loadApp({
    onGet: function (u) {
      if (/\/dvir\/2026-12-21\/post\.json$/.test(u)) return post;
      return null;
    }
  });
  seedOvernightSession(a);
  a.win.__pcsShiftEnd.gate();
  await flush();
  assert.ok(postGets(a).length >= 1, "Firebase dvir/{d}/post.json is read before any missed-post write");
  assert.equal(missedWrites(a).length, 0, "must not write rides/DRVRHSLG/{id}/missedPost/{d} when Firebase already has the post-trip");
  assert.equal(missingWrites(a).length, 0, "sessionOnly overnight flag skips DVRMSSNG when the post-trip already exists");
});

test("driverFlagMissing still writes missedPost/{d} when Firebase has no post-trip, and when the post.json request fails", async function () {
  const none = loadApp({ onGet: function () { return null; } });
  seedOvernightSession(none);
  none.win.__pcsShiftEnd.gate();
  await flush();
  assert.ok(postGets(none).length >= 1);
  assert.ok(missedWrites(none).some(function (w) { return /\/missedPost\/2026-12-21\.json$/.test(w.url); }), "no server post-trip: still flag missedPost");

  const fail = loadApp({ fetchFail: true });
  seedOvernightSession(fail);
  fail.win.__pcsShiftEnd.gate();
  await flush();
  assert.ok(missedWrites(fail).some(function (w) { return /\/missedPost\/2026-12-21\.json$/.test(w.url); }), "network failure keeps the safe fallback flag write");
});

test("missedPostDay() does not block when yesterday afternoon's post-trip exists (p.at < x.at) and no newer shiftStart > p.at", function () {
  const a = loadApp();
  seedMissed(a);
  a.store["pcs-dl-dvir-" + ID] = JSON.stringify({ [DAY]: { post: postRec() } });
  assert.equal(a.win.__pcsQueue.missedDay(), null);
});

test("missedPostDay() sees dvirRefresh history (hos hist dvir[d].post) and does not block", function () {
  const a = loadApp();
  seedMissed(a);
  a.store["pcs-driver-hos-" + ID + "-hist"] = JSON.stringify({ segs: [], drv: [], dvir: { [DAY]: { post: postRec() } } });
  assert.equal(a.win.__pcsQueue.missedDay(), null);
});

test("missedPostDay() still blocks when day d has no post-trip", function () {
  const a = loadApp();
  seedMissed(a);
  assert.equal(a.win.__pcsQueue.missedDay(), DAY);
});

test("missedPostDay() still blocks when a second shift started after an earlier post-trip (x.shiftStart > p.at)", function () {
  const a = loadApp();
  seedMissed(a, { shiftStart: T.secondShift, by: "midnight check" });
  a.store["pcs-dl-dvir-" + ID] = JSON.stringify({ [DAY]: { post: postRec() } });
  assert.equal(a.win.__pcsQueue.missedDay(), DAY);
});
