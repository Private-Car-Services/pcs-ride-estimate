/* v2.0m-ei FIX 4 (Matthew 12/16): an eye on every password box (driver, rider, God mode, Goal sheet, sign-up,
   applications). Tap shows what was typed, tap again hides it; the typed value and the focus stay. Dummy values only. jsdom, no network. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const test = require("node:test");
const { JSDOM } = require("/workspace/code-audit-1216/tools/node_modules/jsdom");

const ROOT = path.join(__dirname, "..");
const R = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const EYE = R("app/pw-eye.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("pw-eye.js is loaded on every page that has password boxes", function () {
  const pages = { "app/index.html": "pw-eye.js", "app/driver/index.html": "pw-eye.js", "god/index.html": "pw-eye.js", "app/signup/index.html": "pw-eye.js", "app/driver/signup/index.html": "pw-eye.js", "god/applications.html": "pw-eye.js" };
  Object.keys(pages).forEach((p) => assert.ok(/<script src="[^"]*pw-eye\.js\?v=2\.0m-ei"><\/script>/.test(R(p)), p));
  /* every html page in the app that contains a password box (or builds one from a loaded script) loads pw-eye */
  const htmls = [];
  (function walk(d) { fs.readdirSync(d).forEach((f) => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (f !== "node_modules") walk(p); } else if (/\.html$/.test(f)) htmls.push(p); }); })(ROOT);
  htmls.forEach((p) => { const h = fs.readFileSync(p, "utf8"); if (/type=["']password["']/.test(h)) assert.ok(/pw-eye\.js/.test(h), path.relative(ROOT, p) + " has a password box but no pw-eye.js"); });
});

function idsOfPasswordBoxes(src) {
  const out = [];
  const re = /<input[^>]*type=["']password["'][^>]*>/g;
  let m; while ((m = re.exec(src))) { const id = /id=["']([^"']+)/.exec(m[0]); out.push(id ? id[1] : "(no id)"); }
  return out;
}

test("every password box written in app.js, god.js, goal.js, sign-up and applications gets an eye, including boxes drawn later", async function () {
  const files = ["app/app.js", "god/god.js", "god/goal.js", "app/signup/index.html", "app/driver/signup/index.html", "god/applications.html"];
  const dom = new JSDOM("<!DOCTYPE html><body></body>", { pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window; w.eval(EYE);
  let total = 0;
  for (const f of files) {
    const ids = idsOfPasswordBoxes(R(f)); assert.ok(ids.length > 0, f + " has password boxes");
    for (const id of ids) {
      const inp = w.document.createElement("input"); inp.type = "password"; if (id !== "(no id)") inp.id = id + "-" + total;
      const holder = w.document.createElement("div"); holder.appendChild(inp); w.document.body.appendChild(holder); /* drawn later, after load */
      await wait(5);
      const wrap = inp.parentNode;
      assert.ok(wrap.classList.contains("pcs-eye-wrap"), f + " " + id + " wrapped");
      assert.ok(wrap.querySelector(".pcs-eye-btn"), f + " " + id + " has an eye");
      assert.equal(inp.type, "password", "starts hidden");
      total++;
    }
  }
  assert.ok(total >= 25, "checked " + total + " password boxes");
  w.close();
});

test("eye toggles hidden -> shown -> hidden, keeps the typed value, focus and cursor; does not change id / name / autocomplete", async function () {
  const dom = new JSDOM('<!DOCTYPE html><body><input id="login-pass" name="password" type="password" autocomplete="current-password"></body>', { pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window; w.eval(EYE); await wait(5);
  const inp = w.document.getElementById("login-pass");
  const btn = inp.parentNode.querySelector(".pcs-eye-btn"); assert.ok(btn);
  inp.value = "Dummy-Login-123"; inp.focus(); try { inp.setSelectionRange(4, 4); } catch (e) {}
  assert.equal(btn.getAttribute("aria-label"), "Show password");
  btn.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
  assert.equal(inp.type, "text", "shown"); assert.equal(btn.getAttribute("aria-label"), "Hide password");
  assert.equal(inp.value, "Dummy-Login-123"); assert.equal(w.document.activeElement, inp, "focus kept");
  btn.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
  assert.equal(inp.type, "password", "hidden again"); assert.equal(btn.getAttribute("aria-label"), "Show password");
  assert.equal(inp.value, "Dummy-Login-123"); assert.equal(w.document.activeElement, inp, "focus kept");
  assert.equal(inp.id, "login-pass"); assert.equal(inp.name, "password"); assert.equal(inp.getAttribute("autocomplete"), "current-password");
  assert.equal(btn.type, "button", "eye never submits the form");
  w.close();
});
