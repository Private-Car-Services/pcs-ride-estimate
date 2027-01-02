# PCS Rides Android launch kit

Capacitor 8 WebView wrapper of the rider site.

- Application id: `com.pcsrides.rider`
- App name: PCS Rides
- versionName `1.0`, versionCode `2`
- minSdk 24, targetSdk / compileSdk 36 (Google Play requires API 36+ for new apps as of Aug 31, 2026)

## Why this build still loads the live site

The iPhone **release** build (`apple-launch/scripts/bundle_rider.py`) copies the rider site into the app and removes `server.url`. After that, the iOS WebView origin is `capacitor://localhost`. The Android equivalent would be `https://localhost`.

The live `pcs-pay` Worker does not allow either origin. A bundled page cannot quote or pay:

- `OPTIONS`/`POST` with `Origin: capacitor://localhost` → 403
- `OPTIONS`/`POST` with `Origin: https://localhost` → 403
- `POST` with no `Origin` header → 403 `{"ok":false,"error":"Not allowed"}`

CapacitorHttp does not help: native requests without an allowed Origin are refused the same way. The iOS launch notes expected a Worker update that would allow `capacitor://localhost`; that allowance is not live. This repo must not change the Worker.

So Android keeps `server.url` = `https://private-car-services.github.io/pcs-ride-estimate/`, the same live origin the Worker already allows. `https://www.pcsrides.com` currently redirects there.

The live web app, driver app, and God mode are unchanged.

## Permissions

The rider pages use the network and the browser Geolocation API for pickup. They do not use the camera or the photo library APIs. Profile photo on sign-up is an `<input type="file">`, which Android’s system picker can satisfy without `CAMERA` or `READ_MEDIA_IMAGES`.

Declared by the app:

- `INTERNET`
- `ACCESS_COARSE_LOCATION`
- `ACCESS_FINE_LOCATION`

## Build

Needs JDK 21, Android SDK platform 36, and Node 22+.

```bash
python3 android-launch/scripts/build_android.py --repo . --unsigned-aab
```

Privacy policy for Play Console: https://private-car-services.github.io/pcs-ride-estimate/policies/#privacy
