#!/usr/bin/env python3
"""Bundle the PCS rider site into the iPhone app (release build). v2.0m-ca, Nov 17 2026. STAGED: nothing is uploaded.

  python3 apple-launch/scripts/bundle_rider.py --repo . --app-dir apple-launch/rider

1. Copies the rider site from the repo into <app-dir>/www (fresh): the public rider estimator
   (index.html, styles.css, config.js, app.js) plus app/ (without the driver app, notes or busy.json),
   follow/, meter/, policies/. www/index.html is the public estimator (no login required).
2. Strips Google Analytics / gtag / Tag Manager from every copied HTML and JS file (none are in the site today; this
   keeps the App Store privacy label "no analytics" true if one is ever added to the web pages).
3. Rewrites <app-dir>/capacitor.config.json for release: removes server.url (and cleartext) so the app runs the bundled
   copy instead of loading the live website; allowNavigation stays.
4. Checks the result and writes www/BUILD-INFO.json (source commit, file list with sha256).
Exit code 1 if any check fails."""
import argparse, hashlib, json, os, re, shutil, subprocess, sys

COPY_DIRS = ["app", "follow", "meter", "policies"]
COPY_FILES = ["index.html", "styles.css", "config.js", "app.js"]
SKIP_DIRS = {os.path.join("app", "driver")}
SKIP_FILES = {os.path.join("app", "busy.json")}  # the app reads the live copy (calendar sync updates it all day)
SKIP_EXT = {".md"}
GA_PATTERNS = [
    re.compile(r"<script[^>]*src=[\"'][^\"']*(googletagmanager\.com|google-analytics\.com)[^\"']*[\"'][^>]*>\s*</script>\s*", re.I),
    re.compile(r"<script[^>]*>(?:(?!</script>).)*?\b(gtag\s*\(|dataLayer\s*=|GoogleAnalyticsObject|googletagmanager)(?:(?!</script>).)*</script>\s*", re.I | re.S),
    re.compile(r"<noscript>(?:(?!</noscript>).)*googletagmanager(?:(?!</noscript>).)*</noscript>\s*", re.I | re.S),
]
GA_LEFT = re.compile(r"googletagmanager\.com|google-analytics\.com|\bgtag\s*\(", re.I)
REQUIRED = ["index.html", "styles.css", "config.js", "app.js",
            "app/index.html", "app/app.js", "app/pcs-native.js", "app/pcs-demo.js", "app/pcs-account-delete.js",
            "app/signup/index.html", "app/policies/index.html", "policies/index.html", "follow/index.html", "meter/index.html", "app/qrcode.js"]

def strip_ga(text):
    n = 0
    for p in GA_PATTERNS:
        text, k = p.subn("", text)
        n += k
    return text, n

def copy_site(repo, www):
    copied, stripped = [], 0
    def take(rel):
        nonlocal stripped
        src, dst = os.path.join(repo, rel), os.path.join(www, rel)
        if not os.path.isfile(src):
            raise SystemExit("missing source file " + rel)
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        if rel.endswith((".html", ".js")):
            t = open(src, encoding="utf-8").read()
            t, k = strip_ga(t)
            stripped += k
            open(dst, "w", encoding="utf-8").write(t)
        else:
            shutil.copyfile(src, dst)
        copied.append(rel)
    for d in COPY_DIRS:
        for root, dirs, files in os.walk(os.path.join(repo, d)):
            relroot = os.path.relpath(root, repo)
            dirs[:] = sorted(x for x in dirs if os.path.join(relroot, x) not in SKIP_DIRS and not x.startswith("."))
            for f in sorted(files):
                rel = os.path.join(relroot, f)
                if rel in SKIP_FILES or os.path.splitext(f)[1].lower() in SKIP_EXT or f.startswith("."):
                    continue
                take(rel)
    for f in COPY_FILES:
        take(f)
    return copied, stripped

def release_config(app_dir):
    p = os.path.join(app_dir, "capacitor.config.json")
    cfg = json.load(open(p, encoding="utf-8"))
    srv = cfg.get("server") or {}
    removed = [k for k in ("url", "cleartext") if k in srv]
    for k in removed:
        srv.pop(k)
    if srv:
        cfg["server"] = srv
    else:
        cfg.pop("server", None)
    cfg["webDir"] = "www"
    json.dump(cfg, open(p, "w", encoding="utf-8"), indent=2)
    open(p, "a").write("\n")
    return cfg, removed

def check(www, cfg):
    errs = []
    for r in REQUIRED:
        if not os.path.isfile(os.path.join(www, r)):
            errs.append("missing " + r)
    if os.path.exists(os.path.join(www, "app", "driver")):
        errs.append("driver app was bundled into the rider app")
    if (cfg.get("server") or {}).get("url"):
        errs.append("capacitor.config.json still has server.url")
    for root, _, files in os.walk(www):
        for f in files:
            if f.endswith((".html", ".js")):
                t = open(os.path.join(root, f), encoding="utf-8", errors="replace").read()
                if GA_LEFT.search(t):
                    errs.append("analytics left in " + os.path.relpath(os.path.join(root, f), www))
    idx = open(os.path.join(www, "app", "index.html"), encoding="utf-8").read() if os.path.isfile(os.path.join(www, "app", "index.html")) else ""
    for s in ("pcs-native.js", "pcs-demo.js", "pcs-account-delete.js"):
        if s not in idx or idx.index(s) > idx.find("app.js?v="):
            errs.append(s + " must load before app.js in app/index.html")
    root = open(os.path.join(www, "index.html"), encoding="utf-8").read() if os.path.isfile(os.path.join(www, "index.html")) else ""
    if "Get a ride estimate" not in root:
        errs.append("www/index.html is not the public rider estimator")
    if 'location.replace("app/index.html")' in root:
        errs.append("www/index.html still redirects to the login app")
    return errs

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=".")
    ap.add_argument("--app-dir", default="apple-launch/rider")
    a = ap.parse_args()
    repo, app_dir = os.path.abspath(a.repo), os.path.abspath(a.app_dir)
    www = os.path.join(app_dir, "www")
    if os.path.isdir(www):
        shutil.rmtree(www)
    os.makedirs(www)
    copied, stripped = copy_site(repo, www)
    cfg, removed = release_config(app_dir)
    errs = check(www, cfg)
    try:
        commit = subprocess.run(["git", "-C", repo, "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    except Exception:
        commit = ""
    files = {}
    for rel in sorted(copied):
        files[rel] = hashlib.sha256(open(os.path.join(www, rel), "rb").read()).hexdigest()
    json.dump({"source_commit": commit, "files": files, "analytics_blocks_removed": stripped, "server_keys_removed": removed},
              open(os.path.join(www, "BUILD-INFO.json"), "w"), indent=1)
    print("bundled %d files into %s; analytics blocks removed: %d; server keys removed: %s" % (len(copied), os.path.relpath(www, repo), stripped, removed or "none"))
    if errs:
        print("FAILED:\n  " + "\n  ".join(errs), file=sys.stderr)
        sys.exit(1)
    print("checks ok")

if __name__ == "__main__":
    main()
