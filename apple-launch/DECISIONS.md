# Needs Matthew's decision
Decided Nov 17, 6:34 PM CST (relayed by Harry): #2 iPhone only; #4 publish policies with the teen section removed; #5 demo account yes (never charges); build with GitHub Actions, Codemagic backup. r2 (Harry HOLD, 7:31 PM): driver kit removed from this patch; push not in v1. r2 (Harry HOLD, 7:31 PM): driver kit removed from this patch; push not in v1. Still open: #1, #3, #6 (repo is public, so Actions minutes are free), #7, #8 (no GA exists; native build strips it anyway).
1. Driver app: separate public app, TestFlight-only, or Unlisted App Store distribution? (Recommend TestFlight now, Unlisted later.)
2. iPhone-only for v1 (recommended) or also iPad?
3. App name: "PCS Rides – Private Car Service" OK? Driver: "PCS Driver"?
4. Privacy policy page isn't live (404) — OK to publish policies (teen section stripped) as prerequisite?
5. Demo reviewer account: OK to create reviewer@pcsrides.com with test-mode rides (no charges, simulated driver)?
6. GitHub Actions minutes: repo public = free; if private, macOS minutes may cost money — confirm repo visibility/budget. Codemagic free tier as fallback.
7. Firebase Auth must exist for push tokens + Apple's account deletion rule — ties into Harry's security work; launch timing depends on it.
8. Strip Google Analytics from native build (simpler privacy label)?
