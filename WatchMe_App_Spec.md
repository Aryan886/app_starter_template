# WatchMe — App Specification v1.0
> For coding agents. Do not hallucinate features. Build only what is listed here.

---

## 1. Overview

**App Name:** WatchMe  
**Platform:** Android-first (React Native + Kotlin bridge). iOS support planned for v2 — do not build iOS-specific code in v1 but do not break iOS compatibility either.  
**Distribution:** Android APK + Play Store submission  
**Purpose:** Make phone use intentional. When a user opens a distracting app, WatchMe intercepts the launch, plays a "desi mom" scolding audio clip, and forces a mandatory 5-second wait before the user can proceed or exit. During active Focus Sessions, apps are hard-blocked entirely.

---

## 2. Tech Stack

| Layer | Technology |
|---|---|
| UI | React Native (TypeScript) |
| Android native bridge | Kotlin |
| App interception | Android Accessibility Service (Kotlin) |
| Overlay screen | Android `TYPE_APPLICATION_OVERLAY` window (Kotlin) |
| Audio playback | React Native Sound or Kotlin MediaPlayer |
| Local storage | SQLite via `react-native-sqlite-storage` |
| State management | Zustand or React Context (keep it simple) |
| Navigation | React Navigation v6 |

> **No backend. No accounts. No API calls at runtime. All data stays on-device.**

---

## 3. Architecture

```
WatchMe/│
├── android/
├── ios/
│
├── src/
│   ├── app/
│   │    ├── navigation/
│   │    ├── providers/
│   │    ├── theme/
│   │    └── config/
|   |    └── store/
|   |     
│   │
│   ├── screens/
│   │    ├── Home/
│   │    ├── Statistics/
│   │    ├── Settings/
│   │    └── Onboarding/
│   │
│   ├── components/
│   │    ├── Button/
│   │    ├── Card/
│   │    ├── Avatar/
|   |    |── common/
│   │    └── Typography/
│   │
│   ├── services/
│   │    ├── audio/
│   │    ├── database/
│   │    ├── overlay/
│   │    ├── permissions/
│   │    └── accessibility/
│   │    └── analytics/
│   │
│   ├── hooks/
│   ├── utils/
│   ├── constants/
│   ├── assets/
│   │    ├── images/
│   │    ├── sounds/
│   │    ├── sounds/
│   │    └── fonts/
│   │
│   └── types/
│   └── native/
├── App.tsx
└── package.json
```

---

## 4. Core Features

### 4.1 Accessibility Service (Kotlin)
- Runs as a persistent background service using Android `AccessibilityService`
- Monitors `TYPE_WINDOW_STATE_CHANGED` events to detect foreground app changes
- On detecting a monitored app launch:
  - If **always-on mode** is active → trigger interrupt overlay
  - If **focus session** is active → trigger hard block overlay
  - If neither → do nothing
- Must request `BIND_ACCESSIBILITY_SERVICE` permission
- Must survive battery optimization — request `IGNORE_BATTERY_OPTIMIZATIONS`
- Exposes current monitoring state to RN via `BridgeModule`

### 4.2 Interrupt Screen (Always-On Mode)
- Full-screen overlay rendered as a native Android `TYPE_APPLICATION_OVERLAY` window
- Triggered every time a monitored app is opened outside of a focus session
- **Behavior:**
  1. Overlay appears instantly, covering the app being opened
  2. A random mom audio clip plays immediately (from bundled `.mp3` files)
  3. A visible countdown timer starts from 5 → 0 seconds
  4. During countdown, both buttons are disabled/greyed out
  5. After countdown completes, two buttons become active:
     - **Primary:** "Okay, I'll focus" → closes overlay, returns to home screen
     - **Ghost:** "Let me in anyway" → closes overlay, allows app to open
- Each interrupt attempt is logged to SQLite with: `timestamp`, `app_package_name`, `was_dismissed` (boolean)

### 4.3 Hard Block (Focus Session Mode)
- During an active focus session, monitored apps are fully blocked
- When a blocked app is opened → overlay appears with NO option to proceed
- Overlay shows:
  - Mom audio clip plays
  - Text: "Focus session is active. You can't open this right now."
  - Single button: "Go back" → returns user to home screen
- No bypass option during an active session
- Session timer is visible in a persistent notification while session is active

### 4.4 Focus Session
- User sets a duration (manual input in minutes, or quick-select: 25 min / 45 min / 60 min / custom)
- User can optionally name the session (e.g. "Study", "Deep work") — plain text input, optional
- On session start:
  - Persistent foreground notification appears showing session name + countdown timer
  - Accessibility Service switches to hard-block mode
  - Session state written to SQLite: `start_time`, `duration_minutes`, `session_name`
- On session end (timer completes):
  - Notification dismissed
  - Service reverts to always-on interrupt mode
  - Session marked complete in SQLite: `end_time`, `completed: true`
- User can manually end session early:
  - Confirmation prompt: "End session early?" with Yes / Cancel
  - If ended early: `completed: false`, `end_time` recorded

### 4.4.1 5-Minute Break
- Available only during an active focus session
- Triggered from the "5 min Break" ghost button on the interrupt overlay screen
- **Behavior:**
  1. Session timer pauses for exactly 5 minutes
  2. Hard block lifts — monitored apps can be opened freely during break
  3. Persistent notification updates: "Break — resumes in 5:00"
  4. Break countdown (5:00 → 0:00) shown in the notification
  5. When break ends: hard block reinstates automatically, session timer resumes from where it paused, notification reverts to session countdown
- **Constraints:**
  - Maximum 1 break per focus session — button is hidden after first break is used
  - Break cannot be extended or cancelled early
  - Break state: add `break_used INTEGER DEFAULT 0` and `break_start_time INTEGER` columns to `focus_sessions` table (see Section 6)
- Mom audio does NOT play when break ends — silent reinstatement

### 4.5 Mom Voice Audio
- **10 pre-generated Hindi/Hinglish audio clips** bundled as `.mp3` in `assets/audio/`
- Generated via ElevenLabs before shipping — not generated at runtime
- Played using `react-native-sound` or Kotlin `MediaPlayer`
- One clip selected randomly per interrupt trigger — no repeat until all clips played (shuffle logic)
- Clips play at full volume regardless of phone ringer/media volume settings (use `STREAM_ALARM`)
- Toggle in Settings to enable/disable mom voice (falls back to silent interrupt if disabled)
- **Suggested clip lines (finalize before generation):**
  1. "Beta, phone rakhdo. Padhai karo."
  2. "Kitni baar bolun? Pehle kaam, baad mein timepass."
  3. "Yeh sab baad mein dekh lena. Abhi focus karo."
  4. "Aise hi phone chalate rahoge toh kuch nahi hoga."
  5. "Main dekh rahi hoon kya kar rahe ho."
  6. "Bas karo ab. Kuch toh karo useful."
  7. "Instagram baad mein. Pehle apna kaam khatam karo."
  8. "Itna time waste karte ho, main kya bolunn?"
  9. "Ek baar focus karo, sab ho jayega."
  10. "Phone rakh. Abhi."

> Note: Record all 10 clips in one ElevenLabs session before building. Name files `mom_01.mp3` through `mom_10.mp3`.

### 4.6 App Usage Statistics
- Displayed on the Stats screen
- Data source: Android `UsageStatsManager` (requires `PACKAGE_USAGE_STATS` permission)
- **What is shown:**
  - Total screen time today (hours + minutes)
  - Bar chart — daily screen time for the past 7 days
- Stats are read-only, pulled fresh from `UsageStatsManager` on screen load
- No custom tracking beyond what Android provides natively for this screen
- Interrupt attempt count (from SQLite) shown as a secondary stat: "X interrupts today"

---

## 5. Screens

### 5.1 Onboarding (4 screens, shown only on first launch)
**Screen 1 — Welcome**
- App name + tagline
- Illustration or icon
- CTA: "Get started"

**Screen 2 — How it works**
- 3-step explanation: Select apps → Get interrupted → Stay focused
- CTA: "Sounds good"

**Screen 3 — Permissions setup**
- List of required permissions with grant buttons (one per permission):
  1. Accessibility Service
  2. Display over other apps (`SYSTEM_ALERT_WINDOW`)
  3. App Usage access (`PACKAGE_USAGE_STATS`)
  4. Ignore battery optimization
- Each row shows granted/not granted status
- "Continue" button active only when Accessibility Service + Display overlay are granted (minimum required)
- Usage stats and battery optimization shown as "recommended"

**Screen 4 — Select your first app**
- Searchable list of installed apps (name + icon)
- User selects which apps to monitor
- CTA: "Start WatchMe"
- Saves selected apps to SQLite and completes onboarding

### 5.2 Home Screen
- Greeting: "Hey, [first name if set, else just greeting]"
- Today's total screen time (pulled from `UsageStatsManager`)
- Interrupts today count (from SQLite)
- "Start Focus Session" button → navigates to Focus Session screen
- Quick access to monitored apps list

### 5.3 Focus Session Screen
- Duration selector: 25 min / 45 min / 60 min / Custom
- Optional session name input
- "Start Session" button
- While session is active: shows countdown timer + "End Session" button

### 5.4 Stats Screen
- Total screen time today (large display)
- 7-day bar chart of daily screen time
- Interrupts count today

### 5.5 Settings Screen
- **Monitored Apps** — add/remove apps from the monitored list
- **Mom Voice** — toggle on/off
- **Always-On Mode** — toggle interrupt mode on/off outside focus sessions
- **Permissions** — re-grant any permissions if revoked
- App version number at bottom

---

## 6. Data Models (SQLite)

### `monitored_apps`
```sql
CREATE TABLE monitored_apps (
  id TEXT PRIMARY KEY,          -- UUID
  package_name TEXT NOT NULL,
  app_name TEXT NOT NULL,
  added_at INTEGER NOT NULL      -- Unix timestamp
);
```

### `interrupt_logs`
```sql
CREATE TABLE interrupt_logs (
  id TEXT PRIMARY KEY,           -- UUID
  package_name TEXT NOT NULL,
  triggered_at INTEGER NOT NULL, -- Unix timestamp
  was_dismissed INTEGER NOT NULL, -- 0 = user went in anyway, 1 = user backed off
  session_id TEXT                -- NULL if outside focus session
);
```

### `focus_sessions`
```sql
CREATE TABLE focus_sessions (
  id TEXT PRIMARY KEY,           -- UUID
  session_name TEXT,             -- nullable
  duration_minutes INTEGER NOT NULL,
  start_time INTEGER NOT NULL,   -- Unix timestamp
  end_time INTEGER,              -- NULL if ongoing
  completed INTEGER NOT NULL DEFAULT 0, -- 0 = ended early, 1 = completed
  break_used INTEGER NOT NULL DEFAULT 0, -- 0 = no break taken, 1 = break used
  break_start_time INTEGER       -- NULL if no break taken, Unix timestamp if break was used
);
```

### `app_settings`
```sql
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- Keys: 'mom_voice_enabled', 'always_on_enabled', 'onboarding_complete', 'audio_shuffle_index'
```

> Schema is designed to be cloud-sync-ready for v2 — all records use UUIDs and Unix timestamps.

---

## 7. Android Permissions Required

```xml
<uses-permission android:name="android.permission.BIND_ACCESSIBILITY_SERVICE" />
<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
<uses-permission android:name="android.permission.PACKAGE_USAGE_STATS" tools:ignore="ProtectedPermissions"/>
<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

---

## 8. Out of Scope for v1

The following were considered and explicitly deferred to v2:

- User accounts / cloud sync
- iOS support
- Notification batching
- Bedtime / schedule mode
- Streak or habit tracking
- Website blocking
- Shorts blocking (YouTube Shorts, Instagram Reels feed blocking)
- Parental controls / tamper protection
- Widgets

---

## 9. Known Technical Constraints

- **Accessibility Service on Android 12+:** Some OEMs (Xiaomi, OnePlus, Samsung) aggressively kill background services. The onboarding must guide users to whitelist the app. Provide manufacturer-specific instructions where possible.
- **iOS:** Accessibility Service equivalent does not exist on iOS. iOS v2 will require a different approach (Screen Time API). Do not attempt to port the Kotlin bridge to iOS in v1.
- **Audio on silent mode:** Use `AudioManager.STREAM_ALARM` to ensure mom audio plays even when the phone is on silent. This is intentional.
- **Overlay on Android 13+:** `TYPE_APPLICATION_OVERLAY` requires explicit user permission grant via `Settings.ACTION_MANAGE_OVERLAY_PERMISSION`. This is handled in onboarding.

---

## 10. Audio Asset Checklist (Pre-build)

- [ ] Generate 10 clips on ElevenLabs using a stern Indian female voice
- [ ] Export as `.mp3`, 128kbps, mono
- [ ] Name: `mom_01.mp3` through `mom_10.mp3`
- [ ] Place in: `android/app/src/main/assets/audio/` and `src/assets/audio/`
- [ ] Test playback on device before starting UI work
- [ ] Confirm clips play over silent mode

---

## 11. Design Tokens (Light Theme — v1 only)

> Dark theme is deferred to v2. Build light theme only. All colors below are extracted directly from the finalized design file.

### 11.1 Color Palette

```ts
// src/theme/colors.ts

export const colors = {
  // Core
  primary:    '#BB5C38',   // Terracotta — main CTA buttons, active nav icon, accents
  accent:     '#D98C8C',   // Muted rose — secondary accents, ghost button border, icons
  success:    '#8FAEBE',   // Sage green — success states, positive indicators

  // Backgrounds
  background: '#F3EEE8',   // Warm off-white — main screen background
  surface:    '#F3EEE8',   // Same as background — cards, sheets (slightly elevated via shadow only)

  // Text
  textPrimary:   '#222222', // Near-black — headings, body text
  textSecondary: '#7D2222', // Deep rust — subtext, captions, supporting labels
  textOnPrimary: '#FFFFFF', // White — text on primary-colored buttons

  // Interrupt screen specific
  interruptAppName: '#BB5C38', // Highlighted app name on interrupt screen (e.g. "You opened Instagram")

  // Bottom nav
  navActive:   '#BB5C38',  // Active tab icon + label
  navInactive: '#7D2222',  // Inactive tab icons

  // Borders & dividers
  border: '#E8DDD4',       // Subtle warm border for cards and inputs

  // Focus session timer (on interrupt overlay)
  timerText: '#BB5C38',    // Session timer countdown color

  // Disabled state
  disabled: '#C4B8AE',     // Greyed-out buttons during 5s countdown
};
```

### 11.2 Typography

```ts
// src/theme/typography.ts

export const typography = {
  // All text uses the system default font (no custom font import needed)
  // Weights: 400 (regular), 500 (medium), 700 (bold)

  heading1: { fontSize: 28, fontWeight: '700', color: colors.textPrimary },   // Screen titles
  heading2: { fontSize: 22, fontWeight: '600', color: colors.textPrimary },   // Section headers
  body:     { fontSize: 15, fontWeight: '400', color: colors.textPrimary },   // Body copy
  caption:  { fontSize: 12, fontWeight: '400', color: colors.textSecondary }, // Supporting labels
  label:    { fontSize: 11, fontWeight: '500', letterSpacing: 0.08,
              textTransform: 'uppercase', color: colors.textSecondary },       // Uppercase tags

  // Interrupt screen specific
  interruptQuote:  { fontSize: 20, fontWeight: '600', color: colors.textPrimary, lineHeight: 28 },
  interruptSub:    { fontSize: 14, fontWeight: '400', color: colors.primary },   // "Focus karo beta."
  interruptAppTag: { fontSize: 18, fontWeight: '700', color: colors.interruptAppName }, // App name highlight
};
```

### 11.3 Spacing & Radius

```ts
// src/theme/spacing.ts

export const spacing = {
  xs:  4,
  sm:  8,
  md:  16,
  lg:  24,
  xl:  32,
  xxl: 48,
};

export const radius = {
  sm:   8,
  md:   12,
  lg:   16,
  pill: 50,   // Fully rounded buttons
  card: 16,   // Quote cards, surface cards
};
```

### 11.4 Key Component Specs

**Primary Button**
```
background: #BB5C38
text: #FFFFFF
font: 15px / 500
borderRadius: 50 (pill)
paddingVertical: 14
paddingHorizontal: 24
width: 100% (full width in interrupt screen)
icon: optional, left-aligned (e.g. lock icon on "Back to Focus")
```

**Ghost Button (secondary)**
```
background: transparent
border: 1.5px solid #BB5C38
text: #BB5C38
font: 15px / 500
borderRadius: 50 (pill)
paddingVertical: 14
Same sizing as primary button
```

**Quote Card (interrupt screen)**
```
background: #FFFFFF (light card on warm background)
borderRadius: 16
padding: 20
shadow: subtle — elevation 2 on Android
Contains: quotation mark icon (top-left), body text, colored subtext, heart icon (bottom-left)
```

**Bottom Navigation Bar**
```
4 tabs: Home / Sessions / Stats / Settings
background: #F3EEE8 (same as background, no card elevation)
active: icon + label in #BB5C38
inactive: icon + label in #7D2222 at 60% opacity
tab bar height: 60px
```

### 11.5 Mom Illustration

- Use an **SVG illustration** of the mom character (arms crossed, disapproving expression)
- Import via `react-native-svg` + SVGR (`@svgr/webpack` or Expo plugin)
- Keep 3 expression variants as separate SVG files for future use:
  - `mom_neutral.svg` — default / always-on mode
  - `mom_strict.svg` — focus session block screen
  - `mom_happy.svg` — session completed screen (v2, placeholder only)
- Position: centered, bottom-half of interrupt screen, behind the quote card (quote card overlaps top of illustration)
- Do NOT use a PNG/JPG — SVG only for scalability

### 11.7 Premium Badge

- Visible on the interrupt screen — top right corner
- Tapping it shows a native `Alert` dialog with:
  - Title: "Premium"
  - Message: "Premium features are coming soon. Stay tuned! 🚀"
  - Single button: "Got it"
- No navigation, no paywall, no backend call — alert only
- Badge styling: small pill shape, terracotta border (`#BB5C38`), icon + "Premium" label text in `#BB5C38`, transparent background
- **Do not build any paywall, subscription, or payment flow in v1**

```
┌─────────────────────────────┐
│  [Premium badge — top right]│
│                             │
│  ┌─────────────────────┐    │
│  │ " Quote text here   │    │  ← White card, elevation 2
│  │                     │    │
│  │ Focus karo beta.    │    │  ← primary color subtext
│  │ ♡                   │    │
│  └─────────────────────┘    │
│                             │
│     [Mom SVG illustration]  │  ← Arms crossed, centered
│                             │
│  You opened [AppName]       │  ← AppName in #BB5C38
│  during your focus time     │
│                             │
│  🎯 Focus Session  25:00    │  ← Session info row
│     • Study      remaining  │
│                             │
│  [🔒 Back to Focus        ] │  ← Primary pill button
│  [🕐 5 min Break          ] │  ← Ghost pill button
│                             │
│  [Home][Sessions][Stats][⚙] │  ← Bottom nav
└─────────────────────────────┘
```

---

## 12. Asset Checklist (Pre-build)

- [ ] Export `mom_neutral.svg` and `mom_strict.svg` from design file
- [ ] Confirm SVGs render correctly via `react-native-svg` on Android
- [ ] Generate 10 ElevenLabs `.mp3` clips (see Section 4.5 for script lines)
- [ ] Create `src/theme/colors.ts`, `src/theme/typography.ts`, `src/theme/spacing.ts` as first code files
- [ ] Test primary + ghost button components against palette before building screens

---

*Spec version: 1.1 | Status: Ready for development*
