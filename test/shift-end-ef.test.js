/* v2.0m-ef (Matthew 12/14): a shift the app closes by itself is saved under its OWN start and ends at the real stop time.
   (a) forced log-out closes the open miles shift (shiftClosed + shiftEndedAt)
   (b) new-day gate: own start key (never the day's first shift), end = late post-trip stoppedAt, else last ride completed, else last activity; never app-open time
   (c) a late post-trip's stoppedAt is written back to that shift's shiftEndedAt
   plus 12/14's real case (Sun 12/13 evening shift left open, closed by the app Mon 4:05:37 AM) fed through the live god/goal.js hrSpans.
   Firebase is a test double: every write is recorded, nothing leaves this process. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const SRC = fs.readFileSync(path.join(__dirname, "../app/app.js"), "utf8");
const GOAL = fs.readFileSync(path.join(__dirname, "../god/goal.js"), "utf8");
const DB = "https://example.test";
const ID = "mwragge_privatetaxiservices_net";
const ct = function (s) { return Date.parse(s); }; /* ISO with -06:00 */
const T = {
  sunStart1: ct("2026-12-13T02:02:00.519-06:00"), sunEnd1: 1797151511953,
  sunStart2: ct("2026-12-13T03:48:07.673-06:00"), sunEnd2: 1797160050484,
  sunStart3: ct("2026-12-13T13:17:42.835-06:00"), sunEnd3: 1797195984068,
  sunStart4: 1797203517621, /* Sun 5:11:57 PM, the evening shift */
  lastRide: 1797207077037,  /* Sun 6:11:17 PM, rideSegments end of #000669 */
  offline: 1797207149035,   /* Sun 6:12:29 PM */
  stopped: 1797206340000,   /* typed late post-trip stop time Sun 5:59 PM */
  gateNow: 1797242737658,   /* Mon 4:05:37 AM, the moment the app was opened */
  mon: ct("2026-12-14T07:02:30-06:00")
};

function el() {
  return { style: {}, classList: { add: function () {}, remove: function () {}, contains: function () { return false; }, toggle: function () {} }, appendChild: function () {}, addEventListener: function () {}, removeEventListener: function () {}, setAttribute: function () {}, getAttribute: function () { return null; }, remove: function () {}, focus: function () {}, querySelector: function () { return null; }, querySelectorAll: function () { return []; } };
}
function loadApp(now) {
  const store = {
    "pcs-driver-session": "mwragge@privatetaxiservices.net",
    "pcs-driver-account": JSON.stringify({ carYear: 2020, carSeats: 6, carMake: "Cadillac", carModel: "Xt6", carPlate: "DV10S12", carColor: "Black" })
  };
  const writes = [];
  const NOW = now;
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
    fetch: function (url, opts) {
      const m = (opts && opts.method) || "GET";
      if (m !== "GET") writes.push({ url: String(url), method: m, body: opts && opts.body ? JSON.parse(opts.body) : null });
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(null); }, text: function () { return Promise.resolve("null"); } });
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
  return { h: sandbox.__pcsShiftEnd, win: sandbox, writes: writes, store: store, st: (sandbox.__pcsSchedMeter && sandbox.__pcsSchedMeter.state) ? sandbox.__pcsSchedMeter.state() : null };
}
function tick() { return new Promise(function (r) { setImmediate(r); }); }
function shiftRec(start, end, extra) { return Object.assign({ day: "2026-12-13", startOdo: 254000, endOdo: 254100, odoMiles: 100, shiftStartedAt: start, shiftEndedAt: end, trackedMiles: 50, filledInMiles: 0, odoWarned: false }, extra || {}); }
/* Sun 12/13 miles row exactly as the app held it at 6:19 PM (evening shift open, no running online segment because he was Offline) */
function sundayRow(extra) {
  const sh = {}; sh[String(T.sunStart1)] = shiftRec(T.sunStart1, T.sunEnd1); sh[String(T.sunStart2)] = shiftRec(T.sunStart2, T.sunEnd2); sh[String(T.sunStart3)] = shiftRec(T.sunStart3, T.sunEnd3);
  return Object.assign({ startOdometer: 254395, priorEndOdometer: 254395, firstStartOdometer: 254141, gpsMiles: 150.56, startedAt: T.sunStart1, shiftStartAt: null, shiftClosed: false, onlineMs: 40000000, lastUpdate: T.offline, shifts: sh,
    rideSegments: [
      { assigned: true, start: ct("2026-12-13T02:02:07-06:00"), end: ct("2026-12-13T02:45:57-06:00"), type: "PCS" },
      { assigned: true, start: ct("2026-12-13T03:48:15-06:00"), end: ct("2026-12-13T04:59:18-06:00"), type: "PCS" },
      { assigned: true, start: ct("2026-12-13T13:17:54-06:00"), end: ct("2026-12-13T14:21:17-06:00"), type: "PCS" },
      { assigned: true, start: ct("2026-12-13T14:33:07-06:00"), end: ct("2026-12-13T15:05:48-06:00"), type: "PCS" },
      { assigned: true, start: 1797203663863, end: T.lastRide, type: "PCS" }] }, extra || {});
}
function seed(a, map, opts) {
  opts = opts || {};
  a.store["pcs-driver-miles-" + ID] = JSON.stringify(map);
  if (opts.shift !== false) a.store["pcs-driver-shift-" + ID] = JSON.stringify({ startOdo: 254395, shiftStartedAt: T.sunStart4, trackedMiles: 32.17, filledInMiles: 0, startDay: "2026-12-13" });
  if (opts.hos) a.store["pcs-driver-hos-" + ID] = JSON.stringify(opts.hos);
  if (opts.dvir) a.store["pcs-dl-dvir-" + ID] = JSON.stringify(opts.dvir);
  a.store["pcs-login-at"] = String(T.sunStart4 - 3600000);
}
function load(row, now, opts) { const a = loadApp(now); seed(a, { "2026-12-13": row }, opts); return a; }
function miles(a) { return JSON.parse(a.store["pcs-driver-miles-" + ID]); }
function patches(a) { return a.writes.filter(function (w) { return w.method === "PATCH" && /DRVRMLES/.test(w.url); }); }
function lateDvir(stoppedAt, shiftStart) { return { "2026-12-13": { post: { kind: "post", late: true, stoppedAt: stoppedAt, stopTime: "17:59", at: T.gateNow + 60000, day: "2026-12-13", odometer: 254414, shiftStart: shiftStart, plate: "DV10S12" } } }; }

/* ---- the live goal.js hrSpans, as Matthew's Goal screen runs it ---- */
function hrSpans(rows, day, now) {
  const m = new Function("return " + (function () { const i = GOAL.indexOf("function hrDayOf("); return "(function(){" + [ "hrDayOf", "hrPrevDay", "hrDayStartMs", "hrSpans" ].map(function (n) { const s = GOAL.indexOf("function " + n + "("); let d = 0, j = GOAL.indexOf("{", s), k; for (k = j; k < GOAL.length; k++) { if (GOAL[k] === "{") d++; if (GOAL[k] === "}") { d--; if (!d) break; } } return GOAL.slice(s, k + 1); }).join("\n") + "\nreturn hrSpans;})()"; })())();
  return m(rows, day, now);
}
const hm = function (ms) { return Math.floor(ms / 3600000) + "h " + Math.floor(ms / 60000 % 60) + "m"; };

test("(b) today's real case: the evening shift is saved under its own start and ends at the last ride completed (Sun 6:11:17 PM), not at app-open time", function () {
  const a = load(sundayRow(), T.gateNow, { hos: { [String(T.sunStart4)]: { s: T.sunStart4, day: "2026-12-13", shift: T.sunStart4, e: T.offline } } });
  assert.equal(a.h.gate(), true);
  const row = miles(a)["2026-12-13"], sh = row.shifts;
  assert.equal(row.shiftClosed, true);
  assert.ok(sh[String(T.sunStart4)], "saved under the evening shift's own start key");
  assert.equal(sh[String(T.sunStart4)].shiftStartedAt, T.sunStart4);
  assert.equal(sh[String(T.sunStart4)].shiftEndedAt, T.lastRide);
  assert.notEqual(sh[String(T.sunStart4)].shiftEndedAt, T.gateNow, "never the app-open time");
  assert.equal(sh[String(T.sunStart4)].startOdo, 254395);
  assert.equal(sh[String(T.sunStart4)].missingEnd, true);
  assert.equal(sh[String(T.sunStart4)].trackedMiles, 32.17);
  /* the day's first shift (2:02 AM) is untouched: same end, same odometers */
  assert.deepEqual(sh[String(T.sunStart1)], shiftRec(T.sunStart1, T.sunEnd1));
  assert.equal(Object.keys(sh).length, 4);
  assert.equal(row.autoClosed.at, T.gateNow, "the close action itself is still stamped with when the app closed it");
});

test("today's real case through the live Goal-screen hrSpans: nothing from Sunday spills into Monday; Monday = 2 shifts, 2h 54m; $/hr = 174.19 / that", function () {
  const a = load(sundayRow(), T.gateNow, { hos: { [String(T.sunStart4)]: { s: T.sunStart4, day: "2026-12-13", shift: T.sunStart4, e: T.offline } } });
  a.h.gate();
  const sun = miles(a)["2026-12-13"];
  const mon = { startedAt: ct("2026-12-14T04:05:52.793-06:00"), shiftClosed: true, shifts: {} };
  mon.shifts["1797242752793"] = { shiftStartedAt: 1797242752793, shiftEndedAt: 1797242887085 };
  mon.shifts["1797242992417"] = { shiftStartedAt: 1797242992417, shiftEndedAt: 1797253327932 };
  const s = hrSpans([mon, sun], "2026-12-14", T.mon);
  assert.equal(s.spans.length, 2);
  assert.equal(hm(s.ms), "2h 54m");
  assert.equal(s.spans[0][0], 1797242752793, "first span is the 4:05:52 AM start, no 12:00 AM span");
  assert.equal(Math.round(174.19 / (Math.floor(s.ms / 60000) / 60) * 100) / 100, 60.07);
  /* Sunday itself: the evening shift now counts 5:11:57 PM - 6:11:17 PM, not 2:02 AM - 4:05 AM next day */
  const sundaySpans = hrSpans([sun, { shifts: {} }], "2026-12-13", ct("2026-12-13T23:59:00-06:00"));
  assert.equal(sundaySpans.spans.length, 4);
  assert.ok(sundaySpans.ms < 6 * 3600000, "Sunday on-shift stays near 5 hours, not 22");
});

test("the OLD record shape (what is in Firebase before the data fix) is what produced 7h 0m / 3 shifts (control)", function () {
  const sun = { startedAt: T.sunStart1, shiftClosed: true, staleClosedAt: T.gateNow, shifts: {} };
  sun.shifts[String(T.sunStart1)] = { startOdo: 254395, endOdo: null, shiftEndedAt: T.gateNow, missingEnd: true, skippedEnd: true, day: "2026-12-13" };
  sun.shifts[String(T.sunStart2)] = shiftRec(T.sunStart2, T.sunEnd2); sun.shifts[String(T.sunStart3)] = shiftRec(T.sunStart3, T.sunEnd3);
  const mon = { startedAt: 1797242752793, shiftClosed: true, shifts: {} };
  mon.shifts["1797242752793"] = { shiftStartedAt: 1797242752793, shiftEndedAt: 1797242887085 };
  mon.shifts["1797242992417"] = { shiftStartedAt: 1797242992417, shiftEndedAt: 1797253327932 };
  const s = hrSpans([mon, sun], "2026-12-14", T.mon);
  assert.equal(s.spans.length, 3);
  assert.equal(hm(s.ms), "7h 0m");
});

test("(b) Sunday's real case: the late post-trip says 17:59, but the shift ends at the last ride completed, Sun 6:11:17 PM (the LATER of the two)", function () {
  const a = load(sundayRow(), T.gateNow, { dvir: lateDvir(T.stopped, T.sunStart4), hos: { [String(T.sunStart4)]: { s: T.sunStart4, day: "2026-12-13", shift: T.sunStart4, e: T.offline } } });
  a.h.gate();
  const x = miles(a)["2026-12-13"].shifts[String(T.sunStart4)];
  assert.equal(x.shiftEndedAt, T.lastRide);
  assert.notEqual(x.shiftEndedAt, T.stopped, "the typed 17:59 is before the last ride, so it does not end the shift");
  assert.notEqual(x.shiftEndedAt, T.gateNow, "never app-open time");
  assert.equal(x.endFrom, "last ride completed");
});

test("(b) a late post-trip stop time LATER than the last ride is the end (still the later of the two)", function () {
  const later = ct("2026-12-13T18:20:00-06:00");
  const a = load(sundayRow(), T.gateNow, { dvir: lateDvir(later, T.sunStart4) });
  a.h.gate();
  const x = miles(a)["2026-12-13"].shifts[String(T.sunStart4)];
  assert.equal(x.shiftEndedAt, later);
  assert.equal(x.endFrom, "late post-trip stop time");
});

test("(b) no ride completed in the shift: the late post-trip stop time is the end", function () {
  const a = load(sundayRow({ rideSegments: [] }), T.gateNow, { dvir: lateDvir(T.stopped, T.sunStart4) });
  a.h.gate();
  const x = miles(a)["2026-12-13"].shifts[String(T.sunStart4)];
  assert.equal(x.shiftEndedAt, T.stopped);
});

test("(b) no ride and no stop time: the end is the last activity, still never app-open time", function () {
  const row = sundayRow({ rideSegments: [], lastUpdate: T.offline });
  const a = load(row, T.gateNow, {});
  a.h.gate();
  const x = miles(a)["2026-12-13"].shifts[String(T.sunStart4)];
  assert.equal(x.shiftEndedAt, T.offline);
  assert.notEqual(x.shiftEndedAt, T.gateNow);
});

test("(b) a shift still running (shiftStartAt set) is closed under that start, ending at its last ride", function () {
  const a = load(sundayRow({ shiftStartAt: T.sunStart4, onlineMs: 100 }), T.gateNow, {});
  a.h.gate();
  const row = miles(a)["2026-12-13"], x = row.shifts[String(T.sunStart4)];
  assert.equal(x.shiftEndedAt, T.lastRide);
  assert.equal(row.shiftStartAt, null);
  assert.equal(row.onlineMs, 100 + (T.lastRide - T.sunStart4), "online time stops at the real end, not at app open");
});

test("(b) a one-shift day (first shift left open): saved under its start, ends at its last ride; nothing invented when no start is known", function () {
  const r = { startOdometer: 100, startedAt: T.sunStart1, shiftStartAt: T.sunStart1, shiftClosed: false, onlineMs: 0, lastUpdate: T.sunEnd1, rideSegments: [{ start: T.sunStart1 + 7000, end: 1797151557924 }] };
  const a = load(r, T.gateNow, { shift: false });
  a.h.gate();
  const x = miles(a)["2026-12-13"].shifts[String(T.sunStart1)];
  assert.equal(x.shiftEndedAt, 1797151557924);
  /* start unknown: no startedAt owner left, no running start, no phone shift, no HOS piece -> row closed, no shift entry */
  const sh = {}; sh[String(T.sunStart1)] = shiftRec(T.sunStart1, T.sunEnd1);
  const b = load({ startOdometer: 5, startedAt: T.sunStart1, shiftStartAt: null, shiftClosed: false, shifts: sh, lastUpdate: T.offline }, T.gateNow, { shift: false });
  b.h.gate();
  const row = miles(b)["2026-12-13"];
  assert.equal(row.shiftClosed, true);
  assert.deepEqual(row.shifts, JSON.parse(JSON.stringify(sh)), "no shift entry invented");
});

test("(a) forced log-out closes the open miles shift: shiftClosed + shiftEndedAt (running shift)", async function () {
  const now = ct("2026-12-13T18:19:30-06:00"), at = 1797207543927;
  const a = load(sundayRow({ shiftStartAt: T.sunStart4, onlineMs: 5 }), now, {});
  a.win.__pcsShiftEnd.force({ at: at, by: "mwragge78@gmail.com", reason: "Force log out" });
  await tick();
  const row = miles(a)["2026-12-13"], x = row.shifts[String(T.sunStart4)];
  assert.equal(row.shiftClosed, true);
  assert.equal(row.shiftStartAt, null);
  assert.equal(x.shiftEndedAt, at, "ends at the forced log-out time");
  assert.equal(x.shiftStartedAt, T.sunStart4);
  assert.deepEqual(row.forcedLogout, { at: at, by: "mwragge78@gmail.com", reason: "Force log out" });
  assert.deepEqual(row.shifts[String(T.sunStart1)], shiftRec(T.sunStart1, T.sunEnd1), "first shift untouched");
  const p = patches(a);
  assert.ok(p.length >= 1, "the closed row is sent to rides/DRVRMLES");
  assert.ok(p.some(function (w) { return w.body["shifts/" + T.sunStart4 + "/shiftEndedAt"] === at && w.body.shiftClosed === true; }));
});

test("(a) forced log-out while Offline (no running online segment, shift still open): it is closed too (today's real gap)", async function () {
  const now = ct("2026-12-13T18:19:30-06:00"), at = 1797207543927;
  const a = load(sundayRow(), now, {});
  a.win.__pcsShiftEnd.force({ at: at, by: "mwragge78@gmail.com", reason: "Force log out" });
  await tick();
  const row = miles(a)["2026-12-13"];
  assert.equal(row.shiftClosed, true, "before v2.0m-ef this row stayed open until the app opened next day");
  assert.equal(row.shifts[String(T.sunStart4)].shiftEndedAt, at);
});

test("(a) forced log-out with no open miles shift changes no miles row", async function () {
  const a = loadApp(ct("2026-12-13T18:19:30-06:00"));
  const closed = sundayRow({ shiftClosed: true, endOdometer: 254414 });
  seed(a, { "2026-12-13": closed });
  a.win.__pcsShiftEnd.force({ at: 1797207543927, by: "x", reason: "" });
  await tick();
  assert.deepEqual(miles(a)["2026-12-13"], JSON.parse(JSON.stringify(closed)));
  assert.equal(patches(a).length, 0);
});

test("(c) Sunday's real case: the late post-trip write-back never sets an end earlier than the last ride completed in that shift (ends 6:11:17 PM, not 17:59)", function () {
  const sunRow = sundayRow({ shiftClosed: true, staleClosedAt: T.gateNow });
  sunRow.shifts[String(T.sunStart4)] = { startOdo: 254395, endOdo: null, shiftStartedAt: T.sunStart4, shiftEndedAt: T.gateNow, missingEnd: true, skippedEnd: true, day: "2026-12-13" };
  const a = loadApp(T.gateNow + 200000); seed(a, { "2026-12-13": sunRow });
  assert.equal(a.h.lateStop(T.stopped, T.sunStart4), true);
  const x = miles(a)["2026-12-13"].shifts[String(T.sunStart4)];
  assert.equal(x.shiftEndedAt, T.lastRide);
  assert.ok(x.shiftEndedAt >= T.lastRide, "never earlier than the last ride");
  assert.equal(x.endFrom, "last ride completed");
  assert.equal(miles(a)["2026-12-13"].shifts[String(T.sunStart1)].shiftEndedAt, T.sunEnd1, "other shifts untouched");
  const p = patches(a);
  assert.equal(p.length, 1);
  assert.ok(/DRVRMLES\/mwragge_privatetaxiservices_net\/2026-12-13\.json$/.test(p[0].url));
  assert.deepEqual(Object.keys(p[0].body).sort(), ["shifts/" + T.sunStart4 + "/endFrom", "shifts/" + T.sunStart4 + "/shiftEndedAt"]);
  assert.equal(p[0].body["shifts/" + T.sunStart4 + "/shiftEndedAt"], T.lastRide, "the server gets the same end");
});

test("(c) write-back: a stop time later than the last ride is written as the end; with no ride in the shift the typed stop time is written", function () {
  const later = ct("2026-12-13T18:20:00-06:00");
  const mk = function (row) { const a = loadApp(T.gateNow + 200000); seed(a, { "2026-12-13": row }); return a; };
  const base = function () { const r = sundayRow({ shiftClosed: true, staleClosedAt: T.gateNow }); r.shifts[String(T.sunStart4)] = { startOdo: 254395, endOdo: null, shiftStartedAt: T.sunStart4, shiftEndedAt: T.gateNow, missingEnd: true, skippedEnd: true, day: "2026-12-13" }; return r; };
  const a = mk(base()); assert.equal(a.h.lateStop(later, T.sunStart4), true);
  assert.equal(miles(a)["2026-12-13"].shifts[String(T.sunStart4)].shiftEndedAt, later);
  const b = mk(Object.assign(base(), { rideSegments: [] })); assert.equal(b.h.lateStop(T.stopped, T.sunStart4), true);
  assert.equal(miles(b)["2026-12-13"].shifts[String(T.sunStart4)].shiftEndedAt, T.stopped);
});

test("(c) write-back only looks at rides inside that shift: a later shift's rides do not move an earlier shift's end", function () {
  const r = sundayRow({ shiftClosed: true });
  r.shifts[String(T.sunStart1)] = { startOdo: 254141, endOdo: null, shiftStartedAt: T.sunStart1, shiftEndedAt: T.gateNow, missingEnd: true, day: "2026-12-13" };
  const a = loadApp(T.gateNow + 200000); seed(a, { "2026-12-13": r });
  const stop = ct("2026-12-13T02:40:00-06:00");
  assert.equal(a.h.lateStop(stop, T.sunStart1), true);
  assert.equal(miles(a)["2026-12-13"].shifts[String(T.sunStart1)].shiftEndedAt, ct("2026-12-13T02:45:57-06:00"), "ends at that shift's own last ride (2:45:57 AM)");
});

test("(c) end to end, Sunday's real case: filing the late post-trip (17:59) through the Driver's Log save (onDvir) ends the shift at the last ride, 6:11:17 PM", async function () {
  const sunRow = sundayRow({ shiftClosed: true, staleClosedAt: T.gateNow });
  sunRow.shifts[String(T.sunStart4)] = { startOdo: 254395, endOdo: null, shiftStartedAt: T.sunStart4, shiftEndedAt: T.gateNow, missingEnd: true, skippedEnd: true, day: "2026-12-13" };
  const a = loadApp(T.gateNow + 200000); seed(a, { "2026-12-13": sunRow });
  const meta = a.win.__pcsPretrip.meta(0);
  const rec = { kind: "post", late: true, stopTime: "17:59", stoppedAt: T.stopped, at: T.gateNow + 200000, odometer: 254414, items: {}, defects: 0 };
  meta.onDvir("2026-12-13", "post", rec);
  await tick();
  assert.equal(miles(a)["2026-12-13"].shifts[String(T.sunStart4)].shiftEndedAt, T.lastRide);
  assert.equal(rec.shiftStart, T.sunStart4, "the post-trip names the shift it closes");
});

test("(c) a regular (not late) post-trip, a future stop time, or an unknown shift writes nothing", function () {
  const sunRow = sundayRow({ shiftClosed: true });
  const a = loadApp(T.gateNow); seed(a, { "2026-12-13": sunRow });
  assert.equal(a.h.lateStop(T.gateNow + 99999999, T.sunStart4), false, "stop time in the future");
  assert.equal(a.h.lateStop(T.stopped, 12345), false, "no such shift");
  assert.equal(patches(a).length, 0);
  assert.deepEqual(miles(a)["2026-12-13"], JSON.parse(JSON.stringify(sunRow)));
});

test("version bumped to v2.0m-ef (or later) in version.js and both index.html files", function () {
  const r = function (p) { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); };
  assert.ok(/APP_VERSION = "v2\.0m-e[f-z]"/.test(r("app/version.js")));
  assert.ok(/version\.js\?v=2\.0m-e[f-z]/.test(r("app/index.html")) && /app\.js\?v=2\.0m-e[f-z]/.test(r("app/index.html")));
  assert.ok(/version\.js\?v=2\.0m-e[f-z]/.test(r("app/driver/index.html")) && /app\.js\?v=2\.0m-e[f-z]/.test(r("app/driver/index.html")));
  assert.ok(!/v2\.0m-ee"/.test(r("app/version.js")));
});
