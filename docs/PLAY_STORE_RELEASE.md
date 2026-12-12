# HABITAT.EXE — Google Play Store Release Kit

## 1. Store Listing Copy

- **App Name:** `HABITAT.EXE`
- **Short Description (64/80 chars):** `Quiet retro habit tracker with tactile check-ins and local sync.`
- **Category:** Productivity / Health & Fitness

### Full Description
HABITAT.EXE turns daily routines into calm, tactile moments inside an early-2000s desktop & LCD shell.

- **Instant Core Loop:** Open Today, swipe or tap to check off routines, feel precision haptic + synthesized sound feedback, and watch streaks snap into place.
- **Built Offline-First:** Every check-in saves locally first so your routines never disappear in airplane mode or after a reboot, syncing smoothly when signed in with Google.
- **Four Complete Themes:** Switch anytime between *Teal Desktop*, *Phosphor Terminal*, *Office Fluorescent*, and strictly monochrome *Amber LCD*.
- **Smart Routines:** Boolean check-ins, numeric counters with hold-to-repeat steppers, live inline focus timers, expandable checklists, vacation pause mode, grace days, and 30-day Recycle Bin recovery.
- **Insights & Weekly Review:** Responsive heatmaps (with Disk Defrag mode), Task Manager view, daily Notepad, and guided Weekly Review.

Zero ads. Zero tracking brokers. Full JSON/CSV export & instant in-app account deletion.

---

## 2. Store Screenshots & Feature Graphic

- Editable SVGs live in `brand/`:
  - `brand/logo-mark.svg` (512×512)
  - `brand/adaptive-icon-foreground.svg` & `brand/adaptive-icon-monochrome.svg` (432×432)
  - `brand/feature-graphic-1024x500.svg` (1024×500 — export to 1024×500 PNG for Play Console)

### Recommended 8 Screenshot Captions
1. **One tap to log today** — Check off routines cleanly with streak chains & next-up focus.
2. **Four authentic themes** — Teal Desktop, Phosphor Terminal, Fluorescent, or Amber LCD.
3. **Inline timers & counters** — Step targets and focus blocks without leaving Today.
4. **Desktop & phone ergonomics** — Docked habit inspector on tablets; thumb-zone taskbar on phones.
5. **INSIGHTS.SYS & Defrag mode** — Spot weekday patterns and 20-week heatmaps at a glance.
6. **Guided Setup Wizard** — Pick templates or type habits fast with Run (`Ctrl/Cmd+K`).
7. **Calendar backfill & notes** — Tap any day to inspect check-ins and daily reflections.
8. **Own your data** — Export JSON/CSV anytime or erase everything in one step.

---

## 3. Promo Video Storyboard (25s)
1. **0–4s:** Boot frame melts cleanly into Today (`Teal Desktop`) with `Next Up` highlighted.
2. **4–10s:** Single tap completes `Hydrate` -> pixel confetti burst + streak pearl snap-in + progress ring advances.
3. **10–15s:** Swipe right completes `Read 20 pages`, inline countdown timer starts on `Deep focus sprint`.
4. **15–20s:** Quick theme switch -> `Phosphor Terminal` -> `Amber LCD` handset mode with tactile softkeys.
5. **20–25s:** End slate (`HABITAT.EXE — quiet routines, local-first sync`).

---

## 4. Google Play Data Safety Form Answers

- **Does your app collect or share any required user data types?** Yes (Account info + App activity, when Google Sign-In is used for sync).
- **Is all user data collected encrypted in transit?** Yes (HTTPS / TLS via Firebase Auth & Cloud Firestore).
- **Do you provide a way for users to request that their data is deleted?** Yes:
  - In-app path: `Control Panel -> Data & Privacy -> Delete Account & All Data`
  - Public deletion URL: `https://<your-deployed-domain>/delete-account.html`
  - Privacy Policy URL: `https://<your-deployed-domain>/privacy.html`
- **Data types collected:**
  - *Email address & User IDs (Firebase UID):* App functionality & Account management (optional if using Local Preview).
  - *Other user-generated content (habits, check-ins, settings):* App functionality, synced across signed-in devices.
- **Data shared with third parties:** None.
- **Ads:** No.

---

## 5. Closed Testing & Staged Rollout Checklist

- **Google Play Console policy check (personal developer accounts created after Nov 13, 2023):** Google Play requires a **closed test with at least 12 testers opted in continuously for 14 days** before applying for Production access. Organization accounts are exempt from the 12-tester closed test threshold.
- **Release Track Progression:**
  1. **Internal testing track** (upload signed AAB from `npm run android:apk:release`) -> verify notifications, Done/Snooze actions, offline reboot persistence, and Google Sign-In UID parity.
  2. **Closed testing track** -> invite >= 12 opted-in testers with feedback via `Settings -> Data & Privacy`. Keep track active >= 14 days while monitoring Play Console ANRs/crashes.
  3. **Production staged rollout** -> 10% -> 25% -> 50% -> 100%, watching crash-free rate >= 99.5%.
