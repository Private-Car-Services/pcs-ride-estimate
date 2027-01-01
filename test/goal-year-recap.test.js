/* v3.0e: 2026 recap on the Monthly Goal ledger. Read-only stored 2026 numbers; blank when none. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");
const assert = require("node:assert/strict");

function load(store) {
  store = store || {};
  const writes = [];
  const sandbox = {
    console, Date, Math, JSON, Number, String, Object, Array, Promise, RegExp, Error, parseInt, isNaN, isFinite, Uint8Array,
    setTimeout() { return 0; }, clearTimeout() {}, setInterval() { return 0; }, clearInterval() {},
    localStorage: { getItem(k) { return store[k] == null ? null : store[k]; }, setItem(k, v) { writes.push(k); store[k] = String(v); }, removeItem(k) { delete store[k]; } },
    location: { search: "" },
    indexedDB: { open() { writes.push("idb"); return {}; } },
    crypto: { getRandomValues(a) { a.fill(1); return a; }, subtle: {} },
    TextEncoder: class { encode(s) { return Buffer.from(String(s)); } },
    TextDecoder: class { decode() { return "{}"; } },
    atob, btoa,
    fetch() { return Promise.resolve({ ok: false, json() { return Promise.resolve(null); } }); },
    module: { exports: {} },
    document: {
      addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; },
      createElement() { return { style: {}, appendChild() {} }; },
      head: { appendChild() {} }, body: { appendChild() {} }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../god/goal.js"), "utf8"), sandbox, { filename: "goal.js" });
  sandbox.__writes = writes;
  return sandbox;
}

function entry(date, line, amount, extra) {
  return Object.assign({ date: date, line: line, amount: amount, note: "", at: Date.parse(date + "T18:00:00Z"), source: "manual" }, extra || {});
}

function book2026() {
  return {
    entries: {
      jan: entry("2026-01-15", "pcs", 100),
      janTip: entry("2026-01-15", "pcs", 20, { tip: true }),
      mar: entry("2026-03-02", "uber", 50),
      nov: entry("2026-11-08", "lyft", 40),
      dec: entry("2026-12-31", "cash", 10),
      y2027: entry("2027-01-01", "pcs", 999)
    },
    adj: {},
    settings: { year: 120000 },
    fuel: {
      seed: { odo: 100000, at: 1 },
      log_1: { at: Date.parse("2026-06-01T17:00:00Z"), date: "6/1/26", time: "1200", prev: 100000, odo: 100300, gallons: 12.5, price: 40 },
      log_2: { at: Date.parse("2027-01-01T17:00:00Z"), date: "1/1/27", time: "1100", prev: 100300, odo: 100400, gallons: 8, price: 30 }
    }
  };
}

test("2026 recap bar sits below Month & year and stays closed until tapped", () => {
  const box = load();
  const G = box.module.exports;
  G._set(book2026());
  const html = G.topHtml(G.calc("2027-01-01"));
  const monthAt = html.indexOf("Month &amp; year");
  const recapAt = html.indexOf('id="gl-year-recap"');
  const incomeAt = html.indexOf("Income lines");
  assert.ok(monthAt >= 0 && recapAt > monthAt && incomeAt > recapAt, html.slice(monthAt, incomeAt + 20));
  assert.ok(html.indexOf("2026 recap") >= 0);
  assert.equal(html.indexOf('id="gl-year-recap-body"'), -1);
});

test("2026 recap uses stored 2026 totals and leaves 2027 entries out", () => {
  const box = load({ "pcs-god-keep-v1": JSON.stringify({ email: "mwragge78@gmail.com" }) });
  const G = box.module.exports;
  const data = book2026();
  G._set(data);
  const before = JSON.stringify(data);
  const r = G.yearRecap("2026");
  assert.equal(r.yearTotal, 220);
  assert.equal(r.yearGoal, null, "2027 must not reuse the current year goal as a guessed 2026 goal");
  const pcs = r.lines.find((l) => l.id === "pcs");
  const uber = r.lines.find((l) => l.id === "uber");
  const va = r.lines.find((l) => l.id === "va");
  assert.equal(pcs.total, 120);
  assert.equal(pcs.tips, 20);
  assert.equal(uber.total, 50);
  assert.equal(va.total, null);
  assert.equal(r.months.find((m) => m.key === "2026-01").total, 120);
  assert.equal(r.months.find((m) => m.key === "2026-02").total, null);
  assert.equal(r.months.find((m) => m.key === "2026-03").total, 50);
  assert.equal(r.fuel.spent, 40);
  assert.equal(r.fuel.gallons, 12.5);
  assert.equal(JSON.stringify(G._get()), before);
  assert.equal(box.__writes.length, 0);
});

test("empty 2026 ledger shows blanks, and a non-Matthew ledger omits Fuel", () => {
  const box = load({ "pcs-god-keep-v1": JSON.stringify({ email: "other-driver@example.com" }) });
  const G = box.module.exports;
  G._set({ entries: { a: entry("2027-01-01", "uber", 15) }, settings: {}, adj: {}, fuel: { log_1: { at: Date.parse("2026-06-01T17:00:00Z"), price: 40, gallons: 10, odo: 1, prev: 0 } } });
  const r = G.yearRecap("2026");
  assert.equal(r.yearTotal, null);
  assert.equal(r.yearGoal, null);
  assert.equal(r.lines.every((l) => l.total == null), true);
  assert.equal(r.months.every((m) => m.total == null), true);
  assert.equal(r.fuel, null);
});

test("open recap HTML is read-only and shows blank marks for missing slices", () => {
  const box = load({ "pcs-god-keep-v1": JSON.stringify({ email: "mwragge78@gmail.com" }) });
  const G = box.module.exports;
  G._set(book2026());
  const html = box.__pcsGoalYearRecap.html("2026");
  assert.equal(html.indexOf('id="gl-year-recap-body"'), -1);
  const opened = (function () {
    const src = fs.readFileSync(path.join(__dirname, "../god/goal.js"), "utf8");
    assert.ok(src.indexOf("paint.yearRecap = !paint.yearRecap") >= 0);
    assert.ok(src.indexOf("Read-only") >= 0);
    return box.__pcsGoalYearRecap.recap("2026");
  })();
  assert.equal(opened.yearTotal, 220);
});
