/* Rider live GPS pin sharing (Rider app + Customer tracker -> Driver map). No network, no Firebase. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const R = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const APP = R("app/app.js");
const FL = R("follow/follow-live.js");
const CSS = R("app/styles.css");

function grab(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker); assert.ok(i >= 0, "missing start: " + startMarker);
  const j = src.indexOf(endMarker, i); assert.ok(j > i, "missing end: " + endMarker);
  return src.slice(i, j + endMarker.length);
}

/* ---- Build isolated VM harness for Rider/Driver section 5 in app/app.js ---- */
function makeAppSec5(opts) {
  const sIdx = APP.indexOf("  /* ---- 5. Rider live location (from booking until pickup) + live pin on the driver map ---- */");
  const eIdx = APP.indexOf("  function riderPhotoIcon() {", sIdx);
  assert.ok(sIdx >= 0 && eIdx > sIdx);
  const sec = APP.slice(sIdx, eIdx);

  let now = opts.now || 1700000000000;
  const patches = [];
  const watches = [];
  const cleared = [];
  const mapLayers = [];
  const removedLayers = [];

  function FakeLayer(kind, args) {
    this.kind = kind;
    this.args = args;
    this.latlng = args[0];
    this.radius = args[1] && args[1].radius;
  }
  FakeLayer.prototype.addTo = function (m) { m.layers.push(this); return this; };
  FakeLayer.prototype.setLatLng = function (ll) { this.latlng = ll; return this; };
  FakeLayer.prototype.setRadius = function (r) { this.radius = r; return this; };

  const fakeMap = {
    layers: mapLayers,
    removeLayer(l) {
      removedLayers.push(l);
      const idx = mapLayers.indexOf(l);
      if (idx >= 0) mapLayers.splice(idx, 1);
    }
  };

  const state = Object.assign({
    code: "ABCD2345",
    screen: "waiting",
    rideStatus: "requested",
    name: "Don Mordas",
    riderPhoto: "",
    riderLiveLat: null,
    riderLiveLng: null,
    riderLiveAt: 0,
    riderLiveAcc: 0
  }, opts.state || {});

  const ctx = {
    ROLE: opts.role || "customer",
    state,
    liveMap: opts.withMap ? fakeMap : null,
    window: {
      L: {
        divIcon: (o) => Object.assign({ _type: "divIcon" }, o),
        marker: (ll, o) => new FakeLayer("marker", [ll, o]),
        circle: (ll, o) => new FakeLayer("circle", [ll, o])
      }
    },
    navigator: opts.noGeo ? {} : {
      geolocation: {
        watchPosition(ok, err, cfg) {
          const id = watches.length + 1;
          watches.push({ id, ok, err, cfg });
          return id;
        },
        clearWatch(id) { cleared.push(id); }
      }
    },
    Date: { now: () => now },
    Math, Number, String, isFinite,
    signedIn: () => opts.signedIn !== false,
    syncOn: () => opts.syncOn !== false,
    esc: (s) => String(s == null ? "" : s),
    safePhoto: (p) => p || "",
    riderPhotoIcon: () => ({ _type: "photoIcon" }),
    isCoord: (v) => typeof v === "number" ? isFinite(v) && v !== 0 : (v != null && v !== "" && isFinite(+v) && +v !== 0),
    haversine: (a, b) => {
      const dlat = (b.lat - a.lat) * 69;
      const dlng = (b.lng - a.lng) * 69 * Math.cos(a.lat * Math.PI / 180);
      return Math.sqrt(dlat * dlat + dlng * dlng);
    },
    patchRide: (code, body) => { patches.push({ code, body }); return Promise.resolve(); },
    nearPickupZoom: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(
    sec + "\nthis.__api = { riderSharing, syncRiderLocationShare, stopRiderShare, onRiderFix, onRiderFixErr, parseRiderLoc, noteRiderLive, riderLivePoint, syncLiveMapRiderPin, drawRiderLivePin, riderLiveIcon, getShare: () => riderShare };",
    ctx
  );
  return {
    api: ctx.__api,
    state,
    patches,
    watches,
    cleared,
    mapLayers,
    removedLayers,
    setNow: (t) => { now = t; },
    advance: (ms) => { now += ms; }
  };
}

test("Rider app: watches and writes riderLoc on active booked/requested/assigned/accepted/arrived rides and stops on started/in_progress/completed/cancelled", function () {
  const h = makeAppSec5({ role: "customer", state: { screen: "waiting", rideStatus: "requested", code: "ABCD2345" } });
  assert.equal(h.api.riderSharing(), true);
  h.api.syncRiderLocationShare();
  assert.equal(h.watches.length, 1);

  // First fix sends immediately with riderLoc: { lat, lng, acc, at }
  h.watches[0].ok({ coords: { latitude: 29.9902123, longitude: -95.3367891, accuracy: 12.4 } });
  assert.equal(h.patches.length, 1);
  assert.equal(h.patches[0].code, "ABCD2345");
  assert.deepEqual(h.patches[0].body.riderLoc, { lat: 29.990212, lng: -95.336789, acc: 12, at: 1700000000000 });
  assert.equal(h.patches[0].body.riderLat, 29.990212);

  // Throttled within 4s
  h.advance(2000);
  h.watches[0].ok({ coords: { latitude: 29.991, longitude: -95.337, accuracy: 10 } });
  assert.equal(h.patches.length, 1);

  // Sends after >= 4s and >= 5m move
  h.advance(3000);
  h.watches[0].ok({ coords: { latitude: 29.9905, longitude: -95.336789, accuracy: 9 } });
  assert.equal(h.patches.length, 2);

  // Stays active across accepted / arrived
  h.state.screen = "trip";
  h.state.rideStatus = "accepted";
  assert.equal(h.api.riderSharing(), true);
  h.state.rideStatus = "arrived";
  assert.equal(h.api.riderSharing(), true);

  // Stops and clears on in_progress / started / completed / cancelled
  for (const st of ["in_progress", "started", "completed", "cancelled"]) {
    h.state.rideStatus = st;
    assert.equal(h.api.riderSharing(), false, "should stop on " + st);
  }
  h.state.rideStatus = "started";
  h.api.syncRiderLocationShare();
  assert.deepEqual(h.cleared, [1]);
  assert.equal(h.patches.length, 3);
  assert.equal(h.patches[2].body.riderLoc, null);
  assert.equal(h.patches[2].body.riderLat, null);
});

test("Rider app: handles permission denied gracefully without breaking booking", function () {
  const h = makeAppSec5({ role: "customer", state: { screen: "waiting", rideStatus: "pending_owner", code: "WXYZ2345" } });
  h.api.syncRiderLocationShare();
  assert.equal(h.watches.length, 1);
  // Simulate PERMISSION_DENIED (code 1)
  assert.doesNotThrow(() => h.watches[0].err({ code: 1, message: "User denied Geolocation" }));
  assert.deepEqual(h.cleared, [1]);
  assert.equal(h.api.riderSharing(), false);
  // Calling sync again on same ride does not re-prompt
  h.api.syncRiderLocationShare();
  assert.equal(h.watches.length, 1);
  // New ride code can prompt again
  h.state.code = "NEWW2345";
  assert.equal(h.api.riderSharing(), true);
});

test("Driver map: renders live rider pin + accuracy circle when fresh (<10 min) and removes when stale or ride starts", function () {
  const h = makeAppSec5({ role: "driver", withMap: true, state: { screen: "trip", rideStatus: "accepted", name: "Don Mordas" } });
  // Fresh riderLoc (2 min old)
  h.api.noteRiderLive({ riderLoc: { lat: 29.9902, lng: -95.3368, acc: 18, at: 1700000000000 - 2 * 60000 } });
  assert.ok(h.api.riderLivePoint());
  assert.equal(h.mapLayers.length, 2, "marker + accuracy circle");
  assert.equal(h.mapLayers[0].kind, "marker");
  assert.equal(h.mapLayers[1].kind, "circle");
  assert.ok(h.mapLayers[0].args[1].icon.html.includes("pin-rider-live"));

  // Stale riderLoc (11 min old) -> removed
  h.api.noteRiderLive({ riderLoc: { lat: 29.9902, lng: -95.3368, acc: 18, at: 1700000000000 - 11 * 60000 } });
  assert.equal(h.api.riderLivePoint(), null);
  assert.equal(h.mapLayers.length, 0);

  // Fresh again, then ride starts -> removed
  h.api.noteRiderLive({ riderLoc: { lat: 29.9902, lng: -95.3368, acc: 15, at: 1700000000000 - 30000 } });
  assert.equal(h.mapLayers.length, 2);
  h.state.rideStatus = "started";
  h.api.syncLiveMapRiderPin();
  assert.equal(h.api.riderLivePoint(), null);
  assert.equal(h.mapLayers.length, 0);
});

test("Customer tracker (follow-live.js): watches/writes riderLoc on open, skips shared links, clears on picked_up, handles denied gracefully", function () {
  const tok = "AbCdEfGhIjKlMnOpQrStUvWxYz012345";

  // Include the full window.__pcsFollowRiderLoc line
  const endIdx = FL.indexOf("\n", FL.indexOf("window.__pcsFollowRiderLoc ="));
  const startIdx = FL.indexOf("  /* Passenger live GPS sharing");
  const code = FL.slice(startIdx, endIdx);

  let now = 1700000000000;
  const fetches = [];
  const watches = [];
  const cleared = [];
  const els = { "fl-upd": { parentNode: { insertBefore(el) { els[el.id] = el; } } } };

  const ctx = {
    S: { ended: false, d: { status: "on_way" } },
    DB: "https://pts-maps-rides-default-rtdb.firebaseio.com",
    token: tok,
    window: {},
    document: {
      createElement: () => ({ id: "", className: "", hidden: false, textContent: "", setAttribute() {} })
    },
    navigator: {
      geolocation: {
        watchPosition(ok, err, cfg) { const id = watches.length + 1; watches.push({ id, ok, err, cfg }); return id; },
        clearWatch(id) { cleared.push(id); }
      }
    },
    fetch: (url, opts) => { fetches.push({ url, opts }); return Promise.resolve({ ok: true }); },
    $: (id) => els[id] || null,
    setText: (id, t) => { if (els[id]) els[id].textContent = t; },
    num: (v) => { const n = Number(v); return isFinite(n) ? n : null; },
    hav: (a, b) => {
      const dlat = (b[0] - a[0]) * 69;
      const dlng = (b[1] - a[1]) * 69 * Math.cos(a[0] * Math.PI / 180);
      return Math.sqrt(dlat * dlat + dlng * dlng);
    },
    Date: { now: () => now },
    Math, Number, String, JSON, isFinite
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  const api = ctx.window.__pcsFollowRiderLoc;

  // Does NOT share on forwarded "Share my ride" link
  assert.equal(api.shouldShare({ status: "on_way", shared: true }), false);

  // Shares on assigned / on_way / arrived
  for (const st of ["assigned", "on_way", "arrived"]) {
    assert.equal(api.shouldShare({ status: st }), true, st);
  }
  api.sync(ctx.S.d);
  assert.equal(watches.length, 1);

  // First GPS fix writes PUT to /rides/FLWSHARE/<token>/riderLoc.json
  watches[0].ok({ coords: { latitude: 29.9905, longitude: -95.3365, accuracy: 14 } });
  assert.equal(fetches.length, 1);
  assert.equal(fetches[0].url, "https://pts-maps-rides-default-rtdb.firebaseio.com/rides/FLWSHARE/" + tok + "/riderLoc.json");
  assert.equal(fetches[0].opts.method, "PUT");
  assert.deepEqual(JSON.parse(fetches[0].opts.body), { lat: 29.9905, lng: -95.3365, acc: 14, at: 1700000000000 });
  assert.ok(els["fl-rloc"] && !els["fl-rloc"].hidden);

  // When ride is picked_up -> stops watch and clears remote riderLoc with PUT null
  ctx.S.d = { status: "picked_up" };
  api.sync(ctx.S.d);
  assert.deepEqual(cleared, [1]);
  assert.equal(fetches.length, 2);
  assert.equal(fetches[1].opts.body, "null");
  assert.equal(els["fl-rloc"].hidden, true);

  // Denied permission handled gracefully
  ctx.S.d = { status: "assigned" };
  api.sync(ctx.S.d);
  assert.equal(watches.length, 2);
  assert.doesNotThrow(() => watches[1].err({ code: 1 }));
  assert.equal(api.shouldShare({ status: "assigned" }), false);
});

test("Active folPush uses PATCH so customer tracker /riderLoc is not overwritten; done uses PUT to wipe it", function () {
  assert.ok(APP.includes('folWrite(folNodeUrl(t), done ? "PUT" : "PATCH", snap);'));
  assert.ok(APP.includes("folPullRiderLoc(c.key, t, c.status, now);"));
  assert.ok(APP.includes("drawRiderLivePin(state.boardMarkers, rloc,"));
  assert.ok(CSS.includes(".pin-rider-live") && CSS.includes(".pin-rider-dot"));
});
