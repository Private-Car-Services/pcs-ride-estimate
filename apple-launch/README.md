# PCS iOS launch kit (prepared Oct 19, 2026 — nothing submitted to Apple)
**v2.0m-ca review-build cleanup STAGED Nov 17, 2026 (not live):** Matthew's 6:34 PM decisions — publish the privacy page (teen
section removed), demo account reviewer@pcsrides.com (never charges), iPhone only, GitHub Actions (Codemagic backup).
Build: `.github/workflows/ios-build.yml` at the repo root (manual; unsigned simulator build by default; TestFlight upload disabled).
Release bundle: `scripts/bundle_rider.py` (copies the site into rider/www, removes server.url, strips analytics), then
`scripts/ios_release_settings.py` (TARGETED_DEVICE_FAMILY = 1, Info.plist checks). Demo: `demo/DEMO-PLAN.md`.
**r2 after Harry's HOLD (Nov 17, 7:31 PM):** rider app only (the driver kit folder was removed from this patch); no push plugin in
v1 (push isn't set up); Delete account and the reviewer login exist only in the App Store app; deletion = a recorded request
that PCS reviews (nothing removed automatically); no links to the public site added in the app.
**r2 after Harry's HOLD (Nov 17, 7:31 PM):** rider app only (the driver kit folder was removed from this patch); no push plugin in
v1 (push isn't set up); Delete account and the reviewer login exist only in the App Store app; deletion = a recorded request
that PCS reviews (nothing removed automatically); no links to the public site added in the app.
Existing native work found: none (no Capacitor/TWA/iOS project in /workspace; only apple-dev/ entity PDF). Built fresh here.

## 1. Approach: Capacitor 7 wrapper, two apps
| App | Bundle ID | Name | Distribution |
|---|---|---|---|
| Rider | com.pcsrides.rider | PCS Rides | App Store |
| Driver | com.pcsrides.driver | PCS Driver | NOT in this patch (r2: driver kit removed; decide later) |
Folders: rider/ (package.json, capacitor.config.json, resources/icon.png 1024 RGB no alpha, resources/splash.png 2732, Info.plist.additions.xml).
`npx cap add ios` must run on macOS (cloud runner) — it creates ios/ there.
Teen/family/follow screens stay OFF in the native build until Harry's retest.

**Release build change before review:** capacitor.config uses `server.url` (live site) for dev speed. For App Store builds, copy the site into `www/` (bundled) and remove `server.url` — remote-only shells get rejected more often under 4.2/2.5.2. **Done (staged v2.0m-ca): scripts/bundle_rider.py.**

### Guideline 4.2 (minimum functionality) risk & what we add
Risk: "repackaged website". Mitigations:
1. LATER, not v1 (r2: the push plugin is removed from rider/package.json and capacitor.config.json until push is set up): real push notifications (APNs) — "Your driver is arriving shortly", driver assigned, ride complete; with haptic vibration (@capacitor/haptics) on arrival.
2. Native geolocation for pickup (rider) and background trip tracking (driver).
3. Native splash/icon, no browser chrome, offline "you're offline" screen, Sign in with Apple NOT required unless we add Google/Facebook login (we use email only — OK).
4. Account deletion inside the app (Guideline 5.1.1(v)) — **staged v2.0m-ca r2** (Delete account next to Log out, App Store app only; Worker /rider/delete records the request, PCS reviews and handles it within 30 days).
5. Remove the "Temporary login… until Firebase Auth keys are finished" text and Beta Mode/STARTER labels from the review build — **staged v2.0m-ca**, native build only (web keeps them).
Payments: rides are physical services → Square is allowed (3.1.3(e)); no IAP needed.

### Push plumbing plan
1. After approval: Matthew creates an APNs Auth Key (.p8) in Certificates, Identifiers & Profiles (Keys). Store it as Worker secrets APNS_KEY_P8, APNS_KEY_ID, APNS_TEAM_ID (never in repo/chat — use the Secure Form).
2. App: on login, PushNotifications.register() → token saved to Firebase /pushTokens/{uid}/{deviceId} (needs Auth rules — ties to Harry's security work).
3. Worker pcs-pay: new route `POST /push` (internal, called on ride status change) → signs ES256 JWT, POSTs to api.push.apple.com/3/device/{token}, topic com.pcsrides.rider, payload `{aps:{alert, sound:"default", "interruption-level":"time-sensitive"}}`.
4. Triggers: driver "Head to pick up" → "Your PCS driver is on the way"; ~3 min ETA → "Your driver is arriving shortly"; arrived; ride complete/receipt.
5. In-app: on receipt in foreground, Haptics.vibrate() + banner.

### Location strings
See rider/Info.plist.additions.xml. Rider is When-In-Use only (no background → simpler review).

## 2. Building without a Mac
| Option | Cost | Fit |
|---|---|---|
| GitHub Actions macos-15 | Free on public repos; private = 10x minute multiplier on 2,000 free min | **Recommended** — repo already on GitHub; .github/workflows/ios-build.yml ready (manual trigger) |
| Codemagic free | ~500 macOS min/mo free, auto code signing | Good backup; codemagic.yaml ready |
| Expo EAS | Free tier builds | Poor fit — for React Native/Expo, not Capacitor; skip |
Signing: use an App Store Connect API key (.p8, Issuer ID, Key ID) as repo secrets; automatic signing creates certs/profiles. Upload step left disabled until Matthew OKs.

## 3. Listing: see LISTING.md   ## 4. Screenshots: see SCREENSHOTS.md   ## 5. LAUNCH-DAY.md   ## 6. DECISIONS.md
