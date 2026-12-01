"use strict";

const crypto = require("node:crypto");

const SECTION_KEY = "spotifyCanvas";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";

const BUNDLE_CACHE_MS = 12 * 60 * 60 * 1000;
const TRACK_HIT_TTL_MS = 6 * 60 * 60 * 1000;
const TRACK_MISS_TTL_MS = 30 * 60 * 1000;
const MAX_TRACK_CACHE = 300;

const DEFAULT_BUNDLE_META = {
  totpSecret: ',7/*F("rLJ2oxaKL^f+E1xvP@N',
  totpVersion: 61,
  canvasHash: "575138ab27cd5c1b3e54da54d0a7cc8d85485402de26340c2145f0f6bb5e7a9f",
  searchSuggestionsHash: "f244254b94c0e824d458ac216e0f8406a73f2f69a9ff52831a2f78fa774ff6ce",
};

const EXTRA_STOP_WORDS =
  /\((?:official\s*(?:music\s*)?(?:video|audio|lyric(?:s)?|visualizer|mv)|lyrics?|paroles?|audio|clip\s*officiel|explicit|clean|version\s*album|hd|4k)\)|\[(?:official[^\]]*|lyrics?[^\]]*|audio[^\]]*)\]/gi;

function extractSpDc(raw) {
  const txt = String(raw || "").trim();
  if (!txt) return "";
  const cookieMatch = /(?:^|;\s*)sp_dc=([^;\s]+)/i.exec(txt);
  const candidate = cookieMatch ? cookieMatch[1] : txt;
  return candidate.replace(/^['"]+|['"]+$/g, "").trim();
}

function unescapeJsString(raw) {
  return String(raw || "")
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\([\\"'])/g, "$1");
}

function generateTotp(secretStr, timestampMs) {
  const transformed = secretStr.split("").map((ch, i) => ch.charCodeAt(0) ^ ((i % 33) + 9));
  const key = Buffer.from(transformed.join(""), "utf8");
  const counter = Math.floor(timestampMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, "0");
}

function encodeVarint(num) {
  let n = num >>> 0;
  const out = [];
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  out.push(n);
  return Buffer.from(out);
}

function encodeCanvazRequestProtobuf(uris) {
  const entityChunks = [];
  for (const uri of uris) {
    const uriBuf = Buffer.from(String(uri || ""), "utf8");
    const entityMsg = Buffer.concat([
      Buffer.from([0x0a]),
      encodeVarint(uriBuf.length),
      uriBuf,
    ]);
    entityChunks.push(Buffer.from([0x0a]), encodeVarint(entityMsg.length), entityMsg);
  }
  return Buffer.concat(entityChunks);
}

function extractCanvazUrlsFromProtobuf(buf) {
  const matches = [];
  if (!buf || buf.length === 0) return matches;
  const text = Buffer.from(buf).toString("latin1");
  const re = /https:\/\/[a-z0-9.-]*\.scdn\.co\/[^\x00-\x1f\s"'<>]+/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const url = m[0];
    if (!matches.includes(url)) matches.push(url);
  }
  return matches;
}

function normalizeStr(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cleanTrackTitleForSearch(title) {
  return String(title || "")
    .replace(EXTRA_STOP_WORDS, " ")
    .replace(/\s*\((?:feat\.?|ft\.?|with)\s+[^)]+\)/gi, " ")
    .replace(/\s+(?:feat\.?|ft\.?)\s+.+$/i, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const ARTIST_SEP_TOKEN_RE = /^(?:[•,&/+×x]|et|and|feat\.?|ft\.?|featuring|avec|with)$/i;

function splitTargetArtists(rawArtist) {
  const parts = String(rawArtist || "")
    .split(/\s*(?:,|&|\/|\+|•|\bet\b|\band\b|\bavec\b|\bwith\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b)\s*/i)
    .map((p) => normalizeStr(p))
    .filter((p) => p && !ARTIST_SEP_TOKEN_RE.test(p));
  return [...new Set(parts)];
}

function artistTokenSet(normName) {
  return String(normName || "")
    .split(" ")
    .filter((w) => w.length >= 2 && !/^(?:et|and|the|le|la|les|de|du|des)$/.test(w));
}

function matchSingleArtist(targetNorm, candNorm) {
  if (!targetNorm || !candNorm) return 0;
  if (candNorm === targetNorm) return 50;
  if (targetNorm.length >= 4 && candNorm.length >= 4) {
    if (candNorm.includes(targetNorm) || targetNorm.includes(candNorm)) {
      return 42;
    }
  }
  const tToks = artistTokenSet(targetNorm);
  const cToks = artistTokenSet(candNorm);
  if (tToks.length === 0 || cToks.length === 0) {
    return targetNorm === candNorm ? 45 : 0;
  }
  const cSet = new Set(cToks);
  const overlap = tToks.filter((w) => cSet.has(w)).length;
  if (overlap === 0) return 0;
  if (overlap === tToks.length || overlap === cToks.length) return 38;
  const ratio = overlap / Math.max(tToks.length, cToks.length);
  return ratio >= 0.6 ? Math.round(ratio * 34) : 0;
}

function scoreTrackCandidate(candName, candArtists, targetTitle, targetArtist) {
  const cTitle = normalizeStr(candName);
  const tTitle = normalizeStr(cleanTrackTitleForSearch(targetTitle) || targetTitle);
  const rawTitle = normalizeStr(targetTitle);
  if (!cTitle || !tTitle) return -100;

  let score = 0;
  if (cTitle === tTitle || cTitle === rawTitle) score += 60;
  else if (cTitle.startsWith(tTitle) || tTitle.startsWith(cTitle)) score += 44;
  else if (cTitle.includes(tTitle) || tTitle.includes(cTitle)) score += 30;
  else {
    const tWords = new Set(tTitle.split(" ").filter(Boolean));
    const cWords = cTitle.split(" ").filter(Boolean);
    const overlap = cWords.filter((w) => tWords.has(w)).length;
    const ratio = overlap / Math.max(tWords.size, 1);
    if (overlap === 0 || ratio < 0.5) return -100;
    score += Math.round(ratio * 28);
  }

  const tArtistList = splitTargetArtists(targetArtist);
  const cArtistNorms = (Array.isArray(candArtists) ? candArtists : [])
    .map((a) => normalizeStr(a))
    .filter(Boolean);

  if (tArtistList.length > 0) {
    if (cArtistNorms.length === 0) return -100;
    let bestArtistScore = 0;
    let matchedTargetCount = 0;
    for (const ta of tArtistList) {
      let bestForTa = 0;
      for (const ca of cArtistNorms) {
        const m = matchSingleArtist(ta, ca);
        if (m > bestForTa) bestForTa = m;
      }
      if (bestForTa > 0) {
        matchedTargetCount += 1;
        if (bestForTa > bestArtistScore) bestArtistScore = bestForTa;
      }
    }
    // Exiger une correspondance artiste authentique (sinon rejet strict à -100)
    if (bestArtistScore <= 0) {
      return -100;
    }
    score += bestArtistScore + Math.min(10, Math.max(0, matchedTargetCount - 1) * 5);
  }

  for (const tag of [
    "karaoke",
    "tribute",
    "cover",
    "instrumental",
    "8 bit",
    "8bit",
    "lullaby",
    "slowed",
    "sped up",
    "nightcore",
    "remix",
  ]) {
    if (cTitle.includes(tag) && !rawTitle.includes(tag)) {
      score -= 45;
    }
  }

  return score;
}

function isAllowedCanvasMediaUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ""));
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    if (host === "canvaz.scdn.co" || host.endsWith(".scdn.co")) {
      return u;
    }
    return null;
  } catch {
    return null;
  }
}

function createSpotifyCanvasService(core, store) {
  const { app } = core;

  let bundleMeta = { ...DEFAULT_BUNDLE_META, fetchedAt: 0 };
  let bundlePromise = null;

  let session = null; // { spDc, accessToken, clientToken, clientId, expiresAt }
  let sessionPromise = null;
  let lastError = null;
  let lastCheckedAt = 0;

  const trackCache = new Map();
  const trackInFlight = new Map();

  function getConfig() {
    const saved = store.getSection(SECTION_KEY, {
      enabled: true,
      spDc: "",
      showInFullscreen: true,
      showInDrawer: true,
    });
    return {
      enabled: saved.enabled !== false,
      spDc: extractSpDc(saved.spDc || ""),
      showInFullscreen: saved.showInFullscreen !== false,
      showInDrawer: saved.showInDrawer !== false,
    };
  }

  function getPublicStatus() {
    const cfg = getConfig();
    const configured = Boolean(cfg.spDc);
    const hasLiveSession = Boolean(
      session && session.spDc === cfg.spDc && session.expiresAt > Date.now(),
    );
    return {
      enabled: cfg.enabled,
      configured,
      connected: configured && hasLiveSession && !lastError,
      showInFullscreen: cfg.showInFullscreen,
      showInDrawer: cfg.showInDrawer,
      lastError: configured ? lastError : null,
      checkedAt: lastCheckedAt || null,
    };
  }

  function clearCaches(clearSession = true) {
    trackCache.clear();
    if (clearSession) {
      session = null;
      sessionPromise = null;
      lastError = null;
    }
  }

  function setTrackCache(key, value) {
    if (trackCache.has(key)) trackCache.delete(key);
    trackCache.set(key, value);
    if (trackCache.size > MAX_TRACK_CACHE) {
      const oldest = trackCache.keys().next().value;
      if (oldest) trackCache.delete(oldest);
    }
  }

  async function getBundleMeta(forceRefresh = false) {
    if (!forceRefresh && bundleMeta.fetchedAt > 0 && Date.now() - bundleMeta.fetchedAt < BUNDLE_CACHE_MS) {
      return bundleMeta;
    }
    if (bundlePromise) return bundlePromise;

    bundlePromise = (async () => {
      try {
        const htmlRes = await fetch("https://open.spotify.com/", {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(7000),
        });
        if (!htmlRes.ok) throw new Error(`HTML ${htmlRes.status}`);
        const html = await htmlRes.text();
        const jsMatch = /https:\/\/open\.spotifycdn\.com\/cdn\/build\/web-player\/web-player\.[a-z0-9]+\.js/i.exec(
          html,
        );
        if (!jsMatch) throw new Error("Bundle web-player introuvable");
        const jsRes = await fetch(jsMatch[0], {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(10000),
        });
        if (!jsRes.ok) throw new Error(`JS ${jsRes.status}`);
        const js = await jsRes.text();

        const nextMeta = { ...bundleMeta, fetchedAt: Date.now() };
        const totpMatch = /\[\s*\{\s*secret:\s*(['"])((?:\\.|(?!\1).)+)\1\s*,\s*version:\s*(\d+)/.exec(js);
        if (totpMatch) {
          nextMeta.totpSecret = unescapeJsString(totpMatch[2]);
          nextMeta.totpVersion = Number(totpMatch[3]) || nextMeta.totpVersion;
        }
        const canvasMatch = /"canvas"\s*,\s*"query"\s*,\s*"([0-9a-f]{64})"/.exec(js);
        if (canvasMatch) nextMeta.canvasHash = canvasMatch[1];
        const searchMatch = /"searchSuggestions"\s*,\s*"query"\s*,\s*"([0-9a-f]{64})"/.exec(js);
        if (searchMatch) nextMeta.searchSuggestionsHash = searchMatch[1];

        bundleMeta = nextMeta;
      } catch {
        bundleMeta = { ...bundleMeta, fetchedAt: Date.now() - BUNDLE_CACHE_MS + 10 * 60 * 1000 };
      } finally {
        bundlePromise = null;
      }
      return bundleMeta;
    })();

    return bundlePromise;
  }

  async function requestToken(spDc, meta) {
    let serverTimeMs = Date.now();
    try {
      const stRes = await fetch("https://open.spotify.com/api/server-time", {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(5000),
      });
      if (stRes.ok) {
        const stJson = await stRes.json();
        if (Number(stJson?.serverTime) > 0) serverTimeMs = Number(stJson.serverTime) * 1000;
      }
    } catch {}

    const totp = generateTotp(meta.totpSecret, Date.now());
    const totpServer = generateTotp(meta.totpSecret, serverTimeMs);
    const url =
      `https://open.spotify.com/api/token?reason=init&productType=web-player` +
      `&totp=${encodeURIComponent(totp)}&totpServer=${encodeURIComponent(totpServer)}` +
      `&totpVer=${encodeURIComponent(String(meta.totpVersion))}`;

    const tokRes = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Referer: "https://open.spotify.com/",
        Origin: "https://open.spotify.com",
        Cookie: `sp_dc=${spDc}`,
      },
      signal: AbortSignal.timeout(7000),
    });

    const json = await tokRes.json().catch(() => null);
    return { status: tokRes.status, json };
  }

  async function fetchClientToken(clientId) {
    if (!clientId) return "";
    try {
      const res = await fetch("https://clienttoken.spotify.com/v1/clienttoken", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": UA,
        },
        body: JSON.stringify({
          client_data: {
            client_version: "1.2.60.0",
            client_id: clientId,
            js_sdk_data: {
              device_brand: "unknown",
              device_model: "unknown",
              os: "windows",
              os_version: "NT 10.0",
              device_id: crypto.randomUUID(),
              device_type: "computer",
            },
          },
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return "";
      const json = await res.json();
      return String(json?.granted_token?.token || "");
    } catch {
      return "";
    }
  }

  async function getSpotifySession(forceRefresh = false) {
    const cfg = getConfig();
    if (!cfg.spDc) {
      throw new Error("Cookie sp_dc non configuré");
    }

    if (
      !forceRefresh &&
      session &&
      session.spDc === cfg.spDc &&
      session.expiresAt - 60000 > Date.now()
    ) {
      return session;
    }

    if (sessionPromise && !forceRefresh) return sessionPromise;

    sessionPromise = (async () => {
      try {
        let meta = await getBundleMeta(false);
        let tok = await requestToken(cfg.spDc, meta);

        // If Spotify rotated the TOTP secret, scrape the live bundle once and retry
        if (tok.status === 400 || !tok.json?.accessToken) {
          meta = await getBundleMeta(true);
          tok = await requestToken(cfg.spDc, meta);
        }

        if (!tok.json?.accessToken) {
          throw new Error(
            tok.json?.error?.message || `Échec d'authentification Spotify (HTTP ${tok.status})`,
          );
        }

        if (tok.json.isAnonymous) {
          throw new Error("Cookie sp_dc expiré ou invalide");
        }

        const clientToken = await fetchClientToken(tok.json.clientId);
        const expiresAt =
          Number(tok.json.accessTokenExpirationTimestampMs) || Date.now() + 50 * 60 * 1000;

        session = {
          spDc: cfg.spDc,
          accessToken: tok.json.accessToken,
          clientToken,
          clientId: tok.json.clientId || "",
          expiresAt,
        };
        lastError = null;
        lastCheckedAt = Date.now();
        return session;
      } catch (err) {
        session = null;
        lastError = err?.message || "Connexion Spotify impossible";
        lastCheckedAt = Date.now();
        throw err;
      } finally {
        sessionPromise = null;
      }
    })();

    return sessionPromise;
  }

  async function pathfinderQuery(sess, operationName, variables, sha256Hash) {
    const headers = {
      Authorization: `Bearer ${sess.accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "app-platform": "WebPlayer",
      "User-Agent": UA,
    };
    if (sess.clientToken) headers["client-token"] = sess.clientToken;

    const res = await fetch("https://api-partner.spotify.com/pathfinder/v2/query", {
      method: "POST",
      headers,
      body: JSON.stringify({
        operationName,
        variables,
        extensions: { persistedQuery: { version: 1, sha256Hash } },
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (res.status === 401) {
      const err = new Error("TOKEN_EXPIRED");
      err.code = "TOKEN_EXPIRED";
      throw err;
    }
    if (!res.ok) return null;
    return res.json();
  }

  async function findSpotifyTrackUris(sess, { title, artist }) {
    const meta = await getBundleMeta(false);
    const cleanedTitle = cleanTrackTitleForSearch(title) || title;
    const splitArtists = splitTargetArtists(artist);
    const primaryArtist = splitArtists[0] || String(artist || "").trim();
    const query = [cleanedTitle, primaryArtist].filter(Boolean).join(" ").slice(0, 120);
    if (!query) return [];

    const scored = [];
    const targetArtistArg = artist || primaryArtist;

    const pf = await pathfinderQuery(
      sess,
      "searchSuggestions",
      { query, limit: 10, includeAudiobooks: false, includePreReleases: false },
      meta.searchSuggestionsHash,
    );

    const items = pf?.data?.searchV2?.topResultsV2?.itemsV2;
    if (Array.isArray(items)) {
      for (const entry of items) {
        const wrapper = entry?.item;
        if (wrapper?.__typename !== "TrackResponseWrapper") continue;
        const data = wrapper.data;
        const uri = data?.uri;
        if (typeof uri !== "string" || !uri.startsWith("spotify:track:")) continue;
        const candArtists = (data?.artists?.items || [])
          .map((a) => a?.profile?.name)
          .filter(Boolean);
        const s = scoreTrackCandidate(data?.name || "", candArtists, title, targetArtistArg);
        if (s >= 60) scored.push({ uri, score: s });
      }
    }

    if (scored.length === 0) {
      // Fallback to public Search API if needed
      try {
        const headers = {
          Authorization: `Bearer ${sess.accessToken}`,
          "User-Agent": UA,
          "app-platform": "WebPlayer",
        };
        if (sess.clientToken) headers["client-token"] = sess.clientToken;
        const sRes = await fetch(
          `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=5`,
          { headers, signal: AbortSignal.timeout(5000) },
        );
        if (sRes.ok) {
          const sj = await sRes.json();
          for (const tr of sj?.tracks?.items || []) {
            if (!tr?.uri?.startsWith("spotify:track:")) continue;
            const s = scoreTrackCandidate(
              tr.name || "",
              (tr.artists || []).map((a) => a.name).filter(Boolean),
              title,
              targetArtistArg,
            );
            if (s >= 60) scored.push({ uri: tr.uri, score: s });
          }
        }
      } catch {}
    }

    if (scored.length === 0) return [];
    scored.sort((a, b) => b.score - a.score);
    const minKeepScore = Math.max(60, scored[0].score - 15);
    const unique = [];
    for (const item of scored) {
      if (item.score < minKeepScore) break;
      if (!unique.includes(item.uri)) unique.push(item.uri);
      if (unique.length >= 3) break;
    }
    return unique;
  }

  async function fetchCanvasUrl(sess, trackUris) {
    if (!trackUris.length) return { canvasUrl: null, trackUri: null };
    const meta = await getBundleMeta(false);

    // 1. Pathfinder GraphQL `canvas` query per top candidate
    for (const trackUri of trackUris) {
      try {
        const res = await pathfinderQuery(sess, "canvas", { trackUri }, meta.canvasHash);
        const url = res?.data?.trackUnion?.canvas?.url;
        if (typeof url === "string" && isAllowedCanvasMediaUrl(url)) {
          return { canvasUrl: url, trackUri };
        }
      } catch (err) {
        if (err?.code === "TOKEN_EXPIRED") throw err;
      }
    }

    // 2. Binary Protobuf spclient fallback
    try {
      const headers = {
        Authorization: `Bearer ${sess.accessToken}`,
        "Content-Type": "application/x-protobuf",
        Accept: "application/protobuf",
        "User-Agent": UA,
      };
      if (sess.clientToken) headers["client-token"] = sess.clientToken;

      const cvRes = await fetch("https://spclient.wg.spotify.com/canvaz-cache/v0/canvases", {
        method: "POST",
        headers,
        body: encodeCanvazRequestProtobuf(trackUris),
        signal: AbortSignal.timeout(6000),
      });
      if (cvRes.ok) {
        const buf = await cvRes.arrayBuffer();
        const urls = extractCanvazUrlsFromProtobuf(buf);
        const valid = urls.find((u) => isAllowedCanvasMediaUrl(u));
        if (valid) {
          return { canvasUrl: valid, trackUri: trackUris[0] };
        }
      }
    } catch {}

    return { canvasUrl: null, trackUri: trackUris[0] };
  }

  async function resolveCanvasForTrack({ videoId, title, artist }) {
    const cfg = getConfig();
    if (!cfg.enabled || !cfg.spDc || !title) {
      return {
        enabled: cfg.enabled,
        configured: Boolean(cfg.spDc),
        found: false,
        canvasUrl: null,
        mediaUrl: null,
        trackUri: null,
      };
    }

    const cacheKey = videoId || `${title}::${artist}`;
    const cached = trackCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      trackCache.delete(cacheKey);
      trackCache.set(cacheKey, cached);
      return cached.value;
    }

    if (trackInFlight.has(cacheKey)) {
      return trackInFlight.get(cacheKey);
    }

    const promise = (async () => {
      let sess;
      try {
        sess = await getSpotifySession(false);
      } catch {
        return {
          enabled: cfg.enabled,
          configured: Boolean(cfg.spDc),
          found: false,
          canvasUrl: null,
          mediaUrl: null,
          trackUri: null,
        };
      }

      let uris = [];
      let found = { canvasUrl: null, trackUri: null };
      try {
        uris = await findSpotifyTrackUris(sess, { title, artist });
        found = await fetchCanvasUrl(sess, uris);
      } catch (err) {
        if (err?.code === "TOKEN_EXPIRED") {
          try {
            sess = await getSpotifySession(true);
            uris = await findSpotifyTrackUris(sess, { title, artist });
            found = await fetchCanvasUrl(sess, uris);
          } catch {}
        }
      }

      const result = {
        enabled: cfg.enabled,
        configured: true,
        found: Boolean(found.canvasUrl),
        canvasUrl: found.canvasUrl,
        mediaUrl: found.canvasUrl
          ? `/api/spotify-canvas/media?url=${encodeURIComponent(found.canvasUrl)}`
          : null,
        trackUri: found.trackUri,
      };
      const ttl = result.found ? TRACK_HIT_TTL_MS : TRACK_MISS_TTL_MS;
      setTrackCache(cacheKey, { value: result, expiresAt: Date.now() + ttl });
      return result;
    })().finally(() => {
      trackInFlight.delete(cacheKey);
    });

    trackInFlight.set(cacheKey, promise);
    return promise;
  }

  app.get("/api/spotify-canvas/status", (_req, res) => {
    res.json(getPublicStatus());
  });

  app.post("/api/spotify-canvas/config", async (req, res) => {
    try {
      const body = req.body || {};
      const current = getConfig();
      const patch = {};
      let cookieChanged = false;

      if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
      if (typeof body.showInFullscreen === "boolean") patch.showInFullscreen = body.showInFullscreen;
      if (typeof body.showInDrawer === "boolean") patch.showInDrawer = body.showInDrawer;

      if (body.clearCookie === true) {
        patch.spDc = "";
        cookieChanged = true;
      } else if (typeof body.spDc === "string" && body.spDc.trim().length > 0) {
        const cleaned = extractSpDc(body.spDc);
        if (!cleaned) {
          return res.status(400).json({ error: "Format du cookie sp_dc invalide" });
        }
        patch.spDc = cleaned;
        cookieChanged = cleaned !== current.spDc;
      }

      store.updateSection(SECTION_KEY, patch);
      if (cookieChanged || body.clearCookie) {
        clearCaches(true);
      }

      if (patch.spDc) {
        try {
          await getSpotifySession(true);
        } catch {}
      }

      res.json(getPublicStatus());
    } catch (err) {
      res.status(400).json({ error: err?.message || "Configuration Spotify Canvas invalide" });
    }
  });

  app.post("/api/spotify-canvas/test", async (_req, res) => {
    const cfg = getConfig();
    if (!cfg.spDc) {
      return res.status(400).json({ error: "Ajoutez d’abord votre cookie sp_dc Spotify" });
    }
    try {
      clearCaches(true);
      await getSpotifySession(true);
      res.json(getPublicStatus());
    } catch (err) {
      res.status(401).json({
        ...getPublicStatus(),
        error: err?.message || "Cookie sp_dc expiré ou invalide",
      });
    }
  });

  app.get("/api/spotify-canvas/track", async (req, res) => {
    try {
      const videoId = String(req.query.videoId || "").trim();
      const title = String(req.query.title || "").trim();
      const artist = String(req.query.artist || "").trim();
      const result = await resolveCanvasForTrack({ videoId, title, artist });
      res.json(result);
    } catch {
      const cfg = getConfig();
      res.json({
        enabled: cfg.enabled,
        configured: Boolean(cfg.spDc),
        found: false,
        canvasUrl: null,
        mediaUrl: null,
        trackUri: null,
      });
    }
  });

  app.get("/api/spotify-canvas/media", async (req, res) => {
    const targetUrl = isAllowedCanvasMediaUrl(req.query.url);
    if (!targetUrl) {
      return res.status(400).send("URL Spotify Canvas invalide");
    }

    try {
      const headers = { "User-Agent": UA };
      const range = req.header("range");
      if (range) headers.Range = range;

      const upstream = await fetch(targetUrl.toString(), {
        method: req.method === "HEAD" ? "HEAD" : "GET",
        headers,
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status).send("Média Spotify Canvas indisponible");
      }

      res.status(upstream.status);
      res.setHeader("Content-Type", upstream.headers.get("content-type") || "video/mp4");
      res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

      const contentLen = upstream.headers.get("content-length");
      if (contentLen) res.setHeader("Content-Length", contentLen);
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) res.setHeader("Content-Range", contentRange);

      if (req.method === "HEAD" || !upstream.body) {
        upstream.body?.cancel().catch(() => {});
        return res.end();
      }

      const reader = upstream.body.getReader();
      req.on("close", () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) res.write(value);
      }
      res.end();
    } catch {
      if (res.headersSent) res.end();
      else res.status(502).send("Erreur lors du chargement du Spotify Canvas");
    }
  });

  return { getPublicStatus, resolveCanvasForTrack, getSpotifySession, pathfinderQuery };
}

module.exports = {
  createSpotifyCanvasService,
  scoreTrackCandidate,
  splitTargetArtists,
  normalizeStr,
  cleanTrackTitleForSearch,
};
