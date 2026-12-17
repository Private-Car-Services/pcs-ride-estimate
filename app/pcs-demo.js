/* PCS App Review demo rider (v2.0m-ca, Nov 17 2026). Load BEFORE app.js on the rider app. Does nothing until a demo login.
   Matthew (Nov 17, 6:34 PM): reviewer@pcsrides.com, test rides that never charge. Works only inside the App Store app
   (PCS_NATIVE.isNativeApp()); on the website the reviewer email is an ordinary login that fails.
   How it works:
   - The rider types the demo email + password. login() asks the pcs-pay Worker (POST /rider/demo-login); the password is
     checked there against a hash Matthew sets as a Worker secret. Nothing about the demo password is in this file.
   - While a demo session is active, window.fetch is wrapped: every Firebase read/write and every pcs-pay call is answered
     ON THIS PHONE from a local demo store (localStorage "pcs-demo-db-v1"). So a demo ride never reaches Firebase, the
     REQUESTS board, a driver, God mode, Square, or a text message: never dispatched, never charged.
     Read-only lookups (address search /places/*, /route, /time) still go to the Worker so the map works.
   - A simulated "PCS Demo Driver" accepts after a few seconds and drives toward the pickup, then the trip runs to the
     drop-off and completes with "Test ride: no charge".
   - Log out or Delete account ends the demo and wipes the demo store. */
(function (w) {
  "use strict";
  var DEMO_EMAILS = ["reviewer@pcsrides.com"];
  var SESSION_KEY = "pcs-demo-session-v1";
  var DB_KEY = "pcs-demo-db-v1";
  var WORKER = "https://pcs-pay.pcsrides.workers.dev";
  var FB_RE = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)(\/[^?#]*)?(\?[^#]*)?/i;
  var WORKER_RE = /^https:\/\/pcs-pay\.pcsrides\.workers\.dev(\/[^?#]*)?/i;
  var PASS_THROUGH = { "/places/autocomplete": 1, "/places/details": 1, "/places/geocode": 1, "/places/search": 1, "/route": 1, "/time": 1, "/maps/status": 1 };
  var T = { accept: 8000, arrive: 98000, start: 128000, finish: 218000 }; /* ms after the request */
  var DRIVER = { driverId: "demo_driver", driverName: "PCS Demo Driver", driverCarYear: "2024", driverCarMake: "Toyota", driverCarModel: "Camry", driverCarColor: "Black" };
  var HOUSTON = { lat: 29.7604, lng: -95.3698 };
  var realFetch = typeof w.fetch === "function" ? w.fetch.bind(w) : null;
  var ls = null;
  try { ls = w.localStorage; } catch (e) { ls = null; }

  function isDemoEmail(email) { return DEMO_EMAILS.indexOf(String(email || "").trim().toLowerCase()) !== -1; }
  function readJson(k) { try { return JSON.parse((ls && ls.getItem(k)) || "null"); } catch (e) { return null; } }
  function writeJson(k, v) { try { if (ls) ls.setItem(k, JSON.stringify(v)); } catch (e) {} }
  /* App Store app only (Harry r2): the website never offers or honors the reviewer login */
  function nativeApp() { try { return !!(w.PCS_NATIVE && w.PCS_NATIVE.isNativeApp && w.PCS_NATIVE.isNativeApp()); } catch (e) { return false; } }
  function session() { if (!nativeApp()) return null; var s = readJson(SESSION_KEY); return s && s.demo === true && isDemoEmail(s.email) ? s : null; }
  function isActive() { return !!session(); }

  /* ---------- local demo store: a tiny Firebase-REST look-alike ---------- */
  function segs(path) { return String(path || "").replace(/\.json$/, "").split("/").filter(Boolean).map(function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } }); }
  function getAt(root, p) { var cur = root; for (var i = 0; i < p.length; i += 1) { if (!cur || typeof cur !== "object") return null; cur = cur[p[i]]; } return cur === undefined ? null : cur; }
  function setAt(root, p, val) {
    if (!p.length) return val == null ? {} : val;
    var cur = root;
    for (var i = 0; i < p.length - 1; i += 1) { if (!cur[p[i]] || typeof cur[p[i]] !== "object") cur[p[i]] = {}; cur = cur[p[i]]; }
    if (val == null) delete cur[p[p.length - 1]]; else cur[p[p.length - 1]] = val;
    return root;
  }
  function db() { var d = readJson(DB_KEY); return d && typeof d === "object" ? d : {}; }
  function saveDb(d) { writeJson(DB_KEY, d); }

  function fbOp(method, path, body, now) {
    var d = db(), p = segs(path), m = String(method || "GET").toUpperCase(), val = null;
    if (body != null && typeof body === "string") { try { val = JSON.parse(body); } catch (e) { val = null; } }
    else if (body != null && typeof body === "object") val = body;
    if (m === "GET") { advanceAll(d, now || Date.now()); saveDb(d); return getAt(d, p); }
    if (m === "PUT") { d = setAt(d, p, val); markDemo(d, p); saveDb(d); return val; }
    if (m === "PATCH") {
      var cur = getAt(d, p); cur = cur && typeof cur === "object" ? cur : {};
      Object.keys(val || {}).forEach(function (k) { var kp = segs(k); var tgt = cur; if (kp.length > 1) { setAt(cur, kp, val[k]); return; } if (val[k] == null) delete tgt[k]; else tgt[k] = val[k]; });
      d = setAt(d, p, cur); markDemo(d, p); saveDb(d); return val;
    }
    if (m === "DELETE") { d = setAt(d, p, null); saveDb(d); return null; }
    if (m === "POST") { var key = "-demo" + (now || Date.now()).toString(36) + Math.random().toString(36).slice(2, 6); d = setAt(d, p.concat([key]), val); saveDb(d); return { name: key }; }
    return null;
  }
  /* every ride written during a demo session is a test ride: flagged, never charged */
  function markDemo(d, p) {
    if (p.length !== 2 || p[0] !== "rides" || !/^[A-HJ-NP-Z2-9]{8}$/.test(p[1])) return;
    var r = d.rides && d.rides[p[1]];
    if (r && typeof r === "object") { r.demo = true; r.isTest = true; r.cardStatus = "test_skip"; }
  }

  /* ---------- simulated driver ---------- */
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
  function pt(lat, lng) { lat = num(lat); lng = num(lng); return lat == null || lng == null || (lat === 0 && lng === 0) ? null : { lat: lat, lng: lng }; }
  function lerp(a, b, f) { f = Math.max(0, Math.min(1, f)); return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f }; }
  function advance(r, now) {
    if (!r || typeof r !== "object" || r.demo !== true) return false;
    var st = String(r.status || "").toLowerCase();
    if (st === "cancelled" || st === "denied" || st === "completed") return false;
    var t0 = num(r.requestedAt) || num(r.createdAt) || now, age = now - t0;
    var pick = pt(r.pickupLat, r.pickupLng) || HOUSTON;
    var drop = pt(r.dropLat, r.dropLng) || { lat: pick.lat + 0.02, lng: pick.lng - 0.02 };
    var start = { lat: pick.lat + 0.025, lng: pick.lng + 0.03 };
    var at;
    if (age < T.accept) return false;
    Object.keys(DRIVER).forEach(function (k) { r[k] = DRIVER[k]; });
    if (age < T.start) {
      r.status = "accepted"; r.acceptedAt = r.acceptedAt || t0 + T.accept;
      at = lerp(start, pick, (age - T.accept) / (T.arrive - T.accept));
      if (age >= T.arrive) r.demoArrivedAt = r.demoArrivedAt || t0 + T.arrive;
    } else if (age < T.finish) {
      r.status = "started"; r.startedAt = r.startedAt || t0 + T.start;
      at = lerp(pick, drop, (age - T.start) / (T.finish - T.start));
    } else {
      r.status = "completed"; r.completedAt = r.completedAt || t0 + T.finish; at = drop;
      var fare = Math.max(0, Math.round(num(r.estimateCents) || 0));
      r.fareTotal = fare; r.fareSub = Math.max(0, Math.round(num(r.estimateSubCents) || fare)); r.fareTax = Math.max(0, fare - r.fareSub);
      r.paymentStatus = "test_skip"; r.cardStatus = "test_skip";
    }
    r.driverLat = at.lat; r.driverLng = at.lng; r.driverLocAt = now; r.updatedAt = now;
    r.isTest = true;
    return true;
  }
  function advanceAll(d, now) {
    var rides = d.rides || {};
    Object.keys(rides).forEach(function (k) { if (/^[A-HJ-NP-Z2-9]{8}$/.test(k)) advance(rides[k], now); });
  }

  /* ---------- fetch wrapper (installed once; acts only while a demo session is active) ---------- */
  function respond(obj, status) {
    var text = obj === undefined ? "null" : JSON.stringify(obj);
    if (typeof w.Response === "function") return new w.Response(text, { status: status || 200, headers: { "Content-Type": "application/json", "ETag": "demo" } });
    return { ok: (status || 200) < 300, status: status || 200, headers: { get: function () { return "demo"; } }, json: function () { return Promise.resolve(JSON.parse(text)); }, text: function () { return Promise.resolve(text); } };
  }
  function route(url, opts) {
    var u = String(url && url.url ? url.url : url || ""), o = opts || {}, m;
    if ((m = FB_RE.exec(u))) return { kind: "firebase", path: m[3] || "/", method: String(o.method || "GET").toUpperCase(), body: o.body };
    if ((m = WORKER_RE.exec(u))) { var p = (m[1] || "/").replace(/\/+$/, "") || "/"; return { kind: PASS_THROUGH[p] ? "pass" : "worker", path: p }; }
    if (/^(?![a-z][a-z0-9+.-]*:)(?:[^?#]*\/)?busy\.json(?:[?#]|$)/i.test(u)) return { kind: "busy" }; /* r2: the app has no busy.json; demo rides never check Matthew's calendar */
    return { kind: "pass" };
  }
  function demoWorkerAnswer(path) {
    return { ok: true, demo: true, skipped: true, sent: false, clash: false, found: false, path: path, note: "Demo account: nothing was sent, booked, or charged." };
  }
  var installed = false;
  function install() {
    if (installed || !realFetch) return;
    installed = true;
    w.fetch = function (url, opts) {
      if (!isActive()) return realFetch(url, opts);
      var r = route(url, opts);
      if (r.kind === "firebase") return Promise.resolve(respond(fbOp(r.method, r.path, r.body, Date.now())));
      if (r.kind === "worker") return Promise.resolve(respond(demoWorkerAnswer(r.path)));
      if (r.kind === "busy") return Promise.resolve(respond({ windows: [], demo: true }));
      return realFetch(url, opts);
    };
  }

  function login(email, password) {
    email = String(email || "").trim().toLowerCase();
    if (!isDemoEmail(email) || !nativeApp()) return Promise.reject(new Error("Not a demo account."));
    if (!realFetch) return Promise.reject(new Error("This phone can't reach PCS right now."));
    return realFetch(WORKER + "/rider/demo-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email, password: String(password || "") }) })
      .then(function (res) { return res.json().catch(function () { return {}; }).then(function (d) { d = d || {}; d.httpStatus = res.status; return d; }); },
        function () { throw new Error("Couldn't reach PCS. Check your connection and try again."); })
      .then(function (d) {
        if (!d.ok || d.demo !== true) throw new Error(d.httpStatus === 403 ? "Wrong email or password." : (d.error || "The demo account isn't available right now."));
        writeJson(SESSION_KEY, { demo: true, email: email, startedAt: Date.now() });
        saveDb({});
        install();
        return { demo: true, email: email, profile: d.profile || {} };
      });
  }
  function end() { try { if (ls) { ls.removeItem(SESSION_KEY); ls.removeItem(DB_KEY); } } catch (e) {} }

  if (isActive()) install(); /* app relaunch with a saved demo session */
  w.PCSDemo = { isDemoEmail: isDemoEmail, isActive: isActive, login: login, end: end, install: install,
    /* test hooks (pure) */ _route: route, _advance: advance, _fbOp: fbOp, _T: T, DEMO_EMAILS: DEMO_EMAILS, SESSION_KEY: SESSION_KEY, DB_KEY: DB_KEY };
})(typeof window !== "undefined" ? window : this);
