/* v2.0m-et (Matthew 12/18): updates must NEVER auto-reload; show Yes / No pop-up.
   Yes reloads immediately; No reveals the dropdown (When I end this ride / When I go on break or clock out / Schedule the update). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");

function makeDom(remoteVersion, initialState) {
  const byId = new Map();
  const store = new Map();
  const driverState = Object.assign({ onRide: false, onBreak: false, offline: false, signedIn: true }, initialState || {});
  const makeEl = (tag) => {
    const el = {
      tagName: tag.toUpperCase(),
      id: "",
      type: "",
      value: "",
      textContent: "",
      style: {
        _cssText: "",
        display: "",
        get cssText() { return this._cssText; },
        set cssText(v) {
          this._cssText = String(v || "");
          const m = /display\s*:\s*([^;]+)/i.exec(this._cssText);
          if (m) this.display = m[1].trim();
        },
      },
      attrs: {},
      children: [],
      parentNode: null,
      listeners: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
      dispatch(ev) { (this.listeners[ev] || []).slice().forEach((fn) => fn()); },
      click() { this.dispatch("click"); },
      appendChild(c) {
        c.parentNode = this;
        this.children.push(c);
        if (this.tagName === "SELECT" && c.tagName === "OPTION" && !this.value) this.value = c.value;
        if (c.id) byId.set(c.id, c);
        (c.children || []).forEach(function reg(x) {
          if (x.id) byId.set(x.id, x);
          (x.children || []).forEach(reg);
        });
        return c;
      },
      removeChild(c) {
        const i = this.children.indexOf(c);
        if (i >= 0) this.children.splice(i, 1);
        c.parentNode = null;
        if (c.id) byId.delete(c.id);
        (c.children || []).forEach(function unreg(x) {
          if (x.id) byId.delete(x.id);
          (x.children || []).forEach(unreg);
        });
      },
    };
    return el;
  };
  const body = makeEl("body");
  const replaced = [];
  const doc = {
    readyState: "complete",
    visibilityState: "visible",
    currentScript: { src: "https://private-car-services.github.io/pcs-ride-estimate/app/version.js?v=2.0m-es2" },
    body,
    createElement: makeEl,
    getElementById: (id) => byId.get(id) || null,
    addEventListener() {},
  };
  const win = {
    document: doc,
    location: {
      href: "https://private-car-services.github.io/pcs-ride-estimate/app/driver/",
      hostname: "private-car-services.github.io",
      search: "",
      replace(u) { replaced.push(u); },
    },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    sessionStorage: {
      getItem: (k) => (store.has("s:" + k) ? store.get("s:" + k) : null),
      setItem: (k, v) => store.set("s:" + k, String(v)),
      removeItem: (k) => store.delete("s:" + k),
    },
    pcsIdleForReload: () => !driverState.onRide,
    pcsUpdateState: () => driverState,
    fetch: () => Promise.resolve({ ok: true, text: () => Promise.resolve('var APP_VERSION = "' + remoteVersion + '";') }),
    addEventListener() {},
    setInterval: () => 1,
    setTimeout: () => 1,
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: doc,
    location: win.location,
    localStorage: win.localStorage,
    sessionStorage: win.sessionStorage,
    fetch: win.fetch,
    setInterval: win.setInterval,
    setTimeout: win.setTimeout,
    Date,
    isFinite,
    encodeURIComponent,
  });
  const src = fs.readFileSync(path.join(root, "app/version.js"), "utf8");
  vm.runInContext(src, ctx);
  return { win, doc, byId, replaced, driverState, store };
}

test("v2.0m-et: popup starts with Yes/No only (dropdown hidden until No is tapped) and NEVER auto-reloads", async () => {
  const { byId, replaced } = makeDom("v3.0f");
  await new Promise((r) => setImmediate(r));
  assert.equal(replaced.length, 0, "must not auto-reload");
  assert.ok(byId.get("pcs-update-popup"));
  assert.ok(byId.get("pcs-update-yes"));
  assert.ok(byId.get("pcs-update-no"));
  assert.ok(byId.get("pcs-update-cancel"));
  assert.equal(byId.get("pcs-update-later-wrap").style.display, "none", "dropdown must stay hidden until No is clicked");
});

test("v3.0e: Cancel dismisses the update pop-up with no reload and does not pop back this session", async () => {
  const { win, byId, replaced } = makeDom("v3.0f");
  await new Promise((r) => setImmediate(r));
  assert.ok(byId.get("pcs-update-popup"));
  byId.get("pcs-update-cancel").click();
  assert.equal(replaced.length, 0, "Cancel must not reload");
  assert.equal(byId.get("pcs-update-popup"), undefined);
  assert.equal(byId.get("pcs-update-banner"), undefined);
  win.pcsUpdateCheck();
  await new Promise((r) => setImmediate(r));
  assert.equal(byId.get("pcs-update-popup"), undefined, "must not pop back during this session");
  assert.equal(replaced.length, 0);
});

test("v2.0m-et: tapping Yes updates immediately without showing dropdown", async () => {
  const { byId, replaced } = makeDom("v3.0f");
  await new Promise((r) => setImmediate(r));
  byId.get("pcs-update-yes").click();
  assert.equal(replaced.length, 1);
  assert.match(replaced[0], /[?&]pcsv=v3\.0f$/);
});

test("v2.0m-et: tapping No reveals dropdown; 'When I end this ride' waits until ride ends, then reloads", async () => {
  const { win, byId, replaced, driverState } = makeDom("v3.0f", { onRide: true });
  await new Promise((r) => setImmediate(r));
  byId.get("pcs-update-no").click();
  assert.equal(replaced.length, 0);
  assert.equal(byId.get("pcs-update-later-wrap").style.display, "block");
  const sel = byId.get("pcs-update-when");
  assert.deepEqual(sel.children.map((o) => o.value), ["end_ride", "break_or_logout", "schedule"]);
  sel.value = "end_ride";
  byId.get("pcs-update-save").click();
  assert.equal(replaced.length, 0, "must wait while on ride");
  assert.equal(byId.get("pcs-update-popup"), undefined);
  assert.ok(byId.get("pcs-update-banner"));
  driverState.onRide = false;
  win.pcsUpdatePlanTick();
  assert.equal(replaced.length, 1);
});

test("v2.0m-et: tapping No -> 'When I go on break or clock out' waits until break/offline, then reloads", async () => {
  const { win, byId, replaced, driverState } = makeDom("v3.0f", { onRide: false, onBreak: false, offline: false });
  await new Promise((r) => setImmediate(r));
  byId.get("pcs-update-no").click();
  byId.get("pcs-update-when").value = "break_or_logout";
  byId.get("pcs-update-save").click();
  assert.equal(replaced.length, 0, "must wait while Available");
  driverState.onBreak = true;
  win.pcsUpdatePlanTick();
  assert.equal(replaced.length, 1);
});

test("v2.0m-et: tapping No -> 'Schedule the update' waits for scheduled time and never interrupts an active ride", async () => {
  const { win, byId, replaced, driverState } = makeDom("v3.0f", { onRide: true });
  await new Promise((r) => setImmediate(r));
  byId.get("pcs-update-no").click();
  const sel = byId.get("pcs-update-when");
  sel.value = "schedule";
  sel.dispatch("change");
  assert.equal(byId.get("pcs-update-schedule-wrap").style.display, "block");
  byId.get("pcs-update-at").value = "2020-01-01T00:00";
  byId.get("pcs-update-save").click();
  assert.equal(replaced.length, 0, "must not interrupt active ride even when scheduled time reached");
  driverState.onRide = false;
  win.pcsUpdatePlanTick();
  assert.equal(replaced.length, 1);
});

test("v2.0m-et: app.js exposes pcsUpdateState, guards pcsIdleForReload, and fetches missedPost in parallel", () => {
  const appJs = fs.readFileSync(path.join(root, "app/app.js"), "utf8");
  const idx = appJs.indexOf("window.pcsIdleForReload = function ()");
  assert.ok(idx > 0);
  const block = appJs.slice(idx, idx + 1100);
  assert.match(block, /driverRideLocked\(\)/);
  assert.match(block, /qManualBusy\(\)/);
  assert.match(block, /window\.pcsUpdateState = function/);
  const di = appJs.indexOf("function dvirRefresh()");
  assert.ok(di > 0);
  assert.match(appJs.slice(di, di + 1500), /Promise\.all\(\[pMissed, pDvir\]\)/);
});

test("v2.0m-et: rider live pin uses Standing Person SVG, 20px bold label, and counter-rotates upright in Heading up", () => {
  const appJs = fs.readFileSync(path.join(root, "app/app.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "app/styles.css"), "utf8");
  assert.match(appJs, /NAV_ZOOM = 17;/);
  assert.match(appJs, /RIDER_PERSON_SVG/);
  assert.match(appJs, /iconSize: \[180, 96\]/);
  assert.match(appJs, /--pcs-upright/);
  assert.match(css, /\.pin-rider-live[\s\S]*?rotate\(var\(--pcs-upright/);
  assert.match(css, /\.pin-rider-live \.pin-label[\s\S]*?font-size:\s*20px/);
});

test("v2.0m-et: tapping Offline while already Offline opens offlineAsk() directly without going Available", () => {
  const appJs = fs.readFileSync(path.join(root, "app/app.js"), "utf8");
  assert.match(appJs, /if \(t\.id === "q-set-offline"\) \{ offlineAsk\(\); return; \}/);
  assert.match(appJs, /if \(b\.id === "q-off-no"\) \{ if \(qOffline\(\)\) return;/);
});

test("v2.0m-et: pre-trip / post-trip inspection shows Last logged mileage from lastKnownOdometer()", () => {
  const appJs = fs.readFileSync(path.join(root, "app/app.js"), "utf8");
  const dlJs = fs.readFileSync(path.join(root, "app/driverlog.js"), "utf8");
  assert.match(appJs, /lastOdo: \(function \(\) \{ try \{ return lastKnownOdometer\(\); \}/);
  assert.match(dlJs, /id="dl-dvir-last-odo"[^>]*>Last logged mileage:/);
});
