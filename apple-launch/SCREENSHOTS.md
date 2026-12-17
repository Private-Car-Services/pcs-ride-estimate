# Screenshot plan
Required sizes (portrait PNG/JPG, no alpha):
- iPhone 6.9": 1320×2868 (required; Apple scales down to smaller iPhones)
- iPhone 6.5": 1284×2778 (optional now but recommended)
- iPad 13": 2064×2752 — only if the app supports iPad. Recommendation: iPhone-only for v1 (set TARGETED_DEVICE_FAMILY=1) to skip iPad shots and iPad review.
Shots (3–5 each), with a short caption bar in PCS green + gold:
1. Home / Book a ride — "Airport rides to IAH & Hobby"
2. Upfront estimate screen — "Know your fare before you go"
3. Scheduled ride card — "Schedule ahead for early flights"
4. Live driver map — "Watch your driver arrive"
5. Receipt/tip — "Tips go 100% to your driver"
Generated earlier (not in this patch): screenshots-draft/ (rider + driver at 6.9", 6.5", iPad 13" — correct pixel sizes via headless Chrome). These show the login screen only (with the "Temporary login" and STARTER labels) → NOT submittable. Final set needs the demo account signed in (headless script reuse: chrome --force-device-scale-factor=3 --window-size=440,956 / 428,926) after demo account + review-build cleanup.
