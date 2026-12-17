# App Store Connect listing draft — PCS Rides (rider)
- **Name (30):** PCS Rides – Private Car Service
- **Subtitle (30):** Airport rides IAH & Hobby
- **Promo text:** Book a private, professional driver in Houston — comfortable, punctual airport rides to IAH and Hobby.
- **Description:**
  PCS Rides brings Private Car Services to your phone. Reserve a professional, vetted driver for airport transfers to George Bush Intercontinental (IAH) and William P. Hobby (HOU), business travel, and rides across the Houston area.
  • Upfront ride estimates before you book
  • Schedule ahead for early flights
  • Watch your driver arrive on a live map
  • Secure card payment through Square, with tips that go 100% to your driver
  • Clean, comfortable vehicles and courteous, local drivers
  Comfort, discretion, and reliability — every ride. Learn more at www.PCSrides.com.
- **Keywords (100):** airport,IAH,Hobby,Houston,car service,private driver,chauffeur,taxi,ride,limo,black car,transfer
- **Category:** Travel (primary), Navigation (secondary)
- **Support URL:** https://www.PCSrides.com  (needs a contact/support section)
- **Marketing URL:** https://www.PCSrides.com
- **Privacy Policy URL:** https://private-car-services.github.io/pcs-ride-estimate/policies/#privacy — STAGED in v2.0m-ca (policies/index.html, teen section removed, Privacy section matches the label below). Still 404 until Matthew's go to publish. (www.PCSrides.com/privacy later if that site links to it.)
- **Copyright:** 2026 Private Taxi Services LLC
- **Seller name shown:** Private Taxi Services LLC

## Age rating questionnaire
All "None" (violence, sexual content, profanity, horror, drugs, gambling, contests, mature themes, medical). Alcohol/tobacco references: None (BYOB policy is text in policies only — answer "Infrequent/Mild" only if policy is linked in-app; recommend None). Unrestricted web access: No. User-generated content/chat: rider–driver chat IS in the app (1:1 with the assigned driver during a ride; not public) — answer per Apple's current questionnaire wording. Result: 4+. (Teen accounts off; if added later, revisit "Made for Kids": No.)

## App Privacy ("nutrition label")
Tracking: **No** (no ad SDKs, no cross-app tracking).
| Data | Collected | Linked to user | Purpose |
|---|---|---|---|
| Name | Yes | Yes | App Functionality |
| Email | Yes | Yes | App Functionality (account) |
| Phone number | Yes | Yes | App Functionality (driver contact) |
| Precise Location | Yes | Yes | App Functionality |
| Payment info | **No** — card entered in Square's form, processed by Square (declare only if we store card data; we don't) | — | — |
| Purchase History (rides/fares) | Yes | Yes | App Functionality |
| Photos (optional profile picture, shown to the driver) | Yes | Yes | App Functionality |
| Other User Content (in-app chat with the driver) | Yes | Yes | App Functionality |
| Crash/diagnostics | No | | |
| Product interaction / analytics | No | | |
v2.0m-ca (Nov 17): Photos and chat were missing from the first draft of this table; the app collects both (sign-up picture, rider–driver chat), so they are declared, and the policy says so. No Google Analytics exists in the site today; apple-launch/scripts/bundle_rider.py strips GA/gtag/Tag Manager from the native bundle anyway and fails the build if any is left.
Push (r2): v1 has no push. The push plugin is removed from the rider app, the Device ID (push token) row is removed from this label, the "Notifications" bullet is removed from the description, and the privacy page no longer mentions a notification token. Add all three back only when push is built.

## Review notes (draft)
PCS Rides is the booking app for Private Car Services, a licensed Houston car service (Private Taxi Services LLC). Riders get ride estimates, book airport and local rides, track the assigned driver live, and pay by card via Square (physical service, Guideline 3.1.3(e)). Location is used to set pickup and show the driver. Demo account below can book a test ride: demo rides run entirely on the phone, are marked "DEMO RIDE", show a simulated "PCS Demo Driver" driving to the pickup and then to the drop-off, and end with "Test ride: no charge" — no real driver is dispatched and no card is charged. Account deletion: Home > Delete account (also explained in Terms and Policies > Delete your account).
Demo: reviewer@pcsrides.com / (set via Secure Form, entered by Matthew in App Review Information — never in chat/repo).

## Demo account plan
STAGED v2.0m-ca: see demo/DEMO-PLAN.md. No Firebase record is needed: the Worker checks the demo password (secret DEMO_RIDER_PASSWORD_SHA256) and every demo ride runs on the phone only (no dispatch, no Square, simulated "PCS Demo Driver").
Driver app: not part of this submission (r2).
