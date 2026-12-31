#!/usr/bin/env python3
"""Build the PCS Rides Android rider app.

  python3 android-launch/scripts/build_android.py --repo . --unsigned-aab

The iOS release bundles the site and removes server.url, which makes the
WebView origin capacitor://localhost. The live pcs-pay Worker refuses that
origin, https://localhost, and requests with no Origin. This Android build
therefore keeps server.url on the live GitHub Pages site so quotes and
payments still work. The Worker is not changed.

--unsigned-aab writes an unsigned release bundle for manual upload signing.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
from pathlib import Path

LIVE_URL = "https://private-car-services.github.io/pcs-ride-estimate/"
APP_ID = "com.pcsrides.rider"
APP_NAME = "PCS Rides"


def run(cmd, cwd, env=None):
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, env=env, check=True)


def sdk_env():
    env = os.environ.copy()
    sdk = env.get("ANDROID_HOME") or env.get("ANDROID_SDK_ROOT") or "/opt/android-sdk"
    env["ANDROID_HOME"] = sdk
    env["ANDROID_SDK_ROOT"] = sdk
    java_home = env.get("JAVA_HOME") or "/usr/lib/jvm/java-21-openjdk-amd64"
    if os.path.isdir(java_home):
        env["JAVA_HOME"] = java_home
    path_bits = [
        os.path.join(sdk, "cmdline-tools", "latest", "bin"),
        os.path.join(sdk, "platform-tools"),
        os.path.join(sdk, "emulator"),
        env.get("PATH", ""),
    ]
    env["PATH"] = os.pathsep.join(path_bits)
    return env


def write_local_properties(android_dir: Path, env: dict) -> None:
    sdk = env["ANDROID_HOME"]
    (android_dir / "local.properties").write_text("sdk.dir=%s\n" % sdk.replace("\\", "/"), encoding="utf-8")


def check_config(app_dir: Path) -> None:
    cfg = json.loads((app_dir / "capacitor.config.json").read_text(encoding="utf-8"))
    errs = []
    if cfg.get("appId") != APP_ID:
        errs.append("appId must be %s" % APP_ID)
    if cfg.get("appName") != APP_NAME:
        errs.append("appName must be %s" % APP_NAME)
    url = (cfg.get("server") or {}).get("url")
    if url != LIVE_URL:
        errs.append("server.url must stay %s so the Worker sees an allowed Origin (got %r)" % (LIVE_URL, url))
    synced = app_dir / "android" / "app" / "src" / "main" / "assets" / "capacitor.config.json"
    if synced.is_file():
        synced_cfg = json.loads(synced.read_text(encoding="utf-8"))
        synced_url = (synced_cfg.get("server") or {}).get("url")
        if synced_url != LIVE_URL:
            errs.append("synced android capacitor.config.json lost server.url")
    gradle = (app_dir / "android" / "app" / "build.gradle").read_text(encoding="utf-8")
    if 'applicationId "com.pcsrides.rider"' not in gradle:
        errs.append("applicationId is not com.pcsrides.rider")
    if "versionCode 2" not in gradle or 'versionName "1.0"' not in gradle:
        errs.append("versionCode/versionName must be 2 / 1.0")
    variables = (app_dir / "android" / "variables.gradle").read_text(encoding="utf-8")
    if "targetSdkVersion = 36" not in variables or "compileSdkVersion = 36" not in variables:
        errs.append("targetSdk/compileSdk must be 36")
    manifest = (app_dir / "android" / "app" / "src" / "main" / "AndroidManifest.xml").read_text(encoding="utf-8")
    for banned in ("CAMERA", "READ_MEDIA_IMAGES", "READ_EXTERNAL_STORAGE", "POST_NOTIFICATIONS"):
        if banned in manifest:
            errs.append("manifest still declares " + banned)
    if errs:
        raise SystemExit("FAILED:\n  " + "\n  ".join(errs))
    print("config checks ok: live origin, application id, version 1.0 (2), targetSdk 36")


def copy_artifact(src: Path, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)
    print("copied", dest)
    return dest


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=".")
    ap.add_argument("--unsigned-aab", action="store_true")
    ap.add_argument("--out", default="", help="optional file path for the unsigned AAB")
    ap.add_argument("--skip-npm", action="store_true")
    args = ap.parse_args()
    if not args.unsigned_aab:
        args.unsigned_aab = True

    repo = Path(args.repo).resolve()
    app_dir = repo / "android-launch" / "rider"
    android_dir = app_dir / "android"
    env = sdk_env()
    for key in (
        "PCS_UPLOAD_STORE_FILE",
        "PCS_UPLOAD_STORE_PASSWORD",
        "PCS_UPLOAD_KEY_ALIAS",
        "PCS_UPLOAD_KEY_PASSWORD",
    ):
        env.pop(key, None)

    if not args.skip_npm:
        run(["npm", "install"], cwd=app_dir, env=env)
    if not android_dir.is_dir():
        run(["npx", "cap", "add", "android"], cwd=app_dir, env=env)
    run(["npx", "cap", "sync", "android"], cwd=app_dir, env=env)
    write_local_properties(android_dir, env)
    check_config(app_dir)

    run([str(android_dir / "gradlew"), "bundleRelease"], cwd=android_dir, env=env)
    aab = android_dir / "app" / "build" / "outputs" / "bundle" / "release" / "app-release.aab"
    if not aab.is_file():
        raise SystemExit("release AAB missing: %s" % aab)
    if args.out:
        copy_artifact(aab, Path(args.out).resolve())
    print("build ok")


if __name__ == "__main__":
    main()
