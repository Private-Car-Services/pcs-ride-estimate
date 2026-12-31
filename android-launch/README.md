# PCS Rides Android launch kit

Capacitor 8 WebView wrapper of the live rider site, same approach as the iOS kit's committed `capacitor.config.json`.

- Application id: `com.pcsrides.rider`
- App name: PCS Rides
- versionName `1.0`, versionCode `1`
- minSdk 24, targetSdk / compileSdk 36 (Google Play requires API 36+ for new apps as of Aug 31, 2026)

## Why the app loads the live site

The Cloudflare Worker `pcs-pay` allows only these Origins:

- `https://private-car-services.github.io`
- `https://www.pcsrides.com`
- `https://pcsrides.com`

A bundled Capacitor page would send `https://localhost` on Android (`capacitor://localhost` on iOS). The Worker answers those with 403, so payments, Places, maps tiles, demo login, and account deletion would fail. This Android build keeps `server.url` pointed at the live GitHub Pages site, which is the origin the Worker already allows. `https://www.pcsrides.com` currently redirects to that same Pages site.

Do not run `apple-launch/scripts/bundle_rider.py` against this project: that script removes `server.url`.

The live web app, driver app, and God mode are unchanged.

## Build

Needs JDK 21, Android SDK platform 36, and Node 22+.

```bash
python3 android-launch/scripts/build_android.py --repo . --debug-apk --release-aab
```

Release signing reads a keystore from outside the repo:

- `PCS_UPLOAD_STORE_FILE`
- `PCS_UPLOAD_STORE_PASSWORD`
- `PCS_UPLOAD_KEY_ALIAS`
- `PCS_UPLOAD_KEY_PASSWORD`

Never commit the upload keystore or its passwords.

Privacy policy for Play Console: https://private-car-services.github.io/pcs-ride-estimate/policies/#privacy

## Play Console still needs
- Create the app `PCS Rides` with package `com.pcsrides.rider`
- Upload the signed `.aab` to the internal testing track
- Store listing: 512×512 icon, 1024×500 feature graphic, phone screenshots, short and full description
- Privacy policy URL above
- Data safety form, content rating questionnaire, target audience, ads declaration
- Play App Signing enrollment (keep the upload keystore safe)
