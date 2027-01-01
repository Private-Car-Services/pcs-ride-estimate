/* PCS app version: the ONE place to change it each release (v72x). Loaded by rider, driver, God mode and meter. */
/* v2.0b bridge for stale v77.x copies: their update check takes the FIRST var APP_VERSION match below and their old compare
   ranks "v2.0b" below "v77.x", so they never offered the update. This decoy reads newer to them (banner + reload); the v2+
   compare ranks every v7x/v9x below v2.x, so current copies ignore it. Not code, never runs: var APP_VERSION = "v99.0" */
(function () {
  var APP_VERSION = "v3.0e";
  window.PCS_APP_VERSION = APP_VERSION;
  /* "v72r" -> [72, "r"]; returns <0 if a is older than b. Unknown/missing counts as oldest. */
  /* v2.0a (Harry r2): a first number < 70 is the NEW v2+ line, newer than every v77.x.
     v2+: major, then minor, then letter (v2.0z < v2.1a < v3.0). v77-line: unchanged ("v72r" -> 72,"r", ".1" hotfix). */
  window.pcsVersionCmp = function (a, b) {
    function p(v) {
      var s = String(v || ""), n = /^v?(\d+)\.(\d+)([a-z]*)(?:\.(\d+))?/i.exec(s); /* v2.0d.2: hotfix number */
      if (n && Number(n[1]) < 70) return [1, Number(n[1]), Number(n[2]), n[3].toLowerCase(), Number(n[4] || 0)];
      var m = /^v?(\d+)([a-z]*)(?:\.(\d+))?/i.exec(s); if (!m) return [-1, 0, 0, ""];
      if (Number(m[1]) < 70) return [1, Number(m[1]), Number(m[3] || 0), m[2].toLowerCase()];
      return [0, Number(m[1]), m[2].toLowerCase(), Number(m[3] || 0)];
    }
    var x = p(a), y = p(b);
    if (x[0] !== y[0]) return x[0] - y[0];
    if (x[0] < 0) return 0;
    if (x[1] !== y[1]) return x[1] - y[1];
    if (x[0] === 1) { if (x[2] !== y[2]) return x[2] - y[2]; if (x[3] !== y[3]) return x[3] < y[3] ? -1 : 1; return (x[4] || 0) - (y[4] || 0); }
    if (x[2].length !== y[2].length) return x[2].length - y[2].length;
    if (x[2] !== y[2]) return x[2] < y[2] ? -1 : 1;
    return x[3] - y[3]; /* v72x.1: hotfix number */
  };
  function addFooter() {
    if (!document.body || document.getElementById("pcs-app-version")) return;
    var el = document.createElement("div");
    el.id = "pcs-app-version";
    el.setAttribute("aria-hidden", "true");
    el.textContent = APP_VERSION;
    /* v72u (Matthew): same 10px size, high contrast on every screen: mint text on a solid dark-green pill (~11:1, WCAG AA+). */
    el.style.cssText = "position:fixed;left:0;right:0;bottom:0;bottom:env(safe-area-inset-bottom,0);text-align:center;" +
      "font:10px/14px system-ui,-apple-system,sans-serif;pointer-events:none;z-index:2147483000;user-select:none;";
    var pill = document.createElement("span");
    pill.textContent = APP_VERSION;
    pill.style.cssText = "display:inline-block;padding:0 6px;border-radius:7px;background:#0b3d23;color:#b8f0c8;font-weight:600;";
    el.textContent = "";
    el.appendChild(pill);
    document.body.appendChild(el);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addFooter); else addFooter();
  /* v2.0m-et (Matthew 12/18): NEVER auto-reload on an app update without the driver's choice.
     Shows a Yes / No pop-up window with a dropdown:
       - Update now
       - When I end this ride
       - When I go on break or clock out
       - Schedule the update (date/time picker)
     No dismisses the pop-up for that version and leaves a non-blocking top banner.
     Cancel closes the pop-up with no update and no reload; it stays closed for this session. */
  var src = (document.currentScript && document.currentScript.src) || "";
  var PLAN_KEY = "pcs-update-plan";
  var CANCEL_KEY = "pcs-update-cancel";
  var newer = "", declined = "", lastCheck = 0;
  function cancelledThisSession() {
    if (declined && declined === newer) return true;
    try { return !!(newer && sessionStorage.getItem(CANCEL_KEY) === newer); } catch (e) { return false; }
  }
  function markCancelled() {
    declined = newer;
    try { if (newer) sessionStorage.setItem(CANCEL_KEY, newer); } catch (e) {}
    var b = document.getElementById("pcs-update-banner");
    if (b && b.parentNode) b.parentNode.removeChild(b);
    var w = document.getElementById("pcs-update-popup");
    if (w && w.parentNode) w.parentNode.removeChild(w);
  }
  function readPlan() {
    try { var o = JSON.parse(localStorage.getItem(PLAN_KEY) || "null"); return o && typeof o === "object" ? o : null; } catch (e) { return null; }
  }
  function savePlan(p) {
    try { if (p) localStorage.setItem(PLAN_KEY, JSON.stringify(p)); else localStorage.removeItem(PLAN_KEY); } catch (e) {}
  }
  (function clearAppliedPlan() {
    var p = readPlan();
    if (p && p.version && (APP_VERSION === p.version || window.pcsVersionCmp(APP_VERSION, p.version) > 0)) savePlan(null);
  })();
  function driverState() {
    try { if (typeof window.pcsUpdateState === "function") return window.pcsUpdateState() || {}; } catch (e) {}
    return { onRide: false, onBreak: false, offline: false, signedIn: true };
  }
  function idle() {
    try { return typeof window.pcsIdleForReload !== "function" || window.pcsIdleForReload() === true; } catch (e) { return false; }
  }
  function banner(label) {
    if (!document.body) return;
    var b = document.getElementById("pcs-update-banner");
    if (!b) {
      b = document.createElement("button");
      b.id = "pcs-update-banner";
      b.type = "button";
      b.style.cssText = "position:fixed;left:8px;right:8px;top:8px;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:2147483001;" +
        "background:#20371d;color:#bef1c6;border:1px solid #bef1c6;border-radius:10px;padding:12px;font:700 15px system-ui,-apple-system,sans-serif;";
      b.addEventListener("click", reload);
      document.body.appendChild(b);
    }
    b.textContent = label || ("Update available (" + newer + "), tap to update");
  }
  function defaultScheduleVal() {
    var d = new Date(Date.now() + 60 * 60000);
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function planBannerLabel(p) {
    if (!p) return "";
    if (p.mode === "end_ride") return "Update (" + p.version + ") queued for end of ride — tap to update now";
    if (p.mode === "break_or_logout") return "Update (" + p.version + ") queued for break / clock-out — tap to update now";
    if (p.mode === "schedule") return "Update (" + p.version + ") scheduled — tap to update now";
    return "Update available (" + p.version + "), tap to update";
  }
  function checkPlan() {
    var p = readPlan();
    if (!p || !p.version || !newer) return false;
    if (APP_VERSION === p.version || window.pcsVersionCmp(APP_VERSION, p.version) > 0) { savePlan(null); return false; }
    var st = driverState();
    if (p.mode === "end_ride" && !st.onRide && idle()) { savePlan(null); reload(); return true; }
    if (p.mode === "break_or_logout" && (!st.signedIn || st.offline || st.onBreak) && !st.onRide) { savePlan(null); reload(); return true; }
    if (p.mode === "schedule" && Number(p.at) > 0 && Date.now() >= Number(p.at) && !st.onRide && idle()) { savePlan(null); reload(); return true; }
    return false;
  }
  function showPopup() {
    if (!document.body || !newer || cancelledThisSession() || document.getElementById("pcs-update-popup")) return;
    var existing = readPlan();
    if (existing && existing.version === newer) { banner(planBannerLabel(existing)); return; }
    var w = document.createElement("div");
    w.id = "pcs-update-popup";
    w.setAttribute("role", "dialog");
    w.setAttribute("aria-modal", "true");
    w.style.cssText = "position:fixed;inset:0;z-index:2147483002;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:16px;";
    var box = document.createElement("div");
    box.style.cssText = "background:#111b14;color:#eef7f0;border:2px solid #bef1c6;border-radius:14px;max-width:400px;width:100%;padding:20px;text-align:left;font:16px/1.4 system-ui,-apple-system,sans-serif;";
    var title = document.createElement("div");
    title.style.cssText = "font-weight:800;font-size:18px;color:#bef1c6;margin-bottom:6px;text-align:center;";
    title.textContent = "App Update Available";
    var msg = document.createElement("div");
    msg.style.cssText = "margin-bottom:14px;text-align:center;";
    msg.textContent = "Version " + newer + " is ready. Do you want to update now?";
    var row = document.createElement("div");
    row.id = "pcs-update-yn";
    row.style.cssText = "display:flex;gap:10px;";
    var yes = document.createElement("button");
    yes.id = "pcs-update-yes";
    yes.type = "button";
    yes.textContent = "Yes";
    yes.style.cssText = "flex:1;min-height:48px;background:#1e6b3a;color:#fff;border:0;border-radius:10px;font:700 16px system-ui,-apple-system,sans-serif;cursor:pointer;";
    yes.addEventListener("click", function () {
      savePlan(null);
      if (w.parentNode) w.parentNode.removeChild(w);
      reload();
    });
    var no = document.createElement("button");
    no.id = "pcs-update-no";
    no.type = "button";
    no.textContent = "No";
    no.style.cssText = "flex:1;min-height:48px;background:#26302a;color:#eef7f0;border:1px solid #6b7f72;border-radius:10px;font:700 16px system-ui,-apple-system,sans-serif;cursor:pointer;";
    var cancel = document.createElement("button");
    cancel.id = "pcs-update-cancel";
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.style.cssText = "display:block;width:100%;min-height:48px;margin-top:10px;background:#26302a;color:#eef7f0;border:1px solid #6b7f72;border-radius:10px;font:700 16px system-ui,-apple-system,sans-serif;cursor:pointer;";
    cancel.addEventListener("click", function () {
      markCancelled();
    });
    /* Dropdown section: hidden until the user taps No */
    var laterWrap = document.createElement("div");
    laterWrap.id = "pcs-update-later-wrap";
    laterWrap.style.cssText = "display:none;margin-top:12px;";
    var laterLabel = document.createElement("div");
    laterLabel.style.cssText = "font-size:14px;color:#bef1c6;margin-bottom:6px;";
    laterLabel.textContent = "When should this update install?";
    var sel = document.createElement("select");
    sel.id = "pcs-update-when";
    sel.style.cssText = "width:100%;min-height:46px;padding:10px;border-radius:10px;border:1px solid #6b7f72;background:#1b2920;color:#eef7f0;font:600 15px system-ui,-apple-system,sans-serif;margin-bottom:10px;";
    [
      ["end_ride", "When I end this ride"],
      ["break_or_logout", "When I go on break or clock out"],
      ["schedule", "Schedule the update"]
    ].forEach(function (pair) {
      var o = document.createElement("option");
      o.value = pair[0];
      o.textContent = pair[1];
      sel.appendChild(o);
    });
    var dtWrap = document.createElement("div");
    dtWrap.id = "pcs-update-schedule-wrap";
    dtWrap.style.cssText = "display:none;margin-bottom:12px;";
    var dt = document.createElement("input");
    dt.id = "pcs-update-at";
    dt.type = "datetime-local";
    dt.value = defaultScheduleVal();
    dt.style.cssText = "width:100%;box-sizing:border-box;min-height:44px;padding:8px 10px;border-radius:10px;border:1px solid #6b7f72;background:#1b2920;color:#eef7f0;font:600 15px system-ui,-apple-system,sans-serif;";
    dtWrap.appendChild(dt);
    sel.addEventListener("change", function () {
      dtWrap.style.display = sel.value === "schedule" ? "block" : "none";
    });
    var saveBtn = document.createElement("button");
    saveBtn.id = "pcs-update-save";
    saveBtn.type = "button";
    saveBtn.textContent = "Save";
    saveBtn.style.cssText = "width:100%;min-height:48px;background:#1e6b3a;color:#fff;border:0;border-radius:10px;font:700 16px system-ui,-apple-system,sans-serif;cursor:pointer;";
    saveBtn.addEventListener("click", function () {
      var mode = sel.value || "end_ride";
      var plan = { version: newer, mode: mode };
      if (mode === "schedule") {
        var parsed = Date.parse(dt.value || "");
        plan.at = isFinite(parsed) && parsed > 0 ? parsed : (Date.now() + 60 * 60000);
      }
      savePlan(plan);
      if (w.parentNode) w.parentNode.removeChild(w);
      banner(planBannerLabel(plan));
      checkPlan();
    });
    no.addEventListener("click", function () {
      row.style.display = "none";
      laterWrap.style.display = "block";
    });
    laterWrap.appendChild(laterLabel);
    laterWrap.appendChild(sel);
    laterWrap.appendChild(dtWrap);
    laterWrap.appendChild(saveBtn);
    row.appendChild(yes);
    row.appendChild(no);
    box.appendChild(title);
    box.appendChild(msg);
    box.appendChild(row);
    box.appendChild(cancel);
    box.appendChild(laterWrap);
    w.appendChild(box);
    document.body.appendChild(w);
  }
  function reload() {
    var u = location.href.replace(/([?&])pcsv=[^&#]*/, "$1").replace(/[?&]$/, "");
    location.replace(u + (u.indexOf("?") === -1 ? "?" : "&") + "pcsv=" + encodeURIComponent(newer));
  }
  function check() {
    if (!src || !window.fetch || Date.now() - lastCheck < 15000) {
      if (newer) { if (!checkPlan() && !cancelledThisSession()) showPopup(); }
      return;
    }
    lastCheck = Date.now();
    fetch(src.replace(/\?.*$/, "") + "?nocache=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var m = /^\s*var APP_VERSION = "([^"]+)"/m.exec(t || "");
      if (!m || m[1] === APP_VERSION) return;
      if (window.pcsVersionCmp(m[1], APP_VERSION) < 0) return; /* never "update" to an older copy from a stale CDN edge */
      newer = m[1];
      window.PCS_UPDATE_AVAILABLE = newer;
      if (!checkPlan()) showPopup();
    }).catch(function () {});
  }
  window.pcsUpdateCheck = function () { lastCheck = 0; check(); };
  window.pcsUpdatePlanTick = function () { return checkPlan(); };
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") check(); });
  window.addEventListener("pageshow", check);
  window.addEventListener("focus", check);
  setInterval(function () { if (newer) checkPlan(); }, 5000);
  setInterval(function () { if (!newer) check(); }, 5 * 60000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check); else check();
  /* v72t: GOOGLE map display everywhere (rider, driver + meter, God). Every OpenStreetMap/CARTO tile layer the apps create is
     swapped for Google roadmap + live traffic tiles (Map Tiles API through the PCS Worker, same server key as Places; the
     key never reaches the browser). If Google tiles fail (API off, daily cap, offline) the layer switches back to the
     original OpenStreetMap URL by itself. Pins, routes and the heading/zoom follow are unchanged (still Leaflet). */
  var MAPS_BASE = window.PCS_MAPS_BASE || "https://pcs-pay.pcsrides.workers.dev";
  var PCSMaps = window.PCSMaps = { provider: "google", failed: false, layers: [], base: MAPS_BASE,
    googleUrl: MAPS_BASE + "/maps/tile/{z}/{x}/{y}",
    attribution: "Map data &copy;" + new Date().getFullYear() + " Google \u00b7 live traffic" };
  try { if (/[?&]osm=1\b/.test(location.search) || localStorage.getItem("pcs-maps-osm") === "1") PCSMaps.failed = true; } catch (e) {}
  /* local test / dev copies (127.0.0.1, localhost) stay on OpenStreetMap: the Worker only serves tiles to the PCS site */
  try { if (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname) && !window.PCS_MAPS_FORCE && !/[?&]gmaps=1\b/.test(location.search)) PCSMaps.failed = true; } catch (e) {}
  PCSMaps.resize = function () { PCSMaps.layers.forEach(function (l) { try { if (l._map) l._map.invalidateSize(); } catch (e) {} }); };
  function patchLeaflet() {
    var L = window.L;
    if (!L || !L.tileLayer || L.tileLayer.__pcsGoogle) return;
    var orig = L.tileLayer;
    var wrapped = function (url, opts) {
      if (PCSMaps.failed || !/openstreetmap\.org|cartocdn\.com/.test(String(url))) return orig.apply(this, arguments);
      var osmOpts = opts || {};
      var g = orig(PCSMaps.googleUrl, { maxZoom: 20, maxNativeZoom: 20, attribution: PCSMaps.attribution, crossOrigin: false });
      var errs = 0, ok = 0, swapped = false;
      g.pcsProvider = "google";
      g.on("tileload", function () { ok += 1; });
      g.on("tileerror", function () {
        errs += 1;
        if (swapped || errs < 3 || errs <= ok) return;
        swapped = true; PCSMaps.failed = true; g.pcsProvider = "osm";
        var m = g._map;
        try { if (m && m.attributionControl) { m.attributionControl.removeAttribution(PCSMaps.attribution); m.attributionControl.addAttribution(osmOpts.attribution || "&copy; OpenStreetMap"); } } catch (e) {}
        g.options.attribution = osmOpts.attribution || "&copy; OpenStreetMap";
        g.options.maxNativeZoom = osmOpts.maxZoom || 19;
        if (osmOpts.subdomains) g.options.subdomains = osmOpts.subdomains;
        g.setUrl(url);
      });
      PCSMaps.layers.push(g);
      if (PCSMaps.layers.length > 20) PCSMaps.layers.shift();
      return g;
    };
    wrapped.__pcsGoogle = true;
    L.tileLayer = wrapped;
  }
  patchLeaflet();
  if (!window.L) document.addEventListener("DOMContentLoaded", patchLeaflet);
})();
  /* v2.0m-eg (Matthew 12/14): every tap works the first time, and a clicked box shows where the cursor is.
   TAP SHIELD: a screen redraw that lands while a finger is down removes the button under it, and iOS then drops the tap.
   Timer / network redraws ask window.pcsTap.busy() and wait (<= 1.5 s) until the finger is up and the tap's click has run.
   A redraw started by a touchstart / pointerdown handler itself, or by a click, is never delayed. */
(function () {
  if (typeof window === "undefined" || window.pcsTap) return;
  var down = 0, downAt = 0, inStart = false, queue = [], tm = 0, MAX_HOLD = 1500;
  function busy() {
    if (inStart || !down) return false;
    if (Date.now() - downAt > MAX_HOLD) { down = 0; return false; }
    return true;
  }
  function flush() {
    tm = 0;
    if (!queue.length) return;
    if (busy()) { tm = setTimeout(flush, 80); return; }
    var q = queue; queue = [];
    q.forEach(function (f) { try { f(); } catch (e) {} });
  }
  function arm() { if (!tm && queue.length) tm = setTimeout(flush, 80); }
  window.pcsTap = {
    busy: busy,
    later: function (fn) { if (typeof fn === "function" && queue.indexOf(fn) < 0) queue.push(fn); arm(); },
    drop: function (fn) { var i = queue.indexOf(fn); if (i >= 0) queue.splice(i, 1); }
  };
  function start(e) { down = (e && e.touches && e.touches.length) || 1; downAt = Date.now(); inStart = true; }
  function started() { inStart = false; }
  function end(e) { down = (e && e.touches && e.touches.length) || 0; if (!down) { if (tm) { clearTimeout(tm); tm = 0; } arm(); } } /* finger up: wait a fresh 80 ms so the tap's own click runs first */
  try {
    window.addEventListener("touchstart", start, { capture: true, passive: true });
    window.addEventListener("touchstart", started, { capture: false, passive: true });
    window.addEventListener("touchend", end, { capture: true, passive: true });
    window.addEventListener("touchcancel", end, { capture: true, passive: true });
  } catch (e) {}
  /* iOS: first tap swallowed by double-tap-zoom / 300 ms wait, and clicks on plain div/span rows with no cursor:pointer.
     Fields: a bold green ring + a caret in the text colour, so a clicked box is obvious before typing. */
  function css() {
    if (typeof document === "undefined" || !document.head || document.getElementById("pcs-eg-tap-css")) return;
    var st = document.createElement("style"); st.id = "pcs-eg-tap-css";
    var F = "input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=reset]):not([type=file]):not([type=color]):not([type=hidden]):not([type=image])";
    st.textContent = "html,body{touch-action:manipulation}" +
      "a,button,input,select,textarea,summary,label,[role=button],[onclick],.btn{touch-action:manipulation;-webkit-tap-highlight-color:rgba(34,197,94,.28)}" +
      "@media (hover:none){body{cursor:pointer}}" + F + ",textarea,[contenteditable]:not([contenteditable=false]){cursor:text}" +
      F + ",textarea,[contenteditable]:not([contenteditable=false]){caret-color:currentColor!important}" +
      F + ":focus,textarea:focus,select:focus,[contenteditable]:not([contenteditable=false]):focus{outline:3px solid #16a34a!important;outline-offset:1px!important;box-shadow:0 0 0 6px rgba(34,197,94,.38)!important;border-color:#16a34a!important}";
    document.head.appendChild(st);
  }
  if (typeof document !== "undefined") { if (document.head) css(); else document.addEventListener("DOMContentLoaded", css); }
})();
