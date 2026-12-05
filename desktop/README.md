# BitChord+ Desktop (Windows & macOS)

Standalone desktop client (React + Vite + local Node.js backend + WebView2 / WKWebView) for YouTube Music, built as the companion to **BitChord+ Mobile**.

## Key Features

- **Spotify Noir OLED & Liquid Glass**: Default Spotify Noir OLED theme (`#000000` canvas, optional floating modern player bar), Faithful BitChord fullscreen player, Apple Music animated covers & artist avatars, fullscreen Spotify Canvas, optional cover edge blur toggle, and seamless Audio / Official Video switching.
- **Pro Audio Engine**: 10-band EQ + preamp, Bass Boost, Reverb, Crossfade, `-14 LUFS` loudness normalization, SponsorBlock, audio-only preference, `WEB_REMIX` (`yt_ejs`) stream deciphering for explicit/age-restricted tracks, and persistent volume.
- **Lyrics & Track Credits**: Word-synced and auto-scrolling unsynced lyrics, built-in translation, and Liquid Glass credits modal (performers, writers, release date, label, ISRC).
- **Library, Pinning, Folders & Discographies**: Pinning items to the top of your library, custom playlist folders, sorting/deduplication, strict Library-only recents, clickable full artist discographies, full right-click context menu, and YouTube Music playlist management.
- **BitChord+ Connect & Cloud Sync**: Real-time multi-device playback handoff (PC/Mac ↔ Mobile) + bidirectional Firebase Realtime Database Library Sync & Replay stats sync.

## Installation & Development

```bash
npm install
npm run dev
```

Or run the production bundle with its local backend:

```bash
npm run build
npm run server
```

## Building Native Binaries

- **Windows (Standalone `.exe`)**:
  ```bash
  npm run build:exe
  ```
- **macOS Apple Silicon (`.app` & `.zip`)**:
  ```bash
  npm run build:macos
  npm run verify:macos
  ```

<a id="configuration-firebase-connect--replay-cloud"></a>
## Firebase Setup (Connect & Cloud Replay)

By default, no personal Firebase database is preconfigured: **every user uses their own free Firebase Spark project** so listening history and Connect sessions stay private.

1. **Create a free project**: Open [Firebase Console](https://console.firebase.google.com) → **Create a project**.
2. **Enable Realtime Database**: Go to **Build → Realtime Database → Create Database**, copy the URL (`https://<your-project>-default-rtdb.firebaseio.com`), and apply these rules (or import `firebase-database.rules.json`):
   ```json
   {
     "rules": {
       ".read": false,
       ".write": false,
       "backups": {
         "$backupId": {
           ".read": "auth != null",
           ".write": "auth != null"
         }
       },
       "rooms": {
         "$roomCode": {
           ".read": "auth != null && $roomCode.length >= 4 && $roomCode.length <= 32",
           ".write": "auth != null && $roomCode.length >= 4 && $roomCode.length <= 32"
         }
       }
     }
   }
   ```
3. **Enable Email / Password Sign-In**: Go to **Build → Authentication → Sign-in method** → enable **Email/Password**.
4. **Copy the Web API Key**: Under **Project settings → General**, copy your **Web API Key** (`AIzaSy...`). *(Add a `</>` Web App if none is listed yet.)*
5. **Sign in on PC & Mobile**: Open **Settings → BitChord+ → Firebase Authentication**, enter your RTDB URL, Web API Key, Email & Password, and use the same account + Room Code across devices.
