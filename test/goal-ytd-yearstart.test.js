/* Per-source YTD sets must still apply after Set year total.
   yearStart stays in charge of untouched sources and Other; a later
   D.adj[k].y overrides only that source through s.yThru. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { spawnSync } = require("child_process");
const test = require("node:test");
const assert = require("node:assert/strict");

const YEAR_DAY = "2026-10-14";
const APPLY_DAY = "2026-12-22";
const YEAR_THRU = "2026-10-13";
const APPLY_THRU = "2026-12-21";
const YEAR_AMT = 107407.64;
const UBER_Y = 104515.92;
const PCS_Y = 37153.86;
const TIP_Y = 0;

function load() {
  const sandbox = {
    console, Date, Math, JSON, Number, String, Object, Array, Promise, RegExp, Error, parseInt, isNaN, isFinite, Uint8Array,
    setTimeout() { return 0; },
    clearTimeout() {},
    setInterval() { return 0; },
    clearInterval() {},
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    location: { search: "" },
    indexedDB: { open() { return {}; } },
    crypto: { getRandomValues(a) { a.fill(1); return a; }, subtle: {} },
    TextEncoder: class { encode(s) { return Buffer.from(String(s)); } },
    TextDecoder: class { decode() { return "{}"; } },
    atob, btoa,
    fetch() { return Promise.resolve({ ok: false, json() { return Promise.resolve(null); } }); },
    module: { exports: {} },
    document: {
      addEventListener() {},
      getElementById() { return null; },
      querySelectorAll() { return []; },
      createElement() { return { style: {}, appendChild() {} }; },
      head: { appendChild() {} },
      body: { appendChild() {} }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../god/goal.js"), "utf8"), sandbox, { filename: "goal.js" });
  return sandbox.module.exports;
}

function entry(date, line, amount, extra) {
  return Object.assign({ date: date, line: line, amount: amount, note: "", at: Date.parse(date + "T18:00:00Z"), source: "manual" }, extra || {});
}

function book() {
  return {
    entries: {
      uber1: entry("2026-09-01", "uber", 50000),
      uber2: entry("2026-10-20", "uber", 2000),
      uber3: entry(APPLY_THRU, "uber", 100),
      uberToday: entry(APPLY_DAY, "uber", 50),
      pcs1: entry("2026-08-01", "pcs", 10000),
      pcsLater: entry("2026-11-02", "pcs", 40),
      pcsTip: entry("2026-08-02", "pcs", 25, { tip: true }),
      lyft1: entry("2026-07-01", "lyft", 3000),
      lyftLater: entry("2026-11-01", "lyft", 75),
      ofc1: entry("2026-06-01", "ofc", 800),
      va1: entry("2026-05-01", "va", 400),
      cash1: entry("2026-04-01", "cash", 200),
      oth1: entry("2026-03-01", "oth", 150)
    },
    adj: {},
    settings: {}
  };
}

function ytdMap(G, t) {
  const c = G.calc(t);
  const out = { yearTotal: c.yearTotal };
  G.ADJ.forEach(function (r) { out[r[1]] = G.ytdTotal(c, r); });
  return out;
}

function applyMatthew(G, t) {
  const inputs = G.ADJ.map(function () { return {}; });
  inputs[0] = { y: UBER_Y };
  inputs[2] = { y: PCS_Y };
  inputs[3] = { y: TIP_Y };
  return G.applySets(inputs, t);
}

function money(n) { return Math.round(n * 100) / 100; }

test("node --check god/goal.js passes", () => {
  const r = spawnSync(process.execPath, ["--check", path.join(__dirname, "../god/goal.js")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test("without yearStart, per-source YTD sets still land on s.y plus later entries", () => {
  const G = load();
  G._set(book());
  assert.equal(applyMatthew(G, APPLY_DAY).ok, true);
  const y = ytdMap(G, APPLY_DAY);
  assert.equal(y.Uber, money(UBER_Y + 50));
  assert.equal(y["PCS (rides)"], PCS_Y);
  assert.equal(y["PCS tips"], 0);
  assert.equal(y.Lyft, 3075);
  assert.equal(y.Other, 150);
  assert.equal(G._get().yearStart, undefined);
});

test("yearStart from 10/14 keeps untouched sources, then later YTD sets override Uber, PCS rides, and PCS tips $0.00", () => {
  const G = load();
  G._set(book());
  G.setYearTotal(YEAR_AMT, {}, YEAR_DAY);
  const ys = G._get().yearStart;
  assert.equal(ys.amount, YEAR_AMT);
  assert.equal(ys.thru, YEAR_THRU);
  const before = ytdMap(G, APPLY_DAY);
  assert.equal(before.yearTotal, money(YEAR_AMT + 2000 + 100 + 50 + 40 + 75));
  assert.equal(before.Lyft, 3075);
  assert.equal(before.Officiating, 800);
  assert.equal(before.VA, 400);
  assert.equal(before.Cash, 200);

  assert.equal(applyMatthew(G, APPLY_DAY).ok, true);
  const D = G._get();
  assert.equal(D.adj.uber.y, UBER_Y);
  assert.equal(D.adj.uber.yThru, APPLY_THRU);
  assert.equal(D.adj.pcs.y, PCS_Y);
  assert.equal(D.adj["pcs:tip"].y, 0);
  assert.ok(D.adj.uber.yThru > ys.thru);

  const after = ytdMap(G, APPLY_DAY);
  assert.equal(after.Lyft, before.Lyft);
  assert.equal(after.Officiating, before.Officiating);
  assert.equal(after.VA, before.VA);
  assert.equal(after.Cash, before.Cash);
  assert.equal(after.Other, before.Other);
  assert.equal(after.Uber, money(UBER_Y + 50));
  assert.equal(after["PCS (rides)"], PCS_Y);
  assert.equal(after["PCS tips"], 0);
  const expectYear = money(after.Uber + after.Lyft + after["PCS (rides)"] + after["PCS tips"] + after.Officiating + after.VA + after.Cash + after.Other);
  assert.equal(money(after.yearTotal), expectYear);
  assert.notEqual(money(after.yearTotal), money(before.yearTotal));
});

test("s.y === 0 is a real override, including when yearStart already counted PCS tips", () => {
  const G = load();
  G._set(book());
  G.setYearTotal(YEAR_AMT, {}, YEAR_DAY);
  const before = ytdMap(G, APPLY_DAY);
  assert.equal(before["PCS tips"], 25);
  const inputs = G.ADJ.map(function () { return {}; });
  inputs[3] = { y: 0 };
  assert.equal(G.applySets(inputs, APPLY_DAY).ok, true);
  assert.equal(G._get().adj["pcs:tip"].y, 0);
  const after = ytdMap(G, APPLY_DAY);
  assert.equal(after["PCS tips"], 0);
  assert.equal(after.Uber, before.Uber);
  assert.equal(after["PCS (rides)"], before["PCS (rides)"]);
  assert.equal(after.Other, before.Other);
  assert.equal(money(after.yearTotal), money(before.yearTotal - 25));
});

test("same-day apply with s.yThru === YS.thru still overrides that source", () => {
  const G = load();
  G._set(book());
  G.setYearTotal(YEAR_AMT, {}, APPLY_DAY);
  const ys = G._get().yearStart;
  assert.equal(ys.thru, APPLY_THRU);
  const before = ytdMap(G, APPLY_DAY);
  const inputs = G.ADJ.map(function () { return {}; });
  inputs[0] = { y: UBER_Y };
  inputs[3] = { y: 0 };
  assert.equal(G.applySets(inputs, APPLY_DAY).ok, true);
  assert.equal(G._get().adj.uber.yThru, ys.thru);
  assert.ok(G._get().adj.uber.at >= ys.at);
  const after = ytdMap(G, APPLY_DAY);
  assert.equal(after.Uber, money(UBER_Y + 50));
  assert.equal(after["PCS tips"], 0);
  assert.equal(after.Lyft, before.Lyft);
  assert.equal(after.Officiating, before.Officiating);
  assert.equal(after.VA, before.VA);
  assert.equal(after.Cash, before.Cash);
  assert.equal(after.Other, before.Other);
  assert.equal(after["PCS (rides)"], before["PCS (rides)"]);
});

test("entries after s.yThru add on top of the overridden YTD, and a later past entry inside yThru does not double count", () => {
  const G = load();
  const data = book();
  G._set(data);
  G.setYearTotal(YEAR_AMT, {}, YEAR_DAY);
  applyMatthew(G, APPLY_DAY);
  const mid = ytdMap(G, APPLY_DAY);
  assert.equal(mid.Uber, money(UBER_Y + 50));

  data.entries.uberToday.amount = 80;
  const laterToday = ytdMap(G, APPLY_DAY);
  assert.equal(laterToday.Uber, money(UBER_Y + 80));
  assert.equal(laterToday.Other, mid.Other);

  data.entries.uberPast = entry("2026-12-01", "uber", 30);
  const absorbed = ytdMap(G, APPLY_DAY);
  assert.equal(absorbed.Uber, money(UBER_Y + 80));
  assert.equal(absorbed.Lyft, mid.Lyft);
  assert.equal(absorbed.Other, mid.Other);
});

test("yearStart split stays intact for untouched sources; overriding one split source does not move Other", () => {
  const G = load();
  G._set(book());
  const split = { uber: 90000, lyft: 4000, pcs: 12000, "pcs:tip": 10, ofc: 800, va: 400, cash: 200 };
  G.setYearTotal(YEAR_AMT, split, YEAR_DAY);
  const before = ytdMap(G, APPLY_DAY);
  assert.equal(before.Lyft, money(4000 + 75));
  assert.equal(before.Officiating, 800);
  assert.equal(before.VA, 400);
  assert.equal(before.Cash, 200);

  const inputs = G.ADJ.map(function () { return {}; });
  inputs[0] = { y: UBER_Y };
  assert.equal(G.applySets(inputs, APPLY_DAY).ok, true);
  const after = ytdMap(G, APPLY_DAY);
  assert.equal(after.Uber, money(UBER_Y + 50));
  assert.equal(after.Lyft, before.Lyft);
  assert.equal(after["PCS (rides)"], before["PCS (rides)"]);
  assert.equal(after["PCS tips"], before["PCS tips"]);
  assert.equal(after.Officiating, before.Officiating);
  assert.equal(after.VA, before.VA);
  assert.equal(after.Cash, before.Cash);
  assert.equal(after.Other, before.Other);
});

test("a YTD set applied after YS.at still overrides even when s.yThru is before YS.thru", () => {
  const G = load();
  const data = book();
  data.yearStart = { amount: YEAR_AMT, thru: APPLY_THRU, split: {}, at: 1000 };
  data.adj = { uber: { y: UBER_Y, yThru: "2026-12-20", at: 2000 } };
  G._set(data);
  const after = ytdMap(G, APPLY_DAY);
  assert.equal(after.Uber, money(UBER_Y + 100 + 50));
  const G2 = load();
  G2._set(book());
  G2._get().yearStart = { amount: YEAR_AMT, thru: APPLY_THRU, split: {}, at: 1000 };
  const before = ytdMap(G2, APPLY_DAY);
  assert.equal(after.Lyft, before.Lyft);
  assert.equal(after.Other, before.Other);
  assert.equal(after["PCS (rides)"], before["PCS (rides)"]);
});

test("a leftover per-source YTD from before yearStart does not override yearStart", () => {
  const G = load();
  const data = book();
  data.yearStart = { amount: YEAR_AMT, thru: YEAR_THRU, split: {}, at: 2000 };
  data.adj = {
    uber: { y: 1, yThru: "2026-10-01", at: 1000 },
    lyft: { y: 2, yThru: "2026-09-30", at: 900 }
  };
  G._set(data);
  const withOld = ytdMap(G, APPLY_DAY);
  const G2 = load();
  G2._set(book());
  G2.setYearTotal(YEAR_AMT, {}, YEAR_DAY);
  const clean = ytdMap(G2, APPLY_DAY);
  assert.equal(withOld.Uber, clean.Uber);
  assert.equal(withOld.Lyft, clean.Lyft);
  assert.equal(withOld.Other, clean.Other);
  assert.equal(money(withOld.yearTotal), money(clean.yearTotal));
});

test("setYearTotal still replaces and clears old D.adj[*].y", () => {
  const G = load();
  G._set(book());
  G.setYearTotal(YEAR_AMT, {}, YEAR_DAY);
  applyMatthew(G, APPLY_DAY);
  assert.equal(G._get().adj.uber.y, UBER_Y);
  assert.equal(G._get().adj.pcs.y, PCS_Y);
  assert.equal(G._get().adj["pcs:tip"].y, 0);

  G.setYearTotal(200000, {}, APPLY_DAY);
  const D = G._get();
  assert.equal(D.yearStart.amount, 200000);
  assert.equal(D.yearStart.thru, APPLY_THRU);
  assert.equal(D.adj.uber.y, null);
  assert.equal(D.adj.uber.yThru, null);
  assert.equal(D.adj.pcs.y, null);
  assert.equal(D.adj["pcs:tip"].y, null);
  const after = ytdMap(G, APPLY_DAY);
  assert.equal(money(after.yearTotal), money(200000 + 50));
  assert.notEqual(after.Uber, money(UBER_Y + 50));
  assert.notEqual(after["PCS tips"], 0);
});

test("month-to-date sets still apply with yearStart, and a YTD override still lands on s.y through yThru", () => {
  const G = load();
  G._set(book());
  G.setYearTotal(YEAR_AMT, {}, YEAR_DAY);
  const before = ytdMap(G, APPLY_DAY);
  const inputs = G.ADJ.map(function () { return {}; });
  inputs[1] = { m: 90 };
  inputs[0] = { y: UBER_Y, m: 160 };
  assert.equal(G.applySets(inputs, APPLY_DAY).ok, true);
  const c = G.calc(APPLY_DAY);
  assert.equal(G.mtd(c, G.ADJ[1]), 90);
  assert.equal(G.ytdTotal(c, G.ADJ[1]), money(before.Lyft + 90));
  assert.equal(G.mtd(c, G.ADJ[0]), money(160 + 50));
  assert.equal(G.ytdTotal(c, G.ADJ[0]), money(UBER_Y + 50));
  assert.equal(G.ytdTotal(c, G.ADJ[7]), before.Other);
});
