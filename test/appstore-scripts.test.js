/* v2.0m-ca App Store build scripts: bundle_rider.py (copy site, strip GA, drop server.url) and
   ios_release_settings.py (iPhone only, usage strings). Runs on temp copies; the repo is not changed. */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const test = require("node:test");

const ROOT = path.join(__dirname, "..");
const SCRIPTS = path.join(ROOT, "apple-launch", "scripts");

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), "pcs-appstore-")); }
function copyTree(src, dst) { fs.cpSync(src, dst, { recursive: true, filter: (s) => !/[\\/](\.git|node_modules|ios|android)$/.test(s) && !/[\\/]rider[\\/]www$/.test(s) }); }

test("bundle_rider.py: rider site copied, driver app left out, GA stripped, server.url removed", () => {
  const dir = tmp();
  try {
    for (const d of ["app", "follow", "meter", "policies", "apple-launch"]) copyTree(path.join(ROOT, d), path.join(dir, d));
    for (const f of ["index.html", "styles.css", "config.js", "app.js"]) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    const meter = path.join(dir, "meter", "index.html");
    const ga = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST123"></script>\n' +
      "<script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', 'G-TEST123');</script>\n";
    fs.writeFileSync(meter, fs.readFileSync(meter, "utf8").replace("</head>", ga + "</head>"));
    const r = spawnSync("python3", [path.join(dir, "apple-launch/scripts/bundle_rider.py"), "--repo", dir, "--app-dir", path.join(dir, "apple-launch/rider")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /analytics blocks removed: 2/);
    const www = path.join(dir, "apple-launch/rider/www");
    for (const f of ["index.html", "styles.css", "config.js", "app.js", "app/index.html", "app/app.js", "app/pcs-native.js", "app/pcs-demo.js", "app/pcs-account-delete.js", "app/qrcode.js", "app/policies/index.html", "policies/index.html", "app/signup/index.html", "follow/index.html", "meter/index.html", "BUILD-INFO.json"]) {
      assert.ok(fs.existsSync(path.join(www, f)), "bundled " + f);
    }
    const rootIndex = fs.readFileSync(path.join(www, "index.html"), "utf8");
    assert.ok(/Get a ride estimate/.test(rootIndex), "bundled app opens the public rider estimator");
    assert.ok(!/location\.replace\("app\/index\.html"\)/.test(rootIndex), "no redirect to the login app");
    assert.ok(!fs.existsSync(path.join(www, "app/driver")), "driver app not in the rider app");
    assert.ok(!fs.existsSync(path.join(www, "app/busy.json")));
    const m = fs.readFileSync(path.join(www, "meter/index.html"), "utf8");
    assert.ok(!/googletagmanager|gtag\(/.test(m), "GA stripped");
    assert.ok(/<\/head>/.test(m) && m.length > 500, "rest of the page kept");
    const cfg = JSON.parse(fs.readFileSync(path.join(dir, "apple-launch/rider/capacitor.config.json"), "utf8"));
    assert.ok(!cfg.server || !cfg.server.url, "server.url removed");
    assert.equal(cfg.webDir, "www");
    assert.ok(cfg.server && Array.isArray(cfg.server.allowNavigation), "allowNavigation kept");
    const info = JSON.parse(fs.readFileSync(path.join(www, "BUILD-INFO.json"), "utf8"));
    assert.deepEqual(info.server_keys_removed, ["url"]);
    assert.ok(info.files["app/app.js"].length === 64);
    // GA left behind (unknown form) fails the build
    fs.appendFileSync(path.join(dir, "app", "app.js"), "\n/* x */ var u = 'https://www.google-analytics.com/collect';\n");
    const r2 = spawnSync("python3", [path.join(dir, "apple-launch/scripts/bundle_rider.py"), "--repo", dir, "--app-dir", path.join(dir, "apple-launch/rider")], { encoding: "utf8" });
    assert.equal(r2.status, 1); assert.match(r2.stderr, /analytics left in app\/app\.js/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

const PBX = `// !$*UTF8*$!
{ objects = {
  A1 /* Debug */ = { isa = XCBuildConfiguration; buildSettings = {
      CURRENT_PROJECT_VERSION = 1;
      PRODUCT_BUNDLE_IDENTIFIER = com.pcsrides.rider;
      TARGETED_DEVICE_FAMILY = "1,2";
    }; };
  A2 /* Release */ = { isa = XCBuildConfiguration; buildSettings = {
      CURRENT_PROJECT_VERSION = 1;
      PRODUCT_BUNDLE_IDENTIFIER = com.pcsrides.rider;
      TARGETED_DEVICE_FAMILY = "1,2";
    }; };
}; }
`;
function plist(extra) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>PCS Rides</string>
<key>UISupportedInterfaceOrientations</key><array><string>UIInterfaceOrientationPortrait</string></array>
<key>UISupportedInterfaceOrientations~ipad</key><array><string>UIInterfaceOrientationPortrait</string><string>UIInterfaceOrientationLandscapeLeft</string></array>
${extra}
</dict></plist>
`;
}
const GOOD = `<key>NSLocationWhenInUseUsageDescription</key><string>Sets your pickup.</string>
<key>NSCameraUsageDescription</key><string>Profile picture.</string>
<key>NSPhotoLibraryUsageDescription</key><string>Profile picture.</string>
<key>ITSAppUsesNonExemptEncryption</key><false/>`;
function fixture(plistExtra, cfg) {
  const dir = tmp(), app = path.join(dir, "App");
  fs.mkdirSync(path.join(app, "App.xcodeproj"), { recursive: true }); fs.mkdirSync(path.join(app, "App"));
  fs.writeFileSync(path.join(app, "App.xcodeproj/project.pbxproj"), PBX);
  fs.writeFileSync(path.join(app, "App/Info.plist"), plist(plistExtra));
  fs.writeFileSync(path.join(app, "App/capacitor.config.json"), JSON.stringify(cfg || { appId: "com.pcsrides.rider", server: { allowNavigation: [] } }));
  return { dir, app };
}

test("ios_release_settings.py: iPhone only, build number, iPad orientations removed", () => {
  const { dir, app } = fixture(GOOD);
  try {
    const r = spawnSync("python3", [path.join(SCRIPTS, "ios_release_settings.py"), app, "--build-number", "42"], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const pbx = fs.readFileSync(path.join(app, "App.xcodeproj/project.pbxproj"), "utf8");
    assert.equal((pbx.match(/TARGETED_DEVICE_FAMILY = 1;/g) || []).length, 2);
    assert.ok(!/1,2/.test(pbx));
    assert.equal((pbx.match(/CURRENT_PROJECT_VERSION = 42;/g) || []).length, 2);
    const pl = fs.readFileSync(path.join(app, "App/Info.plist"), "utf8");
    assert.ok(!pl.includes("~ipad") && pl.includes("UIInterfaceOrientationPortrait"));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("ios_release_settings.py: fails on a missing usage string or a leftover server.url", () => {
  const a = fixture(GOOD.replace(/<key>NSCameraUsageDescription<\/key><string>[^<]*<\/string>/, ""));
  const b = fixture(GOOD, { server: { url: "https://private-car-services.github.io/pcs-ride-estimate/app/" } });
  try {
    const ra = spawnSync("python3", [path.join(SCRIPTS, "ios_release_settings.py"), a.app], { encoding: "utf8" });
    assert.equal(ra.status, 1); assert.match(ra.stderr, /NSCameraUsageDescription/);
    const rb = spawnSync("python3", [path.join(SCRIPTS, "ios_release_settings.py"), b.app], { encoding: "utf8" });
    assert.equal(rb.status, 1); assert.match(rb.stderr, /server\.url/);
  } finally { fs.rmSync(a.dir, { recursive: true, force: true }); fs.rmSync(b.dir, { recursive: true, force: true }); }
});

test("rider Info.plist additions declare camera + photo library (sign-up picture) and no encryption", () => {
  const x = fs.readFileSync(path.join(ROOT, "apple-launch/rider/Info.plist.additions.xml"), "utf8");
  for (const k of ["NSLocationWhenInUseUsageDescription", "NSCameraUsageDescription", "NSPhotoLibraryUsageDescription", "ITSAppUsesNonExemptEncryption"]) assert.ok(x.includes(k), k);
  assert.ok(!/NSLocationAlwaysAndWhenInUseUsageDescription/.test(x), "rider app never asks for background location");
});
