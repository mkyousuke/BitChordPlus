"use strict";

const crypto = require("node:crypto");
const path = require("node:path");
const { writeJsonAtomic, readJsonSafe } = require("./integrations-store");

const ARTIST_SEP_RE = /^(?:[•,&/+×x]|et|and|feat\.?|ft\.?|featuring|avec|with|artiste inconnu)$/i;
const DEFAULT_FIREBASE_URL = "";
const DEFAULT_ROOM_CODE = "";
const DEFAULT_PLATFORM = process.platform === "darwin" ? "macos" : "windows";
const DEFAULT_DEVICE_ID = process.platform === "darwin" ? "mac-bitchord" : "pc-bitchord";
const DEFAULT_DEVICE_NAME = process.platform === "darwin" ? "MacBook" : "PC Bureau";
const SYNC_COOLDOWN_MS = 30_000;
const RECORD_DEBOUNCE_MS = 4_000;
const KEEP_MONTHS = 36;

function cleanArtistToken(raw) {
  return String(raw || "")
    .replace(/^[\s,•&/+]+|[\s,•&/+]+$/g, "")
    .trim();
}

function isArtistSeparator(raw) {
  const c = cleanArtistToken(raw);
  return !c || ARTIST_SEP_RE.test(c);
}

function sanitizeTrackArtists(artistsList) {
  if (!Array.isArray(artistsList)) return [];
  const seen = new Set();
  const out = [];
  for (const a of artistsList) {
    const name = cleanArtistToken(a?.name);
    if (!name || isArtistSeparator(name)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...a, name });
  }
  return out;
}

function extractPublicArtUrl(thumbs, trackId = "") {
  if (Array.isArray(thumbs)) {
    const sorted = [...thumbs]
      .filter((t) => t && typeof t.url === "string" && t.url.trim())
      .sort((a, b) => (b.width || 0) - (a.width || 0));
    for (const item of sorted) {
      let u = item.url.trim();
      if (u.startsWith("/api/art?")) {
        try {
          const qs = new URLSearchParams(u.split("?")[1] || "");
          u = qs.get("url") || "";
        } catch {
          u = "";
        }
      }
      if (/^https?:\/\//i.test(u)) return u;
    }
  }
  const cleanId = String(trackId || "").trim();
  if (cleanId && !cleanId.startsWith("http") && !cleanId.startsWith("content:")) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(cleanId)}/hqdefault.jpg`;
  }
  return null;
}

function todayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function monthKeyOf(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function emptyMonthBucket(ym) {
  return {
    month: ym,
    tracks: {},
    artists: {},
    albums: {},
    hoursMs: new Array(24).fill(0),
    daysMs: {},
  };
}

function emptyStats() {
  return {
    totalSeconds: 0,
    totalPlays: 0,
    tracks: {},
    artists: {},
    hours: new Array(24).fill(0),
    daily: {},
    months: {},
    updatedAt: Date.now(),
  };
}

function normalizeSyncConfig(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const firebaseUrl = String(r.firebaseUrl || DEFAULT_FIREBASE_URL).trim().replace(/\/+$/, "") || DEFAULT_FIREBASE_URL;
  const roomCode = String(r.roomCode || DEFAULT_ROOM_CODE).toUpperCase().trim() || DEFAULT_ROOM_CODE;
  const deviceName = String(r.deviceName || DEFAULT_DEVICE_NAME).trim() || DEFAULT_DEVICE_NAME;
  const rawDeviceId = String(r.deviceId || DEFAULT_DEVICE_ID).trim() || DEFAULT_DEVICE_ID;
  const deviceId = /^pc_[a-z0-9]{6,12}$/i.test(rawDeviceId) ? DEFAULT_DEVICE_ID : rawDeviceId;
  const enabled = r.enabled !== false;
  const ignoredPeerIds = Array.isArray(r.ignoredPeerIds)
    ? [...new Set(r.ignoredPeerIds.map((x) => String(x || "").trim()).filter(Boolean))]
    : [];
  return { enabled, firebaseUrl, roomCode, deviceId, deviceName, ignoredPeerIds };
}

function computeStreaks(dailyMap) {
  const days = Object.keys(dailyMap || {})
    .filter((d) => Number(dailyMap[d]?.seconds || 0) >= 30)
    .sort();
  if (days.length === 0) return { currentStreak: 0, bestStreak: 0 };

  const toDayNum = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86400000);
  let best = 1;
  let run = 1;
  for (let i = 1; i < days.length; i += 1) {
    if (toDayNum(days[i]) - toDayNum(days[i - 1]) === 1) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }

  const todayNum = toDayNum(todayIso());
  const lastNum = toDayNum(days[days.length - 1]);
  let current = 0;
  if (todayNum - lastNum <= 1) {
    current = 1;
    for (let i = days.length - 2; i >= 0; i -= 1) {
      if (toDayNum(days[i + 1]) - toDayNum(days[i]) === 1) current += 1;
      else break;
    }
  }
  return { currentStreak: current, bestStreak: best };
}

function ensureMonthBucket(stats, ym) {
  if (!stats.months || typeof stats.months !== "object") stats.months = {};
  const existing = stats.months[ym];
  if (existing && typeof existing === "object") {
    return {
      month: ym,
      tracks: existing.tracks && typeof existing.tracks === "object" ? existing.tracks : {},
      artists: existing.artists && typeof existing.artists === "object" ? existing.artists : {},
      albums: existing.albums && typeof existing.albums === "object" ? existing.albums : {},
      hoursMs: Array.isArray(existing.hoursMs) && existing.hoursMs.length === 24
        ? existing.hoursMs.map((v) => Number(v) || 0)
        : new Array(24).fill(0),
      daysMs: existing.daysMs && typeof existing.daysMs === "object" ? existing.daysMs : {},
    };
  }
  return emptyMonthBucket(ym);
}

/**
 * Backfill legacy stats (pre-month-buckets) once into the current month so
 * prior desktop listening history is shared cleanly with Android Replay.
 */
function backfillMonthsIfNeeded(stats) {
  const existingMonths = stats.months && typeof stats.months === "object" ? Object.keys(stats.months) : [];
  if (existingMonths.length > 0 || (Number(stats.totalPlays || 0) === 0 && Number(stats.totalSeconds || 0) === 0)) {
    return stats;
  }
  const ym = monthKeyOf(new Date(stats.updatedAt || Date.now()));
  const bucket = emptyMonthBucket(ym);
  bucket.hoursMs = (stats.hours || []).map((sec) => Math.max(0, Math.round(Number(sec || 0) * 1000)));
  for (const [iso, entry] of Object.entries(stats.daily || {})) {
    if (!iso.startsWith(`${ym}-`)) continue;
    const dayNum = String(Number(iso.slice(8, 10)));
    if (Number(dayNum) >= 1 && Number(dayNum) <= 31) {
      bucket.daysMs[dayNum] = Math.max(0, Math.round(Number(entry?.seconds || 0) * 1000));
    }
  }
  const todayKey = todayIso();
  for (const tr of Object.values(stats.tracks || {})) {
    if (!tr?.id) continue;
    const cleanArtists = sanitizeTrackArtists(tr.artists);
    const ms = Math.max(0, Math.round(Number(tr.seconds || 0) * 1000));
    const plays = Math.max(0, Math.round(Number(tr.plays || 0)));
    bucket.tracks[tr.id] = {
      id: tr.id,
      title: String(tr.title || "Sans titre"),
      artist: cleanArtists.map((a) => a.name).join(", ") || "Artiste inconnu",
      album: tr.album?.name || null,
      albumId: tr.album?.id || null,
      artistId: cleanArtists[0]?.id || null,
      art: extractPublicArtUrl(tr.thumbs, tr.id),
      ms,
      plays,
      last: Number(tr.lastPlayedAt || stats.updatedAt || Date.now()),
      days: { [todayKey]: { ms, plays } },
    };
  }
  for (const art of Object.values(stats.artists || {})) {
    const name = cleanArtistToken(art?.name);
    if (!name || isArtistSeparator(name)) continue;
    const key = name.toLowerCase();
    const ms = Math.max(0, Math.round(Number(art.seconds || 0) * 1000));
    const plays = Math.max(0, Math.round(Number(art.plays || 0)));
    bucket.artists[key] = {
      name,
      id: art.id || null,
      ms,
      plays,
      days: { [todayKey]: { ms, plays } },
    };
  }
  stats.months = { [ym]: bucket };
  return stats;
}

function recordPlayIntoMonthBucket(stats, track, listenedSec, now = new Date()) {
  const ym = monthKeyOf(now);
  const dayKey = todayIso(now);
  const dayIntKey = String(now.getDate());
  const hour = now.getHours();
  const deltaMs = Math.max(0, Math.round(listenedSec * 1000));

  const bucket = ensureMonthBucket(stats, ym);
  bucket.hoursMs[hour] = (Number(bucket.hoursMs[hour]) || 0) + deltaMs;
  bucket.daysMs[dayIntKey] = (Number(bucket.daysMs[dayIntKey]) || 0) + deltaMs;

  const cleanArtists = sanitizeTrackArtists(track.artists);
  const artistDisplay = cleanArtists.map((a) => a.name).join(", ");
  const albumName = typeof track.album === "object" ? cleanArtistToken(track.album?.name) : cleanArtistToken(track.album);
  const albumId = typeof track.album === "object" ? track.album?.id || null : null;
  const artUrl = extractPublicArtUrl(track.thumbs, track.id);

  const prevTr = bucket.tracks[track.id] || {
    id: track.id,
    title: String(track.title || "Sans titre"),
    artist: artistDisplay || "Artiste inconnu",
    album: albumName || null,
    albumId,
    artistId: cleanArtists[0]?.id || null,
    art: artUrl,
    ms: 0,
    plays: 0,
    last: 0,
    days: {},
  };
  prevTr.ms += deltaMs;
  prevTr.plays += 1;
  prevTr.last = now.getTime();
  if (track.title) prevTr.title = String(track.title);
  if (artistDisplay) prevTr.artist = artistDisplay;
  if (albumName) prevTr.album = albumName;
  if (albumId) prevTr.albumId = albumId;
  if (!prevTr.artistId && cleanArtists[0]?.id) prevTr.artistId = cleanArtists[0].id;
  if (artUrl) prevTr.art = artUrl;
  const trDay = prevTr.days[dayKey] || { ms: 0, plays: 0 };
  trDay.ms += deltaMs;
  trDay.plays += 1;
  prevTr.days[dayKey] = trDay;
  bucket.tracks[track.id] = prevTr;

  for (const art of cleanArtists) {
    const name = cleanArtistToken(art?.name);
    if (!name || isArtistSeparator(name)) continue;
    const key = name.toLowerCase();
    const prevArt = bucket.artists[key] || {
      name,
      id: art.id || null,
      ms: 0,
      plays: 0,
      days: {},
    };
    prevArt.ms += deltaMs;
    prevArt.plays += 1;
    if (!prevArt.id && art.id) prevArt.id = art.id;
    const aDay = prevArt.days[dayKey] || { ms: 0, plays: 0 };
    aDay.ms += deltaMs;
    aDay.plays += 1;
    prevArt.days[dayKey] = aDay;
    bucket.artists[key] = prevArt;
  }

  if (albumName) {
    const albKey = albumId || `${albumName.toLowerCase()}\u001f${artistDisplay.toLowerCase()}`;
    const prevAlb = bucket.albums[albKey] || {
      name: albumName,
      sub: artistDisplay || null,
      art: artUrl,
      id: albumId,
      ms: 0,
      plays: 0,
      days: {},
    };
    prevAlb.ms += deltaMs;
    prevAlb.plays += 1;
    if (!prevAlb.art && artUrl) prevAlb.art = artUrl;
    const alDay = prevAlb.days[dayKey] || { ms: 0, plays: 0 };
    alDay.ms += deltaMs;
    alDay.plays += 1;
    prevAlb.days[dayKey] = alDay;
    bucket.albums[albKey] = prevAlb;
  }

  stats.months[ym] = bucket;

  // Prune old months beyond KEEP_MONTHS
  const keys = Object.keys(stats.months).sort();
  if (keys.length > KEEP_MONTHS) {
    for (const old of keys.slice(0, keys.length - KEEP_MONTHS)) {
      delete stats.months[old];
    }
  }
}

/**
 * Serialize a PC month bucket into the exact Kotlin `StoredBucket` JSON shape
 * consumed by Android `BucketMath.decode` and `ListeningStats`.
 */
function buildStoredBucketFromMonth(ym, rawBucket) {
  const b = rawBucket || emptyMonthBucket(ym);
  const tracks = Object.values(b.tracks || {})
    .filter((t) => t && t.id)
    .sort((a, z) => (z.ms || 0) - (a.ms || 0) || a.id.localeCompare(z.id))
    .slice(0, 600)
    .map((t) => ({
      id: String(t.id),
      title: String(t.title || ""),
      artist: String(t.artist || ""),
      album: t.album || null,
      albumId: t.albumId || null,
      artistId: t.artistId || null,
      art: t.art || null,
      ms: Math.max(0, Math.round(Number(t.ms || 0))),
      plays: Math.max(0, Math.round(Number(t.plays || 0))),
      last: Math.max(0, Math.round(Number(t.last || 0))),
      days: normalizeDayStatsMap(t.days),
    }));

  const artists = Object.entries(b.artists || {})
    .filter(([, a]) => a && a.name && !isArtistSeparator(a.name))
    .sort(([, a], [, z]) => (z.ms || 0) - (a.ms || 0) || String(a.name).localeCompare(String(z.name)))
    .slice(0, 400)
    .map(([k, a]) => ({
      name: String(a.name),
      sub: null,
      art: null,
      id: a.id || null,
      ms: Math.max(0, Math.round(Number(a.ms || 0))),
      plays: Math.max(0, Math.round(Number(a.plays || 0))),
      key: k,
      days: normalizeDayStatsMap(a.days),
    }));

  const albums = Object.entries(b.albums || {})
    .filter(([, al]) => al && al.name)
    .sort(([, a], [, z]) => (z.ms || 0) - (a.ms || 0) || String(a.name).localeCompare(String(z.name)))
    .slice(0, 400)
    .map(([k, al]) => ({
      name: String(al.name),
      sub: al.sub || null,
      art: al.art || null,
      id: al.id || null,
      ms: Math.max(0, Math.round(Number(al.ms || 0))),
      plays: Math.max(0, Math.round(Number(al.plays || 0))),
      key: k,
      days: normalizeDayStatsMap(al.days),
    }));

  const hours = new Array(24).fill(0).map((_, i) => Math.max(0, Math.round(Number(b.hoursMs?.[i] || 0))));
  const days = {};
  for (const [k, v] of Object.entries(b.daysMs || {})) {
    const dayInt = Number(k);
    const ms = Math.max(0, Math.round(Number(v || 0)));
    if (dayInt >= 1 && dayInt <= 31 && ms > 0) {
      days[String(dayInt)] = ms;
    }
  }

  return {
    version: 1,
    month: ym,
    tracks,
    artists,
    albums,
    hours,
    days,
  };
}

function normalizeDayStatsMap(map) {
  const out = {};
  if (!map || typeof map !== "object") return out;
  for (const [dateKey, st] of Object.entries(map)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const ms = Math.max(0, Math.round(Number(st?.ms || 0)));
    const plays = Math.max(0, Math.round(Number(st?.plays || 0)));
    if (ms > 0 || plays > 0) {
      out[dateKey] = { ms, plays };
    }
  }
  return out;
}

function mergeDayMaps(a, b) {
  const out = {};
  for (const src of [a, b]) {
    if (!src || typeof src !== "object") continue;
    for (const [dateKey, st] of Object.entries(src)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      const ms = Math.max(0, Math.round(Number(st?.ms || 0)));
      const plays = Math.max(0, Math.round(Number(st?.plays || 0)));
      if (ms <= 0 && plays <= 0) continue;
      const prev = out[dateKey] || { ms: 0, plays: 0 };
      prev.ms += ms;
      prev.plays += plays;
      out[dateKey] = prev;
    }
  }
  return out;
}

function mergeStoredBuckets(a, b) {
  if (!a) return b;
  if (!b) return a;
  const ym = String(a.month || b.month || "");
  const tracksById = new Map();
  for (const tr of [...(a.tracks || []), ...(b.tracks || [])]) {
    if (!tr || !tr.id) continue;
    const prev = tracksById.get(tr.id);
    if (!prev) {
      tracksById.set(tr.id, {
        ...tr,
        ms: Math.max(0, Math.round(Number(tr.ms || 0))),
        plays: Math.max(0, Math.round(Number(tr.plays || 0))),
        last: Math.max(0, Math.round(Number(tr.last || 0))),
        days: normalizeDayStatsMap(tr.days),
      });
    } else {
      prev.ms += Math.max(0, Math.round(Number(tr.ms || 0)));
      prev.plays += Math.max(0, Math.round(Number(tr.plays || 0)));
      prev.last = Math.max(prev.last || 0, Math.round(Number(tr.last || 0)));
      if (!prev.album && tr.album) prev.album = tr.album;
      if (!prev.albumId && tr.albumId) prev.albumId = tr.albumId;
      if (!prev.artistId && tr.artistId) prev.artistId = tr.artistId;
      if (!prev.art && tr.art) prev.art = tr.art;
      prev.days = mergeDayMaps(prev.days, tr.days);
    }
  }

  const artistsByKey = new Map();
  for (const art of [...(a.artists || []), ...(b.artists || [])]) {
    const name = cleanArtistToken(art?.name);
    if (!name || isArtistSeparator(name)) continue;
    const key = name.toLowerCase();
    const prev = artistsByKey.get(key);
    if (!prev) {
      artistsByKey.set(key, {
        ...art,
        name,
        ms: Math.max(0, Math.round(Number(art.ms || 0))),
        plays: Math.max(0, Math.round(Number(art.plays || 0))),
        key,
        days: normalizeDayStatsMap(art.days),
      });
    } else {
      prev.ms += Math.max(0, Math.round(Number(art.ms || 0)));
      prev.plays += Math.max(0, Math.round(Number(art.plays || 0)));
      if (!prev.id && art.id) prev.id = art.id;
      if (!prev.art && art.art) prev.art = art.art;
      prev.days = mergeDayMaps(prev.days, art.days);
    }
  }

  const albumsByKey = new Map();
  for (const al of [...(a.albums || []), ...(b.albums || [])]) {
    if (!al?.name) continue;
    const key = al.id || `${String(al.name).toLowerCase()}\u001f${String(al.sub || "").toLowerCase()}`;
    const prev = albumsByKey.get(key);
    if (!prev) {
      albumsByKey.set(key, {
        ...al,
        ms: Math.max(0, Math.round(Number(al.ms || 0))),
        plays: Math.max(0, Math.round(Number(al.plays || 0))),
        key,
        days: normalizeDayStatsMap(al.days),
      });
    } else {
      prev.ms += Math.max(0, Math.round(Number(al.ms || 0)));
      prev.plays += Math.max(0, Math.round(Number(al.plays || 0)));
      if (!prev.id && al.id) prev.id = al.id;
      if (!prev.art && al.art) prev.art = al.art;
      prev.days = mergeDayMaps(prev.days, al.days);
    }
  }

  const hours = new Array(24).fill(0).map(
    (_, i) => Math.max(0, Math.round(Number(a.hours?.[i] || 0))) + Math.max(0, Math.round(Number(b.hours?.[i] || 0))),
  );
  const days = {};
  for (const src of [a.days, b.days]) {
    if (!src || typeof src !== "object") continue;
    for (const [k, v] of Object.entries(src)) {
      const dayInt = Number(k);
      const ms = Math.max(0, Math.round(Number(v || 0)));
      if (dayInt >= 1 && dayInt <= 31 && ms > 0) {
        days[String(dayInt)] = (days[String(dayInt)] || 0) + ms;
      }
    }
  }

  return {
    version: Math.max(Number(a.version || 1), Number(b.version || 1)),
    month: ym,
    tracks: [...tracksById.values()].sort((x, z) => z.ms - x.ms).slice(0, 600),
    artists: [...artistsByKey.values()].sort((x, z) => z.ms - x.ms).slice(0, 400),
    albums: [...albumsByKey.values()].sort((x, z) => z.ms - x.ms).slice(0, 400),
    hours,
    days,
  };
}

function legacySummaryToBuckets(summary) {
  const fallbackYm = monthKeyOf(new Date());
  const byMonth = new Map();
  const ensure = (ym) => {
    if (!byMonth.has(ym)) {
      byMonth.set(ym, {
        version: 1,
        month: ym,
        tracks: [],
        artists: [],
        albums: [],
        hours: new Array(24).fill(0),
        days: {},
      });
    }
    return byMonth.get(ym);
  };

  const cur = ensure(fallbackYm);
  if (Array.isArray(summary.hours) && summary.hours.length === 24) {
    cur.hours = summary.hours.map((sec) => Math.max(0, Math.round(Number(sec || 0) * 1000)));
  }
  for (const d of summary.last14Days || []) {
    const iso = String(d?.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    const ms = Math.max(0, Math.round(Number(d?.seconds || 0) * 1000));
    if (ms <= 0) continue;
    const ym = iso.slice(0, 7);
    const dayInt = String(Number(iso.slice(8, 10)));
    const b = ensure(ym);
    b.days[dayInt] = (b.days[dayInt] || 0) + ms;
  }
  for (const tr of summary.topTracks || []) {
    if (!tr?.id) continue;
    const cleanArtists = sanitizeTrackArtists(tr.artists);
    const ms = Math.max(0, Math.round(Number(tr.seconds || 0) * 1000));
    const plays = Math.max(0, Math.round(Number(tr.plays || 0)));
    cur.tracks.push({
      id: String(tr.id),
      title: String(tr.title || "Sans titre"),
      artist: cleanArtists.map((a) => a.name).join(", ") || "Artiste inconnu",
      album: tr.album?.name || null,
      albumId: tr.album?.id || null,
      artistId: cleanArtists[0]?.id || null,
      art: extractPublicArtUrl(tr.thumbs, tr.id),
      ms,
      plays,
      last: Number(tr.lastPlayedAt || Date.now()),
      days: {},
    });
  }
  for (const art of summary.topArtists || []) {
    const name = cleanArtistToken(art?.name);
    if (!name || isArtistSeparator(name)) continue;
    cur.artists.push({
      name,
      sub: null,
      art: null,
      id: art.id || null,
      ms: Math.max(0, Math.round(Number(art.seconds || 0) * 1000)),
      plays: Math.max(0, Math.round(Number(art.plays || 0))),
      key: name.toLowerCase(),
      days: {},
    });
  }
  for (const al of summary.topAlbums || []) {
    if (!al?.title) continue;
    cur.albums.push({
      name: String(al.title),
      sub: al.artist || null,
      art: al.artwork || null,
      id: al.albumId || null,
      ms: Math.max(0, Math.round(Number(al.seconds || 0) * 1000)),
      plays: Math.max(0, Math.round(Number(al.plays || 0))),
      key: al.albumId || `${String(al.title).toLowerCase()}\u001f${String(al.artist || "").toLowerCase()}`,
      days: {},
    });
  }
  return [...byMonth.values()].filter(
    (b) => b.tracks.length > 0 || b.artists.length > 0 || b.hours.some((h) => h > 0) || Object.keys(b.days).length > 0,
  );
}

function storedBucketToInternalMonth(stored) {
  const ym = String(stored?.month || "");
  const out = emptyMonthBucket(ym);
  out.hoursMs = new Array(24).fill(0).map((_, i) => Math.max(0, Math.round(Number(stored?.hours?.[i] || 0))));
  for (const [k, v] of Object.entries(stored?.days || {})) {
    const dayInt = Number(k);
    const ms = Math.max(0, Math.round(Number(v || 0)));
    if (dayInt >= 1 && dayInt <= 31 && ms > 0) {
      out.daysMs[String(dayInt)] = ms;
    }
  }
  for (const tr of stored?.tracks || []) {
    if (!tr?.id) continue;
    out.tracks[tr.id] = {
      id: String(tr.id),
      title: String(tr.title || "Sans titre"),
      artist: String(tr.artist || "Artiste inconnu"),
      album: tr.album || null,
      albumId: tr.albumId || null,
      artistId: tr.artistId || null,
      art: tr.art || null,
      ms: Math.max(0, Math.round(Number(tr.ms || 0))),
      plays: Math.max(0, Math.round(Number(tr.plays || 0))),
      last: Math.max(0, Math.round(Number(tr.last || 0))),
      days: normalizeDayStatsMap(tr.days),
    };
  }
  for (const art of stored?.artists || []) {
    const name = cleanArtistToken(art?.name);
    if (!name || isArtistSeparator(name)) continue;
    const key = name.toLowerCase();
    out.artists[key] = {
      name,
      id: art.id || null,
      ms: Math.max(0, Math.round(Number(art.ms || 0))),
      plays: Math.max(0, Math.round(Number(art.plays || 0))),
      days: normalizeDayStatsMap(art.days),
    };
  }
  for (const al of stored?.albums || []) {
    if (!al?.name) continue;
    const key = al.id || `${String(al.name).toLowerCase()}\u001f${String(al.sub || "").toLowerCase()}`;
    out.albums[key] = {
      name: String(al.name),
      sub: al.sub || null,
      art: al.art || null,
      id: al.id || null,
      ms: Math.max(0, Math.round(Number(al.ms || 0))),
      plays: Math.max(0, Math.round(Number(al.plays || 0))),
      days: normalizeDayStatsMap(al.days),
    };
  }
  return out;
}

function rebuildTopLevelFromMonths(stats) {
  const next = emptyStats();
  next.months = stats.months || {};
  for (const [ym, rawBucket] of Object.entries(next.months)) {
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const stored = buildStoredBucketFromMonth(ym, rawBucket);
    let bucketSec = 0;
    let bucketPlays = 0;
    for (let h = 0; h < 24; h += 1) {
      next.hours[h] += Math.round(Number(stored.hours[h] || 0) / 1000);
    }
    for (const [dayKey, ms] of Object.entries(stored.days || {})) {
      const iso = `${ym}-${String(Number(dayKey)).padStart(2, "0")}`;
      const sec = Math.round(Number(ms || 0) / 1000);
      if (sec > 0) {
        const d = next.daily[iso] || { seconds: 0, plays: 0 };
        d.seconds += sec;
        next.daily[iso] = d;
      }
    }
    for (const tr of stored.tracks || []) {
      const sec = Math.round(Number(tr.ms || 0) / 1000);
      const plays = Math.round(Number(tr.plays || 0));
      bucketSec += sec;
      bucketPlays += plays;
      const prev = next.tracks[tr.id] || {
        id: tr.id,
        title: tr.title,
        artists: tr.artist ? [{ name: tr.artist, id: tr.artistId || undefined }] : [],
        album: tr.album ? { name: tr.album, id: tr.albumId || undefined } : null,
        duration: 0,
        thumbs: tr.art ? [{ url: tr.art, width: 544, height: 544 }] : [],
        plays: 0,
        seconds: 0,
        lastPlayedAt: 0,
      };
      prev.plays += plays;
      prev.seconds += sec;
      prev.lastPlayedAt = Math.max(prev.lastPlayedAt || 0, Number(tr.last || 0));
      next.tracks[tr.id] = prev;
      for (const [iso, ds] of Object.entries(tr.days || {})) {
        const d = next.daily[iso] || { seconds: 0, plays: 0 };
        d.plays += Math.round(Number(ds?.plays || 0));
        if (d.seconds === 0) d.seconds += Math.round(Number(ds?.ms || 0) / 1000);
        next.daily[iso] = d;
      }
    }
    for (const art of stored.artists || []) {
      const name = cleanArtistToken(art.name);
      if (!name || isArtistSeparator(name)) continue;
      const key = art.id || name.toLowerCase();
      const prev = next.artists[key] || { id: art.id || null, name, plays: 0, seconds: 0 };
      prev.plays += Math.round(Number(art.plays || 0));
      prev.seconds += Math.round(Number(art.ms || 0) / 1000);
      next.artists[key] = prev;
    }
    const hoursSec = stored.hours.reduce((acc, v) => acc + Math.round(Number(v || 0) / 1000), 0);
    next.totalSeconds += Math.max(bucketSec, hoursSec);
    next.totalPlays += bucketPlays;
  }
  return next;
}

function hashSha256Hex(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

const MOBILE_CREDIT_SEP_RE = /\s*,\s*|\s+&\s+|\s+x\s+|\s+feat\.?\s+|\s+ft\.?\s+|\s+featuring\s+/i;

function primaryArtistName(credit) {
  const raw = String(credit || "").trim();
  if (!raw) return "";
  const parts = raw.split(MOBILE_CREDIT_SEP_RE);
  for (const part of parts) {
    const trimmed = cleanArtistToken(part);
    if (trimmed && !isArtistSeparator(trimmed)) return trimmed;
  }
  return "";
}

function trackMergeKey(entry) {
  const id = String(entry?.id || "");
  if (id.startsWith("content://") || id.startsWith("file://")) {
    const t = String(entry?.title || "").trim().toLowerCase();
    const a = String(entry?.artist || "").trim().toLowerCase();
    return `local\u001f${t}\u001f${a}`;
  }
  return id;
}

function albumFoldKey(name, sub = "") {
  return `${String(name || "").trim().toLowerCase()}\u001f${String(sub || "").trim().toLowerCase()}`;
}

function isAndroidPeerDevice(peer) {
  if (!peer || typeof peer !== "object") return false;
  const plat = String(peer.platform || "").toLowerCase();
  if (plat === "android") return true;
  const id = String(peer.deviceId || "").toLowerCase();
  const name = String(peer.name || "").toLowerCase();
  return id.startsWith("android") || id.includes("phone") || name.includes("android") || name.includes("samsung") || name.includes("pixel") || name.includes("bitchord+");
}

function peerPlatformGroup(peer) {
  if (isAndroidPeerDevice(peer)) return "android";
  const plat = String(peer?.platform || "").toLowerCase();
  const id = String(peer?.deviceId || "").toLowerCase();
  const name = String(peer?.name || "").toLowerCase();
  if (plat === "macos" || plat === "darwin" || id.startsWith("mac") || name.includes("macbook") || name.includes("imac")) {
    return "macos";
  }
  return "windows";
}

function normalizePhysicalDeviceKey(peer) {
  const grp = peerPlatformGroup(peer);
  const name = String(peer?.name || peer?.deviceId || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return `${grp}:${name || String(peer?.deviceId || "").toLowerCase()}`;
}

function computeBucketsTotals(bucketsObj) {
  let totalMs = 0;
  let totalPlays = 0;
  const monthList = Object.values(bucketsObj || {});
  for (const b of monthList) {
    if (!b || typeof b !== "object") continue;
    for (const tr of b.tracks || []) {
      totalMs += Math.max(0, Number(tr?.ms || 0));
      totalPlays += Math.max(0, Number(tr?.plays || 0));
    }
  }
  return { totalMs, totalPlays };
}

/**
 * Returns true if every non-zero month/day in `olderPeer` is already contained
 * inside `supersetPeer` (e.g. a phone backup restored onto a new install ID).
 */
function isRestoredSubsetPeer(olderPeer, supersetPeer) {
  if (!olderPeer || !supersetPeer || olderPeer.deviceId === supersetPeer.deviceId) return false;
  const oldBuckets = olderPeer.buckets || {};
  const newBuckets = supersetPeer.buckets || {};
  const oldMonths = Object.keys(oldBuckets).filter((m) => /^\d{4}-\d{2}$/.test(m));
  if (oldMonths.length === 0) return false;

  const oldTotals = computeBucketsTotals(oldBuckets);
  const newTotals = computeBucketsTotals(newBuckets);
  if (oldTotals.totalMs <= 0 || newTotals.totalMs < oldTotals.totalMs) return false;

  let checkedDays = 0;
  let matchingDays = 0;
  for (const ym of oldMonths) {
    const ob = oldBuckets[ym];
    const nb = newBuckets[ym];
    if (!nb) return false;
    const oldDays = ob?.days && typeof ob.days === "object" ? ob.days : {};
    const newDays = nb?.days && typeof nb.days === "object" ? nb.days : {};
    for (const [dayKey, oldMsRaw] of Object.entries(oldDays)) {
      const oldMs = Number(oldMsRaw || 0);
      if (oldMs <= 0) continue;
      checkedDays += 1;
      const newMs = Number(newDays[dayKey] || 0);
      if (newMs + 2000 < oldMs) return false;
      matchingDays += 1;
    }
    // Check top track overlap as confirmation so disjoint sessions on same days aren't dropped
    const newById = new Map((nb.tracks || []).map((t) => [trackMergeKey(t), Number(t.ms || 0)]));
    for (const tr of (ob.tracks || []).slice(0, 12)) {
      const trMs = Number(tr?.ms || 0);
      if (trMs <= 0) continue;
      const supMs = newById.get(trackMergeKey(tr)) || 0;
      if (supMs + 2000 < trMs) return false;
    }
  }
  return checkedDays === 0 ? newTotals.totalMs >= oldTotals.totalMs : matchingDays === checkedDays;
}

/**
 * Resolves active peer devices without double-counting restored backup clones
 * or cross-platform ghost IDs of the same physical machine.
 */
function classifyAndDedupePeers(rawPeers, localCfg = null) {
  const list = (Array.isArray(rawPeers) ? rawPeers : Object.values(rawPeers || {}))
    .filter((p) => p && p.deviceId && Object.keys(p.buckets || {}).length > 0);
  const ignoredSet = new Set(localCfg?.ignoredPeerIds || []);
  const localPhysKey = localCfg
    ? normalizePhysicalDeviceKey({ deviceId: localCfg.deviceId, name: localCfg.deviceName, platform: DEFAULT_PLATFORM })
    : "";

  const groups = new Map();
  for (const p of list) {
    if (localCfg && p.deviceId === localCfg.deviceId) continue;
    const physKey = normalizePhysicalDeviceKey(p);
    if (!groups.has(physKey)) groups.set(physKey, []);
    groups.get(physKey).push(p);
  }

  const activePeers = [];
  const absorbedClones = [];

  for (const [physKey, members] of groups.entries()) {
    const sorted = [...members].sort((a, b) => {
      const ta = computeBucketsTotals(a.buckets).totalMs;
      const tb = computeBucketsTotals(b.buckets).totalMs;
      return tb - ta || (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    for (const candidate of sorted) {
      if (ignoredSet.has(candidate.deviceId)) {
        absorbedClones.push({ peer: candidate, reason: "ignored", absorbedInto: null });
        continue;
      }
      // If a random ephemeral legacy ID matches this computer itself, keep it superseded once reconciled
      if (
        localCfg &&
        physKey === localPhysKey &&
        (/^pc_[a-z0-9]{6,12}$/i.test(candidate.deviceId) || candidate.deviceId === DEFAULT_DEVICE_ID)
      ) {
        absorbedClones.push({ peer: candidate, reason: "local_machine_clone", absorbedInto: localCfg.deviceId });
        continue;
      }
      const superset = sorted.find(
        (other) => other.deviceId !== candidate.deviceId && !ignoredSet.has(other.deviceId) && isRestoredSubsetPeer(candidate, other),
      );
      if (superset) {
        absorbedClones.push({ peer: candidate, reason: "restored_subset", absorbedInto: superset.deviceId });
        continue;
      }
      activePeers.push(candidate);
    }
  }

  return { activePeers, absorbedClones };
}

function mergeDistinctMonthDaysIntoStats(stats, storedBucket) {
  if (!storedBucket || typeof storedBucket !== "object") return false;
  const ym = String(storedBucket.month || "");
  if (!/^\d{4}-\d{2}$/.test(ym)) return false;

  const existingMonth = stats.months?.[ym];
  const existingDays = existingMonth?.daysMs && typeof existingMonth.daysMs === "object" ? existingMonth.daysMs : {};
  const incomingDays = storedBucket.days && typeof storedBucket.days === "object" ? storedBucket.days : {};

  // Check if incoming bucket has days/plays missing locally without overlapping existing days
  let hasNewDays = false;
  for (const [dayKey, msRaw] of Object.entries(incomingDays)) {
    const incMs = Number(msRaw || 0);
    const curMs = Number(existingDays[dayKey] || 0);
    if (incMs > 0 && curMs === 0) {
      hasNewDays = true;
      break;
    }
  }
  const existingTracks = existingMonth?.tracks || {};
  if (!hasNewDays && Object.keys(existingTracks).length === 0 && (storedBucket.tracks || []).length > 0) {
    hasNewDays = true;
  }
  if (!hasNewDays) return false;

  const merged = existingMonth
    ? mergeStoredBuckets(buildStoredBucketFromMonth(ym, existingMonth), storedBucket)
    : storedBucket;
  stats.months[ym] = storedBucketToInternalMonth(merged);
  return true;
}

const PERIOD_LABELS_FR = {
  week: "Cette semaine",
  month: "Ce mois-ci",
  year: "Cette année",
  all: "Depuis toujours",
};

function mergeSummaryWithPeers(localStats, peersCache, period = "all", mobileImport = null, syncConfig = null) {
  const cleanPeriod = ["week", "month", "year", "all"].includes(String(period || "").toLowerCase())
    ? String(period).toLowerCase()
    : "all";
  const now = new Date();
  const todayStr = todayIso(now);
  const currentYm = monthKeyOf(now);
  const currentYear = String(now.getFullYear());
  // Identical to Android `ReplayPeriod.THIS_WEEK`: Monday of current week -> today.
  const daysSinceMonday = (now.getDay() + 6) % 7;
  const weekStartDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday);
  const weekCutoffIso = todayIso(weekStartDate);
  const weekMonthSet = new Set([monthKeyOf(weekStartDate), currentYm]);

  const hours = new Array(24).fill(0);
  const allDaily = {};
  const addDaily = (iso, seconds, plays) => {
    if (!iso || (seconds <= 0 && plays <= 0)) return;
    const prev = allDaily[iso] || { seconds: 0, plays: 0 };
    prev.seconds += Math.max(0, Math.round(seconds));
    prev.plays += Math.max(0, Math.round(plays));
    allDaily[iso] = prev;
  };

  const { activePeers: peerDevices } = classifyAndDedupePeers(peersCache?.devices || {}, syncConfig);
  const androidPeers = peerDevices.filter((p) => isAndroidPeerDevice(p) && Object.keys(p?.buckets || {}).length > 0);
  const hasLiveMobileRef = androidPeers.length > 0;
  const importedMobileBuckets = !hasLiveMobileRef && mobileImport && typeof mobileImport.buckets === "object"
    ? Object.values(mobileImport.buckets)
    : [];

  let syncedDevices = 0;
  let mobileDeviceName = null;
  let mobileUpdatedAt = 0;
  for (const peer of peerDevices) {
    const cnt = Object.keys(peer?.buckets || {}).length;
    if (cnt > 0) syncedDevices += 1;
    if (isAndroidPeerDevice(peer) && cnt > 0 && (peer.updatedAt || 0) >= mobileUpdatedAt) {
      mobileUpdatedAt = peer.updatedAt || 0;
      mobileDeviceName = peer.name || peer.deviceId;
    }
  }

  const allLocalBuckets = Object.entries(localStats.months || {})
    .filter(([ym]) => /^\d{4}-\d{2}$/.test(ym))
    .map(([ym, b]) => buildStoredBucketFromMonth(ym, b));

  // Own months first (so local tracks win ID collisions cleanly, matching Android `ListeningStats.summary`),
  // then live Firebase peer buckets (mobile + any other synced device), or offline mobile JSON import fallback.
  const orderedBuckets = [
    ...allLocalBuckets,
    ...peerDevices.flatMap((p) => Object.values(p?.buckets || {})),
    ...importedMobileBuckets,
  ].filter((b) => b && typeof b === "object" && /^\d{4}-\d{2}$/.test(String(b.month || "")));

  // Populate 14-day chart & streaks across all available daily records.
  for (const [iso, entry] of Object.entries(localStats.daily || {})) {
    const sec = Number(entry?.seconds || 0);
    const plays = Number(entry?.plays || 0);
    if (sec > 0 || plays > 0) addDaily(iso, sec, plays);
  }
  for (const peerSource of [
    ...peerDevices.flatMap((p) => Object.values(p?.buckets || {})),
    ...importedMobileBuckets,
  ]) {
    if (!peerSource || typeof peerSource !== "object") continue;
    const ym = String(peerSource.month || "");
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const dayPlaysMap = {};
    for (const tr of peerSource.tracks || []) {
      if (tr?.days && typeof tr.days === "object") {
        for (const [iso, ds] of Object.entries(tr.days)) {
          dayPlaysMap[iso] = (dayPlaysMap[iso] || 0) + Math.max(0, Number(ds?.plays || 0));
        }
      }
    }
    if (peerSource.trackDays && typeof peerSource.trackDays === "object") {
      for (const [iso, ds] of Object.entries(peerSource.trackDays)) {
        if (!(iso in dayPlaysMap)) {
          dayPlaysMap[iso] = Math.max(0, Number(ds?.plays || 0));
        }
      }
    }
    if (peerSource.days && typeof peerSource.days === "object") {
      for (const [dayStr, msVal] of Object.entries(peerSource.days)) {
        const dayNum = Number(dayStr);
        const ms = Math.max(0, Number(msVal || 0));
        if (dayNum < 1 || dayNum > 31 || ms <= 0) continue;
        const iso = `${ym}-${String(dayNum).padStart(2, "0")}`;
        addDaily(iso, Math.round(ms / 1000), dayPlaysMap[iso] || 1);
      }
    }
  }

  const tracksByKey = new Map();
  const artistsByKey = new Map();
  const albumsByKey = new Map();
  const inWeek = (iso) => iso >= weekCutoffIso && iso <= todayStr;

  const mergeDays = (targetDays, incomingDays) => {
    if (!incomingDays || typeof incomingDays !== "object") return;
    for (const [iso, ds] of Object.entries(incomingDays)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
      const dMs = Math.max(0, Number(ds?.ms || 0));
      const dPlays = Math.max(0, Number(ds?.plays || 0));
      if (dMs <= 0 && dPlays <= 0) continue;
      const prev = targetDays[iso] || { ms: 0, plays: 0 };
      prev.ms += dMs;
      prev.plays += dPlays;
      targetDays[iso] = prev;
    }
  };

  for (const bucket of orderedBuckets) {
    const ym = String(bucket.month || "");
    if (cleanPeriod === "month" && ym !== currentYm) continue;
    if (cleanPeriod === "year" && !ym.startsWith(`${currentYear}-`)) continue;
    if (cleanPeriod === "week" && !weekMonthSet.has(ym)) continue;

    const bucketHours = Array.isArray(bucket.hours) ? bucket.hours : [];
    for (let h = 0; h < 24; h += 1) {
      hours[h] += Math.round(Math.max(0, Number(bucketHours[h] || 0)) / 1000);
    }

    const bucketHadAlbums = Array.isArray(bucket.albums) && bucket.albums.length > 0;
    for (const tr of bucket.tracks || []) {
      if (!tr?.id) continue;
      const mKey = trackMergeKey(tr);
      const rawArtist = String(tr.artist || "").trim();
      const parsedArtists = Array.isArray(tr.artists)
        ? sanitizeTrackArtists(tr.artists)
        : sanitizeTrackArtists(
            rawArtist.split(",").map((n, idx) => ({ name: n.trim(), id: idx === 0 ? tr.artistId || null : null })),
          );
      const artUrl = tr.art || extractPublicArtUrl(tr.thumbs, tr.id);
      const prev = tracksByKey.get(mKey) || {
        id: String(tr.id),
        title: String(tr.title || "Sans titre"),
        artists: parsedArtists,
        album: tr.album
          ? typeof tr.album === "object"
            ? { name: tr.album.name, id: tr.album.id || null }
            : { name: tr.album, id: tr.albumId || null }
          : null,
        duration: Math.max(0, Number(tr.duration || 0)),
        thumbs: Array.isArray(tr.thumbs) && tr.thumbs.length > 0
          ? tr.thumbs
          : artUrl
            ? [{ url: artUrl, width: 544, height: 544 }]
            : [],
        ms: 0,
        plays: 0,
        lastPlayedAt: 0,
        days: {},
      };
      prev.ms += Math.max(0, Number(tr.ms || 0));
      prev.plays += Math.max(0, Number(tr.plays || 0));
      prev.lastPlayedAt = Math.max(prev.lastPlayedAt || 0, Number(tr.last || tr.lastPlayedAt || 0));
      if (!prev.album && tr.album) {
        prev.album = typeof tr.album === "object"
          ? { name: tr.album.name, id: tr.album.id || null }
          : { name: tr.album, id: tr.albumId || null };
      }
      if ((!prev.artists || prev.artists.length === 0) && parsedArtists.length > 0) {
        prev.artists = parsedArtists;
      }
      if ((!prev.thumbs || prev.thumbs.length === 0) && artUrl) {
        prev.thumbs = [{ url: artUrl, width: 544, height: 544 }];
      }
      mergeDays(prev.days, tr.days);
      tracksByKey.set(mKey, prev);

      if (!bucketHadAlbums && prev.album?.name) {
        const albKey = prev.album.id || albumFoldKey(prev.album.name, prev.artists.map((a) => a.name).join(", "));
        const pAlb = albumsByKey.get(albKey) || {
          name: prev.album.name,
          sub: prev.artists.map((a) => a.name).join(", "),
          art: prev.thumbs?.[0]?.url || null,
          id: prev.album.id || null,
          ms: 0,
          plays: 0,
          days: {},
        };
        pAlb.ms += Math.max(0, Number(tr.ms || 0));
        pAlb.plays += Math.max(0, Number(tr.plays || 0));
        if (!pAlb.art && prev.thumbs?.[0]?.url) pAlb.art = prev.thumbs[0].url;
        mergeDays(pAlb.days, tr.days);
        albumsByKey.set(albKey, pAlb);
      }
    }

    for (const art of bucket.artists || []) {
      const lead = primaryArtistName(art?.name) || cleanArtistToken(art?.name);
      if (!lead || isArtistSeparator(lead)) continue;
      const key = lead.toLowerCase();
      const prev = artistsByKey.get(key) || {
        id: art.id || null,
        name: lead,
        art: art.art || null,
        ms: 0,
        plays: 0,
        days: {},
      };
      prev.ms += Math.max(0, Number(art.ms || 0));
      prev.plays += Math.max(0, Number(art.plays || 0));
      if (!prev.id && art.id) prev.id = art.id;
      if (!prev.art && art.art) prev.art = art.art;
      mergeDays(prev.days, art.days);
      artistsByKey.set(key, prev);
    }

    for (const al of bucket.albums || []) {
      const name = cleanArtistToken(al?.name);
      if (!name) continue;
      const key = al.id || albumFoldKey(name, al.sub || "");
      const prev = albumsByKey.get(key) || {
        name,
        sub: cleanArtistToken(al.sub) || "",
        art: al.art || null,
        id: al.id || null,
        ms: 0,
        plays: 0,
        days: {},
      };
      prev.ms += Math.max(0, Number(al.ms || 0));
      prev.plays += Math.max(0, Number(al.plays || 0));
      if (!prev.id && al.id) prev.id = al.id;
      if (!prev.art && al.art) prev.art = al.art;
      if (!prev.sub && al.sub) prev.sub = cleanArtistToken(al.sub);
      mergeDays(prev.days, al.days);
      albumsByKey.set(key, prev);
    }
  }

  const evalWeek = (entry) => {
    const dKeys = Object.keys(entry.days || {});
    if (dKeys.length === 0) return { ms: entry.ms, plays: entry.plays };
    let ms = 0;
    let plays = 0;
    for (const iso of dKeys) {
      if (inWeek(iso)) {
        ms += Number(entry.days[iso]?.ms || 0);
        plays += Number(entry.days[iso]?.plays || 0);
      }
    }
    return { ms, plays };
  };

  // Evaluate all tracks exactly as `ListeningStats.MergedBucket.toSummary`
  const allRankedTracks = [];
  for (const tr of tracksByKey.values()) {
    const { ms, plays } = cleanPeriod === "week" ? evalWeek(tr) : { ms: tr.ms, plays: tr.plays };
    if (ms <= 0 && plays <= 0) continue;
    allRankedTracks.push({
      id: tr.id,
      title: tr.title,
      artists: sanitizeTrackArtists(tr.artists),
      album: tr.album,
      duration: tr.duration,
      thumbs: tr.thumbs,
      ms,
      seconds: Math.round(ms / 1000),
      plays,
      lastPlayedAt: tr.lastPlayedAt,
    });
  }
  allRankedTracks.sort((a, b) => b.ms - a.ms || b.plays - a.plays);

  const totalMs = allRankedTracks.reduce((acc, t) => acc + t.ms, 0);
  const totalSeconds = Math.round(totalMs / 1000);
  const totalPlays = allRankedTracks.reduce((acc, t) => acc + t.plays, 0);

  const rankedArtists = [];
  for (const art of artistsByKey.values()) {
    if (isArtistSeparator(art.name)) continue;
    const { ms, plays } = cleanPeriod === "week" ? evalWeek(art) : { ms: art.ms, plays: art.plays };
    if (cleanPeriod === "week" && ms <= 0) continue;
    if (ms <= 0 && plays <= 0) continue;
    rankedArtists.push({
      id: art.id || null,
      name: art.name,
      art: art.art || null,
      ms,
      seconds: Math.round(ms / 1000),
      plays,
    });
  }
  rankedArtists.sort((a, b) => b.ms - a.ms || b.plays - a.plays);

  // Backfill missing artist art from top tracks in sorted order
  for (const tr of allRankedTracks) {
    const artUrl = tr.thumbs?.[0]?.url || null;
    if (!artUrl) continue;
    for (const a of tr.artists || []) {
      const k = String(a?.name || "").trim().toLowerCase();
      if (!k) continue;
      const target = rankedArtists.find((r) => r.name.toLowerCase() === k);
      if (target && !target.art) target.art = artUrl;
    }
  }

  // `foldAlbumsByTitle` matching `ListeningStats.kt:935-949`
  const foldedAlbumsMap = new Map();
  const sortedRawAlbums = [...albumsByKey.values()].sort(
    (a, b) => (b.id != null ? 1 : 0) - (a.id != null ? 1 : 0) || b.ms - a.ms,
  );
  for (const al of sortedRawAlbums) {
    const fk = albumFoldKey(al.name, al.sub || "");
    const existing = foldedAlbumsMap.get(fk);
    if (!existing) {
      foldedAlbumsMap.set(fk, {
        ...al,
        days: { ...(al.days || {}) },
      });
    } else {
      existing.ms += al.ms;
      existing.plays += al.plays;
      if (!existing.art && al.art) existing.art = al.art;
      if (!existing.id && al.id) existing.id = al.id;
      mergeDays(existing.days, al.days);
    }
  }

  const rankedAlbums = [];
  for (const al of foldedAlbumsMap.values()) {
    const { ms, plays } = cleanPeriod === "week" ? evalWeek(al) : { ms: al.ms, plays: al.plays };
    if (cleanPeriod === "week" && ms <= 0) continue;
    if (ms <= 0 && plays <= 0) continue;
    rankedAlbums.push({
      title: al.name,
      artist: al.sub || "",
      albumId: al.id || null,
      artwork: al.art || null,
      ms,
      seconds: Math.round(ms / 1000),
      plays,
    });
  }
  rankedAlbums.sort((a, b) => b.ms - a.ms || b.plays - a.plays);

  const last14Days = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86400000);
    const iso = todayIso(d);
    const entry = allDaily[iso] || { seconds: 0, plays: 0 };
    last14Days.push({ date: iso, seconds: entry.seconds, plays: entry.plays });
  }

  const { currentStreak, bestStreak } = computeStreaks(allDaily);
  return {
    period: cleanPeriod,
    periodLabel: PERIOD_LABELS_FR[cleanPeriod] || PERIOD_LABELS_FR.all,
    totalSeconds,
    totalPlays,
    uniqueTracks: allRankedTracks.length,
    uniqueArtists: rankedArtists.length,
    uniqueAlbums: rankedAlbums.length,
    currentStreak,
    bestStreak,
    hours,
    last14Days,
    topTracks: allRankedTracks.slice(0, 20),
    topArtists: rankedArtists.slice(0, 15),
    topAlbums: rankedAlbums.slice(0, 15),
    syncedDevices,
    referenceSource: hasLiveMobileRef ? "mobile" : importedMobileBuckets.length > 0 ? "mobile_import" : "desktop",
    mobileDeviceName,
    mobileUpdatedAt,
  };
}

function createStatsService(core) {
  const { app, getAppDataDir } = core;
  const statsPath = () => path.join(getAppDataDir(), "stats.json");
  const syncConfigPath = () => path.join(getAppDataDir(), "stats-sync-config.json");
  const peersPath = () => path.join(getAppDataDir(), "stats-peers.json");
  const mobileImportPath = () => path.join(getAppDataDir(), "stats-mobile-import.json");
  const syncStatePath = () => path.join(getAppDataDir(), "stats-sync-state.json");
  const firebaseAuthPath = () => path.join(getAppDataDir(), "stats-firebase-auth.json");

  let syncInFlight = null;
  let lastSyncAt = 0;
  let debounceTimer = null;
  let statsCacheMem = null;
  let peersCacheMem = null;
  let mobileImportMem = null;
  let fbRefreshPromise = null;

  function loadFirebaseAuthState() {
    const raw = readJsonSafe(firebaseAuthPath(), null);
    if (!raw || typeof raw !== "object") {
      return { apiKey: "", email: "", idToken: "", refreshToken: "", expiresAt: 0 };
    }
    return {
      apiKey: String(raw.apiKey || "").trim(),
      email: String(raw.email || "").trim(),
      idToken: String(raw.idToken || "").trim(),
      refreshToken: String(raw.refreshToken || "").trim(),
      expiresAt: Number(raw.expiresAt || 0),
    };
  }

  function saveFirebaseAuthState(next) {
    const clean = {
      apiKey: String(next?.apiKey || "").trim(),
      email: String(next?.email || "").trim(),
      idToken: String(next?.idToken || "").trim(),
      refreshToken: String(next?.refreshToken || "").trim(),
      expiresAt: Number(next?.expiresAt || 0),
    };
    writeJsonAtomic(firebaseAuthPath(), clean);
    return clean;
  }

  async function getServerFirebaseIdToken() {
    const cur = loadFirebaseAuthState();
    if (!cur.apiKey || (!cur.idToken && !cur.refreshToken)) return "";
    if (cur.idToken && Date.now() < cur.expiresAt - 120_000) {
      return cur.idToken;
    }
    if (!cur.refreshToken) return cur.idToken || "";
    if (fbRefreshPromise) return fbRefreshPromise;
    fbRefreshPromise = (async () => {
      try {
        const res = await fetch(
          `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cur.apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              grant_type: "refresh_token",
              refresh_token: cur.refreshToken,
            }),
          },
        );
        if (!res.ok) return cur.idToken || "";
        const data = await res.json().catch(() => null);
        if (!data?.id_token) return cur.idToken || "";
        const expSec = Number(data.expires_in || 3600);
        const saved = saveFirebaseAuthState({
          ...cur,
          idToken: data.id_token,
          refreshToken: data.refresh_token || cur.refreshToken,
          expiresAt: Date.now() + Math.max(60, expSec - 60) * 1000,
        });
        return saved.idToken;
      } catch {
        return cur.idToken || "";
      } finally {
        fbRefreshPromise = null;
      }
    })();
    return fbRefreshPromise;
  }

  async function withServerFirebaseAuth(url) {
    if (!url) return url;
    const token = await getServerFirebaseIdToken();
    if (!token) return url;
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}auth=${encodeURIComponent(token)}`;
  }

  function loadSyncConfig() {
    return normalizeSyncConfig(readJsonSafe(syncConfigPath(), {}));
  }

  function saveSyncConfig(patch) {
    const next = normalizeSyncConfig({ ...loadSyncConfig(), ...(patch || {}) });
    writeJsonAtomic(syncConfigPath(), next);
    return next;
  }

  function loadPeers() {
    if (peersCacheMem) return peersCacheMem;
    const raw = readJsonSafe(peersPath(), null);
    const normalized = (!raw || typeof raw !== "object" || !raw.devices || typeof raw.devices !== "object")
      ? { devices: {} }
      : raw;
    peersCacheMem = normalized;
    return normalized;
  }

  function savePeers(peers) {
    peersCacheMem = peers;
    writeJsonAtomic(peersPath(), peers);
  }

  function loadMobileImport() {
    if (mobileImportMem !== null) return mobileImportMem;
    const raw = readJsonSafe(mobileImportPath(), null);
    mobileImportMem = raw && typeof raw === "object" && raw.buckets && typeof raw.buckets === "object"
      ? raw
      : { buckets: {} };
    return mobileImportMem;
  }

  function saveMobileImport(data) {
    mobileImportMem = data;
    writeJsonAtomic(mobileImportPath(), data);
  }

  function loadStats() {
    if (statsCacheMem) return statsCacheMem;
    const raw = readJsonSafe(statsPath(), null);
    if (!raw) {
      statsCacheMem = emptyStats();
      return statsCacheMem;
    }
    const rawArtists = raw.artists && typeof raw.artists === "object" ? raw.artists : {};
    const cleanArtists = {};
    for (const [k, v] of Object.entries(rawArtists)) {
      const cname = cleanArtistToken(v?.name);
      if (!cname || isArtistSeparator(cname)) continue;
      cleanArtists[k] = { ...v, name: cname };
    }
    const hydrated = {
      ...emptyStats(),
      ...raw,
      hours: Array.isArray(raw.hours) && raw.hours.length === 24 ? raw.hours : new Array(24).fill(0),
      tracks: raw.tracks && typeof raw.tracks === "object" ? raw.tracks : {},
      artists: cleanArtists,
      daily: raw.daily && typeof raw.daily === "object" ? raw.daily : {},
      months: raw.months && typeof raw.months === "object" ? raw.months : {},
    };
    statsCacheMem = backfillMonthsIfNeeded(hydrated);
    return statsCacheMem;
  }

  function saveStats(stats) {
    stats.updatedAt = Date.now();
    statsCacheMem = stats;
    writeJsonAtomic(statsPath(), stats);
  }

  async function rtdbGetJson(url) {
    try {
      const authedUrl = await withServerFirebaseAuth(url);
      const resp = await fetch(authedUrl);
      if (!resp.ok) return null;
      const txt = (await resp.text()).trim();
      if (!txt || txt === "null") return null;
      return JSON.parse(txt);
    } catch {
      return null;
    }
  }

  async function rtdbPutJson(url, data) {
    try {
      const authedUrl = await withServerFirebaseAuth(url);
      const resp = await fetch(authedUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return resp.ok;
    } catch {
      return false;
    }
  }

  async function rtdbDelete(url) {
    try {
      const authedUrl = await withServerFirebaseAuth(url);
      const resp = await fetch(authedUrl, { method: "DELETE" });
      return resp.ok;
    } catch {
      return false;
    }
  }

  async function purgeRemotePeerMonths(cfg, peerId, fallbackPeer = null) {
    if (!cfg?.firebaseUrl || !cfg?.roomCode || !peerId || /[/\\.]/.test(peerId)) return false;
    const encodedRoom = encodeURIComponent(cfg.roomCode);
    const basePeerUrl = `${cfg.firebaseUrl}/rooms/${encodedRoom}/replay/devices/${encodeURIComponent(peerId)}`;
    const existingMeta = await rtdbGetJson(`${basePeerUrl}/meta.json`);
    const cleanMeta = {
      deviceId: peerId,
      name: existingMeta?.name || fallbackPeer?.name || peerId,
      platform: existingMeta?.platform || fallbackPeer?.platform || (isAndroidPeerDevice(fallbackPeer) ? "android" : "desktop"),
      updatedAt: Date.now(),
      months: {},
    };
    const metaOk = await rtdbPutJson(`${basePeerUrl}/meta.json`, cleanMeta);
    await rtdbDelete(`${basePeerUrl}/months.json`);
    return metaOk;
  }

  async function absorbRemoteOwnHistoryIfNeeded(cfg, replayRoot, syncState, stateKey) {
    const markerKey = `${stateKey}_absorbed_v408`;
    if (syncState[markerKey]) return false;
    const stats = loadStats();
    let changed = false;
    const peers = loadPeers();
    const cachedOwn = peers.devices?.[cfg.deviceId];
    if (cachedOwn?.buckets) {
      for (const b of Object.values(cachedOwn.buckets)) {
        if (mergeDistinctMonthDaysIntoStats(stats, b)) changed = true;
      }
    }
    const remoteMeta = await rtdbGetJson(`${replayRoot}/${encodeURIComponent(cfg.deviceId)}/meta.json`);
    const remoteMonths = remoteMeta?.months && typeof remoteMeta.months === "object" ? remoteMeta.months : {};
    for (const ym of Object.keys(remoteMonths)) {
      if (!/^\d{4}-\d{2}$/.test(ym)) continue;
      const env = await rtdbGetJson(
        `${replayRoot}/${encodeURIComponent(cfg.deviceId)}/months/${encodeURIComponent(ym)}.json`,
      );
      if (!env || typeof env.payload !== "string" || !env.payload.trim()) continue;
      try {
        const decoded = JSON.parse(env.payload);
        if (mergeDistinctMonthDaysIntoStats(stats, decoded)) changed = true;
      } catch {}
    }
    if (peers.devices?.[cfg.deviceId]) {
      delete peers.devices[cfg.deviceId];
      savePeers(peers);
    }
    if (changed) {
      saveStats(rebuildTopLevelFromMonths(stats));
    }
    syncState[markerKey] = Date.now();
    writeJsonAtomic(syncStatePath(), syncState);
    return changed;
  }

  async function syncWithFirebase({ force = false } = {}) {
    const cfg = loadSyncConfig();
    if (!cfg.enabled || !cfg.firebaseUrl || !cfg.roomCode) return { synced: false, reason: "disabled" };
    const now = Date.now();
    if (!force && now - lastSyncAt < SYNC_COOLDOWN_MS) return { synced: false, reason: "cooldown" };
    if (syncInFlight) return syncInFlight;

    syncInFlight = (async () => {
      try {
        lastSyncAt = Date.now();
        const encodedRoom = encodeURIComponent(cfg.roomCode);
        const replayRoot = `${cfg.firebaseUrl}/rooms/${encodedRoom}/replay/devices`;

        // 0. If adopting canonical ID (e.g. migrating pc_xxxx -> pc-bitchord), absorb existing remote months first so nothing is lost.
        const syncState = readJsonSafe(syncStatePath(), {});
        const stateKey = `${cfg.deviceId}_${cfg.roomCode}`;
        await absorbRemoteOwnHistoryIfNeeded(cfg, replayRoot, syncState, stateKey);

        // 1. Push PC monthly buckets that changed since last push for this room/device.
        const stats = loadStats();
        const prevPushed = { ...(syncState[stateKey] && typeof syncState[stateKey] === "object" ? syncState[stateKey] : {}) };
        const allOwnHashes = {};
        let metaDirty = !syncState[stateKey];

        for (const [ym, rawBucket] of Object.entries(stats.months || {})) {
          if (!/^\d{4}-\d{2}$/.test(ym)) continue;
          const storedBucket = buildStoredBucketFromMonth(ym, rawBucket);
          const canonicalJson = JSON.stringify(storedBucket);
          const hash = hashSha256Hex(canonicalJson);
          allOwnHashes[ym] = hash;

          if (prevPushed[ym] !== hash) {
            const ok = await rtdbPutJson(
              `${replayRoot}/${encodeURIComponent(cfg.deviceId)}/months/${encodeURIComponent(ym)}.json`,
              {
                hash,
                updatedAt: Date.now(),
                payload: canonicalJson,
              },
            );
            if (ok) {
              prevPushed[ym] = hash;
              metaDirty = true;
            }
          }
        }

        const removedOwn = Object.keys(prevPushed).filter((m) => !(m in allOwnHashes));
        for (const m of removedOwn) {
          delete prevPushed[m];
          await rtdbDelete(`${replayRoot}/${encodeURIComponent(cfg.deviceId)}/months/${encodeURIComponent(m)}.json`);
          metaDirty = true;
        }

        if (metaDirty) {
          const metaOk = await rtdbPutJson(`${replayRoot}/${encodeURIComponent(cfg.deviceId)}/meta.json`, {
            deviceId: cfg.deviceId,
            name: cfg.deviceName,
            platform: DEFAULT_PLATFORM,
            updatedAt: Date.now(),
            months: allOwnHashes,
          });
          if (metaOk) {
            syncState[stateKey] = prevPushed;
            writeJsonAtomic(syncStatePath(), syncState);
          }
        }

        // 2. Pull all peer devices (Android phones, etc.) into stats-peers.json.
        const shallow = await rtdbGetJson(`${replayRoot}.json?shallow=true`);
        const hasValidPeerListing = shallow !== null && typeof shallow === "object";
        const peerIds = hasValidPeerListing ? Object.keys(shallow) : [];
        const peers = loadPeers();
        let peersDirty = false;

        if (hasValidPeerListing) {
          const remoteSet = new Set(peerIds);
          for (const cachedId of Object.keys(peers.devices || {})) {
            if (!remoteSet.has(cachedId) || cachedId === cfg.deviceId) {
              delete peers.devices[cachedId];
              peersDirty = true;
            }
          }
        }

        for (const peerId of peerIds) {
          if (!peerId || peerId === cfg.deviceId || /[/\\.]/.test(peerId)) continue;
          const meta = await rtdbGetJson(`${replayRoot}/${encodeURIComponent(peerId)}/meta.json`);
          if (!meta || typeof meta !== "object") continue;

          const remoteMonths = meta.months && typeof meta.months === "object" ? meta.months : {};
          if (Object.keys(remoteMonths).length === 0) {
            if (peers.devices[peerId]) {
              delete peers.devices[peerId];
              peersDirty = true;
            }
            continue;
          }

          const existingPeer = peers.devices[peerId] || {
            deviceId: peerId,
            name: meta.name || peerId,
            platform: meta.platform || "",
            updatedAt: meta.updatedAt || 0,
            hashes: {},
            buckets: {},
          };
          existingPeer.name = meta.name || existingPeer.name || peerId;
          if (meta.platform) existingPeer.platform = meta.platform;
          existingPeer.updatedAt = meta.updatedAt || existingPeer.updatedAt || Date.now();
          if (!existingPeer.hashes || typeof existingPeer.hashes !== "object") existingPeer.hashes = {};
          if (!existingPeer.buckets || typeof existingPeer.buckets !== "object") existingPeer.buckets = {};

          for (const [ym, remoteHash] of Object.entries(remoteMonths)) {
            if (!/^\d{4}-\d{2}$/.test(ym)) continue;
            if (existingPeer.hashes[ym] === remoteHash && existingPeer.buckets[ym]) continue;

            const env = await rtdbGetJson(
              `${replayRoot}/${encodeURIComponent(peerId)}/months/${encodeURIComponent(ym)}.json`,
            );
            if (!env || typeof env.payload !== "string" || !env.payload.trim()) continue;
            try {
              const decoded = JSON.parse(env.payload);
              existingPeer.buckets[ym] = decoded;
              existingPeer.hashes[ym] = remoteHash || env.hash || hashSha256Hex(env.payload);
              peersDirty = true;
            } catch {
              // ignore malformed remote month
            }
          }

          for (const oldMonth of Object.keys(existingPeer.buckets)) {
            if (!(oldMonth in remoteMonths)) {
              delete existingPeer.buckets[oldMonth];
              delete existingPeer.hashes[oldMonth];
              peersDirty = true;
            }
          }

          peers.devices[peerId] = existingPeer;
        }

        // 3. Automatic safe ghost-clone cleanup once for v4.0.8+
        // Purges restored subsets (e.g. android-368b8390) & ephemeral local clones on Firebase
        // using empty `months: {}` so Android `FirebaseReplaySync` prunes them too.
        if (!syncState.__cleanedClonesV408 && hasValidPeerListing) {
          const { absorbedClones } = classifyAndDedupePeers(peers.devices, cfg);
          let purgedCount = 0;
          for (const item of absorbedClones) {
            if (item.reason === "restored_subset" || item.reason === "local_machine_clone") {
              const ok = await purgeRemotePeerMonths(cfg, item.peer.deviceId, item.peer);
              if (ok) {
                delete peers.devices[item.peer.deviceId];
                peersDirty = true;
                purgedCount += 1;
              }
            }
          }
          syncState.__cleanedClonesV408 = Date.now();
          writeJsonAtomic(syncStatePath(), syncState);
          if (purgedCount > 0) peersDirty = true;
        }

        if (peersDirty) {
          savePeers(peers);
        }
        return { synced: true, peerCount: Object.keys(peers.devices).length };
      } catch (err) {
        return { synced: false, error: err?.message || "sync failed" };
      } finally {
        syncInFlight = null;
      }
    })();

    return syncInFlight;
  }

  function scheduleSyncDebounced() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      syncWithFirebase({ force: true }).catch(() => {});
    }, RECORD_DEBOUNCE_MS);
  }

  // Initial background sync shortly after server boot.
  setTimeout(() => {
    syncWithFirebase({ force: true }).catch(() => {});
  }, 2_500);

  app.post("/api/stats/firebase-auth", (req, res) => {
    const saved = saveFirebaseAuthState(req.body || {});
    if (saved.idToken || saved.refreshToken) {
      const cfg = loadSyncConfig();
      if (cfg.enabled) {
        syncWithFirebase({ force: true }).catch(() => {});
      }
    }
    res.json({ ok: true, signedIn: Boolean(saved.idToken || saved.refreshToken), email: saved.email });
  });

  app.post("/api/stats/sync-config", (req, res) => {
    const next = saveSyncConfig(req.body || {});
    if (next.enabled) {
      syncWithFirebase({ force: true }).catch(() => {});
    }
    res.json({ ok: true, config: next });
  });

  app.get("/api/stats/sync-status", (_req, res) => {
    const cfg = loadSyncConfig();
    const peers = loadPeers();
    res.json({
      config: cfg,
      peers: Object.values(peers.devices || {}).map((p) => ({
        deviceId: p.deviceId,
        name: p.name,
        months: Object.keys(p.buckets || {}).sort(),
        updatedAt: p.updatedAt || 0,
      })),
    });
  });

  app.post("/api/stats/record", (req, res) => {
    try {
      const track = req.body?.track;
      const listenedSec = Math.max(0, Math.min(3600, Math.round(Number(req.body?.listenedSec || 0))));
      const completed = Boolean(req.body?.completed);
      if (!track?.id || listenedSec < 10) {
        return res.json({ ok: true, ignored: true });
      }

      const now = new Date();
      const stats = loadStats();
      stats.totalSeconds += listenedSec;
      stats.totalPlays += 1;

      const hour = now.getHours();
      stats.hours[hour] = (stats.hours[hour] || 0) + listenedSec;

      const day = todayIso(now);
      const dayEntry = stats.daily[day] || { seconds: 0, plays: 0 };
      dayEntry.seconds += listenedSec;
      dayEntry.plays += 1;
      stats.daily[day] = dayEntry;

      // Trim daily history beyond 180 days
      const dayKeys = Object.keys(stats.daily).sort();
      if (dayKeys.length > 180) {
        for (const old of dayKeys.slice(0, dayKeys.length - 180)) {
          delete stats.daily[old];
        }
      }

      const cleanTrackArtists = sanitizeTrackArtists(track.artists);
      const existingTrack = stats.tracks[track.id] || {
        id: track.id,
        title: String(track.title || "Sans titre"),
        artists: cleanTrackArtists,
        album: track.album || null,
        duration: Number(track.duration || 0),
        thumbs: Array.isArray(track.thumbs) ? track.thumbs : [],
        plays: 0,
        seconds: 0,
        lastPlayedAt: 0,
      };
      existingTrack.plays += 1;
      existingTrack.seconds += listenedSec;
      existingTrack.lastPlayedAt = now.getTime();
      if (track.title) existingTrack.title = track.title;
      if (cleanTrackArtists.length > 0) existingTrack.artists = cleanTrackArtists;
      if (Array.isArray(track.thumbs) && track.thumbs.length > 0) existingTrack.thumbs = track.thumbs;
      stats.tracks[track.id] = existingTrack;

      for (const art of cleanTrackArtists) {
        const name = cleanArtistToken(art?.name);
        if (!name || isArtistSeparator(name)) continue;
        const key = art.id || name.toLowerCase();
        const prev = stats.artists[key] || {
          id: art.id || null,
          name,
          plays: 0,
          seconds: 0,
        };
        prev.plays += 1;
        prev.seconds += listenedSec;
        if (!prev.id && art.id) prev.id = art.id;
        stats.artists[key] = prev;
      }

      recordPlayIntoMonthBucket(stats, track, listenedSec, now);
      saveStats(stats);
      scheduleSyncDebounced();
      res.json({ ok: true, completed });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Erreur statistiques" });
    }
  });

  app.get("/api/stats/summary", async (req, res) => {
    try {
      const forceSync = String(req.query?.sync || "") === "1";
      const period = String(req.query?.period || "week");
      if (forceSync) {
        await syncWithFirebase({ force: true });
      } else {
        syncWithFirebase({ force: false }).catch(() => {});
      }
      const stats = loadStats();
      const peers = loadPeers();
      const mobileImport = loadMobileImport();
      const cfg = loadSyncConfig();
      res.json(mergeSummaryWithPeers(stats, peers, period, mobileImport, cfg));
    } catch (err) {
      res.status(500).json({ error: err?.message || "Erreur statistiques" });
    }
  });

  app.get("/api/stats/devices", async (req, res) => {
    try {
      const forceSync = String(req.query?.sync || "") === "1";
      if (forceSync) await syncWithFirebase({ force: true });
      const cfg = loadSyncConfig();
      const stats = loadStats();
      const peers = loadPeers();
      const { activePeers, absorbedClones } = classifyAndDedupePeers(peers.devices || {}, cfg);
      const absorbedMap = new Map(absorbedClones.map((c) => [c.peer.deviceId, c]));

      const localMonths = Object.keys(stats.months || {}).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
      let localMs = 0;
      let localPlays = 0;
      for (const ym of localMonths) {
        for (const tr of Object.values(stats.months[ym]?.tracks || {})) {
          localMs += Math.max(0, Number(tr?.ms || 0));
          localPlays += Math.max(0, Number(tr?.plays || 0));
        }
      }

      const devices = [
        {
          deviceId: cfg.deviceId,
          name: cfg.deviceName,
          platform: DEFAULT_PLATFORM,
          isLocal: true,
          isMobile: false,
          status: "local",
          months: localMonths,
          totalSeconds: Math.round(localMs / 1000),
          totalPlays: localPlays,
          updatedAt: stats.updatedAt || Date.now(),
        },
      ];

      for (const p of Object.values(peers.devices || {})) {
        if (!p?.deviceId) continue;
        const { totalMs, totalPlays } = computeBucketsTotals(p.buckets || {});
        const months = Object.keys(p.buckets || {}).sort();
        if (months.length === 0 && !absorbedMap.has(p.deviceId)) continue;
        const abs = absorbedMap.get(p.deviceId);
        devices.push({
          deviceId: p.deviceId,
          name: p.name || p.deviceId,
          platform: peerPlatformGroup(p),
          isLocal: false,
          isMobile: isAndroidPeerDevice(p),
          status: abs ? abs.reason : "active_peer",
          absorbedInto: abs?.absorbedInto || null,
          months,
          totalSeconds: Math.round(totalMs / 1000),
          totalPlays,
          updatedAt: p.updatedAt || 0,
        });
      }

      devices.sort((a, b) => Number(b.isLocal) - Number(a.isLocal) || Number(b.isMobile) - Number(a.isMobile) || b.totalSeconds - a.totalSeconds);
      res.json({
        roomCode: cfg.roomCode,
        activeCount: 1 + activePeers.length,
        duplicateCount: absorbedClones.length,
        devices,
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Erreur liste appareils" });
    }
  });

  app.post("/api/stats/devices/cleanup", async (_req, res) => {
    try {
      await syncWithFirebase({ force: true });
      const cfg = loadSyncConfig();
      const peers = loadPeers();
      const { absorbedClones } = classifyAndDedupePeers(peers.devices || {}, cfg);
      const removed = [];
      for (const item of absorbedClones) {
        const pid = item.peer?.deviceId;
        if (!pid) continue;
        await purgeRemotePeerMonths(cfg, pid, item.peer);
        delete peers.devices[pid];
        removed.push(pid);
      }
      if (removed.length > 0) savePeers(peers);
      res.json({ ok: true, removed });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Erreur nettoyage appareils" });
    }
  });

  app.delete("/api/stats/devices/:deviceId", async (req, res) => {
    try {
      const targetId = String(req.params.deviceId || "").trim();
      const cfg = loadSyncConfig();
      if (!targetId || /[/\\.]/.test(targetId) || targetId === cfg.deviceId) {
        return res.status(400).json({ error: "Identifiant d'appareil invalide" });
      }
      const peers = loadPeers();
      const existing = peers.devices[targetId] || null;
      await purgeRemotePeerMonths(cfg, targetId, existing);
      if (peers.devices[targetId]) {
        delete peers.devices[targetId];
        savePeers(peers);
      }
      const nextIgnored = [...new Set([...(cfg.ignoredPeerIds || []), targetId])];
      saveSyncConfig({ ...cfg, ignoredPeerIds: nextIgnored });
      res.json({ ok: true, removedId: targetId });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Impossible de supprimer cet appareil" });
    }
  });

  app.get("/api/stats/export", (req, res) => {
    try {
      const period = String(req.query?.period || "all");
      const stats = loadStats();
      const peers = loadPeers();
      const mobileImport = loadMobileImport();
      const cfg = loadSyncConfig();
      const { activePeers } = classifyAndDedupePeers(peers.devices || {}, cfg);
      const localMap = new Map();
      const mergedMap = new Map();

      for (const [ym, rawBucket] of Object.entries(stats.months || {})) {
        if (!/^\d{4}-\d{2}$/.test(ym)) continue;
        const stored = buildStoredBucketFromMonth(ym, rawBucket);
        localMap.set(ym, stored);
        mergedMap.set(ym, stored);
      }
      for (const peer of activePeers) {
        for (const [ym, peerBucket] of Object.entries(peer?.buckets || {})) {
          if (!/^\d{4}-\d{2}$/.test(ym) || !peerBucket || typeof peerBucket !== "object") continue;
          const prev = mergedMap.get(ym);
          mergedMap.set(ym, prev ? mergeStoredBuckets(prev, peerBucket) : peerBucket);
        }
      }

      const sortBuckets = (m) => [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, b]) => b);
      res.json({
        app: "bitchord",
        version: 1,
        versionName: "4.0.8-desktop",
        exportedAt: new Date().toISOString(),
        settings: {},
        listening: sortBuckets(mergedMap),
        localListening: sortBuckets(localMap),
        desktopSummary: mergeSummaryWithPeers(stats, peers, period, mobileImport, cfg),
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Erreur export JSON" });
    }
  });

  app.post("/api/stats/import", (req, res) => {
    try {
      const mode = req.body?.mode === "replace" ? "replace" : "merge";
      const payload = req.body?.data !== undefined ? req.body.data : req.body;
      const isDesktopBackup = Boolean(
        payload && typeof payload === "object" && !Array.isArray(payload) &&
        String(payload.versionName || "").includes("-desktop"),
      );
      const isMobileBackup = Boolean(
        payload && typeof payload === "object" && !Array.isArray(payload) &&
        !isDesktopBackup &&
        (Array.isArray(payload.listening) || Array.isArray(payload.localListening)),
      );
      let buckets = [];

      if (Array.isArray(payload)) {
        buckets = payload;
      } else if (payload && typeof payload === "object") {
        if (payload.app && payload.app !== "bitchord") {
          return res.status(400).json({ error: "Cette sauvegarde provient d'une autre application" });
        }
        if (Array.isArray(payload.listening) || Array.isArray(payload.localListening)) {
          buckets = (payload.listening && payload.listening.length > 0)
            ? payload.listening
            : (payload.localListening || []);
        } else if (typeof payload.month === "string" && /^\d{4}-\d{2}$/.test(payload.month)) {
          buckets = [payload];
        } else if (
          Array.isArray(payload.topTracks) ||
          Array.isArray(payload.topArtists) ||
          typeof payload.totalSeconds === "number"
        ) {
          buckets = legacySummaryToBuckets(payload);
        }
      }

      const validBuckets = buckets.filter((b) => b && typeof b === "object" && /^\d{4}-\d{2}$/.test(String(b.month || "")));
      if (validBuckets.length === 0) {
        return res.status(400).json({ error: "Fichier JSON non reconnu ou sans statistiques d'écoute" });
      }

      if (isMobileBackup) {
        const refData = mode === "replace" ? { buckets: {} } : { buckets: { ...(loadMobileImport().buckets || {}) } };
        for (const incoming of validBuckets) {
          const ym = String(incoming.month);
          const existing = refData.buckets[ym];
          refData.buckets[ym] = existing && mode === "merge" ? mergeStoredBuckets(existing, incoming) : incoming;
        }
        saveMobileImport(refData);
        const totalTracks = Object.values(refData.buckets).reduce((s, b) => s + (b?.tracks?.length || 0), 0);
        return res.json({
          ok: true,
          months: validBuckets.length,
          tracks: totalTracks,
          importedAs: "mobile_reference",
        });
      }

      const base = mode === "replace" ? emptyStats() : loadStats();
      for (const incoming of validBuckets) {
        const ym = String(incoming.month);
        const existingStored = base.months[ym] ? buildStoredBucketFromMonth(ym, base.months[ym]) : null;
        const combined = existingStored && mode === "merge"
          ? mergeStoredBuckets(existingStored, incoming)
          : incoming;
        base.months[ym] = storedBucketToInternalMonth(combined);
      }

      const rebuilt = rebuildTopLevelFromMonths(base);
      saveStats(rebuilt);
      syncWithFirebase({ force: true }).catch(() => {});
      res.json({
        ok: true,
        months: validBuckets.length,
        tracks: Object.keys(rebuilt.tracks || {}).length,
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Erreur import JSON" });
    }
  });

  app.delete("/api/stats", (_req, res) => {
    saveStats(emptyStats());
    saveMobileImport({ buckets: {} });
    syncWithFirebase({ force: true }).catch(() => {});
    res.json({ ok: true });
  });
}

module.exports = {
  createStatsService,
  buildStoredBucketFromMonth,
  mergeSummaryWithPeers,
  recordPlayIntoMonthBucket,
  classifyAndDedupePeers,
  emptyStats,
};
