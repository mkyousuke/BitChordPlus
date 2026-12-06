"use strict";

const fs = require("node:fs");
const { Transform } = require("node:stream");
const { patchFragmentedMp4Header, applyHeaderOverlay } = require("./mp4-fmp4-fix.js");
const { createYtCipherSolver } = require("./yt-cipher.js");

const VALID_ID = /^[A-Za-z0-9_-]{6,20}$/;
const CACHE_TTL_MS = 45 * 60 * 1000;
const MAX_CACHE_ENTRIES = 80;
const YTM_VIDEOS_SEARCH_PARAMS = "EgWKAQIQAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D";
const QUALITY_HEIGHT_ORDER = [
  { label: "1080p", height: 1080 },
  { label: "720p", height: 720 },
  { label: "480p", height: 480 },
  { label: "360p", height: 360 },
  { label: "240p", height: 240 },
  { label: "144p", height: 144 },
];

function stripAccentsLower(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function normalizeBaseSongTitle(rawTitle, rawArtist = "") {
  let s = stripAccentsLower(rawTitle);
  const artistTokens = stripAccentsLower(rawArtist)
    .split(/[,&•/]/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 2);
  for (const art of artistTokens) {
    const escaped = art.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    s = s.replace(new RegExp(`^${escaped}\\s*[-–—:]\\s*`, "i"), "");
  }
  s = s
    .replace(/[\[(][^\])]*(?:clip|official|officiel|video|visualizer|audio|lyrics|paroles|feat|ft\.|remix|version|hd|4k)[^\])]*[\])]/gi, " ")
    .replace(/\b(?:clip\s+officiel|official\s+music\s+video|official\s+video|official\s+visualizer|video\s+officielle)\b/gi, " ")
    .replace(/\s*[\[(](?:feat|ft\.|featuring|avec)[^\])]*[\])]/gi, " ")
    .replace(/\s+(?:feat\.?|ft\.?|featuring|avec)\s+.+$/i, " ")
    .replace(/[^a-z0-9]+/g, "");
  return s;
}

function qualityLabelFromFormat(fmt) {
  const raw = String(fmt?.qualityLabel || "").toLowerCase();
  for (const q of QUALITY_HEIGHT_ORDER) {
    if (raw.startsWith(q.label)) return q.label;
  }
  const h = Number(fmt?.height || 0);
  if (h >= 960) return "1080p";
  if (h >= 640) return "720p";
  if (h >= 420) return "480p";
  if (h >= 300) return "360p";
  if (h >= 200) return "240p";
  if (h > 0) return "144p";
  return null;
}

function scoreVideoFormat(fmt) {
  const mime = String(fmt?.mimeType || "").toLowerCase();
  let score = 0;
  if (mime.includes("video/mp4") && mime.includes("avc1")) score += 300;
  else if (mime.includes("av01") || mime.includes("av1")) score -= 220;
  else if (mime.includes("video/webm")) score += 160;
  else if (mime.includes("video/mp4")) score += 120;
  score += Math.min(80, Math.round(Number(fmt?.bitrate || 0) / 100000));
  return score;
}

const CLIENT_PROFILES = [
  {
    name: "VISIONOS",
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
      "X-YouTube-Client-Name": "101",
      "X-YouTube-Client-Version": "1.02",
    },
    client: {
      clientName: "VISIONOS",
      clientVersion: "1.02",
      deviceMake: "Apple",
      deviceModel: "RealityDevice17,1",
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
      osName: "visionOS",
      osVersion: "26.5.23O471",
      hl: "en",
      gl: "US",
    },
  },
  {
    name: "ANDROID_VR",
    headers: {
      "User-Agent":
        "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
      "X-YouTube-Client-Name": "28",
      "X-YouTube-Client-Version": "1.65.10",
    },
    client: {
      clientName: "ANDROID_VR",
      clientVersion: "1.65.10",
      deviceMake: "Oculus",
      deviceModel: "Quest 3",
      androidSdkVersion: 32,
      osName: "Android",
      osVersion: "12L",
      hl: "en",
      gl: "US",
    },
  },
  {
    name: "IOS",
    headers: {
      "User-Agent":
        "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
      "X-YouTube-Client-Name": "5",
      "X-YouTube-Client-Version": "21.26.4",
    },
    client: {
      clientName: "IOS",
      clientVersion: "21.26.4",
      deviceMake: "Apple",
      deviceModel: "iPhone16,2",
      osName: "iPhone",
      osVersion: "18.3.2.22D82",
      hl: "en",
      gl: "US",
    },
  },
];

function buildUpstreamMediaHeaders(profile) {
  const ua = profile?.headers?.["User-Agent"] || profile?.client?.userAgent || "";
  const out = {};
  if (ua) out["User-Agent"] = ua;
  if (profile?.originUrl) {
    out.Origin = profile.originUrl;
    out.Referer = `${profile.originUrl}/`;
  }
  return out;
}

function codecLabelFromFormat(fmt) {
  const mime = String(fmt?.mimeType || "").toLowerCase();
  if (mime.includes("opus") || fmt.itag === 251 || fmt.itag === 250 || fmt.itag === 249) {
    return {
      mime: 'audio/webm; codecs="opus"',
      streamMime: "audio/webm",
      codec: "Opus",
    };
  }
  return {
    mime: 'audio/mp4; codecs="mp4a.40.2"',
    streamMime: "audio/mp4",
    codec: "AAC",
  };
}

function pickBestAudioFormat(formats, preferredItags) {
  if (!Array.isArray(formats)) return null;
  const directAudio = formats.filter(
    (f) =>
      f &&
      typeof f.url === "string" &&
      f.url.startsWith("http") &&
      String(f.mimeType || "").toLowerCase().startsWith("audio/"),
  );
  if (directAudio.length === 0) return null;

  const order =
    preferredItags[0] === 140
      ? [141, ...preferredItags, 250, 249]
      : [...preferredItags, 250, 249, 141];
  for (const itag of order) {
    const found = directAudio.find((f) => f.itag === itag);
    if (found) return found;
  }

  // Fallback to highest bitrate direct audio
  directAudio.sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0));
  return directAudio[0];
}

function parseRangeHeader(rangeHeader, fileSize) {
  if (!rangeHeader || !fileSize) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(String(rangeHeader).trim());
  if (!match) return null;
  let start = match[1] ? Number.parseInt(match[1], 10) : 0;
  let end = match[2] ? Number.parseInt(match[2], 10) : fileSize - 1;
  if (!match[1] && match[2]) {
    const suffix = Number.parseInt(match[2], 10);
    start = Math.max(0, fileSize - suffix);
    end = fileSize - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= fileSize) {
    return null;
  }
  end = Math.min(end, fileSize - 1);
  if (end < start) return null;
  return { start, end };
}

function createStreamEngine(core, offlineService) {
  const { app, getVisitor, getPreferredItags } = core;
  const cipherSolver = createYtCipherSolver(core.getAppDataDir);
  const streamCache = new Map();
  const inFlight = new Map();
  let lastKnownAuth = null;

  function resolveEffectiveAuth(req) {
    const direct = typeof core.getAuthContext === "function" ? core.getAuthContext(req) : null;
    if (direct?.cookie) {
      lastKnownAuth = direct;
      return direct;
    }
    return lastKnownAuth;
  }

  function setCache(cacheKey, entry) {
    if (streamCache.has(cacheKey)) streamCache.delete(cacheKey);
    streamCache.set(cacheKey, entry);
    if (streamCache.size > MAX_CACHE_ENTRIES) {
      const oldest = streamCache.keys().next().value;
      if (oldest) streamCache.delete(oldest);
    }
  }

  function invalidateCache(videoId) {
    for (const key of Array.from(streamCache.keys())) {
      if (key.startsWith(`${videoId}:`)) streamCache.delete(key);
    }
  }

  function parseStartOffset(reqRangeHeader, upstreamStatus, contentRangeHeader) {
    const crMatch = /bytes\s+(\d+)-/i.exec(String(contentRangeHeader || ""));
    if (crMatch) return Number.parseInt(crMatch[1], 10);
    if (upstreamStatus === 200) return 0;
    const reqMatch = /^bytes=(\d*)-/i.exec(String(reqRangeHeader || "").trim());
    if (reqMatch && reqMatch[1]) return Number.parseInt(reqMatch[1], 10);
    return 0;
  }

  async function ensurePatchedMp4Header(resolved) {
    if (
      !resolved ||
      (resolved.streamMime !== "audio/mp4" && resolved.streamMime !== "video/mp4")
    ) {
      return null;
    }
    if (resolved.patchedHeader !== undefined) return resolved.patchedHeader;
    if (!resolved._headerPatchPromise) {
      resolved._headerPatchPromise = (async () => {
        try {
          const headRes = await fetch(resolved.url, {
            headers: {
              ...(resolved.upstreamHeaders || {}),
              Range: "bytes=0-8191",
            },
            signal: AbortSignal.timeout(6000),
          });
          if (!headRes.ok && headRes.status !== 206) {
            try {
              headRes.body?.cancel().catch(() => {});
            } catch {}
            return null;
          }
          const buf = Buffer.from(await headRes.arrayBuffer());
          const result = patchFragmentedMp4Header(buf);
          resolved.patchedHeader = result.patched ? result.headerBytes : null;
          return resolved.patchedHeader;
        } catch {
          return null;
        } finally {
          resolved._headerPatchPromise = null;
        }
      })();
    }
    return resolved._headerPatchPromise;
  }

  function readOfflinePatchedHeader(offlineEntry) {
    if (!offlineEntry || !String(offlineEntry.mime || "").toLowerCase().includes("mp4")) {
      return null;
    }
    let fd = null;
    try {
      const readLen = Math.min(8192, Number(offlineEntry.sizeBytes || 0));
      if (readLen < 24) return null;
      const head = Buffer.alloc(readLen);
      fd = fs.openSync(offlineEntry.filePath, "r");
      const bytesRead = fs.readSync(fd, head, 0, readLen, 0);
      if (bytesRead < 24) return null;
      const res = patchFragmentedMp4Header(head.subarray(0, bytesRead));
      return res.patched ? res.headerBytes : null;
    } catch {
      return null;
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {}
      }
    }
  }

  async function fetchWebRemixPlayerJson(videoId, meta, auth = null) {
    const origin = cipherSolver.YTM_ORIGIN;
    const headers = {
      "Content-Type": "application/json",
      "User-Agent": cipherSolver.WEB_USER_AGENT,
      Origin: origin,
      "X-Origin": origin,
      Referer: `${origin}/`,
      "X-YouTube-Client-Name": "67",
      "X-YouTube-Client-Version": meta.clientVersion,
      ...(meta.visitorData ? { "X-Goog-Visitor-Id": meta.visitorData } : {}),
      Cookie: auth?.cookie || "SOCS=CAISAiAD",
    };

    if (auth?.cookie) {
      if (typeof core.buildSapisidHeaders === "function") {
        Object.assign(headers, core.buildSapisidHeaders(auth.cookie, origin));
      }
      if (auth.pageId) headers["X-Goog-PageId"] = auth.pageId;
      if (auth.authUser) headers["X-Goog-AuthUser"] = auth.authUser;
    }

    const body = {
      context: {
        client: {
          clientName: "WEB_REMIX",
          clientVersion: meta.clientVersion,
          platform: "DESKTOP",
          originalUrl: origin,
          hl: "en",
          gl: "US",
          ...(meta.visitorData ? { visitorData: meta.visitorData } : {}),
        },
        request: { useSsl: true },
        user: {
          lockedSafetyMode: false,
          ...(auth?.cookie && auth?.pageId ? { onBehalfOfUser: auth.pageId } : {}),
        },
      },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
      ...(meta.sts
        ? {
            playbackContext: {
              contentPlaybackContext: {
                html5Preference: "HTML5_PREF_WANTS",
                signatureTimestamp: meta.sts,
              },
            },
          }
        : {}),
    };

    const res = await fetch(`${origin}/youtubei/v1/player?prettyPrint=false`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    return await res.json();
  }

  async function extractWebRemixAudio(videoId, preferred, auth = null, forceRefresh = false) {
    try {
      const meta = await cipherSolver.ensurePlayerMeta(forceRefresh);
      const json = await fetchWebRemixPlayerJson(videoId, meta, auth);
      if (json?.playabilityStatus?.status !== "OK") return null;

      const rawAdaptive = Array.isArray(json?.streamingData?.adaptiveFormats)
        ? json.streamingData.adaptiveFormats
        : [];
      const audioCandidates = rawAdaptive.filter((f) =>
        String(f?.mimeType || "").toLowerCase().startsWith("audio/"),
      );
      if (audioCandidates.length === 0) return null;

      const deciphered = await cipherSolver.decipherFormats(audioCandidates, forceRefresh);
      const fmt = pickBestAudioFormat(deciphered, preferred);
      if (!fmt) return null;

      const { mime, streamMime, codec } = codecLabelFromFormat(fmt);
      return {
        videoId,
        url: fmt.url,
        mime,
        streamMime,
        codec,
        bitrate: Number(fmt.bitrate || 0) || null,
        itag: fmt.itag,
        contentLength: fmt.contentLength || null,
        durationMs: Number(fmt.approxDurationMs || 0) || undefined,
        loudnessDb: typeof fmt.loudnessDb === "number" ? fmt.loudnessDb : null,
        clientUsed: auth?.cookie ? "WEB_REMIX_AUTH" : "WEB_REMIX",
        upstreamHeaders: {
          "User-Agent": cipherSolver.WEB_USER_AGENT,
          Origin: cipherSolver.YTM_ORIGIN,
          Referer: `${cipherSolver.YTM_ORIGIN}/`,
        },
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
    } catch {
      return null;
    }
  }

  async function extractWithClients(videoId, userAgent, auth = null, forceRefresh = false) {
    const preferred = getPreferredItags(userAgent);
    const visitor = await getVisitor(false).catch(() => ({ visitorData: "" }));

    // 1. Fast unauthenticated multi-client extraction (VISIONOS -> ANDROID_VR -> IOS)
    for (const profile of CLIENT_PROFILES) {
      try {
        const body = {
          context: {
            client: {
              ...profile.client,
              ...(visitor?.visitorData ? { visitorData: visitor.visitorData } : {}),
            },
            request: { useSsl: true },
            user: { lockedSafetyMode: false },
          },
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
        };

        const headers = {
          "Content-Type": "application/json",
          Origin: "https://www.youtube.com",
          ...profile.headers,
          ...(visitor?.visitorData ? { "X-Goog-Visitor-Id": visitor.visitorData } : {}),
        };

        const res = await fetch(
          "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
          {
            method: "POST",
            headers,
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(7000),
          },
        );
        if (!res.ok) continue;
        const json = await res.json();
        if (json?.playabilityStatus?.status !== "OK") continue;

        const fmt = pickBestAudioFormat(json?.streamingData?.adaptiveFormats, preferred);
        if (!fmt) continue;

        const { mime, streamMime, codec } = codecLabelFromFormat(fmt);
        return {
          videoId,
          url: fmt.url,
          mime,
          streamMime,
          codec,
          bitrate: Number(fmt.bitrate || 0) || null,
          itag: fmt.itag,
          contentLength: fmt.contentLength || null,
          durationMs: Number(fmt.approxDurationMs || 0) || undefined,
          loudnessDb: typeof fmt.loudnessDb === "number" ? fmt.loudnessDb : null,
          clientUsed: profile.name,
          upstreamHeaders: buildUpstreamMediaHeaders(profile),
          expiresAt: Date.now() + CACHE_TTL_MS,
        };
      } catch {
        // Try next client profile
      }
    }

    // 2. WEB_REMIX + yt_ejs deciphering (anonymous first, then authenticated for strict age-gates)
    const anonWebRemix = await extractWebRemixAudio(videoId, preferred, null, forceRefresh);
    if (anonWebRemix) return anonWebRemix;

    if (auth?.cookie) {
      const authedWebRemix = await extractWebRemixAudio(videoId, preferred, auth, forceRefresh);
      if (authedWebRemix) return authedWebRemix;
    }

    return null;
  }

  async function resolveDirectStream(videoId, userAgent = "", forceRefresh = false, auth = null) {
    if (!VALID_ID.test(String(videoId || ""))) return null;
    const prefKey = getPreferredItags(userAgent).join(",");
    const cacheKey = `${videoId}:${prefKey}`;

    if (!forceRefresh) {
      const cached = streamCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        // Touch LRU
        streamCache.delete(cacheKey);
        streamCache.set(cacheKey, cached);
        return cached;
      }
    }

    if (!forceRefresh && inFlight.has(cacheKey)) {
      return inFlight.get(cacheKey);
    }

    const promise = extractWithClients(videoId, userAgent, auth, forceRefresh)
      .then((res) => {
        if (res) setCache(cacheKey, res);
        return res;
      })
      .finally(() => {
        inFlight.delete(cacheKey);
      });

    inFlight.set(cacheKey, promise);
    return promise;
  }

  function serveOfflineFile(offlineEntry, req, res) {
    const size = offlineEntry.sizeBytes;
    const range = parseRangeHeader(req.header("range"), size);

    res.setHeader("Content-Type", offlineEntry.mime);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader(
      "Access-Control-Expose-Headers",
      "Content-Length, Content-Range, Accept-Ranges",
    );
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("X-BitChord-Offline", "1");

    const offlinePatchedHeader =
      req.method === "HEAD" ? null : readOfflinePatchedHeader(offlineEntry);

    if (range) {
      const chunkLen = range.end - range.start + 1;
      res.status(206);
      res.setHeader("Content-Length", String(chunkLen));
      res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
      if (req.method === "HEAD") return res.end();
      const stream = fs.createReadStream(offlineEntry.filePath, {
        start: range.start,
        end: range.end,
      });
      if (offlinePatchedHeader && range.start < offlinePatchedHeader.length) {
        let pos = range.start;
        const overlay = new Transform({
          transform(chunk, _enc, cb) {
            const out = applyHeaderOverlay(chunk, pos, offlinePatchedHeader);
            pos += chunk.length;
            cb(null, out);
          },
        });
        req.on("close", () => {
          stream.destroy();
          overlay.destroy();
        });
        stream.pipe(overlay).pipe(res);
      } else {
        req.on("close", () => stream.destroy());
        stream.pipe(res);
      }
      return;
    }

    res.status(200);
    res.setHeader("Content-Length", String(size));
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(offlineEntry.filePath);
    if (offlinePatchedHeader) {
      let pos = 0;
      const overlay = new Transform({
        transform(chunk, _enc, cb) {
          const out = applyHeaderOverlay(chunk, pos, offlinePatchedHeader);
          pos += chunk.length;
          cb(null, out);
        },
      });
      req.on("close", () => {
        stream.destroy();
        overlay.destroy();
      });
      stream.pipe(overlay).pipe(res);
    } else {
      req.on("close", () => stream.destroy());
      stream.pipe(res);
    }
  }

  app.get("/api/player/:videoId", async (req, res) => {
    const videoId = String(req.params.videoId || "").trim();
    if (!VALID_ID.test(videoId)) {
      return res.json({ playableDirect: false, fallback: "iframe", videoId });
    }

    // 1. Check offline local storage first
    const offline = offlineService?.getOfflineFile(videoId);
    if (offline) {
      return res.json({
        playableDirect: true,
        offline: true,
        streamUrl: `/api/stream/${videoId}`,
        mime: offline.mime,
        codec: offline.codec || "Local",
        bitrate: offline.bitrate || null,
        durationMs: offline.duration ? offline.duration * 1000 : undefined,
        loudnessDb: typeof offline.loudnessDb === "number" ? offline.loudnessDb : null,
        fallback: "iframe",
        videoId,
      });
    }

    // 2. Resolve cached or multi-client InnerTube stream (VISIONOS/VR/IOS -> WEB_REMIX + yt_ejs cipher)
    try {
      const auth = resolveEffectiveAuth(req);
      const resolved = await resolveDirectStream(
        videoId,
        req.header("user-agent") || "",
        false,
        auth,
      );
      if (resolved) {
        if (resolved.streamMime === "audio/mp4" && resolved.patchedHeader === undefined) {
          ensurePatchedMp4Header(resolved).catch(() => {});
        }
        return res.json({
          playableDirect: true,
          offline: false,
          streamUrl: `/api/stream/${videoId}`,
          mime: resolved.mime,
          codec: resolved.codec,
          bitrate: resolved.bitrate,
          clientUsed: resolved.clientUsed,
          durationMs: resolved.durationMs,
          loudnessDb: resolved.loudnessDb,
          fallback: "iframe",
          videoId,
        });
      }
    } catch {}

    return res.json({ playableDirect: false, fallback: "iframe", videoId });
  });

  app.get("/api/stream/:videoId", async (req, res) => {
    const videoId = String(req.params.videoId || "").trim();
    if (!VALID_ID.test(videoId)) {
      return res.status(400).json({ error: "Identifiant vidéo invalide" });
    }

    const offline = offlineService?.getOfflineFile(videoId);
    if (offline) {
      return serveOfflineFile(offline, req, res);
    }

    try {
      const ua = req.header("user-agent") || "";
      const auth = resolveEffectiveAuth(req);
      let resolved = await resolveDirectStream(videoId, ua, false, auth);
      if (!resolved) {
        return res.status(404).json({ error: "Flux audio direct indisponible" });
      }

      const buildHeaders = (entry) => {
        const h = { ...(entry?.upstreamHeaders || {}) };
        const rangeHdr = req.header("range");
        if (rangeHdr) h.Range = rangeHdr;
        return h;
      };

      const range = req.header("range");
      let upstream = await fetch(resolved.url, {
        headers: buildHeaders(resolved),
        signal: AbortSignal.timeout(20000),
      });

      // Retry once with fresh extraction + player refresh if YouTube URL expired (403/410)
      if (upstream.status === 403 || upstream.status === 410) {
        try {
          upstream.body?.cancel().catch(() => {});
        } catch {}
        invalidateCache(videoId);
        resolved = await resolveDirectStream(videoId, ua, true, auth);
        if (!resolved) {
          return res.status(404).json({ error: "Flux audio expiré" });
        }
        upstream = await fetch(resolved.url, {
          headers: buildHeaders(resolved),
          signal: AbortSignal.timeout(20000),
        });
      }

      res.status(upstream.status);
      res.setHeader("Content-Type", resolved.streamMime || "audio/webm");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader(
        "Access-Control-Expose-Headers",
        "Content-Length, Content-Range, Accept-Ranges",
      );
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");

      const contentLen = upstream.headers.get("content-length");
      if (contentLen) res.setHeader("Content-Length", contentLen);
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) res.setHeader("Content-Range", contentRange);

      if (req.method === "HEAD" || !upstream.body) {
        upstream.body?.cancel().catch(() => {});
        return res.end();
      }

      let streamPos = parseStartOffset(range, upstream.status, contentRange);
      let patchedHeader = null;
      if (resolved.streamMime === "audio/mp4" && streamPos < 8192) {
        patchedHeader = await ensurePatchedMp4Header(resolved);
      }

      const reader = upstream.body.getReader();
      req.on("close", () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.length > 0) {
          const outChunk =
            patchedHeader && streamPos < patchedHeader.length
              ? applyHeaderOverlay(value, streamPos, patchedHeader)
              : value;
          streamPos += value.length;
          res.write(outChunk);
        }
      }
      res.end();
    } catch (err) {
      if (res.headersSent) res.end();
      else res.status(502).json({ error: err?.message || "Échec du streaming audio" });
    }
  });

  app.post("/api/prefetch", (req, res) => {
    const ids = Array.isArray(req.body?.videoIds) ? req.body.videoIds : [];
    const ua = req.header("user-agent") || "";
    const targets = ids
      .map((id) => String(id || "").trim())
      .filter((id) => VALID_ID.test(id))
      .slice(0, 3);

    // Fire-and-forget background prefetch
    setImmediate(async () => {
      for (const id of targets) {
        if (offlineService?.getOfflineFile(id)) continue;
        await resolveDirectStream(id, ua, false).catch(() => {});
      }
    });

    res.json({ ok: true, queued: targets.length });
  });

  const videoResolveCache = new Map();
  const videoStreamCache = new Map();

  function setBoundedMap(map, key, val) {
    if (map.has(key)) map.delete(key);
    map.set(key, val);
    if (map.size > MAX_CACHE_ENTRIES) {
      const oldest = map.keys().next().value;
      if (oldest) map.delete(oldest);
    }
  }

  async function extractVideoBundle(videoId, forceRefresh = false) {
    if (!VALID_ID.test(String(videoId || ""))) return null;
    if (!forceRefresh) {
      const cached = videoStreamCache.get(videoId);
      if (cached && cached.expiresAt > Date.now()) {
        return cached;
      }
    }

    const visitor = await getVisitor(false).catch(() => ({ visitorData: "" }));
    for (const profile of CLIENT_PROFILES) {
      try {
        const body = {
          context: {
            client: {
              ...profile.client,
              ...(visitor?.visitorData ? { visitorData: visitor.visitorData } : {}),
            },
            ...(profile.thirdParty ? { thirdParty: profile.thirdParty } : {}),
          },
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
        };
        const headers = {
          "Content-Type": "application/json",
          Origin: "https://www.youtube.com",
          ...profile.headers,
          ...(visitor?.visitorData ? { "X-Goog-Visitor-Id": visitor.visitorData } : {}),
        };
        const res = await fetch(
          "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
          {
            method: "POST",
            headers,
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(7000),
          },
        );
        if (!res.ok) continue;
        const json = await res.json();
        if (json?.playabilityStatus?.status !== "OK") continue;

        const allFormats = [
          ...(Array.isArray(json?.streamingData?.adaptiveFormats)
            ? json.streamingData.adaptiveFormats
            : []),
          ...(Array.isArray(json?.streamingData?.formats) ? json.streamingData.formats : []),
        ].filter(
          (f) =>
            f &&
            typeof f.url === "string" &&
            f.url.startsWith("http") &&
            String(f.mimeType || "").toLowerCase().startsWith("video/"),
        );

        if (allFormats.length === 0) continue;

        const formatsByQuality = {};
        for (const fmt of allFormats) {
          const qLabel = qualityLabelFromFormat(fmt);
          if (!qLabel) continue;
          const prev = formatsByQuality[qLabel];
          if (!prev || scoreVideoFormat(fmt) > scoreVideoFormat(prev.raw)) {
            const rawMime = String(fmt.mimeType || "").toLowerCase();
            const streamMime = rawMime.includes("webm") ? "video/webm" : "video/mp4";
            formatsByQuality[qLabel] = {
              quality: qLabel,
              itag: fmt.itag,
              url: fmt.url,
              mime: fmt.mimeType,
              streamMime,
              width: Number(fmt.width || 0) || 1280,
              height: Number(fmt.height || 0) || 720,
              bitrate: Number(fmt.bitrate || 0) || null,
              contentLength: fmt.contentLength || null,
              durationMs: Number(fmt.approxDurationMs || 0) || undefined,
              raw: fmt,
            };
          }
        }

        const qualities = QUALITY_HEIGHT_ORDER.map((q) => q.label).filter(
          (lbl) => Boolean(formatsByQuality[lbl]),
        );
        if (qualities.length === 0) continue;

        const topFmt = formatsByQuality[qualities[0]];
        const durationSec =
          Number(json?.videoDetails?.lengthSeconds || 0) ||
          (topFmt?.durationMs ? Math.round(topFmt.durationMs / 1000) : 0);

        const bundle = {
          videoId,
          title: json?.videoDetails?.title || "",
          durationSec,
          width: topFmt?.width || 1280,
          height: topFmt?.height || 720,
          qualities,
          formatsByQuality,
          clientUsed: profile.name,
          upstreamHeaders: buildUpstreamMediaHeaders(profile),
          expiresAt: Date.now() + CACHE_TTL_MS,
        };
        setBoundedMap(videoStreamCache, videoId, bundle);
        return bundle;
      } catch {
        // try next profile
      }
    }

    // Fallback to WEB_REMIX + yt_ejs deciphering for age-restricted music videos
    for (const authCtx of lastKnownAuth?.cookie ? [null, lastKnownAuth] : [null]) {
      try {
        const meta = await cipherSolver.ensurePlayerMeta(forceRefresh);
        const json = await fetchWebRemixPlayerJson(videoId, meta, authCtx);
        if (json?.playabilityStatus?.status !== "OK") continue;
        const rawVideoFormats = [
          ...(Array.isArray(json?.streamingData?.adaptiveFormats)
            ? json.streamingData.adaptiveFormats
            : []),
          ...(Array.isArray(json?.streamingData?.formats) ? json.streamingData.formats : []),
        ].filter((f) => String(f?.mimeType || "").toLowerCase().startsWith("video/"));
        if (rawVideoFormats.length === 0) continue;

        const deciphered = await cipherSolver.decipherFormats(rawVideoFormats, forceRefresh);
        const formatsByQuality = {};
        for (const fmt of deciphered) {
          const qLabel = qualityLabelFromFormat(fmt);
          if (!qLabel) continue;
          const prev = formatsByQuality[qLabel];
          if (!prev || scoreVideoFormat(fmt) > scoreVideoFormat(prev.raw)) {
            const rawMime = String(fmt.mimeType || "").toLowerCase();
            const streamMime = rawMime.includes("webm") ? "video/webm" : "video/mp4";
            formatsByQuality[qLabel] = {
              quality: qLabel,
              itag: fmt.itag,
              url: fmt.url,
              mime: fmt.mimeType,
              streamMime,
              width: Number(fmt.width || 0) || 1280,
              height: Number(fmt.height || 0) || 720,
              bitrate: Number(fmt.bitrate || 0) || null,
              contentLength: fmt.contentLength || null,
              durationMs: Number(fmt.approxDurationMs || 0) || undefined,
              raw: fmt,
            };
          }
        }
        const qualities = QUALITY_HEIGHT_ORDER.map((q) => q.label).filter((lbl) =>
          Boolean(formatsByQuality[lbl]),
        );
        if (qualities.length === 0) continue;

        const topFmt = formatsByQuality[qualities[0]];
        const durationSec =
          Number(json?.videoDetails?.lengthSeconds || 0) ||
          (topFmt?.durationMs ? Math.round(topFmt.durationMs / 1000) : 0);

        const bundle = {
          videoId,
          title: json?.videoDetails?.title || "",
          durationSec,
          width: topFmt?.width || 1280,
          height: topFmt?.height || 720,
          qualities,
          formatsByQuality,
          clientUsed: authCtx?.cookie ? "WEB_REMIX_AUTH" : "WEB_REMIX",
          upstreamHeaders: {
            "User-Agent": cipherSolver.WEB_USER_AGENT,
            Origin: cipherSolver.YTM_ORIGIN,
            Referer: `${cipherSolver.YTM_ORIGIN}/`,
          },
          expiresAt: Date.now() + CACHE_TTL_MS,
        };
        setBoundedMap(videoStreamCache, videoId, bundle);
        return bundle;
      } catch {}
    }
    return null;
  }

  function pickVideoFormatForQuality(bundle, requestedQuality = "auto") {
    if (!bundle || !Array.isArray(bundle.qualities) || bundle.qualities.length === 0) {
      return null;
    }
    const q = String(requestedQuality || "auto").toLowerCase();
    if (q !== "auto" && bundle.formatsByQuality[q]) {
      return bundle.formatsByQuality[q];
    }
    if (q !== "auto") {
      const targetEntry = QUALITY_HEIGHT_ORDER.find((x) => x.label === q);
      if (targetEntry) {
        const lowerOrEq = QUALITY_HEIGHT_ORDER.filter(
          (x) => x.height <= targetEntry.height && bundle.formatsByQuality[x.label],
        );
        if (lowerOrEq.length > 0) {
          return bundle.formatsByQuality[lowerOrEq[0].label];
        }
      }
    }
    // For "auto", prefer 1080p -> 720p -> highest available
    if (bundle.formatsByQuality["1080p"]) return bundle.formatsByQuality["1080p"];
    if (bundle.formatsByQuality["720p"]) return bundle.formatsByQuality["720p"];
    return bundle.formatsByQuality[bundle.qualities[0]];
  }

  async function findCounterpartOmvId({ videoId, title, artist, omvVideoId, isMusicVideo }, auth) {
    if (VALID_ID.test(String(omvVideoId || ""))) {
      return String(omvVideoId);
    }
    if (isMusicVideo && VALID_ID.test(String(videoId || ""))) {
      return String(videoId);
    }

    // 1. Check if current videoId itself is already an OMV / music video
    if (VALID_ID.test(String(videoId || "")) && typeof core.innertubeMusic === "function") {
      try {
        const playerJson = await core.innertubeMusic("player", { videoId }, auth);
        const vType = playerJson?.videoDetails?.musicVideoType;
        if (
          vType === "MUSIC_VIDEO_TYPE_OMV" ||
          vType === "MUSIC_VIDEO_TYPE_OFFICIAL_SOURCE_MUSIC"
        ) {
          return videoId;
        }
      } catch {}
    }

    // 2. Search YouTube Music Videos shelf for an official music video matching title + artist
    const cleanTitle = String(title || "").trim();
    const cleanArtist = String(artist || "").trim();
    if (!cleanTitle || typeof core.innertubeMusic !== "function") return null;

    const targetNormTitle = normalizeBaseSongTitle(cleanTitle, cleanArtist);
    if (!targetNormTitle) return null;

    const primaryArtistNorm = stripAccentsLower(cleanArtist.split(/[,&•/]/)[0] || "")
      .replace(/[^a-z0-9]+/g, "");

    try {
      const searchRes = await core.innertubeMusic(
        "search",
        {
          query: `${cleanArtist} ${cleanTitle}`.trim(),
          params: YTM_VIDEOS_SEARCH_PARAMS,
        },
        auth,
      );
      const sections =
        searchRes?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
          ?.sectionListRenderer?.contents || [];

      for (const sec of sections) {
        const items = sec?.musicShelfRenderer?.contents || sec?.musicCardShelfRenderer?.contents || [];
        for (const entry of items) {
          const m = entry?.musicResponsiveListItemRenderer;
          if (!m) continue;
          const candId = m?.playlistItemData?.videoId;
          if (!VALID_ID.test(String(candId || ""))) continue;

          const rawJson = JSON.stringify(m);
          const vTypeMatch = rawJson.match(/MUSIC_VIDEO_TYPE_[A-Z_]+/);
          const vType = vTypeMatch ? vTypeMatch[0] : "";

          const candTitle =
            m?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
              ?.map((r) => r.text)
              .join("") || "";
          const candSub =
            m?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
              ?.map((r) => r.text)
              .join("") || "";

          const lowerTitle = stripAccentsLower(candTitle);
          const lowerSub = stripAccentsLower(candSub);

          // Reject fan lyrics / karaoke / radio live freestyles / covers
          if (
            /\b(?:paroles|lyrics|karaoke|instrumental|cover|reaction|planeterap|planete\s+rap|taratata|skyrock)\b/i.test(
              `${lowerTitle} ${lowerSub}`,
            )
          ) {
            continue;
          }

          const isOfficialType =
            vType === "MUSIC_VIDEO_TYPE_OMV" ||
            vType === "MUSIC_VIDEO_TYPE_OFFICIAL_SOURCE_MUSIC" ||
            (vType === "MUSIC_VIDEO_TYPE_UGC" &&
              /\b(?:clip\s+officiel|official\s+video|official\s+music\s+video)\b/i.test(lowerTitle));
          if (!isOfficialType) continue;

          const candNormTitle = normalizeBaseSongTitle(candTitle, cleanArtist);
          if (!candNormTitle) continue;

          const titleMatches =
            candNormTitle === targetNormTitle ||
            (candNormTitle.startsWith(targetNormTitle) &&
              targetNormTitle.length / candNormTitle.length >= 0.72) ||
            (targetNormTitle.startsWith(candNormTitle) &&
              candNormTitle.length / targetNormTitle.length >= 0.72);
          if (!titleMatches) continue;

          if (primaryArtistNorm && primaryArtistNorm.length >= 3) {
            const combinedArtistHay = `${lowerTitle} ${lowerSub}`.replace(/[^a-z0-9]+/g, "");
            if (!combinedArtistHay.includes(primaryArtistNorm)) continue;
          }

          return candId;
        }
      }
    } catch {}

    return null;
  }

  app.get("/api/video/resolve", async (req, res) => {
    const videoId = String(req.query.videoId || "").trim();
    const title = String(req.query.title || "").trim();
    const artist = String(req.query.artist || "").trim();
    const omvVideoId = String(req.query.omvVideoId || "").trim();
    const isMusicVideo = req.query.musicVideo === "1" || req.query.musicVideo === "true";

    const cacheKey = `${videoId}::${omvVideoId}::${isMusicVideo ? 1 : 0}::${stripAccentsLower(title)}::${stripAccentsLower(artist)}`;
    const cached = videoResolveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.payload);
    }

    try {
      const auth = typeof core.getAuthContext === "function" ? core.getAuthContext(req) : {};
      const targetVideoId = await findCounterpartOmvId(
        { videoId, title, artist, omvVideoId, isMusicVideo },
        auth,
      );

      if (!targetVideoId) {
        const payload = {
          hasVideo: false,
          sourceTrackId: videoId,
          videoId: null,
          qualities: [],
        };
        setBoundedMap(videoResolveCache, cacheKey, {
          payload,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        return res.json(payload);
      }

      const bundle = await extractVideoBundle(targetVideoId, false);
      if (!bundle || bundle.qualities.length === 0) {
        const payload = {
          hasVideo: false,
          sourceTrackId: videoId,
          videoId: null,
          qualities: [],
        };
        setBoundedMap(videoResolveCache, cacheKey, {
          payload,
          expiresAt: Date.now() + 10 * 60 * 1000,
        });
        return res.json(payload);
      }

      const payload = {
        hasVideo: true,
        sourceTrackId: videoId,
        videoId: targetVideoId,
        durationSec: bundle.durationSec || undefined,
        width: bundle.width,
        height: bundle.height,
        qualities: bundle.qualities,
      };
      setBoundedMap(videoResolveCache, cacheKey, {
        payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return res.json(payload);
    } catch {
      return res.json({
        hasVideo: false,
        sourceTrackId: videoId,
        videoId: null,
        qualities: [],
      });
    }
  });

  app.get("/api/video/stream/:videoId", async (req, res) => {
    const videoId = String(req.params.videoId || "").trim();
    if (!VALID_ID.test(videoId)) {
      return res.status(400).json({ error: "Identifiant vidéo invalide" });
    }
    const requestedQuality = String(req.query.quality || "auto").trim().toLowerCase();

    try {
      let bundle = await extractVideoBundle(videoId, false);
      let fmt = pickVideoFormatForQuality(bundle, requestedQuality);
      if (!fmt) {
        return res.status(404).json({ error: "Flux vidéo direct indisponible" });
      }

      const buildVideoHeaders = (b) => {
        const h = { ...(b?.upstreamHeaders || {}) };
        const rangeHdr = req.header("range");
        if (rangeHdr) h.Range = rangeHdr;
        return h;
      };
      const range = req.header("range");

      let upstream = await fetch(fmt.url, {
        headers: buildVideoHeaders(bundle),
        signal: AbortSignal.timeout(20000),
      });

      if (upstream.status === 403 || upstream.status === 410) {
        try {
          upstream.body?.cancel().catch(() => {});
        } catch {}
        videoStreamCache.delete(videoId);
        bundle = await extractVideoBundle(videoId, true);
        fmt = pickVideoFormatForQuality(bundle, requestedQuality);
        if (!fmt) {
          return res.status(404).json({ error: "Flux vidéo expiré" });
        }
        upstream = await fetch(fmt.url, {
          headers: buildVideoHeaders(bundle),
          signal: AbortSignal.timeout(20000),
        });
      }

      res.status(upstream.status);
      res.setHeader("Content-Type", fmt.streamMime || "video/mp4");
      res.setHeader("X-BitChord-Video-Quality", fmt.quality);
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader(
        "Access-Control-Expose-Headers",
        "Content-Length, Content-Range, Accept-Ranges, X-BitChord-Video-Quality",
      );
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");

      const contentLen = upstream.headers.get("content-length");
      if (contentLen) res.setHeader("Content-Length", contentLen);
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) res.setHeader("Content-Range", contentRange);

      if (req.method === "HEAD" || !upstream.body) {
        upstream.body?.cancel().catch(() => {});
        return res.end();
      }

      let streamPos = parseStartOffset(range, upstream.status, contentRange);
      let patchedHeader = null;
      if (fmt.streamMime === "video/mp4" && streamPos < 8192) {
        patchedHeader = await ensurePatchedMp4Header(fmt);
      }

      const reader = upstream.body.getReader();
      req.on("close", () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.length > 0) {
          const outChunk =
            patchedHeader && streamPos < patchedHeader.length
              ? applyHeaderOverlay(value, streamPos, patchedHeader)
              : value;
          streamPos += value.length;
          res.write(outChunk);
        }
      }
      res.end();
    } catch (err) {
      if (res.headersSent) res.end();
      else res.status(502).json({ error: err?.message || "Échec du streaming vidéo" });
    }
  });

  return {
    resolveDirectStream,
    invalidateCache,
  };
}

module.exports = { createStreamEngine };
