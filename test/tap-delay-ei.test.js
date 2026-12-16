/* v2.0m-ei FIX 1 (Matthew 12/16, 5-7 s taps): the saved hours history is parsed once and reused until the saved
   text changes; the breaks-vs-driving cut (indexed) gives exactly the old result. No network, no Firebase. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");

const APP = fs.readFileSync(path.join(__dirname, "..", "app", "app.js"), "utf8");
function grab(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker); assert.ok(i >= 0, startMarker);
  const j = src.indexOf(endMarker, i); assert.ok(j > i, endMarker);
  return src.slice(i, j + endMarker.length);
}

test("hours history: parsed once, same object reused while the saved text is unchanged, re-parsed when it changes or the driver key changes", function () {
  const memo = grab(APP, "  var hosHistMemo = ", "\n");
  const fn = grab(APP, "  function hosReadHist() {", "\n");
  let key = "pcs-hos-a-hist", parses = 0;
  const store = {};
  const ctx = { localStorage: { getItem: (k) => (store[k] == null ? null : store[k]) }, hosHistKey: () => key, JSON: { parse: (s) => { parses++; return JSON.parse(s); }, stringify: JSON.stringify } };
  vm.createContext(ctx);
  vm.runInContext(memo + "\n" + fn + "\nthis.read = hosReadHist;", ctx);
  store[key] = JSON.stringify({ segs: [[1, 2]], drv: [] });
  const a = ctx.read(); assert.equal(parses, 1);
  for (let n = 0; n < 20; n++) assert.strictEqual(ctx.read(), a, "same parsed copy reused");
  assert.equal(parses, 1, "no re-parse while unchanged");
  store[key] = JSON.stringify({ segs: [[1, 2], [3, 4]], drv: [] });
  const b = ctx.read(); assert.notStrictEqual(b, a); assert.equal(b.segs.length, 2); assert.equal(parses, 2, "re-parsed after the saved text changed");
  assert.strictEqual(ctx.read(), b); assert.equal(parses, 2);
  key = "pcs-hos-b-hist"; store[key] = store["pcs-hos-a-hist"];
  const c = ctx.read(); assert.notStrictEqual(c, b, "other driver key is not served from the first driver's copy");
  delete store[key];
  const d = ctx.read(); assert.deepEqual(JSON.parse(JSON.stringify(d)), { segs: [], drv: [] });
});

test("dvir refresh copies the shared history instead of editing it", function () {
  assert.ok(APP.indexOf("var h = Object.assign({}, hosReadHist()); h.dvir = o;") >= 0);
});

function loadSub(src) {
  const i = src.indexOf("  function hosSubtract(a, b) {"); assert.ok(i >= 0);
  const j = src.indexOf("\n  }\n", i) + 4;
  return new Function(src.slice(i, j) + "; return hosSubtract;")();
}
test("breaks-vs-driving: indexed cut equals the original result on 20,000 random cases, odd values included", function () {
  const OLD = loadSub(fs.readFileSync(path.join(__dirname, "..", "..", "base", "app", "app.js"), "utf8").length ? fs.readFileSync("/workspace/v2.0m-ei/base/app/app.js", "utf8") : "");
  const NEW = loadSub(APP);
  let seed = 3; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let t = 0; t < 20000; t++) {
    const mk = (k) => Array.from({ length: Math.floor(r() * k) }, () => { const s = Math.floor(r() * 100), e = s + Math.floor(r() * 30) - 5; return r() < 0.03 ? [String(s), e] : r() < 0.01 ? [NaN, e] : r() < 0.01 ? [s, undefined] : [s, e]; });
    const a = mk(8), b = mk(10);
    assert.equal(JSON.stringify(NEW(a, b)), JSON.stringify(OLD(a, b)), JSON.stringify([a, b]));
  }
  /* big lists: same answer */
  const big = (k) => { const o = []; let t = 0; for (let i = 0; i < k; i++) { t += Math.floor(r() * 5000); o.push([t, t + Math.floor(r() * 3000)]); t += 3000; } return o; };
  const a = big(3000), b = big(3000);
  assert.equal(JSON.stringify(NEW(a, b)), JSON.stringify(OLD(a, b)));
});

test("history pull: one pull at a time; drive/breaks/offline and days/signs read only the last 16 days; inspections stay whole", function () {
  assert.ok(APP.indexOf("if (hosPullBusy) return hosPullBusy;") >= 0);
  assert.ok(APP.indexOf("var msFrom = String(Date.now() - 16 * 86400000), dayFrom = addDaysYmd(today, -15);") >= 0);
  ["drive", "breaks", "offline"].forEach((s) => assert.ok(APP.indexOf('authFetch(since("' + s + '", msFrom))') >= 0, s));
  ["days", "signs"].forEach((s) => assert.ok(APP.indexOf('authFetch(since("' + s + '", dayFrom))') >= 0, s));
  assert.ok(/encodeURIComponent\(id\) \+ "\/dvir\.json"\)/.test(APP), "dvir still read whole");
});
