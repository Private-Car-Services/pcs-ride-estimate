/* v3.0c: a post-trip signed after midnight belongs to the shift-start day. missedPostDay() must see a
   next-day post already filed under the following calendar day (the Dec 26 -> Dec 27 12:03 AM CT case). */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const SRC_APP = fs.readFileSync(path.join(__dirname, "../app/app.js"), "utf8");
const SRC_DL = fs.readFileSync(path.join(__dirname, "../app/driverlog.js"), "utf8");
const ID = "mwragge_privatetaxiservices_net";
const SHIFT_START = 1798347139387; /* 2026-12-26 10:52:19 PM CT */
const POST_AT = 1798351436145; /* 2026-12-27 12:03:56 AM CT */
const PRE_AT = SHIFT_START - 60000;
const DAY = "2026-12-26";
const NEXT = "2026-12-27";
const NOW_SAVE = POST_AT;
const NOW_CHECK = Date.parse("2026-12-28T08:00:00-06:00");

function el() {
  return { style: {}, classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} }, appendChild() {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute() { return null; }, remove() {}, focus() {}, querySelector() { return null; }, querySelectorAll() { return []; } };
}

function loadApp(now) {
  const store = {
    "pcs-driver-session": "mwragge@privatetaxiservices.net",
    "pcs-driver-account": JSON.stringify({ carYear: 2020, carSeats: 6, carMake: "Cadillac", carModel: "Xt6", carPlate: "DV10S12", carColor: "Black" })
  };
  class FakeDate extends Date { constructor(...a) { if (a.length === 0) super(now); else super(...a); } static now() { return now; } }
  const sandbox = {
    console, Date: FakeDate, Math, Intl, JSON, Promise, Number, String, Object, Array, isFinite, parseInt, parseFloat,
    RegExp, Error, encodeURIComponent, decodeURIComponent,
    setTimeout() { return 0; }, clearTimeout() {}, setInterval() { return 0; }, clearInterval() {},
    requestAnimationFrame() { return 0; }, cancelAnimationFrame() {},
    navigator: { userAgent: "test", geolocation: null, maxTouchPoints: 0, language: "en-US" },
    location: { search: "", hostname: "localhost", href: "http://localhost/app/driver/", protocol: "http:", hash: "", pathname: "/app/driver/", replace() {} },
    history: { pushState() {}, replaceState() {}, back() {}, state: null },
    localStorage: { getItem(k) { return store[k] == null ? null : store[k]; }, setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; } },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    addEventListener() {}, removeEventListener() {},
    fetch() { return Promise.resolve({ ok: true, status: 200, json() { return Promise.resolve(null); }, text() { return Promise.resolve("null"); } }); },
    document: {
      readyState: "complete", currentScript: { src: "" }, visibilityState: "visible",
      getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
      addEventListener() {}, createElement: el,
      body: { getAttribute(n) { return n === "data-app" ? "driver" : ""; }, style: {}, appendChild() {}, classList: el().classList },
      head: el(), documentElement: el()
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SRC_DL, sandbox, { filename: "app/driverlog.js" });
  vm.runInContext(SRC_APP, sandbox, { filename: "app/app.js" });
  return { win: sandbox, store };
}

function seedShift(a) {
  a.store["pcs-driver-miles-" + ID] = JSON.stringify({
    [DAY]: { startOdometer: 256900, endOdometer: 257182, shiftClosed: true, shiftStartAt: SHIFT_START, startedAt: SHIFT_START, lastUpdate: POST_AT, plate: "DV10S12" }
  });
}

function seedMissed(a) {
  a.store["pcs-dl-missed-" + ID] = JSON.stringify({ [DAY]: { at: Date.parse("2026-12-28T05:47:00-06:00"), by: "midnight check", shiftStart: SHIFT_START } });
}

test("Dec 26 shift post-trip signed 12:03 AM CT Dec 27 does not make missedPostDay return 2026-12-26", function () {
  const a = loadApp(NOW_CHECK);
  seedShift(a);
  seedMissed(a);
  a.store["pcs-dl-dvir-" + ID] = JSON.stringify({
    [DAY]: { pre: { kind: "pre", at: PRE_AT, day: DAY, plate: "DV10S12", shiftStart: SHIFT_START } },
    [NEXT]: { post: { kind: "post", at: POST_AT, day: NEXT, plate: "DV10S12", shiftStart: SHIFT_START, odometer: 257182 } }
  });
  assert.equal(a.win.__pcsQueue.missedDay(), null);
});

test("saving a midnight-crossing post-trip keys it under the shift-start day and keeps the real at timestamp", async function () {
  const a = loadApp(NOW_SAVE);
  seedShift(a);
  const rec = { kind: "post", day: NEXT, at: NOW_SAVE, odometer: 257182, plate: "DV10S12", items: {}, driver: "Matthew" };
  await a.win.__pcsQueue.dvirSave(NEXT, "post", rec);
  const all = JSON.parse(a.store["pcs-dl-dvir-" + ID] || "{}");
  assert.ok(all[DAY] && all[DAY].post, "post-trip stored under shift-start day 2026-12-26");
  assert.equal(Number(all[DAY].post.at), NOW_SAVE);
  assert.equal(all[DAY].post.day, DAY);
  assert.equal(Number(all[DAY].post.odometer), 257182);
  assert.ok(!all[NEXT] || !all[NEXT].post, "must not file the midnight post-trip under 2026-12-27");
});

test("a genuinely missed post-trip is still flagged", function () {
  const a = loadApp(NOW_CHECK);
  seedShift(a);
  seedMissed(a);
  a.store["pcs-dl-dvir-" + ID] = JSON.stringify({
    [DAY]: { pre: { kind: "pre", at: PRE_AT, day: DAY, plate: "DV10S12", shiftStart: SHIFT_START } }
  });
  assert.equal(a.win.__pcsQueue.missedDay(), DAY);
});

test("a next-day post-trip for a next-day shift does not clear the prior day's missed post-trip", function () {
  const a = loadApp(NOW_CHECK);
  seedShift(a);
  seedMissed(a);
  const nextShift = Date.parse("2026-12-27T09:00:00-06:00");
  const nextPre = Date.parse("2026-12-27T08:50:00-06:00");
  const nextPost = Date.parse("2026-12-27T17:10:00-06:00");
  a.store["pcs-dl-dvir-" + ID] = JSON.stringify({
    [DAY]: { pre: { kind: "pre", at: PRE_AT, day: DAY, plate: "DV10S12", shiftStart: SHIFT_START } },
    [NEXT]: {
      pre: { kind: "pre", at: nextPre, day: NEXT, plate: "DV10S12", shiftStart: nextShift },
      post: { kind: "post", at: nextPost, day: NEXT, plate: "DV10S12", shiftStart: nextShift, odometer: 257400 }
    }
  });
  assert.equal(a.win.__pcsQueue.missedDay(), DAY);
});

test("driverlog postSaveDay / postOnDay cover the same midnight rules", function () {
  const a = loadApp(NOW_SAVE);
  const L = a.win.PCSDriverLog;
  assert.equal(L.dayKey(SHIFT_START), DAY);
  assert.equal(L.nextDay(DAY), NEXT);
  assert.equal(L.postSaveDay("post", SHIFT_START, NEXT, NEXT, ""), DAY);
  assert.equal(L.postSaveDay("post", SHIFT_START, DAY, NEXT, DAY), DAY);
  assert.equal(L.postSaveDay("post", Date.parse("2026-12-27T09:00:00-06:00"), NEXT, NEXT, ""), NEXT);
  const covered = L.postOnDay({
    [DAY]: { pre: { at: PRE_AT } },
    [NEXT]: { post: { at: POST_AT, shiftStart: SHIFT_START } }
  }, DAY);
  assert.equal(Number(covered.at), POST_AT);
  assert.equal(L.postOnDay({ [DAY]: { pre: { at: PRE_AT } } }, DAY), null);
});
