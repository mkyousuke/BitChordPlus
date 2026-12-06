<div align="center">

<br/>
<br/>

<img src="Logo.png" alt="BitChord+ app icon" width="200" />

# BitChord+ (Mobile & Desktop)

### Enhanced Fork of [BitChord](https://github.com/kushagrasinghx/BitChord) — Android, Windows & macOS

<br/>

[![Latest release](https://img.shields.io/github/v/release/mkyousuke/BitChordPlus?include_prereleases&style=for-the-badge&labelColor=0d1117)](https://github.com/mkyousuke/BitChordPlus/releases)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPLv3-blue.svg?style=for-the-badge&labelColor=0d1117)](LICENSE)
[![Upstream](https://img.shields.io/badge/Upstream-kushagrasinghx%2FBitChord-gray?style=for-the-badge&labelColor=0d1117)](https://github.com/kushagrasinghx/BitChord)

<br/>

[**Download**](#download) · [**Firebase Setup**](#configuration-firebase-connect--replay-cloud) · [**Features**](#features) · [**Upstream Credits**](#support) · [**Disclaimer**](#disclaimer)

</div>

> [!IMPORTANT]
> **Modification & Copyright Notice (GNU GPL v3.0 — Section 5)** :
> **BitChord+** (`mkyousuke/BitChordPlus`) is an unofficial, modified fork of the open-source YouTube Music client **[BitChord](https://github.com/kushagrasinghx/BitChord)** created by **Kushagra Singh ([kushagrasinghx](https://github.com/kushagrasinghx))**.
> This repository preserves the original **GNU General Public License v3.0 ([LICENSE](LICENSE))** in full, and adds modifications (2026, `mkyousuke`): **BitChord+ Connect (PC/macOS ↔ Mobile)**, **Firebase Cloud Replay Sync & Backup**, **Standalone Windows/macOS Desktop Client ([`desktop/`](desktop/))**, **Spotify Canvas / Apple Music Motion Artwork**, and **4 consistent languages (EN / FR / ES / PT)**.

> [!NOTE]
> BitChord+ is not affiliated with, endorsed by, or connected to YouTube or Google in any way. Use it at your own discretion.

---

## Repository Layout (GPL-3.0 Monorepo)

- **`app/` · `shared/` · `sharedUi/` · `wearos/` · `tv/`** : Android application (BitChord fork, **v1.25**).
- **[`desktop/`](desktop/)** : Standalone Desktop application for **Windows (`.exe`) & macOS Apple Silicon (`.app`/`.zip`)** (**v4.3.0**, React + Vite + Node.js server + WebView2 / WKWebView).
- **[`firebase-database.rules.json`](firebase-database.rules.json)** : Official Firebase Realtime Database security rules template to import into your Firebase project.

---

<div align="center">

<img src="Banner.png" alt="BitChord banner" width="100%" />

<h1><a id="features"></a>Features</h1>

<table>
  <tr>
    <td width="54%" valign="top">

#### BitChord+ Additions (PC, macOS & Mobile)

##### Ecosystem, Connect & Cloud
- **BitChord+ Connect (PC / macOS ↔ Android)** — Real-time bidirectional playback control, shared queue syncing, live status mirroring, and exact track & timestamp handoff between devices.
- **BitChord+ Play (SharePlay & Android Auto QR Car Jam)** — Zero-account collaborative playback right from **Android Auto**, the **Android player**, and **Windows Desktop**: scan the live QR code (with optional **AES-GCM 8-character code unlock**), browse/search YouTube Music via the Web App (`https://mkyousuke.github.io/BitChordPlus/play/`) or natively inside BitChord+ (with auto-detected deep links & a persistent **BitChord+ Play** banner), and control/queue tracks on the Host speaker with automatic 1-hour inactivity eviction.
- **Firebase Auth & Cloud Sync** — Email/Password Firebase security (`auth != null`), automatic Cloud Replay backups, **real-time bidirectional Library Sync** (pins, folders, & recency across PC and Android), and unified **PC + Mobile Replay stats**.
- **Onboarding & Auto-Updates** — First-install wizard introducing key features & Firebase setup, plus automatic GitHub update alerts (BitChord+ & upstream BitChord).
- **4 Consistent Languages** — Full English, French, Spanish, and Portuguese UI across both Android and Desktop (including localized YouTube Music `hl` shelves).
- **Android Auto Artwork** — Full album cover resolution and embedded artwork support in Android Auto media cards.

##### Library, Discovery & Metadata
- **Pinning, Folders & Library-Only Recents** — Pin favorite items to the top of your library, organize color-coded playlist folders, drag-and-drop queue & library reordering, sort/deduplicate playlists, and keep Recents scoped strictly to items in your library (with Apple Music artist avatars).
- **Monthly Listeners, Track Stream Counts & Full Discographies** — Live monthly listener counts and per-track stream counts on artist pages, albums, and search results, plus clickable **Albums** and **Singles & EPs** headers to load an artist's full paginated discography.
- **Release Dates, Album Editions & New Releases** — Exact release dates on albums/singles, release years (`YYYY`) on artist discographies, smart album edition grouping (Deluxe / Remastered / Explicit), New Releases screen, and upcoming release reminders.
- **Full Track Credits** — Liquid Glass credits modal/sheet showing performers, writers, producers, release date, label, and ISRC.

##### Visuals, Lyrics & Desktop (`desktop/`)
- **Spotify Noir OLED & Liquid Glass** — Default Spotify Noir OLED theme (`#000000` canvas with optional floating modern player bar), Kawarp audio-reactive WebGL backgrounds, Faithful BitChord fullscreen player, Apple Music animated cover art, fullscreen Spotify Canvas video loops (with offline Canvas caching on Mobile), toggleable cover edge blur, real-time mini-player spectrum, Theme Studio (JSON import/export), and selectable App Icons.
- **Enhanced Lyrics** — Word-by-word karaoke sync, smooth auto-scroll for unsynced lyrics, built-in lyrics translation, sync offset controls (`±100ms`), and shareable PNG Lyrics Cards.
- **Pro Desktop Audio Engine & Tools** — 10-band EQ + preamp, Bass Boost, Reverb, Slowed + Reverb, speed/pitch control, `-14 LUFS` normalization, true Crossfade, output device selector, SponsorBlock skipping, Floating Mini-Player (PiP), offline downloads, Spotify/M3U import, customizable keyboard shortcuts, and `WEB_REMIX` (`yt_ejs`) stream deciphering for explicit / age-restricted tracks.

    </td>
    <td width="46%" valign="top">

#### BitChord Upstream Core ([kushagrasinghx/BitChord](https://github.com/kushagrasinghx/BitChord))
- **Search, browse and play** anything available on YouTube Music.
- **Hi-Res lossless audio** — FLAC/ALAC from a configured module source, with YouTube Music as fallback.
- **Gapless playback with true crossfade**, adjustable 0–12s.
- **Automix [Beta]** — DJ-style transitions with beat-matching and tempo-stretching.
- **Offline downloads** — save tracks with embedded metadata.
- **Local music library & Wearable** integration (`wearos/` & `tv/`).
- **Background playback** via a proper foreground media session.
- **Sign in with Google** — personalized home, playlists, history, and brand channel switching.
- **Spotify playlist integration** & **Scrobbling** to Last.fm and ListenBrainz.
- **Discord Rich Presence** — live track/artist/album and progress.
- **Word-synced lyrics providers** — credit to [binimum](https://github.com/binimum/am-lyrics), [lrc.red](https://lrc.red), [BetterLyrics](https://github.com/better-lyrics/better-lyrics), [LRCLIB](https://lrclib.net), [LyricsPlus](https://github.com/ibratabian17/YouLyPlus), [SimpMusic](https://github.com/maxrave-dev/SimpMusic), [PaxSenix](https://lyrics.paxsenix.org), [Megalobiz](https://www.megalobiz.com), [KuGou](https://www.kugou.com), [Musixmatch](https://www.musixmatch.com), and [Genius](https://genius.com).
- **Bit-perfect USB DAC output** (credit to [Mornye](https://github.com/mornyeapp/Mornye)), playback speed control, skip silence, sleep timer, system equalizer, and Stats for Nerds.

    </td>
  </tr>
</table>

</div>

---

<a id="configuration-firebase-connect--replay-cloud"></a>
## Firebase Setup (Connect & Cloud Replay)

By default, **no personal Firebase database is hardcoded**: every user creates their own **free Firebase Spark project** so listening history, Replay backups, and Connect sessions remain completely private.

Follow these 5 simple steps:

1. **Create a free project**: Open the [Firebase Console](https://console.firebase.google.com) → **Create a project**.
2. **Enable Realtime Database**: Go to **Build → Realtime Database → Create Database**.
   - Copy your database URL (`https://<your-project>-default-rtdb.firebaseio.com`).
   - Under the **Rules** tab, publish these rules (or import [`firebase-database.rules.json`](firebase-database.rules.json)):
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
         "play": {
           ".read": false,
           ".write": false,
           "$sessionCode": {
             ".read": "$sessionCode.length >= 6 && $sessionCode.length <= 16",
             ".write": "$sessionCode.length >= 6 && $sessionCode.length <= 16",
             "members": {
               "$guestId": {
                 ".validate": "!newData.exists() || (newData.hasChildren(['id', 'name']) && newData.child('id').isString() && newData.child('id').val().length <= 64 && newData.child('name').isString() && newData.child('name').val().length <= 40)"
               }
             },
             "cmd": {
               "$cmdId": {
                 ".validate": "!newData.exists() || (newData.hasChildren(['type', 'at']) && newData.child('type').isString() && newData.child('type').val().length <= 24 && newData.child('at').isNumber())"
               }
             },
             "searchReq": {
               "$reqId": {
                 ".validate": "!newData.exists() || (newData.hasChildren(['q', 'at']) && newData.child('q').isString() && newData.child('q').val().length <= 120 && newData.child('at').isNumber())"
               }
             },
             "searchRes": {
               "$reqId": {
                 ".validate": "!newData.exists() || (newData.hasChildren(['at']) && newData.child('at').isNumber())"
               }
             }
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
3. **Enable Email / Password Authentication**:
   - Go to **Build → Authentication → Sign-in method** → enable **Email/Password**.
   - Create your account (or click **Create account** directly inside BitChord+).
4. **Copy your Firebase Web API Key**:
   - Click the gear icon **Project settings (⚙️) → General** → copy the **Web API Key** (`AIzaSy...`). *(If it is not shown yet, register a Web app `</>` on that same page.)*
5. **Sign in on all your devices (PC & Mobile)**:
   - Open **Settings → BitChord+ → Firebase Authentication** on each device.
   - Enter your **Firebase RTDB URL**, **Firebase Web API Key**, **Email**, and **Password**, then sign in.
   - Use the **same Firebase account** and **same Connect Room Code** across your PC/Mac and Android devices.

---

<div align="center">

<h1><a id="download"></a>Download</h1>

<a href="https://github.com/mkyousuke/BitChordPlus/releases" target="_blank" rel="noopener noreferrer"><img src="https://cdn.jsdelivr.net/gh/JMcrafter26/badges@main/src/assets/supported/android/cozy.svg" alt="Download BitChord+ Releases" height="55"/></a>

- **Android (APK)** : [BitChord+ Releases](https://github.com/mkyousuke/BitChordPlus/releases) (`v1.25`)
- **Windows (Standalone `.exe`) & macOS Apple Silicon (`.zip`)** : [BitChord+ Releases](https://github.com/mkyousuke/BitChordPlus/releases) (`desktop-v4.3.0`)

</div>

---

<div align="center">

<h1><a id="support"></a>Support Upstream BitChord Author</h1>

This fork is built upon the original work of **Kushagra Singh (`kushagrasinghx`)** on **[kushagrasinghx/BitChord](https://github.com/kushagrasinghx/BitChord)**. If you enjoy BitChord, please support the original author:

<a href="https://ko-fi.com/kushagrasinghx" target="_blank" rel="noopener noreferrer"><img src="https://cdn.jsdelivr.net/gh/JMcrafter26/badges@main/src/assets/donate/kofi-singular-alt/cozy.svg" alt="Support original author on Ko-fi" height="55"/></a>
<a href="https://paypal.me/kuxhagrasingh" target="_blank" rel="noopener noreferrer"><img src="https://cdn.jsdelivr.net/gh/JMcrafter26/badges@main/src/assets/donate/paypal-plural/cozy.svg" alt="Support original author on PayPal" height="55"/></a>

</div>

---

<div align="center">

<h1><a id="disclaimer"></a>Disclaimer & Legal Notice</h1>

BitChord / BitChord+ is an independent, community-driven third-party audio player and client. It is **not** associated with Google LLC, YouTube Music, Spotify, Apple, or any of their parent companies.

* **No Media Hosting:** BitChord+ does not host, upload, or store copyrighted music files.
* **Copyleft (GPLv3):** Distributed free of charge with **NO WARRANTY** under the **GNU General Public License v3.0**. Any redistribution or derivative work must preserve upstream copyright notices and be released with Corresponding Source under GPLv3.

</div>

---

<div align="center">

<h1><a id="license"></a>License</h1>

Copyright © 2025–2026 **Kushagra Singh** ([kushagrasinghx/BitChord](https://github.com/kushagrasinghx/BitChord)) · Fork modifications © 2026 **mkyousuke** ([mkyousuke/BitChordPlus](https://github.com/mkyousuke/BitChordPlus)).  
This project is licensed under the **GNU General Public License v3.0 (GPLv3)**. See the [LICENSE](LICENSE) file for details.

</div>
