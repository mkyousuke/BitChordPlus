"use strict";

const {
  scoreTrackCandidate,
  splitTargetArtists,
  normalizeStr,
  cleanTrackTitleForSearch,
} = require("./spotify-canvas");

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";

const DEFAULT_SEARCH_TRACKS_HASH =
  "bc1ca2fcd0ba1013a0fc88e6cc4f190af501851e3dafd3e1ef85840297694428";

const HASH_FOUND_TTL_MS = 12 * 60 * 60 * 1000;
const HASH_MISS_TTL_MS = 30 * 60 * 1000;
const HIT_TTL_MS = 6 * 60 * 60 * 1000;
const MISS_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 400;

const FEAT_PAREN_REGEX = /\s*[\(\[]\s*(?:feat\.?|ft\.?|avec|featuring|with)\b[^)\]]*[\)\]]/gi;
const ANY_PAREN_REGEX = /\s*[\(\[][^)\]]*[\)\]]/g;

function normalizeTitleForStats(raw) {
  return normalizeStr(String(raw || "").replace(FEAT_PAREN_REGEX, " "));
}

function normalizeTitleStripped(raw) {
  return normalizeStr(String(raw || "").replace(ANY_PAREN_REGEX, " "));
}

function primaryArtistName(raw) {
  return String(raw || "")
    .split(/\s*(?:,|&|\/|\+)\s*/)[0]
    ?.trim() || "";
}

/**
 * Compact play count without label words: `10,2m`, `500k`, `1,2md`, `850`.
 */
function formatCompactPlayCount(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n < 0) return "";
  if (n >= 1e9) {
    const tenths = Math.floor((n + 5e7) / 1e8);
    const whole = Math.floor(tenths / 10);
    const dec = tenths % 10;
    return dec === 0 ? `${whole}md` : `${whole},${dec}md`;
  }
  if (n >= 1e6) {
    const tenths = Math.floor((n + 5e4) / 1e5);
    const whole = Math.floor(tenths / 10);
    const dec = tenths % 10;
    return dec === 0 ? `${whole}m` : `${whole},${dec}m`;
  }
  if (n >= 1e5) return `${Math.floor((n + 500) / 1e3)}k`;
  if (n >= 1e3) {
    const tenths = Math.floor((n + 50) / 100);
    const whole = Math.floor(tenths / 10);
    const dec = tenths % 10;
    return dec === 0 ? `${whole}k` : `${whole},${dec}k`;
  }
  return String(Math.round(n));
}

/**
 * Compact monthly listeners: `10,2 M`, `412 k`, `1,2 Md`.
 */
function formatCompactMonthlyListeners(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n >= 1e9) {
    const tenths = Math.floor((n + 5e7) / 1e8);
    const whole = Math.floor(tenths / 10);
    const dec = tenths % 10;
    return dec === 0 ? `${whole} Md` : `${whole},${dec} Md`;
  }
  if (n >= 1e6) {
    const tenths = Math.floor((n + 5e4) / 1e5);
    const whole = Math.floor(tenths / 10);
    const dec = tenths % 10;
    return dec === 0 ? `${whole} M` : `${whole},${dec} M`;
  }
  if (n >= 1e5) return `${Math.floor((n + 500) / 1e3)} k`;
  if (n >= 1e3) {
    const tenths = Math.floor((n + 50) / 100);
    const whole = Math.floor(tenths / 10);
    const dec = tenths % 10;
    return dec === 0 ? `${whole} k` : `${whole},${dec} k`;
  }
  return String(Math.round(n));
}

function setBoundedCache(cache, key, value, ttlMs) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
}

function getBoundedCache(cache, key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry.value;
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

function createSpotifyStatsService(core, spotifyCanvasService) {
  const { app } = core;
  const { getSpotifySession, pathfinderQuery } = spotifyCanvasService;

  const WANTED_OPS = new Set([
    "queryArtistOverview",
    "getAlbum",
    "getTrack",
    "searchDesktop",
    "searchTracks",
  ]);
  let opHashes = { searchTracks: DEFAULT_SEARCH_TRACKS_HASH };
  let hashesCheckedAt = 0;
  let hashesPromise = null;

  const artistCache = new Map();
  const albumCache = new Map();
  const trackCache = new Map();

  function collectOpsFromScript(body, out) {
    const re = /["'](\w+)["']\s*,\s*["']query["']\s*,\s*["']([0-9a-f]{64})["']/g;
    let m;
    while ((m = re.exec(body)) !== null) {
      if (WANTED_OPS.has(m[1])) out[m[1]] = m[2];
    }
  }

  function collectLazyChunks(body, outUrls) {
    const chunkRe = /(\d+)\s*:\s*["']((?:xpui-routes-(?:artist|album|track|search)|web-player)[^"']*)["']/g;
    let m;
    while ((m = chunkRe.exec(body)) !== null) {
      const id = m[1];
      const name = m[2];
      const hashRe = new RegExp(`\\b${id}\\s*:\\s*["']([0-9a-f]{6,16})["']`);
      const hm = hashRe.exec(body);
      if (hm) {
        outUrls.add(`https://open.spotifycdn.com/cdn/build/web-player/${name}.${hm[1]}.js`);
      }
    }
  }

  async function discoverOpHashes(forceRefresh = false) {
    const age = Date.now() - hashesCheckedAt;
    const hasCoreOps = Boolean(opHashes.queryArtistOverview && opHashes.getAlbum && opHashes.getTrack);
    const ttl = hasCoreOps ? HASH_FOUND_TTL_MS : HASH_MISS_TTL_MS;
    if (!forceRefresh && hashesCheckedAt > 0 && age < ttl) {
      return opHashes;
    }
    if (hashesPromise && !forceRefresh) return hashesPromise;

    hashesPromise = (async () => {
      try {
        const htmlRes = await fetch("https://open.spotify.com/", {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(7000),
        });
        if (!htmlRes.ok) return opHashes;
        const html = await htmlRes.text();

        const scriptUrls = [];
        const scriptRe = /https:\/\/open\.spotifycdn\.com\/cdn\/build\/web-player\/[^"'\s]+\.js/gi;
        let sm;
        while ((sm = scriptRe.exec(html)) !== null) {
          if (!scriptUrls.includes(sm[0])) scriptUrls.push(sm[0]);
        }

        const discovered = {};
        const lazyChunks = new Set();

        for (const url of scriptUrls.slice(0, 14)) {
          try {
            const res = await fetch(url, {
              headers: { "User-Agent": UA },
              signal: AbortSignal.timeout(7000),
            });
            if (!res.ok) continue;
            const body = await res.text();
            collectOpsFromScript(body, discovered);
            if (url.includes("web-player")) {
              collectLazyChunks(body, lazyChunks);
            }
            if (discovered.queryArtistOverview && discovered.getAlbum && discovered.getTrack) {
              break;
            }
          } catch {}
        }

        if (!(discovered.queryArtistOverview && discovered.getAlbum && discovered.getTrack)) {
          for (const chunkUrl of Array.from(lazyChunks).slice(0, 8)) {
            try {
              const res = await fetch(chunkUrl, {
                headers: { "User-Agent": UA },
                signal: AbortSignal.timeout(6000),
              });
              if (!res.ok) continue;
              const body = await res.text();
              collectOpsFromScript(body, discovered);
              if (discovered.queryArtistOverview && discovered.getAlbum && discovered.getTrack) {
                break;
              }
            } catch {}
          }
        }

        opHashes = { ...opHashes, ...discovered };
        hashesCheckedAt = Date.now();
      } catch {
        hashesCheckedAt = Date.now();
      } finally {
        hashesPromise = null;
      }
      return opHashes;
    })();

    return hashesPromise;
  }

  async function getOpHash(name, forceRefresh = false) {
    const map = await discoverOpHashes(forceRefresh);
    return map[name] || null;
  }

  function isPersistedQueryNotFound(root) {
    return Boolean(
      Array.isArray(root?.errors) &&
        root.errors.some((e) => /PersistedQueryNotFound/i.test(String(e?.message || ""))),
    );
  }

  function restHeaders(sess) {
    const h = {
      Authorization: `Bearer ${sess.accessToken}`,
      Accept: "application/json",
      "App-platform": "WebPlayer",
      Origin: "https://open.spotify.com",
      Referer: "https://open.spotify.com/",
      "User-Agent": UA,
    };
    if (sess.clientToken) h["Client-Token"] = sess.clientToken;
    return h;
  }

  async function withFreshSession(fn) {
    let sess = await getSpotifySession(false);
    try {
      return await fn(sess);
    } catch (err) {
      if (err?.code === "TOKEN_EXPIRED") {
        sess = await getSpotifySession(true);
        return await fn(sess);
      }
      throw err;
    }
  }

  async function querySearchTracks(sess, searchTerm) {
    const hash = (await getOpHash("searchTracks")) || DEFAULT_SEARCH_TRACKS_HASH;
    const variables = {
      searchTerm,
      offset: 0,
      limit: 10,
      numberOfTopResults: 5,
      includeAudiobooks: false,
      includePreReleases: false,
    };

    try {
      const pf = await pathfinderQuery(sess, "searchTracks", variables, hash);
      if (pf?.data?.searchV2) return pf;
    } catch (err) {
      if (err?.code === "TOKEN_EXPIRED") throw err;
    }

    if (!sess.clientToken) return null;
    try {
      const ext = JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } });
      const u =
        `https://api-partner.spotify.com/pathfinder/v1/query` +
        `?operationName=searchTracks` +
        `&variables=${encodeURIComponent(JSON.stringify(variables))}` +
        `&extensions=${encodeURIComponent(ext)}`;
      const res = await fetch(u, {
        headers: restHeaders(sess),
        signal: AbortSignal.timeout(7000),
      });
      if (res.status === 401) {
        const e = new Error("TOKEN_EXPIRED");
        e.code = "TOKEN_EXPIRED";
        throw e;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      if (err?.code === "TOKEN_EXPIRED") throw err;
      return null;
    }
  }

  async function findArtistId(sess, artistName) {
    const wantNorm = normalizeStr(artistName);

    // 1. REST Search type=artist
    try {
      const u = `https://api.spotify.com/v1/search?q=${encodeURIComponent(artistName)}&type=artist&limit=6`;
      const res = await fetch(u, { headers: restHeaders(sess), signal: AbortSignal.timeout(6000) });
      if (res.status === 401) {
        const e = new Error("TOKEN_EXPIRED");
        e.code = "TOKEN_EXPIRED";
        throw e;
      }
      if (res.ok) {
        const data = await res.json();
        const items = data?.artists?.items || [];
        if (items.length > 0) {
          const exact = items.find((it) => normalizeStr(it?.name) === wantNorm) || items[0];
          if (exact?.id) return exact.id;
        }
      }
    } catch (err) {
      if (err?.code === "TOKEN_EXPIRED") throw err;
    }

    // 2. Pathfinder searchDesktop fallback
    const desktopHash = await getOpHash("searchDesktop");
    if (desktopHash) {
      try {
        const root = await pathfinderQuery(
          sess,
          "searchDesktop",
          {
            searchTerm: artistName,
            offset: 0,
            limit: 8,
            numberOfTopResults: 5,
            includeAudiobooks: false,
            includePreReleases: false,
            includeArtistHasConcertsField: false,
            includeLocalConcertsField: false,
          },
          desktopHash,
        );
        const topHits = root?.data?.searchV2?.topResultsV2?.itemsV2 || [];
        for (const hit of topHits) {
          const ad = hit?.item?.data;
          if (ad?.__typename === "Artist") {
            const name = normalizeStr(ad?.profile?.name);
            const id = String(ad?.uri || ad?._uri || "").split(":").pop();
            if (id && (name === wantNorm || !wantNorm)) return id;
          }
        }
        const artistItems = root?.data?.searchV2?.artists?.items || [];
        const match =
          artistItems.find((it) => normalizeStr(it?.data?.profile?.name) === wantNorm) ||
          artistItems[0];
        const id = String(match?.data?.uri || match?.data?._uri || "").split(":").pop();
        if (id) return id;
      } catch (err) {
        if (err?.code === "TOKEN_EXPIRED") throw err;
      }
    }

    // 3. Pathfinder searchTracks -> artists.items[]
    const tr = await querySearchTracks(sess, artistName);
    const items = tr?.data?.searchV2?.tracksV2?.items || [];
    for (const item of items) {
      const artists = item?.item?.data?.artists?.items || [];
      for (const a of artists) {
        const name = normalizeStr(a?.profile?.name);
        const id = String(a?.uri || a?._uri || "").split(":").pop();
        if (id && name === wantNorm) return id;
      }
    }

    return null;
  }

  async function fetchArtistMonthlyListenersViaPathfinder(sess, artistId, isRetry = false) {
    const hash = await getOpHash("queryArtistOverview", isRetry);
    if (!hash) return null;
    const root = await pathfinderQuery(
      sess,
      "queryArtistOverview",
      { uri: `spotify:artist:${artistId}`, locale: "" },
      hash,
    );
    if (!root) return null;
    if (!isRetry && isPersistedQueryNotFound(root)) {
      return fetchArtistMonthlyListenersViaPathfinder(sess, artistId, true);
    }
    const val = Number(root?.data?.artistUnion?.stats?.monthlyListeners);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  async function fetchArtistMonthlyListenersFromHtml(artistId) {
    try {
      const res = await fetch(`https://open.spotify.com/artist/${encodeURIComponent(artistId)}`, {
        headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const html = await res.text();
      const exactMatch = /"monthlyListeners"\s*:\s*(\d+)/.exec(html);
      if (exactMatch) {
        const raw = Number(exactMatch[1]);
        if (Number.isFinite(raw) && raw > 0) {
          return { raw, formatted: formatCompactMonthlyListeners(raw) };
        }
      }
      const metaMatch = /([\d.,]+)\s*(K|M|B)?\s+monthly listeners/i.exec(html);
      if (metaMatch) {
        const num = metaMatch[1].replace(/\./g, ",").replace(/,+$/, "");
        const uRaw = String(metaMatch[2] || "").toUpperCase();
        const unit = uRaw === "B" ? "Md" : uRaw === "M" ? "M" : uRaw === "K" ? "k" : "";
        return { raw: null, formatted: unit ? `${num} ${unit}` : num };
      }
    } catch {}
    return null;
  }

  async function resolveArtistStats(artistName) {
    const clean = String(artistName || "").trim();
    const cacheKey = normalizeStr(clean);
    if (!clean || !cacheKey) return { configured: true, found: false, monthlyListeners: null, formatted: null };

    const cached = getBoundedCache(artistCache, cacheKey);
    if (cached !== undefined) return { configured: true, ...cached };

    try {
      const out = await withFreshSession(async (sess) => {
        const artistId = await findArtistId(sess, clean);
        if (!artistId) {
          return { found: false, monthlyListeners: null, formatted: null };
        }
        const count = await fetchArtistMonthlyListenersViaPathfinder(sess, artistId);
        if (count) {
          return {
            found: true,
            monthlyListeners: count,
            formatted: formatCompactMonthlyListeners(count),
          };
        }
        const htmlRes = await fetchArtistMonthlyListenersFromHtml(artistId);
        if (htmlRes?.formatted) {
          return {
            found: true,
            monthlyListeners: htmlRes.raw,
            formatted: htmlRes.formatted,
          };
        }
        return { found: false, monthlyListeners: null, formatted: null };
      });
      setBoundedCache(artistCache, cacheKey, out, out.found ? HIT_TTL_MS : MISS_TTL_MS);
      return { configured: true, ...out };
    } catch (err) {
      if (/Cookie sp_dc/i.test(String(err?.message || ""))) {
        return { configured: false, found: false, monthlyListeners: null, formatted: null };
      }
      return { configured: true, found: false, monthlyListeners: null, formatted: null };
    }
  }

  async function findAlbumId(sess, albumTitle, artistName) {
    const wantAlbum = normalizeStr(albumTitle);
    const wantArtists = splitTargetArtists(artistName);
    const q = [albumTitle, artistName].filter(Boolean).join(" ").slice(0, 120);
    if (!q) return null;

    // 1. REST Search type=album
    try {
      const u = `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=album&limit=8`;
      const res = await fetch(u, { headers: restHeaders(sess), signal: AbortSignal.timeout(6000) });
      if (res.status === 401) {
        const e = new Error("TOKEN_EXPIRED");
        e.code = "TOKEN_EXPIRED";
        throw e;
      }
      if (res.ok) {
        const data = await res.json();
        const items = data?.albums?.items || [];
        let bestId = null;
        let bestScore = -1;
        for (const rec of items) {
          if (!rec?.id) continue;
          const nameNorm = normalizeStr(rec.name);
          const recArtists = (rec.artists || []).map((a) => normalizeStr(a?.name)).filter(Boolean);
          let score = 0;
          if (nameNorm === wantAlbum) score += 5;
          else if (wantAlbum && (nameNorm.includes(wantAlbum) || wantAlbum.includes(nameNorm))) score += 2;
          if (
            wantArtists.length > 0 &&
            wantArtists.some((w) => recArtists.some((r) => r === w || r.includes(w) || w.includes(r)))
          ) {
            score += 4;
          }
          if (score > bestScore) {
            bestScore = score;
            bestId = rec.id;
          }
        }
        if (bestId && bestScore >= 4) return bestId;
      }
    } catch (err) {
      if (err?.code === "TOKEN_EXPIRED") throw err;
    }

    // 2. Pathfinder searchTracks fallback
    const tr = await querySearchTracks(sess, q);
    const items = tr?.data?.searchV2?.tracksV2?.items || [];
    for (const item of items) {
      const data = item?.item?.data;
      const alb = data?.albumOfTrack;
      if (!alb?.uri) continue;
      const albName = normalizeStr(alb.name);
      if (albName === wantAlbum || (wantAlbum && (albName.includes(wantAlbum) || wantAlbum.includes(albName)))) {
        const trackArtists = (data?.artists?.items || [])
          .map((a) => normalizeStr(a?.profile?.name))
          .filter(Boolean);
        if (
          wantArtists.length === 0 ||
          wantArtists.some((w) => trackArtists.some((r) => r === w || r.includes(w)))
        ) {
          const id = String(alb.uri).split(":").pop();
          if (id) return id;
        }
      }
    }

    return null;
  }

  async function fetchAlbumPlayCountsViaPathfinder(sess, albumId, isRetry = false) {
    const hash = await getOpHash("getAlbum", isRetry);
    if (!hash) return {};
    const out = {};
    let offset = 0;
    const limit = 50;

    while (offset <= 200) {
      const root = await pathfinderQuery(
        sess,
        "getAlbum",
        { uri: `spotify:album:${albumId}`, locale: "", offset, limit },
        hash,
      );
      if (!root) break;
      if (!isRetry && offset === 0 && isPersistedQueryNotFound(root)) {
        return fetchAlbumPlayCountsViaPathfinder(sess, albumId, true);
      }
      const union = root?.data?.albumUnion;
      const tracksNode = union?.tracksV2 || union?.tracks;
      const items = tracksNode?.items || [];
      for (const el of items) {
        const track = el?.track || el?.item?.data || el;
        const name = track?.name;
        const count = Number(track?.playcount);
        if (!name || !Number.isFinite(count) || count < 0) continue;
        const formatted = formatCompactPlayCount(count);
        if (!formatted) continue;
        const exact = normalizeStr(name);
        const noFeat = normalizeTitleForStats(name);
        const stripped = normalizeTitleStripped(name);
        if (exact) out[exact] = formatted;
        if (noFeat && !out[noFeat]) out[noFeat] = formatted;
        if (stripped && !out[stripped]) out[stripped] = formatted;
      }
      const total = Number(tracksNode?.totalCount) || items.length;
      offset += items.length;
      if (items.length === 0 || offset >= total) break;
    }
    return out;
  }

  async function resolveAlbumPlayCounts(albumTitle, artistName, existingSess = null) {
    const cleanAlb = String(albumTitle || "").trim();
    const cleanArt = String(artistName || "").trim();
    if (!cleanAlb) return { configured: true, found: false, tracks: {} };
    const cacheKey = `${normalizeStr(cleanAlb)}|${normalizeStr(cleanArt)}`;
    const cached = getBoundedCache(albumCache, cacheKey);
    if (cached !== undefined) return { configured: true, ...cached };

    try {
      const run = async (sess) => {
        const albumId = await findAlbumId(sess, cleanAlb, cleanArt);
        if (!albumId) return { found: false, tracks: {} };
        const tracks = await fetchAlbumPlayCountsViaPathfinder(sess, albumId);
        return { found: Object.keys(tracks).length > 0, tracks };
      };
      const out = existingSess ? await run(existingSess) : await withFreshSession(run);
      setBoundedCache(albumCache, cacheKey, out, out.found ? HIT_TTL_MS : MISS_TTL_MS);
      return { configured: true, ...out };
    } catch (err) {
      if (/Cookie sp_dc/i.test(String(err?.message || ""))) {
        return { configured: false, found: false, tracks: {} };
      }
      return { configured: true, found: false, tracks: {} };
    }
  }

  function lookupAlbumPlayCount(map, title) {
    if (!map || !title) return null;
    for (const candidate of [
      normalizeStr(title),
      normalizeTitleForStats(title),
      normalizeTitleStripped(title),
    ]) {
      if (candidate && map[candidate]) return map[candidate];
    }
    return null;
  }

  async function findTrackId(sess, { title, artist, album }) {
    const cleanedTitle = cleanTrackTitleForSearch(title) || title;
    const pArtist = primaryArtistName(artist);
    const searchTerm = [cleanedTitle, pArtist, album].filter(Boolean).join(" ").slice(0, 120);
    if (!searchTerm) return null;

    const scored = [];
    const pf = await querySearchTracks(sess, searchTerm);
    const items = pf?.data?.searchV2?.tracksV2?.items || [];
    for (const el of items) {
      const data = el?.item?.data;
      if (!data) continue;
      const uri = data.uri || (data.id ? `spotify:track:${data.id}` : "");
      const id = String(uri || "").split(":").pop();
      if (!id) continue;
      const candArtists = (data.artists?.items || []).map((a) => a?.profile?.name).filter(Boolean);
      const s = scoreTrackCandidate(data.name || "", candArtists, title, artist || pArtist);
      if (s >= 60) scored.push({ id, score: s });
    }

    if (scored.length === 0) {
      try {
        const u = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
          [cleanedTitle, pArtist].filter(Boolean).join(" ").slice(0, 120),
        )}&type=track&limit=6`;
        const res = await fetch(u, { headers: restHeaders(sess), signal: AbortSignal.timeout(6000) });
        if (res.status === 401) {
          const e = new Error("TOKEN_EXPIRED");
          e.code = "TOKEN_EXPIRED";
          throw e;
        }
        if (res.ok) {
          const sj = await res.json();
          for (const tr of sj?.tracks?.items || []) {
            if (!tr?.id) continue;
            const candArtists = (tr.artists || []).map((a) => a.name).filter(Boolean);
            const s = scoreTrackCandidate(tr.name || "", candArtists, title, artist || pArtist);
            if (s >= 60) scored.push({ id: tr.id, score: s });
          }
        }
      } catch (err) {
        if (err?.code === "TOKEN_EXPIRED") throw err;
      }
    }

    if (scored.length === 0) return null;
    scored.sort((a, b) => b.score - a.score);
    return scored[0].id;
  }

  async function fetchTrackPlayCountViaPathfinder(sess, trackId, isRetry = false) {
    const hash = await getOpHash("getTrack", isRetry);
    if (!hash) return null;
    const root = await pathfinderQuery(
      sess,
      "getTrack",
      { uri: `spotify:track:${trackId}` },
      hash,
    );
    if (!root) return null;
    if (!isRetry && isPersistedQueryNotFound(root)) {
      return fetchTrackPlayCountViaPathfinder(sess, trackId, true);
    }
    const count = Number(root?.data?.trackUnion?.playcount);
    return Number.isFinite(count) && count >= 0 ? count : null;
  }

  async function resolveTracksPlayCounts(rawTracks) {
    const list = (Array.isArray(rawTracks) ? rawTracks : [])
      .slice(0, 60)
      .filter((t) => t && t.id && t.title);
    if (list.length === 0) return { configured: true, counts: {} };

    const counts = {};
    const unresolved = [];

    for (const tr of list) {
      const pArt = primaryArtistName(tr.artist);
      const cacheKey = `${normalizeStr(tr.title)}|${normalizeStr(pArt)}`;
      const cached = getBoundedCache(trackCache, cacheKey);
      if (cached !== undefined) {
        if (cached) counts[tr.id] = cached;
      } else {
        unresolved.push({ ...tr, pArt, cacheKey });
      }
    }

    if (unresolved.length === 0) return { configured: true, counts };

    let sess;
    try {
      sess = await getSpotifySession(false);
    } catch {
      return { configured: false, counts };
    }

    // Batch tracks that share (album, primaryArtist)
    const albumGroups = new Map();
    for (const tr of unresolved) {
      if (!tr.album || !tr.pArt) continue;
      const gKey = `${tr.album.trim()}|||${tr.pArt}`;
      if (!albumGroups.has(gKey)) albumGroups.set(gKey, { album: tr.album.trim(), artist: tr.pArt, items: [] });
      albumGroups.get(gKey).items.push(tr);
    }

    if (albumGroups.size > 0) {
      await runWithConcurrency(Array.from(albumGroups.values()), 3, async (grp) => {
        const res = await resolveAlbumPlayCounts(grp.album, grp.artist, sess);
        if (!res.found) return;
        for (const tr of grp.items) {
          const hit = lookupAlbumPlayCount(res.tracks, tr.title);
          if (hit) {
            counts[tr.id] = hit;
            setBoundedCache(trackCache, tr.cacheKey, hit, HIT_TTL_MS);
          }
        }
      });
    }

    // Individual lookup for remaining unresolved tracks
    const remaining = unresolved.filter((tr) => !counts[tr.id]);
    if (remaining.length > 0) {
      await runWithConcurrency(remaining, 4, async (tr) => {
        try {
          const resolved = await withFreshSession(async (activeSess) => {
            const trackId = await findTrackId(activeSess, {
              title: tr.title,
              artist: tr.artist,
              album: tr.album,
            });
            if (!trackId) return "";
            const rawCount = await fetchTrackPlayCountViaPathfinder(activeSess, trackId);
            return rawCount !== null ? formatCompactPlayCount(rawCount) : "";
          });
          setBoundedCache(trackCache, tr.cacheKey, resolved || "", resolved ? HIT_TTL_MS : MISS_TTL_MS);
          if (resolved) counts[tr.id] = resolved;
        } catch {
          setBoundedCache(trackCache, tr.cacheKey, "", MISS_TTL_MS);
        }
      });
    }

    return { configured: true, counts };
  }

  app.get("/api/spotify-stats/artist", async (req, res) => {
    const name = String(req.query.name || "").trim();
    if (!name) return res.json({ configured: true, found: false, monthlyListeners: null, formatted: null });
    const data = await resolveArtistStats(name);
    res.json(data);
  });

  app.get("/api/spotify-stats/album", async (req, res) => {
    const title = String(req.query.title || "").trim();
    const artist = String(req.query.artist || "").trim();
    if (!title) return res.json({ configured: true, found: false, tracks: {} });
    const data = await resolveAlbumPlayCounts(title, artist);
    res.json(data);
  });

  app.post("/api/spotify-stats/tracks", async (req, res) => {
    const tracks = req.body?.tracks;
    const data = await resolveTracksPlayCounts(tracks);
    res.json(data);
  });

  return { resolveArtistStats, resolveAlbumPlayCounts, resolveTracksPlayCounts };
}

module.exports = { createSpotifyStatsService, formatCompactPlayCount, formatCompactMonthlyListeners };
