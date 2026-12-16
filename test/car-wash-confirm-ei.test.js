/* v2.0m-ei FIX 2 (Matthew 12/16): tapping Car wash opens a yellow pop-up, white lettering, "Did you complete a car wash?"
   with Yes / No below. Yes = records the wash once (old behaviour); No = closes and changes nothing; outside tap does nothing;
   the 2nd tap of a double tap (within 0.5 s) never counts as Yes. Runs the real driver app.js in jsdom; fetch is a stub, nothing leaves this process. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const test = require("node:test");
const { JSDOM, VirtualConsole } = require("/workspace/code-audit-1216/tools/node_modules/jsdom");

const ROOT = path.join(__dirname, "..");
function boot() {
  let html = fs.readFileSync(path.join(ROOT, "app/driver/index.html"), "utf8");
  const srcs = [...html.matchAll(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g)].map((m) => m[1]);
  html = html.replace(/<script[^>]*src="[^"]+"[^>]*><\/script>/g, "");
  const dom = new JSDOM(html, { url: "https://private-car-services.github.io/pcs-ride-estimate/app/driver/", runScripts: "outside-only", pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.localStorage.setItem("pcs-driver-session", "mwragge@privatetaxiservices.net");
  w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(null), text: () => Promise.resolve("null") });
  w.scrollTo = () => {};
  for (const s of srcs) { if (/^http/.test(s)) continue; try { w.eval(fs.readFileSync(path.join(ROOT, "app/driver", s.split("?")[0]), "utf8")); } catch (e) { /* leaflet etc. not needed */ } }
  return dom;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function addWashBtn(w) {
  let b = w.document.getElementById("wash-done-btn");
  if (!b) { b = w.document.createElement("button"); b.id = "wash-done-btn"; b.textContent = "Car wash"; w.document.body.appendChild(b); }
  return b;
}
function click(w, el) { el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); }
const washState = (w) => w.localStorage.getItem("pcs-wash72") + "|" + w.localStorage.getItem("pcs-last-wash");

test("source: the wash button opens the confirm pop-up; Yes runs exactly the old action", function () {
  const APP = fs.readFileSync(path.join(ROOT, "app/app.js"), "utf8");
  const i = APP.indexOf("  function washClick(e) {"); const body = APP.slice(i, APP.indexOf("\n  }\n", i));
  assert.ok(body.indexOf("washConfirmOpen();") >= 0 && body.indexOf("washDoneNow(") < 0, "tap asks first");
  const y = APP.indexOf("  function washConfirmYes() {"); const yes = APP.slice(y, APP.indexOf("\n  }\n", y));
  assert.ok(yes.indexOf('washDoneNow("button");') >= 0);
});

test("pop-up appears with the exact question, yellow background, white text, Yes and No below", async function () {
  const dom = boot(); const w = dom.window; await wait(1500);
  click(w, addWashBtn(w));
  const m = w.document.getElementById("wash-confirm"); assert.ok(m, "pop-up opened");
  assert.equal(w.document.querySelectorAll("#wash-confirm").length, 1);
  const q = w.document.getElementById("wash-confirm-q"); assert.equal(q.textContent, "Did you complete a car wash?");
  const box = w.document.getElementById("wash-confirm-box");
  assert.equal(box.style.background, "rgb(234, 179, 8)"); assert.equal(box.style.color, "rgb(255, 255, 255)"); assert.equal(q.style.color, "rgb(255, 255, 255)");
  const yes = w.document.getElementById("wash-confirm-yes"), no = w.document.getElementById("wash-confirm-no");
  assert.equal(yes.textContent, "Yes"); assert.equal(no.textContent, "No");
  assert.ok(q.compareDocumentPosition(yes) & w.Node.DOCUMENT_POSITION_FOLLOWING, "Yes below the question");
  assert.ok(q.compareDocumentPosition(no) & w.Node.DOCUMENT_POSITION_FOLLOWING, "No below the question");
  dom.window.close();
});

test("No closes and changes nothing; an outside tap does nothing; a second tap on the button does not open a second pop-up", async function () {
  const dom = boot(); const w = dom.window; await wait(1500);
  const before = washState(w);
  const b = addWashBtn(w); click(w, b); click(w, b);
  assert.equal(w.document.querySelectorAll("#wash-confirm").length, 1);
  click(w, w.document.getElementById("wash-confirm"));
  assert.ok(w.document.getElementById("wash-confirm"), "outside tap leaves it open");
  assert.equal(washState(w), before);
  click(w, w.document.getElementById("wash-confirm-no"));
  assert.equal(w.document.getElementById("wash-confirm"), null, "No closes");
  assert.equal(washState(w), before, "No changes nothing");
  dom.window.close();
});

test("Yes within 0.5 s (double tap) is ignored; Yes after 0.5 s records the wash once and closes", async function () {
  const dom = boot(); const w = dom.window; await wait(1500);
  const before = washState(w);
  click(w, addWashBtn(w));
  click(w, w.document.getElementById("wash-confirm-yes"));
  assert.ok(w.document.getElementById("wash-confirm"), "early Yes ignored");
  assert.equal(washState(w), before, "early Yes records nothing");
  await wait(600);
  const yes = w.document.getElementById("wash-confirm-yes");
  click(w, yes); click(w, yes);
  assert.equal(w.document.getElementById("wash-confirm"), null, "closed after Yes");
  const after = washState(w); assert.notEqual(after, before, "wash recorded");
  const rec = JSON.parse(w.localStorage.getItem("pcs-wash72") || "{}");
  const keys = Object.keys(rec); assert.ok(keys.length >= 1);
  dom.window.close();
});
