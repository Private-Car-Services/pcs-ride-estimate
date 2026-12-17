# App Review demo account — reviewer@pcsrides.com (STAGED v2.0m-ca, Nov 17 2026)

Matthew (6:34 PM CST Nov 17, relayed by Harry): create reviewer@pcsrides.com with test rides that never charge.

## How it works
| Piece | What it does |
|---|---|
| Worker `POST /rider/demo-login` | Checks the password against secret `DEMO_RIDER_PASSWORD_SHA256` (sha256 of `pcsdemo|email|password`). 10 tries/min per IP. Not set up = 503. |
| `app/pcs-demo.js` | After a demo login, wraps `fetch`: every Firebase read/write and every pcs-pay call (except address search `/places/*`, `/route`, `/time`) is answered on the phone from a local store. |
| `app/app.js` | Demo rider = TEST MODE always on (no card, no cancel fee, PIN 0001), ride flagged `isTest` + `demo`, green (#0b6b3a) "DEMO RIDE — no driver is sent and no card is charged" banner. The reviewer login works only inside the App Store app; on the website it is an ordinary (failing) login. |
| Simulated driver | "PCS Demo Driver", 2024 Toyota Camry: accepts at 8 s, drives to the pickup (8–98 s), trip starts at 128 s, completes at 218 s with "Test ride: no charge". |
| Worker guards (defense in depth) | `demo:true` counts ONLY on the reviewer's own rides (every email on the ride is reviewer@pcsrides.com; `isReviewerDemoRide`); on any other account it is ignored. For reviewer rides `guardTestRide` refuses charges in production AND sandbox (save card, final charge, cancel fee, deposit, meter charge); `alertIfWaiting` never alerts God mode for a demo ride; driver boards skip `demo` rows. |
| Log out / Delete account | Ends the demo and wipes the local demo store. Demo deletion never calls the server (and the Worker ignores a deletion request for the reviewer email). |

Never dispatched: a demo ride is never written to Firebase, so it is never on REQUESTS, the God board, a driver phone, or the calendar.
Never charged: no Square call is ever made for it (the card form isn't shown; the Worker isn't called).

## Setup order (nothing done yet)
1. Harry reviews; Matthew says go.
2. Deploy Worker v2.0m-ca (patch `worker-v2.0m-ca.patch`).
3. Matthew picks the demo password and enters it in the **secure form** (never chat). It lands as a 600 file on the box.
4. `python3 apple-launch/demo/demo_account.py check --password-file <file>`, then with Matthew's go:
   `PCS_DEMO_APPLY=1 python3 apple-launch/demo/demo_account.py apply --password-file <file> --matthew-go`.
5. Matthew types the same email + password in App Store Connect > App Review Information.
6. Test on TestFlight: log in as the demo rider, book a ride, watch the demo driver, confirm nothing appears on the God board and nothing in Square.

## Review notes text (for App Store Connect)
Log in with the demo account below. Rides booked with it are test rides: they stay on the device, no driver is dispatched and no card is charged. A simulated "PCS Demo Driver" accepts after a few seconds and drives to your pickup on the live map. Account deletion: tap Delete account next to Log out; this sends PCS a deletion request (reviewed and handled within 30 days) and erases the account from the phone.
