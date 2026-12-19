# HABITAT.EXE — Android Home-Screen Widgets Design Brief

> **Phase 1 Audit** · Repo: `habit-tracker` (`v1.1.7`, `androidVersionCode: 9`) · Target: Android `com.atharv.habitat`

---

## 1. Packaging & Android Shell

| Property | Value | Source |
| --- | --- | --- |
| Framework | **Capacitor 7** (`@capacitor/core` `^7.6.11`, `@capacitor/android` `^7.6.11`) | `package.json` |
| Web Stack | React 19.3, TypeScript, Vite 8.4, Zustand 5.1, Firebase 13.4, Zod 4.6 | `package.json` |
| Package / App ID | `com.atharv.habitat` (`appName`: `HABITAT.EXE`) | `capacitor.config.json`, `android/app/build.gradle` |
| Web Bundle Dir | `dist` (`androidScheme: "https"`, `cleartext: false`, `allowMixedContent: false`) | `capacitor.config.json` |
| Language / Java Target | Pure **Java** (zero Kotlin sources); `sourceCompatibility` / `targetCompatibility` **`JavaVersion.VERSION_21`** | `android/app/capacitor.build.gradle` |
| SDK Levels | `minSdkVersion = 23` · `compileSdkVersion = 36` · `targetSdkVersion = 36` | `android/variables.gradle` |
| Release Build Flags | `minifyEnabled true`, `shrinkResources true` | `android/app/build.gradle` |
| Registered Native Plugins | `OriginIslandPlugin`, `HabitatAuthPlugin`, `AppUpdaterPlugin` (in `MainActivity.java`) | `MainActivity.java` |
| In-App Updater | Built-in `AppUpdaterPlugin` (`REQUEST_INSTALL_PACKAGES` + `FileProvider` `${applicationId}.fileprovider`, HTTPS-only redirects, `.part` atomic rename, `>=100KB` + `PK` magic check) | `AppUpdaterPlugin.java`, `AndroidManifest.xml` |
| Key Permissions | `INTERNET`, `VIBRATE`, `POST_NOTIFICATIONS`, `POST_PROMOTED_NOTIFICATIONS`, `SYSTEM_ALERT_WINDOW`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, `REQUEST_INSTALL_PACKAGES` | `AndroidManifest.xml` |
| CI Signing & Verification | `.github/workflows/android-release.yml` builds on `ubuntu-latest` (Node 22, Android SDK 36, **Temurin JDK 17** in workflow) and hard-locks the debug APK certificate SHA-1 to **`45:B6:92:DD:D9:7D:C1:FE:D4:81:D4:42:1E:10:8C:42:C1:37:80:37`**. Optional signed release APK/AAB + Firebase App Distribution + GitHub Release attachment on `v*.*.*` tags. | `.github/workflows/android-release.yml` |
| Existing Native Theme Helper | `OriginIslandTheme.java` already mirrors all 5 themes in Java for the Origin Island capsule/notification accent. | `OriginIslandTheme.java` |

> **Note:** `android/app/capacitor.build.gradle` declares Java 21 compatibility while the GitHub Actions workflow installs JDK 17 (`setup-java`). Widget Java code should stick to Java 17-compatible language syntax (no Java 21-only syntax) so both local and CI toolchains compile cleanly.

---

## 2. Design Language (Source of Truth: CSS Tokens)

### 2.1 Complete 5-Theme Color Token Table

All values are taken directly from `src/styles/tokens.css`, `src/styles/tokens-v2.css`, `src/styles/themes.css`, and `src/styles/amber.css`.

| Token | `teal` (Default) | `terminal` | `fluorescent` | `amber` (LCD) | `olive` (LCD) |
| --- | --- | --- | --- | --- | --- |
| `--bg-desktop` | `#008080` | `#050805` | `#5f6f7a` | `#050302` | `#1a1e15` |
| `--bg-window` | `#c0c0c0` | `#0d160d` | `#e4e1cf` | `transparent` (`#ffa81a` base) | `transparent` (`#8c9476` base) |
| `--bg-surface` | `#ffffff` | `#0a110a` | `#f7f6ec` | `transparent` (`#ffa81a` base) | `transparent` (`#8c9476` base) |
| `--bg-sunken` | `#ffffff` | `#060b06` | `#faf9f2` | `rgba(26,15,0,0.08)` | `rgba(24,28,18,0.08)` |
| `--bg-well` | `#d4d0c8` | `#111f11` | `#d8e0b8` | `rgba(26,15,0,0.12)` | `rgba(24,28,18,0.12)` |
| `--bg-menu` | `#c0c0c0` | `#0e180e` | `#e4e1cf` | `#ffa81a` | `#8c9476` |
| `--bg-selection` | `#000080` | `#33ff66` | `#3b4b59` | `#1a0f00` | `#181c12` |
| `--text-selection` | `#ffffff` | `#050a05` | `#f7f6ec` | `#ffa81a` | `#8c9476` |
| `--title-start` → `--title-end` | `#000080` → `#1084d0` | `#0d2b14` → `#1b6e32` | `#3c4b57` → `#6d818e` | `#1a0f00` (flat) | `#181c12` (flat) |
| `--title-text` | `#ffffff` | `#d8ffe2` | `#f7f6ec` | `#ffa81a` | `#8c9476` |
| `--text-primary` | `#111111` | `#33ff66` | `#1a1f1c` | `#1a0f00` | `#181c12` |
| `--text-secondary` | `#2d2d2d` | `#8bffa8` | `#2e3631` | `#1a0f00` | `#181c12` |
| `--text-muted` | `#4b4b4b` | `#5dc97a` | `#4b544e` | `#5a3a00` | `#3c4230` |
| `--text-link` | `#0000aa` | `#7aff9e` | `#26486b` | `#1a0f00` | `#181c12` |
| `--border-light` | `#ffffff` | `#35b856` | `#fcfbf3` | `#1a0f00` | `#181c12` |
| `--border-mid` | `#dfdfdf` | `#237538` | `#ebe8d8` | `#1a0f00` | `#181c12` |
| `--border-shadow` | `#808080` | `#133b1d` | `#92907e` | `#1a0f00` | `#181c12` |
| `--border-dark` | `#404040` | `#061409` | `#4c4b40` | `#1a0f00` | `#181c12` |
| `--focus-ring` | `#000000` | `#a6ffbd` | `#1a1f1c` | `#1a0f00` | `#181c12` |
| `--ui-accent` | `#000080` | `#33ff66` | `#3c4b57` | `#1a0f00` | `#181c12` |
| `--ui-accent-fg` | `#ffffff` | `#031507` | `#f7f6ec` | `#ffa81a` | `#909879` |
| `--danger-red` | `#a80000` | `#ff6b6b` | `#a80000` | `#1a0f00` | `#181c12` |
| `--warn-amber` | `#996600` | `#ffd166` | `#996600` | `#1a0f00` | `#181c12` |
| `--success-green` | `#006b2d` | `#33ff66` | `#006b2d` | `#1a0f00` | `#181c12` |
| `--lcd-hotspot` / `--lcd-falloff` | — | — | — | `#ffb92e` / `#e88a00` | `#9da486` / `#6e7559` |
| `--switch-plate-bg` | `#c6c8c3` | `#0f1c0f` | `#dcd8c4` | `#ffa81a` | `#8c9476` |
| `--switch-plate-border` | `#8c8f8a` | `#237538` | `#92907e` | `#1a0f00` | `#181c12` |
| `--switch-screen-bg` | `#171a1c` | `#030703` | `#1a2126` | `#1a0f00` | `#181c12` |
| `--switch-paddle-bg` | `#d1d3ce` | `#142614` | `#ece9d8` | `#ffa81a` | `#8c9476` |
| `--switch-led-on` | `#c85c52` | `#33ff66` | `#c4584c` | `#ffa81a` | `#8c9476` |
| `--switch-led-clean` | `#6b997a` | `#33ff66` | `#548768` | `#ffa81a` | `#8c9476` |
| `--switch-led-warn` | `#c49a52` | `#c9b458` | `#b89048` | `#ffa81a` | `#8c9476` |
| `--switch-led-skip` | `#7d8386` | `#2e6b3d` | `#757c7a` | `#734800` | `#4c533e` |
| Heatmap `--hm-0..4` | `sunken`, `#9ecae1`, `#4292c6`, `#1084d0`, `#000080` | `#0d190d`, `#15421d`, `#1e732f`, `#28b348`, `#33ff66` | `sunken`, `#c7d1d6`, `#8fa3b0`, `#5b7282`, `#3c4b57` | `rgba(26,15,0, 0.04/0.22/0.45/0.72)` → `#1a0f00` | `rgba(24,28,18, 0.05/0.24/0.48/0.74)` → `#181c12` |

### 2.2 Typography (Bundled via `@fontsource/*`)

| Role | CSS Stack | Scale Tokens |
| --- | --- | --- |
| Display / UI | `'Pixelify Sans', 'VT323', monospace` | `--fs-xs: 13px`, `--fs-sm: 14px`, `--fs-md: 15px`, `--fs-input: 16px`, `--fs-lg: 18px`, `--fs-xl: 22px`, `--fs-2xl: 28px` |
| Mono / Terminal | `'VT323', 'Pixelify Sans', 'IBM Plex Mono', monospace` | `--lh-tight: 1.15`, `--lh-ui: 1.35`, `--lh-body: 1.5`, `--lh-mono: 1.4` |
| LCD Bitmap (`amber`/`olive`) | `'Pixelify Sans', 'Tiny5', 'VT323', monospace` (`font-weight: 600`, non-smoothed) | `olive` adds subtle ink drop `--lcd-text-shadow: 1px 1px 0 rgba(24,28,18,0.2)` |
| Installed Font Packages | `@fontsource/pixelify-sans`, `@fontsource/ibm-plex-mono`, `@fontsource/tiny5`, `@fontsource/vt323` | Can be copied directly into `android/app/src/main/res/font/` or `assets/fonts/` for Canvas rendering |

### 2.3 Radii, Borders, Elevation & Spacing

- **Radii:** Strictly square by default (`--radius-none: 0px`, `--radius-theme: 0px`). Hardware switch modules use compact micro-radii (`ui-rocker`: `4px` plate, `3px` paddle/keycap, `2px` screen, `999px` LED dots & indicator bars).
- **Borders & Bevels:**
  - Classic/CRT/Fluorescent: 2px double-step inset bevels (`--bevel-outset`: `border-light`/`border-mid` top-left, `border-dark`/`border-shadow` bottom-right; `--bevel-inset` reversed; `--bevel-pressed`: 1px inverted).
  - LCD (`amber`/`olive`): flat crisp pixel borders (`--bevel-outset: inset 0 0 0 2px var(--lcd-ink)`, `--bevel-inset: inset 0 0 0 1px var(--lcd-ink)`, `--bevel-pressed: inset 0 0 0 3px var(--lcd-ink)`).
- **Shadows:** Hard pixel drop shadows only — `--elev-window` adds `2px 2px 0 rgba(0,0,0,0.28)`; `--elev-modal` adds `6px 6px 0 rgba(0,0,0,0.38)` (LCD themes override both to `inset 0 0 0 2px <ink>`).
- **Spacing:** 4px scale (`--sp-1: 4px`, `--sp-2: 8px`, `--sp-3: 12px`, `--sp-4: 16px`, `--sp-5: 20px`, `--sp-6: 24px`, `--sp-8: 32px`, `--sp-10: 40px`, `--sp-12: 48px`). Touch minimum `--touch-min: 44px` (`--ui-control-h`: `44px` comfortable / `36px` compact).
- **Buttons & Hardware Switches:**
  - `.ui-btn`: bevelled raised surface, `1px,1px` active translate, `80ms steps(2,end)` snap transition, primary uses `--ui-accent`/`--ui-accent-fg`.
  - `.ui-rocker` (boolean), `.ui-lever` (count), `.ui-timer` (timer keycap), `.ui-checkswitch` (checklist pips + press bar): `1px` plate border, dark recessed screen cutout with monospace readout and LED indicator bar.

### 2.4 Atmospheric Effects (CRT, Scanlines, Glitch, Idle Dimming)

- **CRT Scanlines (`liminal.css`):** `repeating-linear-gradient(0deg, rgba(0,0,0,0.09) 0..1px, transparent 1..3px)` + subtle green inset glow. Default **off** (`crtEnabled: false`).
- **Optics & Grain (`optics-glitch.css`):** Vignette bezel mask, inner glass reflection, edge halation/bloom, stippled monochrome grain overlay.
- **Glitch Engine (`optics-glitch.css`):** Transform/opacity/filter only (no reflow) — 2px slice shift, 0.95 brightness dip, 1px scanline dropout, LCD ghosting, subtle chroma fringe, 2.5s rolling refresh bar. Disabled under `prefers-reduced-motion: reduce`.
- **LCD Backlight & Idle Dimming (`amber.css`):** Radial hotspot drift (`amber`) / linear gradient (`olive`), `amber-idle-dim-25` (`brightness(0.75)`) and `amber-idle-dim-45` (`brightness(0.55)`).
- **Widget Translation:** Widgets render static subtle scanlines/dither directly onto Canvas bitmaps only when enabled (zero continuous animations), honoring `reduceMotion` and `cleanMode`.

### 2.5 Sound & Haptic Conventions

- **Audio (`SoundEngine.ts`):** Web Audio API synthesizer with 3 buses (`ui`, `feedback`, `ambience`) + office reverb IR, `maxVoices = 16`, defaults `soundEnabled: true`, `masterVolume: 0.6`, `ambienceEnabled: false`. Automatically suspends on `visibilitychange`.
- **Haptics (`haptics.ts`):** 4 semantic patterns — `press`, `complete`, `error`, `milestone`. On Android, bypasses unreliable OEM `CLOCK_TICK` suppression by calling direct `Vibrator` durations via `VIBRATE` permission:
  - `press`: `16ms` (web: `18ms`)
  - `complete`: `30ms` (web: `[18, 36, 26]`)
  - `error`: `48ms` (web: `[32, 28, 32]`)
  - `milestone`: `65ms` (web: `[35, 45, 55, 45, 75]`)

---

## 3. State, Theme & Data Model

- **Client Store (`src/store/useHabitatStore.ts`):** Zustand 5 store holding `habits: Habit[]`, `completions: Record<string, Completion>` (keyed `${habitId}_${date}`), `settings: UserSettings`, `unlockedAchievements`, `inboxMessages`, and sync diagnostics (`syncReport`).
- **Offline-First Persistence & Sync (`src/lib/sync.ts`, `src/lib/firebase.ts`):**
  - Firestore collections: `habits`, `completions`, `settings`, `achievements` with persistent local cache (`persistentLocalCache`).
  - `localStorage` keys: `habitat_optics_v1` (settings cache), `habitat_device_theme_v1:<uid>` (device-scoped visual settings lock so theme/CRT/optics never overwrite across devices), `habitat_crt_default_off_v1` (migration flag), `habitat_exe_preview_data_v1` (preview mode), `habitat_uid_cache_<uid>`, `habitat_sync_outbox_v1:<uid>` (offline mutation outbox with retry backoff).
  - Soft-deletes use `deletedAt` tombstone epoch ms (30-day grace filter) + `clientUpdatedAt` conflict resolution.
- **Core Entities (`src/types/habitat.ts`):**
  - **`Habit`**: `id`, `name`, `icon` (`PixelIconName`), `color`, `category`, `type` (`'boolean' | 'count' | 'timer' | 'checklist'`), `isQuit`, `target`, `unit`, `checklistItems?`, `frequency: HabitFrequency`, `startDate` / `endDate?` (`YYYY-MM-DD`), `reminderTimes` (`HH:mm[]`), `graceDaysPerWeek`, `sortOrder`, `archived`, `pinned?`, `timeBlock?`, `pausedUntil?`, `trashedAt?`, `deletedAt?`.
  - **`Completion`** (note: type name in repo is `Completion`, not `HabitCompletion`): `id` (`${habitId}_${date}`), `habitId`, `date` (rollover-adjusted local `YYYY-MM-DD`), `status` (`'completed' | 'partial' | 'skipped' | 'missed'`), `value`, `checkedItemIds?`, `effortTier?` (`'mini' | 'normal' | 'elite'`), `skipReason?`, `note?`, `mood?`, `deletedAt?`, `updatedAt`.
  - **Schedules (`HabitFrequency`):** `'daily' | 'weekdays' | 'x_per_week' | 'every_n_days' | 'monthly'`.
  - **Streaks (`src/lib/streaks.ts`):** `computeHabitStats()` computes `currentStreak`, `longestStreak`, `streakUnit` (`'days' | 'weeks'`), `completionRate`, `graceUsedThisWeek`, EMA `habitStrength` (0–100, Loop algorithm, `alpha = beta = 0.052`), `totalVolume`, and `neverMissTwiceDue`.
  - **Rollover Hour:** `settings.rolloverHour` (`0..12`, default `4` = 4:00 AM local time). All date strings (`YYYY-MM-DD`) are rollover-adjusted local calendar dates so late-night check-ins stay on the intended day.
  - **Theme Bridge Rule:** Because `theme`, `crtEnabled`, `reduceMotion`, and `cleanMode` are device-scoped (`DEVICE_SCOPED_SETTING_KEYS`), the native widget SharedPreferences snapshot must mirror them on every local setting change and every habit/completion mutation.

---

## 4. Widget Family Architecture Decision: RemoteViews + Canvas Bitmaps

**Decision:** Build all HABITAT.EXE home-screen widgets using **pure Java `AppWidgetProvider` + `RemoteViews` + offscreen `Canvas` bitmaps** — **not** Jetpack Glance / Compose.

### Rationale

1. **Zero Kotlin / Compose overhead:** The Android shell (`android/`) has zero Kotlin files and zero Compose dependencies. Adding Glance would require the Kotlin Gradle plugin, Compose compiler plugin, version alignment with AGP/SDK 36, and substantially slower CI builds + larger APK size (`minifyEnabled true`).
2. **Full `minSdk 23` → `targetSdk 36` compatibility:** Standard `AppWidgetProvider` + `RemoteViews` + `Canvas` works uniformly across every supported Android version without Glance's runtime/API-level quirks.
3. **Pixel-accurate retro typography & rendering:** Android `RemoteViews` `TextView` cannot reliably use custom bundled TTFs (`Pixelify Sans`, `Tiny5`, `VT323`, `IBM Plex Mono`), crisp 1px bevels, ordered LCD dithering, or heatmap pixel matrices across OEM launchers. Rendering widget cards/headers/heatmaps onto `Bitmap` via `Canvas` + `Typeface` guarantees 1:1 visual parity with the web app across all 5 themes.
4. **Single-source-of-truth SharedPreferences bridge:** A lightweight Capacitor plugin (following the existing `OriginIslandPlugin` pattern) writes a versioned JSON snapshot (active habits, today's completions, computed streaks/strength, theme tokens, `rolloverHour`, `reduceMotion`, `hapticsEnabled`, optional `widgetSoundEnabled`) to `SharedPreferences`. Both widget renders and quick-toggle broadcast receivers read/write that same snapshot, queueing pending toggles for reconciliation when the WebView resumes.
5. **Small footprint & strict CI predictability:** Pure Java compiles fast in GitHub Actions and respects the repository's existing native plugin conventions (`OriginIslandTheme`, `AppUpdaterPlugin`, `HabitatAuthPlugin`).

---

## 5. Honest Android Widget Motion & Haptics Limitations

| Capability | What Android `RemoteViews` Cannot Do | What HABITAT.EXE Widgets Will Deliver |
| --- | --- | --- |
| **Continuous / frame-by-frame motion** | No 60fps spring physics, CSS `@keyframes`, rolling CRT sweep bars, drifting hotspot gradients, or glitch slices inside a launcher widget host. | Crisp instant bitmap redraws on tap/state change, subtle **static** scanline/dither textures when CRT/grain is enabled, and clean state inversions (pressed/checked look). |
| **Transitions** | Cannot run custom `ObjectAnimator` or shared-element transitions inside arbitrary OEM launchers. | **API 31+ (`Build.VERSION_CODES.S`)** supports native launcher-driven layout sizing/visibility transitions and rounded system clipping (`@android:id/background`); older APIs (23–30) snap cleanly with zero flicker. |
| **Tactile feedback (Haptics)** | Widgets cannot rely on launcher `performHapticFeedback()` because many OEMs (e.g., Vivo OriginOS, Samsung, Xiaomi) ignore or damp it. | Direct `Vibrator` / `VibrationEffect` (`VIBRATE` permission already declared) using `haptics.ts`-aligned patterns (`16ms` press tick, `30ms` complete, `65ms` milestone), gated by `settings.hapticsEnabled` and respecting system Do Not Disturb / vibration settings. |
| **Audio feedback (Sound)** | Playing synthesized Web Audio from a background `BroadcastReceiver` is intrusive and unreliable without launching the WebView. | **Optional widget sound OFF by default** (`widgetSoundEnabled: false`). When explicitly enabled by the user, plays a short pre-bundled click/chime asset via lightweight `SoundPool` respecting ringer mode and volume. |
| **Real-time timers** | `BroadcastReceiver` updates cannot tick every second without draining battery. | Native `Chronometer` view (launcher-rendered) or timestamp-based ETA display + deep-link launch into the app for active timer sessions. |
