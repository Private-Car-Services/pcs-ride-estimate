/* v3.0e: Are you finished for today? Cancel closes the pop-up and changes nothing else. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

function makeEl(tag) {
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    id: "",
    className: "",
    style: {},
    attrs: {},
    children: [],
    parentNode: null,
    innerHTML: "",
    listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id") this.id = String(v); },
    getAttribute(k) { return this.attrs[k] || ""; },
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    appendChild(c) { c.parentNode = this; this.children.push(c); if (c.id) byId.set(c.id, c); indexHtml(c); return c; },
    remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter((x) => x !== this); this.parentNode = null; } if (this.id) byId.delete(this.id); },
    closest(sel) { return sel === "button" && this.tagName === "BUTTON" ? this : null; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  return el;
}
const byId = new Map();
function indexHtml(el) {
  const html = String(el.innerHTML || "");
  const re = /id="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    if (!byId.has(m[1])) {
      const child = makeEl(html.slice(Math.max(0, m.index - 40), m.index).includes("<button") ? "button" : "div");
      child.id = m[1];
      child.parentNode = el;
      byId.set(m[1], child);
    }
  }
}

function loadApp() {
  byId.clear();
  const store = {
    "pcs-driver-session": "mwragge@privatetaxiservices.net",
    "pcs-driver-account": JSON.stringify({ carYear: 2022, carSeats: 6, carMake: "Chevrolet", carModel: "Suburban", carPlate: "ABC1234", carColor: "Black", name: "Matthew Wragge" })
  };
  const body = makeEl("body");
  body.getAttribute = function (n) { return n === "data-app" ? "driver" : ""; };
  const appEl = makeEl("main");
  appEl.id = "app";
  byId.set("app", appEl);
  const sandbox = {
    console, Date, Math, Intl, JSON, Promise, Number, String, Object, Array, isFinite, parseInt, parseFloat,
    RegExp, Error, encodeURIComponent, decodeURIComponent, URL,
    setTimeout() { return 0; }, clearTimeout() {}, setInterval() { return 0; }, clearInterval() {},
    requestAnimationFrame() { return 0; }, cancelAnimationFrame() {},
    navigator: { userAgent: "test", geolocation: null, maxTouchPoints: 0, language: "en-US" },
    location: { search: "", hostname: "localhost", href: "http://localhost/app/driver/", protocol: "http:", hash: "", pathname: "/app/driver/", replace() {} },
    history: { pushState() {}, replaceState() {}, back() {}, state: null },
    localStorage: { getItem(k) { return store[k] == null ? null : store[k]; }, setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; } },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    addEventListener() {}, removeEventListener() {},
    fetch() { return Promise.resolve({ ok: true, status: 200, json() { return Promise.resolve(null); }, text() { return Promise.resolve("null"); } }); },
    PCS_SYNC: { databaseURL: "https://example.test" },
    document: {
      readyState: "complete", currentScript: { src: "" }, visibilityState: "visible",
      getElementById(id) { return byId.get(id) || null; },
      querySelector() { return null; }, querySelectorAll() { return []; },
      addEventListener() {},
      createElement: makeEl,
      body, head: makeEl("head"), documentElement: makeEl("html")
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../app/app.js"), "utf8"), sandbox, { filename: "app.js" });
  return sandbox;
}

test("finished-for-today pop-up keeps pause and log out and adds Cancel", () => {
  const src = fs.readFileSync(path.join(__dirname, "../app/app.js"), "utf8");
  assert.match(src, /id="q-off-no"[\s\S]*I\\u2019m taking a pause/);
  assert.match(src, /id="q-off-yes"[\s\S]*Log out/);
  assert.match(src, /id="q-off-cancel"[\s\S]*Cancel/);
  assert.match(src, /if \(b\.id === "q-off-cancel"\) \{ m\.remove\(\); return; \}/);
  assert.match(src, /if \(b\.id === "q-off-no"\) \{ if \(qOffline\(\)\) return;/);
});

test("Cancel closes the pop-up without changing status, shift, or clocks", () => {
  const box = loadApp();
  const st = box.__pcsSchedMeter.state();
  const before = JSON.stringify({ online: st.online, milesNeedStart: st.milesNeedStart, screen: st.screen });
  box.__pcsOffAsk.ask();
  const ask = byId.get("q-off-ask");
  assert.ok(ask, "pop-up opened");
  assert.ok(String(ask.innerHTML).includes("Are you finished for today?"));
  assert.ok(String(ask.innerHTML).includes("Cancel"));
  const cancel = byId.get("q-off-cancel");
  assert.ok(cancel);
  const handler = ask.listeners.click && ask.listeners.click[0];
  assert.ok(handler);
  handler({ target: cancel });
  assert.equal(byId.get("q-off-ask"), undefined);
  assert.equal(byId.get("q-off-ask-post"), undefined);
  const after = JSON.stringify({ online: st.online, milesNeedStart: st.milesNeedStart, screen: st.screen });
  assert.equal(after, before);
});
