"use strict";

const APPLE_AMP_BASE = "https://amp-api.music.apple.com/v1/catalog";
const APPLE_WEB_PLAYER_BROWSE = "https://music.apple.com/us/browse";
const APPLE_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";

const HIT_TTL_MS = 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;
const TOKEN_TTL_MARGIN_SEC = 300;
const TOKEN_RETRY_COOLDOWN_MS = 30 * 60 * 1000;

function normalizeKey(str) {
  return String(str || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function canonicalArtistName(raw) {
  let s = String(raw || "").trim();
  const suffixes = [" - topic", " - official channel", " - official", " vevo"];
  while (s) {
    const lower = s.toLowerCase();
    let cut = -1;
    for (const suf of suffixes) {
      if (lower.endsWith(suf)) {
        cut = s.length - suf.length;
        break;
      }
    }
    if (cut < 0 && lower.endsWith("vevo")) {
      const rest = s.slice(0, s.length - 4).trim();
      if (rest.length > 0) cut = s.length - 4;
    }
    if (cut >= 0) {
      s = s.slice(0, cut).trim();
    } else {
      break;
    }
  }
  return s;
}

function formatAppleArtworkUrl(artworkObj, { width = 1200, height = 0, format = "jpg", crop = "" } = {}) {
  const dict = artworkObj?.dictionary || artworkObj;
  const tpl = String(dict?.url || "").replace(/\\\//g, "/").trim();
  if (!tpl || !tpl.startsWith("https://")) return null;

  const natW = Number(dict?.width || 0);
  const natH = Number(dict?.height || 0);
  const chosenCrop =
    crop ||
    artworkObj?.cropStyle ||
    (Array.isArray(dict?.recommendedCropCodes) ? dict.recommendedCropCodes[0] : "") ||
    "sr";

  let outW = width;
  let outH = height;
  if (outH > 0 && outW <= 0) {
    outW = natW > 0 && natH > 0 ? Math.max(1, Math.round((natW * outH) / natH)) : outH;
  } else if (outW > 0 && outH <= 0) {
    outH = natW > 0 && natH > 0 ? Math.max(1, Math.round((natH * outW) / natW)) : outW;
  } else if (outW <= 0 && outH <= 0) {
    outW = natW > 0 ? Math.min(1600, natW) : 800;
    outH = natH > 0 ? Math.min(1600, natH) : 800;
  }

  return tpl
    .replace(/\{w\}/g, String(Math.max(1, Math.round(outW))))
    .replace(/\{h\}/g, String(Math.max(1, Math.round(outH))))
    .replace(/\{c\}/g, chosenCrop)
    .replace(/\{f\}/g, format);
}

function findArtistHeaderNode(root) {
  const stack = [root];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object") continue;
    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i -= 1) stack.push(cur[i]);
      continue;
    }
    if ("circleArtwork" in cur && ("artistLogo" in cur || "artwork" in cur || "wideArtwork" in cur)) {
      return cur;
    }
    for (const val of Object.values(cur)) {
      if (val && typeof val === "object") stack.push(val);
    }
  }
  return null;
}

function extractVideoLink(asset) {
  if (!asset || typeof asset !== "object") return null;
  const candidate = asset.video || asset.videoUrl || asset.hlsUrl || asset.url;
  return typeof candidate === "string" && /^https?:\/\//i.test(candidate.trim())
    ? candidate.trim()
    : null;
}

function extractEditorialVideoUrls(editorialVideo, { preferWide = false } = {}) {
  if (!editorialVideo || typeof editorialVideo !== "object") return { url: null, fallbackUrl: null };
  const wideKeys = [
    "motionArtistFullscreen16x9",
    "motionArtistWide16x9",
    "motionDetailWide",
    "motionWideVideo16x9",
  ];
  const squareKeys = [
    "motionDetailSquare",
    "motionSquareVideo1x1",
    "motionArtistSquare",
    "motionDetailRaw",
    "motionDetailTall",
    "motionTallVideo3x4",
  ];
  const orderedKeys = preferWide ? [...wideKeys, ...squareKeys] : [...squareKeys, ...wideKeys];
  const urls = [];
  for (const key of orderedKeys) {
    const link = extractVideoLink(editorialVideo[key]);
    if (link && !urls.includes(link)) urls.push(link);
  }
  if (urls.length === 0) {
    for (const val of Object.values(editorialVideo)) {
      const link = extractVideoLink(val);
      if (link && !urls.includes(link)) urls.push(link);
    }
  }
  return {
    url: urls[0] || null,
    fallbackUrl: urls[1] || null,
  };
}

function findHeaderBannerVideo(hdr) {
  if (!hdr || typeof hdr !== "object") return { url: null, fallbackUrl: null };
  const direct = extractEditorialVideoUrls(hdr.editorialVideo || hdr.motionVideo || hdr.ambientVideo, {
    preferWide: true,
  });
  if (direct.url) return direct;
  const found = [];
  const stack = [hdr];
  let steps = 0;
  while (stack.length > 0 && steps < 400) {
    steps += 1;
    const cur = stack.pop();
    if (!cur || typeof cur !== "object") continue;
    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i -= 1) stack.push(cur[i]);
      continue;
    }
    for (const [k, v] of Object.entries(cur)) {
      if (typeof v === "string" && /^https?:\/\/.+\.(?:m3u8|mp4)(?:\?|$)/i.test(v)) {
        if (!found.includes(v)) found.push(v);
      } else if (v && typeof v === "object" && k !== "circleArtwork") {
        stack.push(v);
      }
    }
  }
  return { url: found[0] || null, fallbackUrl: found[1] || null };
}

function formatFrenchReleaseDate(iso) {
  const s = String(iso || "").trim();
  if (!s) return "";
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(s);
  if (!m) return s;
  const year = Number(m[1]);
  const month = m[2] ? Number(m[2]) : 0;
  const day = m[3] ? Number(m[3]) : 0;
  if (!month) return String(year);
  const monthsFr = [
    "janvier", "février", "mars", "avril", "mai", "juin",
    "juillet", "août", "septembre", "octobre", "novembre", "décembre",
  ];
  const mLabel = monthsFr[month - 1] || "";
  if (!mLabel) return String(year);
  return day ? `${day} ${mLabel} ${year}` : `${mLabel} ${year}`;
}

const MOTION_COMPILATION_MARKERS = [
  "playlist", "set list", "essentials", "dj mix", "mixed", "apple music", "today's hits", "session",
];
const MOTION_EDITION_WORDS = [
  "deluxe", "expanded", "remastered", "remix", "version", "edit", "mix", "bonus",
];
const ARTIST_SPLIT_RE = /(?:\s*,\s*|\s*&\s*|\s+×\s+|\s+x\s+|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b)/i;

function normMatchText(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitMatchArtists(raw) {
  return String(raw || "")
    .split(ARTIST_SPLIT_RE)
    .map(normMatchText)
    .filter(Boolean);
}

function scoreAppleCatalogHit(hit, title, artist, album, albumIsSelf = false) {
  const attr = hit?.attributes;
  if (!attr) return null;
  const hitName = String(attr.name || "");
  const hitArtist = String(attr.artistName || "");
  const hitAlbum = albumIsSelf ? hitName : String(attr.albumName || "");
  const lowerName = hitName.toLowerCase();
  const lowerAlbum = hitAlbum.toLowerCase();
  if (
    MOTION_COMPILATION_MARKERS.some((m) => lowerName.includes(m) || lowerAlbum.includes(m))
  ) {
    return null;
  }

  const wanted = splitMatchArtists(artist);
  const credited = splitMatchArtists(hitArtist);
  if (wanted.length > 0 && credited.length > 0) {
    const artistOk = wanted.some((w) => credited.some((c) => c === w || c.includes(w) || w.includes(c)));
    if (!artistOk) return null;
  }

  let total = 10;
  const wantTitle = normMatchText(title);
  const gotTitle = normMatchText(hitName);
  if (wantTitle && gotTitle) {
    if (gotTitle === wantTitle) total += 15;
    else if (gotTitle.includes(wantTitle) || wantTitle.includes(gotTitle)) total += 7;
    else total -= 10;
  }
  if (album && hitAlbum) {
    const wantAlb = normMatchText(album);
    const gotAlb = normMatchText(hitAlbum);
    if (gotAlb === wantAlb) total += 20;
    else if (gotAlb.includes(wantAlb) || wantAlb.includes(gotAlb)) total += 10;
  }
  for (const word of MOTION_EDITION_WORDS) {
    const inW = String(title || "").toLowerCase().includes(word);
    const inH = lowerName.includes(word);
    if (inW && inH) total += 5;
    else if (inH) total -= 3;
  }
  return total;
}

function extractAppleArtistAssets(htmlOrObj, fallbackName = "") {
  let parsed = null;
  let html = "";
  if (typeof htmlOrObj === "string") {
    html = htmlOrObj;
    const tagIdx = html.indexOf('id="serialized-server-data"');
    if (tagIdx >= 0) {
      const start = html.indexOf(">", tagIdx);
      const end = start >= 0 ? html.indexOf("</script>", start) : -1;
      if (start >= 0 && end > start) {
        try {
          parsed = JSON.parse(html.slice(start + 1, end));
        } catch {}
      }
    }
  } else if (htmlOrObj && typeof htmlOrObj === "object") {
    parsed = htmlOrObj;
  }

  const hdr = parsed ? findArtistHeaderNode(parsed) : null;
  if (!hdr) return null;

  const avatarUrl =
    formatAppleArtworkUrl(hdr.circleArtwork, { width: 800, height: 800, format: "jpg" }) ||
    formatAppleArtworkUrl(hdr.artwork, { width: 800, height: 800, format: "jpg" }) ||
    null;

  const wideSource = hdr.wideArtwork || hdr.artwork || hdr.circleArtwork || hdr.fallbackArtwork;
  const wideDict = wideSource?.dictionary || wideSource;
  const wideNatW = Number(wideDict?.width || 0);
  const wideNatH = Number(wideDict?.height || 0);
  const bannerTargetW = 1600;
  const bannerTargetH =
    wideNatW > 0 && wideNatH > 0 ? Math.max(400, Math.round((wideNatH * bannerTargetW) / wideNatW)) : 900;

  const bannerUrl =
    formatAppleArtworkUrl(hdr.wideArtwork, {
      width: bannerTargetW,
      height: bannerTargetH,
      format: "jpg",
      crop: hdr.wideArtwork?.cropStyle === "vf" ? "vf" : "sr",
    }) ||
    formatAppleArtworkUrl(hdr.artwork, { width: 1400, height: 1400, format: "jpg" }) ||
    formatAppleArtworkUrl(hdr.circleArtwork, { width: 1200, height: 1200, format: "jpg" }) ||
    formatAppleArtworkUrl(hdr.fallbackArtwork, { width: 1200, height: 1200, format: "jpg" }) ||
    null;

  let logoUrl = null;
  let logoWidth = 0;
  let logoHeight = 0;
  if (hdr.artistLogo && hdr.artistLogo.dictionary?.url) {
    const ld = hdr.artistLogo.dictionary;
    const natW = Number(ld.width || 0);
    const natH = Number(ld.height || 0);
    if (natW > 0 && natH > 0) {
      const targetH = Math.min(260, natH);
      const calcW = Math.round((natW * targetH) / natH);
      const targetW = calcW > 1600 ? 1600 : calcW;
      const finalH = calcW > 1600 ? Math.max(1, Math.round((natH * 1600) / natW)) : targetH;
      logoUrl = formatAppleArtworkUrl(hdr.artistLogo, {
        width: targetW,
        height: finalH,
        format: "png",
        crop: hdr.artistLogo.cropStyle || "bb",
      });
      logoWidth = targetW;
      logoHeight = finalH;
    }
  }

  const rawBg = String(
    wideDict?.bgColor || hdr.circleArtwork?.dictionary?.bgColor || hdr.colorBackdropArtwork?.dictionary?.bgColor || "",
  )
    .replace(/^#/, "")
    .trim();
  const bgColor = /^[0-9a-fA-F]{6}$/.test(rawBg) ? `#${rawBg}` : null;

  let appleName = String(hdr.title || fallbackName || "").trim();
  if (!appleName && html) {
    const tMatch = /<title>([^<]+)<\/title>/i.exec(html);
    if (tMatch?.[1]) {
      appleName = tMatch[1]
        .replace(/^\u200e+/, "")
        .replace(/\s*-\s*Apple Music\s*$/i, "")
        .trim();
    }
  }

  const bannerVideo = findHeaderBannerVideo(hdr);

  return {
    appleArtistName: appleName || fallbackName || "",
    avatarUrl,
    bannerUrl,
    bannerVideoUrl: bannerVideo.url,
    bannerVideoFallbackUrl: bannerVideo.fallbackUrl,
    logoUrl,
    logoWidth,
    logoHeight,
    bgColor,
  };
}

function pickBestArtistHit(candidates, targetName) {
  const want = normalizeKey(canonicalArtistName(targetName));
  if (!want || !Array.isArray(candidates)) return null;

  let best = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const item = candidates[i];
    const name = String(item?.name || item?.attributes?.name || item?.artistName || "").trim();
    const id = String(item?.id || item?.artistId || "").trim();
    if (!name || !id) continue;
    const got = normalizeKey(name);
    if (!got) continue;

    let score = 0;
    if (got === want) score = 2;
    else if (got.includes(want) || want.includes(got)) score = 1;
    if (score === 0) continue;

    if (!best || score > best.score) {
      best = {
        score,
        id,
        name,
        url: item?.artistLinkUrl || `https://music.apple.com/us/artist/-/${encodeURIComponent(id)}`,
      };
      if (score === 2 && i === 0) break;
    }
  }
  return best;
}

function createAppleArtistService(core) {
  const { app } = core;

  let tokenState = null; // { jwt, exp }
  let tokenPromise = null;
  let tokenRetryAfter = 0;
  const rejectedTokens = new Set();

  const cache = new Map();
  const inFlight = new Map();
  const motionCache = new Map();
  const motionInFlight = new Map();
  const releaseDateCache = new Map();
  const creditsCache = new Map();

  function setBounded(map, key, value, ttlMs, max = MAX_CACHE_ENTRIES) {
    if (map.has(key)) map.delete(key);
    map.set(key, { value, expiresAt: Date.now() + ttlMs });
    if (map.size > max) {
      const oldest = map.keys().next().value;
      if (oldest) map.delete(oldest);
    }
  }

  function getBounded(map, key) {
    const entry = map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      map.delete(key);
      return undefined;
    }
    map.delete(key);
    map.set(key, entry);
    return entry.value;
  }

  async function ampFetchJson(pathWithQuery, timeoutMs = 5000) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const jwt = await getWebPlayerToken();
      if (!jwt) return null;
      try {
        const res = await fetch(`${APPLE_AMP_BASE}${pathWithQuery}`, {
          headers: {
            Authorization: `Bearer ${jwt}`,
            Origin: "https://music.apple.com",
            Referer: "https://music.apple.com/",
            "User-Agent": APPLE_UA,
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (res.status === 401) {
          rejectedTokens.add(jwt);
          tokenState = null;
          continue;
        }
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    }
    return null;
  }

  async function fetchArtistEditorialVideo(appleArtistId) {
    if (!appleArtistId) return { url: null, fallbackUrl: null };
    const data = await ampFetchJson(
      `/us/artists/${encodeURIComponent(appleArtistId)}?extend=editorialVideo`,
      4500,
    );
    const ev = data?.data?.[0]?.attributes?.editorialVideo;
    return extractEditorialVideoUrls(ev, { preferWide: true });
  }

  function setCache(key, value, ttlMs) {
    setBounded(cache, key, value, ttlMs, MAX_CACHE_ENTRIES);
  }

  function decodeJwtPayload(jwt) {
    try {
      const parts = String(jwt || "").split(".");
      if (parts.length !== 3) return null;
      const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      return { header, payload };
    } catch {
      return null;
    }
  }

  async function getWebPlayerToken() {
    const nowSec = Math.floor(Date.now() / 1000);
    if (tokenState && nowSec < tokenState.exp - TOKEN_TTL_MARGIN_SEC) {
      return tokenState.jwt;
    }
    if (Date.now() < tokenRetryAfter) return null;
    if (tokenPromise) return tokenPromise;

    tokenPromise = (async () => {
      try {
        const res = await fetch(APPLE_WEB_PLAYER_BROWSE, {
          headers: { "User-Agent": APPLE_UA },
          signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const html = await res.text();
        const scripts = [...html.matchAll(/\/assets\/index[^"'<>\s]+\.js/g)].map((m) => m[0]);
        for (const sp of [...new Set(scripts)].slice(0, 4)) {
          try {
            const jsRes = await fetch(`https://music.apple.com${sp}`, {
              headers: { "User-Agent": APPLE_UA },
              signal: AbortSignal.timeout(7000),
            });
            if (!jsRes.ok) continue;
            const js = await jsRes.text();
            const matches = js.match(/ey[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || [];
            let best = null;
            for (const cand of matches) {
              if (cand.length < 60 || rejectedTokens.has(cand)) continue;
              const decoded = decodeJwtPayload(cand);
              const exp = Number(decoded?.payload?.exp || 0);
              if (exp <= nowSec) continue;
              const isWebPlay =
                decoded?.header?.kid === "WebPlayKid" ||
                String(decoded?.payload?.iss || "").includes("AMPWebPlay");
              if (!best || (isWebPlay && !best.isWebPlay)) {
                best = { jwt: cand, exp, isWebPlay };
              }
              if (isWebPlay) break;
            }
            if (best) {
              tokenState = { jwt: best.jwt, exp: best.exp };
              return best.jwt;
            }
          } catch {}
        }
      } catch {}
      tokenRetryAfter = Date.now() + TOKEN_RETRY_COOLDOWN_MS;
      return null;
    })().finally(() => {
      tokenPromise = null;
    });

    return tokenPromise;
  }

  async function searchAppleArtist(cleanName) {
    // 1. Primary: Apple Music Amp API (identical artist ranking & clean hits as Apple Music Web)
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const jwt = await getWebPlayerToken();
      if (!jwt) break;
      try {
        const res = await fetch(
          `${APPLE_AMP_BASE}/us/search?term=${encodeURIComponent(cleanName)}&types=artists&limit=8`,
          {
            headers: {
              Authorization: `Bearer ${jwt}`,
              Origin: "https://music.apple.com",
              Referer: "https://music.apple.com/",
              "User-Agent": APPLE_UA,
            },
            signal: AbortSignal.timeout(5000),
          },
        );
        if (res.status === 401) {
          rejectedTokens.add(jwt);
          tokenState = null;
          continue;
        }
        if (!res.ok) break;
        const data = await res.json();
        const hits = data?.results?.artists?.data || [];
        const picked = pickBestArtistHit(hits, cleanName);
        if (picked) return picked;
        break;
      } catch {
        break;
      }
    }

    // 2. Fallback: Public iTunes Search API (US, then FR)
    for (const country of ["US", "FR"]) {
      try {
        const res = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(cleanName)}&entity=musicArtist&country=${country}&limit=6`,
          {
            headers: { "User-Agent": APPLE_UA },
            signal: AbortSignal.timeout(4500),
          },
        );
        if (!res.ok) continue;
        const data = await res.json();
        const picked = pickBestArtistHit(data?.results || [], cleanName);
        if (picked) return picked;
      } catch {}
    }
    return null;
  }

  async function resolveAppleArtist(rawName) {
    const cleanName = canonicalArtistName(rawName);
    const normKey = normalizeKey(cleanName);
    if (!cleanName || !normKey) {
      return { found: false, artistName: rawName || "" };
    }

    const cached = cache.get(normKey);
    if (cached && cached.expiresAt > Date.now()) {
      cache.delete(normKey);
      cache.set(normKey, cached);
      return cached.value;
    }

    if (inFlight.has(normKey)) {
      return inFlight.get(normKey);
    }

    const promise = (async () => {
      try {
        const hit = await searchAppleArtist(cleanName);
        if (!hit) {
          const miss = { found: false, artistName: cleanName };
          setCache(normKey, miss, MISS_TTL_MS);
          return miss;
        }

        const pageUrl = `https://music.apple.com/us/artist/-/${encodeURIComponent(hit.id)}`;
        const pageRes = await fetch(pageUrl, {
          headers: { "User-Agent": APPLE_UA },
          signal: AbortSignal.timeout(7000),
        });
        if (!pageRes.ok) {
          const partial = { found: false, artistName: hit.name, appleArtistId: hit.id };
          setCache(normKey, partial, MISS_TTL_MS);
          return partial;
        }

        const html = await pageRes.text();
        const assets = extractAppleArtistAssets(html, hit.name);
        if (!assets || (!assets.avatarUrl && !assets.bannerUrl && !assets.logoUrl)) {
          const miss = { found: false, artistName: hit.name, appleArtistId: hit.id };
          setCache(normKey, miss, MISS_TTL_MS);
          return miss;
        }

        let bannerVideoUrl = assets.bannerVideoUrl || null;
        let bannerVideoFallbackUrl = assets.bannerVideoFallbackUrl || null;
        if (!bannerVideoUrl) {
          const ampVideo = await fetchArtistEditorialVideo(hit.id);
          bannerVideoUrl = ampVideo.url;
          bannerVideoFallbackUrl = ampVideo.fallbackUrl;
        }

        const result = {
          found: true,
          artistName: assets.appleArtistName || hit.name,
          appleArtistId: hit.id,
          appleArtistUrl: pageUrl,
          avatarUrl: assets.avatarUrl,
          bannerUrl: assets.bannerUrl,
          bannerVideoUrl,
          bannerVideoFallbackUrl,
          logoUrl: assets.logoUrl,
          logoWidth: assets.logoWidth,
          logoHeight: assets.logoHeight,
          bgColor: assets.bgColor,
        };
        setCache(normKey, result, HIT_TTL_MS);
        return result;
      } catch {
        const errRes = { found: false, artistName: cleanName };
        setCache(normKey, errRes, 5 * 60 * 1000);
        return errRes;
      }
    })().finally(() => {
      inFlight.delete(normKey);
    });

    inFlight.set(normKey, promise);
    return promise;
  }

  app.get("/api/apple-artist", async (req, res) => {
    try {
      const name = String(req.query.name || "").trim();
      if (!name) {
        return res.json({ found: false, artistName: "" });
      }
      const data = await resolveAppleArtist(name);
      return res.json(data);
    } catch {
      return res.json({ found: false, artistName: String(req.query.name || "") });
    }
  });

  async function resolveAppleMotion({ title = "", artist = "", album = "" }) {
    const cleanArtist = canonicalArtistName(artist);
    const cleanTitle = String(title || "").trim();
    const cleanAlbum = String(album || "").trim();
    const key = `${normalizeKey(cleanArtist)}|${normalizeKey(cleanAlbum || cleanTitle)}`;
    if (!key || key === "|") return { found: false };

    const cached = getBounded(motionCache, key);
    if (cached !== undefined) return cached;
    if (motionInFlight.has(key)) return motionInFlight.get(key);

    const promise = (async () => {
      try {
        const query = [cleanAlbum || cleanTitle, cleanArtist].filter(Boolean).join(" ").trim();
        const searchData = await ampFetchJson(
          `/us/search?term=${encodeURIComponent(query)}&types=albums,songs&limit=6&extend=editorialVideo`,
          5000,
        );
        const albums = searchData?.results?.albums?.data || [];
        const songs = searchData?.results?.songs?.data || [];

        const rankedAlbums = albums
          .map((hit) => ({
            hit,
            score: scoreAppleCatalogHit(hit, cleanAlbum || cleanTitle, cleanArtist, cleanAlbum || cleanTitle, true),
          }))
          .filter((r) => r.score !== null && r.score >= 12)
          .sort((a, b) => b.score - a.score);

        for (const { hit } of rankedAlbums) {
          const motion = extractEditorialVideoUrls(hit?.attributes?.editorialVideo, { preferWide: false });
          if (motion.url) {
            const out = {
              found: true,
              url: motion.url,
              fallbackUrl: motion.fallbackUrl,
              releaseDate: hit?.attributes?.releaseDate || null,
              recordLabel: hit?.attributes?.recordLabel || null,
            };
            setBounded(motionCache, key, out, HIT_TTL_MS);
            return out;
          }
        }

        const rankedSongs = songs
          .map((hit) => ({
            hit,
            score: scoreAppleCatalogHit(hit, cleanTitle || cleanAlbum, cleanArtist, cleanAlbum || null, false),
          }))
          .filter((r) => r.score !== null && r.score >= 12)
          .sort((a, b) => b.score - a.score);

        const bestSong = rankedSongs[0]?.hit;
        if (bestSong) {
          const relatedAlbumId =
            bestSong?.relationships?.albums?.data?.[0]?.id ||
            String(bestSong?.attributes?.url || "")
              .split("/album/")[1]
              ?.split("?")[0]
              ?.split("/")
              .pop() ||
            "";
          if (relatedAlbumId && !relatedAlbumId.startsWith("pl.")) {
            const albumData = await ampFetchJson(
              `/us/albums/${encodeURIComponent(relatedAlbumId)}?extend=editorialVideo`,
              4500,
            );
            const albumObj = albumData?.data?.[0];
            const motion = extractEditorialVideoUrls(albumObj?.attributes?.editorialVideo, {
              preferWide: false,
            });
            if (motion.url) {
              const out = {
                found: true,
                url: motion.url,
                fallbackUrl: motion.fallbackUrl,
                releaseDate: albumObj?.attributes?.releaseDate || bestSong?.attributes?.releaseDate || null,
                recordLabel: albumObj?.attributes?.recordLabel || null,
              };
              setBounded(motionCache, key, out, HIT_TTL_MS);
              return out;
            }
          }
        }

        const miss = { found: false };
        setBounded(motionCache, key, miss, MISS_TTL_MS);
        return miss;
      } catch {
        const miss = { found: false };
        setBounded(motionCache, key, miss, 5 * 60 * 1000);
        return miss;
      }
    })().finally(() => {
      motionInFlight.delete(key);
    });

    motionInFlight.set(key, promise);
    return promise;
  }

  app.get("/api/apple-motion", async (req, res) => {
    try {
      const data = await resolveAppleMotion({
        title: String(req.query.title || ""),
        artist: String(req.query.artist || ""),
        album: String(req.query.album || ""),
      });
      return res.json(data);
    } catch {
      return res.json({ found: false });
    }
  });

  app.post("/api/apple-artists/avatars", async (req, res) => {
    try {
      const rawList = Array.isArray(req.body?.artists) ? req.body.artists : [];
      const items = rawList
        .map((a) => ({
          id: String(a?.id || "").trim(),
          name: String(a?.name || "").trim(),
        }))
        .filter((a) => a.id && a.name)
        .slice(0, 24);
      if (items.length === 0) return res.json({ avatars: {} });

      const avatars = {};
      let cursor = 0;
      const worker = async () => {
        while (cursor < items.length) {
          const item = items[cursor++];
          try {
            const info = await resolveAppleArtist(item.name);
            const url = info?.found ? info.avatarUrl || info.bannerUrl || "" : "";
            if (url) avatars[item.id] = url;
          } catch {}
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, items.length) }, () => worker()));
      return res.json({ avatars });
    } catch {
      return res.json({ avatars: {} });
    }
  });

  app.get("/api/release-date", async (req, res) => {
    try {
      const album = String(req.query.album || req.query.title || "").trim();
      const artist = canonicalArtistName(String(req.query.artist || "").trim());
      if (!album) return res.json({ found: false });

      const key = `${normalizeKey(artist)}|${normalizeKey(album)}`;
      const cached = getBounded(releaseDateCache, key);
      if (cached !== undefined) return res.json(cached);

      const query = [album, artist].filter(Boolean).join(" ").trim();
      let isoDate = null;
      let recordLabel = null;

      const ampData = await ampFetchJson(
        `/us/search?term=${encodeURIComponent(query)}&types=albums,songs&limit=6`,
        4500,
      );
      const ampAlbums = ampData?.results?.albums?.data || [];
      const bestAmpAlbum = ampAlbums
        .map((hit) => ({ hit, score: scoreAppleCatalogHit(hit, album, artist, album, true) }))
        .filter((r) => r.score !== null && r.score >= 10)
        .sort((a, b) => b.score - a.score)[0]?.hit;
      if (bestAmpAlbum?.attributes?.releaseDate) {
        isoDate = String(bestAmpAlbum.attributes.releaseDate).slice(0, 10);
        recordLabel = bestAmpAlbum.attributes.recordLabel || null;
      } else {
        const ampSongs = ampData?.results?.songs?.data || [];
        const bestAmpSong = ampSongs
          .map((hit) => ({ hit, score: scoreAppleCatalogHit(hit, album, artist, album, false) }))
          .filter((r) => r.score !== null && r.score >= 10)
          .sort((a, b) => b.score - a.score)[0]?.hit;
        if (bestAmpSong?.attributes?.releaseDate) {
          isoDate = String(bestAmpSong.attributes.releaseDate).slice(0, 10);
        }
      }

      if (!isoDate) {
        try {
          const itRes = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=album&country=FR&limit=6`,
            { headers: { "User-Agent": APPLE_UA }, signal: AbortSignal.timeout(4000) },
          );
          if (itRes.ok) {
            const itData = await itRes.json();
            const wantAlbum = normMatchText(album);
            const wantArtist = normMatchText(artist);
            const match = (itData?.results || []).find((r) => {
              const gotA = normMatchText(r.collectionName || "");
              const gotAr = normMatchText(r.artistName || "");
              const aOk = !wantAlbum || gotA === wantAlbum || gotA.includes(wantAlbum) || wantAlbum.includes(gotA);
              const arOk = !wantArtist || gotAr.includes(wantArtist) || wantArtist.includes(gotAr);
              return aOk && arOk && r.releaseDate;
            });
            if (match?.releaseDate) {
              isoDate = String(match.releaseDate).slice(0, 10);
              recordLabel = match.copyright || null;
            }
          }
        } catch {}
      }

      const out = isoDate
        ? {
            found: true,
            isoDate,
            formattedDate: formatFrenchReleaseDate(isoDate),
            year: isoDate.slice(0, 4),
            recordLabel,
          }
        : { found: false };
      setBounded(releaseDateCache, key, out, isoDate ? HIT_TTL_MS : MISS_TTL_MS, 300);
      return res.json(out);
    } catch {
      return res.json({ found: false });
    }
  });

  app.get("/api/track-credits", async (req, res) => {
    try {
      const title = String(req.query.title || "").trim();
      const artist = canonicalArtistName(String(req.query.artist || "").trim());
      const album = String(req.query.album || "").trim();
      if (!title) return res.json({ found: false });

      const key = `${normalizeKey(artist)}|${normalizeKey(title)}|${normalizeKey(album)}`;
      const cached = getBounded(creditsCache, key);
      if (cached !== undefined) return res.json(cached);

      const query = [title, artist].filter(Boolean).join(" ").trim();
      let result = null;

      const ampData = await ampFetchJson(
        `/us/search?term=${encodeURIComponent(query)}&types=songs&limit=6&include=albums,artists`,
        5000,
      );
      const songs = ampData?.results?.songs?.data || [];
      const bestSong = songs
        .map((hit) => ({ hit, score: scoreAppleCatalogHit(hit, title, artist, album || null, false) }))
        .filter((r) => r.score !== null && r.score >= 10)
        .sort((a, b) => b.score - a.score)[0]?.hit;

      if (bestSong?.attributes) {
        const a = bestSong.attributes;
        let label = null;
        let copyright = null;
        const relatedAlbumId = bestSong?.relationships?.albums?.data?.[0]?.id;
        if (relatedAlbumId && !relatedAlbumId.startsWith("pl.")) {
          const albData = await ampFetchJson(`/us/albums/${encodeURIComponent(relatedAlbumId)}`, 3500);
          const albAttr = albData?.data?.[0]?.attributes;
          if (albAttr) {
            label = albAttr.recordLabel || null;
            copyright = albAttr.copyright || null;
          }
        }
        const composers = String(a.composerName || "")
          .split(/\s*[,&\/]\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        const isoDate = a.releaseDate ? String(a.releaseDate).slice(0, 10) : null;
        result = {
          found: true,
          title: a.name || title,
          artists: String(a.artistName || artist)
            .split(/\s*[,&]\s*/)
            .map((s) => s.trim())
            .filter(Boolean),
          composers,
          album: a.albumName || album || "",
          label,
          copyright,
          releaseDate: isoDate,
          formattedReleaseDate: isoDate ? formatFrenchReleaseDate(isoDate) : "",
          isrc: a.isrc || null,
          genres: Array.isArray(a.genreNames) ? a.genreNames.filter((g) => g !== "Music") : [],
          trackNumber: a.trackNumber || null,
          discNumber: a.discNumber || null,
          source: "Apple Music",
        };
      }

      if (!result) {
        try {
          const itRes = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&country=FR&limit=6`,
            { headers: { "User-Agent": APPLE_UA }, signal: AbortSignal.timeout(4000) },
          );
          if (itRes.ok) {
            const itData = await itRes.json();
            const wantTitle = normMatchText(title);
            const wantArtist = normMatchText(artist);
            const match = (itData?.results || []).find((r) => {
              const gt = normMatchText(r.trackName || "");
              const ga = normMatchText(r.artistName || "");
              return (
                (gt === wantTitle || gt.includes(wantTitle) || wantTitle.includes(gt)) &&
                (!wantArtist || ga.includes(wantArtist) || wantArtist.includes(ga))
              );
            });
            if (match) {
              const isoDate = match.releaseDate ? String(match.releaseDate).slice(0, 10) : null;
              result = {
                found: true,
                title: match.trackName || title,
                artists: [match.artistName || artist].filter(Boolean),
                composers: [],
                album: match.collectionName || album || "",
                label: null,
                copyright: null,
                releaseDate: isoDate,
                formattedReleaseDate: isoDate ? formatFrenchReleaseDate(isoDate) : "",
                isrc: null,
                genres: match.primaryGenreName ? [match.primaryGenreName] : [],
                trackNumber: match.trackNumber || null,
                discNumber: match.discNumber || null,
                source: "iTunes",
              };
            }
          }
        } catch {}
      }

      const out = result || {
        found: false,
        title,
        artists: artist ? [artist] : [],
        composers: [],
        album,
        label: null,
        copyright: null,
        releaseDate: null,
        formattedReleaseDate: "",
        isrc: null,
        genres: [],
        source: "Local",
      };
      setBounded(creditsCache, key, out, out.found ? HIT_TTL_MS : MISS_TTL_MS, 250);
      return res.json(out);
    } catch {
      return res.json({ found: false });
    }
  });

  return { resolveAppleArtist, resolveAppleMotion };
}

module.exports = {
  createAppleArtistService,
  canonicalArtistName,
  formatAppleArtworkUrl,
  extractAppleArtistAssets,
  pickBestArtistHit,
};
