const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("v2.0m-es: 2-hour hold removed so Head to pick up is open 6h before a 12:00 PM ride", () => {
  const src = fs.readFileSync(path.resolve(__dirname, "../app/app.js"), "utf8");
  assert.match(src, /function schedTooEarly\(\) \{ return false; \}/);
  assert.doesNotMatch(src, /SCHED_HEAD_EARLY_MS\s*=\s*2\s*\*\s*60\s*\*\s*60\s*\*\s*1000/);
  assert.match(src, /Total plus tax/);
  assert.match(src, /Grand total/);
});
