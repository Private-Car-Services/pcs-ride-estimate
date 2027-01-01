/* v3.0c: pre-trip inspection prefills the opening odometer from odoNow, else last logged mileage.
   Post-trip still asks for the ending odometer (blank). Driver scripts cache-bust at ?v=3.0c. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const R = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

function loadDriverLog() {
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, contains() { return false; } }, appendChild() {}, addEventListener() {}, setAttribute() {}, getAttribute() { return ""; } });
  const box = { console, Date, Math, Intl, JSON, Promise, Number, String, Object, Array, RegExp, Error, isFinite, parseInt, parseFloat,
    setTimeout() { return 0; }, clearTimeout() {}, requestAnimationFrame() { return 0; }, addEventListener() {}, history: { pushState() {}, state: null },
    document: { getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {}, createElement: el, body: el(), head: el() } };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(R("app/driverlog.js"), box, { filename: "app/driverlog.js" });
  return box.PCSDriverLog;
}

const NOW = Date.UTC(2026, 11, 28, 18, 0);
function formHtml(kind, meta) {
  const DL = loadDriverLog();
  const day = DL.build({ now: NOW, days: 1 })[0];
  return DL.detailHtml(day, Object.assign({ now: NOW, canSign: true, dvirOf() { return null; }, vehDates() { return {}; } }, meta), kind === "post" ? "insp-post" : "insp");
}
function odoValue(html) {
  const m = /id="dl-dvir-odo"[^>]*value="([^"]*)"/.exec(html);
  assert.ok(m, "inspection odometer input");
  return m[1];
}

test("pre-trip prefills lastOdo when odoNow is null, and shows Last logged mileage", function () {
  const html = formHtml("pre", { lastOdo: 257182, odoNow: null });
  assert.equal(odoValue(html), "257182");
  assert.ok(html.indexOf('id="dl-dvir-last-odo"') >= 0);
  assert.ok(html.indexOf("Last logged mileage: 257182") >= 0);
  const lastAt = html.indexOf('id="dl-dvir-last-odo"');
  const odoAt = html.indexOf('id="dl-dvir-odo"');
  assert.ok(lastAt >= 0 && odoAt > lastAt, "Last logged mileage stays right above the odometer field");
});

test("pre-trip prefers odoNow when it is set", function () {
  const html = formHtml("pre", { lastOdo: 257182, odoNow: 257200.9 });
  assert.equal(odoValue(html), "257200");
  assert.ok(html.indexOf("Last logged mileage: 257182") >= 0);
});

test("post-trip keeps #dl-dvir-odo blank", function () {
  const html = formHtml("post", { lastOdo: 257182, odoNow: 257200 });
  assert.equal(odoValue(html), "");
  assert.ok(html.indexOf("Last logged mileage: 257182") >= 0);
});

test("driver index.html cache-busts version.js, driverlog.js, and app.js at v=3.0e", function () {
  const h = R("app/driver/index.html");
  assert.ok(h.includes("driverlog.js?v=3.0e"));
  assert.ok(h.includes("version.js?v=3.0e"));
  assert.ok(h.includes("app.js?v=3.0e"));
  assert.equal((/^\s*var APP_VERSION = "([^"]+)"/m.exec(R("app/version.js")) || [])[1], "v3.0e");
});
