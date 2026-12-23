#!/usr/bin/env python3
"""Create an App Store distribution identity + profile for PCS Rides CI.

Zero registered devices is fine: IOS_APP_STORE profiles do not include devices.
Uses ASC_KEY_ID, ASC_ISSUER_ID, APPLE_TEAM_ID, and a .p8 path. Never logs the
.p8, JWT, RSA private key, or keychain password.

  python3 apple-launch/scripts/asc_sign_setup.py setup --key-path "$KEY"
  python3 apple-launch/scripts/asc_sign_setup.py cleanup
"""
from __future__ import print_function

import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://api.appstoreconnect.apple.com"
BUNDLE_ID = "com.pcsrides.rider"
PROFILE_NAME = "PCS Rides App Store CI"
CERT_TYPE = "IOS_DISTRIBUTION"
PROFILE_TYPE = "IOS_APP_STORE"
STATE_NAME = "pcs-asc-sign-state.json"


def die(msg, code=1):
    print(msg, file=sys.stderr)
    sys.exit(code)


def runner_temp():
    return os.environ.get("RUNNER_TEMP") or os.environ.get("TMPDIR") or "/tmp"


def state_path():
    return os.path.join(runner_temp(), STATE_NAME)


def run(cmd, input_bytes=None, check=True):
    try:
        r = subprocess.run(cmd, input=input_bytes, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    except FileNotFoundError:
        if check:
            die("command not found: %s" % cmd[0])
        return subprocess.CompletedProcess(cmd, 127, b"", b"")
    if check and r.returncode != 0:
        err = (r.stderr or b"").decode("utf-8", "replace").strip()
        die("command failed (%s): %s" % (cmd[0], err or ("exit %s" % r.returncode)))
    return r


def b64url(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def der_ecdsa_to_raw(der, size=32):
    if not der or der[0] != 0x30:
        die("JWT signature was not a DER ECDSA sequence")
    idx = 2 if der[1] < 0x80 else 2 + (der[1] & 0x7F)

    def read_int(buf, i):
        if i >= len(buf) or buf[i] != 0x02:
            die("JWT signature DER integer missing")
        ln = buf[i + 1]
        i += 2
        val = buf[i:i + ln].lstrip(b"\x00")
        if len(val) > size:
            die("JWT signature integer too long")
        return val.rjust(size, b"\x00"), i + ln

    r, idx = read_int(der, idx)
    s, idx = read_int(der, idx)
    return r + s


def make_jwt(key_path, kid, issuer):
    now = int(time.time())
    header = b64url(json.dumps({"alg": "ES256", "kid": kid, "typ": "JWT"}, separators=(",", ":")).encode())
    payload = b64url(json.dumps({
        "iss": issuer,
        "iat": now,
        "exp": now + 19 * 60,
        "aud": "appstoreconnect-v1",
    }, separators=(",", ":")).encode())
    signing_input = ("%s.%s" % (header, payload)).encode("ascii")
    der = run(["openssl", "dgst", "-sha256", "-sign", key_path], input_bytes=signing_input).stdout
    return "%s.%s.%s" % (header, payload, b64url(der_ecdsa_to_raw(der)))


def api(method, path, token, body=None):
    url = path if path.startswith("http") else API + path
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Bearer " + token)
    req.add_header("Accept", "application/json")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req) as resp:
            raw = resp.read()
            return resp.status, json.loads(raw.decode("utf-8")) if raw else {}
    except urllib.error.HTTPError as e:
        err = e.read().decode("utf-8", "replace")
        die("App Store Connect %s %s failed: HTTP %s: %s" % (method, path.split("?")[0], e.code, err[:800]))
    except urllib.error.URLError as e:
        die("App Store Connect %s %s failed: %s" % (method, path.split("?")[0], e.reason))


def api_list(path, token):
    items = []
    url = path
    while url:
        _, payload = api("GET", url, token)
        items.extend(payload.get("data") or [])
        url = (payload.get("links") or {}).get("next")
    return items


def write_secret(path, data, mode=0o600):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode)
    try:
        os.write(fd, data if isinstance(data, bytes) else data.encode("utf-8"))
    finally:
        os.close(fd)
    os.chmod(path, mode)


def pem_body(pem_bytes):
    lines = []
    for line in pem_bytes.decode("ascii").splitlines():
        if line.startswith("-----"):
            continue
        if line.strip():
            lines.append(line.strip())
    return "".join(lines)


def save_state(state):
    write_secret(state_path(), json.dumps(state, indent=2) + "\n")


def load_state():
    p = state_path()
    if not os.path.isfile(p):
        return {}
    try:
        return json.load(open(p, encoding="utf-8"))
    except Exception:
        return {}


def setup(key_path):
    kid = os.environ.get("ASC_KEY_ID", "").strip()
    issuer = os.environ.get("ASC_ISSUER_ID", "").strip()
    team = os.environ.get("APPLE_TEAM_ID", "").strip()
    if not kid or not issuer or not team:
        die("Missing ASC_KEY_ID, ASC_ISSUER_ID, or APPLE_TEAM_ID")
    if not key_path or not os.path.isfile(key_path):
        die("App Store Connect .p8 key file is missing")
    os.chmod(key_path, 0o600)

    tmp = runner_temp()
    rsa_key = os.path.join(tmp, "pcs-dist.key")
    csr_pem = os.path.join(tmp, "pcs-dist.csr")
    cert_der = os.path.join(tmp, "pcs-dist.cer")
    cert_pem = os.path.join(tmp, "pcs-dist.pem")
    p12_path = os.path.join(tmp, "pcs-dist.p12")
    profile_raw = os.path.join(tmp, "pcs-dist.mobileprovision")
    keychain = os.path.join(tmp, "pcs-signing.keychain-db")
    p12_password = base64.urlsafe_b64encode(os.urandom(24)).decode("ascii")
    keychain_password = base64.urlsafe_b64encode(os.urandom(24)).decode("ascii")

    original_default = ""
    r = run(["security", "default-keychain", "-d", "user"], check=False)
    if r.returncode == 0:
        original_default = r.stdout.decode("utf-8", "replace").strip().strip('"')

    state = {
        "keychain": keychain,
        "original_default_keychain": original_default or os.path.expanduser("~/Library/Keychains/login.keychain-db"),
        "files": [rsa_key, csr_pem, cert_der, cert_pem, p12_path, profile_raw, key_path],
        "profile_paths": [],
    }
    save_state(state)

    token = make_jwt(key_path, kid, issuer)

    certs = api_list("/v1/certificates?filter[certificateType]=%s&limit=200" % urllib.parse.quote(CERT_TYPE), token)
    dist_certs = [c for c in certs if (c.get("attributes") or {}).get("certificateType") == CERT_TYPE]
    dist_certs.sort(key=lambda c: ((c.get("attributes") or {}).get("expirationDate") or "", c.get("id") or ""))
    if len(dist_certs) >= 2:
        oldest = dist_certs[0]
        print("Revoking oldest IOS_DISTRIBUTION certificate %s so the 3-cert cap is not hit" % oldest.get("id"))
        api("DELETE", "/v1/certificates/%s" % oldest["id"], token)

    run(["openssl", "req", "-new", "-newkey", "rsa:2048", "-nodes",
         "-keyout", rsa_key, "-out", csr_pem,
         "-subj", "/CN=PCS Rides Distribution/O=Private Car Services/C=US"])
    os.chmod(rsa_key, 0o600)
    # Apple expects csrContent as Base64 of the DER CSR (the PEM body).
    csr_b64 = pem_body(open(csr_pem, "rb").read())

    _, created = api("POST", "/v1/certificates", token, {
        "data": {
            "type": "certificates",
            "attributes": {
                "certificateType": CERT_TYPE,
                "csrContent": csr_b64,
            },
        }
    })
    cert = created.get("data") or {}
    cert_id = cert.get("id")
    cert_content = (cert.get("attributes") or {}).get("certificateContent")
    if not cert_id or not cert_content:
        die("Certificate create response was missing id or certificateContent")
    raw_cert = base64.b64decode(cert_content)
    write_secret(cert_der, raw_cert)
    conv = run(["openssl", "x509", "-inform", "DER", "-in", cert_der, "-out", cert_pem], check=False)
    if conv.returncode != 0:
        write_secret(cert_pem, raw_cert if raw_cert.startswith(b"-----BEGIN") else cert_content.encode("ascii"))
        run(["openssl", "x509", "-in", cert_pem, "-out", cert_pem])
    run(["openssl", "pkcs12", "-export", "-inkey", rsa_key, "-in", cert_pem,
         "-out", p12_path, "-passout", "pass:" + p12_password, "-name", "Apple Distribution"])
    os.chmod(p12_path, 0o600)

    if os.path.exists(keychain):
        run(["security", "delete-keychain", keychain], check=False)
    run(["security", "create-keychain", "-p", keychain_password, keychain])
    run(["security", "set-keychain-settings", "-lut", "21600", keychain])
    run(["security", "default-keychain", "-s", keychain])
    run(["security", "unlock-keychain", "-p", keychain_password, keychain])
    login = os.path.expanduser("~/Library/Keychains/login.keychain-db")
    if not os.path.exists(login):
        login = os.path.expanduser("~/Library/Keychains/login.keychain")
    run(["security", "list-keychains", "-d", "user", "-s", keychain, login])
    run(["security", "import", p12_path, "-k", keychain, "-P", p12_password,
         "-T", "/usr/bin/codesign", "-T", "/usr/bin/security", "-f", "pkcs12"])
    run(["security", "set-key-partition-list", "-S", "apple-tool:,apple:,codesign:",
         "-s", "-k", keychain_password, keychain])

    bundles = api_list("/v1/bundleIds?filter[identifier]=%s&limit=200" % urllib.parse.quote(BUNDLE_ID), token)
    bundle = next((b for b in bundles if (b.get("attributes") or {}).get("identifier") == BUNDLE_ID), None)
    if not bundle:
        die("Bundle ID %s was not found in App Store Connect" % BUNDLE_ID)

    existing = api_list("/v1/profiles?filter[name]=%s&limit=200" % urllib.parse.quote(PROFILE_NAME), token)
    for prof in existing:
        if (prof.get("attributes") or {}).get("name") == PROFILE_NAME:
            print("Deleting existing profile %s (%s)" % (PROFILE_NAME, prof.get("id")))
            api("DELETE", "/v1/profiles/%s" % prof["id"], token)

    _, profile_resp = api("POST", "/v1/profiles", token, {
        "data": {
            "type": "profiles",
            "attributes": {
                "name": PROFILE_NAME,
                "profileType": PROFILE_TYPE,
            },
            "relationships": {
                "bundleId": {"data": {"type": "bundleIds", "id": bundle["id"]}},
                "certificates": {"data": [{"type": "certificates", "id": cert_id}]},
            },
        }
    })
    profile = profile_resp.get("data") or {}
    profile_content = (profile.get("attributes") or {}).get("profileContent")
    if not profile_content:
        die("Profile create response was missing profileContent")
    write_secret(profile_raw, base64.b64decode(profile_content), 0o644)

    decoded = run(["security", "cms", "-D", "-i", profile_raw]).stdout
    uuid_proc = subprocess.run(
        ["plutil", "-extract", "UUID", "raw", "-"],
        input=decoded, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    if uuid_proc.returncode != 0:
        die("Could not read provisioning profile UUID")
    uuid = uuid_proc.stdout.decode("utf-8").strip()
    if not uuid:
        die("Provisioning profile UUID was empty")

    destinations = [
        os.path.expanduser("~/Library/MobileDevice/Provisioning Profiles"),
        os.path.expanduser("~/Library/Developer/Xcode/UserData/Provisioning Profiles"),
    ]
    installed = []
    for folder in destinations:
        os.makedirs(folder, exist_ok=True)
        dest = os.path.join(folder, uuid + ".mobileprovision")
        shutil.copyfile(profile_raw, dest)
        os.chmod(dest, 0o644)
        installed.append(dest)

    state["profile_paths"] = installed
    state["profile_uuid"] = uuid
    state["certificate_id"] = cert_id
    state["keychain_password_set"] = True
    save_state(state)

    env_path = os.path.join(tmp, "pcs-asc-sign.env")
    write_secret(env_path, "PCS_SIGN_KEYCHAIN=%s\nPCS_PROFILE_UUID=%s\n" % (keychain, uuid), 0o600)
    print("Installed App Store profile %s (%s) for %s" % (PROFILE_NAME, uuid, BUNDLE_ID))
    print("Temporary keychain ready for manual Apple Distribution signing")


def cleanup():
    state = load_state()
    keychain = state.get("keychain")
    original = state.get("original_default_keychain") or os.path.expanduser("~/Library/Keychains/login.keychain-db")
    if original:
        run(["security", "default-keychain", "-s", original], check=False)
        run(["security", "list-keychains", "-d", "user", "-s", original], check=False)
    if keychain and os.path.exists(keychain):
        run(["security", "delete-keychain", keychain], check=False)
    for path in (state.get("files") or []) + (state.get("profile_paths") or []):
        try:
            if path and os.path.isfile(path):
                os.remove(path)
        except OSError:
            pass
    extra = [
        os.path.join(runner_temp(), "pcs-asc-sign.env"),
        state_path(),
        os.path.join(runner_temp(), "AuthKey.p8"),
        os.path.join(runner_temp(), "ExportOptions.plist"),
    ]
    home_keys = os.path.expanduser("~/.appstoreconnect/private_keys")
    if os.path.isdir(home_keys):
        for name in os.listdir(home_keys):
            if name.startswith("AuthKey_") and name.endswith(".p8"):
                extra.append(os.path.join(home_keys, name))
    for path in extra:
        try:
            if os.path.isfile(path):
                os.remove(path)
        except OSError:
            pass
    print("Cleaned temporary signing keychain, certificates, profiles, and API key files")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("command", choices=["setup", "cleanup"])
    ap.add_argument("--key-path", default=os.environ.get("ASC_KEY_PATH", ""))
    a = ap.parse_args()
    if a.command == "setup":
        setup(a.key_path)
    else:
        cleanup()


if __name__ == "__main__":
    main()
