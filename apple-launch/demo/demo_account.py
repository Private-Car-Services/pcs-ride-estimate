#!/usr/bin/env python3
"""App Review demo account for PCS Rides: reviewer@pcsrides.com (Matthew, Nov 17 2026). STAGED, v2.0m-ca.

There is NO Firebase or Square record for the demo account. The pcs-pay Worker (v2.0m-ca) checks the demo password
against one Worker secret, DEMO_RIDER_PASSWORD_SHA256 = sha256("pcsdemo|<email>|<password>"), and the rider app runs
every demo ride on the phone only (app/pcs-demo.js): flagged test + demo, never dispatched, never charged, with a
simulated "PCS Demo Driver" that drives to the pickup.

  python3 demo_account.py plan                         # what would be set; touches nothing
  python3 demo_account.py check --password-file F      # validates the password file; prints nothing secret
  PCS_DEMO_APPLY=1 python3 demo_account.py apply --password-file F --matthew-go
        # sets the Worker secret through the Cloudflare API (/workspace/v77-worker-deploy/common.py). ONLY after
        # Harry's pass + Matthew's go in his own words, and only after the v2.0m-ca Worker is deployed.

The password comes from Matthew's secure form (a file on the box, mode 600). It is never printed, logged, or written
anywhere else; Matthew types the same password into App Store Connect > App Review Information himself."""
import hashlib, json, os, stat, sys

EMAIL = "reviewer@pcsrides.com"
SECRET_NAME = "DEMO_RIDER_PASSWORD_SHA256"

def read_password(path):
    st = os.stat(path)
    if st.st_mode & (stat.S_IRWXG | stat.S_IRWXO):
        sys.exit("refusing: %s must be readable only by you (chmod 600)" % path)
    pw = open(path, encoding="utf-8").read().strip("\r\n")
    if len(pw) < 12:
        sys.exit("refusing: the demo password must be at least 12 characters")
    return pw

def demo_hash(email, password):
    return hashlib.sha256(("pcsdemo|" + email.strip().lower() + "|" + password).encode("utf-8")).hexdigest()

def main():
    a = sys.argv[1:]
    cmd = a[0] if a else "plan"
    if cmd == "plan":
        print("Demo rider: " + EMAIL)
        print("Worker secret to set: " + SECRET_NAME + " (sha256 of 'pcsdemo|email|password'; value never shown)")
        print("Firebase writes: none. Square writes: none. Calendar/board: none.")
        print("Needs first: Worker v2.0m-ca deployed (routes /rider/demo-login, /rider/delete; capacitor://localhost origin).")
        return
    if "--password-file" not in a:
        sys.exit("usage: demo_account.py check|apply --password-file FILE")
    pw = read_password(a[a.index("--password-file") + 1])
    h = demo_hash(EMAIL, pw)
    assert len(h) == 64
    if cmd == "check":
        print("password file ok (%d characters); hash computed, not shown" % len(pw))
        return
    if cmd == "apply":
        if os.environ.get("PCS_DEMO_APPLY") != "1" or "--matthew-go" not in a:
            sys.exit("refusing: production change. Needs PCS_DEMO_APPLY=1 and --matthew-go (Harry's pass + Matthew's go)")
        sys.path.insert(0, "/workspace/v77-worker-deploy")
        from common import API, req  # Cloudflare token stays inside common.py; never printed
        body = json.dumps({"name": SECRET_NAME, "text": h, "type": "secret_text"}).encode()
        out = req("PUT", API + "/secrets", body, "application/json")
        print("secret set: success=%s" % (out.get("success") if isinstance(out, dict) else "?"))
        return
    sys.exit("unknown command " + cmd)

if __name__ == "__main__":
    main()
