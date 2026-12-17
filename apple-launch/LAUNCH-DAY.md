# Launch day (Apple approves enrollment 2Z8YT55X3H)
[M] = only Matthew (signing in, agreements, tax/banking, money, secrets). [G] = Grok Bot can do.
1. [M] Sign in to developer.apple.com; accept Program License Agreement.
2. [M] App Store Connect → Business: accept Paid/Free Apps agreement; tax (W-9) + banking only if ever charging for the app (free app: Free agreement is enough).
3. [M] Register Bundle ID com.pcsrides.rider (no Push capability in v1, r2) — or let automatic signing create it.
4. [M] Create App Store Connect API key (Admin/App Manager); hand over via Secure Form with the Team ID. (APNs key only when push is built.)
5. [G] Store keys as GitHub repo secrets + Worker secrets (never printed).
6. [M] Create app record "PCS Rides" in App Store Connect (SKU pcs-rider-1).
7. [G] Publish policies/privacy page; strip beta/temporary-login text; add in-app account deletion; bundle www; commit workflow.
8. [G] Run GitHub Actions build → IPA; with Matthew's OK, upload to TestFlight.
9. [M] Install TestFlight on iPhone, test book/track/pay (no push in v1).
10. [G] Generate final screenshots with demo account; fill listing text, privacy label, age rating drafts.
11. [M] Enter demo password in App Review Information; press "Submit for Review".
12. Driver app: not in this patch (r2); separate decision later.
