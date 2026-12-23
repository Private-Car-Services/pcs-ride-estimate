/* v2.0m-ca App Store review build, in headless Chrome:
   1. Native (Capacitor stubbed) bundled app: no Starter / Beta / "Temporary login"; demo login; demo ride with the
      simulated driver to "Ride complete" + "Test ride: no charge"; no Firebase and no charging/dispatch Worker calls;
      Delete account (type DELETE) wipes the phone and logs out.
   2. Native real rider: Delete account records a request (POST /rider/delete with only provable ride keys), then wipes the phone.
   3. Web (no Capacitor): logged-out and logged-in rider home render exactly like live bb70f5e (no Delete account button);
      the reviewer email is NOT a demo login on the web (no /rider/demo-login call).
   All network to Firebase / the Worker / geocoders is intercepted (nothing leaves the machine). Skips without google-chrome. */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const test = require("node:test");

const ROOT = path.join(__dirname, "..");
const HAS_CHROME = spawnSync("sh", ["-c", "command -v google-chrome"]).status === 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(port, docRoot) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pcs-cdp-"));
  const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", docRoot], { stdio: "ignore" });
  const chrome = spawn("google-chrome", ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--window-size=430,932",
    "--remote-debugging-port=" + (port + 100), "--user-data-dir=" + path.join(dir, "chrome"), "about:blank"], { stdio: "ignore" });
  let ver;
  for (let i = 0; i < 75 && !ver; i++) { try { ver = await fetch("http://127.0.0.1:" + (port + 100) + "/json/version").then((r) => r.json()); } catch (e) { await wait(200); } }
  if (!ver) { chrome.kill("SIGKILL"); server.kill("SIGKILL"); throw new Error("chrome did not start"); }
  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  const pending = new Map(), listeners = [];
  let seq = 0;
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method) listeners.forEach((f) => f(m)); };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params, sessionId) => { const id = ++seq; return new Promise((resolve) => { pending.set(id, resolve); ws.send(JSON.stringify({ id, sessionId, method, params: params || {} })); }); };
  const created = await send("Target.createTarget", { url: "about:blank" });
  const sid = (await send("Target.attachToTarget", { targetId: created.result.targetId, flatten: true })).result.sessionId;
  const s = (m, p) => send(m, p, sid);
  await s("Page.enable"); await s("Runtime.enable");
  await s("Emulation.setDeviceMetricsOverride", { width: 430, height: 932, deviceScaleFactor: 1, mobile: true });
  async function evaluate(expr) { const r = await s("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error("eval: " + JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result && r.result.result ? r.result.result.value : undefined; }
  async function until(expr, ms) { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 10000)) { try { v = await evaluate(expr); } catch (e) { v = null; } if (v) return v; await wait(150); } return v; }
  function close() { try { ws.close(); } catch (e) {} chrome.kill("SIGKILL"); server.kill("SIGKILL"); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
  return { s, evaluate, until, close, on: (f) => listeners.push(f) };
}

/* answer every intercepted request locally; record what the page tried to reach */
async function stubNetwork(b, extra) {
  const hits = [];
  await b.s("Fetch.enable", { patterns: ["*workers.dev*", "*firebaseio.com*", "*firebasedatabase.app*", "*github.io*", "*nominatim*", "*photon*", "*arcgis*", "*osrm*", "*squareup*", "*googleapis*", "*gstatic*"].map((u) => ({ urlPattern: u })) });
  b.on(async (m) => {
    if (m.method !== "Fetch.requestPaused") return;
    const req = m.params.request, u = req.url;
    hits.push({ method: req.method, url: u, body: req.postData || "" });
    const cors = [{ name: "Access-Control-Allow-Origin", value: "*" }, { name: "Access-Control-Allow-Methods", value: "GET, POST, PUT, PATCH, DELETE, OPTIONS" }, { name: "Access-Control-Allow-Headers", value: "Content-Type, X-Firebase-ETag, if-match" }];
    if (req.method === "OPTIONS") { await b.s("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 204, responseHeaders: cors }); return; }
    let code = 503, body = "{}";
    const x = extra && extra(req);
    if (x) { code = x[0]; body = x[1]; }
    else if (/firebaseio\.com|firebasedatabase\.app/.test(u)) { code = 200; body = "null"; }
    else if (/busy\.json/.test(u)) { code = 200; body = "[]"; }
    await b.s("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: code, responseHeaders: cors.concat([{ name: "Content-Type", value: "application/json" }]), body: Buffer.from(body).toString("base64") });
  });
  return hits;
}
const mainText = "(document.querySelector('main')||document.body).innerText";

test("native review build: demo rider books a simulated test ride, then deletes the account", { skip: !HAS_CHROME && "google-chrome not installed", timeout: 150000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pcs-appstore-native-"));
  for (const d of ["app", "follow", "meter", "policies", "apple-launch"]) fs.cpSync(path.join(ROOT, d), path.join(dir, d), { recursive: true, filter: (p) => !/[\\/]rider[\\/](www|ios)$/.test(p) });
  for (const f of ["index.html", "styles.css", "config.js", "app.js"]) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  const r = spawnSync("python3", [path.join(dir, "apple-launch/scripts/bundle_rider.py"), "--repo", dir, "--app-dir", path.join(dir, "apple-launch/rider")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const b = await launch(8871, path.join(dir, "apple-launch/rider/www"));
  try {
    let demoBody = "";
    const hits = await stubNetwork(b, (req) => {
      if (/\/rider\/demo-login$/.test(req.url)) { demoBody = req.postData || ""; return [200, JSON.stringify({ ok: true, demo: true, profile: { name: "Reviewer" } })]; }
      return null;
    });
    await b.s("Page.addScriptToEvaluateOnNewDocument", { source: "window.Capacitor={isNativePlatform:function(){return true},Plugins:{}};" });
    await b.s("Page.navigate", { url: "http://127.0.0.1:8871/index.html" });
    assert.ok(await b.until("/Get a ride estimate/.test(document.body.innerText)", 15000), "public rider estimator");
    await b.s("Page.navigate", { url: "http://127.0.0.1:8871/app/index.html" });
    assert.ok(await b.until("!!document.getElementById('login-form')", 15000), "login screen");
    const login = await b.evaluate("document.body.innerText");
    assert.ok(!/starter/i.test(login) && !(await b.evaluate("!!document.querySelector('.starter-flag')")), "no Starter label in the app");
    assert.ok(!/Temporary login/i.test(login), "no temporary-login text in the app");
    assert.ok(!/\bBeta\b/.test(login), "no Beta Mode text in the app");
    assert.ok(/Log in with the email and password of your PCS account\./.test(login));
    assert.ok(await b.evaluate("document.documentElement.classList.contains('pcs-native')"));

    await b.evaluate("document.getElementById('login-email').value='reviewer@pcsrides.com';document.getElementById('login-pass').value='review-pass-test';document.getElementById('login-form').requestSubmit();true");
    assert.ok(await b.until("!!document.getElementById('home-book')", 10000), "demo login reaches home");
    assert.deepEqual(JSON.parse(demoBody), { email: "reviewer@pcsrides.com", password: "review-pass-test" });
    assert.ok(await b.evaluate("!!document.getElementById('delete-account')"), "Delete account on home");
    assert.ok(/Hi, Reviewer/.test(await b.evaluate(mainText)));

    await b.evaluate("document.getElementById('home-book').click();true");
    assert.ok(await b.until("!!document.getElementById('ride-form')", 8000));
    assert.ok(/DEMO RIDE — NO DRIVER IS SENT AND NO CARD IS CHARGED/i.test(await b.evaluate(mainText)));
    assert.equal(await b.evaluate("getComputedStyle(document.getElementById('demo-ride-banner')).backgroundColor"), "rgb(11, 107, 58)", "demo banner is #0b6b3a, not red");
    await b.evaluate("var T=PCSDemo._T;T.accept=1500;T.arrive=5000;T.start=7000;T.finish=10000;true");
    const fill = "var f=function(i,v){var e=document.getElementById(i);if(e){e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}};" +
      "f('pickup-street','2800 N Terminal Rd');f('pickup-city','Houston');f('pickup-state','TX');f('drop-street','1001 Avenida de las Americas');f('drop-city','Houston');f('drop-state','TX');f('rider-name','App Reviewer');f('rider-phone','8325550100');true";
    for (let i = 0; i < 5; i++) { /* the geocoders are stubbed off, so the form asks to "send it anyway" first */
      if (!(await b.evaluate("!!document.getElementById('ride-form')"))) break;
      await b.evaluate(fill);
      await b.evaluate("document.getElementById('ride-form').requestSubmit();true");
      await b.until("!document.getElementById('ride-form')", 2500);
    }
    assert.ok(await b.until("/PCS Demo Driver/.test(" + mainText + ")", 15000), "simulated driver assigned");
    assert.ok(await b.until("/Ride started/.test(" + mainText + ")", 15000), "trip starts");
    assert.ok(await b.until("/Ride complete/.test(" + mainText + ")", 15000), "trip completes");
    const done = await b.until("/Test ride: no charge/.test(" + mainText + ") && " + mainText, 5000) || "";
    assert.ok(/Test ride: no charge/.test(done), "no charge: " + done.slice(0, 1500));
    const db = JSON.parse(await b.evaluate("localStorage.getItem('pcs-demo-db-v1')"));
    const rides = Object.entries(db.rides || {}).filter(([k, v]) => /^[A-HJ-NP-Z2-9]{8}$/.test(k) && v && v.status).map(([, v]) => v); /* rides/RDRHSTRY, REQUESTS, RDRTERMS are hubs */
    assert.equal(rides.length, 1);
    assert.equal(rides[0].demo, true); assert.equal(rides[0].isTest, true); assert.equal(rides[0].status, "completed"); assert.equal(rides[0].paymentStatus, "test_skip");

    const bad = hits.filter((h) => /firebaseio\.com|firebasedatabase\.app|squareup/.test(h.url) ||
      (/workers\.dev/.test(h.url) && !/\/(rider\/demo-login|places\/[a-z]+|route|time|maps\/status)(\?|$)/.test(h.url)));
    assert.deepEqual(bad.map((h) => h.method + " " + h.url), [], "demo ride never reached Firebase, Square, or a dispatch/charge endpoint");

    await b.s("Page.navigate", { url: "http://127.0.0.1:8871/app/index.html" });
    assert.ok(await b.until("!!document.getElementById('delete-account')", 10000), "still logged in after relaunch");
    await b.evaluate("document.getElementById('delete-account').click();true");
    assert.ok(await b.until("!!document.getElementById('pcs-del-word')", 5000), "confirmation sheet");
    const sheet = await b.evaluate("document.getElementById('pcs-del').innerText");
    assert.ok(/Delete your PCS account\?/.test(sheet) && /What happens/.test(sheet) && /What PCS keeps/.test(sheet) && /reviews every request/.test(sheet));
    assert.equal(await b.evaluate("getComputedStyle(document.getElementById('pcs-del-go')).backgroundColor"), "rgb(11, 107, 58)");
    assert.equal(await b.evaluate("getComputedStyle(document.getElementById('pcs-del-title')).color"), "rgb(11, 107, 58)");
    assert.ok(await b.evaluate("document.getElementById('pcs-del-go').disabled"), "button disabled until DELETE is typed");
    await b.evaluate("var w=document.getElementById('pcs-del-word');w.value='delete';w.dispatchEvent(new Event('input'));true");
    assert.equal(await b.evaluate("document.getElementById('pcs-del-go').disabled"), false);
    await b.evaluate("document.getElementById('pcs-del-go').click();true");
    assert.ok(await b.until("!!document.getElementById('pcs-del-done')", 5000), "deleted");
    assert.equal(await b.evaluate("Object.keys(localStorage).length"), 0, "phone wiped");
    assert.ok(!hits.some((h) => /\/rider\/delete/.test(h.url)), "demo delete needs no server call");
    await b.evaluate("document.getElementById('pcs-del-ok').click();true");
    assert.ok(await b.until("!!document.getElementById('login-form')", 5000), "logged out");
  } finally { b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

function bundleTo(dir) {
  for (const d of ["app", "follow", "meter", "policies", "apple-launch"]) fs.cpSync(path.join(ROOT, d), path.join(dir, d), { recursive: true, filter: (p) => !/[\\/]rider[\\/](www|ios)$/.test(p) });
  for (const f of ["index.html", "styles.css", "config.js", "app.js"]) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  const r = spawnSync("python3", [path.join(dir, "apple-launch/scripts/bundle_rider.py"), "--repo", dir, "--app-dir", path.join(dir, "apple-launch/rider")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return path.join(dir, "apple-launch/rider/www");
}
const SEED_RIDER = (key) => "localStorage.setItem('pcs-rider-account', JSON.stringify({name:'Real Rider',email:'real.rider@example.com',phone:'8325550101',agreedAt:Date.now(),policyVersion:'2026-10-07'}));" +
  "localStorage.setItem('pcs-rider-session','real.rider@example.com');localStorage.setItem('pcs-rider-key-ABCDEFGH','" + key + "');true";

test("native real rider: Delete account records a request with provable ride keys, then wipes the phone", { skip: !HAS_CHROME && "google-chrome not installed", timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pcs-appstore-native2-"));
  const www = bundleTo(dir);
  const b = await launch(8873, www);
  try {
    let delBody = null;
    const hits = await stubNetwork(b, (req) => {
      if (/\/rider\/delete$/.test(req.url)) { delBody = req.postData; return [200, JSON.stringify({ ok: true, recorded: true, id: "dtest", reviewWithinDays: 30 })]; }
      return null;
    });
    await b.s("Page.addScriptToEvaluateOnNewDocument", { source: "window.Capacitor={isNativePlatform:function(){return true},Plugins:{}};" });
    await b.s("Page.navigate", { url: "http://127.0.0.1:8873/app/index.html" });
    await b.until("!!window.PCSAccountDelete", 10000);
    const key = "c3".repeat(24);
    await b.evaluate(SEED_RIDER(key));
    await b.s("Page.reload");
    assert.ok(await b.until("!!document.getElementById('delete-account')", 10000), "Delete account in the App Store app");
    await b.evaluate("document.getElementById('delete-account').click();true");
    assert.ok(await b.until("!!document.getElementById('pcs-del-word')", 5000));
    await b.evaluate("var w=document.getElementById('pcs-del-word');w.value='DELETE';w.dispatchEvent(new Event('input'));document.getElementById('pcs-del-go').click();true");
    assert.ok(await b.until("!!document.getElementById('pcs-del-done')", 8000), "request sent");
    assert.ok(/Request sent/.test(await b.evaluate("document.getElementById('pcs-del').innerText")));
    assert.deepEqual(JSON.parse(delBody), { email: "real.rider@example.com", rides: [{ rideCode: "ABCDEFGH", riderKey: key }] });
    assert.equal(await b.evaluate("Object.keys(localStorage).length"), 0, "phone wiped after the request was recorded");
    assert.equal(hits.filter((h) => /\/rider\/delete/.test(h.url) && h.method === "POST").length, 1);
    assert.ok(!hits.some((h) => /github\.io/.test(h.url)), "the app never reaches the public site");
  } finally { b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

async function webHome(port, root, seed) {
  const b = await launch(port, root);
  try {
    const hits = await stubNetwork(b, (req) => (/\/rider\/demo-login$/.test(req.url) ? [200, JSON.stringify({ ok: true, demo: true, profile: { name: "Reviewer" } })] : null));
    await b.s("Page.navigate", { url: "http://127.0.0.1:" + port + "/app/index.html" });
    await b.until("!!document.getElementById('login-form')", 15000);
    const snap = async () => (await b.evaluate("(function(){var c=document.body.cloneNode(true);var v=c.querySelector('#pcs-app-version');if(v)v.remove();" +
      "Array.prototype.forEach.call(c.querySelectorAll('script,link,style'),function(e){e.remove()});return c.innerHTML.replace(/>\\s+</g,'><').replace(/v2\\.0m-[a-z]+/g,'VER').replace(/\\?v=[0-9a-z.-]+/g,'');})()"));
    const out = { loggedOut: await snap() };
    if (seed) {
      await b.evaluate(seed); await b.s("Page.reload");
      await b.until("document.readyState==='complete' && !!document.getElementById('log-out')", 10000);
      await wait(1200);
      out.loggedIn = await snap();
      out.hasDelete = await b.evaluate("!!document.getElementById('delete-account')");
      await b.evaluate("localStorage.clear();true"); await b.s("Page.reload");
      await b.until("!!document.getElementById('login-form')", 10000);
      await b.evaluate("document.getElementById('login-email').value='reviewer@pcsrides.com';document.getElementById('login-pass').value='review-pass-test';document.getElementById('login-form').requestSubmit();true");
      await wait(2500);
      out.reviewerHome = await b.evaluate("!!document.getElementById('home-book')");
      out.demoCalls = hits.filter((h) => /demo-login/.test(h.url)).length;
      out.demoSession = await b.evaluate("localStorage.getItem('pcs-demo-session-v1')");
    }
    return out;
  } finally { b.close(); }
}

test("web rider home looks exactly like live (no Delete account, no reviewer login)", { skip: (!HAS_CHROME && "google-chrome not installed") || (!fs.existsSync(path.join(ROOT, "..", "base-live", "app", "app.js")) && "no base-live copy next to the repo"), timeout: 150000 }, async () => {
  const seed = SEED_RIDER("c3".repeat(24));
  const live = await webHome(8874, path.join(ROOT, "..", "base-live"), seed);
  const ca = await webHome(8875, ROOT, seed);
  assert.equal(ca.loggedOut, live.loggedOut, "logged-out rider screen identical to live");
  assert.ok(/starter-flag/.test(ca.loggedOut) && /Temporary login/i.test(ca.loggedOut), "web keeps Starter and its login text");
  assert.equal(ca.hasDelete, false, "no Delete account button on the website");
  assert.equal(ca.loggedIn, live.loggedIn, "logged-in rider home identical to live");
  assert.equal(ca.demoCalls, 0, "the website never calls /rider/demo-login");
  assert.equal(ca.reviewerHome, live.reviewerHome, "reviewer email behaves on the web exactly as on live");
  assert.equal(ca.demoSession, null);
});
