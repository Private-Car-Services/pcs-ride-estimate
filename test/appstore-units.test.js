/* v2.0m-ca App Store review build: unit + source checks (native gating, demo rider, account deletion, policies, CI). */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const ROOT = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

function fakeStorage(init) {
  const m = new Map(Object.entries(init || {}));
  return {
    get length() { return m.size; },
    key: (i) => Array.from(m.keys())[i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    clear: () => m.clear(),
    _map: m
  };
}
function load(file, win) {
  const w = Object.assign({ localStorage: fakeStorage(), URL, JSON, Date, Math }, win || {});
  w.window = w;
  vm.runInNewContext(read(file), w, { filename: file });
  return w;
}

test("pcs-native: web stays unchanged, folder links become index.html, no public-site URLs", () => {
  const web = load("app/pcs-native.js", {});
  assert.equal(web.PCS_NATIVE.isNativeApp(), false);
  assert.equal(web.PCS_NATIVE.tidy({ querySelectorAll: () => { throw new Error("must not touch web DOM"); } }), 0);
  const f = web.PCS_NATIVE.fileHref;
  const base = "capacitor://localhost/app/index.html";
  assert.equal(f("policies/#privacy", base), "capacitor://localhost/app/policies/index.html#privacy");
  assert.equal(f("signup/", base), "capacitor://localhost/app/signup/index.html");
  assert.equal(f("app.js?v=1", base), "app.js?v=1");
  assert.equal(f("#terms", base), "#terms");
  assert.equal(f("https://www.pcsrides.com/", base), "https://www.pcsrides.com/");
  assert.equal(f("tel:9362617878", base), "tel:9362617878");
  assert.equal(web.PCS_NATIVE.publicUrl, undefined);
  assert.ok(!/github\.io|pcsrides\.com/i.test(read("app/pcs-native.js").replace(/\/\*[\s\S]*?\*\//g, "")), "no public-site address in code");
  const nat = load("app/pcs-native.js", { Capacitor: { isNativePlatform: () => true }, document: null });
  assert.equal(nat.PCS_NATIVE.isNativeApp(), true);
});

test("pcs-demo: reviewer login works only in the App Store app", async () => {
  let calls = 0;
  const web = load("app/pcs-demo.js", { fetch: () => { calls += 1; return Promise.reject(new Error("x")); } });
  await assert.rejects(web.PCSDemo.login("reviewer@pcsrides.com", "pw"), /Not a demo account/);
  assert.equal(calls, 0, "the website never calls /rider/demo-login");
  web.localStorage.setItem("pcs-demo-session-v1", JSON.stringify({ demo: true, email: "reviewer@pcsrides.com" }));
  assert.equal(web.PCSDemo.isActive(), false, "a demo session is never honored on the web");
  const nat = load("app/pcs-demo.js", { PCS_NATIVE: { isNativeApp: () => true } });
  nat.localStorage.setItem("pcs-demo-session-v1", JSON.stringify({ demo: true, email: "reviewer@pcsrides.com" }));
  assert.equal(nat.PCSDemo.isActive(), true);
  nat.localStorage.setItem("pcs-demo-session-v1", JSON.stringify({ demo: true, email: "someone@example.com" }));
  assert.equal(nat.PCSDemo.isActive(), false, "only the reviewer account");
});

test("pcs-demo: routing keeps demo traffic on the phone", () => {
  const w = load("app/pcs-demo.js", { fetch: () => Promise.reject(new Error("no network in unit test")) });
  const D = w.PCSDemo;
  assert.ok(D.isDemoEmail(" Reviewer@PCSrides.com "));
  assert.ok(!D.isDemoEmail("rider@example.com"));
  assert.equal(D.isActive(), false);
  const fb = D._route("https://pcs-rides-default-rtdb.firebaseio.com/rides/ABCDEFGH.json", { method: "patch", body: "{}" });
  assert.equal(fb.kind, "firebase"); assert.equal(fb.path, "/rides/ABCDEFGH.json"); assert.equal(fb.method, "PATCH");
  for (const p of ["/charge", "/pay/link", "/sms/send", "/ride/claim", "/rider/delete", "/dispatch/notify"]) {
    assert.equal(D._route("https://pcs-pay.pcsrides.workers.dev" + p, { method: "POST" }).kind, "worker", p);
  }
  for (const p of ["/places/autocomplete", "/places/geocode", "/route", "/time", "/maps/status"]) {
    assert.equal(D._route("https://pcs-pay.pcsrides.workers.dev" + p, {}).kind, "pass", p);
  }
  assert.equal(D._route("https://nominatim.openstreetmap.org/search?q=x", {}).kind, "pass");
  assert.equal(D._route("busy.json", {}).kind, "busy", "demo answers the calendar check on the phone");
  assert.equal(D._route("https://example.com/busy.json", {}).kind, "pass");
  assert.deepEqual(Array.from(D.DEMO_EMAILS), ["reviewer@pcsrides.com"]);
  assert.ok(!/password\s*[:=]\s*["'][^"']+["']/i.test(read("app/pcs-demo.js")), "no demo password in the app");
});

test("pcs-demo: local store flags every ride as a demo test ride", () => {
  const w = load("app/pcs-demo.js", {});
  const D = w.PCSDemo;
  D._fbOp("PUT", "/rides/ABCDEFGH.json", JSON.stringify({ status: "pending", requestedAt: 1000, estimateCents: 4321 }), 1000);
  const r = D._fbOp("GET", "/rides/ABCDEFGH.json", null, 1500);
  assert.equal(r.demo, true); assert.equal(r.isTest, true); assert.equal(r.cardStatus, "test_skip"); assert.equal(r.status, "pending");
  D._fbOp("PATCH", "/rides/ABCDEFGH.json", JSON.stringify({ note: "hi", cardStatus: "card_on_file" }), 1600);
  assert.equal(D._fbOp("GET", "/rides/ABCDEFGH.json", null, 1700).cardStatus, "test_skip", "a demo ride can never hold a real card status");
  const posted = D._fbOp("POST", "/REQUESTS.json", JSON.stringify({ a: 1 }), 1800);
  assert.ok(/^-demo/.test(posted.name));
  D._fbOp("DELETE", "/rides/ABCDEFGH.json", null, 1900);
  assert.equal(D._fbOp("GET", "/rides/ABCDEFGH.json", null, 2000), null);
  assert.ok(w.localStorage.getItem(D.DB_KEY), "store lives in localStorage only");
});

test("pcs-demo: simulated driver approaches, starts, completes with no charge", () => {
  const D = load("app/pcs-demo.js", {}).PCSDemo;
  const T = D._T;
  const base = () => ({ demo: true, status: "pending", requestedAt: 1000000, pickupLat: 29.99, pickupLng: -95.34, dropLat: 29.73, dropLng: -95.46, estimateCents: 5000, estimateSubCents: 4619 });
  let r = base();
  assert.equal(D._advance(r, 1000000 + T.accept - 1), false); assert.equal(r.status, "pending");
  r = base(); D._advance(r, 1000000 + T.accept + 1); assert.equal(r.status, "accepted"); assert.equal(r.driverName, "PCS Demo Driver");
  const d1 = Math.hypot(r.driverLat - 29.99, r.driverLng + 95.34);
  r = base(); D._advance(r, 1000000 + (T.accept + T.arrive) / 2);
  const d2 = Math.hypot(r.driverLat - 29.99, r.driverLng + 95.34);
  assert.ok(d2 < d1, "driver gets closer to the pickup");
  r = base(); D._advance(r, 1000000 + T.arrive + 1); assert.ok(Math.abs(r.driverLat - 29.99) < 1e-9 && r.demoArrivedAt);
  r = base(); D._advance(r, 1000000 + T.start + 1); assert.equal(r.status, "started");
  r = base(); D._advance(r, 1000000 + T.finish + 1);
  assert.equal(r.status, "completed"); assert.equal(r.paymentStatus, "test_skip"); assert.equal(r.cardStatus, "test_skip");
  assert.equal(r.fareTotal, 5000); assert.equal(r.fareSub, 4619); assert.equal(r.fareTax, 381); assert.equal(r.isTest, true);
  const real = { status: "pending", requestedAt: 1 };
  assert.equal(D._advance(real, 1 + T.finish + 1), false, "non-demo rides are never touched");
  assert.equal(real.status, "pending");
  const noGeo = { demo: true, status: "pending", requestedAt: 1 }; D._advance(noGeo, 1 + T.accept + 1);
  assert.ok(isFinite(noGeo.driverLat) && isFinite(noGeo.driverLng));
});

test("pcs-account-delete: request carries only provable ride keys; wipe scope", () => {
  const D = load("app/pcs-account-delete.js", {}).PCSAccountDelete;
  const key = "ab".repeat(24);
  const ls = fakeStorage({
    "pcs-rider-key-ABCDEFGH": key, "pcs-rider-key-abcdefgh": "nothex", "pcs-rider-key-BAD1": key,
    "pcs-rider-account": "{}", "pcs-rider-session": "{}", "pcs-follow-ABCDEFGH": "1", "pcs-demo-db-v1": "{}",
    "pcs-driver-session": "{}", "pcs-goal-v1": "{}", "pcs-hos-log": "[]"
  });
  assert.deepEqual(D.buildRequest(ls, " Me@Example.com "), { email: "me@example.com", rides: [{ rideCode: "ABCDEFGH", riderKey: key }] });
  const web = D.localKeysToRemove(ls, false).sort();
  assert.ok(web.includes("pcs-rider-account") && web.includes("pcs-follow-ABCDEFGH") && web.includes("pcs-demo-db-v1"));
  for (const k of ["pcs-driver-session", "pcs-goal-v1", "pcs-hos-log"]) assert.ok(!web.includes(k), "web delete must keep driver key " + k);
  assert.equal(D.localKeysToRemove(ls, true).length, ls.length, "native app wipes everything");
  const ss = fakeStorage({ a: "1" });
  D.wipeLocal(ls, ss, false);
  assert.ok(ls.getItem("pcs-driver-session") && !ls.getItem("pcs-rider-account") && ss.getItem("a"));
  D.wipeLocal(ls, ss, true);
  assert.equal(ls.length, 0); assert.equal(ss.length, 0);
  assert.equal(D.CONFIRM_WORD, "DELETE");
  assert.ok(/7 years/.test(D.TEXT.keeps) && /Terms/.test(D.TEXT.keeps));
  assert.ok(/request/i.test(D.TEXT.intro) && /reviews/.test(D.TEXT.intro) && /30 days/.test(D.TEXT.intro));
  const all = JSON.stringify(D.TEXT);
  assert.ok(!/permanently deletes|can't be undone|Right away, we remove|is removed within/i.test(all), "no promise of instant deletion");
});

test("pcs-account-delete: server failure deletes nothing; demo skips the server", async () => {
  const lsA = fakeStorage({ "pcs-rider-account": "{}" });
  const failing = load("app/pcs-account-delete.js", { localStorage: lsA, __pcsDeleteFetch: () => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({ ok: false }) }), __pcsRiderHooks: { email: () => "a@b.co", isDemo: () => false } });
  await assert.rejects(failing.PCSAccountDelete.run());
  assert.equal(lsA.getItem("pcs-rider-account"), "{}");
  const lsB = fakeStorage({ "pcs-rider-account": "{}", "pcs-demo-session-v1": "{}" });
  let called = 0, after = 0;
  const demo = load("app/pcs-account-delete.js", { localStorage: lsB, __pcsDeleteFetch: () => { called += 1; return Promise.reject(new Error("x")); }, __pcsRiderHooks: { email: () => "reviewer@pcsrides.com", isDemo: () => true, afterDelete: () => { after += 1; } } });
  await demo.PCSAccountDelete.run();
  assert.equal(called, 0); assert.equal(after, 1); assert.equal(lsB.getItem("pcs-rider-account"), null);
});

test("colors: no new red; Delete account and the demo banner use #0b6b3a", () => {
  const del = read("app/pcs-account-delete.js"), src = read("app/app.js");
  for (const red of ["#ffb4b4", "#b3261e"]) { assert.ok(!del.includes(red), red); assert.ok(!src.includes(red), red); }
  assert.ok(/\.pcs-del-sheet h2\{[^}]*color:#0b6b3a/.test(del) && /\.pcs-del-go\{background:#0b6b3a/.test(del));
  assert.ok(src.includes('id="demo-ride-banner" style="background:#0b6b3a;'));
  assert.ok(/id="delete-account" style="color:#0b6b3a"/.test(src));
  const base = path.join(ROOT, "..", "base-live", "app", "app.js");
  if (fs.existsSync(base)) {
    const was = (fs.readFileSync(base, "utf8").match(/#7a1f1f/g) || []).length;
    assert.equal((src.match(/#7a1f1f/g) || []).length, was, "no new #7a1f1f (existing TEST/End ride styles unchanged)");
  }
});

test("app.js: native gating, delete button, demo rides flagged and kept off driver boards", () => {
  const src = read("app/app.js");
  assert.ok(src.includes('(ROLE === "customer" && isNativeApp() ? \'<button class="btn ghost" type="button" id="delete-account"'), "Delete account only in the App Store app");
  assert.ok(src.includes('if (ROLE === "customer" && isNativeApp() && window.PCSDemo && window.PCSDemo.isDemoEmail(loginEmail))'), "reviewer login only in the App Store app");
  assert.ok(!/linkBaseSrc|publicUrl\(/.test(src), "no public-site links built in the app");
  assert.ok(src.includes('return fetch("busy.json").then(function (res) {'), "busy.json read as on live");
  assert.ok(/function isNativeApp\(\)/.test(src) && /function isDemoSession\(\)/.test(src));
  assert.ok(src.includes("Log in with the email and password of your PCS account."));
  assert.ok(src.includes("Temporary login"), "the web keeps its current login text");
  assert.ok(/betaAckNeeded[\s\S]{0,400}!isNativeApp\(\)/.test(src));
  assert.ok(src.includes('id="delete-account"'));
  assert.ok(src.includes("DEMO RIDE — no driver is sent and no card is charged"));
  assert.ok(/remote\.demo\s*=\s*true/.test(src));
  assert.ok(/__pcsRiderHooks\s*=/.test(src));
  assert.equal(read("app/version.js").match(/^\s*var APP_VERSION = "([^"]+)"/m)[1], "v2.0m-ex");
  const idx = read("app/index.html");
  const at = (s) => idx.indexOf(s);
  for (const s of ["pcs-native.js", "pcs-demo.js", "pcs-account-delete.js"]) assert.ok(at(s) > 0 && at(s) < at("app.js?v="), s + " before app.js");
});

test("policies: no teen terms, privacy matches the App Store label, deletion explained, root copy matches", () => {
  const app = read("app/policies/index.html");
  const root = read("policies/index.html");
  assert.ok(!/\bteen/i.test(app), "teen section removed");
  for (const s of ["profile picture", "precise location", "ride and purchase history", "messages", "Square", "analytics", 'id="delete-account"', "30 days", "7 years", "review every request"]) {
    assert.ok(app.toLowerCase().includes(s.toLowerCase()), "privacy section mentions " + s);
  }
  assert.ok(app.includes("November 20, 2026")); /* v2.0m-el: keeps the live date from v2.0m-ei */
  assert.ok(!/notification token/i.test(app), "no push token claim (push not in v1)");
  assert.ok(!/Right away, we remove|delete your ride history and Terms agreement records/i.test(app), "no promise of instant deletion");
  assert.ok(/agreed to these Terms/.test(app), "Terms agreement record kept");
  const norm = (t) => t.replace(/\.\.\/app\//g, "").replace(/\.\.\//g, "");
  assert.equal(norm(root).replace(/href="(\.\/)?"/g, ""), norm(app).replace(/href="(\.\/)?"/g, ""), "root /policies/ is the same page");
  const listing = read("apple-launch/LISTING.md");
  for (const s of ["Photos", "Other User Content", "Precise Location", "Purchase History"]) assert.ok(listing.includes(s), "LISTING has " + s);
  assert.ok(!/\| Device ID/.test(listing) && !/Notifications when your driver/.test(listing), "no push in the v1 label/description");
  assert.ok(/policies/.test(listing));
});

test("CI: GitHub Actions signed builds upload to TestFlight; Codemagic publishing is off; iPhone only", () => {
  const wf = read(".github/workflows/ios-build.yml");
  assert.ok(/workflow_dispatch/.test(wf) && !/\n\s*push:/.test(wf) && !/pull_request/.test(wf), "manual runs only");
  assert.ok(/runs-on:\s*macos-26/.test(wf), "iOS build uses the macos-26 runner for Xcode 26");
  assert.ok(!/runs-on:\s*macos-15/.test(wf), "macos-15 default Xcode 16.4 builds with the iOS 18.5 SDK");
  assert.ok(wf.includes("sudo xcode-select -s") && wf.includes("/Applications/Xcode_26"), "selects the highest Xcode 26 app before building");
  assert.ok(wf.includes("xcrun --sdk iphoneos --show-sdk-version"), "fails the job unless the iOS SDK is 26 or later");
  const up = wf.slice(wf.search(/TestFlight/i));
  assert.ok(/if:\s*\$\{\{\s*inputs\.signed\s*\}\}/.test(up), "upload step runs for signed builds");
  assert.ok(!/if:\s*\$\{\{\s*false\s*\}\}/.test(up), "upload step is no longer hard-disabled");
  assert.ok(wf.includes("PCS Rides App Store CI") && wf.includes("patch-pbxproj"));
  assert.ok(wf.includes("asc_sign_setup.py") && wf.includes("bundle_rider.py") && wf.includes("ios_release_settings.py"));
  const signed = wf.slice(wf.indexOf("Signed archive + App Store IPA"));
  const archiveCmd = signed.slice(signed.indexOf("xcodebuild -workspace"), signed.indexOf("python3 - <<'PY'"));
  assert.ok(!/PROVISIONING_PROFILE_SPECIFIER/.test(archiveCmd), "archive CLI does not force the profile onto CocoaPods targets");
  assert.ok(!/-allowProvisioningUpdates/.test(wf), "archive does not ask Xcode for automatic development signing");
  assert.ok(!/\$\{\{\s*secrets\.[A-Z_]+\s*\}\}[^\n]*echo/.test(wf));
  const cm = read("apple-launch/codemagic.yaml");
  assert.ok(!/^\s*publishing:/m.test(cm), "codemagic publishing block stays commented out");
  assert.ok(cm.includes("bundle_rider.py") && cm.includes("ios_release_settings.py"));
  assert.ok(/TARGETED_DEVICE_FAMILY = 1/.test(read("apple-launch/scripts/ios_release_settings.py")));
});

test("scope: rider app only, no push plugin, sign-up wording unchanged", () => {
  assert.ok(!fs.existsSync(path.join(ROOT, "apple-launch/driver")), "driver kit removed");
  assert.ok(!fs.readdirSync(path.join(ROOT, "apple-launch/assets")).some((f) => /driver/.test(f)));
  const pkg = JSON.parse(read("apple-launch/rider/package.json"));
  assert.ok(!pkg.dependencies["@capacitor/push-notifications"], "no push plugin in v1");
  const cfg = JSON.parse(read("apple-launch/rider/capacitor.config.json"));
  assert.ok(!cfg.plugins.PushNotifications);
  const signup = read("app/signup/index.html");
  assert.ok(!/data-native-text/.test(signup) && signup.includes('<p class="lede">Invitation sign-up. This phone keeps the account. Nothing is charged.</p>'));
  assert.ok(signup.includes('<script src="../pcs-native.js?v=2.0m-el"></script>'), "kept so the sign-up Privacy/Terms links open in the app");
});
