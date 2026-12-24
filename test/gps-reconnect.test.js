/* iPadOS Home Screen PWA: a stalled watchPosition must drop the dead watch id, and Reconnect GPS must restart it from a tap. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");
const test = require("node:test");

const root = path.join(__dirname, "..");
const appSrc = fs.readFileSync(path.join(root, "app/app.js"), "utf8");

function el() {
  return {
    style: { setProperty: function () {}, removeProperty: function () {}, getPropertyValue: function () { return ""; } },
    classList: { add: function () {}, remove: function () {}, contains: function () { return false; }, toggle: function () {} },
    appendChild: function () {}, addEventListener: function () {}, setAttribute: function () {}, getAttribute: function () { return ""; }, removeAttribute: function () {}
  };
}

function loadApp(geo) {
  const clickFns = [];
  const sandbox = {
    console: console, Date: Date, Math: Math, Intl: Intl, JSON: JSON, Promise: Promise,
    Number: Number, String: String, Object: Object, Array: Array, isFinite: isFinite, parseInt: parseInt, parseFloat: parseFloat,
    RegExp: RegExp, Error: Error, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    setTimeout: function () { return 0; }, clearTimeout: function () {}, setInterval: function () { return 0; }, clearInterval: function () {},
    requestAnimationFrame: function () { return 0; }, cancelAnimationFrame: function () {},
    navigator: { userAgent: "test", share: null, geolocation: geo, maxTouchPoints: 0, language: "en-US" },
    location: { search: "", hostname: "localhost", href: "http://localhost/app/driver/", protocol: "http:", hash: "", pathname: "/app/driver/", replace: function () {} },
    history: { pushState: function () {}, replaceState: function () {}, back: function () {}, state: null },
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    sessionStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    addEventListener: function () {}, removeEventListener: function () {},
    fetch: function () { return Promise.resolve({ ok: false, status: 0, text: function () { return Promise.resolve(""); }, json: function () { return Promise.resolve(null); } }); },
    document: {
      readyState: "complete", currentScript: { src: "" }, visibilityState: "visible",
      getElementById: function () { return null; }, querySelector: function () { return null; }, querySelectorAll: function () { return []; },
      addEventListener: function (ev, fn) { if (ev === "click") clickFns.push(fn); },
      createElement: el,
      body: Object.assign(el(), { getAttribute: function (k) { return k === "data-app" ? "driver" : ""; } }),
      head: el(), documentElement: el()
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(appSrc, sandbox, { filename: "app/app.js" });
  sandbox.__clickFns = clickFns;
  return sandbox;
}

function mockGeo() {
  const geo = {
    watches: [],
    cleared: [],
    oneshots: [],
    nextId: 7,
    watchPosition: function (ok, err, opts) {
      const id = geo.nextId++;
      geo.watches.push({ id: id, ok: ok, err: err, opts: opts });
      return id;
    },
    clearWatch: function (id) { geo.cleared.push(id); },
    getCurrentPosition: function (ok, err, opts) { geo.oneshots.push({ ok: ok, err: err, opts: opts }); }
  };
  return geo;
}

test("onGpsErr records the error and clears state.gpsWatch so a dead watch id cannot stick", function () {
  const geo = mockGeo();
  const box = loadApp(geo);
  const gps = box.__pcsGpsReconnect;
  assert.ok(gps && typeof gps.onErr === "function", "GPS reconnect test hook present");
  const S = gps.state();
  S.gpsWatch = 42;
  S.gpsErr = "";
  gps.onErr({ code: 3 });
  assert.equal(S.gpsErr, "timeout");
  assert.equal(S.gpsWatch, null);
  assert.deepEqual(geo.cleared, [42]);

  S.gpsWatch = 9;
  gps.onErr({ code: 1 });
  assert.equal(S.gpsErr, "denied");
  assert.equal(S.gpsWatch, null);

  S.gpsWatch = 11;
  gps.onErr({ code: 2 });
  assert.equal(S.gpsErr, "unavailable");
  assert.equal(S.gpsWatch, null);

  S.gpsWatch = 13;
  gps.onErr({});
  assert.equal(S.gpsErr, "error");
  assert.equal(S.gpsWatch, null);
});

test("a successful onGpsFix clears state.gpsErr", function () {
  const geo = mockGeo();
  const box = loadApp(geo);
  const gps = box.__pcsGpsReconnect;
  const S = gps.state();
  S.gpsErr = "timeout";
  S.hereLat = 30.1;
  S.hereLng = -95.4;
  gps.fix({ coords: { latitude: 30.11, longitude: -95.41, accuracy: 8 } });
  assert.equal(S.gpsErr, "");
});

test("followGps and nudgeGps pass onGpsErr, and reconnectGps is wired to #gps-reconnect-btn", function () {
  assert.match(appSrc, /function onGpsErr\(err\)/);
  assert.match(appSrc, /function reconnectGps\(\)/);
  assert.match(appSrc, /watchPosition\(onGpsFix, onGpsErr,/);
  assert.match(appSrc, /getCurrentPosition\(onGpsFix, onGpsErr,/);
  assert.match(appSrc, /id="gps-reconnect-btn"/);
  assert.match(appSrc, /Reconnect GPS/);
  assert.match(appSrc, /gps-health-banner[\s\S]*gpsReconnectBtnHtml\(\)/);
  assert.match(appSrc, /Allow location so the map can show where you are\.<\/p>' \+ gpsReconnectBtnHtml\(\)/);
  assert.match(appSrc, /t\.id !== "gps-reconnect-btn"/);
  assert.match(appSrc, /reconnectGps\(\)/);

  const geo = mockGeo();
  const box = loadApp(geo);
  const gps = box.__pcsGpsReconnect;
  const S = gps.state();
  S.gpsWatch = 21;
  S.gpsErr = "timeout";
  let gestureOk = false;
  const orig = geo.getCurrentPosition;
  geo.getCurrentPosition = function (ok, err, opts) {
    gestureOk = true;
    return orig.call(geo, ok, err, opts);
  };
  const btn = { id: "gps-reconnect-btn", closest: function (sel) { return sel === "#gps-reconnect-btn" ? btn : null; } };
  assert.ok(box.__clickFns.length, "delegated click listener registered");
  box.__clickFns.forEach(function (fn) { fn({ target: btn, preventDefault: function () {} }); });
  assert.equal(gestureOk, true, "reconnectGps asks for a fix inside the click");
  assert.equal(S.gpsErr, "");
  assert.ok(geo.cleared.indexOf(21) >= 0);
  assert.ok(geo.oneshots.length >= 1);
  assert.equal(geo.oneshots[0].err, gps.onErr);
  assert.equal(geo.oneshots[0].opts.timeout, 15000);
  assert.equal(geo.oneshots[0].opts.maximumAge, 0);
  assert.equal(geo.oneshots[0].opts.enableHighAccuracy, true);
});

test("app/version.js is untouched", function () {
  const diff = execFileSync("git", ["diff", "HEAD", "--", "app/version.js"], { cwd: root, encoding: "utf8" });
  const staged = execFileSync("git", ["diff", "--cached", "--", "app/version.js"], { cwd: root, encoding: "utf8" });
  const status = execFileSync("git", ["status", "--porcelain", "--", "app/version.js"], { cwd: root, encoding: "utf8" });
  assert.equal(diff, "");
  assert.equal(staged, "");
  assert.equal(status, "");
  const version = fs.readFileSync(path.join(root, "app/version.js"), "utf8");
  const head = execFileSync("git", ["show", "HEAD:app/version.js"], { cwd: root, encoding: "utf8" });
  assert.equal(version, head);
});
