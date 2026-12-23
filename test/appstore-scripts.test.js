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

const APP_PBX = `// !$*UTF8*$!
{
	objects = {
		AAA000000000000000000001 /* App */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = AAA000000000000000000010 /* Build configuration list for PBXNativeTarget "App" */;
			name = App;
			productType = "com.apple.product-type.application";
		};
		AAA000000000000000000002 /* AppTests */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = AAA000000000000000000020 /* Build configuration list for PBXNativeTarget "AppTests" */;
			name = AppTests;
			productType = "com.apple.product-type.bundle.unit-test";
		};
		AAA000000000000000000000 /* Project object */ = {
			isa = PBXProject;
			attributes = {
				TargetAttributes = {
					AAA000000000000000000001 = {
						CreatedOnToolsVersion = 9.2;
						ProvisioningStyle = Automatic;
					};
					AAA000000000000000000002 = {
						CreatedOnToolsVersion = 9.2;
						ProvisioningStyle = Automatic;
					};
				};
			};
			buildConfigurationList = AAA000000000000000000030 /* Build configuration list for PBXProject "App" */;
			targets = (
				AAA000000000000000000001 /* App */,
				AAA000000000000000000002 /* AppTests */,
			);
		};
		AAA000000000000000000011 /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				CODE_SIGN_STYLE = Automatic;
				DEVELOPMENT_TEAM = "";
				PRODUCT_BUNDLE_IDENTIFIER = com.pcsrides.rider;
			};
			name = Debug;
		};
		AAA000000000000000000012 /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				CODE_SIGN_STYLE = Automatic;
				CODE_SIGN_IDENTITY = "iPhone Developer";
				"CODE_SIGN_IDENTITY[sdk=iphoneos*]" = "iPhone Developer";
				DEVELOPMENT_TEAM = "";
				PRODUCT_BUNDLE_IDENTIFIER = com.pcsrides.rider;
			};
			name = Release;
		};
		AAA000000000000000000021 /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = com.pcsrides.rider.tests;
			};
			name = Debug;
		};
		AAA000000000000000000022 /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = com.pcsrides.rider.tests;
			};
			name = Release;
		};
		AAA000000000000000000031 /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				ALWAYS_SEARCH_USER_PATHS = NO;
				CODE_SIGN_STYLE = Automatic;
			};
			name = Debug;
		};
		AAA000000000000000000032 /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				ALWAYS_SEARCH_USER_PATHS = NO;
				CODE_SIGN_STYLE = Automatic;
			};
			name = Release;
		};
		AAA000000000000000000010 /* Build configuration list for PBXNativeTarget "App" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				AAA000000000000000000011 /* Debug */,
				AAA000000000000000000012 /* Release */,
			);
			defaultConfigurationName = Release;
		};
		AAA000000000000000000020 /* Build configuration list for PBXNativeTarget "AppTests" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				AAA000000000000000000021 /* Debug */,
				AAA000000000000000000022 /* Release */,
			);
			defaultConfigurationName = Release;
		};
		AAA000000000000000000030 /* Build configuration list for PBXProject "App" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				AAA000000000000000000031 /* Debug */,
				AAA000000000000000000032 /* Release */,
			);
			defaultConfigurationName = Release;
		};
	};
	rootObject = AAA000000000000000000000 /* Project object */;
}
`;

function pbxObject(text, id) {
  const start = text.indexOf(id);
  assert.ok(start >= 0, "pbx object " + id);
  const brace = text.indexOf("{", start);
  let depth = 0;
  for (let i = brace; i < text.length; i++) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  assert.fail("unbalanced pbx object " + id);
}

test("asc_sign_setup.py patch-pbxproj: App target only gets manual App Store signing", () => {
  const dir = tmp();
  try {
    const appProj = path.join(dir, "App.xcodeproj");
    const podsProj = path.join(dir, "Pods.xcodeproj");
    fs.mkdirSync(appProj); fs.mkdirSync(podsProj);
    const appPbx = path.join(appProj, "project.pbxproj");
    const podsPbx = path.join(podsProj, "project.pbxproj");
    fs.writeFileSync(appPbx, APP_PBX);
    fs.writeFileSync(podsPbx, APP_PBX.replace(/App/g, "Pods"));
    const r = spawnSync("python3", [
      path.join(SCRIPTS, "asc_sign_setup.py"), "patch-pbxproj",
      "--pbxproj", appPbx, "--team", "TEAMID1234", "--profile", "PCS Rides App Store CI"
    ], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const patched = fs.readFileSync(appPbx, "utf8");
    for (const id of ["AAA000000000000000000011", "AAA000000000000000000012"]) {
      const block = pbxObject(patched, id);
      assert.match(block, /CODE_SIGN_STYLE = Manual;/);
      assert.match(block, /DEVELOPMENT_TEAM = TEAMID1234;/);
      assert.match(block, /CODE_SIGN_IDENTITY = "Apple Distribution";/);
      assert.match(block, /"CODE_SIGN_IDENTITY\[sdk=iphoneos\*\]" = "Apple Distribution";/);
      assert.match(block, /PROVISIONING_PROFILE_SPECIFIER = "PCS Rides App Store CI";/);
    }
    const release = pbxObject(patched, "AAA000000000000000000012");
    assert.ok(!/iPhone Developer/.test(release), "Release identity is Apple Distribution");
    for (const id of ["AAA000000000000000000021", "AAA000000000000000000022", "AAA000000000000000000031", "AAA000000000000000000032"]) {
      const block = pbxObject(patched, id);
      assert.ok(!/PROVISIONING_PROFILE_SPECIFIER/.test(block), id + " stays without an App Store profile");
      assert.ok(!/Apple Distribution/.test(block), id + " stays without the App identity");
    }
    assert.match(patched, /AAA000000000000000000001 = \{[\s\S]*?ProvisioningStyle = Manual;/);
    assert.match(patched, /AAA000000000000000000002 = \{[\s\S]*?ProvisioningStyle = Automatic;/);
    assert.equal(fs.readFileSync(podsPbx, "utf8"), APP_PBX.replace(/App/g, "Pods"), "Pods.xcodeproj is not patched");
    const again = spawnSync("python3", [
      path.join(SCRIPTS, "asc_sign_setup.py"), "patch-pbxproj",
      "--pbxproj", appPbx, "--team", "TEAMID1234", "--profile", "PCS Rides App Store CI"
    ], { encoding: "utf8" });
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.equal(fs.readFileSync(appPbx, "utf8"), patched, "second patch is idempotent");
    const pods = spawnSync("python3", [
      path.join(SCRIPTS, "asc_sign_setup.py"), "patch-pbxproj",
      "--pbxproj", podsPbx, "--team", "TEAMID1234", "--profile", "PCS Rides App Store CI"
    ], { encoding: "utf8" });
    assert.equal(pods.status, 1);
    assert.match(pods.stderr, /Pods\.xcodeproj/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("ios-build.yml: macos-26 runner selects Xcode 26 and requires the iOS 26 SDK", () => {
  const wf = fs.readFileSync(path.join(ROOT, ".github/workflows/ios-build.yml"), "utf8");
  assert.ok(/runs-on:\s*macos-26/.test(wf), "runner label is macos-26");
  assert.ok(!/runs-on:\s*macos-15/.test(wf), "macos-15 is no longer used");
  const checkout = wf.indexOf("actions/checkout@v4");
  const select = wf.indexOf("Select Xcode 26 and verify iOS 26 SDK");
  const setupNode = wf.indexOf("actions/setup-node@v4");
  assert.ok(checkout >= 0 && select > checkout && setupNode > select, "Xcode 26 is selected right after checkout");
  assert.ok(wf.includes("ls -d /Applications/Xcode*.app"), "prints available Xcode apps");
  assert.ok(wf.includes("/Applications/Xcode_26") && wf.includes("/Applications/Xcode.app"), "picks Xcode_26*.app or Xcode.app");
  assert.ok(wf.includes("sudo xcode-select -s"), "switches the active Xcode with xcode-select");
  assert.ok(wf.includes("xcodebuild -version"), "verifies xcodebuild is 26 or later");
  assert.ok(wf.includes("xcrun --sdk iphoneos --show-sdk-version"), "verifies the iOS SDK is 26 or later");
});

test("ios-build.yml: xcodebuild archive does not pass PROVISIONING_PROFILE_SPECIFIER globally", () => {
  const wf = fs.readFileSync(path.join(ROOT, ".github/workflows/ios-build.yml"), "utf8");
  const signed = wf.slice(wf.indexOf("Signed archive + App Store IPA"));
  const archiveCmd = signed.slice(signed.indexOf("xcodebuild -workspace"), signed.indexOf("python3 - <<'PY'"));
  assert.ok(archiveCmd.includes("xcodebuild -workspace"), "signed archive command is present");
  assert.ok(!/PROVISIONING_PROFILE_SPECIFIER/.test(archiveCmd), "profile specifier stays off the xcodebuild CLI");
  assert.ok(!/CODE_SIGN_STYLE=Manual/.test(archiveCmd), "manual style is not a global xcodebuild flag");
  assert.ok(!/CODE_SIGN_IDENTITY=/.test(archiveCmd), "distribution identity is not a global xcodebuild flag");
  assert.ok(!/DEVELOPMENT_TEAM=/.test(archiveCmd), "team id is not a global xcodebuild flag");
  assert.ok(/OTHER_CODE_SIGN_FLAGS="--keychain \$PCS_SIGN_KEYCHAIN"/.test(archiveCmd), "archive still uses the temporary keychain");
  assert.ok(wf.includes("asc_sign_setup.py patch-pbxproj"), "App target project.pbxproj is patched before archive");
  assert.ok(wf.includes("ExportOptions.plist") && wf.includes("-exportArchive"), "exportArchive + ExportOptions.plist stay in place");
  assert.ok(/provisioningProfiles/.test(wf) && /PCS Rides App Store CI/.test(wf), "export still names the App Store profile");
});
