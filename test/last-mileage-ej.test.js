/* v2.0m-ej (Matthew 12/16): the "NEW SHIFT — OPENING ODOMETER" card gets one more line under its paragraph,
   "Last logged mileage: 255130", the driver's last logged odometer reading (the app's own last reading,
   lastKnownOdometer), plain integer, no comma. No reading: "Last logged mileage: —". No network, no Firebase. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const R = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const APP = R("app/app.js");

function grab(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker); assert.ok(i >= 0, startMarker);
  const j = src.indexOf(endMarker, i); assert.ok(j > i, endMarker);
  return src.slice(i, j + endMarker.length);
}
function line(last) {
  const fn = grab(APP, "  function lastLoggedMileageLine() {", "\n  }\n");
  const ctx = { lastKnownOdometer: typeof last === "function" ? last : () => last, esc: (s) => String(s) };
  vm.createContext(ctx);
  vm.runInContext(fn + "\nthis.line = lastLoggedMileageLine;", ctx);
  return ctx.line();
}
const text = (html) => html.replace(/<[^>]+>/g, "");

test("the line reads 'Last logged mileage: 255130' as a plain integer, no comma, no decimal", function () {
  assert.equal(text(line(255130)), "Last logged mileage: 255130");
  assert.equal(text(line(255081)), "Last logged mileage: 255081");
  assert.equal(text(line(255130.7)), "Last logged mileage: 255130");
  assert.equal(text(line("255130")), "Last logged mileage: 255130");
});

test("no last reading: blank dash, never a made-up number", function () {
  [null, undefined, 0, NaN, -5, ""].forEach((v) => assert.equal(text(line(v)), "Last logged mileage: \u2014", String(v)));
  assert.equal(text(line(() => { throw new Error("x"); })), "Last logged mileage: \u2014");
});

test("the number is the app's own last reading (lastKnownOdometer)", function () {
  const fn = grab(APP, "  function lastLoggedMileageLine() {", "\n  }\n");
  assert.ok(/lastKnownOdometer\(\)/.test(fn));
  assert.ok(/function lastKnownOdometer\(\) \{/.test(APP));
});

test("styled like the 'Today so far' line, placed under the paragraph, only on the New shift card", function () {
  assert.ok(/^<p class="fine" id="miles-last-logged">/.test(line(255130)));
  const card = grab(APP, "  function milesStartCard() {", "\n  }\n");
  const lede = card.indexOf("'<p class=\"lede\">' + esc(lede) + \"</p>\" +");
  const add = card.indexOf('(closed ? lastLoggedMileageLine() : "")');
  const today = card.indexOf("Today so far (before this shift)");
  assert.ok(lede >= 0 && add > lede && today > add, "paragraph, then Last logged mileage, then Today so far");
  assert.equal((APP.match(/lastLoggedMileageLine\(\)/g) || []).length, 2, "one definition, one use");
  assert.ok(card.indexOf("You logged out and closed the last shift. Enter a new opening odometer before miles count again. Miles while logged out stay personal (not counted). Today's GPS total so far stays on screen.") >= 0, "paragraph unchanged");
});

test("only the driver app renders this card (no God mode copy)", function () {
  ["god/god.js", "god/goal.js", "god/godmap.js", "app/driverlog.js", "app/vmaint.js"].forEach((p) => {
    assert.ok(R(p).indexOf("closed the last shift") < 0, p);
  });
});

test("version v2.0m-ej in version.js and the cache strings of the changed JS", function () {
  assert.ok(/APP_VERSION = "v2\.0m-ej"/.test(R("app/version.js")));
  ["app/index.html", "app/driver/index.html"].forEach((p) => { const h = R(p); assert.ok(/version\.js\?v=2\.0m-ej/.test(h) && /app\.js\?v=2\.0m-ej/.test(h), p); });
  assert.ok(/version\.js\?v=2\.0m-ej/.test(R("god/index.html")));
});
