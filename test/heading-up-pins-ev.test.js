/* v2.0m-ev: Pickup / Drop-off / Stop map pins stay upright in Heading up, same as the live rider pin. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const test = require("node:test");

const R = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("v2.0m-ev: pin-float counter-rotates with --pcs-upright around the Leaflet anchor", () => {
  const css = R("app/styles.css");
  const appJs = R("app/app.js");
  assert.match(css, /\.pin-rider-live[\s\S]*?rotate\(var\(--pcs-upright/);
  assert.match(css, /\.pin-float\s*\{[\s\S]*?rotate\(var\(--pcs-upright,\s*0deg\)\)/);
  assert.match(css, /\.pin-float\s*\{[\s\S]*?transform-origin:\s*44px 44px/);
  assert.match(appJs, /function pinIcon\(label, kind\)/);
  assert.match(appJs, /html: '<div class="pin-float ' \+ kind \+ '"><span class="pin-label">' \+ esc\(label\) \+ '<\/span><span class="pin-head"><\/span><\/div>'/);
  assert.match(appJs, /iconAnchor: \[44, 44\]/);
  assert.match(appJs, /box\.style\.setProperty\("--pcs-upright", \(-curR\) \+ "deg"\)/);
  assert.match(appJs, /pinIcon\("Pickup"/);
  assert.match(appJs, /pinIcon\("Drop-off"/);
});

test("v3.0 is the rider cache-busting version; driver, God, and meter pages keep their current cache strings", () => {
  assert.equal((/^\s*var APP_VERSION = "([^"]+)"/m.exec(R("app/version.js")) || [])[1], "v3.0");
  assert.ok(R("app/driver/index.html").includes("styles.css?v=2.0m-ex"));
  assert.ok(R("app/driver/index.html").includes("version.js?v=2.0m-ex"));
  assert.ok(R("app/index.html").includes("styles.css?v=v3.0"));
  assert.ok(R("app/index.html").includes("version.js?v=v3.0"));
  assert.ok(R("app/index.html").includes("app.js?v=v3.0"));
  assert.ok(R("meter/index.html").includes("styles.css?v=2.0m-ex"));
  assert.ok(R("god/index.html").includes("version.js?v=2.0m-ex"));
});
