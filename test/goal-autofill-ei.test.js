/* v2.0m-ei FIX 3 (Matthew 12/16): the Goal sheet password box is a normal sign-in pair (hidden fixed username
   "Monthly Goal ledger" + autocomplete=current-password), so the saved password can fill it. A password put in the box with NO keystrokes
   (what autofill does) and submitted opens the ledger when it is the right one and is refused when it is wrong.
   DUMMY passwords only, in a throwaway headless Chrome profile on a minimal local page that loads god/goal.js. No network writes. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const os = require("os");
const test = require("node:test");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..");
const GOAL = fs.readFileSync(path.join(ROOT, "god/goal.js"), "utf8");
const DUMMY = "Dummy-Goal-123", WRONG = "Dummy-Wrong-999";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("source: username + current-password pair; the old one-time-code / readonly box is gone", function () {
  const i = GOAL.indexOf('<form id="gl-f-unlock"'); const form = GOAL.slice(i, GOAL.indexOf("</form>", i));
  assert.ok(/id="gl-user"[^>]*name="username"[^>]*autocomplete="username"[^>]*value="Monthly Goal ledger"/.test(form), "hidden username");
  assert.ok(/id="gl-pw"[^>]*name="password"[^>]*autocomplete="current-password"/.test(form), "current-password");
  assert.ok(form.indexOf("one-time-code") < 0);
  assert.ok(!/id="gl-pw"[^>]*readonly/.test(form), "password box not readonly");
});

async function chromeRun(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pcs-goal-"));
  const port = 18100 + Math.floor(Math.random() * 500), debug = 19100 + Math.floor(Math.random() * 500);
  const page = path.join(tmp, "goal.html");
  fs.writeFileSync(page, '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script src="file://' + path.join(ROOT, "god/goal.js") + '"><\/script></body></html>');
  const chrome = spawn("google-chrome", ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--disable-extensions", "--allow-file-access-from-files", "--remote-debugging-port=" + debug, "--user-data-dir=" + path.join(tmp, "c"), "about:blank"], { stdio: "ignore" });
  try {
    let ver; for (let k = 0; k < 50 && !ver; k++) { try { ver = await fetch("http://127.0.0.1:" + debug + "/json/version").then((r) => r.json()); } catch (e) { await wait(200); } }
    const ws = new WebSocket(ver.webSocketDebuggerUrl); const pending = new Map(); let seq = 0;
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const send = (method, params, sessionId) => { const id = ++seq; return new Promise((r) => { pending.set(id, r); ws.send(JSON.stringify({ id, sessionId, method, params: params || {} })); }); };
    const t = await send("Target.createTarget", { url: "about:blank" }); const a = await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true }); const sid = a.result.sessionId;
    const ev = async (expr) => { const m = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid); if (m.result && m.result.exceptionDetails) return "EXC:" + JSON.stringify(m.result.exceptionDetails).slice(0, 300); return m.result && m.result.result ? m.result.result.value : undefined; };
    const load = async () => { await send("Page.navigate", { url: "file://" + page }, sid); await wait(1500); await ev("window.__pcsGoalOpen(); 1"); await wait(1500); };
    await load();
    await fn({ ev, load, send, sid });
    ws.close();
  } finally { chrome.kill("SIGKILL"); }
}

test("autofilled (no keystrokes) dummy password unlocks; a wrong one is refused; attributes present", { timeout: 90000 }, async function () {
  await chromeRun(async ({ ev, load }) => {
    assert.ok(await ev("!!document.getElementById('gl-pw1')"), "fresh profile shows first-run setup");
    await ev("document.getElementById('gl-pw1').value=" + JSON.stringify(DUMMY) + ";document.getElementById('gl-pw2').value=" + JSON.stringify(DUMMY) + ";document.getElementById('gl-pin1').value='1357';document.getElementById('gl-pin2').value='1357';document.getElementById('gl-f-set').requestSubmit();1");
    await wait(5000);
    assert.ok(await ev("!!document.getElementById('gl-top') || /Lock/.test(document.getElementById('gl-screen').textContent)"), "ledger set up with the dummy password");
    const toPassword = async () => { await load(); if (await ev("!!document.getElementById('gl-b-usepw')")) { await ev("document.getElementById('gl-b-usepw').click();1"); await wait(800); } };
    await toPassword();
    const attrs = JSON.parse(await ev("JSON.stringify((function(){var p=document.getElementById('gl-pw'),u=document.getElementById('gl-user');return {p:p&&[p.type,p.name,p.getAttribute('autocomplete'),p.readOnly],u:u&&[u.name,u.getAttribute('autocomplete'),u.value]};})())"));
    assert.deepEqual(attrs.p, ["password", "password", "current-password", false]);
    assert.deepEqual(attrs.u, ["username", "username", "Monthly Goal ledger"]);
    /* wrong dummy, set without keystrokes */
    await ev("document.getElementById('gl-pw').value=" + JSON.stringify(WRONG) + ";document.getElementById('gl-f-unlock').requestSubmit();1");
    await wait(5000);
    assert.ok(await ev("!!document.getElementById('gl-pw')"), "wrong password: still on the password screen");
    assert.ok(!(await ev("!!document.getElementById('gl-top')")), "wrong password: ledger not opened");
    /* right dummy, set without keystrokes */
    await toPassword();
    await ev("document.getElementById('gl-pw').value=" + JSON.stringify(DUMMY) + ";document.getElementById('gl-f-unlock').requestSubmit();1");
    await wait(5000);
    assert.ok(!(await ev("!!document.getElementById('gl-pw')")), "right password: left the password screen");
    assert.ok(await ev("/Lock/.test(document.getElementById('gl-screen').textContent)"), "right password: ledger opened");
    /* right dummy with a trailing space (autofill can add one) still opens */
    await toPassword();
    await ev("document.getElementById('gl-pw').value=" + JSON.stringify(DUMMY + " ") + ";document.getElementById('gl-f-unlock').requestSubmit();1");
    await wait(6000);
    assert.ok(!(await ev("!!document.getElementById('gl-pw')")), "trailing space: ledger opened");
  });
});
