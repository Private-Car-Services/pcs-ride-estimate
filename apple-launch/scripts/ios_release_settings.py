#!/usr/bin/env python3
"""After `npx cap add ios` + `npx cap sync ios`: App Store release settings for PCS Rides. v2.0m-ca, STAGED.

  python3 apple-launch/scripts/ios_release_settings.py apple-launch/rider/ios/App [--build-number N]

- TARGETED_DEVICE_FAMILY = 1 (iPhone only, Matthew Nov 17) in every build configuration of the Xcode project.
- Removes the iPad orientation list from Info.plist.
- Checks Info.plist has the usage strings the app needs (location, camera + photo library for the profile picture)
  and ITSAppUsesNonExemptEncryption = NO, and that the synced capacitor.config.json has no server.url.
Exit code 1 if a check fails."""
import json, os, plistlib, re, sys

NEEDED = ["NSLocationWhenInUseUsageDescription", "NSCameraUsageDescription", "NSPhotoLibraryUsageDescription"]

def set_family(pbx_text):
    t, n = re.subn(r'TARGETED_DEVICE_FAMILY = "?[0-9,]+"?;', "TARGETED_DEVICE_FAMILY = 1;", pbx_text)
    if n == 0:  # Capacitor template without the key: add it next to every bundle id setting
        t, n = re.subn(r"(\n(\s*)PRODUCT_BUNDLE_IDENTIFIER = [^;]+;)", r"\1\n\2TARGETED_DEVICE_FAMILY = 1;", t)
    return t, n

def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__); sys.exit(2)
    ios_app = os.path.abspath(args[0])
    build = None
    if "--build-number" in args:
        build = args[args.index("--build-number") + 1]
    errs = []
    pbx = os.path.join(ios_app, "App.xcodeproj", "project.pbxproj")
    t = open(pbx, encoding="utf-8").read()
    t, n = set_family(t)
    if build:
        t = re.sub(r"CURRENT_PROJECT_VERSION = [^;]+;", "CURRENT_PROJECT_VERSION = %s;" % re.sub(r"[^0-9.]", "", build), t)
    open(pbx, "w", encoding="utf-8").write(t)
    if n == 0 or re.search(r'TARGETED_DEVICE_FAMILY = "?1,2"?;', t):
        errs.append("could not set TARGETED_DEVICE_FAMILY = 1")
    plist_p = os.path.join(ios_app, "App", "Info.plist")
    d = plistlib.load(open(plist_p, "rb"))
    d.pop("UISupportedInterfaceOrientations~ipad", None)
    plistlib.dump(d, open(plist_p, "wb"))
    for k in NEEDED:
        if not str(d.get(k, "")).strip():
            errs.append("Info.plist missing " + k)
    if d.get("ITSAppUsesNonExemptEncryption") is not False:
        errs.append("Info.plist ITSAppUsesNonExemptEncryption must be NO")
    cfg_p = os.path.join(ios_app, "App", "capacitor.config.json")
    if os.path.isfile(cfg_p):
        cfg = json.load(open(cfg_p))
        if (cfg.get("server") or {}).get("url"):
            errs.append("ios capacitor.config.json still has server.url (run bundle_rider.py before cap sync)")
    else:
        errs.append("ios/App/App/capacitor.config.json not found (run npx cap sync ios first)")
    print("TARGETED_DEVICE_FAMILY = 1 set in %d place(s)%s" % (n, "; build number " + build if build else ""))
    if errs:
        print("FAILED:\n  " + "\n  ".join(errs), file=sys.stderr); sys.exit(1)
    print("checks ok")

if __name__ == "__main__":
    main()
