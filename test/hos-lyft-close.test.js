/* v2.0m-ep (Matthew 12/18): open Lyft/Uber/PCS ride segments must close when a shift ends
   and never bridge an overnight HOS off-duty reset. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const appSrc = fs.readFileSync(path.join(__dirname, "..", "app", "app.js"), "utf8");

function extractFn(src, name) {
  const idx = src.indexOf("function " + name + "(");
  assert.ok(idx >= 0, "missing " + name);
  let i = src.indexOf("{", idx), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (depth === 0) return src.slice(idx, i + 1); }
  }
  throw new Error("unclosed " + name);
}

const hosDutyCode = extractFn(appSrc, "hosDutyFromRecords") + "\n" + extractFn(appSrc, "hosMerge");
const sandbox = { HOS_MIN_PIECE_MS: 2 * 60000 };
vm.runInNewContext(hosDutyCode, sandbox);

test("v2.0m-ep: Dec 17-18 stuck overnight Lyft segment is clamped to closed shift end so 10h reset works", () => {
  const thu509pm = 1797548994876;
  const thu619pm = 1797553170256;
  const thu929pm = 1797564541392;
  const thu935pm = 1797564924067;
  const fri732am = 1797600745913;
  const fri733am = 1797600837728;
  const fri814am = 1797603240000;

  const pcObj = {
    "1797548992483": { s: 1797548992483, e: thu619pm },
    "1797556089884": { s: 1797556089884, e: thu929pm },
    "1797600837728": { s: fri733am, e: fri814am },
  };
  const rows = [
    {
      shiftClosed: true,
      shifts: {
        "1797538442323": { shiftStartedAt: 1797538442323, shiftEndedAt: thu935pm },
      },
      rideSegments: [
        { type: "Lyft", start: thu509pm, end: fri732am, miles: 0, minutes: 863 },
      ],
    },
  ];

  const merged = sandbox.hosDutyFromRecords(pcObj, rows);
  // Last yesterday piece must end at or before thu935pm, leaving a ~10h gap before fri733am
  assert.equal(merged.length, 2);
  assert.equal(merged[0][1], thu935pm);
  assert.equal(merged[1][0], fri733am);
  const gapHours = (merged[1][0] - merged[0][1]) / 3600000;
  assert.ok(gapHours >= 9.9, "expected ~10h overnight gap, got " + gapHours);
});

test("v2.0m-ep: normal in-shift rideSegment stays untouched", () => {
  const s = 1797530217952, e = 1797531020884;
  const rows = [{
    shiftClosed: true,
    shifts: { "1797530211249": { shiftStartedAt: 1797530211249, shiftEndedAt: 1797536972169 } },
    rideSegments: [{ type: "Lyft", start: s, end: e }],
  }];
  const merged = sandbox.hosDutyFromRecords({}, rows);
  assert.deepEqual(JSON.parse(JSON.stringify(merged)), [[s, e]]);
});

test("v2.0m-ep: shift-close paths call rtTick(..., true) and rtTick caps prior-day open segments", () => {
  assert.match(appSrc, /closeOnlineSegment\(row, end > 0 \? end : now\); \}\s*catch \(e\) \{\}\n\s*try \{ rtTick\(end > 0 \? end : now, true\); \}/);
  assert.match(appSrc, /try \{ rtTick\(now, true\); \} catch \(e\) \{\} \/\* v2\.0m-ep/);
  assert.match(appSrc, /try \{ rtTick\(endNow, true\); \} catch \(e\) \{\} \/\* v2\.0m-ep/);
  assert.match(appSrc, /if \(day !== today\) \{ \/\* v2\.0m-ep/);
});
