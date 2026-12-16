/* v2.0m-ei FIX 5 (Matthew 12/16, iPad Goal sheet Fuel: "Still no cursor here."): boxes filled by an on-screen number pad
   are read-only, so the app draws a blinking caret after the digits (also when empty) plus the 3px #16a34a ring, on the box the pad is filling,
   removed when the pad closes (Done). Display only: readonly / inputmode stay. jsdom for the wiring, headless Chrome for the Goal Fuel pad. Dummy data only. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const os = require("os");
const test = require("node:test");
const { JSDOM } = require("/workspace/code-audit-1216/tools/node_modules/jsdom");
const { spawn } = require("child_process");

const ROOT = path.join(__dirname, "..");
const R = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* jsdom has no layout: give every element a box so the visibility check works */
function layout(w) { w.HTMLCanvasElement.prototype.getContext = function () { return { font: "", measureText: function (t) { return { width: String(t).length * 9 } } } }; w.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 10, right: 210, top: 10, bottom: 50, width: 200, height: 40, x: 10, y: 10 }; }; }

test("pad-caret.js is loaded on the driver, rider and God pages", function () {
  ["app/index.html", "app/driver/index.html", "god/index.html"].forEach((p) => assert.ok(/<script src="[^"]*pad-caret\.js\?v=2\.0m-ei"><\/script>/.test(R(p)), p));
});

test("Goal pad marks the box it fills and clears the mark on close; number-pad boxes keep readonly / inputmode=none", function () {
  const G = R("god/goal.js");
  assert.ok(G.indexOf('el.setAttribute("data-pcs-kp-cur", "1")') >= 0);
  assert.ok(G.indexOf('x.removeAttribute("data-pcs-kp-cur")') >= 0);
  const A = R("app/app.js");
  assert.ok(/id="meter-other-tip" type="text" readonly data-pad="tip"[^>]*inputmode="none"/.test(A));
  assert.ok(/id="meter-other-amount" type="text" readonly data-pad="amount"[^>]*inputmode="none"/.test(A));
  assert.ok(/id="miles-start-odo"[^>]*readonly inputmode="none"/.test(A));
});

test("meter pad: the box the pad fills gets the ring and a drawn caret; switching tip/amount moves it", async function () {
  const dom = new JSDOM('<!DOCTYPE html><body><input id="meter-other-tip" type="text" readonly data-pad="tip" class="meter-pad-input" inputmode="none" value="">' +
    '<input id="meter-other-amount" type="text" readonly data-pad="amount" class="meter-pad-input pad-on" inputmode="none" value="45.00"><div class="meter-pad" id="meter-pad"></div></body>', { pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window; layout(w); w.eval(R("app/pad-caret.js")); await wait(250);
  const tip = w.document.getElementById("meter-other-tip"), amt = w.document.getElementById("meter-other-amount");
  assert.equal((w.pcsPadCaret.current() || {}).id, "meter-other-amount");
  assert.ok(amt.classList.contains("pcs-padcaret-on") && !tip.classList.contains("pcs-padcaret-on"));
  assert.ok(w.document.getElementById("pcs-pad-caret"), "caret drawn");
  assert.ok(/3px solid #16a34a/.test(w.document.getElementById("pcs-pad-caret-css").textContent), "green ring");
  amt.classList.remove("pad-on"); tip.classList.add("pad-on"); w.pcsPadCaret.tick();
  assert.equal(w.pcsPadCaret.current().id, "meter-other-tip");
  assert.ok(tip.classList.contains("pcs-padcaret-on") && !amt.classList.contains("pcs-padcaret-on"), "ring moved");
  assert.equal(amt.value, "45.00", "values untouched"); assert.ok(amt.readOnly && amt.getAttribute("inputmode") === "none");
  w.document.getElementById("meter-pad").remove(); w.pcsPadCaret.tick();
  assert.equal(w.pcsPadCaret.current(), null, "pad gone: no active box");
  assert.equal(w.document.querySelectorAll(".pcs-padcaret-on").length, 0, "ring removed");
  assert.equal(w.document.getElementById("pcs-pad-caret").style.display, "none", "caret hidden");
  w.close();
});

test("driver odometer pad and inspection odometer pad get the caret; page stays responsive (no observer loop)", async function () {
  const dom = new JSDOM('<!DOCTYPE html><body><input id="miles-start-odo" type="text" readonly inputmode="none" class="meter-pad-input" data-npad="milesOdoDraft" value="254000">' +
    '<div class="meter-pad num-pad" data-npad-for="miles-start-odo"></div><form><input id="dl-dvir-odo" data-odopad-in="1" inputmode="none"><div class="pcs-odopad" data-odopad="1"></div></form></body>', { pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window; layout(w); w.eval(R("app/pad-caret.js")); await wait(250);
  assert.equal(w.pcsPadCaret.current().id, "miles-start-odo");
  w.document.querySelector(".num-pad").remove(); w.pcsPadCaret.tick();
  assert.equal(w.pcsPadCaret.current().id, "dl-dvir-odo");
  const t0 = Date.now(); for (let i = 0; i < 50; i++) { w.document.body.appendChild(w.document.createElement("span")); w.pcsPadCaret.tick(); }
  assert.ok(Date.now() - t0 < 2000);
  w.close();
});

test("Goal Fuel pad in headless Chrome: caret + ring on Price (empty and typed), moves to Current odometer, gone after Done", { timeout: 90000 }, async function () {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pcs-caret-"));
  const debug = 20100 + Math.floor(Math.random() * 500);
  const page = path.join(tmp, "goal.html");
  fs.writeFileSync(page, '<!DOCTYPE html><html><head><meta charset="utf-8"><script>try{localStorage.setItem("pcs-god-keep-v1", JSON.stringify({email:"mwragge78@gmail.com"}));}catch(x){}<\/script></head><body><div id="root"></div>' +
    '<script src="file://' + path.join(ROOT, "app/pad-caret.js") + '"><\/script><script src="file://' + path.join(ROOT, "god/goal.js") + '"><\/script></body></html>');
  const chrome = spawn("google-chrome", ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--disable-extensions", "--allow-file-access-from-files", "--window-size=820,1180", "--remote-debugging-port=" + debug, "--user-data-dir=" + path.join(tmp, "c"), "about:blank"], { stdio: "ignore" });
  try {
    let ver; for (let k = 0; k < 50 && !ver; k++) { try { ver = await fetch("http://127.0.0.1:" + debug + "/json/version").then((r) => r.json()); } catch (e) { await wait(200); } }
    const ws = new WebSocket(ver.webSocketDebuggerUrl); const pending = new Map(); let seq = 0;
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const send = (method, params, sessionId) => { const id = ++seq; return new Promise((r) => { pending.set(id, r); ws.send(JSON.stringify({ id, sessionId, method, params: params || {} })); }); };
    const t = await send("Target.createTarget", { url: "about:blank" }); const a = await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true }); const sid = a.result.sessionId;
    const ev = async (expr) => { const m = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid); if (m.result && m.result.exceptionDetails) return "EXC:" + JSON.stringify(m.result.exceptionDetails).slice(0, 300); return m.result && m.result.result ? m.result.result.value : undefined; };
    const click = async (sel) => { const ok = await ev("(function(){var b=document.querySelector(" + JSON.stringify(sel) + ");if(!b)return false;b.click();return true;})()"); assert.ok(ok, "missing " + sel); await wait(350); };
    const st = async () => JSON.parse(await ev("JSON.stringify((function(){var c=document.getElementById('pcs-pad-caret'),a=window.pcsPadCaret.current();var r=a&&a.getBoundingClientRect();return {cur:a&&a.id,val:a&&a.value,ring:[].slice.call(document.querySelectorAll('.pcs-padcaret-on')).map(function(x){return x.id}),shown:!!c&&c.style.display!=='none',cx:c&&parseFloat(c.style.left),box:r&&[r.left,r.right]};})())"));
    await send("Page.navigate", { url: "file://" + page }, sid); await wait(1200);
    await ev("window.__pcsGoalOpen(); 1"); await wait(1500);
    const D = "Dummy-Goal-123";
    await ev("document.getElementById('gl-pw1').value=" + JSON.stringify(D) + ";document.getElementById('gl-pw2').value=" + JSON.stringify(D) + ";document.getElementById('gl-pin1').value='1357';document.getElementById('gl-pin2').value='1357';document.getElementById('gl-f-set').requestSubmit();1");
    await wait(5000);
    assert.ok(await ev("!!document.getElementById('gl-fuel-odo')"), "Fuel starting odometer box");
    await click("#gl-fuel-odo");
    for (const k of ["2", "5", "0", "0", "0", "0"]) await click('#gl-kp button[data-k="' + k + '"]');
    await click('#gl-kp button[data-k="done"]'); await click("#gl-fuel-seed"); await wait(1200);
    assert.ok(await ev("!!document.getElementById('gl-fuel-price')"), "Price box");
    await click("#gl-fuel-price"); await wait(400);
    let s = await st();
    assert.equal(s.cur, "gl-fuel-price"); assert.deepEqual(s.ring, ["gl-fuel-price"]); assert.ok(s.shown, "caret shown when empty");
    assert.ok(s.cx > s.box[0] && s.cx < s.box[1], "caret inside the box");
    const emptyX = s.cx;
    for (const k of ["7", "4", "6", "7"]) await click('#gl-kp button[data-k="' + k + '"]');
    await wait(300); s = await st();
    assert.equal(s.val, "74.67"); assert.ok(s.shown); assert.ok(s.cx > emptyX + 10, "caret moved right after the digits");
    assert.ok(await ev("document.getElementById('gl-fuel-price').readOnly && document.getElementById('gl-fuel-price').getAttribute('inputmode')==='none'"), "readonly / inputmode unchanged");
    await click("#gl-fuel-odo"); await wait(400); s = await st();
    assert.equal(s.cur, "gl-fuel-odo"); assert.deepEqual(s.ring, ["gl-fuel-odo"], "ring moved to Current odometer");
    await click('#gl-kp button[data-k="done"]'); await wait(400); s = await st();
    assert.equal(s.cur, null); assert.deepEqual(s.ring, []); assert.ok(!s.shown, "Done removes caret and ring");
    ws.close();
  } finally { chrome.kill("SIGKILL"); }
});
