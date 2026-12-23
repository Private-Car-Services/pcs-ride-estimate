/* v2.0m-eg (Matthew 12/14): (1) a tap works the first time: the tap shield keeps screen redraws from landing while a finger is down,
   and touch-action / cursor rules remove the iOS double-tap-zoom and no-click-on-a-plain-row problems;
   (2) a clicked box shows where the cursor is: a bold ring + a caret in the text colour, and no redraw wipes a focused box.
   Nothing here touches Firebase, Square or the network: the shield is run in a vm with a fake window, fake clock and fake document. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const R = function (p) { return fs.readFileSync(path.join(__dirname, "..", p), "utf8"); };
const VERSION_JS = R("app/version.js"), FOLLOW_JS = R("follow/follow-live.js"), APP = R("app/app.js"), GOD = R("god/god.js");

function shieldSrc(src) {
  const i = src.indexOf('if (typeof window === "undefined" || window.pcsTap) return;');
  assert.ok(i > 0, "shield present");
  const s = src.lastIndexOf("(function () {", i);
  const e = src.indexOf("\n})();", i) + 6;
  return src.slice(s, e);
}
function rig() {
  const L = {}; let now = 1000000; const timers = []; let seq = 0;
  const headKids = [];
  const win = {
    addEventListener: function (t, f, o) { (L[t] = L[t] || []).push({ f: f, cap: !!(o && (o === true || o.capture)) }); }
  };
  const doc = {
    head: { appendChild: function (n) { headKids.push(n); } },
    createElement: function () { return { id: "", textContent: "" }; },
    getElementById: function (id) { return headKids.filter(function (n) { return n.id === id; })[0] || null; },
    addEventListener: function () {}
  };
  const ctx = {
    window: win, document: doc, console: console,
    Date: { now: function () { return now; } },
    setTimeout: function (f, ms) { const id = ++seq; timers.push({ id: id, at: now + (ms || 0), f: f }); return id; },
    clearTimeout: function (id) { const i = timers.findIndex(function (t) { return t.id === id; }); if (i >= 0) timers.splice(i, 1); }
  };
  win.window = win; win.document = doc;
  vm.createContext(ctx);
  return {
    win: win, headKids: headKids,
    load: function (src) { vm.runInContext(shieldSrc(src), ctx); },
    fire: function (type, touches) { /* capture listeners first, then bubble, like a real event path */
      const e = { type: type, touches: new Array(touches || 0).fill({}) };
      (L[type] || []).filter(function (x) { return x.cap; }).forEach(function (x) { x.f(e); });
      (L[type] || []).filter(function (x) { return !x.cap; }).forEach(function (x) { x.f(e); });
    },
    advance: function (ms) {
      const end = now + ms;
      for (;;) {
        timers.sort(function (a, b) { return a.at - b.at; });
        if (!timers.length || timers[0].at > end) break;
        const t = timers.shift(); now = Math.max(now, t.at); t.f();
      }
      now = end;
    }
  };
}

[["app/version.js", VERSION_JS], ["follow/follow-live.js", FOLLOW_JS]].forEach(function (pair) {
  const name = pair[0], src = pair[1];
  test(name + ": the shield is idle with no finger down, and busy only while a finger is down", function () {
    const r = rig(); r.load(src);
    assert.equal(typeof r.win.pcsTap.busy, "function");
    assert.equal(r.win.pcsTap.busy(), false);
    r.fire("touchstart", 1);
    assert.equal(r.win.pcsTap.busy(), true);
    r.fire("touchend", 0);
    assert.equal(r.win.pcsTap.busy(), false);
  });
  test(name + ": a redraw asked for during a tap waits until the finger is up and the click has run, then runs exactly once", function () {
    const r = rig(); r.load(src); let n = 0; const f = function () { n++; };
    r.fire("touchstart", 1);
    r.advance(100);
    r.win.pcsTap.later(f); r.win.pcsTap.later(f); r.win.pcsTap.later(f);
    r.advance(300); assert.equal(n, 0, "still down: no redraw");
    r.fire("touchend", 0);
    r.advance(40); assert.equal(n, 0, "the tap's click has not had its 80 ms yet");
    r.advance(60); assert.equal(n, 1, "redraw ran once after the tap");
    r.advance(1000); assert.equal(n, 1);
  });
  test(name + ": drop() cancels a waiting redraw (a click-started redraw replaces it)", function () {
    const r = rig(); r.load(src); let n = 0; const f = function () { n++; };
    r.fire("touchstart", 1); r.win.pcsTap.later(f); r.win.pcsTap.drop(f);
    r.fire("touchend", 0); r.advance(500); assert.equal(n, 0);
  });
  test(name + ": a redraw started by the touchstart handler itself is never delayed", function () {
    const r = rig(); r.load(src);
    let busyInHandler = null;
    r.win.addEventListener("touchstart", function () { busyInHandler = r.win.pcsTap.busy(); }, { capture: true }); /* an element / document handler runs inside the dispatch */
    r.fire("touchstart", 1);
    assert.equal(busyInHandler, false, "inside the touchstart dispatch the redraw is allowed");
    assert.equal(r.win.pcsTap.busy(), true, "right after it the finger is still down");
  });
  test(name + ": a finger held longer than 1.5 s (scroll / long press) stops blocking redraws, and later redraws still run", function () {
    const r = rig(); r.load(src); let n = 0;
    r.fire("touchstart", 1); r.win.pcsTap.later(function () { n++; });
    r.advance(1400); assert.equal(r.win.pcsTap.busy(), true); assert.equal(n, 0);
    r.advance(300); assert.equal(r.win.pcsTap.busy(), false); assert.equal(n, 1, "the waiting redraw ran once the hold passed 1.5 s");
  });
  test(name + ": two fingers: stays busy until the last one lifts; touchcancel also releases", function () {
    const r = rig(); r.load(src);
    r.fire("touchstart", 2); r.fire("touchend", 1); assert.equal(r.win.pcsTap.busy(), true);
    r.fire("touchend", 0); assert.equal(r.win.pcsTap.busy(), false);
    r.fire("touchstart", 1); assert.equal(r.win.pcsTap.busy(), true);
    r.fire("touchcancel", 0); assert.equal(r.win.pcsTap.busy(), false);
  });
  test(name + ": a throwing redraw never blocks the others", function () {
    const r = rig(); r.load(src); let ok = 0;
    r.fire("touchstart", 1); r.win.pcsTap.later(function () { throw new Error("x"); }); r.win.pcsTap.later(function () { ok++; });
    r.fire("touchend", 0); r.advance(200); assert.equal(ok, 1);
  });
  test(name + ": loading the shield twice keeps the first copy (version.js and follow-live.js never fight)", function () {
    const r = rig(); r.load(src); const first = r.win.pcsTap; r.load(src); assert.strictEqual(r.win.pcsTap, first);
  });
  test(name + ": the touch / caret / focus CSS is added once, is scoped to touch for the pointer cursor, and covers input, textarea, select and contenteditable", function () {
    const r = rig(); r.load(src); r.load(src);
    assert.equal(r.headKids.length, 1, "one style tag");
    const css = r.headKids[0].textContent;
    assert.equal(r.headKids[0].id, "pcs-eg-tap-css");
    assert.ok(/html,body\{touch-action:manipulation\}/.test(css), "no double-tap zoom wait on any tap");
    assert.ok(/button,input,select,textarea,summary,label,\[role=button\],\[onclick\],\.btn\{touch-action:manipulation/.test(css));
    assert.ok(/@media \(hover:none\)\{body\{cursor:pointer\}\}/.test(css), "iOS clicks on plain rows: only on touch screens");
    assert.ok(/caret-color:currentColor!important/.test(css));
    assert.ok(/textarea:focus/.test(css) && /select:focus/.test(css) && /\[contenteditable\]:not\(\[contenteditable=false\]\):focus/.test(css));
    assert.ok(/outline:3px solid #16a34a!important/.test(css) && /box-shadow:0 0 0 6px/.test(css));
    ["checkbox", "radio", "range", "button", "submit", "file", "color", "hidden"].forEach(function (t) { assert.ok(css.indexOf(":not([type=" + t + "])") >= 0, t + " keeps its own look"); });
    assert.ok(/input:not\(\[type=checkbox\]\)[^{]*:focus,textarea:focus/.test(css));
  });
});

test("version.js and follow-live.js carry the identical shield", function () {
  assert.equal(shieldSrc(VERSION_JS).replace(/\s+/g, " "), shieldSrc(FOLLOW_JS).replace(/\s+/g, " "));
});

test("the update check still reads the new APP_VERSION from version.js (first var APP_VERSION match)", function () {
  const m = /^\s*var APP_VERSION = "([^"]+)"/m.exec(VERSION_JS);
  assert.equal(m[1], "v3.0");
  assert.equal((VERSION_JS.match(/^\s*var APP_VERSION =/gm) || []).length, 1);
});

test("driver app + rider app: render() waits while a finger is down (first statement), and drops its own queued copy when it runs", function () {
  const i = APP.indexOf("  function render() {\n");
  const body = APP.slice(i, i + 700);
  const first = body.split("\n")[1];
  assert.ok(/window\.pcsTap\.busy\(\)\) \{ window\.pcsTap\.later\(render\); return; \}/.test(first), first);
  assert.ok(/window\.pcsTap\.drop\(render\)/.test(first));
  assert.equal((APP.match(/function render\(\) \{/g) || []).length, 1);
});

test("God mode: the 5 s poll leaves a list alone while a box in it is focused, then catches up on blur", function () {
  const s = GOD.indexOf("function renderBoardListsPoll()");
  const e = GOD.indexOf("function renderBoardLists() {");
  assert.ok(s > 0 && e > s);
  const code = GOD.slice(s, e);
  function run(focusInD, focusInR) {
    let calls = 0; const listeners = {};
    const ctx = { state: {}, godFocusIn: function (el) { return el === "D" ? focusInD : el === "R" ? focusInR : false; },
      document: { getElementById: function (id) { return id === "drivers-list" ? "D" : "R"; }, addEventListener: function (t, f) { listeners[t] = f; } },
      renderBoardLists: function () { calls++; }, setTimeout: function (f) { ctx.pending = f; } };
    vm.createContext(ctx);
    vm.runInContext(code.replace(/function renderBoardListsPoll/, "this.poll = renderBoardListsPoll; function renderBoardListsPoll"), ctx);
    ctx.poll();
    return { ctx: ctx, calls: function () { return calls; }, listeners: listeners };
  }
  let t = run(false, false); assert.equal(t.calls(), 1); assert.equal(t.ctx.state.listsDirty, false);
  t = run(true, false); assert.equal(t.calls(), 0); assert.equal(t.ctx.state.listsDirty, true);
  t = run(false, true); assert.equal(t.calls(), 0); assert.equal(t.ctx.state.listsDirty, true);
  /* blur inside a list: after 400 ms the poll catches up */
  t = run(true, false);
  t.listeners.focusout({ target: { closest: function (sel) { return sel === "#drivers-list,#rides-list" ? {} : null; } } });
  assert.equal(typeof t.ctx.pending, "function");
  t.ctx.godFocusIn = function () { return false; }; t.ctx.pending();
  assert.equal(t.calls(), 1); assert.equal(t.ctx.state.listsDirty, false);
  /* blur outside the lists does nothing */
  t = run(true, false); t.listeners.focusout({ target: { closest: function () { return null; } } }); assert.equal(t.ctx.pending, undefined);
});

test("God mode: renderBoardLists, hosPaint and the poll are wired to the shield; the poll is what refresh() calls", function () {
  assert.ok(/function renderBoardLists\(\) \{\n    if \(window\.pcsTap\) \{ if \(window\.pcsTap\.busy\(\)\) \{ window\.pcsTap\.later\(renderBoardLists\); return; \} window\.pcsTap\.drop\(renderBoardLists\); \}/.test(GOD));
  assert.ok(/if \(window\.pcsTap && window\.pcsTap\.busy\(\)\) \{ window\.pcsTap\.later\(hosPaint\); return; \}/.test(GOD));
  assert.ok(/state\.lastRefreshAt = Date\.now\(\);\n      renderBoardListsPoll\(\);/.test(GOD));
  /* hosPaint: a focused box anywhere in the panel (not just hos-*) is never wiped */
  assert.ok(/box\.contains\(a\) && \/\^\(INPUT\|SELECT\|TEXTAREA\)\$\/\.test\(a\.tagName\) && !\/\^hos-\/\.test\(a\.id \|\| ""\)\) return;/.test(GOD));
});

test("nothing was removed: the old redraw bodies, binders and the payments sig check are all still there", function () {
  /* v2.0m-ei: the lists and the hours panel are now written only when their HTML changed (same bodies, behind a "same as shown" check) */
  [["if (d) d.innerHTML = driversPanelHtml();", "var dHtml = d ? driversPanelHtml() : \"\"", "if (dNew) { d.innerHTML = dHtml;"], ["if (r) r.innerHTML = ridesPanelHtml();", "var rHtml = r ? ridesPanelHtml() : \"\"", "r.innerHTML = rHtml;"], "bindDriverActions();", "bindBookingActions();", "bindPaymentActions();",
    "bindSafetyActions();", "bindLocateActions();", "bindOwnerRideActions();", "setFocusBar();", "pl.removeAttribute(\"data-bound\");",
    ["box.innerHTML = '<div id=\"hos-alerts-wrap\">'", "var hh = '<div id=\"hos-alerts-wrap\">'", "box.innerHTML = hh;"]].forEach(function (s) {
    if (Array.isArray(s)) { assert.ok(GOD.indexOf(s[0]) >= 0 || (GOD.indexOf(s[1]) >= 0 && GOD.indexOf(s[2]) >= 0), s[0]); return; }
    assert.ok(GOD.indexOf(s) >= 0, s); });
  assert.ok(/if \(a && \/\^hos-\/\.test\(a\.id \|\| ""\)\) \{ var al = document\.getElementById\("hos-alerts-wrap"\)/.test(GOD));
});

test("version v2.0m-eg (or later) is in version.js and every page that loads a changed file", function () {
  assert.ok(/APP_VERSION = "v3\.0"/.test(VERSION_JS));
  const rider = R("app/index.html"); assert.ok(/version\.js\?v=v3\.0/.test(rider) && /app\.js\?v=v3\.0/.test(rider), "app/index.html");
  const driver = R("app/driver/index.html"); assert.ok(/version\.js\?v=2\.0m-e[g-z]/.test(driver) && /app\.js\?v=2\.0m-e[g-z]/.test(driver), "app/driver/index.html");
  const g = R("god/index.html"); assert.ok(/version\.js\?v=2\.0m-e[g-z]/.test(g) && /god\.js\?v=2\.0m-e[g-z]/.test(g));
  assert.ok(/follow-live\.js\?v=2\.0m-e[g-z]/.test(R("follow/index.html")));
  assert.ok(!/2\.0m-ef/.test(R("app/index.html")) && !/2\.0m-ef/.test(R("app/driver/index.html")));
});

test("the shield only ever listens passively (it can never block a scroll or a tap)", function () {
  const s = shieldSrc(VERSION_JS);
  assert.ok(!/preventDefault|stopPropagation|stopImmediatePropagation/.test(s));
  assert.equal((s.match(/passive: true/g) || []).length, 4);
});
