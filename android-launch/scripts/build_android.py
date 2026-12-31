#!/usr/bin/env python3
"""Build the PCS Rides Android rider app.

  python3 android-launch/scripts/build_android.py --repo . --debug-apk --release-aab

Loads the live rider site (server.url) so the WebView origin stays
https://private-car-services.github.io, which the pcs-pay Worker allows.
Does not bundle the website and does not remove server.url.

Release signing reads PCS_UPLOAD_STORE_FILE / PASSWORD / KEY_ALIAS / KEY_PASSWORD
from the environment. The keystore must live outside the repo.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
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
    if "versionCode 1" not in gradle or 'versionName "1.0"' not in gradle:
        errs.append("versionCode/versionName must be 1 / 1.0")
    variables = (app_dir / "android" / "variables.gradle").read_text(encoding="utf-8")
    if "targetSdkVersion = 36" not in variables or "compileSdkVersion = 36" not in variables:
        errs.append("targetSdk/compileSdk must be 36")
    if errs:
        raise SystemExit("FAILED:\n  " + "\n  ".join(errs))
    print("config checks ok: live origin, application id, version 1.0 (1), targetSdk 36")


def require_signing(env: dict) -> None:
    missing = [k for k in (
        "PCS_UPLOAD_STORE_FILE",
        "PCS_UPLOAD_STORE_PASSWORD",
        "PCS_UPLOAD_KEY_ALIAS",
        "PCS_UPLOAD_KEY_PASSWORD",
    ) if not env.get(k)]
    if missing:
        raise SystemExit("release signing needs environment variables: " + ", ".join(missing))
    store = Path(env["PCS_UPLOAD_STORE_FILE"])
    if not store.is_file():
        raise SystemExit("keystore not found: %s" % store)
    repo_root = Path(__file__).resolve().parents[2]
    try:
        store.resolve().relative_to(repo_root)
    except ValueError:
        return
    raise SystemExit("refusing to sign with a keystore inside the repo: %s" % store)


def copy_artifact(src: Path, dest_dir: Path | None) -> Path:
    if dest_dir is None:
        return src
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / src.name
    shutil.copy2(src, dest)
    print("copied", dest)
    return dest


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=".")
    ap.add_argument("--debug-apk", action="store_true")
    ap.add_argument("--release-aab", action="store_true")
    ap.add_argument("--out", default="", help="optional directory to copy built artifacts into")
    ap.add_argument("--skip-npm", action="store_true")
    args = ap.parse_args()
    if not args.debug_apk and not args.release_aab:
        args.debug_apk = True
        args.release_aab = True

    repo = Path(args.repo).resolve()
    app_dir = repo / "android-launch" / "rider"
    android_dir = app_dir / "android"
    env = sdk_env()
    out = Path(args.out).resolve() if args.out else None

    if not args.skip_npm:
        run(["npm", "install"], cwd=app_dir, env=env)
    if not android_dir.is_dir():
        run(["npx", "cap", "add", "android"], cwd=app_dir, env=env)
    run(["npx", "cap", "sync", "android"], cwd=app_dir, env=env)
    write_local_properties(android_dir, env)
    check_config(app_dir)

    gradlew = android_dir / "gradlew"
    if args.debug_apk:
        run([str(gradlew), "assembleDebug"], cwd=android_dir, env=env)
        apk = android_dir / "app" / "build" / "outputs" / "apk" / "debug" / "app-debug.apk"
        if not apk.is_file():
            raise SystemExit("debug APK missing: %s" % apk)
        copy_artifact(apk, out)

    if args.release_aab:
        require_signing(env)
        run([str(gradlew), "bundleRelease"], cwd=android_dir, env=env)
        aab = android_dir / "app" / "build" / "outputs" / "bundle" / "release" / "app-release.aab"
        if not aab.is_file():
            raise SystemExit("release AAB missing: %s" % aab)
        copy_artifact(aab, out)

    print("build ok")


if __name__ == "__main__":
    main()
