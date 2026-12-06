import * as h from "react";
import * as Ji from "react";
import { createPortal } from "react-dom";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import {
  AppContext,
  filterValidArtists,
  formatArtists,
  normalizeFirebaseArray,
  resolveAndOpenAlbum,
  resolveAndOpenArtist,
} from "./app-context.js";
import { audioEngine } from "./audio-pro.js";
import { AudioVisualizer, MiniSpectrum, VISUALIZER_MODES } from "../features/AudioVisualizer.jsx";
import { SleepTimerMenu } from "../features/SleepTimerMenu.jsx";
import { MiniPlayerToolsMenu } from "../features/MiniPlayerToolsMenu.jsx";
import { LyricsEnhancements } from "../features/LyricsEnhancements.jsx";
import { ThemeStudio, DEFAULT_CUSTOM_THEME } from "../features/ThemeStudio.jsx";
import { UpdateBanner } from "../features/UpdateBanner.jsx";
import { OnboardingModal } from "../features/OnboardingModal.jsx";
import { SUPPORTED_LANGS, trText, useI18n } from "./i18n.js";
import { jsx as i18nJsx, jsxs as i18nJsxs } from "./jsx-i18n-runtime.js";
const EqualizerModal = h.lazy(() =>
  import("../features/EqualizerModal.jsx").then((m) => ({ default: m.EqualizerModal })),
);
const MiniPlayerPiP = h.lazy(() =>
  import("../features/MiniPlayerPiP.jsx").then((m) => ({ default: m.MiniPlayerPiP })),
);
const IntegrationsPanel = h.lazy(() =>
  import("../features/IntegrationsPanel.jsx").then((m) => ({ default: m.IntegrationsPanel })),
);
const StatsPage = h.lazy(() =>
  import("../features/StatsPage.jsx").then((m) => ({ default: m.StatsPage })),
);
const DownloadsPage = h.lazy(() =>
  import("../features/DownloadsPage.jsx").then((m) => ({ default: m.DownloadsPage })),
);
import {
  PlaylistToolbar,
  ImportPlaylistModal,
  sortAndFilterPlaylistTracks,
} from "../features/PlaylistTools.jsx";
import {
  ShortcutsModal,
  DEFAULT_SHORTCUTS,
  IS_MAC,
  loadShortcuts,
  matchesShortcut,
} from "../features/ShortcutsModal.jsx";
import { ProEffectsSync } from "../features/ProEffectsSync.jsx";
import { RightNowPlayingPanel } from "../features/RightNowPlayingPanel.jsx";
import { BitChordFaithfulPlayer } from "../features/BitChordFaithfulPlayer.jsx";
import { TitleBarHeader } from "../features/TitleBarHeader.jsx";
import { LibrarySidebar } from "../features/LibrarySidebar.jsx";
import { ConfirmModal } from "../features/ConfirmModal.jsx";
import { PlayerTrackMenu } from "../features/PlayerTrackMenu.jsx";
import { openPlayerTrackMenu, syncPlayerMediaTrack } from "./player-media-store.js";
import { isLibraryPinned, toggleLibraryPin } from "../features/LibraryPins.js";
import {
  notifyLibraryCatalogMutated,
  REMOTE_CATALOG_EVENT,
} from "../features/FirebaseLibrarySync.js";
import {
  MusicVideoStage,
  SpotifyCanvasVideo,
  useSpotifyCanvas,
  useTrackVideo,
  VIDEO_QUALITY_OPTIONS,
} from "../features/SpotifyCanvas.jsx";
import {
  LibrarySearchLoupe,
  normalizePlaylistId,
  PlaylistFolderAssignButton,
  PlaylistFolderCard,
  PlaylistFolderModal,
  SidebarFolderGroup,
  stripSearchAccents,
  usePlaylistFolders,
} from "../features/PlaylistFolders.jsx";
import { YTMConnectButton } from "../features/YTMConnect.jsx";
import {
  BitChordPlayBanner,
  BitChordPlayBridgeSync,
  BitChordPlayModal,
  bitChordPlayEngine,
  useBitChordPlay,
} from "../features/BitChordPlay.jsx";
import { AppleMotionVideo } from "../features/AppleMotionVideo.jsx";
const TrackCreditsModal = h.lazy(() =>
  import("../features/TrackCreditsModal.jsx").then((m) => ({ default: m.TrackCreditsModal })),
);
import {
  ArrowDown as I1,
  ArrowDownToLine as ProArrowDownToLine,
  ArrowUp as F1,
  ArrowUpToLine as ProArrowUpToLine,
  BarChart3 as ProBarChart3,
  Bookmark as B0,
  Check as of,
  ChevronDown as xf,
  ChevronLeft as Ec,
  ChevronRight as tu,
  ChevronUp as np,
  ChevronsDown as ProChevronsDown,
  ChevronsUp as ProChevronsUp,
  Chrome as sp,
  CircleCheck as ff,
  CirclePlus as rp,
  Compass as fp,
  Disc3 as df,
  Download as Ws,
  Ellipsis as hf,
  ExternalLink as eu,
  Film as ProFilm,
  FolderPlus as ProFolderPlus,
  GripVertical as pp,
  HardDrive as ProHardDrive,
  Headphones as ProHeadphones,
  Heart as Sf,
  History as jf,
  House as Sp,
  Info as ProInfo,
  Infinity as Tp,
  Keyboard as ProKeyboard,
  KeyRound as E0,
  Library as zp,
  ListEnd as Ap,
  ListMusic as Ta,
  ListPlus as Tf,
  LoaderCircle as al,
  LogOut as Y0,
  Maximize2 as Op,
  MicOff as Up,
  MicVocal as G0,
  Minimize2 as ProMinimize2,
  Minus as Hp,
  Music as wc,
  PanelLeftClose as Gp,
  PanelLeftOpen as Xp,
  PanelRight as ProPanelRight,
  Pause as _c,
  Pencil as ProPencil,
  Pin as BcPin,
  PinOff as BcPinOff,
  Play as rl,
  Plus as Rc,
  Radio as Oc,
  RefreshCw as Dl,
  Repeat1 as V0,
  Repeat as X0,
  RotateCcw as Pp,
  Search as Pn,
  Settings as lv,
  Shuffle as zn,
  SkipBack as Q0,
  SkipForward as $0,
  Sliders as ProSliders,
  Star as Dc,
  Trash2 as Uc,
  Upload as ProUpload,
  UserPlus as Z0,
  UserRound as ei,
  Users as mf,
  Volume1 as K0,
  Volume2 as I0,
  VolumeX as J0,
  X as ni,
} from "lucide-react";

const i = { Fragment, jsx: i18nJsx, jsxs: i18nJsxs };
const ot = (obj, key, value) =>
  key in obj
    ? Object.defineProperty(obj, key, {
        enumerable: true,
        configurable: true,
        writable: true,
        value,
      })
    : (obj[key] = value);

function Nn(c) {
  const f = Math.max(0, Math.floor(c || 0)),
    y = Math.floor(f / 3600),
    o = Math.floor((f % 3600) / 60),
    b = f % 60;
  return y > 0
    ? `${y}:${String(o).padStart(2, "0")}:${String(b).padStart(2, "0")}`
    : `${o}:${String(b).padStart(2, "0")}`;
}
function F0(c) {
  return !c || c <= 0
    ? ""
    : c >= 1e9
      ? `${(c / 1e9).toFixed(1).replace(".", ",").replace(/,0$/, "")} Md`
      : c >= 1e6
        ? `${(c / 1e6).toFixed(1).replace(".", ",").replace(/,0$/, "")} M`
        : c >= 1e3
          ? `${(c / 1e3).toFixed(1).replace(".", ",").replace(/,0$/, "")} k`
          : String(c);
}
function normStatsStr(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function extractYtmListenerShort(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return "";
  const m = /^([\d.,\s]+?)\s*(Md|M|B|K|k|m)?(?:\s|$)/i.exec(
    txt.replace(/[\u00a0\u202f]/g, " "),
  );
  if (!m) return txt.split(" ")[0] || "";
  const num = m[1].trim().replace(/\./g, ",").replace(/,+$/, "");
  const unit = String(m[2] || "").trim();
  return unit ? `${num} ${unit}` : num;
}
function lookupAlbumStatsMap(map, title) {
  if (!map || !title) return null;
  const raw = String(title || "");
  const noFeat = raw.replace(
    /\s*[\(\[]\s*(?:feat\.?|ft\.?|avec|featuring|with)\b[^)\]]*[\)\]]/gi,
    " ",
  );
  const stripped = raw.replace(/\s*[\(\[][^)\]]*[\)\]]/g, " ");
  for (const key of [normStatsStr(raw), normStatsStr(noFeat), normStatsStr(stripped)]) {
    if (key && map[key]) return map[key];
  }
  return null;
}
async function fetchSpotifyTrackCounts(tracks, fallbackArtist = "", signal = undefined) {
  const out = {};
  if (!Array.isArray(tracks) || tracks.length === 0) return out;
  for (let idx = 0; idx < tracks.length; idx += 60) {
    if (signal?.aborted) break;
    const batch = tracks.slice(idx, idx + 60).map((t) => ({
      id: t.id,
      title: t.title,
      artist:
        Array.isArray(t.artists) && t.artists.length > 0
          ? t.artists.map((a) => a.name).filter(Boolean).join(", ")
          : fallbackArtist,
      album: t.album?.name || "",
    }));
    const res = await fetch("/api/spotify-stats/tracks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tracks: batch }),
      signal,
    });
    if (!res.ok) continue;
    const data = await res.json().catch(() => null);
    if (data?.configured === false) break;
    if (data?.counts) Object.assign(out, data.counts);
  }
  return out;
}
function W0(c, f = 544) {
  return c
    ? c.includes("googleusercontent.com") || c.includes("ggpht.com")
      ? c
          .replace(/=w\d+-h\d+[^&?]*/i, `=w${f}-h${f}-l90-rj`)
          .replace(/=s\d+[^&?]*/i, `=s${f}-c-k-c0x00ffffff-no-rj`)
      : c
    : "";
}
function $t(c, f = 544) {
  if (!c || c.length === 0) return "";
  const y = [...c].sort((b, C) => b.width - C.width),
    o = y.find((b) => b.width >= f) || y[y.length - 1];
  return W0((o == null ? void 0 : o.url) || "", f);
}
function vt(c) {
  return c
    ? c.startsWith("/") || c.startsWith("data:") || c.startsWith("blob:")
      ? c
      : `/api/art?url=${encodeURIComponent(c)}`
    : "";
}
function Ga(c) {
  const f = [...c];
  for (let y = f.length - 1; y > 0; y -= 1) {
    const o = Math.floor(Math.random() * (y + 1));
    [f[y], f[o]] = [f[o], f[y]];
  }
  return f;
}
const nt = audioEngine,
  yf = [
    {
      id: "spotify-noir",
      name: "Noir Spotify",
      blurb:
        "Noir pur OLED avec panneaux sombres arrondis, contraste élevé et barre de lecture pleine largeur.",
      accent: "#ffffff",
      swatch: ["#000000", "#121212"],
      background: {
        mode: "solid",
        pageBg: "solid",
        solid: "#000000",
        intensity: 0,
        saturation: 1,
        speed: 0,
        scale: 1,
        npDim: 0.72,
        pageDim: 0.4,
        reactive: 0,
        scrim: 0.15,
      },
      lyrics: {
        weight: 700,
        size: 1.16,
        lineGap: 0.86,
        anchor: 0.34,
        fill: "line",
        activeAlpha: 0.52,
        inactiveAlpha: 0.5,
        pastAlpha: 0.46,
        sungColor: "#ffffff",
        blur: 0,
        blurScope: "all",
        glow: 0,
        activeScale: 1.02,
        lift: 0,
        centered: !1,
      },
      cover: {
        layout: "split",
        side: "left",
        shape: "rounded",
        radius: 12,
        spinSecs: 55,
        shadow: 0.5,
        glow: 0,
      },
      chrome: {
        glass: 0.85,
        radius: 12,
        cardRadius: 8,
        thumbRadius: 6,
        sidebarAlpha: 0.96,
        barAlpha: 1,
        playerBar: "docked",
        navStyle: "pill",
      },
    },
    {
      id: "apple-music",
      name: "Apple Music",
      blurb:
        "Fond immersif fluide issu de la pochette, paroles Apple Music nettes et file d’attente assortie.",
      accent: "#fa233b",
      swatch: ["#8a1024", "#0f4c9c"],
      background: {
        mode: "kawarp",
        pageBg: "same",
        solid: "#0c0a0e",
        intensity: 0.78,
        saturation: 1.55,
        speed: 0.55,
        scale: 1.48,
        npDim: 0.84,
        pageDim: 0.44,
        reactive: 0.55,
        scrim: 0.16,
      },
      lyrics: {
        weight: 700,
        size: 1.16,
        lineGap: 0.86,
        anchor: 0.34,
        fill: "line",
        activeAlpha: 0.52,
        inactiveAlpha: 0.5,
        pastAlpha: 0.46,
        sungColor: "#ffffff",
        blur: 0,
        blurScope: "all",
        glow: 0,
        activeScale: 1.02,
        lift: 0,
        centered: !1,
      },
      cover: {
        layout: "split",
        side: "left",
        shape: "rounded",
        radius: 14,
        spinSecs: 55,
        shadow: 0.58,
        glow: 0,
      },
      chrome: {
        glass: 1.15,
        radius: 18,
        cardRadius: 10,
        thumbRadius: 7,
        sidebarAlpha: 0.26,
        barAlpha: 0.86,
        playerBar: "floating",
        navStyle: "pill",
      },
    },
    {
      id: "bitchord",
      name: "BitChord",
      blurb:
        "Capsule dépolie BitChord 2.0, vagues Kawarp chaleureuses et flou de profondeur sur les paroles.",
      accent: "#ff0033",
      swatch: ["#0c0a0e", "#ff0033"],
      background: {
        mode: "kawarp",
        pageBg: "same",
        solid: "#0c0a0e",
        intensity: 1,
        saturation: 1.5,
        speed: 1,
        scale: 1.2,
        npDim: 0.85,
        pageDim: 0.5,
        reactive: 1,
        scrim: 0.3,
      },
      lyrics: {
        weight: 700,
        size: 1.42,
        lineGap: 0.6,
        anchor: 0.43,
        fill: "sweep",
        activeAlpha: 0.3,
        inactiveAlpha: 0.3,
        pastAlpha: 0,
        sungColor: "#ffffff",
        blur: 2,
        blurScope: "upcoming",
        glow: 0,
        activeScale: 1.05,
        lift: 3,
        centered: !1,
      },
      cover: {
        layout: "split",
        side: "left",
        shape: "rounded",
        radius: 12,
        spinSecs: 55,
        shadow: 0.55,
        glow: 0,
      },
      chrome: {
        glass: 1,
        radius: 18,
        cardRadius: 8,
        thumbRadius: 6,
        sidebarAlpha: 0.28,
        barAlpha: 0.88,
        playerBar: "floating",
        navStyle: "pill",
      },
    },
    {
      id: "better-ytm",
      name: "BitChord+ Glow",
      blurb:
        "Paroles dynamiques, pochette lumineuse, vagues réactives intenses et accents Rouge YouTube.",
      accent: "#ff0033",
      swatch: ["#120309", "#ff0033"],
      background: {
        mode: "kawarp",
        pageBg: "solid",
        solid: "#000000",
        intensity: 1,
        saturation: 2,
        speed: 2.6,
        scale: 1.25,
        npDim: 0.5,
        pageDim: 0.25,
        reactive: 2.6,
        scrim: 0.25,
      },
      lyrics: {
        weight: 700,
        size: 1.33,
        lineGap: 1,
        anchor: 0.43,
        fill: "sweep",
        activeAlpha: 0.35,
        inactiveAlpha: 0.3,
        pastAlpha: 0.22,
        sungColor: "#ffffff",
        blur: 0,
        blurScope: "all",
        glow: 0.2,
        activeScale: 1.06,
        lift: 4,
        centered: !1,
      },
      cover: {
        layout: "split",
        side: "left",
        shape: "rounded",
        radius: 16,
        spinSecs: 55,
        shadow: 0.3,
        glow: 0.55,
      },
      chrome: {
        glass: 0.7,
        radius: 10,
        cardRadius: 10,
        thumbRadius: 8,
        sidebarAlpha: 0.24,
        barAlpha: 0.82,
        playerBar: "floating",
        navStyle: "accent",
      },
    },
    {
      id: "clarity",
      name: "Clarity",
      blurb:
        "Verre liquide épuré, typographie audacieuse, contrôles flottants et halo apaisant.",
      accent: "#ff3b5c",
      swatch: ["#101218", "#3ec6ff"],
      background: {
        mode: "kawarp",
        pageBg: "static",
        solid: "#0c0a0e",
        intensity: 0.9,
        saturation: 1.8,
        speed: 1.1,
        scale: 1.24,
        npDim: 0.6,
        pageDim: 0.52,
        reactive: 1.1,
        scrim: 0.3,
      },
      lyrics: {
        weight: 700,
        size: 1.44,
        lineGap: 0.6,
        anchor: 0.43,
        fill: "sweep",
        activeAlpha: 0.28,
        inactiveAlpha: 0.22,
        pastAlpha: 0,
        sungColor: "#ffffff",
        blur: 2,
        blurScope: "upcoming",
        glow: 0.12,
        activeScale: 1.05,
        lift: 3,
        centered: !1,
      },
      cover: {
        layout: "split",
        side: "left",
        shape: "rounded",
        radius: 24,
        spinSecs: 55,
        shadow: 0.35,
        glow: 0.15,
      },
      chrome: {
        glass: 1.4,
        radius: 16,
        cardRadius: 12,
        thumbRadius: 6,
        sidebarAlpha: 0.16,
        barAlpha: 0.86,
        playerBar: "floating",
        navStyle: "pill",
      },
    },
    {
      id: "vinyl-spin",
      name: "Disque vinyle",
      blurb:
        "Platine vinyle rotative classique avec sillons à côté des paroles karaoké fluides.",
      accent: "#ff0033",
      swatch: ["#16131a", "#f59e0b"],
      background: {
        mode: "kawarp",
        pageBg: "same",
        solid: "#0c0a0e",
        intensity: 0.85,
        saturation: 1.45,
        speed: 0.8,
        scale: 1.2,
        npDim: 0.72,
        pageDim: 0.45,
        reactive: 0.9,
        scrim: 0.35,
      },
      lyrics: {
        weight: 700,
        size: 1.35,
        lineGap: 0.65,
        anchor: 0.43,
        fill: "sweep",
        activeAlpha: 0.32,
        inactiveAlpha: 0.32,
        pastAlpha: 0.18,
        sungColor: "#ffffff",
        blur: 1.5,
        blurScope: "upcoming",
        glow: 0.1,
        activeScale: 1.04,
        lift: 3,
        centered: !1,
      },
      cover: {
        layout: "split",
        side: "left",
        shape: "record",
        radius: 999,
        spinSecs: 36,
        shadow: 0.65,
        glow: 0.25,
      },
      chrome: {
        glass: 1,
        radius: 18,
        cardRadius: 8,
        thumbRadius: 6,
        sidebarAlpha: 0.3,
        barAlpha: 0.88,
        playerBar: "floating",
        navStyle: "bar",
      },
    },
    {
      id: "burn",
      name: "Burn",
      blurb:
        "Pochette plein écran sous un voile ardent avec lueur chaude sur le texte chanté.",
      accent: "#ff8a00",
      swatch: ["#2b0b12", "#ff8a00"],
      background: {
        mode: "cover_fullbleed",
        pageBg: "solid",
        solid: "#151116",
        intensity: 0.8,
        saturation: 1.1,
        speed: 1,
        scale: 1.1,
        npDim: 0.48,
        pageDim: 0.4,
        reactive: 0.8,
        scrim: 0.68,
      },
      lyrics: {
        weight: 600,
        size: 1.22,
        lineGap: 0.5,
        anchor: 0.43,
        fill: "sweep",
        activeAlpha: 0.45,
        inactiveAlpha: 0.5,
        pastAlpha: 0,
        sungColor: "#ffcf86",
        blur: 0,
        blurScope: "all",
        glow: 0.75,
        activeScale: 1.05,
        lift: 2,
        centered: !1,
      },
      cover: {
        layout: "split",
        side: "left",
        shape: "rounded",
        radius: 26,
        spinSecs: 55,
        shadow: 0.1,
        glow: 0.4,
      },
      chrome: {
        glass: 0.75,
        radius: 14,
        cardRadius: 8,
        thumbRadius: 6,
        sidebarAlpha: 0.34,
        barAlpha: 0.78,
        playerBar: "floating",
        navStyle: "accent",
      },
    },
    {
      id: "lucid",
      name: "Lucid",
      blurb:
        "Mode cinéma centré sur les paroles avec fond tamisé et typographie aérienne.",
      accent: "#7c8cff",
      swatch: ["#090b16", "#7c8cff"],
      background: {
        mode: "kawarp",
        pageBg: "same",
        solid: "#090a0f",
        intensity: 0.9,
        saturation: 1.6,
        speed: 0.9,
        scale: 1.2,
        npDim: 0.65,
        pageDim: 0.45,
        reactive: 1.2,
        scrim: 0.42,
      },
      lyrics: {
        weight: 700,
        size: 1.45,
        lineGap: 0.75,
        anchor: 0.45,
        fill: "sweep",
        activeAlpha: 0.25,
        inactiveAlpha: 0.25,
        pastAlpha: 0.15,
        sungColor: "#ffffff",
        blur: 2,
        blurScope: "all",
        glow: 0.25,
        activeScale: 1.06,
        lift: 3,
        centered: !0,
      },
      cover: {
        layout: "lyrics_only",
        side: "left",
        shape: "rounded",
        radius: 16,
        spinSecs: 55,
        shadow: 0.5,
        glow: 0.2,
      },
      chrome: {
        glass: 1.15,
        radius: 18,
        cardRadius: 10,
        thumbRadius: 6,
        sidebarAlpha: 0.24,
        barAlpha: 0.86,
        playerBar: "floating",
        navStyle: "pill",
      },
    },
    {
      id: "minimal",
      name: "Minimal",
      blurb:
        "Fond obsidienne net avec barre de lecture ancrée et léger halo d’accentuation.",
      accent: "#ff0033",
      swatch: ["#0c0a0e", "#383440"],
      background: {
        mode: "accent_gradient",
        pageBg: "solid",
        solid: "#0c0a0e",
        intensity: 0,
        saturation: 1,
        speed: 0,
        scale: 1,
        npDim: 0.55,
        pageDim: 0.4,
        reactive: 0,
        scrim: 0.25,
      },
      lyrics: {
        weight: 600,
        size: 1.28,
        lineGap: 0.55,
        anchor: 0.43,
        fill: "word",
        activeAlpha: 0.35,
        inactiveAlpha: 0.35,
        pastAlpha: 0.22,
        sungColor: "#ffffff",
        blur: 0,
        blurScope: "all",
        glow: 0,
        activeScale: 1.03,
        lift: 1,
        centered: !1,
      },
      cover: {
        layout: "cover_hero",
        side: "left",
        shape: "rounded",
        radius: 10,
        spinSecs: 55,
        shadow: 0.4,
        glow: 0,
      },
      chrome: {
        glass: 0.9,
        radius: 10,
        cardRadius: 8,
        thumbRadius: 6,
        sidebarAlpha: 0.42,
        barAlpha: 0.92,
        playerBar: "docked",
        navStyle: "bar",
      },
    },
  ],
  gf = [
    {
      id: "system",
      label: "Système / Inter",
      css: "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif",
    },
    {
      id: "google-sans",
      label: "Google Sans Flex",
      css: "'Google Sans Flex', 'Inter', sans-serif",
    },
    { id: "dm-sans", label: "DM Sans", css: "'DM Sans', 'Inter', sans-serif" },
    { id: "figtree", label: "Figtree", css: "'Figtree', 'Inter', sans-serif" },
    {
      id: "instrument",
      label: "Instrument Sans",
      css: "'Instrument Sans', 'Inter', sans-serif",
    },
  ];
function ti(c) {
  return yf.find((f) => f.id === c) || yf[0];
}
function gv(c) {
  return (gf.find((f) => f.id === c) || gf[0]).css;
}
function pv(c, f, y) {
  ((c /= 255), (f /= 255), (y /= 255));
  const o = Math.max(c, f, y),
    b = Math.min(c, f, y),
    C = (o + b) / 2;
  let B = 0,
    U = 0;
  if (o !== b) {
    const D = o - b;
    switch (((U = C > 0.5 ? D / (2 - o - b) : D / (o + b)), o)) {
      case c:
        B = (f - y) / D + (f < y ? 6 : 0);
        break;
      case f:
        B = (y - c) / D + 2;
        break;
      case y:
        B = (c - f) / D + 4;
        break;
    }
    B /= 6;
  }
  return [B, U, C];
}
function vv(c, f, y) {
  const o = (D, j, q) => (
    q < 0 && (q += 1),
    q > 1 && (q -= 1),
    q < 0.16666666666666666
      ? D + (j - D) * 6 * q
      : q < 0.5
        ? j
        : q < 0.6666666666666666
          ? D + (j - D) * (0.6666666666666666 - q) * 6
          : D
  );
  let b, C, B;
  if (f === 0) b = C = B = y;
  else {
    const D = y < 0.5 ? y * (1 + f) : y + f - y * f,
      j = 2 * y - D;
    ((b = o(j, D, c + 1 / 3)), (C = o(j, D, c)), (B = o(j, D, c - 1 / 3)));
  }
  const U = (D) =>
    Math.round(Math.max(0, Math.min(255, D * 255)))
      .toString(16)
      .padStart(2, "0");
  return `#${U(b)}${U(C)}${U(B)}`;
}
const w0 = new Map();
async function bv(c, f = "#ff0033") {
  if (!c) return f;
  const y = w0.get(c);
  if (y) return y;
  try {
    const o = new Image();
    ((o.crossOrigin = "anonymous"),
      await new Promise((ee, ye) => {
        ((o.onload = () => ee()),
          (o.onerror = () => ye(new Error("Image load error"))),
          (o.src = vt(c)));
      }));
    const b = document.createElement("canvas");
    ((b.width = 24), (b.height = 24));
    const C = b.getContext("2d");
    if (!C) return f;
    C.drawImage(o, 0, 0, 24, 24);
    const B = C.getImageData(0, 0, 24, 24).data;
    let U = -1,
      D = null;
    for (let ee = 0; ee < B.length; ee += 4) {
      const ye = B[ee],
        w = B[ee + 1],
        _ = B[ee + 2],
        [ue, se, P] = pv(ye, w, _);
      if (P < 0.14 || P > 0.88) continue;
      const pe = se * (1 - Math.abs(P - 0.54));
      pe > U && ((U = pe), (D = [ue, se, P]));
    }
    if (!D || U < 0.12) return f;
    const [j, q, m] = D,
      S = vv(
        j,
        Math.min(0.95, Math.max(0.62, q)),
        Math.min(0.68, Math.max(0.52, m)),
      );
    return (w0.set(c, S), S);
  } catch {
    return f;
  }
}
const Cf = "ytm_bc_v1_";
function kc(c) {
  const f = String(c || "")
    .trim()
    .replace(/^VL/, "");
  return f === "LM" || f === "FEmusic_liked_videos";
}
function pf(c) {
  return c.target.kind === "playlist" && kc(c.target.id);
}
function xv(c, f) {
  return c.target.kind === "playlist" ||
    c.target.kind === "album" ||
    c.target.kind === "artist"
    ? `${c.target.kind}:${c.target.id.replace(/^VL/, "")}`
    : c.target.kind === "song"
      ? `song:${c.target.track.id}`
      : `${f}:${c.title}`;
}
function Js(c, f, y) {
  const o = new Set(),
    b = [];
  for (const C of [c, f])
    for (const B of C) {
      if (y === "playlists" && pf(B)) continue;
      const U =
          B.target.kind === "playlist" && B.target.id.startsWith("VL")
            ? {
                ...B,
                target: {
                  kind: "playlist",
                  id: B.target.id.replace(/^VL/, ""),
                },
              }
            : B,
        D = xv(U, y);
      o.has(D) || (o.add(D), b.push(U));
    }
  return b;
}
const _0 = {
  title: "Titres aimés",
  subtitle: "Playlist officielle • YouTube Music",
  thumbs: [],
  count: null,
  continuation: null,
};
function Wn(c, f) {
  try {
    const y = localStorage.getItem(Cf + c);
    return y ? JSON.parse(y) : f;
  } catch {
    return f;
  }
}
function Ol(c, f) {
  try {
    localStorage.setItem(Cf + c, JSON.stringify(f));
  } catch {}
}
const Ya = {
    signedIn: !1,
    name: null,
    email: null,
    avatar: null,
    activeProfileId: null,
    pageId: null,
    authUser: null,
    profiles: [],
  },
  Sv = {
    themeMode: "dark",
    presetId: "spotify-noir",
    fontChoice: "system",
    animBg: !0,
    reactiveBg: !0,
    autoplay: !0,
    preferSongOverVideo: !0,
    normalizeVolume: !0,
    playbackBackend: "auto",
    lyricsScale: 1,
    lyricsOffsetMs: 0,
    showInstrumentalDots: !0,
    faithfulBitChordPlayer: !0,
    spotifyModernPlayer: !1,
    fullscreenCoverBlur: !0,
    appleArtistBranding: !0,
    appleBannerVideo: !0,
    appleMotionArtwork: !0,
    autoPlayVideos: !0,
    autoScrollUnsyncedLyrics: !0,
    showReleaseDates: !0,
    hideFolderedPlaylists: !0,
    showStreamsAndListeners: !0,
    statsSource: "spotify",
    defaultVideoQuality: "auto",
    uiStyleVersion: 4,
    ytmCookie: "",
    ytmPageId: "",
    ytmAuthUser: "",
    ytmProfileId: "",
  },
  P0 = AppContext,
  jv = ({ children: c }) => {
    const { lang: appLang } = useI18n();
    const [f, y] = h.useState({ stack: [{ page: "home" }], idx: 0 }),
      o = f.stack[f.idx] || { page: "home" },
      b = f.idx > 0,
      C = f.idx < f.stack.length - 1,
      [B, U] = h.useState(() => Wn("sidebar_collapsed", !1)),
      D = h.useCallback((d) => {
        (U(d), Ol("sidebar_collapsed", d));
      }, []),
      [j, q] = h.useState(() => {
        const d = Wn("settings", {}),
          T = { ...Sv, ...d };
        return (
          (d.uiStyleVersion ?? 0) < 4 &&
            ((T.presetId = "spotify-noir"),
            (T.uiStyleVersion = 4),
            Ol("settings", T)),
          T
        );
      }),
      [m, S] = h.useState(() => {
        var d;
        return (
          typeof window < "u" &&
          ((d = window.matchMedia) == null
            ? void 0
            : d.call(window, "(prefers-color-scheme: light)").matches)
        );
      });
    h.useEffect(() => {
      var v;
      const d =
        (v = window.matchMedia) == null
          ? void 0
          : v.call(window, "(prefers-color-scheme: light)");
      if (!d) return;
      const T = ($) => S($.matches);
      return (
        d.addEventListener("change", T),
        () => d.removeEventListener("change", T)
      );
    }, []);
    h.useEffect(() => {
      const preventNativeMenu = (e) => {
        const tgt = e.target;
        const editable =
          tgt instanceof Element &&
          Boolean(tgt.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
        const sel = window.getSelection?.()?.toString().trim();
        if (editable || sel) return;
        e.preventDefault();
      };
      document.addEventListener("contextmenu", preventNativeMenu);
      return () => document.removeEventListener("contextmenu", preventNativeMenu);
    }, []);
    const ee = j.themeMode === "light" || (j.themeMode === "system" && m),
      [ye, w] = h.useState(() => nt.getSnapshot());
    (h.useEffect(() => nt.subscribe(w), []),
      h.useEffect(() => {
        nt.setNormalize(j.normalizeVolume);
      }, [j.normalizeVolume]));
    const [_, ue] = h.useState([]),
      [se, P] = h.useState(-1),
      [pe, Te] = h.useState(!1),
      de = h.useRef(null),
      [I, O] = h.useState("off"),
      H = se >= 0 && se < _.length ? _[se] : null,
      [ie, ve] = h.useState(!1),
      [te, Ce] = h.useState("lyrics"),
      [G, oe] = h.useState(!0),
      [L, X] = h.useState([]),
      [ce, Se] = h.useState(!1),
      [Ee, De] = h.useState(0),
      [He, le] = h.useState([]),
      p = h.useMemo(() => new Set(He.map((d) => d.id)), [He]),
      [A, ne] = h.useState(_0),
      [fe, Q] = h.useState(!1),
      [re, ae] = h.useState(!1);
    h.useEffect(() => {
      try {
        localStorage.removeItem(Cf + "liked");
      } catch {}
    }, []);
    const [Y, be] = h.useState(() => Wn("saved_albums", [])),
      [Xe, pl] = h.useState(() => {
        const d = Wn("saved_playlists", []),
          T = d.filter((v) => !pf(v));
        return (T.length !== d.length && Ol("saved_playlists", T), T);
      }),
      [Dt, jt] = h.useState(() => Wn("local_playlists", [])),
      [mt, Ge] = h.useState(() => Wn("play_history", [])),
      [kt, Et] = h.useState([]),
      [Lt, Ht] = h.useState(null),
      [Ul, he] = h.useState(!1),
      [xe, we] = h.useState(!1),
      [yt, Tt] = h.useState(() => Wn("recent_searches", [])),
      [Tl, ca] = h.useState(ti(j.presetId).accent),
      [nl, il] = h.useState(Ya),
      [ol, Bt] = h.useState({ playlists: [], albums: [], artists: [], history: [] }),
      [confirmDialog, setConfirmDialog] = h.useState(null),
      confirmResolveRef = h.useRef(null),
      requestConfirm = h.useCallback((opts) => {
        return new Promise((resolve) => {
          if (confirmResolveRef.current) {
            try { confirmResolveRef.current(!1); } catch {}
          }
          confirmResolveRef.current = resolve;
          setConfirmDialog(opts || {});
        });
      }, []),
      resolveConfirm = h.useCallback((ok) => {
        const res = confirmResolveRef.current;
        confirmResolveRef.current = null;
        setConfirmDialog(null);
        if (res) res(Boolean(ok));
      }, []),
      [Yt, Ut] = h.useState(!1),
      [Wi, fl] = h.useState(!1),
      [Ct, Va] = h.useState(0),
      [ii, Kl] = h.useState(null),
      Oe = h.useRef(0),
      Zt = h.useRef(0),
      Xa = h.useRef(!1),
      Mn = h.useRef(!1),
      Qa = h.useRef(!1),
      Kt = h.useRef(new Map()),
      It = h.useRef(new Set()),
      dl = h.useRef(He);
    dl.current = He;
    const Jt = h.useRef(A);
    Jt.current = A;
    const Pi = h.useRef(kt);
    Pi.current = kt;
    const lu = h.useRef(Lt);
    lu.current = Lt;
    const au = h.useRef(xe);
    au.current = xe;
    const ra = h.useRef(new Map()),
      Cl = h.useRef(null),
      Il = h.useRef(!1),
      Qe = h.useRef(j);
    Qe.current = j;
    const si = nl.signedIn ? kt : mt,
      An = fe || Yt || Wi,
      [ui, es] = h.useState(!1),
      [ci, ri] = h.useState(null),
      [Ca, nu] = h.useState(null),
      [iu, ts] = h.useState(null),
      oi = h.useRef(null),
      Ue = h.useCallback(
        (d) => {
          const msg = typeof d === "string" ? trText(d, appLang) : d;
          (ts(msg),
            oi.current && window.clearTimeout(oi.current),
            (oi.current = window.setTimeout(() => ts(null), 3200)));
        },
        [appLang],
      ),
      Pe = h.useCallback(
        async (d, T) => {
          const v = new Headers(T == null ? void 0 : T.headers);
          v.set("x-ytm-hl", appLang || "fr");
          j.ytmCookie.trim() &&
            (v.set("x-ytm-cookie", j.ytmCookie.trim()),
            j.ytmPageId.trim() && v.set("x-ytm-page-id", j.ytmPageId.trim()),
            j.ytmAuthUser.trim() &&
              v.set("x-ytm-authuser", j.ytmAuthUser.trim()));
          const $ = await fetch(d, { ...T, headers: v });
          if (!$.ok) {
            const J = await $.json().catch(() => ({})),
              V = new Error(
                (J == null ? void 0 : J.error) || `Erreur HTTP ${$.status}`,
              );
            throw ((V.status = $.status), V);
          }
          return await $.json();
        },
        [j.ytmCookie, j.ytmPageId, j.ytmAuthUser, appLang],
      ),
      sl = h.useCallback((d) => {
        q((T) => {
          const v = { ...T, ...d };
          return (Ol("settings", v), v);
        });
      }, []),
      ql = ti(j.presetId),
      [connectTarget, setConnectTargetState] = h.useState("local"),
      connectTargetRef = h.useRef("local"),
      connectPhoneBridgeRef = h.useRef(null),
      [connectRemoteState, setConnectRemoteState] = h.useState(null),
      lastNonZeroRemoteVolRef = h.useRef(80),
      setConnectTarget = h.useCallback((nextTarget) => {
        const normalized = nextTarget === "phone" ? "phone" : "local";
        connectTargetRef.current = normalized;
        setConnectTargetState(normalized);
      }, []),
      remoteRaw = connectTarget === "phone" ? connectRemoteState?.state : null,
      playSnap = useBitChordPlay(),
      isPlayGuest = Boolean(playSnap.active && playSnap.role === "GUEST"),
      [remoteMetaMap, setRemoteMetaMap] = h.useState({}),
      remoteMetaPendingRef = h.useRef(new Set()),
      hydratedUserPlayedRef = h.useRef(!1),
      hydratedLastTsRef = h.useRef(0),
      hydratedLastSigRef = h.useRef(""),
      enrichTrackMeta = (tr) => {
        if (!tr || !tr.id) return tr;
        const meta = remoteMetaMap[tr.id];
        if (!meta) return tr;
        const nextArtists =
          Array.isArray(tr.artists) && tr.artists.length > 0
            ? tr.artists.map((a, idx) =>
                idx === 0 && !a.id && meta.artistId ? { ...a, id: meta.artistId } : a,
              )
            : meta.artistName
              ? [{ name: meta.artistName, id: meta.artistId || null }]
              : tr.artists;
        const albName = (tr.album && tr.album.name) || meta.albumName || "";
        const albId = (tr.album && tr.album.id) || meta.albumId || null;
        return {
          ...tr,
          artists: nextArtists,
          album: albName || albId ? { name: albName, id: albId } : null,
        };
      },
      isRemoteMirror = Boolean(
        !isPlayGuest &&
          connectTarget === "phone" &&
          remoteRaw &&
          (remoteRaw.videoId || normalizeFirebaseArray(remoteRaw.queue).length > 0),
      ),
      mirroredQueue = h.useMemo(() => {
        if (!isRemoteMirror) return [];
        const rawList = normalizeFirebaseArray(remoteRaw.queue);
        const normalizeRemote = (it) => {
          if (!it) return null;
          const id = String(it.id || it.videoId || "").trim();
          if (!id) return null;
          const art = it.artwork
            ? [{ url: it.artwork, width: 544, height: 544 }]
            : [{ url: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`, width: 480, height: 360 }];
          return enrichTrackMeta({
            id,
            title: it.title || "YouTube Music",
            artists: String(it.artist || "YouTube Music")
              .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
              .map((s) => s.trim())
              .filter(Boolean)
              .map((name, idx) => ({ name, id: idx === 0 && it.artistId ? it.artistId : null })),
            album: it.album || it.albumId ? { name: it.album || "", id: it.albumId || null } : null,
            duration: Math.max(0, Number(it.duration || 0)),
            thumbs: art,
          });
        };
        const list = rawList.map(normalizeRemote).filter(Boolean);
        if (list.length > 0) return list;
        if (remoteRaw.videoId) {
          const single = normalizeRemote({
            id: remoteRaw.videoId,
            title: remoteRaw.title,
            artist: remoteRaw.artist,
            artistId: remoteRaw.artistId,
            album: remoteRaw.album,
            albumId: remoteRaw.albumId,
            artwork: remoteRaw.artwork,
            duration: remoteRaw.duration,
          });
          return single ? [single] : [];
        }
        return [];
      }, [isRemoteMirror, remoteRaw, remoteMetaMap]),
      mirroredQueueIndex = h.useMemo(() => {
        if (!isRemoteMirror || mirroredQueue.length === 0) return -1;
        const idx = Math.max(0, Math.min(mirroredQueue.length - 1, Number(remoteRaw?.queueIndex || 0)));
        if (remoteRaw?.videoId && mirroredQueue[idx]?.id !== remoteRaw.videoId) {
          const byId = mirroredQueue.findIndex((t) => t.id === remoteRaw.videoId);
          if (byId >= 0) return byId;
        }
        return idx;
      }, [isRemoteMirror, mirroredQueue, remoteRaw?.queueIndex, remoteRaw?.videoId]),
      mirroredCurrentTrack = h.useMemo(() => {
        if (!isRemoteMirror) return null;
        const qItem = mirroredQueueIndex >= 0 ? mirroredQueue[mirroredQueueIndex] : null;
        const id = String(remoteRaw?.videoId || qItem?.id || "").trim();
        if (!id) return qItem;
        const art = remoteRaw?.artwork
          ? [{ url: remoteRaw.artwork, width: 544, height: 544 }]
          : qItem?.thumbs || [{ url: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`, width: 480, height: 360 }];
        const artists = remoteRaw?.artist
          ? String(remoteRaw.artist)
              .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
              .map((s) => s.trim())
              .filter(Boolean)
              .map((name, idx) => ({
                name,
                id: idx === 0 ? remoteRaw?.artistId || qItem?.artists?.[0]?.id || null : qItem?.artists?.[idx]?.id || null,
              }))
          : qItem?.artists || [];
        return enrichTrackMeta({
          id,
          title: remoteRaw?.title || qItem?.title || "YouTube Music",
          artists,
          album:
            remoteRaw?.album || remoteRaw?.albumId
              ? { name: remoteRaw?.album || qItem?.album?.name || "", id: remoteRaw?.albumId || qItem?.album?.id || null }
              : qItem?.album || null,
          duration: Math.max(0, Number(remoteRaw?.duration || qItem?.duration || 0)),
          thumbs: art,
        });
      }, [isRemoteMirror, mirroredQueue, mirroredQueueIndex, remoteRaw, remoteMetaMap]),
      mirroredRepeat = isRemoteMirror ? String(remoteRaw?.repeat || "off") : I,
      mirroredShuffle = isRemoteMirror ? Boolean(remoteRaw?.shuffleOn) : pe,
      computeRemoteTimeSec = (st) => {
        if (!st) return 0;
        const base = Math.max(0, Number(st.currentTime || 0));
        const dur = Math.max(0, Number(st.duration || 0));
        if (!st.isPlaying || !st.lastUpdated) return dur > 0 ? Math.min(dur, base) : base;
        const now = typeof window !== "undefined" && typeof window.__ytmServerNow === "function"
          ? window.__ytmServerNow()
          : Date.now();
        const deltaMs = now - Number(st.lastUpdated);
        const elapsed = deltaMs >= 0 && deltaMs <= 120000 ? Math.min(25, deltaMs / 1000) : 0;
        const est = base + elapsed;
        return dur > 0 ? Math.min(dur, est) : est;
      },
      mirroredPlayback = h.useMemo(() => {
        if (!isRemoteMirror) return ye;
        const volPct = Number(remoteRaw?.volume ?? 100);
        if (volPct > 0) lastNonZeroRemoteVolRef.current = volPct;
        return {
          playing: Boolean(remoteRaw?.isPlaying),
          buffering: !1,
          position: computeRemoteTimeSec(remoteRaw),
          duration: Math.max(0, Number(remoteRaw?.duration || mirroredCurrentTrack?.duration || 0)),
          volume: Math.max(0, Math.min(1, volPct / 100)),
          muted: volPct <= 0,
        };
      }, [isRemoteMirror, remoteRaw, mirroredCurrentTrack, ye]),
      playGuestQueue = h.useMemo(() => {
        if (!isPlayGuest) return [];
        return normalizeFirebaseArray(playSnap.queue)
          .map((it) => {
            const id = String(it.videoId || it.id || "").trim();
            if (!id) return null;
            return enrichTrackMeta({
              id,
              title: it.title || "Titre",
              artists: [{ name: it.artist || "YouTube Music", id: it.artistId || null }],
              album: it.album || it.albumId ? { name: it.album || "", id: it.albumId || null } : null,
              duration: Math.max(0, Number(it.duration || 0)),
              thumbs: it.thumbnailUrl
                ? [{ url: it.thumbnailUrl, width: 544, height: 544 }]
                : [{ url: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`, width: 480, height: 360 }],
            });
          })
          .filter(Boolean);
      }, [isPlayGuest, playSnap.queue, remoteMetaMap]),
      playGuestTrack = h.useMemo(() => {
        if (!isPlayGuest) return null;
        const np = playSnap.nowPlaying;
        if (!np || (!np.videoId && !np.title)) return playGuestQueue[0] || null;
        const id = String(np.videoId || np.id || "").trim();
        return enrichTrackMeta({
          id,
          title: np.title || "Titre",
          artists: [{ name: np.artist || "YouTube Music", id: np.artistId || null }],
          album: np.album || np.albumId ? { name: np.album || "", id: np.albumId || null } : null,
          duration: Math.max(0, Number(np.duration || 0)),
          thumbs: np.thumbnailUrl
            ? [{ url: np.thumbnailUrl, width: 544, height: 544 }]
            : id
              ? [{ url: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`, width: 480, height: 360 }]
              : [],
        });
      }, [isPlayGuest, playSnap.nowPlaying, playGuestQueue, remoteMetaMap]),
      enrichedLocalTrack = h.useMemo(() => enrichTrackMeta(H), [H, remoteMetaMap]),
      enrichedLocalQueue = h.useMemo(() => _.map(enrichTrackMeta), [_, remoteMetaMap]),
      activeQueue = isPlayGuest ? playGuestQueue : isRemoteMirror ? mirroredQueue : enrichedLocalQueue,
      activeQueueIndex = isPlayGuest
        ? playGuestQueue.findIndex((t) => t.id === (playGuestTrack && playGuestTrack.id)) >= 0
          ? playGuestQueue.findIndex((t) => t.id === (playGuestTrack && playGuestTrack.id))
          : playGuestQueue.length > 0
            ? 0
            : -1
        : isRemoteMirror
          ? mirroredQueueIndex
          : se,
      activeCurrentTrack = isPlayGuest ? playGuestTrack : isRemoteMirror ? mirroredCurrentTrack : enrichedLocalTrack,
      activePlayback = isPlayGuest
        ? {
            playing: Boolean(playSnap.nowPlaying?.isPlaying),
            buffering: !1,
            position: 0,
            duration: Math.max(0, Number(playGuestTrack?.duration || 0)),
            volume: ye.volume,
            muted: ye.muted,
          }
        : isRemoteMirror
          ? mirroredPlayback
          : ye;
      h.useEffect(() => {
        syncPlayerMediaTrack(activeCurrentTrack?.id || "");
      }, [activeCurrentTrack?.id]);
      h.useEffect(() => {
        const tr = activeCurrentTrack;
        const id = tr?.id;
        if (!id) return;
        const needsArtistId = !tr.artists?.some((a) => a?.id);
        const needsAlbumId = !tr.album?.id;
        if (!needsArtistId && !needsAlbumId) return;
        if (remoteMetaPendingRef.current.has(id) || remoteMetaMap[id]?.resolved) return;
        remoteMetaPendingRef.current.add(id);
        let cancelled = !1;
        const firstArtist = filterValidArtists(tr.artists)[0]?.name || "";
        const q =
          [tr.title, firstArtist && firstArtist !== "YouTube Music" ? firstArtist : ""]
            .filter(Boolean)
            .join(" ")
            .trim() || id;
        Pe(`/api/search?q=${encodeURIComponent(q)}`)
          .then((res) => {
            if (cancelled) return;
            const tracks = Array.isArray(res?.tracks) ? res.tracks : [];
            const normTitle = String(tr.title || "").trim().toLowerCase();
            const match =
              tracks.find((t) => t?.id === id) ||
              tracks.find((t) => String(t?.title || "").trim().toLowerCase() === normTitle) ||
              tracks[0] ||
              null;
            const artistId = match?.artists?.[0]?.id || res?.artists?.[0]?.target?.id || null;
            const albumId = match?.album?.id || res?.albums?.[0]?.target?.id || null;
            const albumName = match?.album?.name || tr.album?.name || "";
            const artistName = match?.artists?.[0]?.name || firstArtist || "";
            setRemoteMetaMap((prev) => ({
              ...prev,
              [id]: { artistId, albumId, albumName, artistName, resolved: !0 },
            }));
          })
          .catch(() => {})
          .finally(() => {
            remoteMetaPendingRef.current.delete(id);
          });
        return () => {
          cancelled = !0;
        };
      }, [activeCurrentTrack?.id, Pe]);
      const
      activeRepeat = isRemoteMirror ? mirroredRepeat : I,
      activeShuffleOn = isRemoteMirror ? mirroredShuffle : pe,
      activeControlRef = h.useRef(null);
      activeControlRef.current = {
        isRemoteMirror,
        remoteRaw,
        activePlayback,
        activeRepeat,
        activeQueue,
        activeQueueIndex,
      };
      const getPlaybackTimeSec = h.useCallback(() => {
        const cur = activeControlRef.current;
        if (cur?.isRemoteMirror) return computeRemoteTimeSec(cur.remoteRaw);
        return nt.getSmoothTimeSec();
      }, []),
      seekPlayback = h.useCallback((sec) => {
        const cur = activeControlRef.current;
        if (cur?.isRemoteMirror) {
          const dur = Number(cur.activePlayback?.duration || 0);
          const clamped = dur > 0 ? Math.max(0, Math.min(dur, Number(sec) || 0)) : Math.max(0, Number(sec) || 0);
          setConnectRemoteState((prev) =>
            prev?.state
              ? { ...prev, state: { ...prev.state, currentTime: Math.round(clamped), lastUpdated: Date.now() } }
              : prev,
          );
          connectPhoneBridgeRef.current?.sendCommand("SEEK", { value: Math.round(clamped), seconds: Math.round(clamped) });
          return;
        }
        nt.seekTo(sec);
      }, []),
      setPlaybackVolume = h.useCallback((vol01) => {
        const cur = activeControlRef.current;
        if (cur?.isRemoteMirror) {
          const pct = Math.max(0, Math.min(100, Math.round((Number(vol01) || 0) * 100)));
          if (pct > 0) lastNonZeroRemoteVolRef.current = pct;
          setConnectRemoteState((prev) =>
            prev?.state ? { ...prev, state: { ...prev.state, volume: pct } } : prev,
          );
          connectPhoneBridgeRef.current?.sendCommand("SET_VOLUME", { value: pct, volume: pct });
          return;
        }
        nt.setVolume(vol01);
      }, []),
      togglePlaybackMute = h.useCallback(() => {
        const cur = activeControlRef.current;
        if (cur?.isRemoteMirror) {
          const curPct = Math.round(Number(cur.activePlayback?.volume ?? 0.8) * 100);
          const nextPct = curPct > 0 ? 0 : lastNonZeroRemoteVolRef.current || 80;
          setConnectRemoteState((prev) =>
            prev?.state ? { ...prev, state: { ...prev.state, volume: nextPct } } : prev,
          );
          connectPhoneBridgeRef.current?.sendCommand("SET_VOLUME", { value: nextPct, volume: nextPct });
          return;
        }
        nt.toggleMute();
      }, []),
      setRepeatWrapped = h.useCallback((arg) => {
        const cur = activeControlRef.current;
        if (cur?.isRemoteMirror) {
          const next = typeof arg === "function" ? arg(cur.activeRepeat) : arg;
          setConnectRemoteState((prev) =>
            prev?.state ? { ...prev, state: { ...prev.state, repeat: next } } : prev,
          );
          connectPhoneBridgeRef.current?.sendCommand("SET_REPEAT", { mode: next });
          return;
        }
        O(arg);
      }, []),
      [proEqOpen, setProEqOpen] = h.useState(!1),
      [creditsTrack, setCreditsTrack] = h.useState(null),
      [proShortcutsOpen, setProShortcutsOpen] = h.useState(!1),
      [proImportOpen, setProImportOpen] = h.useState(!1),
      [proPipOpen, setProPipOpen] = h.useState(!1),
      [proActiveLyricText, setProActiveLyricText] = h.useState(""),
      [proVisMode, setProVisMode] = h.useState(() => Wn("visualizer_mode", "bars")),
      proUpdateVisMode = h.useCallback((mode) => {
        setProVisMode(mode);
        Ol("visualizer_mode", mode);
      }, []),
      proCycleVisMode = h.useCallback(() => {
        setProVisMode((prev) => {
          const idx = VISUALIZER_MODES.findIndex((m) => m.id === prev);
          const next = VISUALIZER_MODES[(idx + 1) % VISUALIZER_MODES.length]?.id || "bars";
          Ol("visualizer_mode", next);
          Ue(`Visualiseur : ${VISUALIZER_MODES.find((m) => m.id === next)?.label || next}`);
          return next;
        });
      }, [Ue]),
      [proCustomTheme, setProCustomThemeRaw] = h.useState(() => ({
        ...DEFAULT_CUSTOM_THEME,
        ...Wn("custom_theme", {}),
      })),
      setProCustomTheme = h.useCallback((updater) => {
        setProCustomThemeRaw((prev) => {
          const next = typeof updater === "function" ? updater(prev) : updater;
          Ol("custom_theme", next);
          return next;
        });
      }, []),
      [proSponsorBlock, setProSponsorBlockRaw] = h.useState(() =>
        Wn("sponsorblock", {
          enabled: !0,
          categories: ["music_offtopic", "intro", "outro"],
        }),
      ),
      setProSponsorBlock = h.useCallback((updater) => {
        setProSponsorBlockRaw((prev) => {
          const next = typeof updater === "function" ? updater(prev) : updater;
          Ol("sponsorblock", next);
          return next;
        });
      }, []),
      [proShortcuts, setProShortcuts] = h.useState(() => loadShortcuts()),
      [proLyricsAssist, setProLyricsAssist] = h.useState({
        videoId: "",
        targetLang: "fr",
        showTranslation: !1,
        showRomanization: !1,
        translations: [],
        romanizations: [],
      }),
      [proOfflineIds, setProOfflineIds] = h.useState(() => new Set()),
      proRefreshOfflineList = h.useCallback(async () => {
        try {
          const res = await fetch("/api/offline/list");
          const data = await res.json();
          const ids = new Set((data?.items || []).map((it) => it.id));
          setProOfflineIds(ids);
        } catch {}
      }, []),
      proDownloadTrackOffline = h.useCallback(
        async (tr) => {
          if (!tr?.id) return;
          try {
            const res = await fetch("/api/offline/download", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ track: tr }),
            });
            if (!res.ok) throw new Error("Échec téléchargement");
            Ue(`Téléchargement hors-ligne : « ${tr.title} »`);
            setTimeout(() => proRefreshOfflineList(), 1500);
          } catch {
            Ue("Impossible de télécharger ce titre hors-ligne");
          }
        },
        [Ue, proRefreshOfflineList],
      ),
      effectiveAccent = proCustomTheme.autoCoverAccent
        ? Tl
        : proCustomTheme.customAccent || Tl;
    h.useEffect(() => {
      proRefreshOfflineList();
    }, [proRefreshOfflineList]);
    (h.useEffect(() => {
      const d = document.documentElement;
      ((d.dataset.theme = ee ? "light" : "dark"),
        d.style.setProperty("--accent", effectiveAccent),
        d.style.setProperty("--chrome-radius", `${ql.chrome.radius}px`),
        d.style.setProperty("--card-radius", `${proCustomTheme.cardRadius ?? ql.chrome.cardRadius}px`),
        d.style.setProperty("--thumb-radius", `${ql.chrome.thumbRadius}px`),
        d.style.setProperty("--glass-mult", String(proCustomTheme.glassMult ?? ql.chrome.glass)),
        d.style.setProperty("--sidebar-alpha", String(ql.chrome.sidebarAlpha)),
        d.style.setProperty("--bar-alpha", String(ql.chrome.barAlpha)));
      const T = gv(j.fontChoice);
      (d.style.setProperty("--ui-font", T),
        d.style.setProperty("--lyric-font", T));
    }, [effectiveAccent, ee, ql, j.fontChoice, proCustomTheme]),
      h.useEffect(() => {
        const d = ql.accent || "#ff0033";
        if (!activeCurrentTrack) {
          ca(d);
          return;
        }
        const T = $t(activeCurrentTrack.thumbs, 180);
        if (!T) {
          ca(d);
          return;
        }
        let v = !1;
        return (
          bv(T, d).then(($) => {
            v || ca($);
          }),
          () => {
            v = !0;
          }
        );
      }, [activeCurrentTrack, ql.accent]));
    const ct = h.useCallback(() => {
        (Cl.current !== null &&
          (window.clearTimeout(Cl.current), (Cl.current = null)),
          ra.current.clear(),
          (Il.current = !1),
          Et([]),
          Ht(null));
      }, []),
      gt = h.useCallback((d) => {
        var V;
        const T = Date.now();
        for (const [Z, W] of ra.current.entries())
          T - W.at > 2e4 && ra.current.delete(Z);
        const v = [...ra.current.values()].sort((Z, W) => W.at - Z.at),
          $ = new Set(),
          J = [];
        for (const Z of v)
          (V = Z.track) != null &&
            V.id &&
            !$.has(Z.track.id) &&
            ($.add(Z.track.id), J.push(Z.track));
        for (const Z of d)
          Z != null && Z.id && !$.has(Z.id) && ($.add(Z.id), J.push(Z));
        return J;
      }, []),
      Gt = h.useCallback(async () => {
        if (!Qe.current.ytmCookie.trim()) return (ct(), []);
        const d = Oe.current;
        he(!0);
        try {
          const T = await Pe("/api/account/history?maxPages=4");
          if (Oe.current !== d) return [];
          const v = gt(
            Array.isArray(T == null ? void 0 : T.tracks) ? T.tracks : [],
          );
          return (
            (Il.current = !1),
            Et(v),
            Ht((T == null ? void 0 : T.continuation) ?? null),
            Bt(($) => ({ ...$, history: v })),
            v
          );
        } finally {
          Oe.current === d && he(!1);
        }
      }, [Pe, ct, gt]),
      $a = h.useCallback(async () => {
        const d = lu.current;
        if (!d || au.current || !Qe.current.ytmCookie.trim()) return;
        const T = Oe.current;
        we(!0);
        try {
          const v = await Pe(
            `/api/account/history?continuation=${encodeURIComponent(d)}`,
          );
          if (Oe.current !== T) return;
          const $ = Pi.current,
            J = new Set($.map((W) => W.id)),
            V = ((v == null ? void 0 : v.tracks) || []).filter(
              (W) => (W == null ? void 0 : W.id) && !J.has(W.id),
            ),
            Z = V.length > 0 ? [...$, ...V] : $;
          (Et(Z),
            Bt((W) => ({ ...W, history: Z })),
            Ht((v == null ? void 0 : v.continuation) ?? null));
        } catch (v) {
          Ue(
            (v == null ? void 0 : v.message) ||
              "Impossible de charger plus d’historique",
          );
        } finally {
          Oe.current === T && we(!1);
        }
      }, [Pe, Ue]),
      ls = h.useCallback(
        (d) => {
          if (!(d != null && d.id)) return;
          if (!Qe.current.ytmCookie.trim()) {
            Ge((V) => {
              const Z = [d, ...V.filter((W) => W.id !== d.id)].slice(0, 120);
              return (Ol("play_history", Z), Z);
            });
            return;
          }
          const v = Oe.current;
          ra.current.set(d.id, { track: d, at: Date.now() });
          const $ = Pi.current,
            J = [d, ...$.filter((V) => V.id !== d.id)].slice(0, 200);
          (Et(J),
            Bt((V) => ({
              ...V,
              history: [d, ...V.history.filter((Z) => Z.id !== d.id)].slice(
                0,
                200,
              ),
            })),
            Cl.current !== null &&
              (window.clearTimeout(Cl.current), (Cl.current = null)),
            (Cl.current = window.setTimeout(() => {
              if (
                ((Cl.current = null),
                Oe.current !== v || !Qe.current.ytmCookie.trim())
              )
                return;
              const V = nt.getSnapshot();
              if (!V.playing && !V.buffering) return;
              const Z = {
                "Content-Type": "application/json",
                "x-ytm-cookie": Qe.current.ytmCookie.trim(),
              };
              (Qe.current.ytmPageId.trim() &&
                (Z["x-ytm-page-id"] = Qe.current.ytmPageId.trim()),
                Qe.current.ytmAuthUser.trim() &&
                  (Z["x-ytm-authuser"] = Qe.current.ytmAuthUser.trim()),
                fetch("/api/account/history", {
                  method: "POST",
                  headers: Z,
                  body: JSON.stringify({ videoId: d.id, elapsedSec: 10 }),
                })
                  .then((W) => {
                    Oe.current === v &&
                      W.status === 401 &&
                      !Il.current &&
                      ((Il.current = !0),
                      Ue(
                        "Session Google expirée : lecture non synchronisée avec l’historique YouTube Music.",
                      ));
                  })
                  .catch(() => {}));
            }, 1200)));
        },
        [Ue],
      );
    h.useEffect(() => {
      var v, $;
      if (!activeCurrentTrack) {
        (X([]), De(0));
        return;
      }
      let d = !1;
      (Se(!0), X([]), De(0));
      const T = new URLSearchParams({
        videoId: activeCurrentTrack.id,
        song: activeCurrentTrack.title,
        artist: ((v = activeCurrentTrack.artists[0]) == null ? void 0 : v.name) || "",
      });
      return (
        ($ = activeCurrentTrack.album) != null && $.name && T.set("album", activeCurrentTrack.album.name),
        activeCurrentTrack.duration && T.set("duration", String(activeCurrentTrack.duration)),
        fetch(`/api/lyrics?${T.toString()}`)
          .then((J) => J.json())
          .then((J) => {
            if (d) return;
            const V = Array.isArray(J == null ? void 0 : J.sources)
              ? J.sources
              : [];
            (X(V), De(0));
          })
          .catch(() => {
            d || X([]);
          })
          .finally(() => {
            d || Se(!1);
          }),
        () => {
          d = !0;
        }
      );
    }, [activeCurrentTrack?.id]);
    const Za = h.useCallback((d) => {
        (ve(!1),
          y((T) => {
            const v = T.stack[T.idx];
            if (JSON.stringify(v) === JSON.stringify(d)) return T;
            const $ = T.stack.slice(0, T.idx + 1);
            return { stack: [...$, d], idx: $.length };
          }));
      }, []),
      qc = h.useCallback(() => {
        y((d) => (d.idx > 0 ? { ...d, idx: d.idx - 1 } : d));
      }, []),
      su = h.useCallback(() => {
        y((d) => (d.idx < d.stack.length - 1 ? { ...d, idx: d.idx + 1 } : d));
      }, []),
      oa = h.useRef(-1),
      Na = h.useRef(-1),
      Jl = h.useRef(-1),
      hydrateInitialConnectTrack = h.useCallback((snap) => {
        if (!snap || !snap.videoId || hydratedUserPlayedRef.current) return;
        const pb = nt.getSnapshot();
        if (pb.playing || pb.buffering || nt.audio?.getAttribute("src")) return;
        const ts = Number(snap.lastUpdated || 0);
        const sig = `${snap.videoId}:${ts}`;
        if (sig === hydratedLastSigRef.current || (ts > 0 && hydratedLastTsRef.current > 0 && ts < hydratedLastTsRef.current)) return;
        const rawList = normalizeFirebaseArray(snap.queue);
        const toTrack = (it) => {
          if (!it) return null;
          const id = String(it.id || it.videoId || "").trim();
          if (!id) return null;
          return {
            id,
            title: it.title || "YouTube Music",
            artists: String(it.artist || "YouTube Music")
              .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
              .map((s) => s.trim())
              .filter(Boolean)
              .map((name, idx) => ({ name, id: idx === 0 && it.artistId ? it.artistId : null })),
            album: it.album || it.albumId ? { name: it.album || "", id: it.albumId || null } : null,
            duration: Math.max(0, Number(it.duration || 0)),
            thumbs: it.artwork
              ? [{ url: it.artwork, width: 544, height: 544 }]
              : [{ url: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`, width: 480, height: 360 }],
          };
        };
        let q = rawList.map(toTrack).filter(Boolean);
        let idx = q.findIndex((t) => t.id === snap.videoId);
        if (idx < 0) {
          const single = toTrack({
            id: snap.videoId,
            title: snap.title,
            artist: snap.artist,
            artistId: snap.artistId,
            album: snap.album,
            albumId: snap.albumId,
            artwork: snap.artwork,
            duration: snap.duration,
          });
          if (single) {
            q = [single, ...q];
            idx = 0;
          }
        }
        if (q.length === 0 || idx < 0) return;
        hydratedLastTsRef.current = ts;
        hydratedLastSigRef.current = sig;
        ue(q);
        P(idx);
        nt.cueTrack?.(q[idx], Number(snap.currentTime || 0));
      }, []),
      tt = h.useCallback(
        (d, T, opts) => {
          const v = d[T];
          if (!v) return;
          if (bitChordPlayEngine.isGuest && !opts?.forceLocal) {
            bitChordPlayEngine.sendTrackCommand("play_now", v);
            Ue("Envoyé sur BitChord+ Play");
            return;
          }
          hydratedUserPlayedRef.current = !0;
          if (opts?.resetShuffle) {
            de.current = null;
            Te(!1);
          } else if (opts?.shuffled && Array.isArray(opts.originalOrder)) {
            de.current = opts.originalOrder;
            Te(!0);
          }
          ue(d);
          P(T);
          ls(v);
          if (
            connectTargetRef.current === "phone" &&
            !opts?.forceLocal &&
            connectPhoneBridgeRef.current?.playQueue
          ) {
            if (nt.getSnapshot().playing) nt.togglePlay();
            connectPhoneBridgeRef.current.playQueue(d, T, opts);
            return;
          }
          nt.loadAndPlay(v, j.playbackBackend, opts);
        },
        [ls, j.playbackBackend],
      ),
      za = (d, T) =>
        T != null && T.isAlbum
          ? d.map((v) => ({
              ...v,
              thumbs: v.thumbs.length > 0 ? v.thumbs : T.albumThumbs || [],
              artists: v.artists.length > 0 ? v.artists : T.albumArtists || [],
              album:
                v.album ||
                (T.albumTitle
                  ? { name: T.albumTitle, id: T.collectionId }
                  : null),
            }))
          : d,
      Fl = h.useCallback(
        async (d, T) => {
          let v = d.continuation;
          if (!v) return;
          const $ = new Set();
          for (let J = 0; J < 30 && v && !$.has(v); J += 1) {
            if (
              Zt.current !== T ||
              ($.add(v),
              await new Promise((V) => setTimeout(V, 120)),
              Zt.current !== T)
            )
              return;
            try {
              const V = await Pe(
                `/api/playlist/${encodeURIComponent(d.collectionId)}?continuation=${encodeURIComponent(v)}`,
              );
              if (Zt.current !== T) return;
              const Z = za((V == null ? void 0 : V.tracks) || [], d);
              if (Z.length > 0) {
                const Ne = Date.now();
                ue((me) => {
                  if (!d.isLiked) return [...me, ...Z];
                  const Le = new Set(me.map((Me) => Me.id)),
                    Re = [];
                  for (const Me of Z) {
                    if (!(Me != null && Me.id) || Le.has(Me.id)) continue;
                    const lt = Kt.current.get(Me.id);
                    (lt && Ne - lt.at <= 6e3 && !lt.liked) ||
                      (Le.add(Me.id), Re.push(Me));
                  }
                  return Re.length > 0 ? [...me, ...Re] : me;
                });
              }
              const W = (V == null ? void 0 : V.continuation) ?? null;
              if (!W || $.has(W) || (Z.length === 0 && !W)) break;
              v = W;
            } catch {
              break;
            }
          }
        },
        [Pe],
      ),
      Ka = h.useCallback(
        (d, T = 0, v) => {
          if (d.length === 0) return;
          const $ = ++Zt.current,
            J = Math.max(0, Math.min(d.length - 1, T));
          (tt(
            d,
            J,
            v != null && v.forceLocal ? { resetShuffle: !0, forceLocal: !0 } : { resetShuffle: !0 },
          ),
            v != null && v.continuation && Fl(v, $));
        },
        [Fl, tt],
      ),
      Nt = h.useCallback(
        async (d) => {
          const T = ++Zt.current;
          if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.playQueue) {
            try {
              const v = await Pe(`/api/radio/${encodeURIComponent(d.id)}`);
              if (Zt.current !== T) return;
              const $ = ((v == null ? void 0 : v.tracks) || []).filter(
                (J) => J.id !== d.id,
              );
              tt($.length > 0 ? [d, ...$] : [d], 0);
            } catch {
              if (Zt.current === T) tt([d], 0);
            }
            return;
          }
          tt([d], 0);
          try {
            const v = await Pe(`/api/radio/${encodeURIComponent(d.id)}`);
            if (Zt.current !== T) return;
            const $ = ((v == null ? void 0 : v.tracks) || []).filter(
              (J) => J.id !== d.id,
            );
            $.length > 0 &&
              ue((J) => {
                var V;
                return ((V = J[0]) == null ? void 0 : V.id) !== d.id
                  ? J
                  : [d, ...$];
              });
          } catch {}
        },
        [Pe, tt],
      ),
      Ma = h.useCallback(
        async (d, T, v, $) => {
          const J = d === "playlists" ? Ut : fl,
            V = d === "playlists" ? oa : Na,
            Z = d === "playlists" ? Xa : Mn;
          if (!T || (!$ && !Qe.current.ytmCookie.trim())) {
            Oe.current === v && ((Z.current = !1), J(!1));
            return;
          }
          if (Z.current && V.current === v) return;
          ((V.current = v), (Z.current = !0), J(!0));
          const W = new Set();
          let Ne = T;
          try {
            for (let me = 0; me < 12 && Ne && !W.has(Ne); me += 1) {
              if (
                Oe.current !== v ||
                (W.add(Ne),
                await new Promise((Ze) => setTimeout(Ze, 120)),
                Oe.current !== v)
              )
                return;
              const Le = `/api/account/library/more?kind=${d}&continuation=${encodeURIComponent(Ne)}&maxPages=10`,
                Re = $
                  ? await fetch(Le, { headers: $ }).then(async (Ze) => {
                      if (!Ze.ok) throw new Error(`HTTP ${Ze.status}`);
                      return await Ze.json();
                    })
                  : await Pe(Le);
              if (Oe.current !== v) return;
              const Me = Array.isArray(Re == null ? void 0 : Re.cards)
                ? Re.cards
                : [];
              Me.length > 0 && Bt((Ze) => ({ ...Ze, [d]: Js(Ze[d], Me, d) }));
              const lt = (Re == null ? void 0 : Re.continuation) ?? null;
              if (!lt || W.has(lt) || (Me.length === 0 && !lt)) {
                Ne = null;
                break;
              }
              Ne = lt;
            }
          } catch {
          } finally {
            V.current === v && Oe.current === v && ((Z.current = !1), J(!1));
          }
        },
        [Pe],
      ),
      xt = h.useCallback(() => {
        (Kt.current.clear(), (Qa.current = !1), le([]), ne(_0));
      }, []),
      kn = h.useCallback((d) => {
        const T = Date.now();
        for (const [V, Z] of Kt.current.entries())
          T - Z.at > 6e3 && Kt.current.delete(V);
        const v = new Set(),
          $ = [];
        for (const V of d) {
          if (!(V != null && V.id) || v.has(V.id)) continue;
          const Z = Kt.current.get(V.id);
          (Z && !Z.liked) || (v.add(V.id), $.push(V));
        }
        const J = [];
        for (const [V, Z] of Kt.current.entries())
          Z.liked && !v.has(V) && (v.add(V), J.push(Z.track));
        return J.length > 0 ? [...J, ...$] : $;
      }, []),
      Ll = h.useCallback(
        async (d, T, v) => {
          if (
            !d ||
            (!v && !Qe.current.ytmCookie.trim()) ||
            (Qa.current && Jl.current === T)
          )
            return;
          ((Jl.current = T), (Qa.current = !0), ae(!0));
          const $ = new Set();
          let J = d;
          try {
            for (let V = 0; V < 40 && J && !$.has(J); V += 1) {
              if (
                Oe.current !== T ||
                ($.add(J),
                await new Promise((Ze) => setTimeout(Ze, 120)),
                Oe.current !== T)
              )
                return;
              const Z = `/api/playlist/LM?continuation=${encodeURIComponent(J)}`,
                W = v
                  ? await fetch(Z, { headers: v }).then(async (Ze) => {
                      if (!Ze.ok) throw new Error(`HTTP ${Ze.status}`);
                      return await Ze.json();
                    })
                  : await Pe(Z);
              if (Oe.current !== T) return;
              const Ne = Array.isArray(W == null ? void 0 : W.tracks)
                  ? W.tracks
                  : [],
                me = Date.now();
              let Le = dl.current.length,
                Re = 0;
              le((Ze) => {
                const Pa = new Set(Ze.map((zl) => zl.id)),
                  hi = [];
                for (const zl of Ne) {
                  if (!(zl != null && zl.id) || Pa.has(zl.id)) continue;
                  const Aa = Kt.current.get(zl.id);
                  (Aa && me - Aa.at <= 6e3 && !Aa.liked) ||
                    (Pa.add(zl.id), hi.push(zl));
                }
                Re = hi.length;
                const mi = hi.length > 0 ? [...Ze, ...hi] : Ze;
                return ((Le = mi.length), mi);
              });
              const Me = (W == null ? void 0 : W.continuation) ?? null,
                lt = !Me || $.has(Me) || (Ne.length === 0 && Re === 0);
              if (
                (ne((Ze) => ({
                  ...Ze,
                  count: Ze.count !== null ? Math.max(Ze.count, Le) : Le,
                  continuation: lt ? null : Me,
                })),
                lt)
              ) {
                J = null;
                break;
              }
              J = Me;
            }
          } catch {
          } finally {
            Jl.current === T && Oe.current === T && ((Qa.current = !1), ae(!1));
          }
        },
        [Pe],
      ),
      Wl = h.useCallback(
        (d, T, v, $) => {
          var W;
          if (v !== void 0 && Oe.current !== v) return;
          if (!T || !d) {
            xt();
            return;
          }
          const J = kn(Array.isArray(d.tracks) ? d.tracks : []),
            V = ((W = J[0]) == null ? void 0 : W.thumbs) || [],
            Z = d.continuation ?? null;
          (le(J),
            ne({
              title: d.title || "Titres aimés",
              subtitle: d.subtitle || "Playlist officielle • YouTube Music",
              thumbs: d.thumbs && d.thumbs.length > 0 ? d.thumbs : V,
              count:
                d.count !== null && d.count !== void 0
                  ? Math.max(J.length, d.count)
                  : J.length,
              continuation: Z,
            }),
            Z && v !== void 0 && Ll(Z, v, $));
        },
        [xt, Ll, kn],
      ),
      as = h.useCallback(async () => {
        var T;
        if (!Qe.current.ytmCookie.trim()) return (xt(), []);
        const d = Oe.current;
        Q(!0);
        try {
          const v = await Pe("/api/account/likes?maxPages=15");
          if (Oe.current !== d) return [];
          const $ = kn(
              Array.isArray(v == null ? void 0 : v.tracks) ? v.tracks : [],
            ),
            J = (v == null ? void 0 : v.continuation) ?? null;
          return (
            le($),
            ne({
              title: (v == null ? void 0 : v.title) || "Titres aimés",
              subtitle:
                (v == null ? void 0 : v.subtitle) ||
                "Playlist officielle • YouTube Music",
              thumbs:
                v != null && v.thumbs && v.thumbs.length > 0
                  ? v.thumbs
                  : ((T = $[0]) == null ? void 0 : T.thumbs) || [],
              count:
                (v == null ? void 0 : v.count) !== null &&
                (v == null ? void 0 : v.count) !== void 0
                  ? Math.max($.length, v.count)
                  : $.length,
              continuation: J,
            }),
            J && Ll(J, d),
            $
          );
        } finally {
          Oe.current === d && Q(!1);
        }
      }, [Pe, xt, Ll, kn]),
      uu = h.useCallback(async () => {
        const d = Jt.current.continuation;
        if (!d || re || Qa.current || !Qe.current.ytmCookie.trim()) return;
        const T = Oe.current;
        ae(!0);
        try {
          const v = await Pe(
            `/api/playlist/LM?continuation=${encodeURIComponent(d)}`,
          );
          if (Oe.current !== T) return;
          const $ = Date.now();
          let J = dl.current.length;
          (le((V) => {
            const Z = new Set(V.map((me) => me.id)),
              W = [];
            for (const me of (v == null ? void 0 : v.tracks) || []) {
              if (!(me != null && me.id) || Z.has(me.id)) continue;
              const Le = Kt.current.get(me.id);
              (Le && $ - Le.at <= 6e3 && !Le.liked) ||
                (Z.add(me.id), W.push(me));
            }
            const Ne = W.length > 0 ? [...V, ...W] : V;
            return ((J = Ne.length), Ne);
          }),
            ne((V) => ({
              ...V,
              count: V.count !== null ? Math.max(V.count, J) : J,
              continuation: (v == null ? void 0 : v.continuation) ?? null,
            })));
        } catch (v) {
          Ue(
            (v == null ? void 0 : v.message) ||
              "Impossible de charger plus de titres aimés",
          );
        } finally {
          Oe.current === T && ae(!1);
        }
      }, [Pe, re, Ue]),
      cu = h.useCallback(
        async (d, T = !1) => {
          var $, J, V;
          const v = ++Zt.current;
          if (d.kind === "song") {
            tt([d.track], 0);
            try {
              const Z = await Pe(
                `/api/radio/${encodeURIComponent(d.track.id)}`,
              );
              if (Zt.current !== v) return;
              const W = ((Z == null ? void 0 : Z.tracks) || []).filter(
                (Ne) => Ne.id !== d.track.id,
              );
              W.length > 0 &&
                ue((Ne) => {
                  var me;
                  return ((me = Ne[0]) == null ? void 0 : me.id) !== d.track.id
                    ? Ne
                    : [d.track, ...W];
                });
            } catch {}
            return;
          }
          if (d.kind === "album" || d.kind === "playlist") {
            if (d.kind === "playlist" && d.id.startsWith("local:")) {
              const Z = Dt.find((W) => W.id === d.id);
              Z != null &&
                Z.tracks.length &&
                tt(
                  T ? Ga(Z.tracks) : Z.tracks,
                  0,
                  T ? { shuffled: !0, originalOrder: Z.tracks } : { resetShuffle: !0 },
                );
              return;
            }
            if (d.kind === "playlist" && kc(d.id)) {
              if (!Qe.current.ytmCookie.trim()) {
                (Ue(
                  "Connectez votre compte Google pour lire vos titres aimés YouTube Music.",
                ),
                  Kl("login"));
                return;
              }
              try {
                let Z = dl.current.length > 0 ? [...dl.current] : await as();
                if (Zt.current !== v) return;
                let W = Jt.current.continuation;
                if (T && W) {
                  const Ne = new Set(Z.map((Le) => Le.id)),
                    me = new Set();
                  for (let Le = 0; Le < 20 && W && !me.has(W); Le += 1) {
                    if (Zt.current !== v) return;
                    me.add(W);
                    const Re = await Pe(
                      `/api/playlist/LM?continuation=${encodeURIComponent(W)}`,
                    ).catch(() => null);
                    if (!Re) break;
                    for (const Me of Re.tracks || [])
                      Me != null &&
                        Me.id &&
                        !Ne.has(Me.id) &&
                        (Ne.add(Me.id), Z.push(Me));
                    W =
                      Re.continuation && !me.has(Re.continuation)
                        ? Re.continuation
                        : null;
                  }
                  if (Zt.current !== v) return;
                }
                Z.length > 0
                  ? (tt(
                      T ? Ga(Z) : Z,
                      0,
                      T ? { shuffled: !0, originalOrder: Z } : { resetShuffle: !0 },
                    ),
                    !T &&
                      W &&
                      Fl(
                        { collectionId: "LM", continuation: W, isLiked: !0 },
                        v,
                      ))
                  : Ue(
                      "Aucun titre aimé sur cette chaîne YouTube Music pour l’instant",
                    );
              } catch (Z) {
                Ue(
                  (Z == null ? void 0 : Z.message) ||
                    "Impossible de charger vos titres aimés YouTube Music",
                );
              }
              return;
            }
            try {
              const Z =
                  d.kind === "album"
                    ? `/api/album/${encodeURIComponent(d.id)}`
                    : T
                      ? `/api/playlist/${encodeURIComponent(d.id)}?all=1`
                      : `/api/playlist/${encodeURIComponent(d.id)}`,
                W = await Pe(Z);
              if (Zt.current !== v) return;
              const Ne = [...((W == null ? void 0 : W.tracks) || [])];
              let me = (W == null ? void 0 : W.continuation) ?? null;
              if (T && me) {
                const Le = new Set();
                for (let Re = 0; Re < 15 && me && !Le.has(me); Re += 1) {
                  if (Zt.current !== v) return;
                  Le.add(me);
                  const Me = await Pe(
                    `/api/playlist/${encodeURIComponent(d.id)}?continuation=${encodeURIComponent(me)}`,
                  ).catch(() => null);
                  if (
                    !(
                      ($ = Me == null ? void 0 : Me.tracks) != null && $.length
                    ) &&
                    !(Me != null && Me.continuation)
                  )
                    break;
                  ((J = Me == null ? void 0 : Me.tracks) != null &&
                    J.length &&
                    Ne.push(
                      ...za(Me.tracks, {
                        collectionId: d.id,
                        isAlbum: d.kind === "album",
                        albumTitle: W.title,
                        albumThumbs: W.thumbs,
                        albumArtists: W.artists,
                      }),
                    ),
                    (me =
                      Me != null && Me.continuation && !Le.has(Me.continuation)
                        ? Me.continuation
                        : null));
                }
                if (Zt.current !== v) return;
              }
              Ne.length > 0
                ? (tt(
                    T ? Ga(Ne) : Ne,
                    0,
                    T ? { shuffled: !0, originalOrder: Ne } : { resetShuffle: !0 },
                  ),
                  !T &&
                    me &&
                    Fl(
                      {
                        collectionId: d.id,
                        continuation: me,
                        isAlbum: d.kind === "album",
                        albumTitle: W.title,
                        albumThumbs: W.thumbs,
                        albumArtists: W.artists,
                      },
                      v,
                    ))
                : Ue("Aucun titre lisible trouvé dans cette collection");
            } catch (Z) {
              Ue(
                (Z == null ? void 0 : Z.message) ||
                  "Impossible de charger la collection",
              );
            }
          } else if (d.kind === "artist")
            try {
              const Z = await Pe(`/api/artist/${encodeURIComponent(d.id)}`);
              if (Zt.current !== v) return;
              (V = Z == null ? void 0 : Z.top) != null &&
                V.length &&
                tt(
                  T ? Ga(Z.top) : Z.top,
                  0,
                  T ? { shuffled: !0, originalOrder: Z.top } : { resetShuffle: !0 },
                );
            } catch {
              Ue("Impossible de lire les titres de cet artiste");
            }
        },
        [Pe, Fl, tt, Dt, as, Ue],
      ),
      Lc = h.useCallback(
        (d) => {
          switch (d.kind) {
            case "song":
              Nt(d.track);
              break;
            case "album":
              Za({ page: "album", id: d.id });
              break;
            case "playlist":
              Za({ page: "playlist", id: kc(d.id) ? "LM" : d.id });
              break;
            case "artist":
              Za({ page: "artist", id: d.id });
              break;
            case "mood":
              Za({ page: "mood", title: d.title, params: d.params });
              break;
          }
        },
        [Za, Nt],
      ),
      $e = h.useRef({
        queue: _,
        queueIndex: se,
        repeat: I,
        autoplay: j.autoplay,
      });
    $e.current = { queue: _, queueIndex: se, repeat: I, autoplay: j.autoplay };
    const fa = h.useCallback((rawOpts) => {
        if (bitChordPlayEngine.isGuest) {
          bitChordPlayEngine.sendControl("next");
          return;
        }
        if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.sendCommand) {
          const cur = activeControlRef.current;
          if (cur?.isRemoteMirror && cur.activeQueue.length > 0 && cur.activeQueueIndex + 1 < cur.activeQueue.length) {
            const nxt = cur.activeQueue[cur.activeQueueIndex + 1];
            setConnectRemoteState((prev) =>
              prev?.state && nxt
                ? {
                    ...prev,
                    state: {
                      ...prev.state,
                      videoId: nxt.id,
                      title: nxt.title,
                      artist: formatArtists(nxt.artists, "YouTube Music"),
                      artwork: $t(nxt.thumbs, 544) || prev.state.artwork,
                      duration: nxt.duration || 0,
                      currentTime: 0,
                      isPlaying: true,
                      queueIndex: cur.activeQueueIndex + 1,
                      lastUpdated: Date.now(),
                    },
                  }
                : prev,
            );
          }
          connectPhoneBridgeRef.current.sendCommand("NEXT");
          return;
        }
        const opts =
          rawOpts && typeof rawOpts === "object" && !("nativeEvent" in rawOpts)
            ? rawOpts
            : {};
        const d = $e.current;
        if (d.queue.length !== 0) {
          if (d.repeat === "one") {
            (nt.seekTo(0), nt.getSnapshot().playing || nt.togglePlay());
            return;
          }
          const manualCf =
            !opts.fromEnded &&
            !opts.crossfade &&
            nt.getEffectiveCrossfadeSec() > 0 &&
            nt.getSnapshot().playing;
          const nextOpts = opts.crossfade
            ? { crossfade: !0 }
            : manualCf
              ? { crossfade: !0, manual: !0 }
              : void 0;
          if (d.queueIndex + 1 < d.queue.length) tt(d.queue, d.queueIndex + 1, nextOpts);
          else if (d.repeat === "all") tt(d.queue, 0, nextOpts);
          else if (d.autoplay) {
            const T = d.queue[d.queue.length - 1];
            T &&
              Pe(`/api/radio/${encodeURIComponent(T.id)}`)
                .then((v) => {
                  const $ = new Set($e.current.queue.map((V) => V.id)),
                    J = ((v == null ? void 0 : v.tracks) || []).filter(
                      (V) => !$.has(V.id),
                    );
                  if (J.length > 0) {
                    const V = [...$e.current.queue, ...J];
                    tt(V, d.queue.length, nextOpts);
                  }
                })
                .catch(() => {});
          }
        }
      }, [Pe, tt]),
      da = h.useCallback(() => {
        if (bitChordPlayEngine.isGuest) {
          bitChordPlayEngine.sendControl("prev");
          return;
        }
        if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.sendCommand) {
          const cur = activeControlRef.current;
          const tSec = cur?.isRemoteMirror ? computeRemoteTimeSec(cur.remoteRaw) : 0;
          if (cur?.isRemoteMirror && tSec > 3.5) {
            seekPlayback(0);
            connectPhoneBridgeRef.current.sendCommand("PREV");
            return;
          }
          if (cur?.isRemoteMirror && cur.activeQueueIndex > 0) {
            const prv = cur.activeQueue[cur.activeQueueIndex - 1];
            setConnectRemoteState((prev) =>
              prev?.state && prv
                ? {
                    ...prev,
                    state: {
                      ...prev.state,
                      videoId: prv.id,
                      title: prv.title,
                      artist: formatArtists(prv.artists, "YouTube Music"),
                      artwork: $t(prv.thumbs, 544) || prev.state.artwork,
                      duration: prv.duration || 0,
                      currentTime: 0,
                      isPlaying: true,
                      queueIndex: cur.activeQueueIndex - 1,
                      lastUpdated: Date.now(),
                    },
                  }
                : prev,
            );
          }
          connectPhoneBridgeRef.current.sendCommand("PREV");
          return;
        }
        if (nt.getSmoothTimeSec() > 3.5) {
          nt.seekTo(0);
          return;
        }
        const d = $e.current;
        const manualCf =
          nt.getEffectiveCrossfadeSec() > 0 && nt.getSnapshot().playing
            ? { crossfade: !0, manual: !0 }
            : void 0;
        d.queueIndex > 0 ? tt(d.queue, d.queueIndex - 1, manualCf) : nt.seekTo(0);
      }, [tt]);
    (h.useEffect(() => {
      nt.setOnEnded(() => fa({ fromEnded: !0 }));
      nt.setOnCrossfadeNext(() => fa({ crossfade: !0 }));
      nt.setOnSponsorSkip((seg) => {
        Ue(`Passage ignoré (SponsorBlock : ${seg?.category || "intro"})`);
      });
    }, [fa, Ue]),
      h.useEffect(() => {
        "mediaSession" in navigator &&
          (navigator.mediaSession.setActionHandler("play", () =>
            nt.togglePlay(),
          ),
          navigator.mediaSession.setActionHandler("pause", () =>
            nt.togglePlay(),
          ),
          navigator.mediaSession.setActionHandler("nexttrack", fa),
          navigator.mediaSession.setActionHandler("previoustrack", da));
      }, [fa, da]));
    const fi = h.useCallback(
        (d) => {
          if (bitChordPlayEngine.isGuest) {
            bitChordPlayEngine.sendTrackCommand("enqueue", d);
            Ue("Ajouté à la file BitChord+ Play");
            return;
          }
          if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.enqueueTrack) {
            connectPhoneBridgeRef.current.enqueueTrack(d);
            setConnectRemoteState((prev) =>
              prev?.state
                ? {
                    ...prev,
                    state: {
                      ...prev.state,
                      queue: [
                        ...normalizeFirebaseArray(prev.state.queue),
                        {
                          id: d.id,
                          title: d.title,
                          artist: formatArtists(d.artists, "YouTube Music"),
                          artistId: d.artists?.[0]?.id || "",
                          album: d.album?.name || "",
                          albumId: d.album?.id || "",
                          artwork: $t(d.thumbs, 300) || "",
                          duration: Math.max(0, Math.round(Number(d.duration || 0))),
                        },
                      ],
                    },
                  }
                : prev,
            );
            ue((T) => [...T, d]);
            Ue(`Ajouté « ${d.title} » à la file d’attente du téléphone`);
            return;
          }
          if (_.length === 0) {
            tt([d], 0);
            return;
          }
          (ue((T) => [...T, d]),
            Ue(`Ajouté « ${d.title} » à la file d’attente`));
        },
        [tt, _.length, Ue],
      ),
      Pl = h.useCallback(
        (d) => {
          if (bitChordPlayEngine.isGuest) {
            bitChordPlayEngine.sendTrackCommand("play_next", d);
            Ue("À suivre sur BitChord+ Play");
            return;
          }
          if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.playNextTrack) {
            connectPhoneBridgeRef.current.playNextTrack(d);
            setConnectRemoteState((prev) => {
              if (!prev?.state) return prev;
              const q = [...normalizeFirebaseArray(prev.state.queue)];
              const idx = Math.max(0, (Number(prev.state.queueIndex) || 0) + 1);
              q.splice(idx, 0, {
                id: d.id,
                title: d.title,
                artist: formatArtists(d.artists, "YouTube Music"),
                artistId: d.artists?.[0]?.id || "",
                album: d.album?.name || "",
                albumId: d.album?.id || "",
                artwork: $t(d.thumbs, 300) || "",
                duration: Math.max(0, Math.round(Number(d.duration || 0))),
              });
              return { ...prev, state: { ...prev.state, queue: q } };
            });
            ue((T) => {
              const v = Math.max(0, se + 1),
                $ = [...T];
              return ($.splice(v, 0, d), $);
            });
            Ue(`Lecture suivante sur téléphone : « ${d.title} »`);
            return;
          }
          if (_.length === 0) {
            tt([d], 0);
            return;
          }
          (ue((T) => {
            const v = Math.max(0, se + 1),
              $ = [...T];
            return ($.splice(v, 0, d), $);
          }),
            Ue(`Lecture suivante : « ${d.title} »`));
        },
        [tt, _.length, se, Ue],
      ),
      hl = h.useCallback(() => {
        if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.sendCommand) {
          connectPhoneBridgeRef.current.sendCommand("TOGGLE_SHUFFLE");
          setConnectRemoteState((prev) =>
            prev?.state ? { ...prev, state: { ...prev.state, shuffleOn: !prev.state.shuffleOn } } : prev,
          );
          if (activeControlRef.current?.isRemoteMirror) return;
        }
        if (pe) {
          const d = de.current;
          de.current = null;
          const T = se >= 0 ? _[se] : void 0;
          if (d && d.length) {
            const v = new Set(d.map((V) => V.id)),
              $ = [...d, ..._.filter((V) => !v.has(V.id))],
              J = T ? $.findIndex((V) => V.id === T.id) : -1;
            (ue($), J >= 0 && P(J));
          }
          (Te(!1), Ue("Lecture aléatoire désactivée"));
        } else {
          if (((de.current = _), _.length > 2 && se >= 0)) {
            const d = _.slice(0, se + 1);
            ue([...d, ...Ga(_.slice(se + 1))]);
          }
          (Te(!0), Ue("Lecture aléatoire activée"));
        }
      }, [pe, _, se, Ue]),
      ru = h.useCallback(
        (d) => {
          if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.removeFromQueue) {
            const cur = activeControlRef.current;
            const curQ = cur?.isRemoteMirror ? cur.activeQueue : _;
            connectPhoneBridgeRef.current.removeFromQueue(d, curQ[d]?.id);
            if (cur?.isRemoteMirror) {
              setConnectRemoteState((prev) => {
                if (!prev?.state || !Array.isArray(prev.state.queue)) return prev;
                const q = prev.state.queue.filter((_, idx) => idx !== d);
                const curIdx = Number(prev.state.queueIndex || 0);
                return {
                  ...prev,
                  state: { ...prev.state, queue: q, queueIndex: d < curIdx ? Math.max(0, curIdx - 1) : curIdx },
                };
              });
              return;
            }
          }
          d !== se &&
            (ue((T) => T.filter((v, $) => $ !== d)),
            d < se && P((T) => Math.max(0, T - 1)));
        },
        [se, _],
      ),
      Hc = h.useCallback(
        (d, T) => {
          if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.moveInQueue) {
            connectPhoneBridgeRef.current.moveInQueue(d, T);
            if (activeControlRef.current?.isRemoteMirror) {
              setConnectRemoteState((prev) => {
                if (!prev?.state || !Array.isArray(prev.state.queue)) return prev;
                const q = [...prev.state.queue];
                const [moved] = q.splice(d, 1);
                if (moved) q.splice(T, 0, moved);
                return { ...prev, state: { ...prev.state, queue: q } };
              });
              return;
            }
          }
          ue((v) => {
            if (T <= se || d <= se || T >= v.length || d === T) return v;
            const $ = [...v],
              [J] = $.splice(d, 1);
            return ($.splice(T, 0, J), $);
          });
        },
        [se],
      ),
      clearUpcomingQueue = h.useCallback(() => {
        if (connectTargetRef.current === "phone" && activeControlRef.current?.isRemoteMirror) {
          const curTrack = activeControlRef.current.activeTrack;
          if (curTrack && connectPhoneBridgeRef.current?.playQueue) {
            connectPhoneBridgeRef.current.playQueue([curTrack], 0);
            Ue("Titres suivants vidés sur le téléphone");
            return;
          }
        }
        ue((v) => (se >= 0 ? v.slice(0, se + 1) : []));
        Ue("File d’attente suivante vidée");
      }, [se, Ue]),
      ns = h.useCallback(
        (d) => {
          if (connectTargetRef.current === "phone" && connectPhoneBridgeRef.current?.jumpToQueue) {
            const cur = activeControlRef.current;
            const curQ = cur?.isRemoteMirror ? cur.activeQueue : _;
            const target = curQ[d];
            if (target) {
              setConnectRemoteState((prev) =>
                prev?.state
                  ? {
                      ...prev,
                      state: {
                        ...prev.state,
                        videoId: target.id,
                        title: target.title,
                        artist: formatArtists(target.artists, "YouTube Music"),
                        artwork: $t(target.thumbs, 544) || prev.state.artwork,
                        duration: target.duration || 0,
                        currentTime: 0,
                        isPlaying: true,
                        queueIndex: d,
                        lastUpdated: Date.now(),
                      },
                    }
                  : prev,
              );
              P(d);
              ls(target);
              connectPhoneBridgeRef.current.jumpToQueue(d, target.id);
            }
            return;
          }
          d >= 0 && d < _.length && tt(_, d);
        },
        [tt, _, ls],
      ),
      di = h.useCallback(() => {
        if (bitChordPlayEngine.isGuest) {
          bitChordPlayEngine.sendControl("toggle_play");
          return;
        }
        if (connectTargetRef.current === "phone") {
          const bridge = connectPhoneBridgeRef.current;
          if (!bridge?.sendCommand) {
            setConnectTarget("local");
          } else if (!connectRemoteState?.state?.videoId && H && _.length > 0 && bridge.playQueue) {
            bridge.playQueue(_, Math.max(0, se));
            return;
          } else {
            setConnectRemoteState((prev) => {
              if (!prev?.state) return prev;
              const nowSec = Math.round(computeRemoteTimeSec(prev.state));
              const nowMs =
                typeof window !== "undefined" && typeof window.__ytmServerNow === "function"
                  ? window.__ytmServerNow()
                  : Date.now();
              return {
                ...prev,
                state: {
                  ...prev.state,
                  currentTime: nowSec,
                  isPlaying: !prev.state.isPlaying,
                  lastUpdated: nowMs,
                },
              };
            });
            bridge.sendCommand("TOGGLE_PLAY");
            return;
          }
        }
        if (!nt.currentTrack && H && _.length > 0) {
          tt(_, Math.max(0, se), { forceLocal: !0 });
          return;
        }
        nt.togglePlay();
      }, [connectRemoteState?.state?.videoId, H, _, se, tt, setConnectTarget]),
      is = h.useCallback(() => {
        (Ce("lyrics"), ve(!0));
      }, []),
      ul = h.useCallback(() => {
        ie ? Ce((d) => (d === "upnext" ? "art" : "upnext")) : oe((d) => !d);
      }, [ie]),
      ss = h.useCallback(() => {
        (oe(!1), Ce("upnext"), ve(!0));
      }, []),
      ou = h.useCallback(
        (d) => {
          if (!(d != null && d.id)) return;
          if (!Qe.current.ytmCookie.trim()) {
            (Ue(
              "Connectez votre compte Google pour synchroniser vos titres aimés sur YouTube Music.",
            ),
              Kl("login"));
            return;
          }
          if (It.current.has(d.id)) return;
          It.current.add(d.id);
          const T = Oe.current,
            v = dl.current,
            $ = v.findIndex((W) => W.id === d.id),
            J = $ >= 0,
            V = !J;
          Kt.current.set(d.id, { liked: V, track: d, at: Date.now() });
          const Z = V
            ? [d, ...v.filter((W) => W.id !== d.id)]
            : v.filter((W) => W.id !== d.id);
          (le(Z),
            ne((W) => {
              var Ne;
              return {
                ...W,
                count:
                  W.count !== null
                    ? Math.max(Z.length, W.count + (V ? 1 : -1))
                    : Z.length,
                thumbs:
                  W.thumbs.length > 0
                    ? W.thumbs
                    : V && (Ne = d.thumbs) != null && Ne.length
                      ? d.thumbs
                      : W.thumbs,
              };
            }),
            (async () => {
              try {
                (await Pe("/api/account/like", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ videoId: d.id, liked: V }),
                }),
                  notifyLibraryCatalogMutated(),
                  Oe.current === T &&
                    (Kt.current.set(d.id, {
                      liked: V,
                      track: d,
                      at: Date.now(),
                    }),
                    Ue(
                      V
                        ? "Ajouté aux titres aimés YouTube Music"
                        : "Retiré des titres aimés YouTube Music",
                    )));
              } catch (W) {
                (Kt.current.delete(d.id),
                  Oe.current === T &&
                    (le((Ne) => {
                      const me = Ne.filter((Le) => Le.id !== d.id);
                      if (J) {
                        const Le = [...me],
                          Re = $ >= 0 && $ <= Le.length ? $ : 0;
                        return (Le.splice(Re, 0, d), Le);
                      }
                      return me;
                    }),
                    ne((Ne) => ({
                      ...Ne,
                      count:
                        Ne.count !== null
                          ? Math.max(0, Ne.count + (V ? -1 : 1))
                          : Ne.count,
                    })),
                    (W == null ? void 0 : W.status) === 401
                      ? (Ue(
                          "Session Google expirée. Reconnectez-vous pour enregistrer ce titre aimé.",
                        ),
                        Kl("login"))
                      : Ue(
                          (W == null ? void 0 : W.message) ||
                            "Impossible de synchroniser ce titre aimé avec YouTube Music",
                        )));
              } finally {
                It.current.delete(d.id);
              }
            })());
        },
        [Pe, Ue],
      ),
      En = h.useCallback(
        (d) => {
          const T = (v) => v.replace(/^VL/, "");
          return d.kind === "album"
            ? Y.some(
                (v) => v.target.kind === "album" && v.target.id === d.id,
              ) ||
                ol.albums.some(
                  (v) => v.target.kind === "album" && v.target.id === d.id,
                )
            : d.kind === "playlist"
              ? kc(d.id)
                ? !1
                : Xe.some(
                    (v) =>
                      v.target.kind === "playlist" &&
                      T(v.target.id) === T(d.id),
                  ) ||
                  ol.playlists.some(
                    (v) =>
                      v.target.kind === "playlist" &&
                      T(v.target.id) === T(d.id),
                  )
              : !1;
        },
        [Y, Xe, ol],
      ),
      Ia = h.useCallback(
        (d) => {
          if (pf(d)) return;
          const T = d.target.kind;
          if (T !== "album" && T !== "playlist") return;
          const v = d.target.id,
            $ = (Re) => Re.replace(/^VL/, ""),
            J = (Re) => Re.target.kind === T && $(Re.target.id) === $(v),
            Z = !En(d.target),
            W = T === "album" ? "albums" : "playlists",
            Ne = (Re) => {
              const Me = (lt) =>
                Re
                  ? [d, ...lt.filter((Ze) => !J(Ze))]
                  : lt.filter((Ze) => !J(Ze));
              (T === "album"
                ? be((lt) => {
                    const Ze = Me(lt);
                    return (Ol("saved_albums", Ze), Ze);
                  })
                : pl((lt) => {
                    const Ze = Me(lt);
                    return (Ol("saved_playlists", Ze), Ze);
                  }),
                Bt((lt) => ({ ...lt, [W]: Me(lt[W]) })));
            };
          Ne(Z);
          const me = T === "album" ? "Album" : "Playlist",
            Le = T === "playlist" ? "e" : "";
          if (!Qe.current.ytmCookie.trim()) {
            Ue(
              Z
                ? `${me} enregistré${Le} dans la bibliothèque`
                : `${me} retiré${Le} de la bibliothèque`,
            );
            return;
          }
          (async () => {
            try {
              (await Pe("/api/account/library/save", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ kind: T, id: v, saved: Z }),
              }),
                notifyLibraryCatalogMutated(),
                Ue(
                  Z
                    ? `${me} ajouté${Le} à votre bibliothèque YouTube Music`
                    : `${me} retiré${Le} de votre bibliothèque YouTube Music`,
                ));
            } catch (Re) {
              (Ne(!Z),
                (Re == null ? void 0 : Re.status) === 401
                  ? (Ue(
                      "Session Google expirée. Reconnectez-vous pour synchroniser la bibliothèque.",
                    ),
                    Kl("login"))
                  : Ue(
                      (Re == null ? void 0 : Re.message) ||
                        "Impossible de synchroniser avec YouTube Music",
                    ));
            }
          })();
        },
        [Pe, En, Ue],
      ),
      fu = h.useCallback(
        (d, T, v = []) => {
          const $ = {
            id: `local:${Date.now().toString(36)}`,
            title: d.trim() || "Playlist sans titre",
            description: T.trim(),
            tracks: v,
            createdAt: Date.now(),
          };
          return (
            jt((J) => {
              const V = [$, ...J];
              return (Ol("local_playlists", V), V);
            }),
            Ue(`Playlist « ${$.title} » créée`),
            $
          );
        },
        [Ue],
      ),
      du = h.useCallback(
        (d, T) => {
          (jt((v) => {
            const $ = v.map((J) => {
              if (J.id !== d) return J;
              const V = new Set(J.tracks.map((W) => W.id)),
                Z = [...J.tracks, ...T.filter((W) => !V.has(W.id))];
              return { ...J, tracks: Z };
            });
            return (Ol("local_playlists", $), $);
          }),
            Ue(
              `${T.length} ${T.length === 1 ? "titre ajouté" : "titres ajoutés"} à la playlist`,
            ));
        },
        [Ue],
      ),
      Ja = h.useCallback((d, T) => {
        jt((v) => {
          const $ = v.map((J) =>
            J.id !== d
              ? J
              : { ...J, tracks: J.tracks.filter((V, Z) => Z !== T) },
          );
          return (Ol("local_playlists", $), $);
        });
      }, []),
      Bc = h.useCallback(
        (d) => {
          (jt((T) => {
            const v = T.filter(($) => $.id !== d);
            return (Ol("local_playlists", v), v);
          }),
            Ue("Playlist supprimée"));
        },
        [Ue],
      ),
      hu = h.useCallback((d) => {
        Tt((T) => {
          const v = T.filter(
              (J) => J.query.toLowerCase() !== d.query.toLowerCase(),
            ),
            $ = [d, ...v].slice(0, 12);
          return (Ol("recent_searches", $), $);
        });
      }, []),
      mu = h.useCallback((d) => {
        Tt((T) => {
          const v = T.filter(($, J) => J !== d);
          return (Ol("recent_searches", v), v);
        });
      }, []),
      ea = h.useRef(""),
      Nl = h.useCallback(
        async (d) => {
          const T = ((d == null ? void 0 : d.cookie) ?? j.ytmCookie).trim(),
            v = ((d == null ? void 0 : d.pageId) ?? j.ytmPageId).trim(),
            $ = ((d == null ? void 0 : d.authUser) ?? j.ytmAuthUser).trim(),
            J = Oe.current;
          if (
            ((Xa.current = !1),
            (Mn.current = !1),
            (Qa.current = !1),
            (oa.current = -1),
            (Na.current = -1),
            (Jl.current = -1),
            !T)
          )
            return (
              il(Ya),
              Bt({ playlists: [], albums: [], artists: [], history: [] }),
              xt(),
              ct(),
              Q(!1),
              he(!1),
              Ut(!1),
              fl(!1),
              Ya
            );
          (Q(!0), he(!0), Ut(!0), fl(!0));
          try {
            const V = { "x-ytm-cookie": T };
            (v && (V["x-ytm-page-id"] = v), $ && (V["x-ytm-authuser"] = $));
            const [Z, W] = await Promise.all([
              fetch("/api/account/profile", { headers: V }).then((me) =>
                me.json(),
              ),
              fetch("/api/account/library", { headers: V }).then((me) =>
                me.json(),
              ),
            ]);
            if (Oe.current !== J) return Ya;
            const Ne = Z != null && Z.signedIn ? Z : Ya;
            if ((il(Ne), Ne.signedIn && W)) {
              lastLibFetchAtRef.current = Date.now();
              const me = gt(Array.isArray(W.history) ? W.history : []);
              ((Il.current = !1), Et(me), Ht(W.historyContinuation ?? null));
              const Le = Js([], W.playlists || [], "playlists"),
                Re = Js([], W.albums || [], "albums"),
                Ar = Js([], W.artists || [], "artists");
              (Bt({ playlists: Le, albums: Re, artists: Ar, history: me }),
                Wl(W.liked, !0, J, V),
                W.playlistsContinuation
                  ? Ma("playlists", W.playlistsContinuation, J, V)
                  : Ut(!1),
                W.albumsContinuation
                  ? Ma("albums", W.albumsContinuation, J, V)
                  : fl(!1));
            } else
              (Bt({ playlists: [], albums: [], artists: [], history: [] }),
                xt(),
                ct(),
                Ut(!1),
                fl(!1));
            return Ne;
          } catch {
            return (
              Oe.current === J && (il(Ya), xt(), ct(), Ut(!1), fl(!1)),
              Ya
            );
          } finally {
            Oe.current === J && (Q(!1), he(!1));
          }
        },
        [Wl, ct, xt, Ma, gt, j.ytmCookie, j.ytmPageId, j.ytmAuthUser],
      ),
      lastLibFetchAtRef = h.useRef(0),
      refreshLibrarySilent = h.useCallback(async () => {
        const T = Qe.current.ytmCookie.trim(),
          v = Qe.current.ytmPageId.trim(),
          $ = Qe.current.ytmAuthUser.trim();
        if (!T) return;
        const J = Oe.current;
        try {
          const V = { "x-ytm-cookie": T };
          (v && (V["x-ytm-page-id"] = v), $ && (V["x-ytm-authuser"] = $));
          const W = await fetch("/api/account/library", { headers: V }).then((me) => me.json());
          if (Oe.current !== J || !W) return;
          lastLibFetchAtRef.current = Date.now();
          const me = gt(Array.isArray(W.history) ? W.history : []);
          ((Il.current = !1), Et(me), Ht(W.historyContinuation ?? null));
          const Le = Js([], W.playlists || [], "playlists"),
            Re = Js([], W.albums || [], "albums"),
            Ar = Js([], W.artists || [], "artists");
          (Bt({ playlists: Le, albums: Re, artists: Ar, history: me }),
            Wl(W.liked, !0, J, V));
        } catch {}
      }, [Wl, gt]),
      Yc = h.useCallback(async () => {
        Qe.current.ytmCookie.trim() &&
          ((Oe.current += 1), (lastLibFetchAtRef.current = Date.now()), await Promise.all([Nl(), Gt().catch(() => [])]));
      }, [Gt, Nl]),
      libSyncEffect = (h.useEffect(() => {
        let timer = 0;
        let lastRemoteRefreshAt = 0;
        const triggerRemoteRefresh = () => {
          if (!Qe.current.ytmCookie.trim()) return;
          const now = Date.now();
          const wait = Math.max(1200, 4000 - (now - lastRemoteRefreshAt));
          if (timer) window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            timer = 0;
            lastRemoteRefreshAt = Date.now();
            refreshLibrarySilent();
          }, wait);
        };
        const onWake = () => {
          if (document.visibilityState === "hidden") return;
          if (!Qe.current.ytmCookie.trim()) return;
          if (Date.now() - lastLibFetchAtRef.current >= 120_000) {
            refreshLibrarySilent();
          }
        };
        window.addEventListener(REMOTE_CATALOG_EVENT, triggerRemoteRefresh);
        window.addEventListener("focus", onWake);
        document.addEventListener("visibilitychange", onWake);
        return () => {
          if (timer) window.clearTimeout(timer);
          window.removeEventListener(REMOTE_CATALOG_EVENT, triggerRemoteRefresh);
          window.removeEventListener("focus", onWake);
          document.removeEventListener("visibilitychange", onWake);
        };
      }, [refreshLibrarySilent]), null),
      wn = h.useRef(!1);
    (h.useEffect(() => {
      wn.current ||
        ((wn.current = !0),
        !j.ytmCookie.trim() &&
          fetch("/api/account/session")
            .then((d) => d.json())
            .then((d) => {
              d != null &&
                d.cookie &&
                (sl({
                  ytmCookie: d.cookie,
                  ytmPageId: d.pageId || "",
                  ytmAuthUser: d.authUser || "0",
                  ytmProfileId: d.profileId || "",
                }),
                Va((T) => T + 1));
            })
            .catch(() => {}));
    }, [j.ytmCookie, sl]),
      h.useEffect(() => {
        const d = j.ytmCookie.trim(),
          T = j.ytmPageId.trim(),
          v = j.ytmAuthUser.trim(),
          $ = `${d}\0${T}\0${v}`;
        if (!d) {
          ((Oe.current += 1),
            (Xa.current = !1),
            (Mn.current = !1),
            il(Ya),
            Bt({ playlists: [], albums: [], artists: [], history: [] }),
            xt(),
            ct(),
            Q(!1),
            he(!1),
            Ut(!1),
            fl(!1));
          return;
        }
        if (ea.current === $) {
          ea.current = "";
          return;
        }
        Nl();
      }, [j.ytmCookie, j.ytmPageId, j.ytmAuthUser, Nl, xt, ct]));
    const Hl = h.useCallback(
        async (d, T) => {
          Oe.current += 1;
          const v = Oe.current;
          ((Xa.current = !1),
            (Mn.current = !1),
            (oa.current = -1),
            (Na.current = -1),
            (Jl.current = -1),
            xt(),
            ct());
          const $ = d.trim(),
            J = (T.pageId || "").trim(),
            V = (T.authUser || "0").trim() || "0",
            Z = `${Qe.current.ytmCookie.trim()}\0${Qe.current.ytmPageId.trim()}\0${Qe.current.ytmAuthUser.trim()}`,
            W = `${$}\0${J}\0${V}`;
          (W !== Z && (ea.current = W),
            sl({
              ytmCookie: $,
              ytmPageId: J,
              ytmAuthUser: V,
              ytmProfileId: T.activeProfileId || "",
            }),
            il(T),
            Va((Ne) => Ne + 1),
            Q(!0),
            he(!0),
            Ut(!0),
            fl(!0));
          try {
            const Ne = { "x-ytm-cookie": $ };
            (J && (Ne["x-ytm-page-id"] = J), V && (Ne["x-ytm-authuser"] = V));
            const me = await fetch("/api/account/library", {
              headers: Ne,
            }).then((Re) => Re.json());
            if (Oe.current !== v) return;
            const Le = gt(
              Array.isArray(me == null ? void 0 : me.history) ? me.history : [],
            );
            ((Il.current = !1),
              Et(Le),
              Ht((me == null ? void 0 : me.historyContinuation) ?? null),
              Bt({
                playlists: Js(
                  [],
                  (me == null ? void 0 : me.playlists) || [],
                  "playlists",
                ),
                albums: Js(
                  [],
                  (me == null ? void 0 : me.albums) || [],
                  "albums",
                ),
                artists: Js(
                  [],
                  (me == null ? void 0 : me.artists) || [],
                  "artists",
                ),
                history: Le,
              }),
              Wl(me == null ? void 0 : me.liked, !0, v, Ne),
              me != null && me.playlistsContinuation
                ? Ma("playlists", me.playlistsContinuation, v, Ne)
                : Ut(!1),
              me != null && me.albumsContinuation
                ? Ma("albums", me.albumsContinuation, v, Ne)
                : fl(!1));
          } catch {
            Oe.current === v && (Ut(!1), fl(!1));
          } finally {
            Oe.current === v && (Q(!1), he(!1));
          }
        },
        [Wl, ct, xt, Ma, gt, sl],
      ),
      us = h.useCallback(
        async (d) => {
          const T = await fetch("/api/account/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ rawInput: d }),
            }),
            v = await T.json().catch(() => ({}));
          if (!T.ok)
            throw new Error(
              (v == null ? void 0 : v.error) ||
                "Impossible de valider cette session Google.",
            );
          const $ = v.profile,
            J = String(v.cookie || "").trim(),
            V = String(v.pageId || $.pageId || "").trim(),
            Z = String(v.authUser || $.authUser || "0").trim() || "0",
            W = `${Qe.current.ytmCookie.trim()}\0${Qe.current.ytmPageId.trim()}\0${Qe.current.ytmAuthUser.trim()}`,
            Ne = `${J}\0${V}\0${Z}`;
          return (
            (Oe.current += 1),
            xt(),
            ct(),
            Ne !== W && (ea.current = Ne),
            sl({
              ytmCookie: J,
              ytmPageId: V,
              ytmAuthUser: Z,
              ytmProfileId: v.profileId || $.activeProfileId || "",
            }),
            il($),
            Va((me) => me + 1),
            await Nl({ cookie: J, pageId: V, authUser: Z }),
            $
          );
        },
        [ct, xt, Nl, sl],
      ),
      cs = h.useCallback(
        async (d) => {
          const T = await fetch("/api/account/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                cookie: j.ytmCookie,
                pageId: d.pageId || "",
                authUser: d.authUser || "0",
                profileId: d.id,
              }),
            }),
            v = await T.json().catch(() => ({}));
          if (!T.ok)
            throw new Error(
              (v == null ? void 0 : v.error) ||
                "Impossible de basculer vers ce profil.",
            );
          const $ = v.profile,
            J = String(v.cookie || j.ytmCookie).trim(),
            V = String(v.pageId || "").trim(),
            Z = String(v.authUser || "0").trim() || "0",
            W = `${Qe.current.ytmCookie.trim()}\0${Qe.current.ytmPageId.trim()}\0${Qe.current.ytmAuthUser.trim()}`,
            Ne = `${J}\0${V}\0${Z}`;
          return (
            (Oe.current += 1),
            xt(),
            ct(),
            Ne !== W && (ea.current = Ne),
            sl({
              ytmCookie: J,
              ytmPageId: V,
              ytmAuthUser: Z,
              ytmProfileId: v.profileId || d.id,
            }),
            il($),
            Va((me) => me + 1),
            await Nl({ cookie: J, pageId: V, authUser: Z }),
            Ue(`Profil actif : ${$.name || d.name}`),
            $
          );
        },
        [ct, xt, j.ytmCookie, Ue, Nl, sl],
      ),
      Fa = h.useCallback(
        async (d, T) => {
          if (!j.ytmCookie.trim())
            throw new Error(
              "Connectez-vous d’abord avec Google ou importez un cURL.",
            );
          const v = d.trim(),
            $ = (T ?? j.ytmAuthUser ?? "0").trim() || "0",
            J = await fetch("/api/account/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                cookie: j.ytmCookie,
                pageId: v,
                authUser: $,
              }),
            }),
            V = await J.json().catch(() => ({}));
          if (!J.ok)
            throw new Error(
              (V == null ? void 0 : V.error) ||
                "Impossible de basculer vers cet identifiant de chaîne.",
            );
          const Z = V.profile,
            W = String(V.cookie || j.ytmCookie).trim(),
            Ne = String(V.pageId || "").trim(),
            me = String(V.authUser || $).trim() || "0",
            Le = `${Qe.current.ytmCookie.trim()}\0${Qe.current.ytmPageId.trim()}\0${Qe.current.ytmAuthUser.trim()}`,
            Re = `${W}\0${Ne}\0${me}`;
          return (
            (Oe.current += 1),
            xt(),
            ct(),
            Re !== Le && (ea.current = Re),
            sl({
              ytmCookie: W,
              ytmPageId: Ne,
              ytmAuthUser: me,
              ytmProfileId: V.profileId || Z.activeProfileId || "",
            }),
            il(Z),
            Va((Me) => Me + 1),
            await Nl({ cookie: W, pageId: Ne, authUser: me }),
            Ue(
              `Profil actif : ${Z.name || (v ? `Chaîne ${v}` : "Profil principal")}`,
            ),
            Z
          );
        },
        [ct, xt, j.ytmAuthUser, j.ytmCookie, Ue, Nl, sl],
      ),
      Wa = h.useCallback(async () => {
        ((Oe.current += 1),
          (ea.current = ""),
          (Xa.current = !1),
          (Mn.current = !1),
          (oa.current = -1),
          (Na.current = -1),
          (Jl.current = -1));
        try {
          await fetch("/api/account/session", { method: "DELETE" });
        } catch {}
        (sl({
          ytmCookie: "",
          ytmPageId: "",
          ytmAuthUser: "",
          ytmProfileId: "",
        }),
          il(Ya),
          Bt({ playlists: [], albums: [], artists: [], history: [] }),
          xt(),
          ct(),
          Q(!1),
          he(!1),
          Ut(!1),
          fl(!1),
          Va((d) => d + 1),
          Ue("Déconnecté de YouTube Music"));
      }, [ct, xt, Ue, sl]),
      yu = h.useCallback(
        (d) => {
          if (d) {
            Kl(d);
            return;
          }
          Kl(nl.signedIn ? "profiles" : "login");
        },
        [nl.signedIn],
      );
    h.useEffect(() => {
      const d = (T) => {
        const v = T.target,
          $ =
            v &&
            (v.tagName === "INPUT" ||
              v.tagName === "TEXTAREA" ||
              v.tagName === "SELECT" ||
              v.isContentEditable);
        const sc = proShortcuts || DEFAULT_SHORTCUTS;
        if (matchesShortcut(T, sc.quickSearch?.combo)) {
          (T.preventDefault(), es((J) => !J));
          return;
        }
        if ((T.ctrlKey || T.metaKey) && !T.altKey && String(T.key || "").toLowerCase() === "l") {
          T.preventDefault();
          window.dispatchEvent(new CustomEvent("bitchord:focus-search"));
          return;
        }
        if (matchesShortcut(T, sc.shortcutsHelp?.combo) || (!$ && T.key === "?")) {
          (T.preventDefault(), setProShortcutsOpen((J) => !J));
          return;
        }
        if (T.key === "Escape") {
          proShortcutsOpen
            ? setProShortcutsOpen(!1)
            : proEqOpen
              ? setProEqOpen(!1)
              : proImportOpen
                ? setProImportOpen(!1)
                : ci
                  ? ri(null)
                  : ii
                    ? Kl(null)
                    : ui
                      ? es(!1)
                      : Ca
                        ? nu(null)
                        : ie && ve(!1);
          return;
        }
        if ($) return;
        if (matchesShortcut(T, sc.togglePlay?.combo)) {
          T.preventDefault();
          di();
        } else if (matchesShortcut(T, sc.lyrics?.combo)) {
          ie ? Ce((J) => (J === "lyrics" ? "art" : "lyrics")) : is();
        } else if (matchesShortcut(T, sc.queue?.combo)) {
          ul();
        } else if (matchesShortcut(T, sc.equalizer?.combo)) {
          setProEqOpen((J) => !J);
        } else if (matchesShortcut(T, sc.visualizer?.combo)) {
          proCycleVisMode();
        } else if (matchesShortcut(T, sc.pip?.combo)) {
          setProPipOpen((J) => !J);
        } else if (matchesShortcut(T, sc.shuffle?.combo)) {
          hl();
        } else if (matchesShortcut(T, sc.repeat?.combo)) {
          setRepeatWrapped((J) => (J === "off" ? "all" : J === "all" ? "one" : "off"));
        } else if (matchesShortcut(T, sc.mute?.combo)) {
          togglePlaybackMute();
        } else if (matchesShortcut(T, sc.nextTrack?.combo)) {
          T.preventDefault();
          fa();
        } else if (matchesShortcut(T, sc.prevTrack?.combo)) {
          T.preventDefault();
          da();
        } else if (matchesShortcut(T, sc.seekForwardFar?.combo)) {
          T.preventDefault();
          seekPlayback(getPlaybackTimeSec() + 15);
        } else if (matchesShortcut(T, sc.seekBackFar?.combo)) {
          T.preventDefault();
          seekPlayback(getPlaybackTimeSec() - 15);
        } else if (matchesShortcut(T, sc.seekForward?.combo)) {
          T.preventDefault();
          seekPlayback(getPlaybackTimeSec() + 5);
        } else if (matchesShortcut(T, sc.seekBack?.combo)) {
          T.preventDefault();
          seekPlayback(getPlaybackTimeSec() - 5);
        } else if (matchesShortcut(T, sc.volUp?.combo)) {
          T.preventDefault();
          setPlaybackVolume((activeControlRef.current?.activePlayback?.volume ?? nt.getSnapshot().volume) + 0.05);
        } else if (matchesShortcut(T, sc.volDown?.combo)) {
          T.preventDefault();
          setPlaybackVolume((activeControlRef.current?.activePlayback?.volume ?? nt.getSnapshot().volume) - 0.05);
        } else if (!T.ctrlKey && !T.metaKey && !T.altKey && /^[1-9]$/.test(T.key)) {
          const dur = Number(activeControlRef.current?.activePlayback?.duration || nt.getSnapshot().duration || 0);
          if (dur > 0) seekPlayback((Number(T.key) / 10) * dur);
        }
      };
      return (
        window.addEventListener("keydown", d),
        () => window.removeEventListener("keydown", d)
      );
    }, [
      ii,
      ci,
      fa,
      ie,
      is,
      ul,
      Ca,
      da,
      ui,
      di,
      hl,
      proShortcuts,
      proEqOpen,
      proShortcutsOpen,
      proImportOpen,
      proCycleVisMode,
    ]);
    const rs = {
      lang: appLang,
      route: o,
      canBack: b,
      canForward: C,
      go: Za,
      back: qc,
      forward: su,
      openTarget: Lc,
      sidebarCollapsed: B,
      setSidebarCollapsed: D,
      playback: activePlayback,
      queue: activeQueue,
      queueIndex: activeQueueIndex,
      currentTrack: activeCurrentTrack,
      repeat: activeRepeat,
      setRepeat: setRepeatWrapped,
      shuffleOn: activeShuffleOn,
      localPlayback: ye,
      localQueue: _,
      localQueueIndex: se,
      localCurrentTrack: H,
      localRepeat: I,
      localShuffleOn: pe,
      getPlaybackTimeSec,
      seekPlayback,
      setPlaybackVolume,
      togglePlaybackMute,
      playTracks: Ka,
      playCollection: cu,
      startRadio: Nt,
      enqueue: fi,
      enqueueNext: Pl,
      shuffleUpcoming: hl,
      removeFromQueue: ru,
      moveInQueue: Hc,
      clearUpcomingQueue,
      jumpToQueue: ns,
      togglePlay: di,
      nextTrack: fa,
      prevTrack: da,
      npOpen: ie,
      setNpOpen: ve,
      npTab: te,
      setNpTab: Ce,
      openLyricsView: is,
      openQueueView: ul,
      openFullscreenQueue: ss,
      queueOpen: G,
      setQueueOpen: oe,
      lyricsSources: L,
      lyricsLoading: ce,
      selectedLyricsIdx: Ee,
      setSelectedLyricsIdx: De,
      likedTracks: He,
      likedIds: p,
      likedMeta: A,
      likedSyncing: fe,
      likedLoadingMore: re,
      refreshLikedTracks: as,
      loadMoreLikedTracks: uu,
      toggleLike: ou,
      savedAlbums: Y,
      savedPlaylists: Xe,
      toggleSaveCard: Ia,
      isCardSaved: En,
      localPlaylists: Dt,
      createLocalPlaylist: fu,
      addTracksToPlaylist: du,
      removeTrackFromPlaylist: Ja,
      deleteLocalPlaylist: Bc,
      playHistory: si,
      historyContinuation: Lt,
      historySyncing: Ul,
      historyLoadingMore: xe,
      refreshPlayHistory: Gt,
      loadMorePlayHistory: $a,
      recentSearches: yt,
      recordRecentSearch: hu,
      removeRecentSearch: mu,
      settings: j,
      updateSettings: sl,
      accentColor: effectiveAccent,
      isLightMode: ee,
      accountProfile: nl,
      ytmLibrary: ol,
      librarySyncing: An,
      refreshLibrary: Yc,
      accountRevision: Ct,
      accountModalMode: ii,
      setAccountModalMode: Kl,
      openAccountModal: yu,
      syncAccount: Nl,
      completeGoogleLogin: Hl,
      connectWithCookie: us,
      selectProfile: cs,
      switchToManualPageId: Fa,
      signOutAccount: Wa,
      quickSearchOpen: ui,
      setQuickSearchOpen: es,
      contextMenu: ci,
      setContextMenu: ri,
      playlistModalTracks: Ca,
      setPlaylistModalTracks: nu,
      toastMsg: iu,
      showToast: Ue,
      confirmDialog,
      requestConfirm,
      resolveConfirm,
      apiFetch: Pe,
      connectTarget,
      setConnectTarget,
      connectPhoneBridgeRef,
      connectRemoteState,
      setConnectRemoteState,
      isRemoteMirror,
      hydrateInitialConnectTrack,
      eqOpen: proEqOpen,
      setEqOpen: setProEqOpen,
      creditsTrack,
      setCreditsTrack,
      shortcutsOpen: proShortcutsOpen,
      setShortcutsOpen: setProShortcutsOpen,
      importOpen: proImportOpen,
      setImportOpen: setProImportOpen,
      pipOpen: proPipOpen,
      setPipOpen: setProPipOpen,
      activeLyricText: proActiveLyricText,
      setActiveLyricText: setProActiveLyricText,
      visualizerMode: proVisMode,
      setVisualizerMode: proUpdateVisMode,
      cycleVisualizerMode: proCycleVisMode,
      customTheme: proCustomTheme,
      setCustomTheme: setProCustomTheme,
      sponsorBlock: proSponsorBlock,
      setSponsorBlock: setProSponsorBlock,
      shortcuts: proShortcuts,
      setShortcuts: setProShortcuts,
      lyricsAssist: proLyricsAssist,
      setLyricsAssist: setProLyricsAssist,
      offlineIds: proOfflineIds,
      refreshOfflineList: proRefreshOfflineList,
      downloadTrackOffline: proDownloadTrackOffline,
    };
    return i.jsx(P0.Provider, { value: rs, children: c });
  };
function bt() {
  const c = h.useContext(P0);
  if (!c) throw new Error("useApp doit être utilisé dans AppProvider");
  return c;
}
const Ps = "4.3.0",
  R0 = ({ size: c = 16 }) =>
    i.jsxs("svg", {
      width: c,
      height: c,
      viewBox: "0 0 24 24",
      "aria-hidden": "true",
      style: { flexShrink: 0 },
      children: [
        i.jsx("path", {
          fill: "#4285F4",
          d: "M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z",
        }),
        i.jsx("path", {
          fill: "#34A853",
          d: "M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z",
        }),
        i.jsx("path", {
          fill: "#FBBC05",
          d: "M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z",
        }),
        i.jsx("path", {
          fill: "#EA4335",
          d: "M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z",
        }),
      ],
    }),
  Tv = () => {
    const {
        accountModalMode: c,
        setAccountModalMode: f,
        accountProfile: y,
        completeGoogleLogin: o,
        connectWithCookie: b,
        selectProfile: C,
        switchToManualPageId: B,
        signOutAccount: U,
        syncAccount: D,
        showToast: j,
      } = bt(),
      [q, m] = h.useState("auto"),
      [S, ee] = h.useState("idle"),
      [ye, w] = h.useState(""),
      [_, ue] = h.useState(null),
      [se, P] = h.useState(""),
      [pe, Te] = h.useState(!1),
      [de, I] = h.useState(null),
      [O, H] = h.useState(!1),
      [ie, ve] = h.useState(!1),
      [te, Ce] = h.useState(""),
      [G, oe] = h.useState(!1),
      L = h.useRef(null);
    if (
      (h.useEffect(() => {
        if (!c) {
          ((L.current = null), ee("idle"), w(""), ue(null), ve(!1), Ce(""));
          return;
        }
        (ue(null), c === "profiles" && y.profiles.length <= 1 && ve(!0));
      }, [c, y.profiles.length]),
      h.useEffect(() => {
        if (
          c !== "login" ||
          (S !== "launching" && S !== "waiting_user" && S !== "verifying")
        )
          return;
        let Q = !1;
        const re = async () => {
            var Y;
            try {
              const be = await fetch("/api/account/google-login/status");
              if (!be.ok || Q) return;
              const Xe = await be.json();
              if ((L.current && Xe.id && Xe.id !== L.current) || Q) return;
              (Xe.message && w(Xe.message),
                ee(Xe.phase),
                Xe.phase === "success" &&
                Xe.cookie &&
                (Y = Xe.profile) != null &&
                Y.signedIn
                  ? ((L.current = null),
                    await o(Xe.cookie, Xe.profile),
                    f("profiles"),
                    j(
                      Xe.profile.profiles.length > 1
                        ? `Connecté (${Xe.profile.profiles.length} profils disponibles)`
                        : `Connecté en tant que ${Xe.profile.name || "Compte Google"}`,
                    ))
                  : Xe.phase === "unsupported"
                    ? ((L.current = null),
                      m("manual"),
                      ue(
                        Xe.message ||
                          "Utilisez la méthode manuelle (Safari / Firefox / cURL).",
                      ))
                    : Xe.phase === "error"
                      ? ((L.current = null),
                        ue(Xe.message || "Échec de la connexion Google."))
                      : Xe.phase === "cancelled" && (L.current = null));
            } catch {}
          },
          ae = window.setInterval(re, 750);
        return (
          re(),
          () => {
            ((Q = !0), window.clearInterval(ae));
          }
        );
      }, [c, S, o, f, j]),
      !c)
    )
      return null;
    const X = S === "launching" || S === "waiting_user" || S === "verifying",
      ce = async (Q = !1) => {
        (ue(null),
          ee("launching"),
          w("Ouverture de la fenêtre de connexion Google…"));
        try {
          const ae = await (
            await fetch("/api/account/google-login/start", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ switchAccount: Q }),
            })
          ).json();
          ((L.current = ae.id || null),
            ee(ae.phase || "waiting_user"),
            w(ae.message || ""),
            ae.phase === "unsupported" &&
              ((L.current = null), m("manual"), ue(ae.message)));
        } catch (re) {
          (ee("error"),
            ue(
              (re == null ? void 0 : re.message) ||
                "Impossible de lancer la fenêtre Google.",
            ));
        }
      },
      Se = async () => {
        var Q;
        (ue(null),
          ee("verifying"),
          w(
            "Fermeture sécurisée de la fenêtre et importation de votre session…",
          ));
        try {
          const re = await fetch("/api/account/google-login/complete", {
              method: "POST",
            }),
            ae = await re.json();
          if (!re.ok) {
            (ee("error"),
              ue(
                (ae == null ? void 0 : ae.error) ||
                  "Impossible de finaliser la connexion Google.",
              ));
            return;
          }
          (ae != null && ae.phase && ee(ae.phase),
            ae != null && ae.message && w(ae.message),
            (ae == null ? void 0 : ae.phase) === "success" &&
            ae.cookie &&
            (Q = ae.profile) != null &&
            Q.signedIn
              ? ((L.current = null),
                await o(ae.cookie, ae.profile),
                f("profiles"),
                j(
                  ae.profile.profiles.length > 1
                    ? `Connecté (${ae.profile.profiles.length} profils disponibles)`
                    : `Connecté en tant que ${ae.profile.name || "Compte Google"}`,
                ))
              : (ae == null ? void 0 : ae.phase) === "error" &&
                ue(ae.message || "Session Google introuvable."));
        } catch (re) {
          (ee("error"),
            ue(
              (re == null ? void 0 : re.message) ||
                "Erreur lors de la récupération de la session Google.",
            ));
        }
      },
      Ee = async () => {
        ((L.current = null),
          ee("cancelled"),
          w(""),
          await fetch("/api/account/google-login/cancel", {
            method: "POST",
          }).catch(() => {}));
      },
      De = async (Q) => {
        if ((Q.preventDefault(), !(!se.trim() || pe))) {
          (Te(!0), ue(null));
          try {
            const re = await b(se);
            (P(""),
              f("profiles"),
              j(
                re.profiles.length > 1
                  ? `Connecté (${re.profiles.length} profils détectés)`
                  : `Connecté en tant que ${re.name || "Compte Google"}`,
              ));
          } catch (re) {
            ue(
              (re == null ? void 0 : re.message) ||
                "Impossible de valider ce cookie ou cURL.",
            );
          } finally {
            Te(!1);
          }
        }
      },
      He = async (Q) => {
        if (!de) {
          (I(Q.id), ue(null));
          try {
            await C(Q);
          } catch (re) {
            ue(
              (re == null ? void 0 : re.message) ||
                "Impossible de sélectionner ce profil.",
            );
          } finally {
            I(null);
          }
        }
      },
      le = async (Q) => {
        Q.preventDefault();
        const re = te.trim();
        if (!(!re || G)) {
          (oe(!0), ue(null));
          try {
            /^\s*(?:curl(?:\.exe)?\b|fetch\s*\(|cookie:\s*|\$session\b)/i.test(
              re,
            )
              ? (await b(re), Ce(""), j("Session et chaîne actives importées"))
              : (await B(re), Ce(""), ve(!1));
          } catch (ae) {
            ue(
              (ae == null ? void 0 : ae.message) ||
                "Identifiant de chaîne invalide.",
            );
          } finally {
            oe(!1);
          }
        }
      },
      p = async () => {
        H(!0);
        try {
          const Q = await D();
          Q.profiles.length <= 1
            ? (ve(!0),
              j(
                "Toujours 1 profil détecté — utilisez votre ID Compte de marque ou un cURL de cette chaîne",
              ))
            : j(`${Q.profiles.length} profils actualisés`);
        } finally {
          H(!1);
        }
      },
      A = () => {
        (X && Ee(), f(null));
      },
      ne = y.profiles,
      fe = c === "profiles" && y.signedIn;
    return i.jsx("div", {
      className: "modal-backdrop",
      onClick: A,
      children: i.jsxs("div", {
        className: "modal-card",
        style: { width: "min(94vw, 620px)" },
        onClick: (Q) => Q.stopPropagation(),
        role: "dialog",
        "aria-modal": "true",
        "aria-label": fe
          ? "Sélection du profil Google"
          : "Connexion avec Google",
        children: [
          i.jsxs("div", {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              marginBottom: 14,
            },
            children: [
              i.jsxs("div", {
                style: { display: "flex", alignItems: "center", gap: 10 },
                children: [
                  i.jsx("div", {
                    style: {
                      width: 34,
                      height: 34,
                      borderRadius: "50%",
                      background: "rgba(var(--glass-rgb), 0.1)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    },
                    children: fe
                      ? i.jsx(mf, { size: 17 })
                      : i.jsx(R0, { size: 18 }),
                  }),
                  i.jsxs("div", {
                    children: [
                      i.jsx("h3", {
                        style: {
                          fontSize: 17,
                          fontWeight: 700,
                          lineHeight: 1.2,
                        },
                        children: fe
                          ? "Choisir un profil YouTube"
                          : "Connexion avec Google",
                      }),
                      i.jsx("div", {
                        style: { fontSize: 12.5, color: "var(--text-dim)" },
                        children: fe
                          ? `${y.email || y.name || "Compte connecté"} · v${Ps}`
                          : `Synchronisez vos playlists, historiques et recommandations · v${Ps}`,
                      }),
                    ],
                  }),
                ],
              }),
              i.jsx("button", {
                type: "button",
                className: "icon-circle-btn",
                style: { width: 28, height: 28 },
                "aria-label": "Fermer",
                onClick: A,
                children: i.jsx(ni, { size: 16 }),
              }),
            ],
          }),
          fe
            ? i.jsxs("div", {
                children: [
                  _ &&
                    i.jsx("div", {
                      style: {
                        marginBottom: 12,
                        padding: "9px 12px",
                        borderRadius: 10,
                        background: "rgba(255, 76, 96, 0.14)",
                        border: "1px solid rgba(255, 76, 96, 0.3)",
                        color: "#ff8a96",
                        fontSize: 13,
                      },
                      children: _,
                    }),
                  i.jsx("div", {
                    className: "profile-list bc-scroll",
                    children: ne.map((Q) => {
                      var be;
                      const re = Q.id === y.activeProfileId || Q.isSelected,
                        ae = de === Q.id,
                        Y = Q.avatar ? vt(Q.avatar) : "";
                      return i.jsxs(
                        "button",
                        {
                          type: "button",
                          disabled: !!de,
                          className: `profile-option-card${re ? " selected" : ""}`,
                          onClick: () => He(Q),
                          children: [
                            i.jsx("div", {
                              className: "profile-avatar",
                              children: Y
                                ? i.jsx("img", {
                                    src: Y,
                                    alt: Q.name,
                                    style: {
                                      width: "100%",
                                      height: "100%",
                                      objectFit: "cover",
                                    },
                                  })
                                : ((be = Q.name[0]) == null
                                    ? void 0
                                    : be.toUpperCase()) || "U",
                            }),
                            i.jsxs("div", {
                              style: { minWidth: 0, flex: 1 },
                              children: [
                                i.jsxs("div", {
                                  style: {
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 7,
                                    flexWrap: "wrap",
                                  },
                                  children: [
                                    i.jsx("span", {
                                      style: {
                                        fontSize: 14.5,
                                        fontWeight: 700,
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      },
                                      children: Q.name,
                                    }),
                                    i.jsx("span", {
                                      className: "profile-badge",
                                      children: Q.isPrimary
                                        ? "Profil principal"
                                        : "Chaîne associée",
                                    }),
                                  ],
                                }),
                                Q.byline &&
                                  i.jsx("div", {
                                    style: {
                                      fontSize: 12.5,
                                      color: "var(--text-dim)",
                                      marginTop: 2,
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                    },
                                    children: Q.byline,
                                  }),
                              ],
                            }),
                            i.jsx("div", {
                              style: {
                                flexShrink: 0,
                                display: "flex",
                                alignItems: "center",
                              },
                              children: ae
                                ? i.jsx(al, {
                                    size: 18,
                                    style: {
                                      color: "var(--accent)",
                                      animation: "bcSpin 0.9s linear infinite",
                                    },
                                  })
                                : re
                                  ? i.jsx(ff, {
                                      size: 20,
                                      style: { color: "var(--accent)" },
                                    })
                                  : i.jsx("span", {
                                      style: {
                                        fontSize: 12,
                                        color: "var(--text-faint)",
                                        fontWeight: 600,
                                      },
                                      children: "Sélectionner",
                                    }),
                            }),
                          ],
                        },
                        Q.id,
                      );
                    }),
                  }),
                  i.jsxs("div", {
                    style: { marginTop: 10 },
                    children: [
                      i.jsxs("button", {
                        type: "button",
                        onClick: () => ve((Q) => !Q),
                        style: {
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          color: "var(--text-dim)",
                          padding: "3px 2px",
                        },
                        children: [
                          ie
                            ? i.jsx(xf, { size: 14 })
                            : i.jsx(tu, { size: 14 }),
                          i.jsx(rp, { size: 13 }),
                          "Une chaîne manque ? Ajouter par ID de chaîne / Compte de marque",
                        ],
                      }),
                      ie &&
                        i.jsxs("form", {
                          onSubmit: le,
                          style: {
                            marginTop: 8,
                            padding: 12,
                            borderRadius: 12,
                            background: "rgba(var(--glass-rgb), 0.05)",
                            border: "1px solid rgba(var(--glass-rgb), 0.12)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                          },
                          children: [
                            ne.length <= 1 &&
                              i.jsxs("div", {
                                style: {
                                  padding: "8px 10px",
                                  borderRadius: 9,
                                  background: "rgba(255, 193, 7, 0.1)",
                                  border: "1px solid rgba(255, 193, 7, 0.25)",
                                  fontSize: 12,
                                  lineHeight: 1.45,
                                  color: "var(--text)",
                                },
                                children: [
                                  i.jsx("strong", {
                                    children:
                                      "Vous ne voyez pas votre chaîne de marque (ex. @votrechaine) ?",
                                  }),
                                  i.jsxs("div", {
                                    style: {
                                      color: "var(--text-dim)",
                                      marginTop: 2,
                                    },
                                    children: [
                                      "Si YouTube n’expose qu’un seul profil via la session principale, collez ci-dessous l’ID numérique de votre chaîne (ou l’URL",
                                      " ",
                                      i.jsx("code", {
                                        style: { fontSize: 11 },
                                        children: "brandaccounts",
                                      }),
                                      ") — ou importez directement un",
                                      " ",
                                      i.jsx("strong", {
                                        style: { color: "var(--text)" },
                                        children: "cURL",
                                      }),
                                      " copié depuis",
                                      " ",
                                      i.jsx("code", {
                                        style: { fontSize: 11 },
                                        children: "music.youtube.com",
                                      }),
                                      " alors que cette chaîne est active.",
                                    ],
                                  }),
                                ],
                              }),
                            i.jsxs("div", {
                              style: {
                                fontSize: 12,
                                lineHeight: 1.45,
                                color: "var(--text-dim)",
                              },
                              children: [
                                "Collez l’identifiant numérique d’un compte de marque / chaîne associée (visible dans",
                                " ",
                                i.jsx("code", {
                                  style: { fontSize: 11.5 },
                                  children: "x-goog-pageid",
                                }),
                                " du cURL, dans l’URL sur",
                                " ",
                                i.jsxs("button", {
                                  type: "button",
                                  onClick: () =>
                                    window.open(
                                      "https://myaccount.google.com/brandaccounts",
                                      "_blank",
                                      "noopener",
                                    ),
                                  style: {
                                    color: "var(--text)",
                                    textDecoration: "underline",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 2,
                                  },
                                  children: [
                                    "myaccount.google.com/brandaccounts ",
                                    i.jsx(eu, { size: 10 }),
                                  ],
                                }),
                                "), ou collez directement votre commande ",
                                i.jsx("code", {
                                  style: { fontSize: 11.5 },
                                  children: "cURL",
                                }),
                                " ici.",
                              ],
                            }),
                            i.jsxs("div", {
                              style: {
                                display: "flex",
                                gap: 8,
                                flexWrap: "wrap",
                              },
                              children: [
                                i.jsx("input", {
                                  type: "text",
                                  value: te,
                                  onChange: (Q) => Ce(Q.target.value),
                                  placeholder:
                                    "ID (ex. 109876543210987654321), URL brandaccounts ou cURL…",
                                  style: {
                                    flex: 1,
                                    minWidth: 200,
                                    height: 34,
                                    padding: "0 12px",
                                    borderRadius: 9,
                                    background: "rgba(var(--glass-rgb), 0.08)",
                                    border:
                                      "1px solid rgba(var(--glass-rgb), 0.16)",
                                    color: "var(--text)",
                                    fontSize: 12.5,
                                    outline: "none",
                                  },
                                }),
                                i.jsxs("button", {
                                  type: "submit",
                                  className: "pill primary",
                                  style: {
                                    height: 34,
                                    padding: "0 14px",
                                    fontSize: 12.5,
                                  },
                                  disabled: G || !te.trim(),
                                  children: [
                                    G &&
                                      i.jsx(al, {
                                        size: 14,
                                        style: {
                                          animation:
                                            "bcSpin 0.9s linear infinite",
                                        },
                                      }),
                                    "Appliquer",
                                  ],
                                }),
                                y.pageId &&
                                  i.jsx("button", {
                                    type: "button",
                                    className: "chip",
                                    disabled: G,
                                    onClick: async () => {
                                      (oe(!0), ue(null));
                                      try {
                                        (await B(""), ve(!1));
                                      } catch (Q) {
                                        ue(
                                          (Q == null ? void 0 : Q.message) ||
                                            "Impossible de revenir au profil principal.",
                                        );
                                      } finally {
                                        oe(!1);
                                      }
                                    },
                                    children: "Profil principal",
                                  }),
                                i.jsxs("button", {
                                  type: "button",
                                  className: "chip",
                                  onClick: () => {
                                    (m("manual"), f("login"));
                                  },
                                  style: {
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                  },
                                  children: [
                                    i.jsx(E0, { size: 12 }),
                                    "Importer un cURL (chaîne active)",
                                  ],
                                }),
                              ],
                            }),
                          ],
                        }),
                    ],
                  }),
                  i.jsxs("div", {
                    style: {
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      marginTop: 14,
                      paddingTop: 14,
                      borderTop: "1px solid rgba(var(--glass-rgb), 0.08)",
                    },
                    children: [
                      i.jsxs("div", {
                        style: { display: "flex", flexWrap: "wrap", gap: 6 },
                        children: [
                          i.jsxs("button", {
                            type: "button",
                            className: "chip",
                            disabled: O,
                            onClick: p,
                            style: {
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            },
                            children: [
                              i.jsx(Dl, {
                                size: 13,
                                style: O
                                  ? { animation: "bcSpin 0.9s linear infinite" }
                                  : void 0,
                              }),
                              "Actualiser",
                            ],
                          }),
                          i.jsxs("button", {
                            type: "button",
                            className: "chip",
                            onClick: () => {
                              (f("login"), ce(!0));
                            },
                            style: {
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            },
                            children: [
                              i.jsx(Z0, { size: 13 }),
                              "Changer de compte",
                            ],
                          }),
                          i.jsxs("button", {
                            type: "button",
                            className: "chip",
                            onClick: async () => {
                              (await U(), f("login"));
                            },
                            style: {
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              color: "#ff6f7f",
                            },
                            children: [i.jsx(Y0, { size: 13 }), "Déconnexion"],
                          }),
                        ],
                      }),
                      i.jsx("button", {
                        type: "button",
                        className: "pill primary",
                        style: {
                          height: 34,
                          padding: "0 18px",
                          fontSize: 13.5,
                        },
                        onClick: () => f(null),
                        children: "Terminer",
                      }),
                    ],
                  }),
                ],
              })
            : i.jsxs("div", {
                children: [
                  i.jsxs("div", {
                    className: "modal-tabs",
                    role: "tablist",
                    children: [
                      i.jsxs("button", {
                        type: "button",
                        role: "tab",
                        "aria-selected": q === "auto",
                        className: `modal-tab-btn${q === "auto" ? " active" : ""}`,
                        onClick: () => m("auto"),
                        children: [i.jsx(sp, { size: 14 }), "Connexion Google"],
                      }),
                      i.jsxs("button", {
                        type: "button",
                        role: "tab",
                        "aria-selected": q === "manual",
                        className: `modal-tab-btn${q === "manual" ? " active" : ""}`,
                        onClick: () => m("manual"),
                        children: [
                          i.jsx(E0, { size: 14 }),
                          "Importer / cURL / Safari",
                        ],
                      }),
                    ],
                  }),
                  _ &&
                    i.jsx("div", {
                      style: {
                        marginBottom: 12,
                        padding: "9px 12px",
                        borderRadius: 10,
                        background: "rgba(255, 76, 96, 0.14)",
                        border: "1px solid rgba(255, 76, 96, 0.3)",
                        color: "#ff8a96",
                        fontSize: 13,
                      },
                      children: _,
                    }),
                  q === "auto"
                    ? i.jsxs("div", {
                        style: {
                          display: "flex",
                          flexDirection: "column",
                          gap: 14,
                        },
                        children: [
                          i.jsxs("div", {
                            style: {
                              padding: 14,
                              borderRadius: 12,
                              background: "rgba(var(--glass-rgb), 0.05)",
                              border: "1px solid rgba(var(--glass-rgb), 0.08)",
                              fontSize: 13.5,
                              lineHeight: 1.55,
                              color: "var(--text-dim)",
                            },
                            children: [
                              i.jsx("strong", {
                                style: {
                                  color: "var(--text)",
                                  fontWeight: 600,
                                },
                                children: "Comment ça marche :",
                              }),
                              i.jsx("br", {}),
                              "1. Une fenêtre Chrome/Edge normale va s’ouvrir sur la connexion Google officielle.",
                              i.jsx("br", {}),
                              "2. Connectez-vous jusqu’à ce que ",
                              i.jsx("strong", {
                                children: "music.youtube.com",
                              }),
                              " s’affiche.",
                              i.jsx("br", {}),
                              "3. Cliquez sur ",
                              i.jsx("strong", {
                                style: { color: "var(--text)" },
                                children: "« J’ai terminé la connexion »",
                              }),
                              " ",
                              "(ou fermez simplement le navigateur avec ",
                              i.jsx("kbd", { children: "Cmd+Q" }),
                              " / la croix) pour choisir votre profil YouTube.",
                            ],
                          }),
                          (X || S === "cancelled") &&
                            ye &&
                            i.jsxs("div", {
                              style: {
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                padding: "10px 12px",
                                borderRadius: 10,
                                background: "rgba(var(--glass-rgb), 0.08)",
                                fontSize: 13,
                                color: X ? "var(--text)" : "var(--text-dim)",
                              },
                              children: [
                                X &&
                                  i.jsx(al, {
                                    size: 16,
                                    style: {
                                      color: "var(--accent)",
                                      animation: "bcSpin 0.9s linear infinite",
                                      flexShrink: 0,
                                    },
                                  }),
                                i.jsx("span", { children: ye }),
                              ],
                            }),
                          i.jsxs("div", {
                            style: {
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 8,
                              justifyContent: "flex-end",
                            },
                            children: [
                              y.signedIn &&
                                i.jsx("button", {
                                  type: "button",
                                  className: "pill",
                                  onClick: () => f("profiles"),
                                  children: "Retour aux profils",
                                }),
                              X
                                ? i.jsxs(i.Fragment, {
                                    children: [
                                      i.jsx("button", {
                                        type: "button",
                                        className: "pill",
                                        disabled: S === "verifying",
                                        onClick: Ee,
                                        children: "Annuler",
                                      }),
                                      i.jsxs("button", {
                                        type: "button",
                                        className: "pill primary",
                                        disabled: S !== "waiting_user",
                                        onClick: Se,
                                        children: [
                                          S === "verifying"
                                            ? i.jsx(al, {
                                                size: 16,
                                                style: {
                                                  animation:
                                                    "bcSpin 0.9s linear infinite",
                                                },
                                              })
                                            : i.jsx(ff, { size: 16 }),
                                          S === "verifying"
                                            ? "Importation…"
                                            : "J’ai terminé la connexion",
                                        ],
                                      }),
                                    ],
                                  })
                                : i.jsxs(i.Fragment, {
                                    children: [
                                      i.jsx("button", {
                                        type: "button",
                                        className: "pill",
                                        onClick: () => ce(!0),
                                        children: "Choisir un autre compte",
                                      }),
                                      i.jsxs("button", {
                                        type: "button",
                                        className: "pill primary",
                                        onClick: () => ce(!1),
                                        children: [
                                          i.jsx(R0, { size: 16 }),
                                          "Se connecter avec Google",
                                        ],
                                      }),
                                    ],
                                  }),
                            ],
                          }),
                        ],
                      })
                    : i.jsxs("form", {
                        onSubmit: De,
                        style: {
                          display: "flex",
                          flexDirection: "column",
                          gap: 10,
                        },
                        children: [
                          i.jsxs("div", {
                            style: {
                              fontSize: 12.5,
                              lineHeight: 1.55,
                              color: "var(--text-dim)",
                            },
                            children: [
                              "1. Ouvrez",
                              " ",
                              i.jsxs("button", {
                                type: "button",
                                onClick: () =>
                                  window.open(
                                    "https://music.youtube.com",
                                    "_blank",
                                    "noopener",
                                  ),
                                style: {
                                  color: "var(--text)",
                                  textDecoration: "underline",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 3,
                                },
                                children: [
                                  "music.youtube.com ",
                                  i.jsx(eu, { size: 11 }),
                                ],
                              }),
                              ", cliquez sur votre avatar → ",
                              i.jsx("strong", {
                                children: "Changer de compte",
                              }),
                              " → sélectionnez votre chaîne (ex. ",
                              i.jsx("strong", { children: "@votrechaine" }),
                              "), puis cliquez sur ",
                              i.jsx("strong", { children: "Bibliothèque" }),
                              " ou ",
                              i.jsx("strong", { children: "Accueil" }),
                              ".",
                              i.jsx("br", {}),
                              "2. Appuyez sur ",
                              i.jsx("kbd", { children: "F12" }),
                              " (onglet ",
                              i.jsx("strong", { children: "Réseau / Network" }),
                              "), filtrez ",
                              i.jsx("code", {
                                style: { fontSize: 11.5 },
                                children: "browse",
                              }),
                              ", clic droit sur la requête → ",
                              i.jsx("strong", { children: "Copier" }),
                              " →",
                              " ",
                              i.jsx("strong", {
                                children: "Copier en tant que cURL (cmd)",
                              }),
                              " (Windows) ou ",
                              i.jsx("strong", { children: "cURL (bash)" }),
                              ".",
                              i.jsx("br", {}),
                              "3. Collez le résultat ci-dessous : l’en-tête ",
                              i.jsx("code", {
                                style: { fontSize: 11.5 },
                                children: "x-goog-pageid",
                              }),
                              " de votre chaîne active et tous vos profils seront importés automatiquement.",
                            ],
                          }),
                          i.jsx("textarea", {
                            className: "account-textarea",
                            placeholder:
                              "Collez ici une commande cURL (cmd ou bash), fetch, en-tête Cookie: SAPISID=... ou JSON Cookie-Editor…",
                            value: se,
                            onChange: (Q) => P(Q.target.value),
                          }),
                          i.jsxs("div", {
                            style: {
                              display: "flex",
                              justifyContent: "flex-end",
                              gap: 8,
                              marginTop: 4,
                            },
                            children: [
                              y.signedIn &&
                                i.jsx("button", {
                                  type: "button",
                                  className: "pill",
                                  onClick: () => f("profiles"),
                                  children: "Retour aux profils",
                                }),
                              i.jsxs("button", {
                                type: "submit",
                                className: "pill primary",
                                disabled: pe || !se.trim(),
                                children: [
                                  pe &&
                                    i.jsx(al, {
                                      size: 15,
                                      style: {
                                        animation:
                                          "bcSpin 0.9s linear infinite",
                                      },
                                    }),
                                  pe
                                    ? "Vérification…"
                                    : "Valider et choisir un profil",
                                ],
                              }),
                            ],
                          }),
                        ],
                      }),
                ],
              }),
        ],
      }),
    });
  },
  Cv = () => {
    var ie, ve;
    const {
        contextMenu: c,
        setContextMenu: f,
        playTracks: y,
        playCollection: o,
        enqueueNext: b,
        enqueue: C,
        startRadio: B,
        likedIds: U,
        toggleLike: D,
        setPlaylistModalTracks: j,
        removeTrackFromPlaylist: q,
        openTarget: m,
        toggleSaveCard: S,
        isCardSaved: ee,
        showToast: ye,
        apiFetch: ctxApiFetch,
        offlineIds: proOfflineIds,
        downloadTrackOffline: proDownloadTrackOffline,
        refreshOfflineList: proRefreshOfflineList,
        setCreditsTrack,
        queue: ctxQueue,
        queueIndex: ctxQueueIndex,
        moveInQueue: ctxMoveInQueue,
        removeFromQueue: ctxRemoveFromQueue,
      } = bt(),
      w = h.useRef(null),
      [menuPos, setMenuPos] = h.useState(null);
    h.useLayoutEffect(() => {
      if (!c) {
        setMenuPos(null);
        return;
      }
      const computePos = () => {
        const vw = window.innerWidth || 1280,
          vh = window.innerHeight || 720,
          rect = w.current?.getBoundingClientRect(),
          mw = rect && rect.width > 0 ? rect.width : 230,
          mh = rect && rect.height > 0 ? rect.height : 460;
        let left = c.x;
        if (left + mw + 8 > vw) left = c.x - mw;
        left = Math.max(8, Math.min(Math.max(8, vw - mw - 8), left));
        let top = c.y;
        if (top + mh + 8 > vh) top = c.y - mh;
        top = Math.max(8, Math.min(Math.max(8, vh - mh - 8), top));
        setMenuPos({ left, top, maxHeight: Math.max(160, vh - 16) });
      };
      computePos();
      window.addEventListener("resize", computePos);
      return () => window.removeEventListener("resize", computePos);
    }, [c]);
    h.useEffect(() => {
      if (!c) return;
      const te = (G) => {
          w.current && !w.current.contains(G.target) && f(null);
        },
        Ce = (G) => {
          if (w.current && G?.target instanceof Node && w.current.contains(G.target)) return;
          f(null);
        },
        onKey = (G) => {
          G.key === "Escape" && f(null);
        };
      return (
        window.addEventListener("mousedown", te),
        window.addEventListener("scroll", Ce, !0),
        window.addEventListener("keydown", onKey),
        () => {
          (window.removeEventListener("mousedown", te),
            window.removeEventListener("scroll", Ce, !0),
            window.removeEventListener("keydown", onKey));
        }
      );
    }, [c, f]);
    if (!c) return null;
    const { x: _, y: ue, track: se, card: P, playlistContextId: pe, queueItemIndex } = c,
      Te = 230,
      de = 460,
      hasQueuePlacement = typeof queueItemIndex === "number" && queueItemIndex > ctxQueueIndex,
      I = menuPos ? menuPos.left : Math.max(8, Math.min((window.innerWidth || 1280) - Te - 8, _)),
      O = menuPos ? menuPos.top : Math.max(8, Math.min((window.innerHeight || 720) - de - 8, ue)),
      menuMaxH = menuPos ? menuPos.maxHeight : Math.max(160, (window.innerHeight || 720) - 16),
      H = () => f(null);
    const ctxPreviewThumb = se
        ? vt($t(se.thumbs, 120))
        : P
          ? vt($t(P.thumbs, 120))
          : "",
      ctxPreviewTitle = se ? se.title : P ? P.title : "",
      ctxPreviewSub = se
        ? formatArtists(se.artists) || "BitChord+"
        : P
          ? P.subtitle || "BitChord+"
          : "";
    return createPortal(
      i.jsxs("div", {
        ref: w,
        className: "ctx-menu ctx-menu--mobile-glass",
        style: { left: I, top: O, maxHeight: menuMaxH, overflowY: "auto" },
        role: "menu",
        onContextMenu: (ev) => ev.preventDefault(),
      children: [
        ctxPreviewTitle &&
          i.jsxs(i.Fragment, {
            children: [
              i.jsxs("div", {
                className: "ctx-track-head",
                children: [
                  ctxPreviewThumb
                    ? i.jsx("img", {
                        className: "ctx-track-thumb",
                        style: P?.round ? { borderRadius: "50%" } : void 0,
                        src: ctxPreviewThumb,
                        alt: "",
                      })
                    : i.jsx("div", {
                        className: "ctx-track-thumb ctx-track-thumb--empty",
                        style: P?.round ? { borderRadius: "50%" } : void 0,
                      }),
                  i.jsxs("div", {
                    className: "ctx-track-meta",
                    children: [
                      i.jsx("div", {
                        className: "ctx-track-title",
                        children: ctxPreviewTitle,
                      }),
                      i.jsx("div", {
                        className: "ctx-track-sub",
                        children: ctxPreviewSub,
                      }),
                    ],
                  }),
                ],
              }),
              i.jsx("div", { className: "ctx-sep" }),
            ],
          }),
        se &&
          i.jsxs(i.Fragment, {
            children: [
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (y([se], 0), H());
                },
                children: [i.jsx(rl, { size: 15 }), "Lire maintenant"],
              }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (b(se), H());
                },
                children: [i.jsx(Ap, { size: 15 }), "Lire ensuite"],
              }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (C(se), H());
                },
                children: [
                  i.jsx(Ta, { size: 15 }),
                  "Ajouter à la file d’attente",
                ],
              }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (B(se), H());
                },
                children: [i.jsx(Oc, { size: 15 }), "Démarrer la radio"],
              }),
              i.jsx("div", { className: "ctx-sep" }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (D(se), H());
                },
                children: [
                  i.jsx(Dc, {
                    size: 15,
                    fill: U.has(se.id) ? "var(--accent)" : "none",
                    color: U.has(se.id) ? "var(--accent)" : "currentColor",
                  }),
                  U.has(se.id)
                    ? "Retirer des titres aimés"
                    : "Ajouter aux titres aimés",
                ],
              }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (j([se]), H());
                },
                children: [i.jsx(Tf, { size: 15 }), "Ajouter à une playlist"],
              }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (setCreditsTrack?.(se), H());
                },
                children: [i.jsx(ProInfo, { size: 15 }), "Crédits du titre"],
              }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: async () => {
                  if (proOfflineIds?.has(se.id)) {
                    await fetch(`/api/offline/${encodeURIComponent(se.id)}`, {
                      method: "DELETE",
                    }).catch(() => {});
                    proRefreshOfflineList?.();
                    ye("Retiré du stockage hors-ligne");
                  } else {
                    proDownloadTrackOffline?.(se);
                  }
                  H();
                },
                children: [
                  i.jsx(Ws, { size: 15 }),
                  proOfflineIds?.has(se.id)
                    ? "Retirer du hors-ligne"
                    : "Télécharger hors-ligne",
                ],
              }),
              (pe == null ? void 0 : pe.startsWith("local:")) &&
                se.trackNr !== void 0 &&
                i.jsxs("button", {
                  type: "button",
                  className: "ctx-item danger",
                  onClick: () => {
                    (q(pe, se.trackNr - 1), ye("Retiré de la playlist"), H());
                  },
                  children: [i.jsx(Uc, { size: 15 }), "Retirer de la playlist"],
                }),
              pe &&
                !pe.startsWith("local:") &&
                pe !== "LM" &&
                pe !== "FEmusic_liked_videos" &&
                i.jsxs("button", {
                  type: "button",
                  className: "ctx-item danger",
                  onClick: async () => {
                    H();
                    try {
                      await ctxApiFetch("/api/ytm/playlists/remove", {
                        method: "POST",
                        body: JSON.stringify({
                          playlistId: pe,
                          videoId: se.id,
                          setVideoId: se.setVideoId || "",
                        }),
                      });
                      notifyLibraryCatalogMutated();
                      window.dispatchEvent(
                        new CustomEvent("ytm:playlist-track-removed", {
                          detail: {
                            playlistId: pe,
                            videoId: se.id,
                            setVideoId: se.setVideoId || "",
                          },
                        }),
                      );
                      ye("Retiré de la playlist");
                    } catch (err) {
                      ye(err?.message || "Impossible de retirer le titre de la playlist");
                    }
                  },
                  children: [i.jsx(Uc, { size: 15 }), "Retirer de la playlist"],
                }),
              hasQueuePlacement &&
                i.jsxs(i.Fragment, {
                  children: [
                    i.jsx("div", { className: "ctx-sep" }),
                    queueItemIndex > ctxQueueIndex + 1 &&
                      i.jsxs("button", {
                        type: "button",
                        className: "ctx-item",
                        onClick: () => {
                          (ctxMoveInQueue(queueItemIndex, ctxQueueIndex + 1),
                            ye("Déplacé en tête de file (À suivre)"),
                            H());
                        },
                        children: [
                          i.jsx(ProArrowUpToLine, { size: 15 }),
                          "Placer tout en haut (Lire ensuite)",
                        ],
                      }),
                    queueItemIndex < ctxQueue.length - 1 &&
                      i.jsxs("button", {
                        type: "button",
                        className: "ctx-item",
                        onClick: () => {
                          (ctxMoveInQueue(queueItemIndex, ctxQueue.length - 1),
                            ye("Déplacé tout en bas de la file"),
                            H());
                        },
                        children: [
                          i.jsx(ProArrowDownToLine, { size: 15 }),
                          "Placer tout en bas",
                        ],
                      }),
                    i.jsxs("button", {
                      type: "button",
                      className: "ctx-item danger",
                      onClick: () => {
                        (ctxRemoveFromQueue(queueItemIndex), H());
                      },
                      children: [i.jsx(Uc, { size: 15 }), "Retirer de la file d’attente"],
                    }),
                  ],
                }),
              (filterValidArtists(se.artists).length > 0 ||
                (se.album && (se.album.id || se.album.name)) ||
                se.id) &&
                i.jsx("div", { className: "ctx-sep" }),
              (() => {
                const firstArt = filterValidArtists(se.artists)[0] || null;
                return (
                  firstArt &&
                  (firstArt.id || (firstArt.name && firstArt.name !== "YouTube Music")) &&
                  i.jsxs("button", {
                    type: "button",
                    className: "ctx-item",
                    onClick: () => {
                      H();
                      resolveAndOpenArtist({
                        artist: firstArt,
                        openTarget: m,
                        apiFetch: ctxApiFetch,
                        showToast: ye,
                      });
                    },
                    children: [i.jsx(ei, { size: 15 }), "Aller à l’artiste"],
                  })
                );
              })(),
              ((se.album && (se.album.id || se.album.name)) || se.id) &&
                i.jsxs("button", {
                  type: "button",
                  className: "ctx-item",
                  onClick: () => {
                    H();
                    resolveAndOpenAlbum({
                      track: se,
                      openTarget: m,
                      apiFetch: ctxApiFetch,
                      showToast: ye,
                    });
                  },
                  children: [i.jsx(df, { size: 15 }), "Aller à l’album"],
                }),
              i.jsx("div", { className: "ctx-sep" }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (window.open(
                    `https://music.youtube.com/watch?v=${encodeURIComponent(se.id)}`,
                    "_blank",
                    "noopener",
                  ),
                    H());
                },
                children: [i.jsx(eu, { size: 15 }), "Ouvrir sur YouTube Music"],
              }),
            ],
          }),
        !se &&
          P &&
          i.jsxs(i.Fragment, {
            children: [
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (o(P.target, !1), H());
                },
                children: [i.jsx(rl, { size: 15 }), "Lire"],
              }),
              (P.target.kind === "album" ||
                P.target.kind === "playlist" ||
                P.target.kind === "artist") &&
                i.jsxs("button", {
                  type: "button",
                  className: "ctx-item",
                  onClick: () => {
                    (o(P.target, !0), H());
                  },
                  children: [i.jsx(zn, { size: 15 }), "Lecture aléatoire"],
                }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (m(P.target), H());
                },
                children: [i.jsx(df, { size: 15 }), "Ouvrir la page"],
              }),
              (P.target.kind === "album" ||
                (P.target.kind === "playlist" &&
                  !["LM", "FEmusic_liked_videos"].includes(
                    P.target.id.replace(/^VL/, ""),
                  ))) &&
                i.jsxs("button", {
                  type: "button",
                  className: "ctx-item",
                  onClick: () => {
                    (S(P), H());
                  },
                  children: [
                    i.jsx(B0, { size: 15 }),
                    ee(P.target)
                      ? "Retirer de la bibliothèque"
                      : "Enregistrer dans la bibliothèque",
                  ],
                }),
              (P.target.kind === "album" ||
                P.target.kind === "playlist" ||
                P.target.kind === "artist") &&
                i.jsxs("button", {
                  type: "button",
                  className: "ctx-item",
                  onClick: () => {
                    const res = toggleLibraryPin(P.target.kind, P.target.id);
                    ye?.(
                      res.pinned
                        ? "Épinglé dans la bibliothèque"
                        : "Désépinglé de la bibliothèque",
                    );
                    H();
                  },
                  children: [
                    isLibraryPinned(P.target.kind, P.target.id)
                      ? i.jsx(BcPinOff, { size: 15 })
                      : i.jsx(BcPin, { size: 15 }),
                    isLibraryPinned(P.target.kind, P.target.id)
                      ? "Désépingler de la bibliothèque"
                      : "Épingler dans la bibliothèque",
                  ],
                }),
            ],
          }),
        ],
      }),
      document.body,
    );
  },
  Nv = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`,
  zv = `
precision highp float;
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform float u_blend;
uniform float u_time;
uniform float u_intensity;
uniform float u_scale;
uniform float u_saturation;
uniform float u_dim;
uniform vec2 u_resolution;
varying vec2 v_uv;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec2 uv = (v_uv - 0.5) / u_scale + 0.5;
  float t = u_time * 0.05;
  float centerWeight = 1.0 - smoothstep(0.0, 0.7, length(uv - 0.5));
  float n1 = snoise(uv * 0.35 + vec2(t, t * 0.7));
  float n2 = snoise(uv * 0.35 + vec2(-t * 0.8, t * 0.5) + vec2(50.0, 50.0));
  float n3 = snoise(uv * 0.9 + vec2(t * 1.2, -t) + vec2(100.0, 0.0));
  float n4 = snoise(uv * 0.9 + vec2(-t, t * 1.1) + vec2(0.0, 100.0));
  vec2 warp = vec2(n1 * 0.65 + n3 * 0.35, n2 * 0.65 + n4 * 0.35) * centerWeight;
  vec2 w = clamp(uv + warp * u_intensity, 0.0, 1.0);

  vec3 color = mix(texture2D(u_b, w).rgb, texture2D(u_a, w).rgb, u_blend);

  vec2 c = v_uv - 0.5;
  color *= 1.0 - dot(c, c) * 0.3;
  float gray = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(gray), color, u_saturation);
  color *= u_dim;
  color += (hash(vec3(floor(v_uv * u_resolution), floor(u_time * 30.0))) - 0.5) / 255.0 * 1.5;
  gl_FragColor = vec4(color, 1.0);
}
`;
function O0(c, f, y) {
  const o = c.createShader(f);
  return o
    ? (c.shaderSource(o, y),
      c.compileShader(o),
      c.getShaderParameter(o, c.COMPILE_STATUS) ? o : (c.deleteShader(o), null))
    : null;
}
function boxBlurPassRGBA(src, dst, w, h, radius) {
  const win = radius * 2 + 1;
  for (let y = 0; y < h; y += 1) {
    const rowOff = y * w;
    for (let x = 0; x < w; x += 1) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let k = -radius; k <= radius; k += 1) {
        const sx = x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k;
        const idx = (rowOff + sx) * 4;
        r += src[idx];
        g += src[idx + 1];
        b += src[idx + 2];
        a += src[idx + 3];
      }
      const di = (rowOff + x) * 4;
      dst[di] = (r / win) | 0;
      dst[di + 1] = (g / win) | 0;
      dst[di + 2] = (b / win) | 0;
      dst[di + 3] = (a / win) | 0;
    }
  }
  for (let x = 0; x < w; x += 1) {
    for (let y = 0; y < h; y += 1) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let k = -radius; k <= radius; k += 1) {
        const sy = y + k < 0 ? 0 : y + k >= h ? h - 1 : y + k;
        const idx = (sy * w + x) * 4;
        r += dst[idx];
        g += dst[idx + 1];
        b += dst[idx + 2];
        a += dst[idx + 3];
      }
      const di = (y * w + x) * 4;
      src[di] = (r / win) | 0;
      src[di + 1] = (g / win) | 0;
      src[di + 2] = (b / win) | 0;
      src[di + 3] = (a / win) | 0;
    }
  }
}
function Mv(c, soft = !1) {
  const size = 96;
  const y = document.createElement("canvas");
  ((y.width = size), (y.height = size));
  const o = y.getContext("2d");
  if (!o) return y;
  o.drawImage(c, -12, -12, 120, 120);
  try {
    const img = o.getImageData(0, 0, size, size);
    const tmp = new Uint8ClampedArray(img.data.length);
    const radii = soft ? [10, 8, 6] : [11, 9, 7];
    boxBlurPassRGBA(img.data, tmp, size, size, radii[0]);
    boxBlurPassRGBA(img.data, tmp, size, size, radii[1]);
    boxBlurPassRGBA(img.data, tmp, size, size, radii[2]);
    o.putImageData(img, 0, 0);
  } catch {}
  return y;
}
function D0(c, f = "#0c0a0e") {
  const y = c.createTexture();
  if (!y) return null;
  (c.bindTexture(c.TEXTURE_2D, y),
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE),
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE),
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MIN_FILTER, c.LINEAR),
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MAG_FILTER, c.LINEAR));
  const o = f.replace("#", ""),
    b = parseInt(o.slice(0, 2) || "12", 16),
    C = parseInt(o.slice(2, 4) || "10", 16),
    B = parseInt(o.slice(4, 6) || "14", 16);
  return (
    c.texImage2D(
      c.TEXTURE_2D,
      0,
      c.RGBA,
      1,
      1,
      0,
      c.RGBA,
      c.UNSIGNED_BYTE,
      new Uint8Array([b, C, B, 255]),
    ),
    y
  );
}
const ey = ({
    artUrl: c,
    mode: f,
    accentColor: y,
    solidColor: o,
    intensity: b,
    saturation: C,
    speed: B,
    scale: U,
    dim: D,
    reactive: j,
    scrim: q,
    animated: m,
    reactiveEnabled: S,
    playing: ee,
    lightMode: ye = !1,
    leftSplitCover: w = !1,
    softBlur: soft = !1,
  }) => {
    const _ = h.useRef(null),
      [ue, se] = h.useState(!1),
      P = h.useRef(null),
      pe = h.useRef({
        mode: f,
        intensity: b,
        saturation: C,
        speed: B,
        scale: U,
        dim: D,
        reactive: j,
        animated: m,
        reactiveEnabled: S,
        playing: ee,
        lightMode: ye,
        softBlur: soft,
      });
    return (
      (pe.current = {
        mode: f,
        intensity: b,
        saturation: C,
        speed: B,
        scale: U,
        dim: D,
        reactive: j,
        animated: m,
        reactiveEnabled: S,
        playing: ee,
        lightMode: ye,
        softBlur: soft,
      }),
      h.useEffect(() => {
        const Te = _.current;
        if (!Te || (f !== "kawarp" && f !== "cover_static")) return;
        const de = Te.getContext("webgl", {
          alpha: !1,
          antialias: !1,
          preserveDrawingBuffer: !1,
        });
        if (!de) {
          se(!0);
          return;
        }
        const I = O0(de, de.VERTEX_SHADER, Nv),
          O = O0(de, de.FRAGMENT_SHADER, zv);
        if (!I || !O) {
          se(!0);
          return;
        }
        const H = de.createProgram();
        if (!H) return;
        if (
          (de.attachShader(H, I),
          de.attachShader(H, O),
          de.linkProgram(H),
          !de.getProgramParameter(H, de.LINK_STATUS))
        ) {
          se(!0);
          return;
        }
        const ie = de.createBuffer();
        (de.bindBuffer(de.ARRAY_BUFFER, ie),
          de.bufferData(
            de.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
            de.STATIC_DRAW,
          ));
        const ve = de.getAttribLocation(H, "a_pos");
        (de.enableVertexAttribArray(ve),
          de.vertexAttribPointer(ve, 2, de.FLOAT, !1, 0, 0));
        const te = D0(de, o),
          Ce = D0(de, o),
          G = {
            u_a: de.getUniformLocation(H, "u_a"),
            u_b: de.getUniformLocation(H, "u_b"),
            u_blend: de.getUniformLocation(H, "u_blend"),
            u_time: de.getUniformLocation(H, "u_time"),
            u_intensity: de.getUniformLocation(H, "u_intensity"),
            u_scale: de.getUniformLocation(H, "u_scale"),
            u_saturation: de.getUniformLocation(H, "u_saturation"),
            u_dim: de.getUniformLocation(H, "u_dim"),
            u_resolution: de.getUniformLocation(H, "u_resolution"),
          };
        P.current = {
          gl: de,
          program: H,
          texA: te,
          texB: Ce,
          loc: G,
          artChangedAt: performance.now(),
          simTime: 0,
          lastFrame: performance.now(),
          lastDrawAt: 0,
          forceDraw: !0,
          currentUrl: "",
          currentSoft: !1,
          hasArt: !1,
          kick: null,
        };
        const isMacHost =
          typeof document < "u" &&
          (document.documentElement.classList.contains("macos-native-host") ||
            (/AppleWebKit/i.test(navigator.userAgent || "") &&
              !/Chrome/i.test(navigator.userAgent || "")));
        let oe = 0,
          disposed = !1;
        const L = () => {
          oe = 0;
          const X = P.current,
            ce = pe.current;
          if (!X || !Te || disposed) return;
          if (typeof document < "u" && document.hidden) return;
          const Se = performance.now(),
            A = Math.max(0, Math.min(1, (Se - X.artChangedAt) / 1400)),
            De =
              ce.mode === "kawarp" &&
              ce.animated &&
              ce.speed > 0 &&
              ce.intensity > 0 &&
              (ce.playing || Se - X.artChangedAt < 1500),
            needsRaf =
              De ||
              A < 1 ||
              (ce.playing && ce.animated && (ce.speed > 0 || ce.reactiveEnabled));
          if (!X.forceDraw && X.lastDrawAt > 0 && Se - X.lastDrawAt < 33) {
            if (needsRaf) oe = requestAnimationFrame(L);
            return;
          }
          X.forceDraw = !1;
          X.lastDrawAt = Se;
          const Ee = Math.min(0.1, (Se - X.lastFrame) / 1e3);
          X.lastFrame = Se;
          ce.mode === "kawarp" &&
            ce.animated &&
            ce.speed > 0 &&
            ce.playing &&
            (X.simTime += Ee * ce.speed);
          const He = 1,
            resScale = 0.32,
            le = Math.max(
              1,
              Math.floor((Te.clientWidth || window.innerWidth) * He * resScale),
            ),
            p = Math.max(
              1,
              Math.floor((Te.clientHeight || window.innerHeight) * He * resScale),
            );
          (Te.width !== le || Te.height !== p) &&
            ((Te.width = le), (Te.height = p));
          const ne = A < 0.5 ? 4 * A * A * A : 1 - Math.pow(-2 * A + 2, 3) / 2,
            fe =
              ce.reactiveEnabled && ce.playing
                ? nt.getAudioLevel() * ce.reactive
                : 0,
            Q =
              ce.mode === "cover_static"
                ? ce.scale
                : ce.scale + Math.min(0.5, fe) * 0.12,
            re = ce.mode === "cover_static" ? 0 : ce.intensity,
            ae = ce.lightMode ? 1 : ce.dim;
          (X.gl.viewport(0, 0, Te.width, Te.height),
            X.gl.useProgram(X.program),
            X.gl.activeTexture(X.gl.TEXTURE0),
            X.gl.bindTexture(X.gl.TEXTURE_2D, X.texA),
            X.gl.uniform1i(X.loc.u_a, 0),
            X.gl.activeTexture(X.gl.TEXTURE1),
            X.gl.bindTexture(X.gl.TEXTURE_2D, X.texB),
            X.gl.uniform1i(X.loc.u_b, 1),
            X.gl.uniform1f(X.loc.u_blend, ne),
            X.gl.uniform1f(X.loc.u_time, X.simTime),
            X.gl.uniform1f(X.loc.u_intensity, re),
            X.gl.uniform1f(X.loc.u_scale, Q),
            X.gl.uniform1f(X.loc.u_saturation, ce.saturation),
            X.gl.uniform1f(X.loc.u_dim, ae),
            X.gl.uniform2f(X.loc.u_resolution, Te.width, Te.height),
            X.gl.drawArrays(X.gl.TRIANGLE_STRIP, 0, 4));
          if (needsRaf) {
            oe = requestAnimationFrame(L);
          }
        };
        P.current.kick = (force = !0) => {
          if (disposed || !P.current) return;
          if (typeof document < "u" && document.hidden) return;
          if (force) P.current.forceDraw = !0;
          P.current.lastFrame = performance.now();
          if (!oe) oe = requestAnimationFrame(L);
        };
        const onVis = () => {
          if (typeof document < "u" && !document.hidden) {
            P.current?.kick(!0);
          }
        };
        typeof document < "u" && document.addEventListener("visibilitychange", onVis);
        return (
          (oe = requestAnimationFrame(L)),
          () => {
            disposed = !0;
            typeof document < "u" && document.removeEventListener("visibilitychange", onVis);
            (oe && cancelAnimationFrame(oe),
              P.current &&
                (de.deleteTexture(P.current.texA),
                de.deleteTexture(P.current.texB),
                de.deleteProgram(H),
                (P.current = null)));
          }
        );
      }, [f, o]),
      h.useEffect(() => {
        var Te;
        (Te = P.current) == null || Te.kick?.(!0);
      }, [ee, m, S, b, C, B, U, D, j, ye, soft]),
      h.useEffect(() => {
        const Te = P.current,
          wantSoft = Boolean(soft);
        if (!Te || !c || (Te.currentUrl === c && Te.currentSoft === wantSoft)) return;
        let de = !1;
        const I = new Image();
        return (
          (I.crossOrigin = "anonymous"),
          (I.onload = () => {
            if (de || !P.current) return;
            const O = P.current,
              H = Mv(I, Boolean(pe.current?.softBlur)),
              ie = O.texB;
            ((O.texB = O.texA),
              ie &&
                (O.gl.bindTexture(O.gl.TEXTURE_2D, ie),
                O.gl.texImage2D(
                  O.gl.TEXTURE_2D,
                  0,
                  O.gl.RGBA,
                  O.gl.RGBA,
                  O.gl.UNSIGNED_BYTE,
                  H,
                ),
                (O.texA = ie)),
              (O.currentUrl = c),
              (O.currentSoft = Boolean(pe.current?.softBlur)),
              (O.artChangedAt = O.hasArt
                ? performance.now()
                : performance.now() - 1400),
              (O.hasArt = !0),
              O.kick?.(!0));
          }),
          (I.src = vt(c)),
          () => {
            de = !0;
          }
        );
      }, [c, soft]),
      f === "solid"
        ? i.jsx("div", {
            style: {
              position: "absolute",
              inset: 0,
              background: ye ? "#f6f4f8" : o,
            },
          })
        : f === "accent_gradient" || !c || ue
          ? i.jsx("div", {
              style: {
                position: "absolute",
                inset: 0,
                background: ye
                  ? `radial-gradient(ellipse 80% 70% at 24% 18%, color-mix(in srgb, ${y} 18%, #f6f4f8) 0%, #f6f4f8 72%)`
                  : `radial-gradient(ellipse 85% 75% at 24% 22%, color-mix(in srgb, ${y} 30%, ${o}) 0%, color-mix(in srgb, ${y} 10%, ${o}) 48%, ${o} 86%)`,
                transition: "background 0.8s ease",
              },
            })
          : f === "cover_fullbleed"
            ? i.jsxs("div", {
                style: {
                  position: "absolute",
                  inset: 0,
                  background: o,
                  overflow: "hidden",
                },
                children: [
                  i.jsx("img", {
                    src: vt(c),
                    alt: "",
                    style: {
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: w ? "52%" : "100%",
                      height: "100%",
                      objectFit: "cover",
                      opacity: D,
                      filter: "saturate(1.1)",
                      WebkitFilter: "saturate(1.1)",
                    },
                  }),
                  w &&
                    i.jsx("div", {
                      style: {
                        position: "absolute",
                        inset: 0,
                        background: `linear-gradient(90deg, transparent 22%, ${o} 52%)`,
                      },
                    }),
                  i.jsx("div", {
                    style: {
                      position: "absolute",
                      inset: 0,
                      background: `linear-gradient(180deg, rgba(0,0,0,${(q * 0.55).toFixed(2)}) 0%, rgba(0,0,0,${Math.min(0.92, q * 1.15).toFixed(2)}) 100%)`,
                    },
                  }),
                ],
              })
            : i.jsxs("div", {
                style: {
                  position: "absolute",
                  inset: 0,
                  overflow: "hidden",
                  background: ye ? "#f6f4f8" : o,
                },
                children: [
                  i.jsx("canvas", {
                    ref: _,
                    style: { width: "100%", height: "100%", display: "block" },
                  }),
                  ye
                    ? i.jsx("div", {
                        style: {
                          position: "absolute",
                          inset: 0,
                          background: "rgba(246, 244, 248, 0.83)",
                        },
                      })
                    : i.jsx("div", {
                        style: {
                          position: "absolute",
                          inset: 0,
                          background: `linear-gradient(180deg, rgba(0,0,0,${(q * 0.48).toFixed(2)}) 0%, rgba(0,0,0,${Math.min(0.85, q * 1.35).toFixed(2)}) 100%)`,
                        },
                      }),
                ],
              })
    );
  },
  Av = 150,
  kv = 115,
  Ev = 500,
  U0 = 5e3;
function wv(c) {
  const f = [];
  for (const y of c) {
    const o = y.text.match(/\S+|\s+/g) || [y.text],
      b = o.filter((B) => !/^\s+$/.test(B)).reduce((B, U) => B + U.length, 0);
    let C = 0;
    for (const B of o)
      if (/^\s+$/.test(B))
        f.push({ start: y.start, dur: 0, text: B, bg: y.bg });
      else {
        const U = b > 0 ? C / b : 0,
          D = b > 0 ? (C + B.length) / b : 1;
        C += B.length;
        const j = y.start + Math.round(y.dur * U),
          q = Math.max(40, Math.round(y.dur * (D - U)));
        f.push({ start: j, dur: q, text: B, bg: y.bg });
      }
  }
  return f;
}
function _v(c) {
  const f = (c.text || "").match(/\S+|\s+/g) || [],
    y = 55;
  let o = 0;
  return f.map((b) => {
    if (/^\s+$/.test(b)) return { start: c.start, dur: 0, text: b };
    const C = c.start + o * y;
    return ((o += 1), { start: C, dur: 220, text: b });
  });
}
const Rv = ({ centeredOverride: c }) => {
    const {
        lyricsSources: f,
        lyricsLoading: y,
        selectedLyricsIdx: o,
        settings: b,
        playback: C,
        npTab: B,
        npOpen: U,
        currentTrack: proTrack,
        lyricsAssist: proAssist,
        getPlaybackTimeSec,
        seekPlayback,
      } = bt(),
      D = ti(b.presetId),
      j = D.lyrics,
      q = c ?? j.centered,
      m = f[o] || null,
      S = h.useRef(null),
      ee = h.useRef([]),
      ye = h.useRef(new Map()),
      w = h.useRef(new Map()),
      [_, ue] = h.useState(!1),
      [unsyncedManual, setUnsyncedManual] = h.useState(!1),
      se = h.useRef(0),
      P = h.useRef(-1),
      lastAppliedLineRef = h.useRef(-99),
      lastAppliedManualRef = h.useRef(null),
      manualIdleTimerRef = h.useRef(0),
      unsyncedScrollRef = h.useRef(null),
      unsyncedManualAtRef = h.useRef(0),
      unsyncedIdleTimerRef = h.useRef(0),
      pe = h.useMemo(() => {
        if (!m || m.lines.length === 0) return [];
        const I = [],
          sameAssist = proAssist?.videoId && proTrack?.id === proAssist.videoId,
          O = m.lines
            .map((H, rawIdx) => ({ ...H, rawIdx }))
            .filter((H) => H.text.trim().length > 0);
        if (O.length === 0) return [];
        b.showInstrumentalDots &&
          m.sync !== "unsynced" &&
          O[0].start > U0 &&
          I.push({
            type: "dots",
            key: "dots-intro",
            start: 0,
            dur: O[0].start,
            text: "",
            parts: [],
          });
        for (let H = 0; H < O.length; H += 1) {
          const ie = O[H],
            ve =
              m.sync === "word" || m.sync === "syllable"
                ? wv(
                    ie.parts.length
                      ? ie.parts
                      : [
                          {
                            start: ie.start,
                            dur: Math.max(400, ie.dur),
                            text: ie.text,
                          },
                        ],
                  )
                : m.sync === "line"
                  ? _v(ie)
                  : [],
            assistTrans =
              sameAssist && proAssist.showTranslation
                ? proAssist.translations?.[ie.rawIdx] || ""
                : "",
            assistRom =
              sameAssist && proAssist.showRomanization
                ? proAssist.romanizations?.[ie.rawIdx] || ""
                : "";
          I.push({
            type: "lyric",
            key: `line-${H}-${ie.start}`,
            start: ie.start,
            dur: Math.max(250, ie.dur),
            text: ie.text,
            parts: ve,
            agent: ie.agent,
            translation: assistTrans || ie.translation,
            romanization: assistRom || ie.romanization,
          });
          const te = O[H + 1];
          if (
            b.showInstrumentalDots &&
            m.sync !== "unsynced" &&
            te &&
            te.start - (ie.start + ie.dur) > U0
          ) {
            const Ce = ie.start + ie.dur;
            I.push({
              type: "dots",
              key: `dots-${H}`,
              start: Ce,
              dur: te.start - Ce,
              text: "",
              parts: [],
            });
          }
        }
        return I;
      }, [m, b.showInstrumentalDots]);
    h.useEffect(() => {
      ue(!1);
      setUnsyncedManual(!1);
      P.current = -1;
      lastAppliedLineRef.current = -99;
      lastAppliedManualRef.current = null;
      if (manualIdleTimerRef.current) window.clearTimeout(manualIdleTimerRef.current);
      if (unsyncedIdleTimerRef.current) window.clearTimeout(unsyncedIdleTimerRef.current);
      if (S.current) S.current.scrollTop = 0;
      if (unsyncedScrollRef.current) unsyncedScrollRef.current.scrollTop = 0;
    }, [m]);
    h.useEffect(
      () => () => {
        if (manualIdleTimerRef.current) window.clearTimeout(manualIdleTimerRef.current);
        if (unsyncedIdleTimerRef.current) window.clearTimeout(unsyncedIdleTimerRef.current);
      },
      [],
    );
    const resumeSyncedAutoScroll = h.useCallback(() => {
      if (manualIdleTimerRef.current) window.clearTimeout(manualIdleTimerRef.current);
      ue(!1);
      P.current = -1;
      lastAppliedLineRef.current = -99;
    }, []);
    const enterManualScroll = h.useCallback((cancelSmooth = !1) => {
      if (cancelSmooth && S.current) {
        // Cancel any ongoing smooth auto-scroll immediately so wheel/trackpad never fights back
        const top = S.current.scrollTop;
        S.current.scrollTo({ top, behavior: "auto" });
      }
      ue(!0);
      if (manualIdleTimerRef.current) window.clearTimeout(manualIdleTimerRef.current);
      manualIdleTimerRef.current = window.setTimeout(() => {
        ue(!1);
        P.current = -1;
        lastAppliedLineRef.current = -99;
      }, 12000);
    }, []);
    const enterUnsyncedManualScroll = h.useCallback((cancelSmooth = !1) => {
      if (cancelSmooth && unsyncedScrollRef.current) {
        const top = unsyncedScrollRef.current.scrollTop;
        unsyncedScrollRef.current.scrollTo({ top, behavior: "auto" });
      }
      unsyncedManualAtRef.current = performance.now();
      setUnsyncedManual(!0);
      if (unsyncedIdleTimerRef.current) window.clearTimeout(unsyncedIdleTimerRef.current);
      unsyncedIdleTimerRef.current = window.setTimeout(() => {
        setUnsyncedManual(!1);
      }, 12000);
    }, []);
    const Te = (I, O = !1) => {
      const H = S.current,
        ie = ee.current[I];
      if (!H || !ie) return;
      const ve = ie.offsetTop - H.clientHeight * j.anchor + ie.offsetHeight / 2;
      ((se.current = performance.now() + (O ? 120 : 650)),
        H.scrollTo({ top: Math.max(0, ve), behavior: O ? "auto" : "smooth" }));
    };
    if (
      (h.useEffect(() => {
        if (!m || m.sync === "unsynced" || pe.length === 0) return;
        lastAppliedLineRef.current = -99;
        lastAppliedManualRef.current = null;
        let I = 0;
        const O = m.sync === "word" || m.sync === "syllable" ? Av : kv,
          H = m.sync === "word" || m.sync === "syllable",
          ie = () => {
            const ve = getPlaybackTimeSec() * 1000 + O + (b.lyricsOffsetMs || 0),
              te = ve + Ev;
            let Ce = -1;
            for (let L = 0; L < pe.length && pe[L].start <= ve; L += 1) Ce = L;
            let G = -1;
            for (let L = 0; L < pe.length && pe[L].start <= te; L += 1) G = L;
            if (!_ && G >= 0 && G !== P.current && U && B === "lyrics") {
              const L = P.current === -1;
              ((P.current = G), Te(G, L));
            }
            const oe = Ce >= 0 ? Ce : 0,
              layoutDirty =
                Ce !== lastAppliedLineRef.current || _ !== lastAppliedManualRef.current;
            if (layoutDirty) {
              lastAppliedLineRef.current = Ce;
              lastAppliedManualRef.current = _;
            }
            for (let L = 0; L < pe.length; L += 1) {
              const X = pe[L],
                ce = ee.current[L];
              if (!ce) continue;
              const Se = L === Ce,
                Ee = Ce >= 0 && L < Ce;
              if (layoutDirty) {
                ce.classList.toggle("active", Se);
                let De = 0;
                if (!_ && !Se && j.blur > 0 && !(Ce === -1 && L === 0)) {
                  const A = Math.abs(L - oe);
                  (j.blurScope === "all" ||
                    (j.blurScope === "upcoming" && !Ee) ||
                    (j.blurScope === "past" && Ee)) &&
                    (De = Math.min(j.blur * 1.4, A * (j.blur * 0.55)));
                }
                ce.style.setProperty("--line-blur", `${De.toFixed(2)}px`);
                const He = Math.abs(L - oe);
                let le = 1;
                if (!Se) {
                  if (_) {
                    le = 0.84;
                  } else if (Ce === -1 && L === 0) {
                    le = Math.max(0.68, j.inactiveAlpha);
                  } else if (Ee) {
                    le =
                      D.id === "apple-music"
                        ? He === 1
                          ? 0.46
                          : Math.max(0.24, 0.46 - (He - 1) * 0.06)
                        : j.pastAlpha === 0
                          ? Math.max(0.24, j.inactiveAlpha * 0.78)
                          : Math.max(0.18, j.pastAlpha);
                  } else if (D.id === "apple-music") {
                    le =
                      He === 1
                        ? 0.54
                        : He === 2
                          ? 0.42
                          : He === 3
                            ? 0.3
                            : He === 4
                              ? 0.22
                              : 0.16;
                  } else {
                    le = Math.max(
                      0.16,
                      j.inactiveAlpha * Math.max(0.45, 1 - He * 0.08),
                    );
                  }
                }
                ce.style.setProperty("--line-alpha", le.toFixed(3));
                ce.style.setProperty(
                  "--word-dim-alpha",
                  Se ? String(j.activeAlpha) : "1",
                );
              }
              if (X.type === "dots") {
                if (Se || layoutDirty) {
                  const A = w.current.get(X.key);
                  if (A) {
                    const ne = Math.max(
                        0,
                        Math.min(1, (ve - X.start) / Math.max(1e3, X.dur)),
                      ),
                      fe = A.children;
                    for (let Q = 0; Q < fe.length; Q += 1) {
                      const re = fe[Q],
                        ae = Math.max(0, Math.min(1, ne * 3 - Q)),
                        Y = 0.75 + 0.35 * Math.sin(ae * Math.PI);
                      ((re.style.opacity = Se
                        ? (0.35 + ae * 0.65).toFixed(2)
                        : "0.3"),
                        (re.style.transform = `scale(${Se ? Y.toFixed(2) : "0.75"})`));
                    }
                  }
                }
                continue;
              }
              const p = Se && !H && j.fill === "line";
              if (!Se && !layoutDirty) continue;
              for (let A = 0; A < X.parts.length; A += 1) {
                const ne = X.parts[A];
                if (/^\s+$/.test(ne.text)) continue;
                const fe = ye.current.get(`${X.key}-w-${A}`);
                if (!fe) continue;
                if (Ee || p) {
                  if (layoutDirty || p) {
                    (fe.style.setProperty("--p", "1"),
                      fe.style.setProperty("--lift", "0px"),
                      fe.style.setProperty("--glow-a", "0"));
                  }
                  continue;
                }
                if (L > Ce) {
                  if (layoutDirty) {
                    (fe.style.setProperty("--p", "0"),
                      fe.style.setProperty("--lift", "0px"),
                      fe.style.setProperty("--glow-a", "0"));
                  }
                  continue;
                }
                const Q = ne.dur * 0.1,
                  re = H ? Math.max(120, ne.dur * 1.45) : Math.max(180, ne.dur),
                  ae = (ve - (ne.start - Q)) / re,
                  Y = Math.max(0, Math.min(1, ae)),
                  be = j.fill === "word" ? (ae >= 0.05 ? 1 : 0) : Y,
                  Xe =
                    be > 0 && be < 1
                      ? Math.sin(be * Math.PI) * j.lift
                      : be >= 1
                        ? j.lift * 0.65
                        : 0;
                (fe.style.setProperty("--p", be.toFixed(3)),
                  fe.style.setProperty("--lift", `${Xe.toFixed(2)}px`),
                  fe.style.setProperty("--glow-a", "0"));
              }
            }
            !(typeof document < "u" && document.hidden) && (C.playing || U) && (I = requestAnimationFrame(ie));
          };
        const onVis = () => {
          if (typeof document < "u" && !document.hidden && (C.playing || U) && !I) {
            I = requestAnimationFrame(ie);
          }
        };
        return (
          typeof document < "u" && document.addEventListener("visibilitychange", onVis),
          (I = typeof document < "u" && document.hidden ? 0 : requestAnimationFrame(ie)),
          () => {
            typeof document < "u" && document.removeEventListener("visibilitychange", onVis);
            I && cancelAnimationFrame(I);
          }
        );
      }, [m, pe, b.lyricsOffsetMs, j, D.id, _, C.playing, U, B]),
      h.useEffect(() => {
        if (!m || m.sync !== "unsynced" || b.autoScrollUnsyncedLyrics === !1 || !C.playing || unsyncedManual) return;
        let raf = 0;
        let lastFrameAt = performance.now();
        const step = (now) => {
          raf = 0;
          const dt = Math.min(0.1, Math.max(0.001, (now - lastFrameAt) / 1000));
          lastFrameAt = now;
          const el = unsyncedScrollRef.current;
          if (el && !(typeof document < "u" && document.hidden) && now - unsyncedManualAtRef.current >= 8000) {
            const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
            if (maxScroll > 10) {
              const dur = Math.max(20, Number(C.duration || proTrack?.duration || 0));
              const cur = getPlaybackTimeSec ? getPlaybackTimeSec() : C.position || 0;
              const progress = Math.max(0, Math.min(1, (cur - 5) / Math.max(10, dur - 12)));
              const targetTop = maxScroll * progress;
              const diff = targetTop - el.scrollTop;
              if (Math.abs(diff) > 0.35) {
                el.scrollTop += diff * Math.min(1, dt * 4.5);
              } else {
                el.scrollTop = targetTop;
              }
            }
          }
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => {
          if (raf) cancelAnimationFrame(raf);
        };
      }, [m?.sync, b.autoScrollUnsyncedLyrics, C.playing, C.duration, proTrack?.id, unsyncedManual, getPlaybackTimeSec]),
      y && !m)
    )
      return i.jsxs("div", {
        style: {
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          color: "rgba(255,255,255,0.72)",
        },
        children: [
          i.jsx(al, {
            size: 28,
            style: { animation: "bcSpin 1s linear infinite" },
          }),
          i.jsx("div", {
            style: { fontSize: 15 },
            children: "Chargement des paroles…",
          }),
        ],
      });
    if (!m || pe.length === 0)
      return i.jsxs("div", {
        style: {
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          color: "rgba(255,255,255,0.58)",
          textAlign: "center",
          padding: 24,
        },
        children: [
          i.jsx(Up, { size: 32, style: { opacity: 0.7 } }),
          i.jsx("div", {
            style: { fontSize: 18, fontWeight: 600, color: "#ffffff" },
            children: "Paroles indisponibles",
          }),
          i.jsx("div", {
            style: { fontSize: 13.5, maxWidth: 320 },
            children:
              "Aucune parole n’a été trouvée pour ce titre sur lrc.red, LRCLib ou YouTube Music.",
          }),
        ],
      });
    const de = Math.round(31 * j.size * (b.lyricsScale || 1));
    const sameAssistUnsynced = proAssist?.videoId && proTrack?.id === proAssist.videoId;
    return m.sync === "unsynced"
      ? i.jsxs("div", {
          style: {
            position: "relative",
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          },
          children: [
            i.jsxs("div", {
              ref: unsyncedScrollRef,
              className: `blyrics-scroll${q ? " centered" : ""}${unsyncedManual ? " is-manual-scroll" : ""}`,
              tabIndex: 0,
              onWheel: () => enterUnsyncedManualScroll(!0),
              onTouchMove: () => enterUnsyncedManualScroll(!0),
              onPointerDown: (ev) => {
                const el = unsyncedScrollRef.current;
                if (el && ev.clientX >= el.getBoundingClientRect().right - 18) {
                  enterUnsyncedManualScroll(!0);
                }
              },
              onKeyDown: (ev) => {
                if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(ev.key)) {
                  enterUnsyncedManualScroll(!0);
                }
              },
              style: {
                paddingTop: 18,
                paddingBottom: 96,
                maskImage: "none",
                WebkitMaskImage: "none",
                "--lyric-size": `${Math.round(de * 0.62)}px`,
              },
              children: [
                m.lines.map((I, O) => {
                  const uTrans =
                    sameAssistUnsynced && proAssist.showTranslation
                      ? proAssist.translations?.[O] || ""
                      : "";
                  const uRom =
                    sameAssistUnsynced && proAssist.showRomanization
                      ? proAssist.romanizations?.[O] || ""
                      : "";
                  return i.jsxs(
                    "div",
                    {
                      style: {
                        padding: "7px 6px",
                        fontSize: Math.round(de * 0.62),
                        fontWeight: 600,
                        lineHeight: 1.45,
                        color: I.text.trim()
                          ? "rgba(255,255,255,0.88)"
                          : "transparent",
                        minHeight: I.text.trim() ? void 0 : 16,
                        textAlign: q ? "center" : "left",
                      },
                      children: [
                        i.jsx("div", { children: I.text || " " }),
                        uRom &&
                          i.jsx("div", {
                            className: "blyrics-trans",
                            children: uRom,
                          }),
                        uTrans &&
                          i.jsx("div", {
                            className: "blyrics-trans",
                            children: uTrans,
                          }),
                      ],
                    },
                    O,
                  );
                }),
                i.jsxs("div", {
                  style: {
                    marginTop: 28,
                    fontSize: 12.5,
                    color: "rgba(255,255,255,0.55)",
                    textAlign: q ? "center" : "left",
                  },
                  children: [
                    m.songwriters.length > 0 &&
                      i.jsxs("div", {
                        children: ["Écrit par ", m.songwriters.join(", ")],
                      }),
                    i.jsxs("div", {
                      children: ["Source : ", m.provider, " (Non synchronisées)"],
                    }),
                  ],
                }),
              ],
            }),
            unsyncedManual &&
              b.autoScrollUnsyncedLyrics !== !1 &&
              i.jsx("button", {
                type: "button",
                className: "blyrics-resume-pill",
                onClick: () => {
                  if (unsyncedIdleTimerRef.current) window.clearTimeout(unsyncedIdleTimerRef.current);
                  setUnsyncedManual(!1);
                },
                children: "Reprendre le défilement",
              }),
          ],
        })
      : i.jsxs("div", {
          style: {
            position: "relative",
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          },
          children: [
            i.jsxs("div", {
              ref: S,
              className: `blyrics-scroll${q ? " centered" : ""}${_ ? " is-manual-scroll" : ""}`,
              tabIndex: 0,
              style: {
                "--lyric-size": `${de}px`,
                "--lyric-weight": j.weight,
                "--sung-color": j.sungColor,
                "--inactive-in-line": j.activeAlpha,
                "--active-scale": j.activeScale,
                "--glow-rem": (0.8 * (1 + j.glow)).toFixed(2),
              },
              onWheel: () => {
                enterManualScroll(!0);
              },
              onTouchMove: () => {
                enterManualScroll(!0);
              },
              onPointerDown: (ev) => {
                const el = S.current;
                if (el && ev.clientX >= el.getBoundingClientRect().right - 18) {
                  enterManualScroll(!0);
                }
              },
              onKeyDown: (ev) => {
                if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(ev.key)) {
                  enterManualScroll(!0);
                }
              },
              children: [
                pe.map((I, O) => {
                  if (I.type === "dots")
                    return i.jsx(
                      "div",
                      {
                        ref: (ve) => {
                          ee.current[O] = ve;
                        },
                        className: "blyrics-line",
                        style: { cursor: "pointer" },
                        onClick: () => seekPlayback(I.start / 1e3),
                        children: i.jsxs("div", {
                          className: "blyrics-dots",
                          ref: (ve) => {
                            ve
                              ? w.current.set(I.key, ve)
                              : w.current.delete(I.key);
                          },
                          children: [
                            i.jsx("span", {}),
                            i.jsx("span", {}),
                            i.jsx("span", {}),
                          ],
                        }),
                      },
                      I.key,
                    );
                  const H = I.agent === "v2" || I.agent === "v3",
                    ie = I.agent === "v1000" || q;
                  return i.jsxs(
                    "div",
                    {
                      ref: (ve) => {
                        ee.current[O] = ve;
                      },
                      className: "blyrics-line",
                      style: {
                        paddingTop: `${Math.round(11 * j.lineGap)}px`,
                        paddingBottom: `${Math.round(11 * j.lineGap)}px`,
                        textAlign: ie ? "center" : H ? "right" : "left",
                        transformOrigin: ie
                          ? "center center"
                          : H
                            ? "right center"
                            : "left center",
                      },
                      onClick: () => {
                        (resumeSyncedAutoScroll(), seekPlayback(I.start / 1e3));
                      },
                      children: [
                        i.jsx("div", {
                          className: "blyrics-line-text",
                          style: {
                            justifyContent: ie
                              ? "center"
                              : H
                                ? "flex-end"
                                : "flex-start",
                          },
                          children: I.parts.map((ve, te) =>
                            /^\s+$/.test(ve.text)
                              ? i.jsx("span", { children: ve.text }, te)
                              : i.jsx(
                                  "span",
                                  {
                                    className: `blyrics-word${ve.bg ? " bg" : ""}`,
                                    ref: (Ce) => {
                                      const G = `${I.key}-w-${te}`;
                                      Ce
                                        ? ye.current.set(G, Ce)
                                        : ye.current.delete(G);
                                    },
                                    children: ve.text,
                                  },
                                  te,
                                ),
                          ),
                        }),
                        I.romanization &&
                          i.jsx("div", {
                            className: "blyrics-trans",
                            children: I.romanization,
                          }),
                        I.translation &&
                          i.jsx("div", {
                            className: "blyrics-trans",
                            children: I.translation,
                          }),
                      ],
                    },
                    I.key,
                  );
                }),
                i.jsxs("div", {
                  style: {
                    marginTop: 28,
                    padding: "0 6px",
                    fontSize: 12.5,
                    color: "rgba(255,255,255,0.52)",
                    textAlign: q ? "center" : "left",
                  },
                  children: [
                    m.songwriters.length > 0 &&
                      i.jsxs("div", {
                        children: ["Écrit par ", m.songwriters.join(", ")],
                      }),
                    i.jsxs("div", {
                      children: [
                        "Paroles fournies par ",
                        m.provider,
                        m.sync === "word" || m.sync === "syllable"
                          ? " • Synchro mot à mot"
                          : " • Synchro par ligne",
                      ],
                    }),
                  ],
                }),
              ],
            }),
            _ &&
              i.jsx("button", {
                type: "button",
                className: "blyrics-resume-pill",
                onClick: resumeSyncedAutoScroll,
                children: "Reprendre le défilement",
              }),
          ],
        });
  },
  li = ({ artists: c, fallback: f = "" }) => {
    const { openTarget: y, apiFetch: liApiFetch, showToast: liToast } = bt();
    const cleanList = filterValidArtists(c);
    return cleanList.length === 0
      ? f
        ? i.jsx("span", { children: f })
        : null
      : i.jsx(i.Fragment, {
          children: cleanList.map((o, b) =>
            i.jsxs(
              Ji.Fragment,
              {
                children: [
                  b > 0 && i.jsx("span", { children: " & " }),
                  o.id || (o.name && o.name !== "YouTube Music" && o.name !== "BitChord+")
                    ? i.jsx("span", {
                        className: "inline-link",
                        role: "link",
                        tabIndex: 0,
                        onClick: (C) => {
                          (C.stopPropagation(),
                            resolveAndOpenArtist({
                              artist: o,
                              openTarget: y,
                              apiFetch: liApiFetch,
                              showToast: liToast,
                            }));
                        },
                        onKeyDown: (C) => {
                          (C.key === "Enter" || C.key === " ") &&
                            (C.preventDefault(),
                            C.stopPropagation(),
                            resolveAndOpenArtist({
                              artist: o,
                              openTarget: y,
                              apiFetch: liApiFetch,
                              showToast: liToast,
                            }));
                        },
                        children: o.name,
                      })
                    : i.jsx("span", { children: o.name }),
                ],
              },
              `${o.name}-${b}`,
            ),
          ),
        });
  };
function Ov(c) {
  if (!c || c <= 0) return "";
  const f = Math.round(c / 60);
  if (f < 1) return "< 1 min";
  if (f >= 60) {
    const y = Math.floor(f / 60),
      o = f % 60;
    return o > 0 ? `${y} h ${o} min` : `${y} h`;
  }
  return `${f} min`;
}
const ty = ({
    compact: c = !1,
    bottomPadding: f = 24,
    fullscreen: y = !1,
    hideNowPlaying: hideNp = !1,
    embeddedScroll: embedScroll = !1,
  }) => {
    const {
        queue: o,
        queueIndex: b,
        currentTrack: C,
        playback: B,
        jumpToQueue: U,
        moveInQueue: D,
        removeFromQueue: j,
        clearUpcomingQueue,
        shuffleUpcoming: q,
        shuffleOn: m,
        settings: S,
        updateSettings: ee,
        setContextMenu: openQueueCtxMenu,
      } = bt(),
      [ye, w] = h.useState(!1),
      [queueFilter, setQueueFilter] = h.useState(""),
      [filterOpen, setFilterOpen] = h.useState(!1),
      [dragState, setDragState] = h.useState(null), // { fromQueueIdx, fromUpIdx, track, x, y, insertSlot }
      rootRef = h.useRef(null),
      scrollRef = h.useRef(null),
      rowRefs = h.useRef(new Map()),
      dragInfoRef = h.useRef(null),
      suppressClickUntilRef = h.useRef(0),
      pe = h.useMemo(() => (b > 0 ? o.slice(0, b) : []), [o, b]),
      Te = h.useMemo(() => o.slice(Math.max(0, b + 1)), [o, b]),
      de = h.useMemo(() => Te.reduce((O, H) => O + (H.duration || 0), 0), [Te]),
      I = Ov(de),
      normFilter = stripSearchAccents(queueFilter),
      hasFilter = Boolean(normFilter),
      filteredHistory = h.useMemo(() => {
        const mapped = pe.map((tr, idx) => ({ track: tr, queueIdx: idx }));
        if (!normFilter) return mapped;
        return mapped.filter(({ track }) =>
          stripSearchAccents(`${track.title || ""} ${formatArtists(track.artists, "")}`).includes(normFilter),
        );
      }, [pe, normFilter]),
      filteredUpcoming = h.useMemo(() => {
        const mapped = Te.map((tr, upIdx) => ({ track: tr, upIdx, queueIdx: b + 1 + upIdx }));
        if (!normFilter) return mapped;
        return mapped.filter(({ track }) =>
          stripSearchAccents(`${track.title || ""} ${formatArtists(track.artists, "")}`).includes(normFilter),
        );
      }, [Te, b, normFilter]);

    const getOwnerScrollEl = h.useCallback(() => {
      if (embedScroll && rootRef.current) {
        const unified = rootRef.current.closest(".pro-drawer-unified-scroll");
        if (unified) return unified;
      }
      return scrollRef.current;
    }, [embedScroll]);

    const scrollQueueEdge = h.useCallback(
      (toBottom = !1) => {
        const sc = getOwnerScrollEl();
        if (!sc) return;
        const targetTop = toBottom ? Math.max(0, sc.scrollHeight - sc.clientHeight) : 0;
        sc.scrollTo({ top: targetTop, behavior: "smooth" });
      },
      [getOwnerScrollEl],
    );

    const computeInsertSlotFromY = h.useCallback(
      (clientY) => {
        const total = Te.length;
        if (total <= 0) return 0;
        for (let idx = 0; idx < total; idx += 1) {
          const rowEl = rowRefs.current.get(idx);
          if (!rowEl) continue;
          const rect = rowEl.getBoundingClientRect();
          const mid = rect.top + rect.height / 2;
          if (clientY < mid) return idx;
        }
        return total;
      },
      [Te.length],
    );

    const beginQueuePointerSession = h.useCallback(
      (ev, track, upIdx, queueIdx, immediateGrip = !1) => {
        if (ev.button !== 0 || hasFilter || Te.length < 2) return;
        if (
          !immediateGrip &&
          ev.target instanceof Element &&
          ev.target.closest("button, input, a")
        ) {
          return;
        }
        const startX = ev.clientX;
        const startY = ev.clientY;
        const session = {
          active: immediateGrip,
          startX,
          startY,
          lastX: startX,
          lastY: startY,
          fromUpIdx: upIdx,
          fromQueueIdx: queueIdx,
          insertSlot: upIdx,
          track,
          rafId: 0,
        };
        dragInfoRef.current = session;

        const activateDrag = () => {
          session.active = !0;
          const slot = computeInsertSlotFromY(session.lastY);
          session.insertSlot = slot;
          document.body.style.userSelect = "none";
          setDragState({
            fromQueueIdx: queueIdx,
            fromUpIdx: upIdx,
            track,
            x: session.lastX,
            y: session.lastY,
            insertSlot: slot,
          });
          if (!session.rafId) {
            const stepAutoScroll = () => {
              const cur = dragInfoRef.current;
              if (!cur || !cur.active) {
                if (cur) cur.rafId = 0;
                return;
              }
              const sc = getOwnerScrollEl();
              if (sc) {
                const rect = sc.getBoundingClientRect();
                const zone = 84;
                let dy = 0;
                if (cur.lastY < rect.top + zone) {
                  const ratio = Math.min(1.6, Math.max(0.15, (rect.top + zone - cur.lastY) / zone));
                  dy = -Math.round(3 + ratio * 16);
                } else if (cur.lastY > rect.bottom - zone) {
                  const ratio = Math.min(1.6, Math.max(0.15, (cur.lastY - (rect.bottom - zone)) / zone));
                  dy = Math.round(3 + ratio * 16);
                }
                if (dy !== 0) {
                  const prevTop = sc.scrollTop;
                  const maxTop = Math.max(0, sc.scrollHeight - sc.clientHeight);
                  const nextTop = Math.max(0, Math.min(maxTop, prevTop + dy));
                  if (nextTop !== prevTop) {
                    sc.scrollTop = nextTop;
                  }
                }
              }
              const nextSlot = computeInsertSlotFromY(cur.lastY);
              if (nextSlot !== cur.insertSlot) {
                cur.insertSlot = nextSlot;
                setDragState((prev) => (prev ? { ...prev, insertSlot: nextSlot } : prev));
              }
              cur.rafId = requestAnimationFrame(stepAutoScroll);
            };
            session.rafId = requestAnimationFrame(stepAutoScroll);
          }
        };

        if (immediateGrip) {
          ev.preventDefault();
          ev.stopPropagation();
          activateDrag();
        }

        const onMove = (mv) => {
          const cur = dragInfoRef.current;
          if (!cur) return;
          cur.lastX = mv.clientX;
          cur.lastY = mv.clientY;
          if (!cur.active) {
            const dist = Math.hypot(mv.clientX - cur.startX, mv.clientY - cur.startY);
            if (dist < 6) return;
            activateDrag();
            return;
          }
          const nextSlot = computeInsertSlotFromY(mv.clientY);
          cur.insertSlot = nextSlot;
          setDragState((prev) =>
            prev
              ? {
                  ...prev,
                  x: mv.clientX,
                  y: mv.clientY,
                  insertSlot: nextSlot,
                }
              : prev,
          );
        };

        const cleanup = (commit = !0) => {
          window.removeEventListener("pointermove", onMove, !0);
          window.removeEventListener("pointerup", onUp, !0);
          window.removeEventListener("pointercancel", onCancel, !0);
          window.removeEventListener("keydown", onEsc, !0);
          const cur = dragInfoRef.current;
          dragInfoRef.current = null;
          document.body.style.userSelect = "";
          if (cur?.rafId) cancelAnimationFrame(cur.rafId);
          setDragState(null);
          if (cur?.active) {
            suppressClickUntilRef.current = performance.now() + 180;
            if (commit) {
              const slot = cur.insertSlot;
              let targetUpIdx = slot > cur.fromUpIdx ? slot - 1 : slot;
              targetUpIdx = Math.max(0, Math.min(Te.length - 1, targetUpIdx));
              if (targetUpIdx !== cur.fromUpIdx) {
                D(cur.fromQueueIdx, b + 1 + targetUpIdx);
              }
            }
          }
        };

        const onUp = () => cleanup(!0);
        const onCancel = () => cleanup(!1);
        const onEsc = (kev) => {
          if (kev.key === "Escape") {
            kev.stopPropagation();
            cleanup(!1);
          }
        };

        window.addEventListener("pointermove", onMove, !0);
        window.addEventListener("pointerup", onUp, !0);
        window.addEventListener("pointercancel", onCancel, !0);
        window.addEventListener("keydown", onEsc, !0);
      },
      [hasFilter, Te.length, b, D, computeInsertSlotFromY, getOwnerScrollEl],
    );

    h.useEffect(
      () => () => {
        if (dragInfoRef.current?.rafId) cancelAnimationFrame(dragInfoRef.current.rafId);
        document.body.style.userSelect = "";
      },
      [],
    );

    return i.jsxs("div", {
      ref: rootRef,
      className: `apple-queue-root${y ? " fullscreen" : ""}${dragState ? " is-reordering" : ""}`,
      children: [
        i.jsxs("div", {
          className: "apple-queue-toolbar",
          children: [
            i.jsxs("div", {
              className: "apple-queue-toolbar-left",
              children: [
                i.jsxs("button", {
                  type: "button",
                  className: `apple-queue-pill${ye ? " active" : ""}`,
                  disabled: pe.length === 0,
                  title:
                    pe.length > 0
                      ? "Afficher / masquer les titres précédents"
                      : "Aucun titre précédent dans cette session",
                  "aria-pressed": ye,
                  onClick: () => w((O) => !O),
                  children: [
                    i.jsx(jf, { size: 14 }),
                    i.jsxs("span", {
                      children: [
                        "Historique",
                        pe.length > 0 ? ` (${pe.length})` : "",
                      ],
                    }),
                  ],
                }),
                i.jsxs("button", {
                  type: "button",
                  className: `apple-queue-pill${S.autoplay ? " active" : ""}`,
                  title: "Lecture automatique de titres similaires à la fin",
                  "aria-pressed": S.autoplay,
                  onClick: () => ee({ autoplay: !S.autoplay }),
                  children: [
                    i.jsx(Tp, { size: 15 }),
                    i.jsx("span", { children: "Auto" }),
                  ],
                }),
                (Te.length > 0 || pe.length > 0) &&
                  i.jsx("button", {
                    type: "button",
                    className: `apple-queue-pill${filterOpen || hasFilter ? " active" : ""}`,
                    title: "Rechercher dans la file d’attente",
                    "aria-pressed": filterOpen,
                    onClick: () => {
                      setFilterOpen((v) => {
                        if (v) setQueueFilter("");
                        return !v;
                      });
                    },
                    children: i.jsx(Pn, { size: 13 }),
                  }),
              ],
            }),
            i.jsxs("div", {
              style: { display: "inline-flex", alignItems: "center", gap: 6 },
              children: [
                Te.length > 1 &&
                  i.jsxs("button", {
                    type: "button",
                    className: `apple-queue-pill shuffle-toggle${m ? " is-on" : ""}`,
                    "aria-pressed": m,
                    title: "Mélanger les titres à suivre",
                    onClick: q,
                    children: [
                      i.jsx(zn, { size: 13 }),
                      i.jsx("span", { children: "Mélanger" }),
                    ],
                  }),
                Te.length > 0 &&
                  i.jsx("button", {
                    type: "button",
                    className: "apple-queue-pill",
                    title: "Vider tous les titres à suivre",
                    onClick: clearUpcomingQueue,
                    children: i.jsx(Uc, { size: 13 }),
                  }),
              ],
            }),
          ],
        }),
        (filterOpen || hasFilter) &&
          i.jsxs("div", {
            className: "pro-queue-filter-bar",
            children: [
              i.jsx(Pn, { size: 13, style: { opacity: 0.65, flexShrink: 0 } }),
              i.jsx("input", {
                type: "text",
                className: "pro-queue-filter-input",
                value: queueFilter,
                autoFocus: !0,
                placeholder: "Filtrer la file par titre ou artiste…",
                onChange: (ev) => setQueueFilter(ev.target.value),
                onKeyDown: (ev) => {
                  if (ev.key === "Escape") {
                    setQueueFilter("");
                    setFilterOpen(!1);
                  }
                },
              }),
              hasFilter &&
                i.jsx("button", {
                  type: "button",
                  className: "apple-queue-icon-btn",
                  title: "Effacer le filtre",
                  onClick: () => setQueueFilter(""),
                  children: i.jsx(ni, { size: 13 }),
                }),
            ],
          }),
        i.jsxs("div", {
          ref: scrollRef,
          className: embedScroll
            ? "apple-queue-scroll"
            : `bc-scroll apple-queue-scroll${y ? " masked" : ""}`,
          style: embedScroll
            ? { paddingBottom: f }
            : { flex: 1, minHeight: 0, paddingBottom: f },
          children: [
            ye &&
              filteredHistory.length > 0 &&
              i.jsxs("div", {
                style: { marginBottom: 18 },
                children: [
                  i.jsxs("div", {
                    className: "apple-queue-section-hdr",
                    children: [
                      i.jsx("span", { children: "Précédemment" }),
                      i.jsx("span", {
                        className: "apple-queue-section-meta",
                        children: filteredHistory.length,
                      }),
                    ],
                  }),
                  filteredHistory.map(({ track: O, queueIdx: H }) =>
                    i.jsxs(
                      "div",
                      {
                        className: `apple-queue-row history-item${c ? " compact" : ""}`,
                        role: "button",
                        tabIndex: 0,
                        onClick: () => U(H),
                        onContextMenu: (ie) => {
                          (ie.preventDefault(),
                            ie.stopPropagation(),
                            openQueueCtxMenu?.({ x: ie.clientX, y: ie.clientY, track: O }));
                        },
                        onKeyDown: (ie) => {
                          (ie.key === "Enter" || ie.key === " ") &&
                            (ie.preventDefault(), U(H));
                        },
                        children: [
                          i.jsxs("div", {
                            className: "apple-queue-thumb",
                            children: [
                              i.jsx("img", {
                                src: vt($t(O.thumbs, 120)),
                                alt: "",
                                loading: "lazy",
                                draggable: !1,
                              }),
                              i.jsx("div", {
                                className: "apple-queue-thumb-play",
                                children: i.jsx(rl, {
                                  size: 14,
                                  fill: "#ffffff",
                                  strokeWidth: 0,
                                }),
                              }),
                            ],
                          }),
                          i.jsxs("div", {
                            className: "apple-queue-meta",
                            children: [
                              i.jsx("div", {
                                className: "apple-queue-title",
                                children: O.title,
                              }),
                              i.jsx("div", {
                                className: "apple-queue-sub",
                                children:
                                  formatArtists(O.artists, "YouTube Music"),
                              }),
                            ],
                          }),
                          i.jsx("div", {
                            className: "apple-queue-right",
                            children: i.jsx("span", {
                              className: "apple-queue-dur",
                              children: O.duration ? Nn(O.duration) : "",
                            }),
                          }),
                        ],
                      },
                      `hist-${O.id}-${H}`,
                    ),
                  ),
                ],
              }),
            C &&
              !hideNp &&
              i.jsxs("div", {
                style: { marginBottom: 16 },
                children: [
                  i.jsx("div", {
                    className: "apple-queue-section-hdr",
                    children: i.jsx("span", { children: "Lecture en cours" }),
                  }),
                  i.jsxs("div", {
                    className: `apple-queue-now-card${c ? " compact" : ""}`,
                    children: [
                      i.jsxs("div", {
                        className: "apple-queue-thumb",
                        children: [
                          i.jsx("img", { src: vt($t(C.thumbs, 120)), alt: "", draggable: !1 }),
                          i.jsx("div", {
                            className: "apple-queue-thumb-eq",
                            children: i.jsxs("div", {
                              className: `eq-bars${B.playing ? "" : " paused"}`,
                              children: [
                                i.jsx("span", {}),
                                i.jsx("span", {}),
                                i.jsx("span", {}),
                              ],
                            }),
                          }),
                        ],
                      }),
                      i.jsxs("div", {
                        className: "apple-queue-meta",
                        children: [
                          i.jsx("div", {
                            className: "apple-queue-title active",
                            children: C.title,
                          }),
                          i.jsx("div", {
                            className: "apple-queue-sub",
                            children:
                              formatArtists(C.artists, "YouTube Music"),
                          }),
                        ],
                      }),
                      i.jsx("div", {
                        className: "apple-queue-dur",
                        style: { opacity: 0.8 },
                        children: C.duration ? Nn(C.duration) : "",
                      }),
                    ],
                  }),
                ],
              }),
            i.jsxs("div", {
              className: "apple-queue-section-hdr",
              children: [
                i.jsx("span", { children: "À suivre" }),
                i.jsxs("span", {
                  style: { display: "inline-flex", alignItems: "center", gap: 6 },
                  children: [
                    Te.length > 0 &&
                      i.jsxs("span", {
                        className: "apple-queue-section-meta",
                        children: [
                          hasFilter ? `${filteredUpcoming.length}/` : "",
                          Te.length,
                          " ",
                          Te.length === 1 ? "titre" : "titres",
                          !hasFilter && I ? ` • ${I}` : "",
                        ],
                      }),
                    Te.length > 8 &&
                      i.jsxs("span", {
                        style: { display: "inline-flex", alignItems: "center", gap: 2 },
                        children: [
                          i.jsx("button", {
                            type: "button",
                            className: "apple-queue-icon-btn",
                            style: { width: 22, height: 22 },
                            title: "Remonter tout en haut",
                            "aria-label": "Remonter tout en haut",
                            onClick: () => scrollQueueEdge(!1),
                            children: i.jsx(ProChevronsUp, { size: 13 }),
                          }),
                          i.jsx("button", {
                            type: "button",
                            className: "apple-queue-icon-btn",
                            style: { width: 22, height: 22 },
                            title: "Descendre tout en bas",
                            "aria-label": "Descendre tout en bas",
                            onClick: () => scrollQueueEdge(!0),
                            children: i.jsx(ProChevronsDown, { size: 13 }),
                          }),
                        ],
                      }),
                  ],
                }),
              ],
            }),
            filteredUpcoming.length === 0
              ? i.jsxs("div", {
                  className: "apple-queue-empty",
                  children: [
                    i.jsx(Ta, { size: 28, style: { opacity: 0.55 } }),
                    i.jsx("div", {
                      style: { fontWeight: 600 },
                      children: hasFilter
                        ? "Aucun résultat dans la file"
                        : C
                          ? "Aucun titre suivant"
                          : "Aucune lecture en cours",
                    }),
                    !hasFilter &&
                      C &&
                      i.jsx("div", {
                        style: { fontSize: 12.5, opacity: 0.68 },
                        children: S.autoplay
                          ? "La lecture automatique continuera avec des titres similaires."
                          : "Activez Auto (∞) ou ajoutez des titres à la file.",
                      }),
                  ],
                })
              : filteredUpcoming.map(({ track: O, upIdx: H, queueIdx: ie }) => {
                  const ve = dragState?.fromUpIdx === H,
                    dropTop = dragState && dragState.insertSlot === H && H !== dragState.fromUpIdx && H !== dragState.fromUpIdx + 1,
                    dropBottom =
                      dragState &&
                      H === Te.length - 1 &&
                      dragState.insertSlot === Te.length &&
                      dragState.fromUpIdx !== Te.length - 1;
                  return i.jsxs(
                    "div",
                    {
                      ref: (el) => {
                        if (el) rowRefs.current.set(H, el);
                        else rowRefs.current.delete(H);
                      },
                      "data-queue-upcoming-idx": H,
                      className: `apple-queue-row${c ? " compact" : ""}${ve ? " dragging" : ""}${dropTop ? " drop-before" : ""}${dropBottom ? " drop-after" : ""}`,
                      role: "button",
                      tabIndex: 0,
                      onPointerDown: (G) => beginQueuePointerSession(G, O, H, ie, !1),
                      onClick: () => {
                        if (performance.now() < suppressClickUntilRef.current) return;
                        U(ie);
                      },
                      onContextMenu: (G) => {
                        (G.preventDefault(),
                          G.stopPropagation(),
                          openQueueCtxMenu?.({
                            x: G.clientX,
                            y: G.clientY,
                            track: O,
                            queueItemIndex: ie,
                          }));
                      },
                      onKeyDown: (G) => {
                        (G.key === "Enter" || G.key === " ") &&
                          (G.preventDefault(), U(ie));
                      },
                      children: [
                        i.jsxs("div", {
                          className: "apple-queue-thumb",
                          children: [
                            i.jsx("img", {
                              src: vt($t(O.thumbs, 120)),
                              alt: "",
                              loading: "lazy",
                              draggable: !1,
                            }),
                            i.jsx("div", {
                              className: "apple-queue-thumb-play",
                              children: i.jsx(rl, {
                                size: 14,
                                fill: "#ffffff",
                                strokeWidth: 0,
                              }),
                            }),
                          ],
                        }),
                        i.jsxs("div", {
                          className: "apple-queue-meta",
                          children: [
                            i.jsx("div", {
                              className: "apple-queue-title",
                              children: O.title,
                            }),
                            i.jsx("div", {
                              className: "apple-queue-sub",
                              children:
                                formatArtists(O.artists, "YouTube Music"),
                            }),
                          ],
                        }),
                        i.jsxs("div", {
                          className: "apple-queue-right",
                          onClick: (G) => G.stopPropagation(),
                          children: [
                            O.duration
                              ? i.jsx("span", {
                                  className: "apple-queue-dur",
                                  children: Nn(O.duration),
                                })
                              : null,
                            i.jsxs("div", {
                              className: "apple-queue-hover-actions",
                              children: [
                                !hasFilter &&
                                  H > 0 &&
                                  i.jsx("button", {
                                    type: "button",
                                    className: "apple-queue-icon-btn",
                                    title: "Tout en haut (Lire ensuite)",
                                    "aria-label": "Tout en haut (Lire ensuite)",
                                    onClick: () => D(ie, b + 1),
                                    children: i.jsx(ProArrowUpToLine, { size: 13 }),
                                  }),
                                !hasFilter &&
                                  H > 0 &&
                                  i.jsx("button", {
                                    type: "button",
                                    className: "apple-queue-icon-btn",
                                    title: "Monter",
                                    "aria-label": "Monter",
                                    onClick: () => D(ie, ie - 1),
                                    children: i.jsx(F1, { size: 13 }),
                                  }),
                                !hasFilter &&
                                  H < Te.length - 1 &&
                                  i.jsx("button", {
                                    type: "button",
                                    className: "apple-queue-icon-btn",
                                    title: "Descendre",
                                    "aria-label": "Descendre",
                                    onClick: () => D(ie, ie + 1),
                                    children: i.jsx(I1, { size: 13 }),
                                  }),
                                !hasFilter &&
                                  H < Te.length - 1 &&
                                  i.jsx("button", {
                                    type: "button",
                                    className: "apple-queue-icon-btn",
                                    title: "Tout en bas",
                                    "aria-label": "Tout en bas",
                                    onClick: () => D(ie, o.length - 1),
                                    children: i.jsx(ProArrowDownToLine, { size: 13 }),
                                  }),
                                i.jsx("button", {
                                  type: "button",
                                  className: "apple-queue-icon-btn danger",
                                  title: "Retirer de la file d’attente",
                                  "aria-label": "Retirer de la file d’attente",
                                  onClick: () => j(ie),
                                  children: i.jsx(Uc, { size: 13 }),
                                }),
                                !hasFilter &&
                                  Te.length > 1 &&
                                  i.jsx("span", {
                                    className: "apple-queue-drag-grip",
                                    title: "Glisser pour réorganiser (auto-scroll haut/bas)",
                                    onPointerDown: (G) => beginQueuePointerSession(G, O, H, ie, !0),
                                    children: i.jsx(pp, { size: 14 }),
                                  }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    },
                    `${O.id}-${ie}`,
                  );
                }),
          ],
        }),
        dragState &&
          typeof document < "u" &&
          createPortal(
            i.jsxs("div", {
              className: "pro-queue-drag-ghost",
              style: {
                transform: `translate3d(${Math.round(dragState.x + 14)}px, ${Math.round(dragState.y - 24)}px, 0)`,
              },
              children: [
                i.jsx("img", {
                  src: vt($t(dragState.track.thumbs, 120)),
                  alt: "",
                  draggable: !1,
                }),
                i.jsxs("div", {
                  style: { minWidth: 0, flex: 1 },
                  children: [
                    i.jsx("div", {
                      style: {
                        fontSize: 13,
                        fontWeight: 700,
                        color: "#fff",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      },
                      children: dragState.track.title,
                    }),
                    i.jsx("div", {
                      style: {
                        fontSize: 11.5,
                        color: "rgba(255,255,255,0.68)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      },
                      children: formatArtists(dragState.track.artists, "YouTube Music"),
                    }),
                  ],
                }),
                i.jsx("span", {
                  className: "pro-queue-drag-badge",
                  children:
                    dragState.insertSlot <= 0
                      ? "Tout en haut"
                      : dragState.insertSlot >= Te.length
                        ? "Tout en bas"
                        : `#${dragState.insertSlot + (dragState.insertSlot > dragState.fromUpIdx ? 0 : 1)}`,
                }),
              ],
            }),
            document.body,
          ),
      ],
    });
  },
  Dv = () => {
    const {
      queueOpen: c,
      setQueueOpen: f,
      currentTrack: y,
      openFullscreenQueue: o,
      settings: drawerSettings,
    } = bt();
    const [showcaseOpen, setShowcaseOpen] = h.useState(() => Wn("drawer_showcase", !0));
    const toggleShowcase = () => {
      setShowcaseOpen((prev) => {
        const next = !prev;
        Ol("drawer_showcase", next);
        return next;
      });
    };
    const showHero = Boolean(showcaseOpen && y);
    const useFaithful = (drawerSettings == null ? void 0 : drawerSettings.faithfulBitChordPlayer) !== !1;
    return c
      ? i.jsxs("aside", {
          className: `queue-drawer apple-queue-drawer${showHero ? " with-showcase" : ""}`,
          "aria-label": "File d’attente",
          children: [
            i.jsxs("div", {
              className: "apple-queue-drawer-head",
              children: [
                i.jsx("div", {
                  children: i.jsx("h3", {
                    style: {
                      fontSize: 19,
                      fontWeight: 700,
                      letterSpacing: "-0.02em",
                    },
                    children: showHero ? "À l’écoute" : "File d’attente",
                  }),
                }),
                i.jsxs("div", {
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  },
                  children: [
                    y &&
                      i.jsx("button", {
                        type: "button",
                        className: "icon-circle-btn",
                        title: showcaseOpen
                          ? "Masquer la pochette & Canvas"
                          : "Afficher la pochette, les infos et le Canvas",
                        "aria-label": "Afficher la pochette et le Spotify Canvas",
                        "aria-pressed": showcaseOpen,
                        onClick: toggleShowcase,
                        style: {
                          width: 28,
                          height: 28,
                          background: showcaseOpen ? "var(--accent)" : void 0,
                          color: showcaseOpen ? "var(--accent-fg, #ffffff)" : void 0,
                        },
                        children: i.jsx(ProPanelRight, { size: 14 }),
                      }),
                    y &&
                      i.jsx("button", {
                        type: "button",
                        className: "icon-circle-btn",
                        title: "Vue Apple Music en plein écran",
                        "aria-label": "Ouvrir la file d’attente en plein écran",
                        onClick: o,
                        style: { width: 28, height: 28 },
                        children: i.jsx(Op, { size: 14 }),
                      }),
                    i.jsx("button", {
                      type: "button",
                      className: "icon-circle-btn",
                      title: "Fermer la file d’attente",
                      "aria-label": "Fermer la file d’attente",
                      onClick: () => f(!1),
                      style: { width: 28, height: 28 },
                      children: i.jsx(ni, { size: 16 }),
                    }),
                  ],
                }),
              ],
            }),
            showHero
              ? i.jsxs("div", {
                  className: "bc-scroll pro-drawer-unified-scroll",
                  children: [
                    useFaithful
                      ? i.jsx(BitChordFaithfulPlayer, {
                          variant: "drawer",
                          active: c,
                        })
                      : i.jsx(RightNowPlayingPanel, {}),
                    i.jsx("div", { className: "pro-drawer-divider" }),
                    i.jsx("div", {
                      className: "pro-drawer-embedded-queue",
                      children: i.jsx(ty, {
                        compact: !0,
                        hideNowPlaying: !0,
                        embeddedScroll: !0,
                        bottomPadding: 96,
                      }),
                    }),
                  ],
                })
              : i.jsx(ty, { compact: !0, bottomPadding: 96 }),
          ],
        })
      : null;
  },
  Uv = ({ active: c = !1 }) =>
    i.jsxs("svg", {
      width: "19",
      height: "19",
      viewBox: "0 0 24 24",
      "aria-hidden": "true",
      children: [
        i.jsx("defs", {
          children: i.jsxs("mask", {
            id: "apple-lyrics-quote-cut",
            children: [
              i.jsx("rect", {
                x: "0",
                y: "0",
                width: "24",
                height: "24",
                fill: "white",
              }),
              i.jsx("path", {
                d: "M9.7 8.4c.78 0 1.38.62 1.38 1.4 0 1.05-.54 1.82-1.56 2.25l-.38-.7c.48-.21.74-.5.77-.88h-.22a1.18 1.18 0 0 1-1.18-1.18c0-.5.47-.89 1.19-.89Zm4.95 0c.78 0 1.38.62 1.38 1.4 0 1.05-.54 1.82-1.56 2.25l-.38-.7c.48-.21.74-.5.77-.88h-.22a1.18 1.18 0 0 1-1.18-1.18c0-.5.47-.89 1.19-.89Z",
                fill: "black",
              }),
            ],
          }),
        }),
        c
          ? i.jsx("path", {
              d: "M6.4 3.5h11.2A3.4 3.4 0 0 1 21 6.9v8.2a3.4 3.4 0 0 1-3.4 3.4H11l-4.25 3.1a.62.62 0 0 1-.98-.5V18.5A3.4 3.4 0 0 1 3 15.1V6.9a3.4 3.4 0 0 1 3.4-3.4Z",
              fill: "currentColor",
              mask: "url(#apple-lyrics-quote-cut)",
            })
          : i.jsxs(i.Fragment, {
              children: [
                i.jsx("path", {
                  d: "M6.4 3.5h11.2A3.4 3.4 0 0 1 21 6.9v8.2a3.4 3.4 0 0 1-3.4 3.4H11l-4.25 3.1a.62.62 0 0 1-.98-.5V18.5A3.4 3.4 0 0 1 3 15.1V6.9a3.4 3.4 0 0 1 3.4-3.4Z",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: "1.85",
                  strokeLinejoin: "round",
                }),
                i.jsx("path", {
                  d: "M9.7 8.4c.78 0 1.38.62 1.38 1.4 0 1.05-.54 1.82-1.56 2.25l-.38-.7c.48-.21.74-.5.77-.88h-.22a1.18 1.18 0 0 1-1.18-1.18c0-.5.47-.89 1.19-.89Zm4.95 0c.78 0 1.38.62 1.38 1.4 0 1.05-.54 1.82-1.56 2.25l-.38-.7c.48-.21.74-.5.77-.88h-.22a1.18 1.18 0 0 1-1.18-1.18c0-.5.47-.89 1.19-.89Z",
                  fill: "currentColor",
                }),
              ],
            }),
      ],
    }),
  qv = () => {
    var Ul;
    const {
        currentTrack: c,
        playback: f,
        repeat: y,
        setRepeat: o,
        togglePlay: b,
        nextTrack: C,
        prevTrack: B,
        shuffleUpcoming: U,
        shuffleOn: D,
        likedIds: j,
        toggleLike: q,
        npOpen: m,
        setNpOpen: S,
        npTab: ee,
        setNpTab: ye,
        settings: w,
        updateSettings: _,
        accentColor: ue,
        lyricsSources: se,
        selectedLyricsIdx: P,
        setSelectedLyricsIdx: pe,
        startRadio: Te,
        setPlaylistModalTracks: de,
        openTarget: I,
        visualizerMode: proVisMode,
        setEqOpen: setProEqOpen,
        getPlaybackTimeSec,
        seekPlayback,
        setPlaybackVolume,
        togglePlaybackMute,
        isRemoteMirror,
      } = bt(),
      O = ti(w.presetId),
      H = O.id === "apple-music",
      faithfulPlayer = w.faithfulBitChordPlayer !== !1,
      [ie, ve] = h.useState(() =>
        typeof window < "u" ? window.innerWidth < 860 : !1,
      ),
      [te, Ce] = h.useState(null),
      [G, oe] = h.useState(!1),
      [L, X] = h.useState(f.position),
      [ce, Se] = h.useState(!1),
      [fsStaticCover, setFsStaticCover] = h.useState(!1),
      [fsMotion, setFsMotion] = h.useState(null),
      [fsMotionReady, setFsMotionReady] = h.useState(!1),
      [fsFaithfulCanvas, setFsFaithfulCanvas] = h.useState(!1),
      [fsCanvasVisual, setFsCanvasVisual] = h.useState(null),
      [isOsFullscreen, setIsOsFullscreen] = h.useState(() =>
        typeof document < "u"
          ? Boolean(document.fullscreenElement || document.webkitFullscreenElement)
          : !1,
      ),
      fsCanvas = useSpotifyCanvas(c, {
        surface: "fullscreen",
        active: Boolean(m && c && !faithfulPlayer),
      }),
      fsVideo = useTrackVideo(c, {
        active: Boolean(m && c && !faithfulPlayer && !isRemoteMirror),
        autoPlayVideos: w.preferSongOverVideo === !1 && w.autoPlayVideos !== !1,
      }),
      Ee = h.useRef(null),
      De = h.useRef(null),
      He = h.useRef(null);
    (h.useEffect(() => {
      const onFs = () =>
        setIsOsFullscreen(
          Boolean(document.fullscreenElement || document.webkitFullscreenElement),
        );
      return (
        document.addEventListener("fullscreenchange", onFs),
        document.addEventListener("webkitfullscreenchange", onFs),
        () => {
          (document.removeEventListener("fullscreenchange", onFs),
            document.removeEventListener("webkitfullscreenchange", onFs));
        }
      );
    }, []),
      h.useEffect(() => {
        (setFsStaticCover(!1), setFsMotion(null), setFsMotionReady(!1), setFsCanvasVisual(null));
      }, [c == null ? void 0 : c.id]),
      h.useEffect(() => {
        if (!m || faithfulPlayer || w.appleMotionArtwork === !1 || !c?.title) {
          setFsMotion(null);
          return;
        }
        let cancelled = !1;
        const qs = new URLSearchParams({
          title: c.title || "",
          artist: formatArtists(c.artists),
          album: c.album?.name || "",
        });
        fetch(`/api/apple-motion?${qs.toString()}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!cancelled) {
              setFsMotion(data?.found && data?.url ? data : null);
            }
          })
          .catch(() => {
            if (!cancelled) setFsMotion(null);
          });
        return () => {
          cancelled = !0;
        };
      }, [m, faithfulPlayer, w.appleMotionArtwork, c?.id, c?.title, c?.album?.name]),
      h.useEffect(() => {
        const he = () => ve(window.innerWidth < 860);
        return (
          window.addEventListener("resize", he),
          () => window.removeEventListener("resize", he)
        );
      }, []),
      h.useEffect(() => {
        if (!m) {
          Se(!1);
          return;
        }
        X(getPlaybackTimeSec());
        if (!f.playing || faithfulPlayer) return;
        const tid = window.setInterval(() => {
          if (typeof document < "u" && document.hidden) return;
          X(getPlaybackTimeSec());
        }, 250);
        return () => window.clearInterval(tid);
      }, [m, f.playing, f.position, faithfulPlayer, getPlaybackTimeSec]),
      h.useEffect(() => {
        if (!ce) return;
        const he = (xe) => {
          He.current && !He.current.contains(xe.target) && Se(!1);
        };
        return (
          window.addEventListener("mousedown", he),
          () => window.removeEventListener("mousedown", he)
        );
      }, [ce]));
    const le = se[P],
      p = se.length === 0,
      A = ee,
      ne = ie || (!faithfulPlayer && O.cover.layout === "lyrics_only"),
      fe = ne && A !== "art",
      Q =
        !ie &&
        O.cover.layout === "lyrics_only" &&
        O.background.mode === "cover_fullbleed",
      re = c ? $t(c.thumbs, 720) : "",
      ae = f.duration || (c == null ? void 0 : c.duration) || 0,
      Y = te !== null ? te : ae > 0 ? Math.max(0, Math.min(1, L / ae)) : 0,
      be = ae > 0 ? Y * ae : L,
      Xe = Math.max(0, ae - be),
      pl = (he, xe) => {
        const we = Ee.current;
        if (!we || ae <= 0) return;
        const yt = we.getBoundingClientRect(),
          Tt = Math.max(0, Math.min(1, (he - yt.left) / Math.max(1, yt.width)));
        xe ? (Ce(null), seekPlayback(Tt * ae)) : Ce(Tt);
      };
    h.useEffect(() => {
      if (te === null) return;
      const he = (we) => pl(we.clientX, !1),
        xe = (we) => pl(we.clientX, !0);
      return (
        window.addEventListener("pointermove", he),
        window.addEventListener("pointerup", xe),
        () => {
          (window.removeEventListener("pointermove", he),
            window.removeEventListener("pointerup", xe));
        }
      );
    });
    const Dt = (he) => {
        const xe = De.current;
        if (!xe) return;
        const we = xe.getBoundingClientRect(),
          yt = Math.max(0, Math.min(1, (he - we.left) / Math.max(1, we.width)));
        setPlaybackVolume(yt);
      },
      jt = f.muted ? 0 : Math.max(0, Math.min(1, f.volume)),
      mt = f.muted || f.volume <= 0.01 ? J0 : f.volume < 0.5 ? K0 : I0,
      Ge = c ? j.has(c.id) : !1,
      kt = O.cover.shape === "record",
      Et = O.cover.shape === "circle" || kt,
      showFsCanvas = Boolean(!fsVideo.isVideoMode && fsCanvas.hasCanvas && fsCanvas.mediaUrl && !fsStaticCover),
      showFsMotion = Boolean(!fsVideo.isVideoMode && !showFsCanvas && w.appleMotionArtwork !== !1 && fsMotion?.url),
      canvasBgActive = Boolean(
        faithfulPlayer && (fsFaithfulCanvas || Boolean(fsCanvasVisual?.dataUrl)),
      ),
      Lt = () => {
        var he;
        return (
          ce &&
          c &&
          i.jsxs("div", {
            ref: He,
            className: "ctx-menu",
            style: {
              position: "absolute",
              right: 0,
              bottom: fe ? void 0 : 42,
              top: fe ? 42 : void 0,
              width: 260,
              zIndex: 40,
            },
            children: [
              (fsVideo.hasVideo || fsVideo.isVideoMode) &&
                !isRemoteMirror &&
                i.jsxs(i.Fragment, {
                  children: [
                    i.jsxs("button", {
                      type: "button",
                      className: "ctx-item",
                      style: {
                        justifyContent: "space-between",
                        color: fsVideo.isVideoMode ? "var(--accent)" : void 0,
                        fontWeight: fsVideo.isVideoMode ? 600 : 400,
                      },
                      onClick: () => {
                        fsVideo.toggleVideoMode();
                        Se(!1);
                      },
                      children: [
                        i.jsxs("span", {
                          style: { display: "inline-flex", alignItems: "center", gap: 10 },
                          children: [
                            i.jsx(ProFilm, { size: 15 }),
                            fsVideo.isVideoMode ? "Passer à l’audio" : "Passer à la vidéo",
                          ],
                        }),
                      ],
                    }),
                    i.jsx("div", { className: "ctx-sep" }),
                  ],
                }),
              se.length > 0 &&
                i.jsxs(i.Fragment, {
                  children: [
                    i.jsx("div", {
                      style: {
                        padding: "6px 10px 4px",
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.07em",
                        color: "var(--text-faint)",
                      },
                      children: "Source des paroles",
                    }),
                    se.map((xe, we) =>
                      i.jsxs(
                        "button",
                        {
                          type: "button",
                          className: "ctx-item",
                          style: {
                            justifyContent: "space-between",
                            color: we === P ? "var(--accent)" : void 0,
                            fontWeight: we === P ? 600 : 400,
                          },
                          onClick: () => {
                            (pe(we), ye("lyrics"), Se(!1));
                          },
                          children: [
                            i.jsx("span", { children: xe.provider }),
                            i.jsx("span", {
                              style: { fontSize: 11, opacity: 0.72 },
                              children:
                                xe.sync === "word" || xe.sync === "syllable"
                                  ? "Mot à mot"
                                  : xe.sync === "line"
                                    ? "Ligne"
                                    : "Texte",
                            }),
                          ],
                        },
                        `${xe.providerKey}-${we}`,
                      ),
                    ),
                    i.jsx("div", { className: "ctx-sep" }),
                  ],
                }),
              i.jsxs("div", {
                style: {
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "4px 10px",
                  fontSize: 12.5,
                  color: "var(--text-dim)",
                },
                children: [
                  i.jsx("span", { children: "Décalage" }),
                  i.jsxs("div", {
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    },
                    children: [
                      i.jsx("button", {
                        type: "button",
                        className: "icon-circle-btn",
                        title: "-100ms",
                        onClick: () =>
                          _({
                            lyricsOffsetMs: Math.max(
                              -2e3,
                              w.lyricsOffsetMs - 100,
                            ),
                          }),
                        children: i.jsx(Hp, { size: 13 }),
                      }),
                      i.jsxs("span", {
                        style: {
                          minWidth: 46,
                          textAlign: "center",
                          fontVariantNumeric: "tabular-nums",
                        },
                        children: [
                          w.lyricsOffsetMs > 0
                            ? `+${w.lyricsOffsetMs}`
                            : w.lyricsOffsetMs,
                          "ms",
                        ],
                      }),
                      i.jsx("button", {
                        type: "button",
                        className: "icon-circle-btn",
                        title: "+100ms",
                        onClick: () =>
                          _({
                            lyricsOffsetMs: Math.min(
                              2e3,
                              w.lyricsOffsetMs + 100,
                            ),
                          }),
                        children: i.jsx(Rc, { size: 13 }),
                      }),
                      w.lyricsOffsetMs !== 0 &&
                        i.jsx("button", {
                          type: "button",
                          className: "icon-circle-btn",
                          title: "Réinitialiser le décalage",
                          onClick: () => _({ lyricsOffsetMs: 0 }),
                          children: i.jsx(Pp, { size: 12 }),
                        }),
                    ],
                  }),
                ],
              }),
              i.jsx("div", { className: "ctx-sep" }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (Te(c), Se(!1));
                },
                children: [i.jsx(Oc, { size: 15 }), "Démarrer la radio"],
              }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (de([c]), Se(!1));
                },
                children: [i.jsx(Tf, { size: 15 }), "Ajouter à une playlist"],
              }),
              c.artists.find((xe) => xe.id) &&
                i.jsxs("button", {
                  type: "button",
                  className: "ctx-item",
                  onClick: () => {
                    const xe = c.artists.find((we) => we.id);
                    (xe != null && xe.id && I({ kind: "artist", id: xe.id }),
                      Se(!1));
                  },
                  children: [i.jsx(ei, { size: 15 }), "Voir l’artiste"],
                }),
              ((he = c.album) == null ? void 0 : he.id) &&
                i.jsxs("button", {
                  type: "button",
                  className: "ctx-item",
                  onClick: () => {
                    (I({ kind: "album", id: c.album.id }), Se(!1));
                  },
                  children: [i.jsx(df, { size: 15 }), "Voir l’album"],
                }),
              i.jsxs("button", {
                type: "button",
                className: "ctx-item",
                onClick: () => {
                  (window.open(
                    `https://music.youtube.com/watch?v=${encodeURIComponent(c.id)}`,
                    "_blank",
                    "noopener",
                  ),
                    Se(!1));
                },
                children: [i.jsx(eu, { size: 15 }), "Ouvrir sur YouTube Music"],
              }),
            ],
          })
        );
      },
      Ht = () => {
        o((he) => (he === "off" ? "all" : he === "all" ? "one" : "off"));
      };
    return i.jsxs("section", {
      className: `np-overlay${m && c ? " open" : ""}${H ? " apple-music-np" : ""}${faithfulPlayer ? " faithful-bitchord-np" : ""}${O.cover.layout === "cover_hero" ? " layout-cover-hero" : ""}${A === "art" ? " tab-art" : ""}`,
      "aria-hidden": !m || !c,
      "aria-label": "En cours de lecture",
      children: [
        i.jsx("div", {
          className: "np-bg",
          children:
            m &&
            c &&
            i.jsx(ey, {
              artUrl:
                canvasBgActive && fsCanvasVisual?.dataUrl
                  ? fsCanvasVisual.dataUrl
                  : re,
              mode: O.background.mode === "solid" ? "solid" : "accent_gradient",
              accentColor:
                canvasBgActive && fsCanvasVisual?.accentColor
                  ? fsCanvasVisual.accentColor
                  : ue,
              solidColor: O.background.solid,
              intensity: canvasBgActive
                ? Math.min(O.background.intensity, 0.28)
                : O.background.intensity,
              saturation: canvasBgActive
                ? Math.min(O.background.saturation, 1.12)
                : O.background.saturation,
              speed: canvasBgActive
                ? O.background.speed * 0.45
                : O.background.speed,
              scale: O.background.scale,
              dim: canvasBgActive
                ? Math.min(O.background.npDim, 0.72)
                : O.background.npDim,
              reactive: O.background.reactive,
              scrim: O.background.scrim,
              animated: w.animBg,
              reactiveEnabled: w.reactiveBg,
              playing: f.playing,
              leftSplitCover: Q,
              softBlur: canvasBgActive,
            }),
        }),
        i.jsxs("div", {
          className: "np-chrome",
          children: [
            fe &&
              i.jsx("header", {
                className: "np-header",
                style: { justifyContent: "flex-end" },
                children: i.jsxs("div", {
                  style: { position: "relative" },
                  children: [
                    i.jsx("button", {
                      type: "button",
                      className: "circle-action-btn",
                      style: {
                        width: 34,
                        height: 34,
                        background: "rgba(255,255,255,0.12)",
                        color: "#fff",
                      },
                      title: "Options du titre et des paroles",
                      "aria-label": "Options du titre",
                      onClick: () => Se((he) => !he),
                      children: i.jsx(hf, { size: 18 }),
                    }),
                    Lt(),
                  ],
                }),
              }),
            c &&
              i.jsxs("div", {
                className: "np-body",
                style: {
                  flexDirection:
                    O.cover.side === "right" ? "row-reverse" : "row",
                },
                children: [
                  !fe &&
                    (faithfulPlayer
                      ? i.jsx("div", {
                          className: `np-cover-col bfp-np-cover-col${fsFaithfulCanvas ? " has-fs-canvas" : ""}`,
                          children: i.jsx(BitChordFaithfulPlayer, {
                            variant: "fullscreen",
                            compactSide: A !== "art",
                            active: m,
                            npTab: A,
                            setNpTab: ye,
                            onHasCanvasChange: setFsFaithfulCanvas,
                            onCanvasVisualChange: setFsCanvasVisual,
                          }),
                        })
                      : i.jsxs("div", {
                          className: "np-cover-col",
                      children: [
                        i.jsxs("div", {
                          className: "np-art-stage",
                            children: [
                              m &&
                                proVisMode === "ring" &&
                                i.jsx("div", {
                                  className: "pro-ring-vis-canvas",
                                  children: i.jsx(AudioVisualizer, {
                                    mode: "ring",
                                    accentColor: ue,
                                    playing: f.playing,
                                  }),
                                }),
                              i.jsxs("div", {
                                className: `np-art-frame${kt && !showFsCanvas && !showFsMotion ? ` np-vinyl-spin${f.playing ? "" : " paused"}` : ""}`,
                                style: {
                                  position: "relative",
                                  zIndex: 1,
                                  borderRadius:
                                    Et && !showFsCanvas && !showFsMotion
                                      ? "50%"
                                      : `${O.cover.radius}px`,
                                  "--spin-dur": `${O.cover.spinSecs}s`,
                                  boxShadow: [
                                    O.cover.shadow > 0
                                      ? `0 24px 64px rgba(0, 0, 0, ${(O.cover.shadow * 0.88).toFixed(2)})`
                                      : "",
                                    O.cover.glow > 0
                                      ? `0 16px 80px color-mix(in srgb, ${ue} ${Math.round(O.cover.glow * 70)}%, transparent)`
                                      : "",
                                  ]
                                    .filter(Boolean)
                                    .join(", "),
                                },
                                children: [
                                  i.jsx("img", { src: vt(re), alt: c.title }),
                                  fsVideo.isVideoMode &&
                                    fsVideo.hasVideo &&
                                    i.jsx(MusicVideoStage, {
                                      videoId: fsVideo.videoId,
                                      qualities: fsVideo.qualities,
                                      defaultQuality: w.defaultVideoQuality || "auto",
                                      playing: f.playing,
                                      visible: Boolean(m && fsVideo.isVideoMode),
                                      track: c,
                                      currentTime: L,
                                      duration: f.duration || c?.duration || 0,
                                      onTogglePlay: b,
                                      onPrev: B,
                                      onNext: C,
                                      onSeek: (sec) => seekPlayback(sec),
                                      onError: () => {
                                        fsVideo.exitVideoMode?.();
                                      },
                                    }),
                                  showFsCanvas &&
                                    i.jsx(SpotifyCanvasVideo, {
                                      mediaUrl: fsCanvas.mediaUrl,
                                      playing: f.playing,
                                      visible: Boolean(m && showFsCanvas),
                                    }),
                                  showFsMotion &&
                                    i.jsx(AppleMotionVideo, {
                                      url: fsMotion.url,
                                      fallbackUrl: fsMotion.fallbackUrl,
                                      playing: f.playing,
                                      className: "bfp-apple-motion-cover",
                                      onReady: () => setFsMotionReady(!0),
                                    }),
                                  kt &&
                                    !showFsCanvas &&
                                    !showFsMotion &&
                                    i.jsxs("svg", {
                                      viewBox: "0 0 100 100",
                                      style: {
                                        position: "absolute",
                                        inset: 0,
                                        width: "100%",
                                        height: "100%",
                                        pointerEvents: "none",
                                      },
                                      children: [
                                        [22, 28, 34, 40, 46].map((he) =>
                                          i.jsx(
                                            "circle",
                                            {
                                              cx: "50",
                                              cy: "50",
                                              r: he,
                                              fill: "none",
                                              stroke: "rgba(0,0,0,0.22)",
                                              strokeWidth: "0.6",
                                            },
                                            he,
                                          ),
                                        ),
                                        i.jsx("circle", {
                                          cx: "50",
                                          cy: "50",
                                          r: "8.5",
                                          fill: "rgba(0,0,0,0.42)",
                                        }),
                                        i.jsx("circle", {
                                          cx: "50",
                                          cy: "50",
                                          r: "2.5",
                                          fill: "#0b0a0e",
                                        }),
                                      ],
                                    }),
                                ],
                              }),
                              fsCanvas.hasCanvas &&
                                i.jsxs("button", {
                                  type: "button",
                                  className: "pro-canvas-badge",
                                  title: fsStaticCover
                                    ? "Passer au Spotify Canvas"
                                    : fsMotion?.url && w.appleMotionArtwork !== !1
                                      ? "Passer à la pochette animée"
                                      : "Passer à la pochette",
                                  onClick: () => setFsStaticCover((v) => !v),
                                  children: [
                                    i.jsx(ProFilm, { size: 12 }),
                                    i.jsx("span", {
                                      children: fsStaticCover
                                        ? fsMotionReady
                                          ? "Pochette animée"
                                          : "Pochette"
                                        : "Canvas",
                                    }),
                                  ],
                                }),
                            ],
                          }),
                          i.jsxs("div", {
                            className: "np-info-wrap",
                          children: [
                            i.jsxs("div", {
                              className: "np-info-head",
                              children: [
                                i.jsxs("div", {
                                  style: { minWidth: 0, flex: 1 },
                                  children: [
                                    i.jsx("div", {
                                      className: "np-title",
                                      title: c.title,
                                      children: c.title,
                                    }),
                                    i.jsxs("div", {
                                      className: "np-sub",
                                      children: [
                                        i.jsx(li, {
                                          artists: c.artists,
                                          fallback: "YouTube Music",
                                        }),
                                        ((Ul = c.album) == null
                                          ? void 0
                                          : Ul.name) &&
                                          i.jsxs(i.Fragment, {
                                            children: [
                                              i.jsx("span", {
                                                children: " — ",
                                              }),
                                              c.album.id
                                                ? i.jsx("span", {
                                                    className: "inline-link",
                                                    onClick: () =>
                                                      I({
                                                        kind: "album",
                                                        id: c.album.id,
                                                      }),
                                                    children: c.album.name,
                                                  })
                                                : i.jsx("span", {
                                                    children: c.album.name,
                                                  }),
                                            ],
                                          }),
                                      ],
                                    }),
                                  ],
                                }),
                                i.jsxs("div", {
                                  style: {
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 8,
                                    flexShrink: 0,
                                    position: "relative",
                                  },
                                  children: [
                                    i.jsx("button", {
                                      type: "button",
                                      className: "circle-action-btn",
                                      style: {
                                        width: 30,
                                        height: 30,
                                        background: H
                                          ? "rgba(255,255,255,0.14)"
                                          : "rgba(255,255,255,0.1)",
                                        color: Ge
                                          ? H
                                            ? "#ffffff"
                                            : ue
                                          : "rgba(255,255,255,0.88)",
                                      },
                                      title: Ge
                                        ? "Retirer des Titres aimés"
                                        : "Ajouter aux Titres aimés",
                                      "aria-label": Ge
                                        ? "Retirer des favoris"
                                        : "Aimer ce titre",
                                      onClick: () => q(c),
                                      children: i.jsx(Dc, {
                                        size: 15,
                                        fill: Ge
                                          ? H
                                            ? "#ffffff"
                                            : ue
                                          : "none",
                                        strokeWidth: 2,
                                      }),
                                    }),
                                    i.jsx("button", {
                                      type: "button",
                                      className: "circle-action-btn",
                                      style: {
                                        width: 30,
                                        height: 30,
                                        background: H
                                          ? "rgba(255,255,255,0.14)"
                                          : "rgba(255,255,255,0.1)",
                                        color: "#ffffff",
                                      },
                                      title: "Options et synchro des paroles",
                                      "aria-label": "Options du titre",
                                      onClick: () => Se((he) => !he),
                                      children: i.jsx(hf, { size: 16 }),
                                    }),
                                    Lt(),
                                  ],
                                }),
                              ],
                            }),
                            i.jsxs("div", {
                              style: { marginTop: H ? 15 : 18 },
                              children: [
                                i.jsx("div", {
                                  ref: Ee,
                                  role: "slider",
                                  "aria-label": "Progression",
                                  "aria-valuemin": 0,
                                  "aria-valuemax": Math.round(ae),
                                  "aria-valuenow": Math.round(be),
                                  onPointerEnter: () => oe(!0),
                                  onPointerLeave: () => oe(!1),
                                  onPointerDown: (he) => pl(he.clientX, !1),
                                  className: "np-seek-hit",
                                  style: {
                                    cursor: ae > 0 ? "pointer" : "default",
                                  },
                                  children: i.jsxs("div", {
                                    className: "np-seek-track",
                                    style: {
                                      height:
                                        G || te !== null ? (H ? 6 : 8) : 4,
                                    },
                                    children: [
                                      i.jsx("div", {
                                        className: "np-seek-fill",
                                        style: {
                                          width: `${(Y * 100).toFixed(2)}%`,
                                          background: H
                                            ? "rgba(255,255,255,0.9)"
                                            : G || te !== null
                                              ? "rgba(255,255,255,0.94)"
                                              : "rgba(255,255,255,0.68)",
                                        },
                                      }),
                                      H &&
                                        i.jsx("div", {
                                          className: `np-seek-thumb${G || te !== null ? " active" : ""}`,
                                          style: {
                                            left: `${(Y * 100).toFixed(2)}%`,
                                          },
                                        }),
                                    ],
                                  }),
                                }),
                                i.jsxs("div", {
                                  style: {
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    marginTop: 3,
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: "rgba(255,255,255,0.58)",
                                    fontVariantNumeric: "tabular-nums",
                                  },
                                  children: [
                                    i.jsx("span", { children: Nn(be) }),
                                    !H &&
                                      i.jsxs("span", {
                                        style: {
                                          fontSize: 10.5,
                                          letterSpacing: "0.03em",
                                          opacity: 0.72,
                                        },
                                        children: [
                                          f.backend === "direct"
                                            ? "Audio YT Music"
                                            : "Flux YT Music",
                                          !p && le ? ` • ${le.provider}` : "",
                                        ],
                                      }),
                                    i.jsxs("span", { children: ["-", Nn(Xe)] }),
                                  ],
                                }),
                              ],
                            }),
                            i.jsxs("div", {
                              style: {
                                width: "min(100%, 305px)",
                                margin: H ? "14px auto 0" : "18px auto 0",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                              },
                              children: [
                                i.jsx("button", {
                                  type: "button",
                                  className: `bar-btn shuffle-toggle${D ? " is-on" : ""}`,
                                  "aria-pressed": D,
                                  style: { width: 34, height: 34 },
                                  title: "Lecture aléatoire",
                                  onClick: U,
                                  children: i.jsx(zn, { size: 18 }),
                                }),
                                i.jsx("button", {
                                  type: "button",
                                  className: "bar-btn",
                                  style: {
                                    width: 46,
                                    height: 46,
                                    color: "#ffffff",
                                  },
                                  title: "Précédent",
                                  onClick: B,
                                  children: i.jsx(Q0, {
                                    size: 27,
                                    fill: "currentColor",
                                    strokeWidth: 1.6,
                                  }),
                                }),
                                i.jsx("button", {
                                  type: "button",
                                  className: "bar-btn",
                                  style: {
                                    width: 54,
                                    height: 54,
                                    color: "#ffffff",
                                  },
                                  title: f.playing ? "Pause" : "Lecture",
                                  onClick: b,
                                  children: f.buffering
                                    ? i.jsx(al, {
                                        size: 32,
                                        style: {
                                          animation:
                                            "bcSpin 0.9s linear infinite",
                                        },
                                      })
                                    : f.playing
                                      ? i.jsx(_c, {
                                          size: 36,
                                          fill: "currentColor",
                                          strokeWidth: 0,
                                        })
                                      : i.jsx(rl, {
                                          size: 36,
                                          fill: "currentColor",
                                          strokeWidth: 0,
                                          style: { marginLeft: 3 },
                                        }),
                                }),
                                i.jsx("button", {
                                  type: "button",
                                  className: "bar-btn",
                                  style: {
                                    width: 46,
                                    height: 46,
                                    color: "#ffffff",
                                  },
                                  title: "Suivant",
                                  onClick: C,
                                  children: i.jsx($0, {
                                    size: 27,
                                    fill: "currentColor",
                                    strokeWidth: 1.6,
                                  }),
                                }),
                                i.jsx("button", {
                                  type: "button",
                                  className: "bar-btn",
                                  style: {
                                    width: 34,
                                    height: 34,
                                    color:
                                      y !== "off"
                                        ? H
                                          ? "#ffffff"
                                          : ue
                                        : "rgba(255,255,255,0.68)",
                                  },
                                  title: "Répéter",
                                  onClick: Ht,
                                  children:
                                    y === "one"
                                      ? i.jsx(V0, { size: 18 })
                                      : i.jsx(X0, { size: 18 }),
                                }),
                              ],
                            }),
                            H &&
                              i.jsxs("div", {
                                className: "np-volume-row",
                                onWheel: (he) => {
                                  he.preventDefault();
                                  const xe = he.deltaY < 0 ? 0.05 : -0.05;
                                  setPlaybackVolume(f.volume + xe);
                                },
                                children: [
                                  i.jsx("button", {
                                    type: "button",
                                    className: "np-vol-icon-btn",
                                    title: f.muted
                                      ? "Réactiver le son (M)"
                                      : "Couper le son (M)",
                                    "aria-label": f.muted
                                      ? "Réactiver le son"
                                      : "Couper le son",
                                    onClick: togglePlaybackMute,
                                    children: i.jsx(mt, { size: 15 }),
                                  }),
                                  i.jsx("div", {
                                    ref: De,
                                    className: "np-vol-hit",
                                    role: "slider",
                                    "aria-label": "Volume",
                                    "aria-valuemin": 0,
                                    "aria-valuemax": 100,
                                    "aria-valuenow": Math.round(jt * 100),
                                    onPointerDown: (he) => {
                                      Dt(he.clientX);
                                      const xe = (yt) => Dt(yt.clientX),
                                        we = () => {
                                          (window.removeEventListener(
                                            "pointermove",
                                            xe,
                                          ),
                                            window.removeEventListener(
                                              "pointerup",
                                              we,
                                            ));
                                        };
                                      (window.addEventListener(
                                        "pointermove",
                                        xe,
                                      ),
                                        window.addEventListener(
                                          "pointerup",
                                          we,
                                        ));
                                    },
                                    children: i.jsxs("div", {
                                      className: "np-vol-track",
                                      children: [
                                        i.jsx("div", {
                                          className: "np-vol-fill",
                                          style: {
                                            width: `${(jt * 100).toFixed(2)}%`,
                                          },
                                        }),
                                        i.jsx("div", {
                                          className: "np-vol-thumb",
                                          style: {
                                            left: `${(jt * 100).toFixed(2)}%`,
                                          },
                                        }),
                                      ],
                                    }),
                                  }),
                                ],
                              }),
                            m &&
                              proVisMode &&
                              proVisMode !== "off" &&
                              proVisMode !== "ring" &&
                              i.jsx("div", {
                                className: "pro-np-vis-wrap",
                                children: i.jsx(AudioVisualizer, {
                                  mode: proVisMode,
                                  accentColor: ue,
                                  playing: f.playing,
                                  height: 40,
                                }),
                              }),
                          ],
                        }),
                      ],
                    })),
                  A !== "art" &&
                    i.jsx("div", {
                      className: `np-panel-col${A === "upnext" ? " is-queue-tab" : ""}`,
                      children:
                        A === "lyrics"
                          ? i.jsx(Rv, {
                              centeredOverride: ne && !Q ? !0 : void 0,
                            })
                          : i.jsxs("div", {
                              className: "apple-np-queue-panel",
                              children: [
                                i.jsx("div", {
                                  className: "apple-np-queue-head",
                                  children: i.jsx("h3", {
                                    className: "apple-np-queue-title",
                                    children: "File d’attente",
                                  }),
                                }),
                                i.jsx(ty, {
                                  fullscreen: !0,
                                  bottomPadding: 64,
                                }),
                              ],
                            }),
                    }),
                ],
              }),
            i.jsxs("div", {
              className: "np-corner-toggles",
              children: [
                i.jsx("button", {
                  type: "button",
                  className: `np-corner-btn${A === "lyrics" ? " active" : ""}`,
                  title: "Paroles (L)",
                  "aria-label": "Paroles",
                  onClick: () => ye(A === "lyrics" ? "art" : "lyrics"),
                  children: H
                    ? i.jsx(Uv, { active: A === "lyrics" })
                    : i.jsx(G0, { size: 17 }),
                }),
                i.jsx(LyricsEnhancements, { source: le }),
                faithfulPlayer &&
                  i.jsx("button", {
                    type: "button",
                    className: "np-corner-btn",
                    title: "Égaliseur & Audio Pro (E)",
                    "aria-label": "Égaliseur & Audio Pro",
                    onClick: () => setProEqOpen?.(!0),
                    children: i.jsx(ProSliders, { size: 17 }),
                  }),
                i.jsx("button", {
                  type: "button",
                  className: `np-corner-btn${A === "upnext" ? " active" : ""}`,
                  title: "À suivre (Q)",
                  "aria-label": "À suivre",
                  onClick: () => ye(A === "upnext" ? "art" : "upnext"),
                  children: i.jsx(Ta, { size: 18 }),
                }),
                i.jsx("button", {
                  type: "button",
                  className: "np-corner-btn",
                  title: "Quitter le plein écran (Échap)",
                  "aria-label": "Quitter le plein écran",
                  onClick: () => {
                    const fsEl =
                      document.fullscreenElement || document.webkitFullscreenElement;
                    if (fsEl) {
                      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
                      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
                    }
                    S(!1);
                  },
                  children: i.jsx(ProMinimize2, { size: 16 }),
                }),
              ],
            }),
          ],
        }),
      ],
    });
  },
  Lv = () => {
    var fe;
    const {
        currentTrack: c,
        playback: f,
        repeat: y,
        setRepeat: o,
        togglePlay: b,
        nextTrack: C,
        prevTrack: B,
        shuffleUpcoming: U,
        shuffleOn: D,
        likedIds: j,
        toggleLike: q,
        npOpen: m,
        setNpOpen: S,
        npTab: ee,
        openLyricsView: ye,
        queueOpen: w,
        setQueueOpen: _,
        settings: ue,
        accentColor: proAccent,
        eqOpen: proEqOpen,
        setEqOpen: setProEqOpen,
        pipOpen: proPipOpen,
        setPipOpen: setProPipOpen,
        offlineIds: proOfflineIds,
        downloadTrackOffline: proDownloadTrackOffline,
        getPlaybackTimeSec,
        seekPlayback,
        setPlaybackVolume,
        togglePlaybackMute,
        isRemoteMirror,
        connectRemoteState,
        openTarget: lvOpenTarget,
        apiFetch: lvApiFetch,
        showToast: lvShowToast,
      } = bt(),
      P =
        ti(ue.presetId).chrome.playerBar === "docked" &&
        !(ue.presetId === "spotify-noir" && ue.spotifyModernPlayer === !0),
      [pe, Te] = h.useState(!1),
      [de, I] = h.useState(null),
      [O, H] = h.useState(!1),
      [ie, ve] = h.useState(f.position),
      te = h.useRef(null),
      Ce = h.useRef(null),
      G = h.useRef(null);
    h.useEffect(() => {
      const syncPos = () => {
        if (typeof document < "u" && document.hidden) return;
        ve(getPlaybackTimeSec());
      };
      syncPos();
      if (!f.playing) return;
      const Q = window.setInterval(syncPos, 250);
      document.addEventListener("visibilitychange", syncPos);
      return () => {
        window.clearInterval(Q);
        document.removeEventListener("visibilitychange", syncPos);
      };
    }, [f.playing, f.position, getPlaybackTimeSec]);
    const oe = f.duration || (c == null ? void 0 : c.duration) || 0,
      L = de !== null ? de : oe > 0 ? Math.max(0, Math.min(1, ie / oe)) : 0,
      X = oe > 0 ? L * oe : ie,
      ce = Math.max(0, oe - X),
      Se = (Q, re) => {
        const ae = te.current;
        if (!ae || oe <= 0) return;
        const Y = ae.getBoundingClientRect(),
          be = Math.max(0, Math.min(1, (Q - Y.left) / Math.max(1, Y.width)));
        re ? (I(null), seekPlayback(be * oe)) : I(be);
      };
    h.useEffect(() => {
      if (de === null) return;
      const Q = (ae) => Se(ae.clientX, !1),
        re = (ae) => Se(ae.clientX, !0);
      return (
        window.addEventListener("pointermove", Q),
        window.addEventListener("pointerup", re),
        () => {
          (window.removeEventListener("pointermove", Q),
            window.removeEventListener("pointerup", re));
        }
      );
    }, [de]);
    const Ee = (Q) => {
        const re = Ce.current;
        if (!re) return;
        const ae = re.getBoundingClientRect(),
          Y = Math.max(0, Math.min(1, (Q - ae.left) / Math.max(1, ae.width)));
        setPlaybackVolume(Y);
      },
      De = () => {
        (G.current && window.clearTimeout(G.current), H(!0));
      },
      He = () => {
        (G.current && window.clearTimeout(G.current),
          (G.current = window.setTimeout(() => H(!1), 260)));
      },
      le = c ? vt($t(c.thumbs, 120)) : "",
      p = c ? j.has(c.id) : !1,
      A = () => {
        o((Q) => (Q === "off" ? "all" : Q === "all" ? "one" : "off"));
      },
      ne = f.muted || f.volume <= 0.01 ? J0 : f.volume < 0.5 ? K0 : I0;
    const openCoverNowPlaying = () => {
        if (!c) return;
        m ? S(!1) : ue.faithfulBitChordPlayer !== !1 ? ye() : S(!0);
      },
      coverContent = le
        ? i.jsx("img", { src: le, alt: "" })
        : i.jsx("div", {
            style: {
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--text-faint)",
            },
            children: i.jsx(wc, { size: 15 }),
          }),
      playPauseGlyph = f.buffering
        ? i.jsx(al, {
            size: P ? 17 : 19,
            className: "spin",
            style: { animation: "bcSpin 0.9s linear infinite" },
          })
        : f.playing
          ? i.jsx(_c, {
              size: P ? 16 : 19,
              fill: "currentColor",
              strokeWidth: 0,
            })
          : i.jsx(rl, {
              size: P ? 16 : 19,
              fill: "currentColor",
              strokeWidth: 0,
              style: { marginLeft: 2 },
            });

    if (P) {
      return i.jsxs("div", {
        className: "player-strip-wrap docked",
        children: [
          i.jsxs("div", {
            className: "player-capsule is-spotify-docked",
            role: "region",
            "aria-label": "Contrôles du lecteur",
            onContextMenu: (Q) => {
              if (!c) return;
              Q.preventDefault();
              Q.stopPropagation();
              openPlayerTrackMenu({ x: Q.clientX, y: Q.clientY });
            },
            children: [
              i.jsxs("div", {
                className: "sp-bar-left",
                children: [
                  i.jsxs("div", {
                    className: "sp-bar-cover",
                    role: "button",
                    tabIndex: 0,
                    title: c ? "Ouvrir En cours de lecture" : void 0,
                    onClick: openCoverNowPlaying,
                    onKeyDown: (Q) => {
                      c &&
                        (Q.key === "Enter" || Q.key === " ") &&
                        (Q.preventDefault(), openCoverNowPlaying());
                    },
                    children: [
                      coverContent,
                      c &&
                        i.jsx("div", {
                          className: "bar-cover-expand",
                          children: i.jsx(np, { size: 16 }),
                        }),
                    ],
                  }),
                  i.jsxs("div", {
                    className: "sp-bar-meta",
                    children: [
                      i.jsx("div", {
                        className: "sp-bar-title",
                        onClick: () => {
                          c && (ue.faithfulBitChordPlayer !== !1 ? ye() : S(!0));
                        },
                        title: c == null ? void 0 : c.title,
                        children: c ? c.title : "Aucune lecture",
                      }),
                      i.jsxs("div", {
                        className: "sp-bar-sub",
                        title: c ? formatArtists(c.artists) || "BitChord+" : undefined,
                        children: [
                          c
                            ? i.jsx(li, {
                                artists: c.artists,
                                fallback: "BitChord+",
                              })
                            : "Choisissez un titre",
                          c &&
                            c.album &&
                            c.album.name &&
                            i.jsxs("span", {
                              children: [
                                " · ",
                                i.jsx("span", {
                                  className: "inline-link",
                                  role: "link",
                                  tabIndex: 0,
                                  onClick: (Q) => {
                                    Q.stopPropagation();
                                    resolveAndOpenAlbum({
                                      track: c,
                                      openTarget: lvOpenTarget,
                                      apiFetch: lvApiFetch,
                                      showToast: lvShowToast,
                                    });
                                  },
                                  onKeyDown: (Q) => {
                                    (Q.key === "Enter" || Q.key === " ") &&
                                      (Q.preventDefault(),
                                      Q.stopPropagation(),
                                      resolveAndOpenAlbum({
                                        track: c,
                                        openTarget: lvOpenTarget,
                                        apiFetch: lvApiFetch,
                                        showToast: lvShowToast,
                                      }));
                                  },
                                  children: c.album.name,
                                }),
                              ],
                            }),
                          isRemoteMirror &&
                            i.jsxs("span", {
                              className: "bar-remote-badge",
                              children: [
                                " · ",
                                (connectRemoteState == null ? void 0 : connectRemoteState.deviceName) || "Téléphone",
                              ],
                            }),
                        ],
                      }),
                    ],
                  }),
                  c &&
                    i.jsx("button", {
                      type: "button",
                      className: `bar-btn${p ? " active" : ""}`,
                      title: p ? "Retirer des Titres aimés" : "Ajouter aux Titres aimés",
                      "aria-label": p ? "Retirer des favoris" : "Aimer ce titre",
                      onClick: () => q(c),
                      children: i.jsx(Dc, {
                        size: 15,
                        fill: p ? "#1ed760" : "none",
                        stroke: p ? "#1ed760" : "currentColor",
                        strokeWidth: 2,
                      }),
                    }),
                ],
              }),
              i.jsxs("div", {
                className: "sp-bar-center",
                children: [
                  i.jsxs("div", {
                    className: "sp-bar-controls",
                    children: [
                      i.jsx("button", {
                        type: "button",
                        className: `bar-btn shuffle-toggle${D ? " is-on" : ""}`,
                        "aria-pressed": D,
                        title: "Mélanger la suite",
                        "aria-label": "Mélanger la suite",
                        disabled: !c,
                        onClick: U,
                        children: i.jsx(zn, { size: 15 }),
                      }),
                      i.jsx("button", {
                        type: "button",
                        className: "bar-btn",
                        title: "Précédent",
                        "aria-label": "Précédent",
                        disabled: !c,
                        onClick: B,
                        children: i.jsx(Q0, { size: 17, fill: "currentColor", strokeWidth: 1.6 }),
                      }),
                      i.jsx("button", {
                        type: "button",
                        className: "sp-play-btn",
                        title: f.playing ? "Pause" : "Lecture",
                        "aria-label": f.playing ? "Pause" : "Lecture",
                        disabled: !c,
                        onClick: b,
                        children: playPauseGlyph,
                      }),
                      i.jsx("button", {
                        type: "button",
                        className: "bar-btn",
                        title: "Suivant",
                        "aria-label": "Suivant",
                        disabled: !c,
                        onClick: C,
                        children: i.jsx($0, { size: 17, fill: "currentColor", strokeWidth: 1.6 }),
                      }),
                      i.jsx("button", {
                        type: "button",
                        className: `bar-btn${y !== "off" ? " active" : ""}`,
                        title:
                          y === "off"
                            ? "Répétition désactivée"
                            : y === "all"
                              ? "Tout répéter"
                              : "Répéter ce titre",
                        "aria-label": "Répéter",
                        onClick: A,
                        children: y === "one" ? i.jsx(V0, { size: 15 }) : i.jsx(X0, { size: 15 }),
                      }),
                    ],
                  }),
                  i.jsxs("div", {
                    className: "sp-bar-progress",
                    children: [
                      i.jsx("span", { className: "sp-bar-time", children: c && oe > 0 ? Nn(X) : "0:00" }),
                      i.jsx("div", {
                        ref: te,
                        className: `sp-seek-hit${de !== null ? " is-dragging" : ""}`,
                        role: "slider",
                        "aria-label": "Progression",
                        "aria-valuemin": 0,
                        "aria-valuemax": Math.round(oe),
                        "aria-valuenow": Math.round(X),
                        onPointerEnter: () => Te(!0),
                        onPointerLeave: () => Te(!1),
                        onPointerDown: (Q) => {
                          if (!c || oe <= 0) return;
                          Se(Q.clientX, !1);
                        },
                        children: i.jsx("div", {
                          className: "sp-seek-track",
                          children: i.jsx("div", {
                            className: "sp-seek-fill",
                            style: { width: `${c && oe > 0 ? (L * 100).toFixed(2) : 0}%` },
                            children: i.jsx("div", { className: "sp-seek-knob" }),
                          }),
                        }),
                      }),
                      i.jsx("span", { className: "sp-bar-time", children: c && oe > 0 ? Nn(oe) : "0:00" }),
                    ],
                  }),
                ],
              }),
              i.jsxs("div", {
                className: "sp-bar-right",
                children: [
                  c &&
                    i.jsx("div", {
                      style: { padding: "0 4px", display: "inline-flex", alignItems: "center" },
                      children: i.jsx(MiniSpectrum, { playing: f.playing, accentColor: proAccent }),
                    }),
                  i.jsx(MiniPlayerToolsMenu, {
                    track: c,
                    offlineIds: proOfflineIds,
                    onDownloadOffline: proDownloadTrackOffline,
                    eqOpen: proEqOpen,
                    onToggleEq: () => setProEqOpen((v) => !v),
                  }),
                  i.jsx(YTMConnectButton, {}),
                  i.jsx("button", {
                    type: "button",
                    className: `bar-btn${m && ee === "lyrics" ? " active" : ""}`,
                    disabled: !c,
                    title: "Paroles (L)",
                    "aria-label": "Paroles",
                    onClick: () => {
                      m && ee === "lyrics" ? S(!1) : ye();
                    },
                    children: i.jsx(G0, { size: 15 }),
                  }),
                  i.jsx("button", {
                    type: "button",
                    className: `bar-btn${w ? " active" : ""}`,
                    title: "File d’attente (Q)",
                    "aria-label": "File d’attente",
                    onClick: () => _(!w),
                    children: i.jsx(Ta, { size: 15 }),
                  }),
                  i.jsxs("div", {
                    className: "sp-bar-vol-wrap",
                    onWheel: (Q) => {
                      Q.preventDefault();
                      const re = Q.deltaY < 0 ? 0.05 : -0.05;
                      setPlaybackVolume(f.volume + re);
                    },
                    children: [
                      i.jsx("button", {
                        type: "button",
                        className: "bar-btn",
                        title: f.muted ? "Réactiver le son (M)" : "Couper le son (M)",
                        "aria-label": f.muted ? "Réactiver le son" : "Couper le son",
                        onClick: togglePlaybackMute,
                        children: i.jsx(ne, { size: 16 }),
                      }),
                      i.jsx("div", {
                        className: "sp-bar-vol-slider",
                        children: i.jsx("div", {
                          ref: Ce,
                          className: "slim-slider",
                          role: "slider",
                          "aria-label": "Volume",
                          "aria-valuemin": 0,
                          "aria-valuemax": 100,
                          "aria-valuenow": Math.round((f.muted ? 0 : f.volume) * 100),
                          onPointerDown: (Q) => {
                            Ee(Q.clientX);
                            const re = (Y) => Ee(Y.clientX),
                              ae = () => {
                                (window.removeEventListener("pointermove", re),
                                  window.removeEventListener("pointerup", ae));
                              };
                            (window.addEventListener("pointermove", re),
                              window.addEventListener("pointerup", ae));
                          },
                          children: i.jsxs("div", {
                            className: "slim-slider-track",
                            children: [
                              i.jsx("div", {
                                className: "slim-slider-fill",
                                style: { width: `${(f.muted ? 0 : f.volume) * 100}%` },
                              }),
                              i.jsx("div", {
                                className: "slim-slider-thumb",
                                style: { left: `${(f.muted ? 0 : f.volume) * 100}%` },
                              }),
                            ],
                          }),
                        }),
                      }),
                    ],
                  }),
                  i.jsx("button", {
                    type: "button",
                    className: `bar-btn${m ? " active" : ""}`,
                    disabled: !c,
                    title: "Plein écran (F)",
                    "aria-label": "Plein écran",
                    onClick: () => c && S(!m),
                    children: i.jsx(Op, { size: 15 }),
                  }),
                ],
              }),
            ],
          }),
          i.jsx("style", {
            children:
              "@keyframes bcSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }",
          }),
        ],
      });
    }

    return i.jsxs("div", {
      className: `player-strip-wrap${P ? " docked" : ""}`,
      children: [
        i.jsxs("div", {
          className: "player-capsule",
          role: "region",
          "aria-label": "Contrôles du lecteur",
          onContextMenu: (Q) => {
            if (!c) return;
            Q.preventDefault();
            Q.stopPropagation();
            openPlayerTrackMenu({ x: Q.clientX, y: Q.clientY });
          },
          children: [
            i.jsxs("div", {
              className: "bar-transport",
              children: [
                i.jsx("button", {
                  type: "button",
                  className: `bar-btn hide-narrow shuffle-toggle${D ? " is-on" : ""}`,
                  "aria-pressed": D,
                  title: "Mélanger la suite",
                  "aria-label": "Mélanger la suite",
                  disabled: !c,
                  onClick: U,
                  children: i.jsx(zn, { size: 15 }),
                }),
                i.jsx("button", {
                  type: "button",
                  className: "bar-btn",
                  title: "Précédent",
                  "aria-label": "Précédent",
                  disabled: !c,
                  onClick: B,
                  children: i.jsx(Q0, {
                    size: 16,
                    fill: "currentColor",
                    strokeWidth: 1.6,
                  }),
                }),
                i.jsx("button", {
                  type: "button",
                  className: "bar-btn",
                  title: f.playing ? "Pause" : "Lecture",
                  "aria-label": f.playing ? "Pause" : "Lecture",
                  disabled: !c,
                  onClick: b,
                  style: { color: c ? "var(--text)" : void 0 },
                  children: f.buffering
                    ? i.jsx(al, {
                        size: 19,
                        className: "spin",
                        style: { animation: "bcSpin 0.9s linear infinite" },
                      })
                    : f.playing
                      ? i.jsx(_c, {
                          size: 19,
                          fill: "currentColor",
                          strokeWidth: 0,
                        })
                      : i.jsx(rl, {
                          size: 19,
                          fill: "currentColor",
                          strokeWidth: 0,
                          style: { marginLeft: 2 },
                        }),
                }),
                i.jsx("button", {
                  type: "button",
                  className: "bar-btn",
                  title: "Suivant",
                  "aria-label": "Suivant",
                  disabled: !c,
                  onClick: C,
                  children: i.jsx($0, {
                    size: 16,
                    fill: "currentColor",
                    strokeWidth: 1.6,
                  }),
                }),
                i.jsx("button", {
                  type: "button",
                  className: `bar-btn hide-narrow${y !== "off" ? " active" : ""}`,
                  title:
                    y === "off"
                      ? "Répétition désactivée"
                      : y === "all"
                        ? "Tout répéter"
                        : "Répéter ce titre",
                  "aria-label": "Répéter",
                  onClick: A,
                  children:
                    y === "one"
                      ? i.jsx(V0, { size: 15 })
                      : i.jsx(X0, { size: 15 }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: `bar-center${pe || de !== null ? " seek-hovered" : ""}`,
              children: [
                i.jsxs("div", {
                  className: "bar-cover",
                  role: "button",
                  tabIndex: 0,
                  title: c ? "Ouvrir En cours de lecture" : void 0,
                  onClick: () => {
                    c &&
                      (m
                        ? S(!1)
                        : ue.faithfulBitChordPlayer !== !1
                          ? ye()
                          : S(!0));
                  },
                  onKeyDown: (Q) => {
                    c &&
                      (Q.key === "Enter" || Q.key === " ") &&
                      (Q.preventDefault(),
                      m
                        ? S(!1)
                        : ue.faithfulBitChordPlayer !== !1
                          ? ye()
                          : S(!0));
                  },
                  children: [
                    le
                      ? i.jsx("img", { src: le, alt: "" })
                      : i.jsx("div", {
                          style: {
                            width: "100%",
                            height: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "var(--text-faint)",
                          },
                          children: i.jsx(wc, { size: 15 }),
                        }),
                    c &&
                      i.jsx("div", {
                        className: "bar-cover-expand",
                        children: i.jsx(np, { size: 16 }),
                      }),
                  ],
                }),
                i.jsxs("div", {
                  className: "bar-meta",
                  children: [
                    i.jsx("div", {
                      className: "bar-title",
                      onClick: () => {
                        c && (ue.faithfulBitChordPlayer !== !1 ? ye() : S(!0));
                      },
                      title: c == null ? void 0 : c.title,
                      children: c ? c.title : "Aucune lecture",
                    }),
                    i.jsxs("div", {
                      className: "bar-sub",
                      title: c ? formatArtists(c.artists) || "BitChord+" : undefined,
                      children: [
                        c
                          ? i.jsx(li, {
                              artists: c.artists,
                              fallback: "BitChord+",
                            })
                          : "Choisissez un titre sur Accueil ou Rechercher",
                        c &&
                          c.album &&
                          c.album.name &&
                          i.jsxs("span", {
                            children: [
                              " · ",
                              i.jsx("span", {
                                className: "inline-link",
                                role: "link",
                                tabIndex: 0,
                                onClick: (Q) => {
                                  Q.stopPropagation();
                                  resolveAndOpenAlbum({
                                    track: c,
                                    openTarget: lvOpenTarget,
                                    apiFetch: lvApiFetch,
                                    showToast: lvShowToast,
                                  });
                                },
                                onKeyDown: (Q) => {
                                  (Q.key === "Enter" || Q.key === " ") &&
                                    (Q.preventDefault(),
                                    Q.stopPropagation(),
                                    resolveAndOpenAlbum({
                                      track: c,
                                      openTarget: lvOpenTarget,
                                      apiFetch: lvApiFetch,
                                      showToast: lvShowToast,
                                    }));
                                },
                                children: c.album.name,
                              }),
                            ],
                          }),
                        isRemoteMirror &&
                          i.jsxs("span", {
                            className: "bar-remote-badge",
                            children: [
                              " · ",
                              (connectRemoteState == null ? void 0 : connectRemoteState.deviceName) || "Téléphone",
                            ],
                          }),
                      ],
                    }),
                    c &&
                      oe > 0 &&
                      i.jsxs("div", {
                        className: "bar-times",
                        children: [
                          i.jsx("span", { children: Nn(X) }),
                          i.jsxs("span", { children: ["-", Nn(ce)] }),
                        ],
                      }),
                  ],
                }),
                c &&
                  i.jsx("div", {
                    ref: te,
                    className: "bar-seek-hit",
                    role: "slider",
                    "aria-label": "Progression",
                    "aria-valuemin": 0,
                    "aria-valuemax": Math.round(oe),
                    "aria-valuenow": Math.round(X),
                    onPointerEnter: () => Te(!0),
                    onPointerLeave: () => Te(!1),
                    onPointerDown: (Q) => {
                      oe <= 0 || Se(Q.clientX, !1);
                    },
                    children: i.jsx("div", {
                      className: "bar-seek-track",
                      children: i.jsx("div", {
                        className: "bar-seek-fill",
                        style: { width: `${(L * 100).toFixed(2)}%` },
                      }),
                    }),
                  }),
              ],
            }),
            i.jsxs("div", {
              className: `bar-right${O ? " vol-open" : ""}`,
              onMouseLeave: He,
              children: [
                i.jsxs("div", {
                  className: "pro-bar-actions",
                  children: [
                    c &&
                      i.jsx("div", {
                        style: { padding: "0 4px", display: "inline-flex", alignItems: "center" },
                        children: i.jsx(MiniSpectrum, {
                          playing: f.playing,
                          accentColor: proAccent,
                        }),
                      }),
                    i.jsx(MiniPlayerToolsMenu, {
                      track: c,
                      offlineIds: proOfflineIds,
                      onDownloadOffline: proDownloadTrackOffline,
                      eqOpen: proEqOpen,
                      onToggleEq: () => setProEqOpen((v) => !v),
                    }),
                    i.jsx(YTMConnectButton, {}),
                  ],
                }),
                i.jsxs("div", {
                  className: "bar-right-btns",
                  children: [
                    i.jsx("button", {
                      type: "button",
                      className: `bar-btn${p ? " active" : ""}`,
                      disabled: !c,
                      title: p
                        ? "Retirer des Titres aimés"
                        : "Ajouter aux Titres aimés",
                      "aria-label": p
                        ? "Retirer des favoris"
                        : "Aimer ce titre",
                      onClick: () => c && q(c),
                      children: i.jsx(Dc, {
                        size: 15,
                        fill: p ? "var(--accent)" : "none",
                        strokeWidth: 2,
                      }),
                    }),
                    i.jsx("button", {
                      type: "button",
                      className: `bar-btn${m && ee === "lyrics" ? " active" : ""}`,
                      disabled: !c,
                      title: "Paroles (L)",
                      "aria-label": "Paroles",
                      onClick: () => {
                        m && ee === "lyrics" ? S(!1) : ye();
                      },
                      children: i.jsx(G0, { size: 15 }),
                    }),
                    i.jsx("button", {
                      type: "button",
                      className: `bar-btn${w ? " active" : ""}`,
                      title: "File d’attente (Q)",
                      "aria-label": "File d’attente",
                      onClick: () => _(!w),
                      children: i.jsx(Ta, { size: 15 }),
                    }),
                    i.jsx("button", {
                      type: "button",
                      className: `bar-btn${m ? " active" : ""}`,
                      disabled: !c,
                      title: "Plein écran (F)",
                      "aria-label": "Plein écran",
                      onClick: () => c && S(!m),
                      children: i.jsx(Op, { size: 15 }),
                    }),
                  ],
                }),
                i.jsxs("div", {
                  className: "bar-vol-wrap",
                  onMouseEnter: De,
                  onWheel: (Q) => {
                    Q.preventDefault();
                    const re = Q.deltaY < 0 ? 0.05 : -0.05;
                    setPlaybackVolume(f.volume + re);
                  },
                  children: [
                    i.jsx("div", {
                      className: "bar-vol-slider-box",
                      children: i.jsx("div", {
                        ref: Ce,
                        className: "slim-slider",
                        role: "slider",
                        "aria-label": "Volume",
                        "aria-valuemin": 0,
                        "aria-valuemax": 100,
                        "aria-valuenow": Math.round(
                          (f.muted ? 0 : f.volume) * 100,
                        ),
                        onPointerDown: (Q) => {
                          Ee(Q.clientX);
                          const re = (Y) => Ee(Y.clientX),
                            ae = () => {
                              (window.removeEventListener("pointermove", re),
                                window.removeEventListener("pointerup", ae));
                            };
                          (window.addEventListener("pointermove", re),
                            window.addEventListener("pointerup", ae));
                        },
                        children: i.jsxs("div", {
                          className: "slim-slider-track",
                          children: [
                            i.jsx("div", {
                              className: "slim-slider-fill",
                              style: {
                                width: `${(f.muted ? 0 : f.volume) * 100}%`,
                              },
                            }),
                            i.jsx("div", {
                              className: "slim-slider-thumb",
                              style: {
                                left: `${(f.muted ? 0 : f.volume) * 100}%`,
                              },
                            }),
                          ],
                        }),
                      }),
                    }),
                    i.jsx("button", {
                      type: "button",
                      className: "bar-btn",
                      title: f.muted
                        ? "Réactiver le son (M)"
                        : "Couper le son (M)",
                      "aria-label": f.muted
                        ? "Réactiver le son"
                        : "Couper le son",
                      onClick: togglePlaybackMute,
                      children: i.jsx(ne, { size: 16 }),
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
        i.jsx("style", {
          children:
            "@keyframes bcSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }",
        }),
      ],
    });
  },
  Hv = () => {
    const {
        playlistModalTracks: c,
        setPlaylistModalTracks: f,
        localPlaylists: y,
        createLocalPlaylist: o,
        addTracksToPlaylist: b,
        ytmLibrary: proYtmLib,
        accountProfile: proAcc,
        refreshLibrary: proRefreshLib,
        showToast: proToast,
        apiFetch: proApiFetch,
      } = bt(),
      [C, B] = h.useState(""),
      [U, D] = h.useState(""),
      [saveOnYtm, setSaveOnYtm] = h.useState(!1),
      [ytmBusy, setYtmBusy] = h.useState(!1);
    if (!c) return null;
    const j = c.length === 0,
      ytmPlaylists = (proYtmLib?.playlists || []).filter((pl) => {
        if (pl.target?.kind !== "playlist") return !1;
        const pid = pl.target.id.replace(/^VL/, "");
        return pid !== "LM" && pid !== "FEmusic_liked_videos";
      }),
      addToYtmPlaylist = async (pl) => {
        if (ytmBusy) return;
        setYtmBusy(!0);
        try {
          await proApiFetch("/api/ytm/playlists/add", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              playlistId: pl.target.id,
              videoIds: c.map((tr) => tr.id),
            }),
          });
          notifyLibraryCatalogMutated();
          proToast(`Ajouté à « ${pl.title} » (YouTube Music)`);
          proRefreshLib?.().catch(() => {});
          f(null);
        } catch (err) {
          proToast(err?.message || "Impossible d’ajouter à la playlist YouTube Music");
        } finally {
          setYtmBusy(!1);
        }
      },
      q = async (m) => {
        m.preventDefault();
        if (!C.trim() || ytmBusy) return;
        if (saveOnYtm && proAcc?.signedIn) {
          setYtmBusy(!0);
          try {
            await proApiFetch("/api/ytm/playlists/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                title: C.trim(),
                description: U.trim(),
                privacyStatus: "PRIVATE",
                videoIds: c.map((tr) => tr.id),
              }),
            });
            notifyLibraryCatalogMutated();
            proToast(`Playlist « ${C.trim()} » créée sur YouTube Music`);
            proRefreshLib?.().catch(() => {});
            B("");
            D("");
            f(null);
          } catch (err) {
            proToast(err?.message || "Erreur lors de la création sur YouTube Music");
          } finally {
            setYtmBusy(!1);
          }
          return;
        }
        (o(C, U, c), B(""), D(""), f(null));
      };
    return i.jsx("div", {
      className: "modal-backdrop",
      onClick: () => !ytmBusy && f(null),
      children: i.jsxs("div", {
        className: "modal-card bc-scroll",
        style: { maxHeight: "86vh", overflowY: "auto" },
        onClick: (m) => m.stopPropagation(),
        children: [
          i.jsxs("div", {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 14,
            },
            children: [
              i.jsx("h3", {
                style: { fontSize: 18, fontWeight: 700 },
                children: j
                  ? "Nouvelle playlist"
                  : `Ajouter ${c.length} ${c.length === 1 ? "titre" : "titres"} à la playlist`,
              }),
              i.jsx("button", {
                type: "button",
                className: "icon-circle-btn",
                "aria-label": "Fermer",
                onClick: () => !ytmBusy && f(null),
                children: i.jsx(ni, { size: 16 }),
              }),
            ],
          }),
          !j &&
            proAcc?.signedIn &&
            ytmPlaylists.length > 0 &&
            i.jsxs("div", {
              style: { marginBottom: 14 },
              children: [
                i.jsx("div", {
                  style: {
                    fontSize: 11.5,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--text-faint)",
                    marginBottom: 6,
                  },
                  children: "Playlists YouTube Music (synchronisées)",
                }),
                i.jsx("div", {
                  style: { maxHeight: 160, overflowY: "auto" },
                  children: ytmPlaylists.map((pl, idx) =>
                    i.jsxs(
                      "button",
                      {
                        type: "button",
                        className: "ctx-item",
                        disabled: ytmBusy,
                        style: { height: 42, justifyContent: "space-between" },
                        onClick: () => addToYtmPlaylist(pl),
                        children: [
                          i.jsxs("span", {
                            style: {
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 10,
                              minWidth: 0,
                            },
                            children: [
                              i.jsx(Ta, {
                                size: 15,
                                style: { color: "var(--accent)", flexShrink: 0 },
                              }),
                              i.jsx("span", {
                                style: {
                                  fontWeight: 600,
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                },
                                children: pl.title,
                              }),
                            ],
                          }),
                          i.jsx("span", {
                            style: { fontSize: 11.5, color: "var(--text-faint)" },
                            children: "YouTube",
                          }),
                        ],
                      },
                      `ytmpl-${pl.target?.id || idx}`,
                    ),
                  ),
                }),
              ],
            }),
          !j &&
            y.length > 0 &&
            i.jsxs("div", {
              style: { marginBottom: 14 },
              children: [
                i.jsx("div", {
                  style: {
                    fontSize: 11.5,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--text-faint)",
                    marginBottom: 6,
                  },
                  children: "Playlists locales",
                }),
                i.jsx("div", {
                  style: { maxHeight: 160, overflowY: "auto" },
                  children: y.map((m) =>
                    i.jsxs(
                      "button",
                      {
                        type: "button",
                        className: "ctx-item",
                        style: { height: 44, justifyContent: "space-between" },
                        onClick: () => {
                          (b(m.id, c), f(null));
                        },
                        children: [
                          i.jsxs("span", {
                            style: {
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 10,
                            },
                            children: [
                              i.jsx(Ta, {
                                size: 16,
                                style: { color: "var(--text-dim)" },
                              }),
                              i.jsx("span", {
                                style: { fontWeight: 600 },
                                children: m.title,
                              }),
                            ],
                          }),
                          i.jsxs("span", {
                            style: { fontSize: 12, color: "var(--text-faint)" },
                            children: [
                              m.tracks.length,
                              " ",
                              m.tracks.length === 1 ? "titre" : "titres",
                            ],
                          }),
                        ],
                      },
                      m.id,
                    ),
                  ),
                }),
              ],
            }),
          i.jsxs("form", {
            onSubmit: q,
            style: { display: "flex", flexDirection: "column", gap: 10 },
            children: [
              i.jsx("div", {
                style: {
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: "var(--text-dim)",
                },
                children: "Créer une nouvelle playlist",
              }),
              i.jsx("input", {
                type: "text",
                placeholder: "Nom de la playlist",
                value: C,
                onChange: (m) => B(m.target.value),
                autoFocus: !0,
                style: {
                  height: 40,
                  padding: "0 14px",
                  borderRadius: 10,
                  background: "rgba(var(--glass-rgb), 0.08)",
                  border: "1px solid rgba(var(--glass-rgb), 0.14)",
                  outline: "none",
                  fontSize: 14,
                },
              }),
              i.jsx("input", {
                type: "text",
                placeholder: "Description (facultatif)",
                value: U,
                onChange: (m) => D(m.target.value),
                style: {
                  height: 40,
                  padding: "0 14px",
                  borderRadius: 10,
                  background: "rgba(var(--glass-rgb), 0.06)",
                  border: "1px solid rgba(var(--glass-rgb), 0.1)",
                  outline: "none",
                  fontSize: 13.5,
                },
              }),
              proAcc?.signedIn &&
                i.jsxs("label", {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 13,
                    color: "var(--text-dim)",
                    cursor: "pointer",
                  },
                  children: [
                    i.jsx("input", {
                      type: "checkbox",
                      checked: saveOnYtm,
                      onChange: (m) => setSaveOnYtm(m.target.checked),
                      style: { accentColor: "var(--accent)" },
                    }),
                    "Créer directement sur mon compte YouTube Music",
                  ],
                }),
              i.jsxs("div", {
                style: {
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 8,
                  marginTop: 4,
                },
                children: [
                  i.jsx("button", {
                    type: "button",
                    className: "pill",
                    onClick: () => f(null),
                    children: "Annuler",
                  }),
                  i.jsxs("button", {
                    type: "submit",
                    className: "pill primary",
                    disabled: !C.trim() || ytmBusy,
                    children: [i.jsx(Rc, { size: 15 }), ytmBusy ? "Enregistrement…" : "Créer"],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    });
  },
  Bv = () => {
    const {
        quickSearchOpen: c,
        setQuickSearchOpen: f,
        go: y,
        apiFetch: o,
      } = bt(),
      [b, C] = h.useState(""),
      [B, U] = h.useState([]),
      [D, j] = h.useState(-1),
      q = h.useRef(null);
    if (
      (h.useEffect(() => {
        c &&
          (C(""),
          U([]),
          j(-1),
          setTimeout(() => {
            var S;
            return (S = q.current) == null ? void 0 : S.focus();
          }, 20));
      }, [c]),
      h.useEffect(() => {
        if (!c) return;
        const S = b.trim(),
          ee = window.setTimeout(async () => {
            try {
              const ye = await o(
                `/api/suggestions?input=${encodeURIComponent(S)}`,
              );
              (U((ye == null ? void 0 : ye.items) || []), j(-1));
            } catch {
              U([]);
            }
          }, 90);
        return () => window.clearTimeout(ee);
      }, [c, b, o]),
      !c)
    )
      return null;
    const m = (S) => {
      const ee = S.trim();
      ee && (f(!1), y({ page: "search", query: ee }));
    };
    return i.jsx("div", {
      className: "modal-backdrop",
      onClick: () => f(!1),
      children: i.jsxs("div", {
        className: "modal-card",
        onClick: (S) => S.stopPropagation(),
        children: [
          i.jsxs("div", {
            className: "search-input-box",
            style: { marginTop: 0 },
            children: [
              i.jsx(Pn, {
                size: 17,
                style: { color: "var(--text-dim)", flexShrink: 0 },
              }),
              i.jsx("input", {
                ref: q,
                value: b,
                placeholder:
                  "Rechercher des titres, albums, artistes, podcasts…",
                onChange: (S) => C(S.target.value),
                onKeyDown: (S) => {
                  if (S.key === "ArrowDown")
                    (S.preventDefault(),
                      j((ee) => (B.length === 0 ? -1 : (ee + 1) % B.length)));
                  else if (S.key === "ArrowUp")
                    (S.preventDefault(),
                      j((ee) =>
                        B.length === 0 ? -1 : ee <= 0 ? B.length - 1 : ee - 1,
                      ));
                  else if (S.key === "Enter") {
                    S.preventDefault();
                    const ee = D >= 0 && B[D] ? B[D].text : b;
                    m(ee);
                  }
                },
              }),
              b &&
                i.jsx("button", {
                  type: "button",
                  className: "icon-circle-btn",
                  onClick: () => {
                    var S;
                    (C(""), (S = q.current) == null || S.focus());
                  },
                  "aria-label": "Effacer la recherche",
                  children: i.jsx(ni, { size: 15 }),
                }),
            ],
          }),
          B.length > 0 &&
            i.jsx("div", {
              style: { marginTop: 10 },
              children: B.slice(0, 7).map((S, ee) =>
                i.jsxs(
                  "button",
                  {
                    type: "button",
                    className: `suggestion-row${ee === D ? " sel" : ""}`,
                    onClick: () => m(S.text),
                    children: [
                      S.isHistory
                        ? i.jsx(jf, { size: 15 })
                        : i.jsx(Pn, { size: 15 }),
                      i.jsx("span", {
                        style: {
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        },
                        children: S.text,
                      }),
                    ],
                  },
                  `${S.text}-${ee}`,
                ),
              ),
            }),
        ],
      }),
    });
  },
  Yv = ({ size: c = 26, iconId: iconId = "default" }) =>
    i.jsx("img", {
      src: `/icons/${iconId || "default"}.png`,
      width: c,
      height: c,
      alt: "BitChord+",
      draggable: !1,
      style: {
        width: c,
        height: c,
        borderRadius: Math.round(c * 0.24),
        objectFit: "cover",
        flexShrink: 0,
        display: "block",
      },
    }),
  Gv = LibrarySidebar,
  Vv = () => {
    const { toastMsg: c } = bt();
    return c
      ? i.jsx("div", {
          className: "toast-banner",
          role: "status",
          "aria-live": "polite",
          children: c,
        })
      : null;
  },
  Fi = ({ rows: c = 2, cardSize: f = 180 }) =>
    i.jsx("div", {
      style: { marginTop: 22 },
      "aria-hidden": "true",
      children: Array.from({ length: c }).map((y, o) =>
        i.jsxs(
          "div",
          {
            style: { marginBottom: 32 },
            children: [
              i.jsx("div", {
                className: "skeleton-box",
                style: {
                  width: 190,
                  height: 22,
                  borderRadius: 6,
                  marginBottom: 14,
                },
              }),
              i.jsx("div", {
                style: { display: "flex", gap: 20, overflow: "hidden" },
                children: Array.from({ length: 6 }).map((b, C) =>
                  i.jsxs(
                    "div",
                    {
                      style: { flex: `0 0 ${f}px`, width: f },
                      children: [
                        i.jsx("div", {
                          className: "skeleton-box",
                          style: { width: f, height: f, borderRadius: 10 },
                        }),
                        i.jsx("div", {
                          className: "skeleton-box",
                          style: {
                            width: "80%",
                            height: 14,
                            borderRadius: 4,
                            marginTop: 10,
                          },
                        }),
                        i.jsx("div", {
                          className: "skeleton-box",
                          style: {
                            width: "56%",
                            height: 12,
                            borderRadius: 4,
                            marginTop: 6,
                          },
                        }),
                      ],
                    },
                    C,
                  ),
                ),
              }),
            ],
          },
          o,
        ),
      ),
    }),
  vf = h.memo(({ card: c, topRightOverlay }) => {
    const {
        openTarget: f,
        playCollection: y,
        currentTrack: o,
        playback: b,
        togglePlay: C,
        setContextMenu: B,
      } = bt(),
      U = vt($t(c.thumbs, 360)),
      D =
        c.target.kind === "song" &&
        (o == null ? void 0 : o.id) === c.target.track.id,
      j = D && b.playing,
      q = (S) => {
        (S.stopPropagation(), D ? C() : y(c.target, !1));
      },
      m = (S) => {
        (S.preventDefault(),
          S.stopPropagation(),
          B({
            x: S.clientX,
            y: S.clientY,
            card: c,
            track: c.target.kind === "song" ? c.target.track : void 0,
          }));
      };
    return i.jsxs("div", {
      className: "card-tile",
      role: "button",
      tabIndex: 0,
      onClick: () => f(c.target),
      onContextMenu: m,
      onKeyDown: (S) => {
        (S.key === "Enter" || S.key === " ") &&
          (S.preventDefault(), f(c.target));
      },
      children: [
        i.jsxs("div", {
          className: `card-cover-wrap${c.round ? " round" : ""}`,
          children: [
            U
              ? i.jsx("img", {
                  className: "card-cover-img",
                  src: U,
                  alt: c.title,
                  loading: "lazy",
                })
              : i.jsx("div", {
                  style: {
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--text-faint)",
                  },
                  children: i.jsx(wc, { size: 36, strokeWidth: 1.6 }),
                }),
            i.jsx("div", { className: "card-scrim" }),
            topRightOverlay,
            c.target.kind !== "mood" &&
              i.jsx("button", {
                type: "button",
                className: `card-play-fab${D ? " visible" : ""}`,
                "aria-label": j
                  ? `Mettre en pause ${c.title}`
                  : `Lire ${c.title}`,
                onClick: q,
                children: j
                  ? i.jsx(_c, {
                      size: 17,
                      fill: "currentColor",
                      strokeWidth: 0,
                    })
                  : i.jsx(rl, {
                      size: 17,
                      fill: "currentColor",
                      strokeWidth: 0,
                      style: { marginLeft: 2 },
                    }),
              }),
          ],
        }),
        i.jsx("div", {
          className: "card-title",
          title: c.title,
          children: c.title,
        }),
        i.jsx("div", {
          className: "card-sub",
          title: c.subtitle,
          children: (() => {
            if (c.links.length > 0) {
              const sub = String(c.subtitle || "");
              if (c.target.kind === "song") {
                return i.jsxs(i.Fragment, {
                  children: [
                    i.jsxs("span", {
                      children: [
                        c.target.track.musicVideo ? "Vidéo" : "Titre",
                        " • ",
                      ],
                    }),
                    i.jsx(li, { artists: c.links }),
                  ],
                });
              }
              if (sub.includes("•")) {
                const prefix = sub.split("•")[0].trim();
                const showPrefix =
                  prefix &&
                  !c.links.some(
                    (lk) => String(lk?.name || "").toLowerCase() === prefix.toLowerCase(),
                  );
                return i.jsxs(i.Fragment, {
                  children: [
                    showPrefix && i.jsx("span", { children: `${prefix} • ` }),
                    i.jsx(li, { artists: c.links, fallback: c.subtitle }),
                  ],
                });
              }
              return i.jsx(li, { artists: c.links, fallback: c.subtitle });
            }
            return c.subtitle || " ";
          })(),
        }),
      ],
    });
  }),
  ua = ({ title: c, strapline: f, strapThumb: y, cards: o, onTitleClick, moreLabel = "Tout afficher" }) => {
    const b = h.useRef(null),
      [visibleCount, setVisibleCount] = h.useState(5),
      [startIndex, setStartIndex] = h.useState(0);
    h.useEffect(() => {
      const el = b.current;
      if (!el) return;
      const GAP = 18,
        MIN_CARD = 166;
      let raf = 0;
      const update = () => {
        const w = el.clientWidth || 0;
        if (w <= 0) return;
        const count = Math.max(2, Math.floor((w + GAP) / (MIN_CARD + GAP)));
        setVisibleCount((prev) => (prev === count ? prev : count));
      };
      update();
      const ro =
        typeof ResizeObserver < "u"
          ? new ResizeObserver(() => {
              raf && window.cancelAnimationFrame(raf);
              raf = window.requestAnimationFrame(update);
            })
          : null;
      ro?.observe(el);
      return () => {
        raf && window.cancelAnimationFrame(raf);
        ro?.disconnect();
      };
    }, [o?.length]);
    h.useEffect(() => {
      const maxStart = Math.max(0, (o?.length || 0) - visibleCount);
      setStartIndex((prev) => Math.max(0, Math.min(maxStart, prev)));
    }, [visibleCount, o?.length]);
    if (!o || o.length === 0) return null;
    const maxStart = Math.max(0, o.length - visibleCount),
      safeStart = Math.max(0, Math.min(maxStart, startIndex)),
      visibleCards = o.slice(safeStart, safeStart + visibleCount),
      hasOverflow = o.length > visibleCount,
      step = (dir) => {
        setStartIndex((prev) => {
          const next = prev + dir * Math.max(1, visibleCount - 1);
          return Math.max(0, Math.min(maxStart, next));
        });
      };
    return i.jsxs("section", {
      className: "shelf",
      children: [
        i.jsxs("div", {
          className: "shelf-header",
          children: [
            i.jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 12,
                minWidth: 0,
              },
              children: [
                y &&
                  i.jsx("img", {
                    src: vt(W0(y, 120)),
                    alt: "",
                    style: {
                      width: 42,
                      height: 42,
                      borderRadius: "50%",
                      objectFit: "cover",
                      flexShrink: 0,
                    },
                  }),
                i.jsxs("div", {
                  style: { minWidth: 0 },
                  children: [
                    f &&
                      i.jsx("div", { className: "shelf-strap", children: f }),
                    i.jsxs("h2", {
                      className: `shelf-title${onTitleClick ? " is-clickable" : ""}`,
                      role: onTitleClick ? "button" : void 0,
                      tabIndex: onTitleClick ? 0 : void 0,
                      onClick: onTitleClick || void 0,
                      onKeyDown: onTitleClick
                        ? (ev) => {
                            if (ev.key === "Enter" || ev.key === " ") {
                              ev.preventDefault();
                              onTitleClick();
                            }
                          }
                        : void 0,
                      children: [
                        c,
                        onTitleClick && i.jsx(tu, { size: 17, style: { opacity: 0.72 } }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            (hasOverflow || onTitleClick) &&
              i.jsxs("div", {
                className: "shelf-nav",
                children: [
                  onTitleClick &&
                    i.jsx("button", {
                      type: "button",
                      className: "pill",
                      style: { height: 30, padding: "0 12px", fontSize: 12.5, marginRight: 4 },
                      onClick: onTitleClick,
                      children: moreLabel,
                    }),
                  hasOverflow &&
                    i.jsxs(i.Fragment, {
                      children: [
                        i.jsx("button", {
                          type: "button",
                          className: "shelf-arrow",
                          disabled: safeStart <= 0,
                          "aria-label": `Faire défiler ${c} vers la gauche`,
                          onClick: () => step(-1),
                          children: i.jsx(Ec, { size: 17 }),
                        }),
                        i.jsx("button", {
                          type: "button",
                          className: "shelf-arrow",
                          disabled: safeStart >= maxStart,
                          "aria-label": `Faire défiler ${c} vers la droite`,
                          onClick: () => step(1),
                          children: i.jsx(tu, { size: 17 }),
                        }),
                      ],
                    }),
                ],
              }),
          ],
        }),
        i.jsx("div", {
          ref: b,
          className: "shelf-grid",
          style: {
            gridTemplateColumns: `repeat(${visibleCount}, minmax(0, 1fr))`,
          },
          children: visibleCards.map((B, U) =>
            i.jsx(
              vf,
              { card: B },
              `${B.target?.kind || "c"}-${B.target?.id || B.title}-${safeStart + U}`,
            ),
          ),
        }),
      ],
    });
  },
  ai = ({
    track: c,
    index: f,
    showNumber: y = !1,
    showThumb: o = !0,
    showAlbum: b = !1,
    showPlays: C = !1,
    playlistContextId: B,
    onPlay: U,
  }) => {
    var de;
    const {
        currentTrack: D,
        playback: j,
        togglePlay: q,
        likedIds: m,
        toggleLike: S,
        openTarget: ee,
        setContextMenu: ye,
        setPlaylistModalTracks: w,
      } = bt(),
      _ = (D == null ? void 0 : D.id) === c.id,
      ue = _ && j.playing,
      se = m.has(c.id),
      P = o ? vt($t(c.thumbs, 120)) : "",
      pe = () => {
        _ ? q() : U();
      },
      Te = (I) => {
        (I.preventDefault(),
          I.stopPropagation(),
          ye({ x: I.clientX, y: I.clientY, track: c, playlistContextId: B }));
      };
    return i.jsxs("div", {
      className: `track-row${_ ? " current" : ""}`,
      role: "button",
      tabIndex: 0,
      onClick: pe,
      onContextMenu: Te,
      onKeyDown: (I) => {
        (I.key === "Enter" || I.key === " ") && (I.preventDefault(), pe());
      },
      children: [
        y &&
          i.jsx("div", {
            className: "track-num",
            children: _
              ? i.jsxs("div", {
                  className: `eq-bars${ue ? "" : " paused"}`,
                  "aria-hidden": "true",
                  children: [
                    i.jsx("span", { style: { background: "var(--accent)" } }),
                    i.jsx("span", { style: { background: "var(--accent)" } }),
                    i.jsx("span", { style: { background: "var(--accent)" } }),
                  ],
                })
              : (c.trackNr ?? (f !== void 0 ? f + 1 : "")),
          }),
        o &&
          i.jsxs("div", {
            className: "track-thumb-box",
            children: [
              P
                ? i.jsx("img", { src: P, alt: "", loading: "lazy" })
                : i.jsx("div", {
                    style: {
                      width: "100%",
                      height: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--text-faint)",
                    },
                    children: i.jsx(wc, { size: 18 }),
                  }),
              i.jsx("div", {
                className: "track-thumb-overlay",
                children: _
                  ? ue
                    ? i.jsxs("div", {
                        className: "eq-bars",
                        "aria-hidden": "true",
                        children: [
                          i.jsx("span", {}),
                          i.jsx("span", {}),
                          i.jsx("span", {}),
                        ],
                      })
                    : i.jsx(rl, {
                        size: 16,
                        fill: "currentColor",
                        strokeWidth: 0,
                        style: { marginLeft: 1 },
                      })
                  : i.jsx(rl, {
                      size: 16,
                      fill: "currentColor",
                      strokeWidth: 0,
                      style: { marginLeft: 1 },
                    }),
              }),
            ],
          }),
        i.jsxs("div", {
          className: "track-main",
          children: [
            i.jsx("div", {
              className: "track-title",
              title: c.title,
              children: c.title,
            }),
            i.jsxs("div", {
              className: "track-sub",
              children: [
                c.musicVideo && i.jsx("span", { children: "Vidéo • " }),
                i.jsx(li, { artists: c.artists, fallback: "YouTube Music" }),
                C && (c.playsText || c.plays)
                  ? i.jsxs("span", {
                      children: [" • ", c.playsText || F0(c.plays), " écoutes"],
                    })
                  : null,
              ],
            }),
          ],
        }),
        b &&
          i.jsx("div", {
            className: "track-album",
            children:
              (de = c.album) != null && de.name
                ? c.album.id
                  ? i.jsx("span", {
                      className: "inline-link",
                      role: "link",
                      tabIndex: 0,
                      onClick: (I) => {
                        (I.stopPropagation(),
                          ee({ kind: "album", id: c.album.id }));
                      },
                      children: c.album.name,
                    })
                  : i.jsx("span", { children: c.album.name })
                : null,
          }),
        i.jsxs("div", {
          className: "track-actions",
          onClick: (I) => I.stopPropagation(),
          children: [
            i.jsx("button", {
              type: "button",
              className: `track-hover-btn${se ? " always" : ""}`,
              title: se
                ? "Retirer des titres aimés"
                : "Ajouter aux titres aimés",
              "aria-label": se
                ? "Retirer des titres aimés"
                : "Ajouter aux titres aimés",
              onClick: () => S(c),
              style: { color: se ? "var(--accent)" : void 0 },
              children: i.jsx(Dc, {
                size: 15,
                fill: se ? "var(--accent)" : "none",
                strokeWidth: 2,
              }),
            }),
            i.jsx("button", {
              type: "button",
              className: "track-hover-btn",
              title: "Ajouter à une playlist",
              "aria-label": "Ajouter à une playlist",
              onClick: () => w([c]),
              children: i.jsx(Tf, { size: 15 }),
            }),
            i.jsx("button", {
              type: "button",
              className: "track-hover-btn",
              title: "Plus d’options",
              "aria-label": "Plus d’options",
              onClick: (I) => {
                const O = I.currentTarget.getBoundingClientRect();
                ye({
                  x: O.right,
                  y: O.bottom + 4,
                  track: c,
                  playlistContextId: B,
                });
              },
              children: i.jsx(hf, { size: 16 }),
            }),
          ],
        }),
        i.jsx("div", {
          className: "track-dur",
          children: c.duration ? Nn(c.duration) : "",
        }),
      ],
    });
  },
  artistDiscogYearCache = new Map(),
  Xv = ({ id: c }) => {
    const { apiFetch: f, playTracks: y, startRadio: o, go: b, settings: artSettings } = bt(),
      [C, B] = h.useState(null),
      [U, D] = h.useState(!0),
      [j, q] = h.useState(null),
      [m, S] = h.useState(!1),
      [appleArt, setAppleArt] = h.useState(null),
      [appleBannerErr, setAppleBannerErr] = h.useState(!1),
      [appleLogoErr, setAppleLogoErr] = h.useState(!1),
      [spotifyListeners, setSpotifyListeners] = h.useState(null),
      [spotifyTopCounts, setSpotifyTopCounts] = h.useState({}),
      [releaseYears, setReleaseYears] = h.useState({}),
      [releaseCatalog, setReleaseCatalog] = h.useState(null),
      [avatarLightbox, setAvatarLightbox] = h.useState(!1),
      statsSource = (artSettings == null ? void 0 : artSettings.statsSource) || "spotify",
      ee = h.useCallback(async () => {
        (D(!0), q(null), S(!1), setReleaseCatalog(null));
        try {
          const _ = await f(`/api/artist/${encodeURIComponent(c)}`);
          B(_);
        } catch (_) {
          q(
            (_ == null ? void 0 : _.message) ||
              "Impossible de charger la fiche de l’artiste",
          );
        } finally {
          D(!1);
        }
      }, [f, c]);
    h.useEffect(() => {
      ee();
    }, [ee]);
    h.useEffect(() => {
      setAppleArt(null);
      setAppleBannerErr(!1);
      setAppleLogoErr(!1);
      const name = C == null ? void 0 : C.name;
      if (!name || (artSettings == null ? void 0 : artSettings.appleArtistBranding) === !1) {
        return;
      }
      let cancelled = !1;
      fetch(`/api/apple-artist?name=${encodeURIComponent(name)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && data && data.found) {
            setAppleArt(data);
          }
        })
        .catch(() => {});
      return () => {
        cancelled = !0;
      };
    }, [c, C == null ? void 0 : C.name, artSettings == null ? void 0 : artSettings.appleArtistBranding]);
    h.useEffect(() => {
      setSpotifyListeners(null);
      setSpotifyTopCounts({});
      const name = C == null ? void 0 : C.name;
      if (!name || statsSource !== "spotify") return;
      const ac = new AbortController();
      fetch(`/api/spotify-stats/artist?name=${encodeURIComponent(name)}`, { signal: ac.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!ac.signal.aborted && data && data.found && data.formatted) {
            setSpotifyListeners(data.formatted);
          }
        })
        .catch(() => {});
      if (Array.isArray(C?.top) && C.top.length > 0) {
        fetchSpotifyTrackCounts(C.top, name, ac.signal)
          .then((counts) => {
            if (!ac.signal.aborted && counts) setSpotifyTopCounts(counts);
          })
          .catch(() => {});
      }
      return () => {
        ac.abort();
      };
    }, [c, C == null ? void 0 : C.name, C == null ? void 0 : C.top?.length, statsSource]);
    h.useEffect(() => {
      setReleaseYears({});
      const artistName = C == null ? void 0 : C.name;
      if (!artistName) return;
      const cards = [
        ...(Array.isArray(C?.albums) ? C.albums : []),
        ...(Array.isArray(C?.singles) ? C.singles : []),
      ];
      if (cards.length === 0) return;
      const yearRe = /\b((?:19|20)\d{2})\b/;
      const initial = {};
      const pending = [];
      for (const card of cards) {
        if (!card?.title) continue;
        const cardKey = card?.target?.id || card.title;
        const mSub = String(card.subtitle || "").match(yearRe);
        if (mSub) {
          initial[cardKey] = mSub[1];
          continue;
        }
        const cacheKey = `${artistName.toLowerCase()}|${String(card.title).toLowerCase()}`;
        if (artistDiscogYearCache.has(cacheKey)) {
          const cachedYear = artistDiscogYearCache.get(cacheKey);
          if (cachedYear) initial[cardKey] = cachedYear;
          continue;
        }
        pending.push({ cardKey, title: card.title, cacheKey });
      }
      if (Object.keys(initial).length > 0) setReleaseYears(initial);
      if (pending.length === 0) return;

      const ac = new AbortController();
      let idx = 0;
      const runWorker = async () => {
        while (!ac.signal.aborted && idx < pending.length) {
          const item = pending[idx++];
          try {
            const res = await fetch(
              `/api/release-date?album=${encodeURIComponent(item.title)}&artist=${encodeURIComponent(artistName)}`,
              { signal: ac.signal },
            );
            const data = res.ok ? await res.json().catch(() => null) : null;
            const yr = data?.found && yearRe.test(String(data.year || ""))
              ? String(data.year).match(yearRe)[1]
              : "";
            artistDiscogYearCache.set(item.cacheKey, yr);
            if (!ac.signal.aborted && yr) {
              setReleaseYears((prev) => (prev[item.cardKey] === yr ? prev : { ...prev, [item.cardKey]: yr }));
            }
          } catch {}
        }
      };
      Promise.all(
        Array.from({ length: Math.min(4, pending.length) }, () => runWorker()),
      );
      return () => ac.abort();
    }, [c, C == null ? void 0 : C.name, C == null ? void 0 : C.albums?.length, C == null ? void 0 : C.singles?.length]);
    const formatArtistReleaseCards = (cards) => {
      if (!Array.isArray(cards) || cards.length === 0) return cards;
      const yearRe = /\b((?:19|20)\d{2})\b/;
      return cards.map((card) => {
        if (!card) return card;
        const cardKey = card?.target?.id || card.title;
        const rawSub = String(card.subtitle || "");
        const year = rawSub.match(yearRe)?.[1] || releaseYears[cardKey] || "";
        if (!year) return card;
        const prefixMatch = rawSub.match(/^\s*(Album|Single|EP)\b/i);
        const subtitle = prefixMatch ? `${prefixMatch[1]} • ${year}` : year;
        return { ...card, subtitle, links: [] };
      });
    };
    if (U && !C)
      return i.jsxs("div", {
        className: "page-enter",
        children: [
          i.jsx("div", {
            className: "skeleton-box",
            style: { width: "100%", height: 280, borderRadius: 14 },
          }),
          i.jsx(Fi, { rows: 2 }),
        ],
      });
    if (j && !C)
      return i.jsxs("div", {
        className: "page-enter",
        style: { marginTop: 40, color: "var(--text-dim)" },
        children: [
          i.jsx("div", { style: { marginBottom: 14 }, children: j }),
          i.jsxs("button", {
            type: "button",
            className: "pill",
            onClick: ee,
            children: [i.jsx(Dl, { size: 15 }), "Réessayer"],
          }),
        ],
      });
    if (!C) return null;
    const openAllReleases = async (kind, title, fallbackCards, moreEp) => {
      const baseItems = Array.isArray(fallbackCards) ? fallbackCards : [];
      setReleaseCatalog({
        kind,
        title,
        loading: Boolean(moreEp?.browseId),
        items: baseItems,
      });
      if (!moreEp?.browseId) return;
      try {
        const qs = new URLSearchParams({
          browseId: moreEp.browseId,
          kind,
          artistName: C.name || "",
          artistId: c || "",
        });
        if (moreEp.params) qs.set("params", moreEp.params);
        const data = await f(`/api/artist-releases?${qs.toString()}`);
        const fetched = Array.isArray(data?.items) ? data.items : [];
        setReleaseCatalog((prev) =>
          prev && prev.kind === kind
            ? { ...prev, loading: false, items: fetched.length > 0 ? fetched : prev.items }
            : prev,
        );
      } catch {
        setReleaseCatalog((prev) =>
          prev && prev.kind === kind ? { ...prev, loading: false } : prev,
        );
      }
    };
    if (releaseCatalog) {
      const catalogCards = formatArtistReleaseCards(releaseCatalog.items) || [];
      return i.jsxs("div", {
        className: "page-enter artist-page-v4",
        children: [
          i.jsxs("div", {
            className: "shelf-header",
            style: { marginBottom: 18, alignItems: "center" },
            children: [
              i.jsxs("div", {
                style: { display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" },
                children: [
                  i.jsxs("button", {
                    type: "button",
                    className: "pill",
                    onClick: () => setReleaseCatalog(null),
                    children: [i.jsx(Ec, { size: 15 }), "Retour à ", C.name],
                  }),
                  i.jsx("h1", {
                    className: "page-title",
                    style: { margin: 0, fontSize: 24 },
                    children: `${releaseCatalog.title} (${catalogCards.length})`,
                  }),
                ],
              }),
              releaseCatalog.loading &&
                i.jsx("span", {
                  style: { fontSize: 13, color: "var(--text-dim)" },
                  children: "Chargement complet…",
                }),
            ],
          }),
          i.jsx("div", {
            className: "card-grid",
            children: catalogCards.map((item, idx) =>
              i.jsx(
                vf,
                { card: item },
                `rel-${releaseCatalog.kind}-${item.target?.id || item.title}-${idx}`,
              ),
            ),
          }),
        ],
      });
    }
    const ytBanner = vt($t(C.banner, 1200)),
      appleBanner = !appleBannerErr && (appleArt == null ? void 0 : appleArt.bannerUrl) ? vt(appleArt.bannerUrl) : "",
      ye = appleBanner || ytBanner,
      appleAvatar = (appleArt == null ? void 0 : appleArt.avatarUrl) ? vt(appleArt.avatarUrl) : "",
      appleLogo = !appleLogoErr && (appleArt == null ? void 0 : appleArt.logoUrl) ? vt(appleArt.logoUrl) : "",
      w = m ? C.top : C.top.slice(0, 5),
      listenerText =
        artSettings?.showStreamsAndListeners === !1
          ? null
          : statsSource === "spotify" && spotifyListeners
            ? spotifyListeners
            : C.monthlyListeners
              ? F0(C.monthlyListeners)
              : extractYtmListenerShort(C.monthlyListenerText),
      artistStatLine =
        artSettings?.showStreamsAndListeners === !1
          ? ""
          : [
              listenerText ? `${listenerText} auditeurs mensuels` : null,
              C.subscribers ? `${F0(C.subscribers)} abonnés` : null,
            ]
              .filter(Boolean)
              .join(" • "),
      showAppleBannerVideo = Boolean(
        artSettings?.appleArtistBranding !== !1 &&
          artSettings?.appleBannerVideo !== !1 &&
          appleArt?.bannerVideoUrl,
      );
    return i.jsxs("div", {
      className: "page-enter artist-page-v4",
      children: [
        i.jsxs("div", {
          className: "artist-hero artist-hero-expanded",
          children: [
            ye
              ? i.jsx("img", {
                  src: ye,
                  alt: C.name,
                  draggable: !1,
                  className: appleBanner ? "artist-hero-img is-apple" : "artist-hero-img",
                  onError: appleBanner ? () => setAppleBannerErr(!0) : void 0,
                })
              : i.jsx("div", {
                  style: {
                    width: "100%",
                    height: "100%",
                    background:
                      "linear-gradient(135deg, rgba(255,0,51,0.35), rgba(16,14,22,0.9))",
                  },
                }),
            showAppleBannerVideo &&
              i.jsx(AppleMotionVideo, {
                url: appleArt.bannerVideoUrl,
                fallbackUrl: appleArt.bannerVideoFallbackUrl,
                playing: !0,
                className: "artist-hero-video",
              }),
            i.jsx("div", { className: "artist-hero-scrim" }),
            i.jsxs("div", {
              className: "artist-hero-meta",
              children: [
                i.jsxs("div", {
                  className: "artist-hero-meta-row",
                  children: [
                    appleAvatar &&
                      i.jsx("button", {
                        type: "button",
                        className: "artist-hero-avatar-btn",
                        title: `Agrandir la photo de ${C.name}`,
                        "aria-label": `Agrandir la photo de ${C.name}`,
                        onClick: () => setAvatarLightbox(!0),
                        children: i.jsx("img", {
                          src: appleAvatar,
                          alt: C.name,
                          draggable: !1,
                          className: "artist-hero-avatar",
                          onError: (ev) => {
                            ev.currentTarget.style.display = "none";
                          },
                        }),
                      }),
                    i.jsxs("div", {
                      className: "artist-hero-title-col",
                      children: [
                        appleLogo
                          ? i.jsx("img", {
                              src: appleLogo,
                              alt: C.name,
                              draggable: !1,
                              className: "artist-hero-logo",
                              onError: () => setAppleLogoErr(!0),
                            })
                          : i.jsx("h1", {
                              className: "artist-hero-name",
                              children: C.name,
                            }),
                        artistStatLine
                          ? i.jsx("div", {
                              className: "artist-hero-subs",
                              children: artistStatLine,
                            })
                          : null,
                      ],
                    }),
                  ],
                }),
                (C.top.length > 0 || C.topPlaylist) &&
                  i.jsxs("div", {
                    className: "artist-hero-actions",
                    children: [
                      i.jsxs("button", {
                        type: "button",
                        className: "pill primary",
                        onClick: () => {
                          C.top.length > 0
                            ? y(C.top, 0)
                            : C.topPlaylist &&
                              b({ page: "playlist", id: C.topPlaylist });
                        },
                        children: [
                          i.jsx(rl, { size: 16, fill: "currentColor", strokeWidth: 0 }),
                          "Lecture",
                        ],
                      }),
                      C.top.length > 0 &&
                        i.jsxs(i.Fragment, {
                          children: [
                            i.jsxs("button", {
                              type: "button",
                              className: "pill artist-hero-pill",
                              onClick: () => y(Ga(C.top), 0),
                              children: [i.jsx(zn, { size: 15 }), "Lecture aléatoire"],
                            }),
                            i.jsxs("button", {
                              type: "button",
                              className: "pill artist-hero-pill",
                              onClick: () => o(C.top[0]),
                              children: [i.jsx(Oc, { size: 15 }), "Radio"],
                            }),
                          ],
                        }),
                    ],
                  }),
              ],
            }),
          ],
        }),
        avatarLightbox &&
          appleAvatar &&
          i.jsx("div", {
            className: "modal-backdrop",
            onClick: () => setAvatarLightbox(!1),
            children: i.jsxs("div", {
              className: "artist-avatar-lightbox",
              onClick: (ev) => ev.stopPropagation(),
              children: [
                i.jsx("img", {
                  src: appleAvatar,
                  alt: C.name,
                  draggable: !1,
                  className: "artist-avatar-lightbox-img",
                }),
                i.jsx("div", {
                  className: "artist-avatar-lightbox-name",
                  children: C.name,
                }),
              ],
            }),
          }),
        C.top.length > 0 &&
          i.jsxs("section", {
            className: "shelf artist-top-shelf",
            children: [
              i.jsxs("div", {
                className: "shelf-header",
                children: [
                  i.jsx("h2", {
                    className: "shelf-title",
                    children: "Titres populaires",
                  }),
                  C.top.length > 5 &&
                    !m &&
                    i.jsxs("button", {
                      type: "button",
                      className: "pill",
                      style: { height: 32, padding: "0 14px", fontSize: 13 },
                      onClick: () => S(!0),
                      children: ["Tout afficher (", C.top.length, ")"],
                    }),
                  C.topPlaylist &&
                    i.jsxs("button", {
                      type: "button",
                      className: "pill",
                      style: { height: 32, padding: "0 14px", fontSize: 13 },
                      onClick: () => b({ page: "playlist", id: C.topPlaylist }),
                      children: ["Ouvrir la playlist", i.jsx(tu, { size: 15 })],
                    }),
                ],
              }),
              w.map((_, ue) =>
                i.jsx(
                  ai,
                  {
                    track:
                      statsSource === "spotify" && spotifyTopCounts[_.id]
                        ? { ..._, playsText: spotifyTopCounts[_.id] }
                        : _,
                    index: ue,
                    showAlbum: !0,
                    showPlays: !0,
                    onPlay: () => y(C.top, ue),
                  },
                  `${_.id}-${ue}`,
                ),
              ),
            ],
          }),
        i.jsx(ua, {
          title: "Albums",
          cards: formatArtistReleaseCards(C.albums),
          onTitleClick: () => openAllReleases("album", "Albums", C.albums, C.albumsMore),
        }),
        i.jsx(ua, {
          title: "Singles et EP",
          cards: formatArtistReleaseCards(C.singles),
          onTitleClick: () => openAllReleases("single", "Singles et EP", C.singles, C.singlesMore),
        }),
        i.jsx(ua, { title: "Playlists associées", cards: C.playlists }),
        i.jsx(ua, { title: "Les fans aiment aussi", cards: C.similar }),
        C.description &&
          i.jsxs("section", {
            className: "shelf",
            style: { maxWidth: 740 },
            children: [
              i.jsxs("h2", {
                className: "shelf-title",
                style: { marginBottom: 10 },
                children: ["À propos de ", C.name],
              }),
              i.jsx("p", {
                style: {
                  fontSize: 14,
                  lineHeight: 1.6,
                  color: "var(--text-dim)",
                  whiteSpace: "pre-line",
                },
                children: C.description,
              }),
            ],
          }),
      ],
    });
  },
  q0 = ({ id: c, kind: f }) => {
    const {
        apiFetch: y,
        accountRevision: o,
        accountProfile: b,
        openAccountModal: C,
        settings: B,
        likedTracks: U,
        likedMeta: D,
        likedSyncing: j,
        likedLoadingMore: q,
        refreshLikedTracks: m,
        loadMoreLikedTracks: S,
        localPlaylists: ee,
        deleteLocalPlaylist: ye,
        back: w,
        playTracks: _,
        playCollection: ue,
        togglePlay: se,
        currentTrack: P,
        playback: pe,
        startRadio: Te,
        toggleSaveCard: de,
        isCardSaved: I,
        showToast: O,
        requestConfirm,
        downloadTrackOffline: proDownloadTrackOffline,
        refreshOfflineList: proRefreshOfflineList,
      } = bt(),
      [H, ie] = h.useState(null),
      [albumMotion, setAlbumMotion] = h.useState(null),
      [releaseDateInfo, setReleaseDateInfo] = h.useState(null),
      [ve, te] = h.useState(!1),
      [Ce, G] = h.useState(!1),
      [oe, L] = h.useState(!1),
      [X, ce] = h.useState(null),
      [Se, Ee] = h.useState(!1),
      [De, He] = h.useState(""),
      [proSortBy, setProSortBy] = h.useState("default"),
      [proDedupe, setProDedupe] = h.useState(!1),
      [spotifyTrackCounts, setSpotifyTrackCounts] = h.useState({}),
      spotifyFetchedIdsRef = h.useRef(new Set()),
      spotifyAlbumFetchedRef = h.useRef(""),
      statsSource = (B == null ? void 0 : B.statsSource) || "spotify",
      le = Ji.useRef(0),
      p = c.replace(/^VL/, ""),
      A = f === "playlist" && (p === "LM" || p === "FEmusic_liked_videos"),
      ne = h.useMemo(
        () => (c.startsWith("local:") && ee.find((he) => he.id === c)) || null,
        [c, ee],
      ),
      fe = h.useCallback(async () => {
        const he = ++le.current;
        if ((L(!1), A)) {
          if ((ie(null), te(!1), Ee(!1), He(""), !B.ytmCookie.trim())) {
            ce(null);
            return;
          }
          ce(null);
          try {
            await m();
          } catch (xe) {
            le.current === he &&
              ce(
                (xe == null ? void 0 : xe.message) ||
                  "Impossible de charger vos titres aimés YouTube Music",
              );
          }
          return;
        }
        if (c.startsWith("local:")) {
          (ie(null), te(!1));
          return;
        }
        (ie(null), te(!0), ce(null), Ee(!1), He(""));
        try {
          const xe =
              f === "album"
                ? `/api/album/${encodeURIComponent(c)}`
                : `/api/playlist/${encodeURIComponent(c)}`,
            we = await y(xe);
          if (le.current !== he) return;
          ie(we);
        } catch (xe) {
          le.current === he &&
            ce(
              (xe == null ? void 0 : xe.message) ||
                "Impossible de charger la collection",
            );
        } finally {
          le.current === he && te(!1);
        }
      }, [y, c, f, A, o, B.ytmCookie, m]);
    h.useEffect(() => {
      fe();
    }, [fe]);
    h.useEffect(() => {
      const onTrackRemoved = (ev) => {
        const d = ev?.detail;
        if (!d) return;
        const pid = String(d.playlistId || "").replace(/^VL/, "");
        if (pid !== p && d.playlistId !== c) return;
        ie((prev) => {
          if (!prev || !Array.isArray(prev.tracks)) return prev;
          let dropped = false;
          const nextTracks = prev.tracks.filter((tr) => {
            if (dropped) return true;
            if (d.setVideoId && tr.setVideoId === d.setVideoId) {
              dropped = true;
              return false;
            }
            if (!d.setVideoId && tr.id === d.videoId) {
              dropped = true;
              return false;
            }
            return true;
          });
          return nextTracks.length !== prev.tracks.length
            ? {
                ...prev,
                tracks: nextTracks,
                count: typeof prev.count === "number" ? Math.max(0, prev.count - 1) : prev.count,
              }
            : prev;
        });
      };
      window.addEventListener("ytm:playlist-track-removed", onTrackRemoved);
      return () => window.removeEventListener("ytm:playlist-track-removed", onTrackRemoved);
    }, [c, p]);
    const Q = H ? `${H.id}:${H.isAlbum ? "album" : "pl"}` : "",
      re = !!(H != null && H.continuation),
      ae = Ji.useRef(null);
    ((ae.current = (H == null ? void 0 : H.continuation) ?? null),
      h.useEffect(() => {
        const he = ae.current;
        if (A || c.startsWith("local:") || !Q || !re || !he || oe) return;
        let xe = !1;
        const we = le.current,
          yt = new Set();
        let Tt = he;
        return (
          (async () => {
            G(!0);
            try {
              for (let ca = 0; ca < 45 && Tt && !yt.has(Tt); ca += 1) {
                if (
                  xe ||
                  le.current !== we ||
                  (yt.add(Tt),
                  await new Promise((Yt) => setTimeout(Yt, 90)),
                  xe || le.current !== we)
                )
                  return;
                const nl = await y(
                  `/api/playlist/${encodeURIComponent(c)}?continuation=${encodeURIComponent(Tt)}`,
                );
                if (xe || le.current !== we) return;
                const il = Array.isArray(nl == null ? void 0 : nl.tracks)
                    ? nl.tracks
                    : [],
                  ol = (nl == null ? void 0 : nl.continuation) ?? null;
                let Bt = 0;
                if (
                  (ie((Yt) => {
                    if (!Yt) return Yt;
                    const Ut = Yt.isAlbum
                      ? il.map((Ct) => ({
                          ...Ct,
                          thumbs: Ct.thumbs.length > 0 ? Ct.thumbs : Yt.thumbs,
                          artists:
                            Ct.artists.length > 0 ? Ct.artists : Yt.artists,
                          album: Ct.album || { name: Yt.title, id: Yt.id },
                        }))
                      : il;
                    Bt = Ut.length;
                    const Wi =
                        Ut.length > 0 ? [...Yt.tracks, ...Ut] : Yt.tracks,
                      fl = !ol || yt.has(ol) || (il.length === 0 && !ol);
                    return { ...Yt, tracks: Wi, continuation: fl ? null : ol };
                  }),
                  !ol || yt.has(ol) || (il.length === 0 && Bt === 0))
                ) {
                  Tt = null;
                  break;
                }
                Tt = ol;
              }
            } catch {
              !xe && le.current === we && L(!0);
            } finally {
              !xe && le.current === we && G(!1);
            }
          })(),
          () => {
            xe = !0;
          }
        );
      }, [y, oe, re, c, A, Q]));
    const Y = h.useMemo(() => {
        var he, xe;
        if (A) {
          const we = D.count !== null ? Math.max(U.length, D.count) : U.length,
            yt =
              b.signedIn && D.thumbs.length > 0
                ? D.thumbs
                : b.signedIn
                  ? ((he = U[0]) == null ? void 0 : he.thumbs) || []
                  : [];
          return {
            id: "LM",
            isAlbum: !1,
            saveId: null,
            title: (b.signedIn && D.title) || "Titres aimés",
            subtitle: b.signedIn
              ? b.name
                ? `${b.name} • Playlist officielle YouTube Music`
                : D.subtitle || "Playlist officielle • YouTube Music"
              : "Playlist officielle YouTube Music • Connexion requise",
            artists: [],
            description: b.signedIn
              ? "Playlist officielle synchronisée en temps réel avec YouTube Music. Chaque étoile ajoute ou retire le titre directement sur votre compte."
              : "Connectez votre compte Google pour afficher et synchroniser vos vrais titres aimés YouTube Music.",
            thumbs: yt,
            tracks: U,
            count: we,
            owned: !0,
            continuation: D.continuation,
          };
        }
        return c.startsWith("local:")
          ? ne
            ? {
                id: ne.id,
                isAlbum: !1,
                saveId: null,
                title: ne.title,
                subtitle: "Playlist locale",
                artists: [],
                description: ne.description || null,
                thumbs:
                  ((xe = ne.tracks[0]) == null ? void 0 : xe.thumbs) || [],
                tracks: ne.tracks.map((we, yt) => ({ ...we, trackNr: yt + 1 })),
                count: ne.tracks.length,
                owned: !0,
                continuation: null,
              }
            : null
          : H;
      }, [A, c, ne, U, D, b.signedIn, b.name, H]),
      fullSortedTracks = h.useMemo(() => {
        if (!Y) return [];
        return sortAndFilterPlaylistTracks(Y.tracks || [], proSortBy, proDedupe);
      }, [Y, proSortBy, proDedupe]),
      be = h.useMemo(() => {
        if (!fullSortedTracks.length) return [];
        const he = De.trim().toLowerCase();
        if (!he) return fullSortedTracks;
        return fullSortedTracks.filter((xe) => {
          var we;
          return (
            xe.title.toLowerCase().includes(he) ||
            xe.artists.some((yt) => yt.name.toLowerCase().includes(he)) ||
            (((we = xe.album) == null ? void 0 : we.name) || "")
              .toLowerCase()
              .includes(he)
          );
        });
      }, [fullSortedTracks, De]);
    h.useEffect(() => {
      spotifyFetchedIdsRef.current.clear();
      spotifyAlbumFetchedRef.current = "";
      setSpotifyTrackCounts({});
      setAlbumMotion(null);
      setReleaseDateInfo(null);
    }, [c, Y == null ? void 0 : Y.id, statsSource]);
    h.useEffect(() => {
      if (!(Y != null && Y.isAlbum && Y.title)) return;
      const artistName =
        Array.isArray(Y.artists) && Y.artists.length > 0
          ? Y.artists[0].name
          : Y.subtitle || "";
      const ac = new AbortController();
      if (B?.appleMotionArtwork !== !1) {
        fetch(
          `/api/apple-motion?album=${encodeURIComponent(Y.title)}&title=${encodeURIComponent(Y.title)}&artist=${encodeURIComponent(artistName)}`,
          { signal: ac.signal },
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!ac.signal.aborted && data?.found && data?.url) {
              setAlbumMotion(data);
            }
          })
          .catch(() => {});
      }
      if (B?.showReleaseDates !== !1) {
        fetch(
          `/api/release-date?album=${encodeURIComponent(Y.title)}&artist=${encodeURIComponent(artistName)}`,
          { signal: ac.signal },
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!ac.signal.aborted && data?.found) {
              setReleaseDateInfo(data);
            }
          })
          .catch(() => {});
      }
      return () => ac.abort();
    }, [Y == null ? void 0 : Y.id, Y == null ? void 0 : Y.isAlbum, Y == null ? void 0 : Y.title, B?.appleMotionArtwork, B?.showReleaseDates]);
    h.useEffect(() => {
      if (statsSource !== "spotify" || !(Y != null && Y.tracks && Y.tracks.length > 0)) {
        return;
      }
      const ac = new AbortController();
      const tracksList = Y.tracks;
      const run = async () => {
        if (Y.isAlbum && spotifyAlbumFetchedRef.current !== Y.id) {
          const artistName =
            Array.isArray(Y.artists) && Y.artists.length > 0
              ? Y.artists[0].name
              : Y.subtitle || "";
          try {
            const res = await fetch(
              `/api/spotify-stats/album?title=${encodeURIComponent(Y.title || "")}&artist=${encodeURIComponent(artistName)}`,
              { signal: ac.signal },
            );
            const data = res.ok ? await res.json().catch(() => null) : null;
            if (ac.signal.aborted) return;
            spotifyAlbumFetchedRef.current = Y.id;
            if (data?.configured === false) return;
            if (data?.found && data.tracks) {
              const mapped = {};
              for (const tr of tracksList) {
                const hit = lookupAlbumStatsMap(data.tracks, tr.title);
                if (hit && tr.id) {
                  mapped[tr.id] = hit;
                  spotifyFetchedIdsRef.current.add(tr.id);
                }
              }
              if (Object.keys(mapped).length > 0) {
                setSpotifyTrackCounts((prev) => ({ ...prev, ...mapped }));
              }
            }
          } catch {}
        }
        if (ac.signal.aborted) return;
        const missing = tracksList.filter(
          (tr) => tr?.id && tr?.title && !spotifyFetchedIdsRef.current.has(tr.id),
        );
        if (missing.length === 0) return;
        const albumArtist =
          Array.isArray(Y.artists) && Y.artists.length > 0 ? Y.artists[0].name : "";
        const counts = await fetchSpotifyTrackCounts(missing, albumArtist, ac.signal);
        if (ac.signal.aborted) return;
        for (const tr of missing) spotifyFetchedIdsRef.current.add(tr.id);
        if (Object.keys(counts).length > 0) {
          setSpotifyTrackCounts((prev) => ({ ...prev, ...counts }));
        }
      };
      run().catch(() => {});
      return () => {
        ac.abort();
      };
    }, [
      statsSource,
      Y == null ? void 0 : Y.id,
      Y == null ? void 0 : Y.isAlbum,
      Y == null ? void 0 : Y.title,
      Y == null ? void 0 : Y.tracks?.length,
    ]);
    const Xe = async () => {
        if (A) {
          await S();
          return;
        }
        if (!(H != null && H.continuation) || Ce) return;
        const he = le.current;
        (L(!1), G(!0));
        try {
          const xe = await y(
            `/api/playlist/${encodeURIComponent(c)}?continuation=${encodeURIComponent(H.continuation)}`,
          );
          if (le.current !== he) return;
          ie((we) => {
            if (!we) return we;
            const yt = we.isAlbum
              ? (xe.tracks || []).map((Tt) => ({
                  ...Tt,
                  thumbs: Tt.thumbs.length > 0 ? Tt.thumbs : we.thumbs,
                  artists: Tt.artists.length > 0 ? Tt.artists : we.artists,
                  album: Tt.album || { name: we.title, id: we.id },
                }))
              : xe.tracks || [];
            return {
              ...we,
              tracks: [...we.tracks, ...yt],
              continuation: xe.continuation,
            };
          });
        } catch {
          L(!0);
        } finally {
          le.current === he && G(!1);
        }
      };
    if (
      (ve || (A && j && U.length === 0)) &&
      (!Y || A) &&
      (ve || (A && b.signedIn && j && U.length === 0))
    )
      return i.jsx("div", {
        className: "page-enter",
        children: i.jsx(Fi, { rows: 2, cardSize: 220 }),
      });
    if (X && (!Y || (A && U.length === 0)))
      return i.jsxs("div", {
        className: "page-enter",
        style: { marginTop: 40, color: "var(--text-dim)" },
        children: [
          i.jsx("div", { style: { marginBottom: 14 }, children: X }),
          i.jsxs("div", {
            style: { display: "flex", gap: 10, flexWrap: "wrap" },
            children: [
              i.jsxs("button", {
                type: "button",
                className: "pill",
                onClick: fe,
                children: [i.jsx(Dl, { size: 15 }), "Réessayer"],
              }),
              A &&
                i.jsxs("button", {
                  type: "button",
                  className: "pill primary",
                  onClick: () => C("login"),
                  children: [
                    i.jsx(ei, { size: 15 }),
                    "Se connecter avec Google",
                  ],
                }),
            ],
          }),
        ],
      });
    if (!Y)
      return i.jsx("div", {
        className: "page-enter",
        style: { marginTop: 40, color: "var(--text-dim)" },
        children: "Playlist introuvable.",
      });
    const pl = Y.tracks.reduce((he, xe) => he + (xe.duration || 0), 0),
      Dt = vt($t(Y.thumbs, 544)),
      jt = P && Y.tracks.some((he) => he.id === P.id) && pe.playing,
      mt = Y.isAlbum
        ? { kind: "album", id: Y.id }
        : { kind: "playlist", id: Y.id },
      Ge = I(mt),
      kt = {
        title: Y.title,
        subtitle: Y.subtitle,
        thumbs: Y.thumbs,
        target: mt,
        round: !1,
        links: Y.artists,
      },
      Et = A ? D.continuation : H == null ? void 0 : H.continuation,
      Lt = A ? q : Ce,
      Ht =
        Y.count !== null && Y.count > Y.tracks.length
          ? Y.count
          : Y.tracks.length,
      Ul = Et
        ? {
            collectionId: A ? "LM" : Y.id,
            continuation: Et,
            isLiked: A,
            isAlbum: Y.isAlbum,
            albumTitle: Y.title,
            albumThumbs: Y.thumbs,
            albumArtists: Y.artists,
          }
        : void 0;
    return i.jsxs("div", {
      className: "page-enter",
      children: [
        i.jsxs("div", {
          style: {
            display: "flex",
            flexWrap: "wrap",
            gap: 28,
            alignItems: "flex-end",
            marginTop: 12,
          },
          children: [
            i.jsxs("div", {
              style: {
                position: "relative",
                width: 232,
                height: 232,
                borderRadius: "calc(var(--card-radius) + 4px)",
                overflow: "hidden",
                flexShrink: 0,
                boxShadow: "0 18px 44px rgba(0,0,0,0.46)",
                background: A
                  ? "linear-gradient(135deg, #ff0033 0%, #7c183c 100%)"
                  : "rgba(var(--glass-rgb), 0.08)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              },
              children: [
                A && !Dt
                  ? i.jsx(Sf, {
                      size: 82,
                      fill: "#ffffff",
                      color: "#ffffff",
                      strokeWidth: 0,
                    })
                  : Dt
                    ? i.jsx("img", {
                        src: Dt,
                        alt: Y.title,
                        draggable: !1,
                        style: {
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                        },
                      })
                    : i.jsx(Ta, {
                        size: 64,
                        style: { color: "var(--text-faint)" },
                      }),
                Y.isAlbum &&
                  B?.appleMotionArtwork !== !1 &&
                  albumMotion?.url &&
                  i.jsx(AppleMotionVideo, {
                    url: albumMotion.url,
                    fallbackUrl: albumMotion.fallbackUrl,
                    playing: !0,
                    className: "album-cover-motion-video",
                  }),
              ],
            }),
            i.jsxs("div", {
              style: { flex: 1, minWidth: 260, paddingBottom: 4 },
              children: [
                i.jsx("div", {
                  style: {
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "var(--text-dim)",
                    marginBottom: 6,
                  },
                  children: Y.isAlbum
                    ? "Album"
                    : A
                      ? "Playlist officielle YouTube Music"
                      : "Playlist",
                }),
                i.jsx("h1", {
                  style: {
                    fontSize: "clamp(28px, 4vw, 42px)",
                    fontWeight: 800,
                    letterSpacing: "-0.025em",
                    lineHeight: 1.1,
                  },
                  children: Y.title,
                }),
                i.jsx("div", {
                  style: {
                    marginTop: 8,
                    fontSize: 15,
                    color: "var(--text-dim)",
                  },
                  children:
                    Y.artists.length > 0
                      ? i.jsx(li, { artists: Y.artists, fallback: Y.subtitle })
                      : i.jsx("span", { children: Y.subtitle }),
                }),
                i.jsxs("div", {
                  style: {
                    marginTop: 4,
                    fontSize: 13.5,
                    color: "var(--text-faint)",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  },
                  children: [
                    i.jsxs("span", {
                      children: [
                        Ht,
                        " ",
                        Ht === 1 ? "titre" : "titres",
                        Y.tracks.length < Ht
                          ? ` (${Y.tracks.length} chargés)`
                          : "",
                        pl > 0
                          ? ` • ${Math.max(1, Math.round(pl / 60))} min`
                          : "",
                      ],
                    }),
                    Et &&
                      Lt &&
                      i.jsxs("span", {
                        style: {
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          fontSize: 12,
                          color: "var(--text-dim)",
                        },
                        children: [
                          i.jsx(al, {
                            size: 13,
                            style: { animation: "bcSpin 1s linear infinite" },
                          }),
                          "Chargement complet…",
                        ],
                      }),
                  ],
                }),
                Y.description &&
                  i.jsx("p", {
                    style: {
                      marginTop: 8,
                      fontSize: 13.5,
                      color: "var(--text-dim)",
                      maxWidth: 680,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    },
                    children: Y.description,
                  }),
                i.jsxs("div", {
                  style: {
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 10,
                    marginTop: 18,
                  },
                  children: [
                    A && !b.signedIn
                      ? i.jsxs("button", {
                          type: "button",
                          className: "pill primary",
                          onClick: () => C("login"),
                          children: [
                            i.jsx(ei, { size: 16 }),
                            "Se connecter avec Google",
                          ],
                        })
                      : i.jsx("button", {
                          type: "button",
                          className: "pill primary",
                          disabled: Y.tracks.length === 0,
                          onClick: () => {
                            jt ? se() : Y.tracks.length && _(Y.tracks, 0, Ul);
                          },
                          children: jt
                            ? i.jsxs(i.Fragment, {
                                children: [
                                  i.jsx(_c, {
                                    size: 16,
                                    fill: "currentColor",
                                    strokeWidth: 0,
                                  }),
                                  "Pause",
                                ],
                              })
                            : i.jsxs(i.Fragment, {
                                children: [
                                  i.jsx(rl, {
                                    size: 16,
                                    fill: "currentColor",
                                    strokeWidth: 0,
                                  }),
                                  "Lecture",
                                ],
                              }),
                        }),
                    i.jsx("button", {
                      type: "button",
                      className: "circle-action-btn",
                      disabled: Y.tracks.length === 0,
                      title: "Lecture aléatoire",
                      "aria-label": "Lecture aléatoire",
                      onClick: () => {
                        Y.tracks.length &&
                          (Et && !c.startsWith("local:")
                            ? ue(mt, !0)
                            : _(Ga(Y.tracks), 0));
                      },
                      children: i.jsx(zn, { size: 16 }),
                    }),
                    Y.tracks.length > 0 &&
                      i.jsx("button", {
                        type: "button",
                        className: "circle-action-btn",
                        title: "Démarrer la radio",
                        "aria-label": "Démarrer la radio",
                        onClick: () => Te(Y.tracks[0]),
                        children: i.jsx(Oc, { size: 16 }),
                      }),
                    Y.tracks.length > 0 &&
                      i.jsx("button", {
                        type: "button",
                        className: "circle-action-btn",
                        title: `Tout télécharger (${Math.min(be.length, 50)})`,
                        "aria-label": "Tout télécharger",
                        onClick: async () => {
                          const batch = be.slice(0, 50);
                          O(`Mise en file de ${batch.length} téléchargements hors-ligne…`);
                          for (const tr of batch) {
                            await fetch("/api/offline/download", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ track: tr }),
                            }).catch(() => {});
                          }
                          setTimeout(() => proRefreshOfflineList?.(), 2000);
                        },
                        children: i.jsx(Ws, { size: 16 }),
                      }),
                    i.jsx("button", {
                      type: "button",
                      className: `circle-action-btn${Se ? " active" : ""}`,
                      title: "Rechercher dans la liste",
                      "aria-label": "Rechercher dans la liste",
                      onClick: () => {
                        (Ee((he) => !he), He(""));
                      },
                      children: i.jsx(Pn, { size: 16 }),
                    }),
                    A &&
                      b.signedIn &&
                      i.jsx("button", {
                        type: "button",
                        className: "circle-action-btn",
                        disabled: j,
                        title: "Actualiser depuis YouTube Music",
                        "aria-label": "Actualiser depuis YouTube Music",
                        onClick: () =>
                          m().catch((he) =>
                            O(
                              (he == null ? void 0 : he.message) ||
                                "Impossible de synchroniser les titres aimés",
                            ),
                          ),
                        children: i.jsx(Dl, {
                          size: 16,
                          style: j
                            ? { animation: "bcSpin 1s linear infinite" }
                            : void 0,
                        }),
                      }),
                    !A &&
                      !c.startsWith("local:") &&
                      i.jsx("button", {
                        type: "button",
                        className: `circle-action-btn${Ge ? " active" : ""}`,
                        title: Ge
                          ? "Retirer de la bibliothèque"
                          : "Enregistrer dans la bibliothèque",
                        "aria-label": Ge
                          ? "Enregistré dans la bibliothèque"
                          : "Enregistrer dans la bibliothèque",
                        onClick: () => de(kt),
                        style: { color: Ge ? "var(--accent)" : void 0 },
                        children: Ge
                          ? i.jsx(of, { size: 17 })
                          : i.jsx(B0, { size: 16 }),
                      }),
                    !c.startsWith("local:") &&
                      i.jsx("button", {
                        type: "button",
                        className: "circle-action-btn",
                        title: "Ouvrir sur YouTube Music",
                        "aria-label": "Ouvrir sur YouTube Music",
                        onClick: () =>
                          window.open(
                            `https://music.youtube.com/playlist?list=${encodeURIComponent(A ? "LM" : p)}`,
                            "_blank",
                            "noopener",
                          ),
                        children: i.jsx(eu, { size: 16 }),
                      }),
                    !Y.isAlbum &&
                      !A &&
                      (c.startsWith("local:") || b.signedIn) &&
                      i.jsx("button", {
                        type: "button",
                        className: "circle-action-btn",
                        title: "Supprimer la playlist",
                        "aria-label": "Supprimer la playlist",
                        onClick: async () => {
                          if (c.startsWith("local:")) {
                            const ok = await requestConfirm({
                              title: "Supprimer la playlist ?",
                              message: `Supprimer la playlist locale « ${Y.title} » ?`,
                              confirmLabel: "Supprimer",
                              cancelLabel: "Annuler",
                              danger: !0,
                            });
                            if (ok) {
                              (ye(c), w());
                            }
                            return;
                          }
                          const okRemote = await requestConfirm({
                            title: "Supprimer la playlist ?",
                            message: `Supprimer définitivement la playlist « ${Y.title} » sur YouTube Music ?`,
                            confirmLabel: "Supprimer",
                            cancelLabel: "Annuler",
                            danger: !0,
                          });
                          if (!okRemote) {
                            return;
                          }
                          try {
                            await y("/api/ytm/playlists/delete", {
                              method: "POST",
                              body: JSON.stringify({ playlistId: p }),
                            });
                            notifyLibraryCatalogMutated();
                            O("Playlist supprimée de YouTube Music");
                            w();
                          } catch (err) {
                            O(err?.message || "Impossible de supprimer la playlist");
                          }
                        },
                        children: i.jsx(Uc, { size: 16 }),
                      }),
                    !Y.isAlbum &&
                      fullSortedTracks.length > 0 &&
                      i.jsx(PlaylistToolbar, {
                        tracks: fullSortedTracks,
                        sortBy: proSortBy,
                        setSortBy: setProSortBy,
                        dedupe: proDedupe,
                        setDedupe: setProDedupe,
                      }),
                  ],
                }),
              ],
            }),
          ],
        }),
        Se &&
          i.jsxs("div", {
            className: "search-input-box",
            style: { maxWidth: 420, marginTop: 18, height: 40 },
            children: [
              i.jsx(Pn, { size: 16, style: { color: "var(--text-dim)" } }),
              i.jsx("input", {
                type: "text",
                placeholder: "Filtrer les titres ou artistes…",
                value: De,
                autoFocus: !0,
                onChange: (he) => He(he.target.value),
                style: { fontSize: 14.5 },
              }),
              De &&
                i.jsx("button", {
                  type: "button",
                  className: "icon-circle-btn",
                  onClick: () => He(""),
                  "aria-label": "Effacer le filtre",
                  children: i.jsx(ni, { size: 14 }),
                }),
            ],
          }),
        i.jsx("div", {
          style: { marginTop: 18 },
          children:
            be.length === 0
              ? i.jsx("div", {
                  style: {
                    padding: "32px 4px",
                    color: "var(--text-faint)",
                    fontSize: 14.5,
                  },
                  children: De
                    ? "Aucun titre correspondant."
                    : A && !b.signedIn
                      ? "Connectez votre compte Google pour afficher vos titres aimés YouTube Music."
                      : A
                        ? "Aucun titre aimé sur cette chaîne YouTube Music pour l’instant. Cliquez sur l’étoile d’un titre pour l’ajouter."
                        : "Aucun titre dans cette collection pour l’instant.",
                })
              : be.map((he, xe) =>
                  i.jsx(
                    ai,
                    {
                      track:
                        statsSource === "spotify" && spotifyTrackCounts[he.id]
                          ? { ...he, playsText: spotifyTrackCounts[he.id] }
                          : he,
                      index: xe,
                      showNumber: !0,
                      showThumb: !Y.isAlbum,
                      showAlbum: !Y.isAlbum,
                      showPlays: B?.showStreamsAndListeners !== !1,
                      playlistContextId: !Y.isAlbum && !A ? c : void 0,
                      onPlay: () => {
                        const targetIdx = fullSortedTracks.findIndex(
                          (trItem) =>
                            trItem === he ||
                            (trItem.id === he.id &&
                              (!he.setVideoId || trItem.setVideoId === he.setVideoId)),
                        );
                        _(fullSortedTracks, targetIdx >= 0 ? targetIdx : xe, Ul);
                      },
                    },
                    `${he.id}-${xe}`,
                  ),
                ),
        }),
        Y.isAlbum &&
          B?.showReleaseDates !== !1 &&
          (releaseDateInfo?.formattedDate || Y.year) &&
          i.jsxs("div", {
            className: "album-release-footer",
            children: [
              i.jsx("div", {
                className: "album-release-date",
                children: `Sorti le ${releaseDateInfo?.formattedDate || Y.year}`,
              }),
              releaseDateInfo?.recordLabel &&
                i.jsx("div", {
                  className: "album-release-label",
                  children: releaseDateInfo.recordLabel,
                }),
            ],
          }),
        Et &&
          i.jsx("div", {
            style: { marginTop: 22, display: "flex", justifyContent: "center" },
            children: Lt
              ? i.jsxs("div", {
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 13,
                    color: "var(--text-dim)",
                    padding: "6px 14px",
                  },
                  children: [
                    i.jsx(al, {
                      size: 15,
                      style: { animation: "bcSpin 1s linear infinite" },
                    }),
                    "Chargement des titres suivants… (",
                    Y.tracks.length,
                    Ht > Y.tracks.length ? ` / ${Ht}` : "",
                    ")",
                  ],
                })
              : i.jsx("button", {
                  type: "button",
                  className: "pill",
                  onClick: Xe,
                  children: "Charger plus de titres",
                }),
          }),
        Y.isAlbum &&
          Array.isArray(Y.otherVersions) &&
          Y.otherVersions.length > 0 &&
          i.jsx("div", {
            style: { marginTop: 32 },
            children: i.jsx(ua, {
              title: "Autres versions",
              cards: Y.otherVersions,
            }),
          }),
      ],
    });
  },
  Nf = ({
    title: c,
    strapline: f,
    tracks: y,
    rows: o = 4,
    startRadioOnClick: b = !0,
    onReachEnd: C,
  }) => {
    const { startRadio: B, playTracks: U } = bt(),
      D = h.useRef(null),
      j = h.useMemo(() => {
        const m = [],
          S = Math.max(1, o);
        for (let ee = 0; ee < y.length; ee += S) m.push(y.slice(ee, ee + S));
        return m;
      }, [y, o]);
    if (!y || y.length === 0) return null;
    const q = (m) => {
      const S = D.current;
      if (!S) return;
      const ee = Math.max(330, Math.floor(S.clientWidth * 0.72));
      if (
        (S.scrollBy({ left: m * ee, behavior: "smooth" }),
        m === 1 && C && S.scrollLeft + S.clientWidth + ee >= S.scrollWidth - 80)
      ) {
        const ye = y[y.length - 1];
        ye && C(ye.id);
      }
    };
    return i.jsxs("section", {
      className: "shelf",
      children: [
        i.jsxs("div", {
          className: "shelf-header",
          children: [
            i.jsxs("div", {
              style: { minWidth: 0 },
              children: [
                f && i.jsx("div", { className: "shelf-strap", children: f }),
                i.jsxs("div", {
                  style: { display: "flex", alignItems: "center", gap: 12 },
                  children: [
                    i.jsx("h2", { className: "shelf-title", children: c }),
                    i.jsxs("button", {
                      type: "button",
                      className: "pill",
                      style: { height: 30, padding: "0 12px", fontSize: 12.5 },
                      onClick: () => U(y, 0),
                      children: [
                        i.jsx(rl, {
                          size: 12,
                          fill: "currentColor",
                          strokeWidth: 0,
                        }),
                        "Tout lire",
                      ],
                    }),
                  ],
                }),
              ],
            }),
            j.length > 1 &&
              i.jsxs("div", {
                className: "shelf-nav",
                children: [
                  i.jsx("button", {
                    type: "button",
                    className: "shelf-arrow",
                    "aria-label": `Faire défiler ${c} vers la gauche`,
                    onClick: () => q(-1),
                    children: i.jsx(Ec, { size: 17 }),
                  }),
                  i.jsx("button", {
                    type: "button",
                    className: "shelf-arrow",
                    "aria-label": `Faire défiler ${c} vers la droite`,
                    onClick: () => q(1),
                    children: i.jsx(tu, { size: 17 }),
                  }),
                ],
              }),
          ],
        }),
        i.jsx("div", {
          ref: D,
          className: "quick-picks-cols",
          onScroll: (m) => {
            const S = m.currentTarget;
            if (C && S.scrollLeft + S.clientWidth >= S.scrollWidth - 40) {
              const ee = y[y.length - 1];
              ee && C(ee.id);
            }
          },
          children: j.map((m, S) =>
            i.jsx(
              "div",
              {
                className: "quick-picks-col",
                children: m.map((ee, ye) => {
                  const w = S * Math.max(1, o) + ye;
                  return i.jsx(
                    ai,
                    {
                      track: ee,
                      index: w,
                      onPlay: () => (b ? B(ee) : U(y, w)),
                    },
                    `${ee.id}-${w}`,
                  );
                }),
              },
              S,
            ),
          ),
        }),
      ],
    });
  },
  Qv = () => {
    const { apiFetch: c, go: f, accountRevision: y } = bt(),
      [o, b] = h.useState(null),
      [C, B] = h.useState(!0),
      [U, D] = h.useState(null),
      j = h.useCallback(async () => {
        (B(!0), D(null));
        try {
          const q = await c("/api/explore");
          b(q);
        } catch (q) {
          D(
            (q == null ? void 0 : q.message) ||
              "Impossible de charger Explorer",
          );
        } finally {
          B(!1);
        }
      }, [c, y]);
    return (
      h.useEffect(() => {
        j();
      }, [j]),
      i.jsxs("div", {
        className: "page-enter",
        children: [
          i.jsx("h1", { className: "page-title", children: "Explorer" }),
          C && !o
            ? i.jsx(Fi, { rows: 3 })
            : U && !o
              ? i.jsxs("div", {
                  style: { marginTop: 40, color: "var(--text-dim)" },
                  children: [
                    i.jsx("div", {
                      style: { marginBottom: 14, fontSize: 15 },
                      children: U,
                    }),
                    i.jsxs("button", {
                      type: "button",
                      className: "pill",
                      onClick: j,
                      children: [i.jsx(Dl, { size: 15 }), "Réessayer"],
                    }),
                  ],
                })
              : o
                ? i.jsxs(i.Fragment, {
                    children: [
                      i.jsx(ua, {
                        title: "Nouveaux albums et singles",
                        cards: o.newAlbums,
                      }),
                      i.jsx(Nf, {
                        title: "Titres du moment",
                        tracks: o.topSongs,
                        rows: 4,
                        startRadioOnClick: !0,
                      }),
                      i.jsx(ua, {
                        title: "Classements et playlists",
                        cards: o.charts,
                      }),
                      o.moods.length > 0 &&
                        i.jsxs("section", {
                          className: "shelf",
                          children: [
                            i.jsx("div", {
                              className: "shelf-header",
                              children: i.jsx("h2", {
                                className: "shelf-title",
                                children: "Ambiances et genres",
                              }),
                            }),
                            i.jsx("div", {
                              className: "mood-grid",
                              children: o.moods.map((q, m) =>
                                i.jsx(
                                  "button",
                                  {
                                    type: "button",
                                    className: "mood-tile",
                                    style: {
                                      borderLeftColor:
                                        q.stripeColor || "var(--accent)",
                                    },
                                    onClick: () =>
                                      f({
                                        page: "mood",
                                        title: q.title,
                                        params: q.params,
                                      }),
                                    children: q.title,
                                  },
                                  `${q.title}-${m}`,
                                ),
                              ),
                            }),
                          ],
                        }),
                    ],
                  })
                : null,
        ],
      })
    );
  },
  $v = ({ moodParams: c = null }) => {
    const { apiFetch: f, go: y, accountRevision: o } = bt(),
      [b, C] = h.useState(null),
      [B, U] = h.useState(!0),
      [D, j] = h.useState(!1),
      [q, m] = h.useState(null),
      S = h.useCallback(async () => {
        (U(!0), m(null));
        try {
          const w = c ? `?params=${encodeURIComponent(c)}` : "",
            _ = await f(`/api/home${w}`);
          C(_);
        } catch (w) {
          m(
            (w == null ? void 0 : w.message) ||
              "Impossible de charger l’accueil YouTube Music",
          );
        } finally {
          U(!1);
        }
      }, [f, c, o]);
    h.useEffect(() => {
      S();
    }, [S]);
    const homeAutoLoadsRef = h.useRef(0);
    const homeSentinelRef = h.useRef(null);
    h.useEffect(() => {
      homeAutoLoadsRef.current = 0;
    }, [c, o]);
    const ee = h.useCallback(async () => {
        if (!(!(b != null && b.continuation) || D)) {
          j(!0);
          try {
            const w = await f(
              `/api/home?continuation=${encodeURIComponent(b.continuation)}`,
            );
            C(
              (_) =>
                _ && {
                  ..._,
                  shelves: [..._.shelves, ...(w.shelves || [])],
                  continuation: w.continuation,
                },
            );
          } catch {
          } finally {
            j(!1);
          }
        }
      }, [b?.continuation, D, f]);
    h.useEffect(() => {
      if (!(b != null && b.continuation) || D || homeAutoLoadsRef.current >= 4) return;
      if (homeAutoLoadsRef.current < 2) {
        homeAutoLoadsRef.current += 1;
        const id = window.setTimeout(() => {
          ee();
        }, 250);
        return () => window.clearTimeout(id);
      }
      const el = homeSentinelRef.current;
      if (!el || typeof IntersectionObserver > "u") return;
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((en) => en.isIntersecting)) {
            homeAutoLoadsRef.current += 1;
            ee();
          }
        },
        { rootMargin: "420px" },
      );
      obs.observe(el);
      return () => obs.disconnect();
    }, [b?.continuation, D, ee]);
    const ye = (b == null ? void 0 : b.chips.some((w) => w.selected)) ?? !!c;
    return i.jsxs("div", {
      className: "page-enter",
      children: [
        i.jsx("h1", { className: "page-title", children: "Accueil" }),
        b &&
          b.chips.length > 0 &&
          i.jsxs("div", {
            className: "chip-row",
            style: { marginTop: 18 },
            children: [
              ye &&
                i.jsx("button", {
                  type: "button",
                  className: "chip",
                  onClick: () => y({ page: "home", moodParams: null }),
                  children: "Tout",
                }),
              b.chips.map((w, _) =>
                i.jsx(
                  "button",
                  {
                    type: "button",
                    className: `chip${w.selected ? " active" : ""}`,
                    onClick: () =>
                      y({
                        page: "home",
                        moodParams: w.selected ? null : w.params,
                      }),
                    children: w.title,
                  },
                  `${w.title}-${_}`,
                ),
              ),
            ],
          }),
        B && !b
          ? i.jsx(Fi, { rows: 3 })
          : q && !b
            ? i.jsxs("div", {
                style: { marginTop: 40, color: "var(--text-dim)" },
                children: [
                  i.jsx("div", {
                    style: { marginBottom: 14, fontSize: 15 },
                    children: q,
                  }),
                  i.jsxs("button", {
                    type: "button",
                    className: "pill",
                    onClick: S,
                    children: [i.jsx(Dl, { size: 15 }), "Réessayer"],
                  }),
                ],
              })
            : b && b.shelves.length === 0
              ? i.jsx("div", {
                  style: {
                    marginTop: 48,
                    color: "var(--text-dim)",
                    fontSize: 15,
                  },
                  children: "Aucun contenu pour ce filtre.",
                })
              : i.jsxs(i.Fragment, {
                  children: [
                    b == null
                      ? void 0
                      : b.shelves.map((w, _) =>
                          w.kind === "songs"
                            ? i.jsx(
                                Nf,
                                {
                                  title: w.title,
                                  strapline: w.strapline,
                                  tracks: w.tracks,
                                  rows: w.rows || 4,
                                  startRadioOnClick: !0,
                                },
                                `${w.title}-${_}`,
                              )
                            : i.jsx(
                                ua,
                                {
                                  title: w.title,
                                  strapline: w.strapline,
                                  strapThumb: w.strapThumb,
                                  cards: w.cards,
                                },
                                `${w.title}-${_}`,
                              ),
                        ),
                    (b == null ? void 0 : b.continuation) &&
                      i.jsx("div", {
                        ref: homeSentinelRef,
                        style: {
                          marginTop: 20,
                          minHeight: 24,
                          display: "flex",
                          justifyContent: "center",
                          alignItems: "center",
                          gap: 8,
                          color: "var(--text-faint)",
                          fontSize: 13,
                        },
                        children: D
                          ? [
                              i.jsx(
                                al,
                                {
                                  size: 14,
                                  style: {
                                    animation: "bcSpin 1s linear infinite",
                                  },
                                },
                                "spin",
                              ),
                              i.jsx("span", { children: "Chargement des sections…" }, "lbl"),
                            ]
                          : null,
                      }),
                  ],
                }),
      ],
    });
  },
  Zv = ({ tab: c }) => {
    const {
        go: f,
        likedTracks: y,
        likedMeta: o,
        likedSyncing: b,
        likedLoadingMore: C,
        refreshLikedTracks: B,
        loadMoreLikedTracks: U,
        savedAlbums: D,
        savedPlaylists: j,
        localPlaylists: q,
        ytmLibrary: m,
        librarySyncing: S,
        refreshLibrary: ee,
        playHistory: ye,
        historyContinuation: w,
        historySyncing: _,
        historyLoadingMore: ue,
        refreshPlayHistory: se,
        loadMorePlayHistory: P,
        playTracks: pe,
        playCollection: Te,
        setPlaylistModalTracks: de,
        openTarget: I,
        accountProfile: O,
        accountRevision: H,
        openAccountModal: ie,
        showToast: ve,
        setImportOpen: setProImportOpen,
        settings: libSettings,
      } = bt(),
      te = h.useMemo(
        () =>
          q.map((le) => {
            var p;
            return {
              title: le.title,
              subtitle: `Playlist locale • ${le.tracks.length} ${le.tracks.length === 1 ? "titre" : "titres"}`,
              thumbs: ((p = le.tracks[0]) == null ? void 0 : p.thumbs) || [],
              target: { kind: "playlist", id: le.id },
              round: !1,
              links: [],
            };
          }),
        [q],
      ),
      Ce = h.useMemo(() => {
        const le = new Set(),
          p = [];
        for (const A of [...te, ...j, ...m.playlists])
          if (A.target.kind === "playlist") {
            const ne = A.target.id.replace(/^VL/, "");
            if (ne === "LM" || ne === "FEmusic_liked_videos") continue;
            const fe = `pl:${ne}`;
            if (le.has(fe)) continue;
            (le.add(fe),
              p.push(
                ne !== A.target.id
                  ? { ...A, target: { kind: "playlist", id: ne } }
                  : A,
              ));
          } else {
            const ne = `${A.target.kind}:${A.title}`;
            if (le.has(ne)) continue;
            (le.add(ne), p.push(A));
          }
        return p;
      }, [te, j, m.playlists]),
      G = o.count ?? y.length,
      oe = (O.signedIn && o.title) || "Titres aimés",
      L = O.signedIn ? vt($t(o.thumbs, 360)) : "",
      X = h.useMemo(() => {
        const le = new Set(),
          p = [];
        for (const A of [...D, ...m.albums]) {
          const ne =
            A.target.kind === "album" ||
            A.target.kind === "playlist" ||
            A.target.kind === "artist"
              ? `${A.target.kind}:${A.target.id.replace(/^VL/, "")}`
              : `other:${A.title}`;
          le.has(ne) || (le.add(ne), p.push(A));
        }
        return p;
      }, [D, m.albums]),
      ce = h.useRef(0);
    (h.useEffect(() => {
      c === "history" && O.signedIn && ((ce.current = 0), se().catch(() => {}));
    }, [c, O.signedIn, H, se]),
      h.useEffect(() => {
        if (c === "history" && O.signedIn && !_ && !ue && w && ce.current < 3) {
          ce.current += 1;
          const le = window.setTimeout(() => {
            P();
          }, 150);
          return () => window.clearTimeout(le);
        }
      }, [c, O.signedIn, _, ue, w, P]));
    const Se = h.useRef(null);
    h.useEffect(() => {
      if (c !== "songs" || !o.continuation || C) return;
      const le = Se.current;
      if (!le || typeof IntersectionObserver > "u") return;
      const p = new IntersectionObserver(
        (A) => {
          A.some((ne) => ne.isIntersecting) && U();
        },
        { rootMargin: "320px" },
      );
      return (p.observe(le), () => p.disconnect());
    }, [c, o.continuation, C, U]);
    const Ee = h.useRef(null);
    h.useEffect(() => {
      if (c !== "history" || !O.signedIn || !w || ue || _) return;
      const le = Ee.current;
      if (!le || typeof IntersectionObserver > "u") return;
      const p = new IntersectionObserver(
        (A) => {
          A.some((ne) => ne.isIntersecting) && P();
        },
        { rootMargin: "320px" },
      );
      return (p.observe(le), () => p.disconnect());
    }, [c, O.signedIn, w, ue, _, P]);
    const De = ye,
      He = Ce.length + 1,
      [libSearchOpen, setLibSearchOpen] = h.useState(!1),
      [libSearchQuery, setLibSearchQuery] = h.useState(""),
      [libSort, setLibSort] = h.useState("recent"),
      [activeFolderId, setActiveFolderId] = h.useState(null),
      [folderModalOpen, setFolderModalOpen] = h.useState(!1),
      [editingFolder, setEditingFolder] = h.useState(null),
      [preselectFolderPl, setPreselectFolderPl] = h.useState(""),
      {
        folders: plFolders,
        createOrUpdateFolder,
        deleteFolder,
        togglePlaylistInFolder,
      } = usePlaylistFolders(),
      libAssignedPlaylistIds = h.useMemo(
        () =>
          new Set(
            plFolders.flatMap((fld) =>
              (fld.playlistIds || []).map(normalizePlaylistId).filter(Boolean),
            ),
          ),
        [plFolders],
      ),
      normLibQ = stripSearchAccents(libSearchQuery),
      matchCardQ = (card) => {
        if (!normLibQ) return !0;
        const linksStr = Array.isArray(card.links)
          ? card.links.map((l) => l.name).join(" ")
          : "";
        return stripSearchAccents(
          `${card.title || ""} ${card.subtitle || ""} ${linksStr}`,
        ).includes(normLibQ);
      },
      matchTrackQ = (tr) => {
        if (!normLibQ) return !0;
        const artStr = Array.isArray(tr.artists)
          ? tr.artists.map((a) => a.name).join(" ")
          : "";
        return stripSearchAccents(
          `${tr.title || ""} ${artStr} ${tr.album?.name || ""}`,
        ).includes(normLibQ);
      },
      sortLibraryCards = (list) => {
        if (libSort === "recent") return list;
        const copy = [...list];
        if (libSort === "az") {
          copy.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "fr", { sensitivity: "base" }));
        } else if (libSort === "za") {
          copy.sort((a, b) => String(b.title || "").localeCompare(String(a.title || ""), "fr", { sensitivity: "base" }));
        } else if (libSort === "artist") {
          copy.sort((a, b) => String(a.subtitle || a.title || "").localeCompare(String(b.subtitle || b.title || ""), "fr", { sensitivity: "base" }));
        }
        return copy;
      },
      sortLibraryTracks = (list) => {
        if (libSort === "recent") return list;
        const copy = [...list];
        if (libSort === "az") {
          copy.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "fr", { sensitivity: "base" }));
        } else if (libSort === "za") {
          copy.sort((a, b) => String(b.title || "").localeCompare(String(a.title || ""), "fr", { sensitivity: "base" }));
        } else if (libSort === "artist") {
          copy.sort((a, b) =>
            String(a.artists?.[0]?.name || "").localeCompare(String(b.artists?.[0]?.name || ""), "fr", { sensitivity: "base" }),
          );
        }
        return copy;
      },
      hideFoldered = libSettings?.hideFolderedPlaylists !== !1,
      filteredPlaylists = sortLibraryCards(
        Ce.filter((card) => {
          if (hideFoldered && !normLibQ && card.target?.kind === "playlist") {
            if (libAssignedPlaylistIds.has(normalizePlaylistId(card.target.id))) {
              return !1;
            }
          }
          return matchCardQ(card);
        }),
      ),
      filteredFolders = plFolders.filter((fld) =>
        !normLibQ ? !0 : stripSearchAccents(fld.name).includes(normLibQ),
      ),
      filteredAlbums = sortLibraryCards(X.filter(matchCardQ)),
      filteredLikedSongs = sortLibraryTracks(y.filter(matchTrackQ)),
      filteredHistory = De.filter(matchTrackQ),
      activeFolder = plFolders.find((fld) => fld.id === activeFolderId) || null,
      playlistsByIdMap = h.useMemo(() => {
        const map = new Map();
        for (const pl of Ce) {
          if (pl.target?.kind === "playlist") {
            map.set(normalizePlaylistId(pl.target.id), pl);
          }
        }
        return map;
      }, [Ce]),
      activeFolderPlaylists = activeFolder
        ? activeFolder.playlistIds
            .map((pid) => playlistsByIdMap.get(normalizePlaylistId(pid)))
            .filter(Boolean)
            .filter(matchCardQ)
        : [];
    return i.jsxs("div", {
      className: "page-enter",
      children: [
        i.jsxs("div", {
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          },
          children: [
            i.jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              },
              children: [
                i.jsx("h1", {
                  className: "page-title",
                  children: "Bibliothèque",
                }),
                O.signedIn &&
                  S &&
                  i.jsxs("span", {
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 12.5,
                      color: "var(--text-dim)",
                      padding: "4px 10px",
                      borderRadius: 999,
                      background: "rgba(var(--glass-rgb), 0.08)",
                    },
                    children: [
                      i.jsx(al, {
                        size: 13,
                        style: { animation: "bcSpin 1s linear infinite" },
                      }),
                      "Synchronisation complète…",
                    ],
                  }),
              ],
            }),
            i.jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              },
              children: [
                i.jsx(LibrarySearchLoupe, {
                  query: libSearchQuery,
                  setQuery: setLibSearchQuery,
                  open: libSearchOpen,
                  setOpen: setLibSearchOpen,
                  placeholder: "Rechercher un album, une playlist, un titre…",
                }),
                c !== "history" &&
                  i.jsxs("select", {
                    className: "pill lib-sort-select",
                    "aria-label": "Trier la bibliothèque",
                    title: "Trier la bibliothèque",
                    value: libSort,
                    onChange: (ev) => setLibSort(ev.target.value),
                    children: [
                      i.jsx("option", { value: "recent", children: "Écouté récemment" }),
                      i.jsx("option", { value: "az", children: "A → Z" }),
                      i.jsx("option", { value: "za", children: "Z → A" }),
                      i.jsx("option", { value: "artist", children: "Par artiste / auteur" }),
                    ],
                  }),
                O.signedIn &&
                  i.jsxs("button", {
                    type: "button",
                    className: "pill",
                    disabled: S,
                    onClick: () =>
                      ee().catch((le) =>
                        ve(
                          (le == null ? void 0 : le.message) ||
                            "Impossible d’actualiser la bibliothèque",
                        ),
                      ),
                    children: [
                      i.jsx(Dl, {
                        size: 15,
                        style: S
                          ? { animation: "bcSpin 1s linear infinite" }
                          : void 0,
                      }),
                      "Actualiser",
                    ],
                  }),
                i.jsxs("button", {
                  type: "button",
                  className: "pill",
                  onClick: () => {
                    setEditingFolder(null);
                    setPreselectFolderPl("");
                    setFolderModalOpen(!0);
                  },
                  children: [i.jsx(ProFolderPlus, { size: 15 }), "Nouveau dossier"],
                }),
                i.jsxs("button", {
                  type: "button",
                  className: "pill",
                  onClick: () => setProImportOpen(!0),
                  children: [i.jsx(ProUpload, { size: 15 }), "Importer (Spotify / M3U)"],
                }),
                i.jsxs("button", {
                  type: "button",
                  className: "pill",
                  onClick: () => de([]),
                  children: [i.jsx(Rc, { size: 16 }), "Nouvelle playlist"],
                }),
              ],
            }),
          ],
        }),
        i.jsx("div", {
          className: "chip-row",
          style: { marginTop: 18 },
          children: [
            ["playlists", He > 1 ? `Playlists (${He})` : "Playlists"],
            ["songs", G > 0 ? `Titres aimés (${G})` : "Titres aimés"],
            ["albums", X.length > 0 ? `Albums (${X.length})` : "Albums"],
            [
              "history",
              De.length > 0 ? `Historique (${De.length})` : "Historique",
            ],
          ].map(([le, p]) =>
            i.jsx(
              "button",
              {
                type: "button",
                className: `chip${c === le ? " active" : ""}`,
                onClick: () => {
                  setActiveFolderId(null);
                  f({ page: "library", tab: le });
                },
                children: p,
              },
              le,
            ),
          ),
        }),
        c === "playlists" &&
          (activeFolder
            ? i.jsxs("div", {
                style: { marginTop: 22 },
                children: [
                  i.jsxs("div", {
                    className: "pro-folder-view-bar",
                    children: [
                      i.jsxs("div", {
                        style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" },
                        children: [
                          i.jsxs("button", {
                            type: "button",
                            className: "pill",
                            onClick: () => setActiveFolderId(null),
                            children: [i.jsx(Ec, { size: 15 }), "Toutes les playlists"],
                          }),
                          i.jsx("span", {
                            className: "pro-folder-dot-badge",
                            style: { background: activeFolder.color || "#ff0033" },
                          }),
                          i.jsx("h2", {
                            style: { fontSize: 20, fontWeight: 800, margin: 0 },
                            children: activeFolder.name,
                          }),
                          i.jsxs("span", {
                            style: { fontSize: 13, color: "var(--text-faint)" },
                            children: [
                              "(",
                              activeFolderPlaylists.length,
                              " ",
                              activeFolderPlaylists.length <= 1 ? "playlist" : "playlists",
                              ")",
                            ],
                          }),
                        ],
                      }),
                      i.jsxs("div", {
                        style: { display: "flex", alignItems: "center", gap: 8 },
                        children: [
                          i.jsxs("button", {
                            type: "button",
                            className: "pill",
                            onClick: () => {
                              setEditingFolder(activeFolder);
                              setPreselectFolderPl("");
                              setFolderModalOpen(!0);
                            },
                            children: [i.jsx(ProPencil, { size: 14 }), "Modifier le dossier"],
                          }),
                          i.jsxs("button", {
                            type: "button",
                            className: "pill",
                            style: { color: "#ff5c6e" },
                            onClick: () => {
                              deleteFolder(activeFolder.id);
                              setActiveFolderId(null);
                            },
                            children: [i.jsx(Uc, { size: 14 }), "Supprimer"],
                          }),
                        ],
                      }),
                    ],
                  }),
                  activeFolderPlaylists.length === 0
                    ? i.jsxs("div", {
                        style: { marginTop: 28, color: "var(--text-dim)", fontSize: 14.5 },
                        children: [
                          "Aucune playlist dans ce dossier pour le moment.",
                          i.jsx("div", {
                            style: { marginTop: 12 },
                            children: i.jsxs("button", {
                              type: "button",
                              className: "pill primary",
                              onClick: () => {
                                setEditingFolder(activeFolder);
                                setPreselectFolderPl("");
                                setFolderModalOpen(!0);
                              },
                              children: [i.jsx(Rc, { size: 15 }), "Ajouter des playlists au dossier"],
                            }),
                          }),
                        ],
                      })
                    : i.jsx("div", {
                        className: "card-grid",
                        style: { marginTop: 18 },
                        children: activeFolderPlaylists.map((le, p) =>
                          i.jsx(
                            vf,
                            {
                              card: le,
                              topRightOverlay:
                                le.target.kind === "playlist"
                                  ? i.jsx(PlaylistFolderAssignButton, {
                                      playlistId: le.target.id,
                                      folders: plFolders,
                                      onToggleInFolder: togglePlaylistInFolder,
                                      onOpenNewFolderModal: (pid) => {
                                        setEditingFolder(null);
                                        setPreselectFolderPl(pid);
                                        setFolderModalOpen(!0);
                                      },
                                    })
                                  : null,
                            },
                            `fld-pl-${le.target.id || p}`,
                          ),
                        ),
                      }),
                ],
              })
            : i.jsxs("div", {
                className: "card-grid",
                style: { marginTop: 24 },
                children: [
                  (!normLibQ || stripSearchAccents(oe).includes(normLibQ)) &&
                    i.jsxs("div", {
                      className: "card-tile",
                      role: "button",
                      tabIndex: 0,
                      onClick: () => I({ kind: "playlist", id: "LM" }),
                      children: [
                        i.jsxs("div", {
                          className: "card-cover-wrap",
                          style: {
                            background:
                              "linear-gradient(135deg, #ff0033 0%, #7c183c 100%)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          },
                          children: [
                            L
                              ? i.jsx("img", {
                                  className: "card-cover-img",
                                  src: L,
                                  alt: oe,
                                  loading: "lazy",
                                })
                              : i.jsx(Sf, {
                                  size: 56,
                                  fill: "#ffffff",
                                  color: "#ffffff",
                                  strokeWidth: 0,
                                }),
                            i.jsx("div", { className: "card-scrim" }),
                            y.length > 0 &&
                              i.jsx("button", {
                                type: "button",
                                className: "card-play-fab",
                                "aria-label": "Lire les titres aimés",
                                onClick: (le) => {
                                  (le.stopPropagation(),
                                    Te({ kind: "playlist", id: "LM" }));
                                },
                                children: i.jsx(rl, {
                                  size: 17,
                                  fill: "currentColor",
                                  strokeWidth: 0,
                                  style: { marginLeft: 2 },
                                }),
                              }),
                          ],
                        }),
                        i.jsx("div", {
                          className: "card-title",
                          title: oe,
                          children: oe,
                        }),
                        i.jsx("div", {
                          className: "card-sub",
                          children: O.signedIn
                            ? b && y.length === 0
                              ? "Synchronisation…"
                              : `Playlist officielle • ${G} ${G <= 1 ? "titre" : "titres"}`
                            : "Playlist officielle • Connexion requise",
                        }),
                      ],
                    }),
                  filteredPlaylists.map((le, p) =>
                    i.jsx(
                      vf,
                      {
                        card: le,
                        topRightOverlay:
                          le.target.kind === "playlist"
                            ? i.jsx(PlaylistFolderAssignButton, {
                                playlistId: le.target.id,
                                folders: plFolders,
                                onToggleInFolder: togglePlaylistInFolder,
                                onOpenNewFolderModal: (pid) => {
                                  setEditingFolder(null);
                                  setPreselectFolderPl(pid);
                                  setFolderModalOpen(!0);
                                },
                              })
                            : null,
                      },
                      le.target.kind === "playlist"
                        ? `lib-pl-${le.target.id}`
                        : `lib-pl-${p}`,
                    ),
                  ),
                  filteredFolders.map((fld) => {
                    const plsInFld = fld.playlistIds
                      .map((pid) => playlistsByIdMap.get(normalizePlaylistId(pid)))
                      .filter(Boolean);
                    return i.jsx(
                      PlaylistFolderCard,
                      {
                        folder: fld,
                        playlistsInFolder: plsInFld,
                        onOpen: () => setActiveFolderId(fld.id),
                        onEdit: (fObj) => {
                          setEditingFolder(fObj);
                          setPreselectFolderPl("");
                          setFolderModalOpen(!0);
                        },
                        onDelete: (fid) => deleteFolder(fid),
                      },
                      fld.id,
                    );
                  }),
                ],
              })),
        c === "songs" &&
          i.jsx("div", {
            style: { marginTop: 22 },
            children: O.signedIn
              ? b && y.length === 0
                ? i.jsxs("div", {
                    style: {
                      marginTop: 32,
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      color: "var(--text-dim)",
                    },
                    children: [
                      i.jsx(al, {
                        size: 16,
                        style: { animation: "bcSpin 1s linear infinite" },
                      }),
                      "Synchronisation des titres aimés YouTube Music…",
                    ],
                  })
                : y.length > 0
                  ? i.jsxs(i.Fragment, {
                      children: [
                        i.jsxs("div", {
                          style: {
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: 10,
                            marginBottom: 14,
                          },
                          children: [
                            i.jsxs("button", {
                              type: "button",
                              className: "pill primary",
                              onClick: () =>
                                pe(
                                  y,
                                  0,
                                  o.continuation
                                    ? {
                                        collectionId: "LM",
                                        continuation: o.continuation,
                                        isLiked: !0,
                                      }
                                    : void 0,
                                ),
                              children: [
                                i.jsx(rl, {
                                  size: 15,
                                  fill: "currentColor",
                                  strokeWidth: 0,
                                }),
                                "Tout lire (",
                                y.length,
                                ")",
                              ],
                            }),
                            i.jsxs("button", {
                              type: "button",
                              className: "pill",
                              onClick: () =>
                                o.continuation
                                  ? void Te({ kind: "playlist", id: "LM" }, !0)
                                  : pe(Ga(y), 0),
                              children: [i.jsx(zn, { size: 15 }), "Mélanger"],
                            }),
                            i.jsxs("button", {
                              type: "button",
                              className: "pill",
                              disabled: b,
                              onClick: () =>
                                B().catch((le) =>
                                  ve(
                                    (le == null ? void 0 : le.message) ||
                                      "Impossible de rafraîchir les titres aimés",
                                  ),
                                ),
                              children: [
                                i.jsx(Dl, { size: 15 }),
                                b ? "Synchronisation…" : "Actualiser",
                              ],
                            }),
                            (C || (o.count !== null && o.count > y.length)) &&
                              i.jsxs("span", {
                                style: {
                                  fontSize: 12.5,
                                  color: "var(--text-faint)",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                },
                                children: [
                                  C &&
                                    i.jsx(al, {
                                      size: 13,
                                      style: {
                                        animation: "bcSpin 1s linear infinite",
                                      },
                                    }),
                                  y.length,
                                  " chargés",
                                  o.count !== null && o.count > y.length
                                    ? ` sur ${o.count}`
                                    : "",
                                ],
                              }),
                          ],
                        }),
                        filteredLikedSongs.map((le, p) =>
                          i.jsx(
                            ai,
                            {
                              track: le,
                              index: p,
                              showNumber: !0,
                              showAlbum: !0,
                              onPlay: () =>
                                pe(
                                  filteredLikedSongs,
                                  p,
                                  !normLibQ && o.continuation
                                    ? {
                                        collectionId: "LM",
                                        continuation: o.continuation,
                                        isLiked: !0,
                                      }
                                    : void 0,
                                ),
                            },
                            `${le.id}-${p}`,
                          ),
                        ),
                        o.continuation &&
                          i.jsx("div", {
                            ref: Se,
                            style: {
                              marginTop: 20,
                              display: "flex",
                              justifyContent: "center",
                            },
                            children: i.jsxs("button", {
                              type: "button",
                              className: "pill",
                              disabled: C,
                              onClick: () => U(),
                              children: [
                                C &&
                                  i.jsx(al, {
                                    size: 15,
                                    style: {
                                      animation: "bcSpin 1s linear infinite",
                                    },
                                  }),
                                C
                                  ? "Chargement des titres suivants…"
                                  : "Charger plus de titres",
                              ],
                            }),
                          }),
                      ],
                    })
                  : i.jsxs("div", {
                      style: {
                        marginTop: 32,
                        color: "var(--text-dim)",
                        fontSize: 15,
                      },
                      children: [
                        i.jsx("div", {
                          style: { marginBottom: 14 },
                          children:
                            "Aucun titre aimé sur cette chaîne YouTube Music pour l’instant. Cliquez sur l’étoile d’un titre pour l’ajouter directement à votre playlist officielle.",
                        }),
                        i.jsxs("button", {
                          type: "button",
                          className: "pill",
                          disabled: b,
                          onClick: () =>
                            B().catch((le) =>
                              ve(
                                (le == null ? void 0 : le.message) ||
                                  "Impossible de rafraîchir les titres aimés",
                              ),
                            ),
                          children: [i.jsx(Dl, { size: 15 }), "Actualiser"],
                        }),
                      ],
                    })
              : i.jsxs("div", {
                  style: {
                    marginTop: 28,
                    color: "var(--text-dim)",
                    fontSize: 15,
                    maxWidth: 520,
                    lineHeight: 1.5,
                  },
                  children: [
                    i.jsx("div", {
                      style: { marginBottom: 14 },
                      children:
                        "Connectez votre compte Google pour afficher et synchroniser vos vrais titres aimés YouTube Music sur votre chaîne active.",
                    }),
                    i.jsxs("button", {
                      type: "button",
                      className: "pill primary",
                      onClick: () => ie("login"),
                      children: [
                        i.jsx(ei, { size: 15 }),
                        "Se connecter avec Google",
                      ],
                    }),
                  ],
                }),
          }),
        c === "albums" &&
          i.jsx("div", {
            style: { marginTop: 24 },
            children:
              X.length === 0
                ? i.jsx("div", {
                    style: { color: "var(--text-dim)", fontSize: 15 },
                    children: S
                      ? "Chargement de vos albums YouTube Music…"
                      : "Vos albums enregistrés apparaîtront ici. Ouvrez un album et cliquez sur le signet pour le sauvegarder.",
                  })
                : i.jsx("div", {
                    className: "card-grid",
                    children: filteredAlbums.map((le, p) =>
                      i.jsx(
                        vf,
                        { card: le },
                        le.target.kind === "album"
                          ? `lib-alb-${le.target.id}`
                          : `lib-alb-${p}`,
                      ),
                    ),
                  }),
          }),
        c === "history" &&
          i.jsxs("div", {
            style: { marginTop: 22 },
            children: [
              !O.signedIn &&
                i.jsxs("div", {
                  style: {
                    marginBottom: De.length > 0 ? 22 : 0,
                    marginTop: De.length > 0 ? 6 : 28,
                    color: "var(--text-dim)",
                    fontSize: 15,
                    maxWidth: 560,
                    lineHeight: 1.5,
                  },
                  children: [
                    i.jsx("div", {
                      style: { marginBottom: 14 },
                      children:
                        "Connectez votre compte Google pour synchroniser votre historique d’écoute avec YouTube Music sur votre chaîne active.",
                    }),
                    i.jsxs("button", {
                      type: "button",
                      className: "pill primary",
                      onClick: () => ie("login"),
                      children: [
                        i.jsx(ei, { size: 15 }),
                        "Se connecter avec Google",
                      ],
                    }),
                  ],
                }),
              O.signedIn && _ && De.length === 0
                ? i.jsxs("div", {
                    style: {
                      marginTop: 32,
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      color: "var(--text-dim)",
                    },
                    children: [
                      i.jsx(al, {
                        size: 16,
                        style: { animation: "bcSpin 1s linear infinite" },
                      }),
                      "Synchronisation de l’historique YouTube Music…",
                    ],
                  })
                : De.length > 0
                  ? i.jsxs(i.Fragment, {
                      children: [
                        i.jsxs("div", {
                          style: {
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: 10,
                            marginBottom: 14,
                          },
                          children: [
                            i.jsxs("button", {
                              type: "button",
                              className: "pill primary",
                              onClick: () => pe(De, 0),
                              children: [
                                i.jsx(rl, {
                                  size: 15,
                                  fill: "currentColor",
                                  strokeWidth: 0,
                                }),
                                "Tout lire (",
                                De.length,
                                ")",
                              ],
                            }),
                            i.jsxs("button", {
                              type: "button",
                              className: "pill",
                              onClick: () => pe(Ga(De), 0),
                              children: [i.jsx(zn, { size: 15 }), "Mélanger"],
                            }),
                            O.signedIn &&
                              i.jsxs("button", {
                                type: "button",
                                className: "pill",
                                disabled: _,
                                onClick: () =>
                                  se().catch((le) =>
                                    ve(
                                      (le == null ? void 0 : le.message) ||
                                        "Impossible de rafraîchir l’historique",
                                    ),
                                  ),
                                children: [
                                  i.jsx(Dl, { size: 15 }),
                                  _ ? "Synchronisation…" : "Actualiser",
                                ],
                              }),
                          ],
                        }),
                        filteredHistory.map((le, p) =>
                          i.jsx(
                            ai,
                            {
                              track: le,
                              index: p,
                              showNumber: !0,
                              showAlbum: !0,
                              onPlay: () => pe(filteredHistory, p),
                            },
                            `${le.id}-${p}`,
                          ),
                        ),
                        O.signedIn &&
                          w &&
                          i.jsx("div", {
                            ref: Ee,
                            style: {
                              marginTop: 20,
                              display: "flex",
                              justifyContent: "center",
                            },
                            children: i.jsxs("button", {
                              type: "button",
                              className: "pill",
                              disabled: ue,
                              onClick: () => P(),
                              children: [
                                ue &&
                                  i.jsx(al, {
                                    size: 15,
                                    style: {
                                      animation: "bcSpin 1s linear infinite",
                                    },
                                  }),
                                ue
                                  ? "Chargement de l’historique…"
                                  : "Charger plus de titres",
                              ],
                            }),
                          }),
                      ],
                    })
                  : O.signedIn
                    ? i.jsxs("div", {
                        style: {
                          marginTop: 32,
                          color: "var(--text-dim)",
                          fontSize: 15,
                        },
                        children: [
                          i.jsxs("div", {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              marginBottom: 14,
                            },
                            children: [
                              i.jsx(Ta, { size: 18 }),
                              "Aucun titre récemment écouté sur cette chaîne YouTube Music pour l’instant.",
                            ],
                          }),
                          i.jsxs("button", {
                            type: "button",
                            className: "pill",
                            disabled: _,
                            onClick: () =>
                              se().catch((le) =>
                                ve(
                                  (le == null ? void 0 : le.message) ||
                                    "Impossible de rafraîchir l’historique",
                                ),
                              ),
                            children: [i.jsx(Dl, { size: 15 }), "Actualiser"],
                          }),
                        ],
                      })
                    : i.jsxs("div", {
                        style: {
                          marginTop: 22,
                          color: "var(--text-faint)",
                          fontSize: 13.5,
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        },
                        children: [
                          i.jsx(Ta, { size: 16 }),
                          "Les titres récemment écoutés localement apparaîtront ici.",
                        ],
                      }),
            ],
          }),
        i.jsx(PlaylistFolderModal, {
          open: folderModalOpen,
          initialFolder: editingFolder,
          preselectedPlaylistId: preselectFolderPl,
          allPlaylists: Ce,
          onClose: () => setFolderModalOpen(!1),
          onSave: (fldData) => {
            createOrUpdateFolder(fldData);
            ve(
              editingFolder
                ? "Dossier de playlists mis à jour"
                : "Dossier de playlists créé",
            );
          },
          onDelete: (fid) => {
            deleteFolder(fid);
            if (activeFolderId === fid) setActiveFolderId(null);
            ve("Dossier de playlists supprimé");
          },
        }),
      ],
    });
  },
  Kv = ({ title: c, params: f }) => {
    const { apiFetch: y, back: o } = bt(),
      [b, C] = h.useState([]),
      [B, U] = h.useState(!0),
      [D, j] = h.useState(null),
      q = h.useCallback(async () => {
        (U(!0), j(null));
        try {
          const m = await y(
            `/api/mood?params=${encodeURIComponent(f)}&title=${encodeURIComponent(c)}`,
          );
          C((m == null ? void 0 : m.shelves) || []);
        } catch (m) {
          j(
            (m == null ? void 0 : m.message) ||
              "Impossible de charger cette catégorie",
          );
        } finally {
          U(!1);
        }
      }, [y, f, c]);
    return (
      h.useEffect(() => {
        q();
      }, [q]),
      i.jsxs("div", {
        className: "page-enter",
        children: [
          i.jsxs("div", {
            style: { display: "flex", alignItems: "center", gap: 12 },
            children: [
              i.jsxs("button", {
                type: "button",
                className: "pill",
                onClick: o,
                style: { height: 34, padding: "0 14px" },
                children: [i.jsx(Ec, { size: 16 }), "Explorer"],
              }),
              i.jsx("h1", { className: "page-title", children: c }),
            ],
          }),
          B && b.length === 0
            ? i.jsx(Fi, { rows: 2 })
            : D && b.length === 0
              ? i.jsxs("div", {
                  style: { marginTop: 40, color: "var(--text-dim)" },
                  children: [
                    i.jsx("div", { style: { marginBottom: 14 }, children: D }),
                    i.jsxs("button", {
                      type: "button",
                      className: "pill",
                      onClick: q,
                      children: [i.jsx(Dl, { size: 15 }), "Réessayer"],
                    }),
                  ],
                })
              : b.length === 0
                ? i.jsxs("div", {
                    style: { marginTop: 40, color: "var(--text-dim)" },
                    children: ["Aucun contenu trouvé pour ", c, "."],
                  })
                : b.map((m, S) =>
                    m.kind === "songs"
                      ? i.jsx(
                          Nf,
                          {
                            title: m.title,
                            strapline: m.strapline,
                            tracks: m.tracks,
                            rows: m.rows || 4,
                            startRadioOnClick: !0,
                          },
                          `${m.title}-${S}`,
                        )
                      : i.jsx(
                          ua,
                          {
                            title: m.title,
                            strapline: m.strapline,
                            strapThumb: m.strapThumb,
                            cards: m.cards,
                          },
                          `${m.title}-${S}`,
                        ),
                  ),
        ],
      })
    );
  },
  Iv = [
    "Daft Punk",
    "The Weeknd",
    "Lofi Beats",
    "Kendrick Lamar",
    "Billie Eilish",
    "Fred again..",
    "French Touch",
    "Synthwave",
  ],
  Jv = ({ query: c }) => {
    const {
        apiFetch: f,
        go: y,
        playTracks: o,
        startRadio: b,
        playCollection: C,
        openTarget: B,
        recentSearches: U,
        recordRecentSearch: D,
        removeRecentSearch: j,
        setContextMenu: q,
        settings: searchSettings,
      } = bt(),
      [m, S] = h.useState(c),
      [ee, ye] = h.useState(!1),
      [w, _] = h.useState([]),
      [ue, se] = h.useState(-1),
      [P, pe] = h.useState(null),
      [Te, de] = h.useState(!1),
      [searchArtistListeners, setSearchArtistListeners] = h.useState({}),
      I = h.useRef(null),
      searchStatsSource = (searchSettings == null ? void 0 : searchSettings.statsSource) || "spotify",
      searchShowStats = (searchSettings == null ? void 0 : searchSettings.showStreamsAndListeners) !== !1;
    (h.useEffect(() => {
      S(c);
    }, [c]),
      h.useEffect(() => {
        var G;
        c || (G = I.current) == null || G.focus();
      }, [c]),
      h.useEffect(() => {
        if (!ee) return;
        const G = m.trim(),
          oe = window.setTimeout(async () => {
            try {
              const L = await f(
                `/api/suggestions?input=${encodeURIComponent(G)}`,
              );
              (_((L == null ? void 0 : L.items) || []), se(-1));
            } catch {
              _([]);
            }
          }, 80);
        return () => window.clearTimeout(oe);
      }, [ee, m, f]));
    const O = h.useCallback(
      async (G) => {
        const oe = G.trim();
        if (!oe) {
          (pe(null), de(!1));
          return;
        }
        de(!0);
        try {
          const L = await f(`/api/search?q=${encodeURIComponent(oe)}`);
          pe(L);
          const X = L.artists[0],
            ce = L.tracks[0];
          X && X.title.toLowerCase() === oe.toLowerCase()
            ? D({
                query: oe,
                title: X.title,
                subtitle: X.subtitle || "Artiste",
                thumb: $t(X.thumbs, 240),
                round: !0,
                target: X.target,
              })
            : ce &&
              D({
                query: oe,
                title: ce.title,
                subtitle: formatArtists(ce.artists, "Titre"),
                thumb: $t(ce.thumbs, 240),
                round: !1,
                target: { kind: "song", track: ce },
              });
        } catch {
          pe({ query: oe, tracks: [], artists: [], albums: [], playlists: [] });
        } finally {
          de(!1);
        }
      },
      [f, D],
    );
    h.useEffect(() => {
      O(c);
    }, [c, O]);
    h.useEffect(() => {
      setSearchArtistListeners({});
      const artists = Array.isArray(P?.artists) ? P.artists.slice(0, 6) : [];
      if (!searchShowStats || searchStatsSource !== "spotify" || artists.length === 0) return;
      const ac = new AbortController();
      Promise.all(
        artists.map(async (art) => {
          const name = String(art?.title || "").trim();
          if (!name) return;
          try {
            const r = await fetch(`/api/spotify-stats/artist?name=${encodeURIComponent(name)}`, {
              signal: ac.signal,
            });
            const d = r.ok ? await r.json() : null;
            if (!ac.signal.aborted && d?.found && d?.formatted) {
              setSearchArtistListeners((prev) => ({ ...prev, [name.toLowerCase()]: d.formatted }));
            }
          } catch {}
        }),
      ).catch(() => {});
      return () => ac.abort();
    }, [P?.artists, searchShowStats, searchStatsSource]);
    const formatSearchArtistCard = (card) => {
      if (!card || card.target?.kind !== "artist") return card;
      const raw = String(card.subtitle || "");
      const parts = raw.split(/[•·]/).map((s) => s.trim()).filter(Boolean);
      const baseLabel = parts[0] && !/^\d/.test(parts[0]) ? parts[0] : "Artiste";
      if (!searchShowStats) return { ...card, subtitle: baseLabel };
      const spCount =
        searchStatsSource === "spotify"
          ? searchArtistListeners[String(card.title || "").trim().toLowerCase()]
          : null;
      if (spCount) {
        return { ...card, subtitle: `${baseLabel} • ${spCount} auditeurs mensuels` };
      }
      const trailing = parts.length > 1 ? parts[1] : /^\d/.test(parts[0] || "") ? parts[0] : "";
      if (!trailing) return { ...card, subtitle: baseLabel };
      if (/abonn|subscrib/i.test(trailing)) return { ...card, subtitle: `${baseLabel} • ${trailing}` };
      const ytmShort = extractYtmListenerShort(trailing);
      return {
        ...card,
        subtitle: ytmShort ? `${baseLabel} • ${ytmShort} auditeurs mensuels` : baseLabel,
      };
    };
    const normalizedSearchArtists = h.useMemo(
      () => (Array.isArray(P?.artists) ? P.artists.map(formatSearchArtistCard) : []),
      [P?.artists, searchArtistListeners, searchShowStats, searchStatsSource],
    );
    const H = (G) => {
        const oe = G.trim();
        (ye(!1), _([]), oe && y({ page: "search", query: oe }));
      },
      ie = normalizedSearchArtists.find(
        (G) => G.title.toLowerCase() === c.trim().toLowerCase(),
      ),
      ve = P == null ? void 0 : P.tracks[0],
      te =
        ie ||
        (ve
          ? {
              title: ve.title,
              subtitle: `${ve.musicVideo ? "Vidéo" : "Titre"} • ${formatArtists(ve.artists)}`,
              thumbs: ve.thumbs,
              target: { kind: "song", track: ve },
              round: !1,
              links: ve.artists,
            }
          : normalizedSearchArtists[0] ||
            (P == null ? void 0 : P.albums[0]) ||
            (P == null ? void 0 : P.playlists[0]) ||
            null),
      Ce =
        P &&
        P.tracks.length === 0 &&
        P.artists.length === 0 &&
        P.albums.length === 0 &&
        P.playlists.length === 0;
    return i.jsxs("div", {
      className: "page-enter search-page-centered",
      children: [
        i.jsx("h1", {
          className: "page-title",
          children: c.trim() ? `Résultats pour « ${c.trim()} »` : "Rechercher",
        }),
        c.trim()
          ? Te
            ? i.jsx(Fi, { rows: 2 })
            : Ce
              ? i.jsxs("div", {
                  style: { marginTop: 28, fontSize: 18, fontWeight: 700 },
                  children: ["Aucun résultat pour « ", c, " »"],
                })
              : P
                ? i.jsxs(i.Fragment, {
                    children: [
                      i.jsxs("div", {
                        className: "search-top-row",
                        children: [
                          te &&
                            i.jsxs("div", {
                              children: [
                                i.jsx("h2", {
                                  style: {
                                    fontSize: 22,
                                    fontWeight: 700,
                                    marginBottom: 10,
                                  },
                                  children: "Meilleur résultat",
                                }),
                                i.jsxs("div", {
                                  className: "top-result-card",
                                  role: "button",
                                  tabIndex: 0,
                                  onClick: () => B(te.target),
                                  onContextMenu: (G) => {
                                    (G.preventDefault(),
                                      q({
                                        x: G.clientX,
                                        y: G.clientY,
                                        card: te,
                                        track:
                                          te.target.kind === "song"
                                            ? te.target.track
                                            : void 0,
                                      }));
                                  },
                                  children: [
                                    te.thumbs.length > 0
                                      ? i.jsx("img", {
                                          src: vt($t(te.thumbs, 240)),
                                          alt: te.title,
                                          style: {
                                            width: 110,
                                            height: 110,
                                            borderRadius: te.round
                                              ? "50%"
                                              : "var(--card-radius)",
                                            objectFit: "cover",
                                            boxShadow:
                                              "0 8px 24px rgba(0,0,0,0.35)",
                                          },
                                        })
                                      : i.jsx("div", {
                                          style: {
                                            width: 110,
                                            height: 110,
                                            borderRadius: 10,
                                            background:
                                              "rgba(var(--glass-rgb), 0.1)",
                                          },
                                        }),
                                    i.jsx("div", {
                                      style: {
                                        marginTop: 14,
                                        fontSize: 25,
                                        fontWeight: 700,
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        paddingRight: 64,
                                      },
                                      children: te.title,
                                    }),
                                    i.jsx("div", {
                                      style: {
                                        marginTop: 4,
                                        fontSize: 14,
                                        color: "var(--text-dim)",
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        paddingRight: 64,
                                      },
                                      children:
                                        te.target.kind === "song"
                                          ? i.jsxs(i.Fragment, {
                                              children: [
                                                i.jsxs("span", {
                                                  children: [
                                                    te.target.track.musicVideo
                                                      ? "Vidéo"
                                                      : "Titre",
                                                    " • ",
                                                  ],
                                                }),
                                                i.jsx(li, {
                                                  artists: te.links,
                                                }),
                                              ],
                                            })
                                          : te.subtitle || "Artiste",
                                    }),
                                    i.jsx("button", {
                                      type: "button",
                                      className: "top-result-play",
                                      "aria-label": `Lire ${te.title}`,
                                      onClick: (G) => {
                                        (G.stopPropagation(),
                                          te.target.kind === "song"
                                            ? b(te.target.track)
                                            : C(te.target, !1));
                                      },
                                      children: i.jsx(rl, {
                                        size: 22,
                                        fill: "currentColor",
                                        strokeWidth: 0,
                                        style: { marginLeft: 2 },
                                      }),
                                    }),
                                  ],
                                }),
                              ],
                            }),
                          P.tracks.length > 0 &&
                            i.jsxs("div", {
                              children: [
                                i.jsx("h2", {
                                  style: {
                                    fontSize: 22,
                                    fontWeight: 700,
                                    marginBottom: 10,
                                  },
                                  children: "Titres",
                                }),
                                P.tracks
                                  .slice(0, 4)
                                  .map((G, oe) =>
                                    i.jsx(
                                      ai,
                                      {
                                        track: G,
                                        showAlbum: !0,
                                        showPlays: searchShowStats,
                                        onPlay: () => o(P.tracks, oe),
                                      },
                                      `${G.id}-${oe}`,
                                    ),
                                  ),
                              ],
                            }),
                        ],
                      }),
                      i.jsx(ua, { title: "Artistes", cards: normalizedSearchArtists }),
                      i.jsx(ua, { title: "Albums", cards: P.albums }),
                      P.tracks.length > 4 &&
                        i.jsxs("section", {
                          className: "shelf",
                          children: [
                            i.jsx("div", {
                              className: "shelf-header",
                              children: i.jsx("h2", {
                                className: "shelf-title",
                                children: "Autres titres",
                              }),
                            }),
                            P.tracks
                              .slice(4)
                              .map((G, oe) =>
                                i.jsx(
                                  ai,
                                  {
                                    track: G,
                                    showAlbum: !0,
                                    showPlays: !0,
                                    onPlay: () => o(P.tracks, oe + 4),
                                  },
                                  `${G.id}-${oe + 4}`,
                                ),
                              ),
                          ],
                        }),
                      i.jsx(ua, { title: "Playlists", cards: P.playlists }),
                    ],
                  })
                : null
          : i.jsxs("div", {
              style: { marginTop: 28 },
              children: [
                U.length > 0
                  ? i.jsxs(i.Fragment, {
                      children: [
                        i.jsx("h2", {
                          style: {
                            fontSize: 22,
                            fontWeight: 700,
                            marginBottom: 14,
                          },
                          children: "Recherches récentes",
                        }),
                        i.jsx("div", {
                          style: {
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                            maxWidth: 620,
                          },
                          children: U.map((G, oe) =>
                            i.jsxs(
                              "div",
                              {
                                role: "button",
                                tabIndex: 0,
                                onClick: () =>
                                  G.target ? B(G.target) : H(G.query),
                                onKeyDown: (L) => {
                                  L.key === "Enter" &&
                                    (G.target ? B(G.target) : H(G.query));
                                },
                                style: {
                                  height: 64,
                                  padding: "8px 12px",
                                  borderRadius: 10,
                                  background: "rgba(var(--glass-rgb), 0.06)",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 14,
                                  cursor: "pointer",
                                },
                                children: [
                                  G.thumb
                                    ? i.jsx("img", {
                                        src: vt(G.thumb),
                                        alt: "",
                                        style: {
                                          width: 48,
                                          height: 48,
                                          borderRadius: G.round ? "50%" : 6,
                                          objectFit: "cover",
                                          flexShrink: 0,
                                        },
                                      })
                                    : i.jsx("div", {
                                        style: {
                                          width: 48,
                                          height: 48,
                                          borderRadius: G.round ? "50%" : 6,
                                          background:
                                            "rgba(var(--glass-rgb), 0.1)",
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                        },
                                        children: i.jsx(wc, { size: 18 }),
                                      }),
                                  i.jsxs("div", {
                                    style: { minWidth: 0, flex: 1 },
                                    children: [
                                      i.jsx("div", {
                                        style: {
                                          fontSize: 15,
                                          fontWeight: 600,
                                          whiteSpace: "nowrap",
                                          overflow: "hidden",
                                          textOverflow: "ellipsis",
                                        },
                                        children: G.title,
                                      }),
                                      i.jsx("div", {
                                        style: {
                                          fontSize: 13,
                                          color: "var(--text-dim)",
                                          whiteSpace: "nowrap",
                                          overflow: "hidden",
                                          textOverflow: "ellipsis",
                                        },
                                        children: G.subtitle,
                                      }),
                                    ],
                                  }),
                                  i.jsx("button", {
                                    type: "button",
                                    className: "icon-circle-btn",
                                    title: "Retirer des recherches récentes",
                                    "aria-label": "Retirer cette recherche",
                                    onClick: (L) => {
                                      (L.stopPropagation(), j(oe));
                                    },
                                    children: i.jsx(Uc, { size: 14 }),
                                  }),
                                ],
                              },
                              `${G.query}-${oe}`,
                            ),
                          ),
                        }),
                      ],
                    })
                  : i.jsx("p", {
                      style: {
                        fontSize: 15,
                        color: "var(--text-dim)",
                        marginBottom: 18,
                      },
                      children:
                        "Recherchez des artistes, titres, albums et playlists sur YouTube Music.",
                    }),
                i.jsxs("div", {
                  style: { marginTop: 26 },
                  children: [
                    i.jsx("div", {
                      style: {
                        fontSize: 12,
                        fontWeight: 700,
                        letterSpacing: "0.07em",
                        textTransform: "uppercase",
                        color: "var(--text-faint)",
                        marginBottom: 10,
                      },
                      children: "Recherches populaires",
                    }),
                    i.jsx("div", {
                      style: { display: "flex", flexWrap: "wrap", gap: 8 },
                      children: Iv.map((G) =>
                        i.jsx(
                          "button",
                          {
                            type: "button",
                            className: "chip",
                            onClick: () => H(G),
                            children: G,
                          },
                          G,
                        ),
                      ),
                    }),
                  ],
                }),
              ],
            }),
      ],
    });
  };
function rf(c) {
  return !c || c <= 0
    ? ""
    : `${(c / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}
const Fv = ({ size: c = 16 }) =>
    i.jsxs("svg", {
      width: c,
      height: c,
      viewBox: "0 0 24 24",
      "aria-hidden": "true",
      style: { flexShrink: 0 },
      children: [
        i.jsx("path", {
          fill: "#4285F4",
          d: "M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z",
        }),
        i.jsx("path", {
          fill: "#34A853",
          d: "M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z",
        }),
        i.jsx("path", {
          fill: "#FBBC05",
          d: "M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z",
        }),
        i.jsx("path", {
          fill: "#EA4335",
          d: "M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z",
        }),
      ],
    }),
  Fs = ({ on: c, onToggle: f, label: y }) =>
    i.jsx("button", {
      type: "button",
      className: `toggle-switch${c ? " on" : ""}`,
      role: "switch",
      "aria-checked": c,
      "aria-label": y,
      onClick: f,
    }),
  Wv = () => {
    const {
        settings: c,
        updateSettings: f,
        accountProfile: y,
        openAccountModal: o,
        selectProfile: b,
        syncAccount: C,
        signOutAccount: B,
        showToast: U,
        setEqOpen: setProEqOpen,
        setShortcutsOpen: setProShortcutsOpen,
      } = bt(),
      [D, j] = h.useState(!1),
      [q, m] = h.useState(null),
      [S, ee] = h.useState(null),
      [pendingStatsSource, setPendingStatsSource] = h.useState(null),
      { lang: appLang, setLang: setAppLang, t: tr } = useI18n();
    h.useEffect(() => {
      let w = !0;
      return (
        fetch("/api/release/info")
          .then((_) => (_.ok ? _.json() : null))
          .then((_) => {
            w &&
              _ &&
              (_.setupAvailable || _.available || _.exeAvailable) &&
              ee(_);
          })
          .catch(() => {}),
        () => {
          w = !1;
        }
      );
    }, []);
    const ye = async () => {
      if (!(!c.ytmCookie || D)) {
        j(!0);
        try {
          const w = await C();
          U(
            w.profiles.length > 0
              ? `${w.profiles.length} profil${w.profiles.length > 1 ? "s" : ""} synchronisé${w.profiles.length > 1 ? "s" : ""}`
              : "Session actualisée",
          );
        } catch (w) {
          U(
            (w == null ? void 0 : w.message) ||
              "Impossible d’actualiser le compte",
          );
        } finally {
          j(!1);
        }
      }
    };
    return i.jsxs("div", {
      className: "page-enter settings-page-centered",
      children: [
        i.jsx("h1", { className: "page-title", children: tr("settings_title") }),
        i.jsxs("div", {
          className: "settings-group",
          children: [
            i.jsx("div", {
              style: { fontSize: 16, fontWeight: 700, marginBottom: 4 },
              children: tr("lang_card_title"),
            }),
            i.jsx("div", {
              style: { fontSize: 13, color: "var(--text-dim)", marginBottom: 12 },
              children: tr("lang_card_desc"),
            }),
            i.jsx("div", {
              style: { display: "flex", flexWrap: "wrap", gap: 8 },
              children: SUPPORTED_LANGS.map((item) =>
                i.jsx(
                  "button",
                  {
                    type: "button",
                    className: item.code === appLang ? "pill primary" : "pill",
                    onClick: () => setAppLang(item.code),
                    children: item.label,
                  },
                  item.code,
                ),
              ),
            }),
          ],
        }),
        i.jsxs("div", {
          className: "settings-group",
          children: [
            i.jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 8,
              },
              children: [
                i.jsxs("div", {
                  style: {
                    fontSize: 16,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  },
                  children: [
                    i.jsx(mf, { size: 17 }),
                    "Compte Google & Profils YouTube",
                    i.jsxs("span", {
                      className: "profile-badge",
                      children: ["v", Ps],
                    }),
                  ],
                }),
                y.signedIn &&
                  i.jsxs("span", {
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: "#4ade80",
                    },
                    children: [
                      i.jsx(ff, { size: 14 }),
                      "Connecté en tant que ",
                      y.name || "Compte Google",
                    ],
                  }),
              ],
            }),
            i.jsx("div", {
              style: {
                fontSize: 13,
                color: "var(--text-dim)",
                marginBottom: 14,
                lineHeight: 1.45,
              },
              children: y.signedIn
                ? "Votre bibliothèque YouTube Music, vos playlists et vos sélections d’accueil sont synchronisées. Sélectionnez votre profil ou votre chaîne active ci-dessous."
                : "La navigation anonyme fonctionne immédiatement. Connectez votre compte Google pour synchroniser votre bibliothèque YouTube Music et basculer entre vos différents profils et chaînes.",
            }),
            y.signedIn
              ? i.jsxs(i.Fragment, {
                  children: [
                    y.profiles.length > 0 &&
                      i.jsx("div", {
                        className: "profile-list",
                        style: { marginBottom: 14 },
                        children: y.profiles.map((w) => {
                          var P;
                          const _ = w.id === y.activeProfileId || w.isSelected,
                            ue = q === w.id,
                            se = w.avatar ? vt(w.avatar) : "";
                          return i.jsxs(
                            "button",
                            {
                              type: "button",
                              className: `profile-option-card${_ ? " selected" : ""}`,
                              disabled: !!q,
                              onClick: async () => {
                                if (!_) {
                                  m(w.id);
                                  try {
                                    await b(w);
                                  } catch (pe) {
                                    U(
                                      (pe == null ? void 0 : pe.message) ||
                                        "Impossible de changer de profil",
                                    );
                                  } finally {
                                    m(null);
                                  }
                                }
                              },
                              children: [
                                i.jsx("div", {
                                  className: "profile-avatar",
                                  children: se
                                    ? i.jsx("img", {
                                        src: se,
                                        alt: w.name,
                                        draggable: !1,
                                        style: {
                                          width: "100%",
                                          height: "100%",
                                          objectFit: "cover",
                                        },
                                      })
                                    : ((P = w.name[0]) == null
                                        ? void 0
                                        : P.toUpperCase()) || "U",
                                }),
                                i.jsxs("div", {
                                  style: {
                                    flex: 1,
                                    minWidth: 0,
                                    textAlign: "left",
                                  },
                                  children: [
                                    i.jsxs("div", {
                                      style: {
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 7,
                                        flexWrap: "wrap",
                                      },
                                      children: [
                                        i.jsx("span", {
                                          style: {
                                            fontSize: 14,
                                            fontWeight: 700,
                                            whiteSpace: "nowrap",
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                          },
                                          children: w.name,
                                        }),
                                        i.jsx("span", {
                                          className: "profile-badge",
                                          children: w.isPrimary
                                            ? "Profil principal"
                                            : "Chaîne associée",
                                        }),
                                      ],
                                    }),
                                    i.jsx("div", {
                                      style: {
                                        fontSize: 12,
                                        color: "var(--text-dim)",
                                        marginTop: 2,
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      },
                                      children:
                                        w.byline ||
                                        (w.pageId
                                          ? "Chaîne YouTube / Compte de marque"
                                          : "Compte Google principal"),
                                    }),
                                  ],
                                }),
                                i.jsx("div", {
                                  style: {
                                    flexShrink: 0,
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 6,
                                  },
                                  children: ue
                                    ? i.jsx("span", {
                                        className: "profile-badge",
                                        children: "Changement…",
                                      })
                                    : _
                                      ? i.jsxs("span", {
                                          className: "profile-badge",
                                          style: {
                                            background: "var(--accent)",
                                            color: "var(--accent-fg, #ffffff)",
                                          },
                                          children: [
                                            i.jsx(of, {
                                              size: 12,
                                              style: { marginRight: 4 },
                                            }),
                                            "Actif",
                                          ],
                                        })
                                      : i.jsx("span", {
                                          className: "profile-badge",
                                          children: "Choisir",
                                        }),
                                }),
                              ],
                            },
                            w.id,
                          );
                        }),
                      }),
                    i.jsxs("div", {
                      style: { display: "flex", gap: 8, flexWrap: "wrap" },
                      children: [
                        i.jsxs("button", {
                          type: "button",
                          className: "pill",
                          disabled: D,
                          onClick: ye,
                          children: [
                            i.jsx(Dl, { size: 14 }),
                            D ? "Synchronisation…" : "Actualiser les profils",
                          ],
                        }),
                        i.jsxs("button", {
                          type: "button",
                          className: "pill",
                          onClick: () => o("profiles"),
                          children: [
                            i.jsx(mf, { size: 14 }),
                            "Gérer / ID de chaîne",
                          ],
                        }),
                        i.jsxs("button", {
                          type: "button",
                          className: "pill",
                          onClick: () => o("login"),
                          children: [
                            i.jsx(Z0, { size: 14 }),
                            "Changer de compte Google",
                          ],
                        }),
                        i.jsxs("button", {
                          type: "button",
                          className: "pill",
                          onClick: async () => {
                            await B();
                          },
                          children: [i.jsx(Y0, { size: 14 }), "Déconnexion"],
                        }),
                      ],
                    }),
                  ],
                })
              : i.jsx("div", {
                  style: { display: "flex", gap: 10, flexWrap: "wrap" },
                  children: i.jsxs("button", {
                    type: "button",
                    className: "pill primary",
                    onClick: () => o("login"),
                    children: [
                      i.jsx(Fv, { size: 16 }),
                      "Se connecter avec Google",
                    ],
                  }),
                }),
          ],
        }),
        i.jsxs("div", {
          className: "settings-group",
          children: [
            i.jsx("div", {
              style: { fontSize: 16, fontWeight: 700, marginBottom: 4 },
              children: "Apparence et thèmes",
            }),
            i.jsx("div", {
              style: {
                fontSize: 13,
                color: "var(--text-dim)",
                marginBottom: 12,
              },
              children:
                "Choisissez un préréglage visuel BitChord 2.0, le mode d’affichage et la police d’écriture.",
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Mode d’affichage",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Basculer entre le verre liquide sombre, le mode clair teinté ou le thème système",
                    }),
                  ],
                }),
                i.jsx("div", {
                  style: { display: "flex", gap: 6 },
                  children: [
                    ["dark", "Sombre"],
                    ["light", "Clair"],
                    ["system", "Système"],
                  ].map(([w, _]) =>
                    i.jsx(
                      "button",
                      {
                        type: "button",
                        className: `chip${c.themeMode === w ? " active" : ""}`,
                        onClick: () => f({ themeMode: w }),
                        children: _,
                      },
                      w,
                    ),
                  ),
                }),
              ],
            }),
            i.jsxs("div", {
              style: { paddingTop: 14, paddingBottom: 8 },
              children: [
                i.jsx("div", {
                  style: { fontSize: 14.5, fontWeight: 600 },
                  children: "Préréglages visuels",
                }),
                i.jsx("div", {
                  className: "preset-grid",
                  children: yf.map((w) => {
                    const _ = c.presetId === w.id;
                    return i.jsxs(
                      "button",
                      {
                        type: "button",
                        className: `preset-card${_ ? " selected" : ""}`,
                        onClick: () => {
                          (f({ presetId: w.id }),
                            U(`Préréglage « ${w.name} » appliqué`));
                        },
                        children: [
                          i.jsxs("div", {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginBottom: 8,
                            },
                            children: [
                              i.jsx("span", {
                                style: {
                                  width: 24,
                                  height: 24,
                                  borderRadius: "50%",
                                  background: `linear-gradient(135deg, ${w.swatch[0]} 45%, ${w.swatch[1]} 100%)`,
                                  border: "1px solid rgba(255,255,255,0.22)",
                                },
                              }),
                              _ &&
                                i.jsx(of, {
                                  size: 15,
                                  style: { color: "var(--accent)" },
                                }),
                            ],
                          }),
                          i.jsx("div", {
                            style: {
                              fontSize: 14,
                              fontWeight: 700,
                              marginBottom: 3,
                            },
                            children: w.name,
                          }),
                          i.jsx("div", {
                            style: {
                              fontSize: 11.5,
                              color: "var(--text-dim)",
                              lineHeight: 1.35,
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            },
                            children: w.blurb,
                          }),
                        ],
                      },
                      w.id,
                    );
                  }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Police d’écriture",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Utilisée pour l’interface et les paroles karaoké",
                    }),
                  ],
                }),
                i.jsx("div", {
                  style: {
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                    justifyContent: "flex-end",
                  },
                  children: gf.map((w) =>
                    i.jsx(
                      "button",
                      {
                        type: "button",
                        className: `chip${c.fontChoice === w.id ? " active" : ""}`,
                        style: { fontFamily: w.css },
                        onClick: () => f({ fontChoice: w.id }),
                        children: w.label,
                      },
                      w.id,
                    ),
                  ),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Arrière-plan animé Kawarp",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Effet WebGL fluide issu de la pochette pendant la lecture",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Arrière-plan animé",
                  on: c.animBg,
                  onToggle: () => f({ animBg: !c.animBg }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Impulsion réactive à l’audio",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Moduler l’animation de fond selon l’énergie des basses en temps réel",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Arrière-plan réactif à l’audio",
                  on: c.reactiveBg,
                  onToggle: () => f({ reactiveBg: !c.reactiveBg }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Lecteur fidèle à l’appli BitChord",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Affiche le lecteur plein écran et la file d’attente comme l’application BitChord (pochette fondue, Spotify Canvas plein cadre cliquable en mode épuré, paroles en direct)",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Lecteur fidèle à l’appli BitChord",
                  on: c.faithfulBitChordPlayer !== !1,
                  onToggle: () =>
                    f({
                      faithfulBitChordPlayer:
                        c.faithfulBitChordPlayer === !1,
                    }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Lecteur moderne flottant (Noir Spotify)",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Active la capsule flottante BitChord à la place de la barre inférieure Spotify lorsque le thème Noir Spotify est sélectionné",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Lecteur moderne flottant (Noir Spotify)",
                  on: c.spotifyModernPlayer === !0,
                  onToggle: () =>
                    f({ spotifyModernPlayer: c.spotifyModernPlayer !== !0 }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Flou autour de la pochette en plein écran",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Fond les bords de la pochette, de la pochette animée ou du Canvas en plein écran (pochette, paroles, file d’attente). Désactivez pour un cadre net et moderne.",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Flou autour de la pochette en plein écran",
                  on: c.fullscreenCoverBlur !== !1,
                  onToggle: () =>
                    f({
                      fullscreenCoverBlur: c.fullscreenCoverBlur === !1,
                    }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              style: { flexDirection: "column", alignItems: "stretch", gap: 10 },
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Icône de l’application",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children: "Choisissez le logo officiel BitChord affiché dans l’application",
                    }),
                  ],
                }),
                i.jsx("div", {
                  style: {
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))",
                    gap: 8,
                  },
                  children: [
                    { id: "default", label: "Classique" },
                    { id: "monochrome", label: "Monochrome" },
                    { id: "liquid-glass", label: "Glass Clair" },
                    { id: "liquid-glass-dark", label: "Glass Sombre" },
                    { id: "liquid-glass-clear", label: "Cristal" },
                    { id: "liquid-glass-clear-dark", label: "Nuit" },
                    { id: "silver", label: "Argent" },
                    { id: "cyan", label: "Cyan" },
                    { id: "violet", label: "Violet" },
                  ].map((item) => {
                    const selected = (c.appIcon || "default") === item.id;
                    return i.jsxs(
                      "button",
                      {
                        type: "button",
                        onClick: () => f({ appIcon: item.id }),
                        style: {
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: 6,
                          padding: "8px 6px",
                          borderRadius: 12,
                          cursor: "pointer",
                          background: selected
                            ? "rgba(255, 255, 255, 0.14)"
                            : "rgba(255, 255, 255, 0.04)",
                          border: selected
                            ? "1px solid rgba(255, 255, 255, 0.45)"
                            : "1px solid rgba(255, 255, 255, 0.08)",
                          color: "inherit",
                        },
                        children: [
                          i.jsx("img", {
                            src: `/icons/${item.id}.png`,
                            alt: item.label,
                            width: 38,
                            height: 38,
                            style: {
                              width: 38,
                              height: 38,
                              borderRadius: 9,
                              objectFit: "cover",
                              background: "#16151c",
                            },
                          }),
                          i.jsx("span", {
                            style: { fontSize: 11, fontWeight: selected ? 600 : 500 },
                            children: item.label,
                          }),
                        ],
                      },
                      item.id,
                    );
                  }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Source des streams et auditeurs",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children: `Source active : ${((c.statsSource || "spotify") === "spotify" ? "Spotify" : "YouTube Music")} · Rechargement nécessaire pour éviter tout conflit`,
                    }),
                  ],
                }),
                i.jsx("div", {
                  style: { display: "flex", gap: 6, flexWrap: "wrap" },
                  children: [
                    ["spotify", "Spotify"],
                    ["youtube", "YouTube Music"],
                  ].map(([srcId, srcLabel]) => {
                    const active = (c.statsSource || "spotify") === srcId;
                    return i.jsx(
                      "button",
                      {
                        type: "button",
                        className: `chip${active ? " active" : ""}`,
                        onClick: () => {
                          if (!active) setPendingStatsSource(srcId);
                        },
                        children: srcLabel,
                      },
                      srcId,
                    );
                  }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Photos et logos artistes Apple Music",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Affiche les photos de profil et les typographies personnalisées Apple Music sur les pages d’artistes",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Photos et logos artistes Apple Music",
                  on: c.appleArtistBranding !== !1,
                  onToggle: () =>
                    f({
                      appleArtistBranding: c.appleArtistBranding === !1,
                    }),
                }),
              ],
            }),
          ],
        }),
        i.jsxs("div", {
          className: "settings-group",
          children: [
            i.jsx("div", {
              style: { fontSize: 16, fontWeight: 700, marginBottom: 4 },
              children: "Paroles karaoké BetterLyrics",
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsxs("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: [
                        "Taille des paroles (",
                        Math.round(c.lyricsScale * 100),
                        " %)",
                      ],
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Ajuster la taille des paroles affichées dans En cours de lecture",
                    }),
                  ],
                }),
                i.jsx("input", {
                  type: "range",
                  min: 0.75,
                  max: 1.4,
                  step: 0.05,
                  value: c.lyricsScale,
                  onChange: (w) => f({ lyricsScale: Number(w.target.value) }),
                  style: {
                    width: 150,
                    accentColor: "var(--accent)",
                    cursor: "pointer",
                  },
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsxs("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: [
                        "Décalage global (",
                        c.lyricsOffsetMs > 0 ? "+" : "",
                        c.lyricsOffsetMs,
                        " ms)",
                      ],
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Ajuster finement la synchronisation des mots et des lignes",
                    }),
                  ],
                }),
                i.jsxs("div", {
                  style: { display: "flex", alignItems: "center", gap: 6 },
                  children: [
                    i.jsx("button", {
                      type: "button",
                      className: "chip",
                      onClick: () =>
                        f({
                          lyricsOffsetMs: Math.max(
                            -2e3,
                            c.lyricsOffsetMs - 100,
                          ),
                        }),
                      children: "-100 ms",
                    }),
                    i.jsx("button", {
                      type: "button",
                      className: "chip",
                      onClick: () => f({ lyricsOffsetMs: 0 }),
                      children: "Réinitialiser",
                    }),
                    i.jsx("button", {
                      type: "button",
                      className: "chip",
                      onClick: () =>
                        f({
                          lyricsOffsetMs: Math.min(2e3, c.lyricsOffsetMs + 100),
                        }),
                      children: "+100 ms",
                    }),
                  ],
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Points de pause instrumentale",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Afficher trois points animés lors des pauses instrumentales de plus de 5 s",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Points de pause instrumentale",
                  on: c.showInstrumentalDots,
                  onToggle: () =>
                    f({ showInstrumentalDots: !c.showInstrumentalDots }),
                }),
              ],
            }),
          ],
        }),
        i.jsxs("div", {
          className: "settings-group",
          children: [
            i.jsx("div", {
              style: { fontSize: 16, fontWeight: 700, marginBottom: 4 },
              children: "Audio et file d’attente",
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Lecture automatique",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Enchaîner automatiquement avec la radio YouTube Music à la fin de la file",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Lecture automatique",
                  on: c.autoplay,
                  onToggle: () => f({ autoplay: !c.autoplay }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Normalisation du volume",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Équilibrer le volume sonore autour de -14 LUFS sur les flux audio directs",
                    }),
                  ],
                }),
                i.jsx(Fs, {
                  label: "Normalisation du volume",
                  on: c.normalizeVolume,
                  onToggle: () => f({ normalizeVolume: !c.normalizeVolume }),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Moteur audio",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "« Auto » diffuse l’audio WebAudio Opus directement avec repli automatique vers YouTube IFrame",
                    }),
                  ],
                }),
                i.jsxs("div", {
                  style: { display: "flex", gap: 6 },
                  children: [
                    i.jsx("button", {
                      type: "button",
                      className: `chip${c.playbackBackend === "auto" ? " active" : ""}`,
                      onClick: () => f({ playbackBackend: "auto" }),
                      children: "Auto",
                    }),
                    i.jsx("button", {
                      type: "button",
                      className: `chip${c.playbackBackend === "iframe" ? " active" : ""}`,
                      onClick: () => f({ playbackBackend: "iframe" }),
                      children: "YouTube IFrame",
                    }),
                  ],
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Qualité vidéo par défaut (« Passer à la vidéo »)",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Résolution utilisée par défaut lors du basculement vers le clip vidéo officiel",
                    }),
                  ],
                }),
                i.jsx("div", {
                  style: { display: "flex", gap: 6, flexWrap: "wrap" },
                  children: VIDEO_QUALITY_OPTIONS.map((opt) =>
                    i.jsx(
                      "button",
                      {
                        type: "button",
                        className: `chip${(c.defaultVideoQuality || "auto") === opt.id ? " active" : ""}`,
                        onClick: () => f({ defaultVideoQuality: opt.id }),
                        children: opt.label,
                      },
                      opt.id,
                    ),
                  ),
                }),
              ],
            }),
            i.jsxs("div", {
              className: "settings-row",
              children: [
                i.jsxs("div", {
                  children: [
                    i.jsx("div", {
                      style: { fontSize: 14.5, fontWeight: 600 },
                      children: "Égaliseur 10 bandes, Crossfade & Raccourcis",
                    }),
                    i.jsx("div", {
                      style: { fontSize: 12.5, color: "var(--text-faint)" },
                      children:
                        "Configurer le DSP audio avancé, la vitesse/tonalité, la sortie son et les raccourcis clavier",
                    }),
                  ],
                }),
                i.jsxs("div", {
                  style: { display: "flex", gap: 8, flexWrap: "wrap" },
                  children: [
                    i.jsxs("button", {
                      type: "button",
                      className: "pill",
                      onClick: () => setProEqOpen(!0),
                      children: [i.jsx(ProSliders, { size: 15 }), "Ouvrir Égaliseur (E)"],
                    }),
                    i.jsxs("button", {
                      type: "button",
                      className: "pill",
                      onClick: () => setProShortcutsOpen(!0),
                      children: [
                        i.jsx(ProKeyboard, { size: 15 }),
                        IS_MAC ? "Raccourcis (⌘/)" : "Raccourcis (Ctrl+/)",
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
        i.jsxs("div", {
          className: "settings-group",
          children: [
            i.jsx("div", {
              style: { fontSize: 16, fontWeight: 700, marginBottom: 4 },
              children: "Expérience BitChord+ (Options avancées)",
            }),
            i.jsx("div", {
              style: {
                fontSize: 13,
                color: "var(--text-dim)",
                marginBottom: 12,
              },
              children:
                "Personnalisez chaque fonctionnalité visuelle, vidéo, paroles et bibliothèque selon vos préférences.",
            }),
            [
              {
                key: "appleBannerVideo",
                title: "Bannières vidéo Apple Music",
                sub: "Charge la vidéo animée en bannière sur les pages artistes (jamais sur les avatars)",
              },
              {
                key: "appleMotionArtwork",
                title: "Pochettes animées Apple Music",
                sub: "Affiche les pochettes animées Apple Music sur les albums et dans le lecteur",
              },
              {
                key: "preferSongOverVideo",
                title: "Préférer la lecture des musiques audio uniquement",
                sub: "Lit par défaut la piste audio seule au lieu du clip vidéo (le basculement manuel vers la vidéo reste disponible)",
              },
              {
                key: "autoPlayVideos",
                title: "Lire les clips en vidéo par défaut",
                sub: "Lance automatiquement le mode vidéo lorsqu’un titre est un clip officiel ou UGC",
              },
              {
                key: "autoScrollUnsyncedLyrics",
                title: "Défilement auto des paroles non synchronisées",
                sub: "Fait défiler progressivement les paroles statiques selon la progression du titre",
              },
              {
                key: "showReleaseDates",
                title: "Afficher les dates de sortie",
                sub: "Affiche la date de sortie précise sur les pages d’albums et singles",
              },
              {
                key: "showStreamsAndListeners",
                title: "Afficher les streams et auditeurs mensuels",
                sub: "Affiche les compteurs d’écoutes et d’auditeurs sur les artistes, albums et recherches",
              },
              {
                key: "hideFolderedPlaylists",
                title: "Masquer les playlists rangées dans un dossier",
                sub: "Une playlist placée dans un dossier n’apparaît plus hors de ce dossier",
              },
            ].map((opt) =>
              i.jsxs(
                "div",
                {
                  className: "settings-row",
                  children: [
                    i.jsxs("div", {
                      children: [
                        i.jsx("div", {
                          style: { fontSize: 14.5, fontWeight: 600 },
                          children: opt.title,
                        }),
                        i.jsx("div", {
                          style: { fontSize: 12.5, color: "var(--text-faint)" },
                          children: opt.sub,
                        }),
                      ],
                    }),
                    i.jsx(Fs, {
                      label: opt.title,
                      on: c[opt.key] !== !1,
                      onToggle: () => f({ [opt.key]: c[opt.key] === !1 }),
                    }),
                  ],
                },
                opt.key,
              ),
            ),
          ],
        }),
        i.jsx(ThemeStudio, {}),
        i.jsx(h.Suspense, {
          fallback: null,
          children: i.jsx(IntegrationsPanel, {}),
        }),
        !(typeof window < "u" && window.__BITCHORD_WIN_HOST__) &&
          ((S == null ? void 0 : S.setupAvailable) ||
            (S == null ? void 0 : S.available) ||
            (S == null ? void 0 : S.exeAvailable)) &&
          i.jsxs("div", {
            className: "settings-group",
            children: [
              i.jsxs("div", {
                style: {
                  fontSize: 16,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 6,
                },
                children: [
                  i.jsx(Ws, { size: 17 }),
                  "Téléchargement de l’application (Windows & macOS)",
                  i.jsxs("span", {
                    className: "profile-badge",
                    children: ["v", Ps],
                  }),
                ],
              }),
              i.jsxs("div", {
                style: {
                  fontSize: 13,
                  color: "var(--text-dim)",
                  marginBottom: 14,
                  lineHeight: 1.5,
                },
                children: [
                  "Téléchargez la dernière version v",
                  Ps,
                  " de BitChord+ avec synchronisation réelle des titres aimés et de l’historique d’écoute, gestion complète des chaînes de marque et installateur Windows avec raccourcis Bureau / Menu Démarrer et désinstalleur.",
                ],
              }),
              i.jsxs("div", {
                style: {
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  marginBottom: 10,
                },
                children: [
                  S.setupAvailable &&
                    i.jsxs("a", {
                      href: "/api/release/download?target=setup",
                      download: S.setupFilename,
                      target: "_blank",
                      rel: "noopener",
                      className: "pill primary",
                      children: [
                        i.jsx(Ws, { size: 15 }),
                        "Installateur Windows (.exe",
                        S.setupSize ? ` · ${rf(S.setupSize)}` : "",
                        ")",
                      ],
                    }),
                  S.available &&
                    i.jsxs("a", {
                      href: "/api/release/download",
                      download: S.zipFilename,
                      target: "_blank",
                      rel: "noopener",
                      className: S.setupAvailable ? "pill" : "pill primary",
                      children: [
                        i.jsx(Ws, { size: 15 }),
                        "Archive complète (.zip",
                        S.zipSize ? ` · ${rf(S.zipSize)}` : "",
                        ")",
                      ],
                    }),
                  S.exeAvailable &&
                    i.jsxs("a", {
                      href: "/api/release/download?target=exe",
                      download: S.exeFilename,
                      target: "_blank",
                      rel: "noopener",
                      className: "pill",
                      children: [
                        i.jsx(Ws, { size: 15 }),
                        "Exécutable portable Windows (.exe",
                        S.exeSize ? ` · ${rf(S.exeSize)}` : "",
                        ")",
                      ],
                    }),
                ],
              }),
              i.jsxs("div", {
                style: {
                  fontSize: 12,
                  color: "var(--text-faint)",
                  lineHeight: 1.45,
                },
                children: [
                  "Astuce : lancez simplement « ",
                  S.setupFilename,
                  " » sous Windows pour installer l’application et ses raccourcis (elle fermera automatiquement toute instance précédente). Si le panneau d’aperçu intégré bloque le téléchargement, ouvrez d’abord l’aperçu dans un nouvel onglet de votre navigateur.",
                ],
              }),
            ],
          }),
        pendingStatsSource &&
          i.jsx("div", {
            className: "modal-backdrop",
            onClick: () => setPendingStatsSource(null),
            children: i.jsxs("div", {
              className: "modal-card",
              role: "dialog",
              "aria-modal": "true",
              "aria-label": "Changer la source des streams et auditeurs",
              onClick: (ev) => ev.stopPropagation(),
              style: { maxWidth: 420 },
              children: [
                i.jsx("div", {
                  style: { fontSize: 17, fontWeight: 700, marginBottom: 8 },
                  children: "Confirmer le changement ?",
                }),
                i.jsx("div", {
                  style: {
                    fontSize: 13.5,
                    color: "var(--text-dim)",
                    lineHeight: 1.5,
                    marginBottom: 18,
                  },
                  children: `Passer les streams des titres et les auditeurs mensuels sur « ${pendingStatsSource === "spotify" ? "Spotify" : "YouTube Music"} » nécessite de recharger l’application pour éviter tout conflit.`,
                }),
                i.jsxs("div", {
                  style: { display: "flex", justifyContent: "flex-end", gap: 10 },
                  children: [
                    i.jsx("button", {
                      type: "button",
                      className: "pill",
                      onClick: () => setPendingStatsSource(null),
                      children: "Annuler",
                    }),
                    i.jsx("button", {
                      type: "button",
                      className: "pill primary",
                      onClick: () => {
                        const target = pendingStatsSource;
                        f({ statsSource: target });
                        setPendingStatsSource(null);
                        window.setTimeout(() => window.location.reload(), 120);
                      },
                      children: "Confirmer et recharger",
                    }),
                  ],
                }),
              ],
            }),
          }),
      ],
    });
  },
  Pv = () => {
    const {
        route: c,
        currentTrack: f,
        playback: y,
        settings: o,
        accentColor: b,
        isLightMode: C,
        npOpen: B,
        queueOpen,
        sidebarCollapsed,
        setSidebarCollapsed,
        confirmDialog,
        resolveConfirm,
        creditsTrack,
        setCreditsTrack,
      } = bt();
    Ji.useEffect(() => {
      if (typeof document === "undefined") return;
      const activeAppIcon = (o == null ? void 0 : o.appIcon) || "default";
      const lnk = document.querySelector('link[rel="icon"]');
      if (lnk) lnk.setAttribute("href", `/icons/${activeAppIcon}.png`);
    }, [o == null ? void 0 : o.appIcon]);
    const sidebarWidthRef = Ji.useRef(
        Math.max(210, Math.min(460, Number(Wn("sidebar_w", 280)) || 280)),
      ),
      rightWidthRef = Ji.useRef(
        Math.max(300, Math.min(396, Number(Wn("queue_w", 372)) || 372)),
      );
    Ji.useEffect(() => {
      const root = document.documentElement;
      root.style.setProperty("--sidebar-w", `${sidebarWidthRef.current}px`);
      root.style.setProperty("--right-panel-w", `${rightWidthRef.current}px`);
    }, []);
    const startPaneResize = Ji.useCallback(
      (side, ev) => {
        if (ev.button !== 0) return;
        ev.preventDefault();
        const startX = ev.clientX,
          startW =
            side === "left"
              ? sidebarCollapsed
                ? 80
                : sidebarWidthRef.current
              : rightWidthRef.current;
        let rafId = 0,
          pendingW = startW;
        document.body.classList.add("is-resizing-pane");
        const applyW = (nextW) => {
          pendingW = nextW;
          if (rafId) return;
          rafId = window.requestAnimationFrame(() => {
            rafId = 0;
            if (side === "left") {
              if (pendingW < 145) {
                setSidebarCollapsed(!0);
              } else {
                sidebarCollapsed && setSidebarCollapsed(!1);
                const clamped = Math.max(210, Math.min(460, Math.round(pendingW)));
                sidebarWidthRef.current = clamped;
                document.documentElement.style.setProperty("--sidebar-w", `${clamped}px`);
              }
            } else {
              const clamped = Math.max(300, Math.min(396, Math.round(pendingW)));
              rightWidthRef.current = clamped;
              document.documentElement.style.setProperty("--right-panel-w", `${clamped}px`);
            }
          });
        };
        const onMove = (mv) => {
          const dx = mv.clientX - startX;
          applyW(side === "left" ? startW + dx : startW - dx);
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          document.body.classList.remove("is-resizing-pane");
          rafId && window.cancelAnimationFrame(rafId);
          Ol("sidebar_w", sidebarWidthRef.current);
          Ol("queue_w", rightWidthRef.current);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      },
      [sidebarCollapsed, setSidebarCollapsed],
    );
    const resetPaneWidth = Ji.useCallback((side) => {
      if (side === "left") {
        setSidebarCollapsed(!1);
        sidebarWidthRef.current = 280;
        document.documentElement.style.setProperty("--sidebar-w", "280px");
        Ol("sidebar_w", 280);
      } else {
        rightWidthRef.current = 372;
        document.documentElement.style.setProperty("--right-panel-w", "372px");
        Ol("queue_w", 372);
      }
    }, [setSidebarCollapsed]);
    const isDockedBar =
      ti(o.presetId).chrome.playerBar === "docked" &&
      !(o.presetId === "spotify-noir" && o.spotifyModernPlayer === !0);
    Ji.useEffect(() => {
      if (typeof document === "undefined") return;
      document.documentElement.dataset.preset = o.presetId || "spotify-noir";
    }, [o.presetId]);
    const S = ti(o.presetId).background,
      ee =
        S.pageBg === "same"
          ? S.mode
          : S.pageBg === "static"
            ? "cover_static"
            : S.pageBg === "accent"
              ? "accent_gradient"
              : "solid",
      ye = f ? $t(f.thumbs, 544) : "",
      w = () => {
        switch (c.page) {
          case "home":
            return i.jsx(
              $v,
              { moodParams: c.moodParams },
              `home-${c.moodParams || "all"}`,
            );
          case "explore":
            return i.jsx(Qv, {}, "explore");
          case "search":
            return i.jsx(Jv, { query: c.query }, "search");
          case "artist":
            return i.jsx(Xv, { id: c.id }, `artist-${c.id}`);
          case "album":
            return i.jsx(q0, { id: c.id, kind: "album" }, `album-${c.id}`);
          case "playlist":
            return i.jsx(q0, { id: c.id, kind: "playlist" }, `pl-${c.id}`);
          case "mood":
            return i.jsx(
              Kv,
              { title: c.title, params: c.params },
              `mood-${c.params}`,
            );
          case "library":
            return i.jsx(Zv, { tab: c.tab }, `lib-${c.tab}`);
          case "downloads":
            return i.jsx(DownloadsPage, {}, "downloads");
          case "stats":
            return i.jsx(StatsPage, {}, "stats");
          case "settings":
            return i.jsx(Wv, {}, "settings");
        }
      };
    return i.jsxs("div", {
      className: `app-shell${isDockedBar ? " has-docked-bar" : ""}`,
      children: [
        i.jsx("div", {
          className: "app-bg-layer",
          children: i.jsx(ey, {
            artUrl: ye,
            mode: ee,
            accentColor: b,
            solidColor: S.solid,
            intensity: S.intensity * 0.9,
            saturation: S.saturation * 0.9,
            speed: S.speed,
            scale: Math.max(1, S.scale - 0.08),
            dim: S.pageDim,
            reactive: S.reactive,
            scrim: S.scrim * 0.72,
            animated: o.animBg && !B,
            reactiveEnabled: o.reactiveBg,
            playing: y.playing,
            lightMode: C,
          }),
        }),
        i.jsx(TitleBarHeader, { version: Ps }),
        i.jsxs("div", {
          className: "app-main-wrap",
          children: [
            i.jsx(Gv, {}),
            i.jsx("div", {
              className: "pane-resizer pane-resizer--left",
              role: "separator",
              "aria-orientation": "vertical",
              title: "Redimensionner la bibliothèque (double-clic pour réinitialiser)",
              onPointerDown: (ev) => startPaneResize("left", ev),
              onDoubleClick: () => resetPaneWidth("left"),
            }),
            i.jsxs("div", {
              className: "app-content-col",
              children: [
                i.jsx(BitChordPlayBanner, {}),
                i.jsx("main", {
                  className: "page-scroll bc-scroll",
                  children: i.jsx(h.Suspense, { fallback: null, children: w() }),
                }),
                !isDockedBar && i.jsx(Lv, {}),
              ],
            }),
            queueOpen &&
              i.jsx("div", {
                className: "pane-resizer pane-resizer--right",
                role: "separator",
                "aria-orientation": "vertical",
                title: "Redimensionner la file d’attente (double-clic pour réinitialiser)",
                onPointerDown: (ev) => startPaneResize("right", ev),
                onDoubleClick: () => resetPaneWidth("right"),
              }),
            i.jsx(Dv, {}),
          ],
        }),
        isDockedBar && i.jsx(Lv, {}),
        i.jsx(qv, {}),
        i.jsx(Cv, {}),
        i.jsx(Bv, {}),
        i.jsx(Hv, {}),
        i.jsx(Tv, {}),
        i.jsx(PlayerTrackMenu, {}),
        i.jsx(BitChordPlayBridgeSync, {}),
        i.jsx(BitChordPlayModal, {}),
        i.jsx(ConfirmModal, { dialog: confirmDialog, onResolve: resolveConfirm }),
        i.jsxs(h.Suspense, {
          fallback: null,
          children: [
            i.jsx(EqualizerModal, {}),
            creditsTrack &&
              i.jsx(TrackCreditsModal, {
                track: creditsTrack,
                onClose: () => setCreditsTrack(null),
              }),
            i.jsx(MiniPlayerPiP, {}),
          ],
        }),
        i.jsx(ShortcutsModal, {}),
        i.jsx(ImportPlaylistModal, {}),
        i.jsx(ProEffectsSync, {}),
        i.jsx(UpdateBanner, {}),
        i.jsx(OnboardingModal, {}),
        i.jsx(Vv, {}),
      ],
    });
  },
  eb = () => i.jsx(jv, { children: i.jsx(Pv, {}) });

export const AppRoot = eb;
export default eb;
