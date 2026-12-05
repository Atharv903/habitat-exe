# HABITAT.EXE

A retro early-2000s desktop habit tracker with a liminal-space soul, built with React, TypeScript, Vite, Zustand, and Firebase (Google Auth, offline-first Firestore with multi-tab IndexedDB persistence, Cloud Messaging, and Hosting).

---

## Features
- **Y2K Window Chrome & Themes**: Custom beveled 3D windows, Start menu, taskbar with live clock & sync tray, segmented installer progress bars, balloon notifications, and 3 themes (**Teal Desktop**, **Phosphor Terminal**, **Office Fluorescent**).
- **Liminal Atmosphere**: Faint ceiling-tile grid, subtle 22-second fluorescent flicker, dust motes, time-of-day color tinting (dawn / noon / dusk / night / 3 AM empty hallway), CRT scanlines, CSS/SVG liminal empty scenes, Web Audio API retro sounds, and a skippable BIOS boot sequence.
- **Complete Habit Tracking**:
  - Habit types: Yes/No, Numeric Count, Built-in Timer, and Sub-task Checklist
  - Good habits & Quit habits (days avoided)
  - Schedules: Daily, Specific Weekdays, X Times Per Week, Every N Days, Monthly
  - One-tap check-in, swipe right/left gestures, notes, mood tags, skips, missed markers, and weekly grace days
  - Day rollover hour setting (default 4:00 AM) so late-night check-ins count for the previous day
- **Analytics & Quality of Life**:
  - Calendar with past-day backfill, per-habit & overall GitHub-style retro heatmaps
  - Phosphor-terminal Insights screen (weekly/monthly/yearly stats, best weekday, trends)
  - Weekly Review & System-message Achievement unlocks
  - JSON & CSV export/import, local/FCM reminders with snooze, Setup Wizard, and installable PWA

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

> **Note:** If `.env` does not have Firebase credentials yet, HABITAT.EXE lets you enter **Local Offline Preview** mode so all screens, streaks, heatmaps, exports, and themes can be tested immediately in browser storage.

---

## Exact Firebase Setup Steps

### 1. Create a Firebase Project & Register Web App
1. Open the [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Once created, click **Add app** → **Web (`</>`)** and register your app (optionally check Firebase Hosting).
3. Copy the SDK config values into a new `.env` file based on `.env.example`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`

### 2. Enable Google Authentication & Authorized Domains
1. In the Firebase Console, go to **Build → Authentication → Sign-in method**.
2. Click **Add new provider → Google**, enable it, choose a project support email, and save.
3. Under **Authentication → Settings → Authorized domains**, verify that:
   - `localhost` is listed for local development
   - Your production domain (e.g., `your-project.web.app` and `your-project.firebaseapp.com`, or custom domain) is added before deploying.

### 3. Enable Firestore Database & Deploy Security Rules
1. Go to **Build → Firestore Database → Create database** (choose Production mode and your nearest region).
2. Install Firebase CLI if needed (`npm install -g firebase-tools`), sign in (`firebase login`), and select your project (`firebase use <project-id>`).
3. Deploy the included security rules (`firestore.rules`) and indexes (`firestore.indexes.json`):

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

`firestore.rules` restricts every document under `users/{uid}/**` so users can only read and write their own data.

### 4. (Optional) Enable Firebase Cloud Messaging (Web Push Reminders)
1. Go to **Project Settings → Cloud Messaging → Web configuration**.
2. Under **Web Push certificates**, click **Generate key pair**.
3. Copy the generated public VAPID key into `.env` as `VITE_FIREBASE_VAPID_KEY`.

### 5. Deploy to Firebase Hosting
```bash
npm run build
firebase deploy --only hosting
```

`firebase.json` is pre-configured to serve `dist/` with SPA fallback rewrites to `/index.html`.
