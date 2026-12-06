# HABITAT.EXE

A retro early-2000s desktop & feature-phone habit tracker with a liminal-space soul, built with React, TypeScript, Vite, Zustand, Web Audio API, and Firebase (Google Auth, offline-first Firestore with multi-tab IndexedDB persistence, Cloud Messaging, and Hosting).

---

## Features
- **4 Selectable Themes**: **Teal Desktop**, **Phosphor Terminal**, **Office Fluorescent**, and **Amber LCD** (strictly monochrome `#FFA81A` backlight + `#1A0F00` pixel ink with ordered Bayer dithering, drifting off-center hot spot, idle dimming, handset Status Bar, `>=52px` Softkey Bar, 3×3 Grid & Numbered Menus, and deadpan `"HABITAT"` Messages inbox).
- **POV-120 Optics Engine**: 3-tier optical pipeline (`Off` / `Subtle` / `POV-120` / `Extreme`) with startup 60fps frame-time benchmark, Tier 2 SVG `feDisplacementMap` radial barrel distortion (zero central distortion, edge-capped `<=10px` mobile / `<=16px` desktop), Tier 1/3 glass silhouette fallback, outer-edge `>=52px` hit targets, and one-tap **Clean Mode**.
- **Glitch Engine ("Very Light")**: Rare CSS-driven artifacts (`Off` / `Whisper` / `Light`) capped at `3/min`, suppressed during input focus, active timers, dialogs, and within `500ms` of taps, and compliant with WCAG 2.3.1 luminance limits.
- **Liminal Atmosphere v2**: Global time-of-day light model, 10 theme-adaptive inline SVG empty scenes, 60+ deadpan lowercase ambient phrases (with `03:33`, `11:11`, `00:00` triggers), doorway screen transitions, and **100% locally bundled offline fonts** (`@fontsource/pixelify-sans`, `ibm-plex-mono`, `vt323`, `tiny5` — zero CDN requests).
- **Cinematic UI Sound Design & Sound Lab**: Pre-rendered Web Audio `OfflineAudioContext` sound engine (`-12 dBFS` UI / `-6 dBFS` milestone targets, `-1 dBTP` brickwall limiter, `1.2s` carpeted-office reverb, Amber monophonic pack, glitch-sound ties, `@capacitor/haptics` + `navigator.vibrate`, and live Oscilloscope/Spectrum **Sound Lab** at `/sound-lab`).
- **Complete Habit Tracking & Analytics**: Yes/No, Count, Timer, and Checklist habits; Good & Quit habits; 5 schedule modes; rollover hour; Calendar backfill, Phosphor/Amber heatmaps, Weekly Review, Achievements, Reminders/Snooze, JSON/CSV export & import, and installable PWA.

---

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

Run tests and production typecheck/build:

```bash
npm test
npm run build
```

---

## Exact Firebase Setup Steps

### 1. Create a Firebase Project & Register Web App
1. Open the [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Register a **Web (`</>`)** app and copy the SDK config into `.env` (see [.env.example](.env.example)):
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`

### 2. Enable Google Authentication & Authorized Domains
1. Go to **Build → Authentication → Sign-in method → Add new provider → Google → Enable**.
2. Under **Authentication → Settings → Authorized domains**, ensure `localhost` and your live domain (e.g. `habitat-exe.netlify.app` or `your-project.web.app`) are listed.

### 3. Enable Firestore Database & Deploy Security Rules
1. Go to **Build → Firestore Database → Create database** (Production mode).
2. Deploy `firestore.rules` and `firestore.indexes.json`:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

### 4. (Optional) Web Push VAPID Key
Generate a key pair under **Project Settings → Cloud Messaging → Web configuration** and set `VITE_FIREBASE_VAPID_KEY` in `.env`.

### 5. Android Capacitor Build (Optional)
To package `dist/` as an Android APK with native `@capacitor/haptics`:

```bash
npm run build
npx cap init HABITAT com.habitat.exe --web-dir dist
npm install @capacitor/core @capacitor/android @capacitor/haptics
npx cap add android
npx cap sync android
npx cap open android
```
