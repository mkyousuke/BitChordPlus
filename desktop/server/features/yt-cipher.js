"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { YT_SOLVER_LIB_JS, YT_SOLVER_CORE_JS } = require("./yt-ejs-bundle.js");

const YTM_ORIGIN = "https://music.youtube.com";
const WEB_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const PLAYER_META_TTL_MS = 30 * 60 * 1000;
const KEPT_PREPROCESSED_PLAYERS = 3;

function createYtCipherSolver(getAppDataDir) {
  let vmCtx = null;
  let playerMeta = null;
  let metaInFlight = null;

  function ensureVm() {
    if (vmCtx) return vmCtx;
    const ctx = vm.createContext({
      URL,
      URLSearchParams,
      TextEncoder,
      TextDecoder,
    });
    ctx.globalThis = ctx;
    vm.runInContext(`${YT_SOLVER_LIB_JS}\n;Object.assign(globalThis, lib);\n${YT_SOLVER_CORE_JS}`, ctx);
    vmCtx = ctx;
    return vmCtx;
  }

  function getPlayersCacheDir() {
    try {
      const base = typeof getAppDataDir === "function" ? getAppDataDir() : "";
      if (!base) return null;
      const dir = path.join(base, "ejs_players");
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    } catch {
      return null;
    }
  }

  function readCachedPreprocessed(playerHash) {
    try {
      const dir = getPlayersCacheDir();
      if (!dir || !playerHash) return null;
      const p = path.join(dir, `${playerHash}.js`);
      if (!fs.existsSync(p)) return null;
      const text = fs.readFileSync(p, "utf8");
      return text.length > 1000 ? text : null;
    } catch {
      return null;
    }
  }

  function writeCachedPreprocessed(playerHash, code) {
    try {
      const dir = getPlayersCacheDir();
      if (!dir || !playerHash || typeof code !== "string" || code.length < 1000) return;
      const target = path.join(dir, `${playerHash}.js`);
      const tmp = path.join(dir, `${playerHash}.tmp`);
      fs.writeFileSync(tmp, code, "utf8");
      fs.renameSync(tmp, target);

      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith(".js") && !f.endsWith(".tmp"))
        .map((f) => {
          const full = path.join(dir, f);
          return { full, mtime: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => b.mtime - a.mtime);
      for (const old of files.slice(KEPT_PREPROCESSED_PLAYERS)) {
        try {
          fs.unlinkSync(old.full);
        } catch {}
      }
    } catch {}
  }

  async function fetchPlayerMeta() {
    const htmlRes = await fetch(`${YTM_ORIGIN}/`, {
      headers: {
        "User-Agent": WEB_USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        Cookie: "SOCS=CAISAiAD",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!htmlRes.ok) {
      throw new Error(`YTM HTML HTTP ${htmlRes.status}`);
    }
    const html = await htmlRes.text();
    const jsUrl = html.match(/"jsUrl"\s*:\s*"([^"]+base\.js)"/)?.[1];
    if (!jsUrl) {
      throw new Error("YTM jsUrl missing");
    }
    const playerHash = jsUrl.match(/\/player\/([a-zA-Z0-9_-]+)\//)?.[1] || "default";
    const clientVersion =
      html.match(/"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/)?.[1] || "1.20261110.04.00";
    const visitorData = html.match(/"VISITOR_DATA"\s*:\s*"([^"]+)"/)?.[1] || "";

    const cachedPreprocessed = readCachedPreprocessed(playerHash);
    let playerJs = null;
    let sts = undefined;

    if (cachedPreprocessed) {
      sts = Number(cachedPreprocessed.match(/signatureTimestamp\s*[:=]\s*(\d{4,6})/)?.[1] || 0) || undefined;
    }

    if (!sts || !cachedPreprocessed) {
      const fullJsUrl = jsUrl.startsWith("http") ? jsUrl : `${YTM_ORIGIN}${jsUrl}`;
      const jsRes = await fetch(fullJsUrl, {
        headers: { "User-Agent": WEB_USER_AGENT },
        signal: AbortSignal.timeout(10000),
      });
      if (!jsRes.ok) {
        throw new Error(`Player JS HTTP ${jsRes.status}`);
      }
      playerJs = await jsRes.text();
      sts = Number(playerJs.match(/signatureTimestamp\s*[:=]\s*(\d{4,6})/)?.[1] || 0) || undefined;
    }

    const nextMeta = {
      jsUrl,
      playerHash,
      clientVersion,
      visitorData,
      sts,
      playerJs,
      preprocessedPlayer: cachedPreprocessed || null,
      fetchedAt: Date.now(),
    };
    playerMeta = nextMeta;
    return nextMeta;
  }

  async function ensurePlayerMeta(forceRefresh = false) {
    if (!forceRefresh && playerMeta && Date.now() - playerMeta.fetchedAt < PLAYER_META_TTL_MS) {
      return playerMeta;
    }
    if (!forceRefresh && metaInFlight) {
      return metaInFlight;
    }
    metaInFlight = fetchPlayerMeta().finally(() => {
      metaInFlight = null;
    });
    return metaInFlight;
  }

  async function ensureRawPlayerJs(meta) {
    if (meta.playerJs) return meta.playerJs;
    const fullJsUrl = meta.jsUrl.startsWith("http") ? meta.jsUrl : `${YTM_ORIGIN}${meta.jsUrl}`;
    const jsRes = await fetch(fullJsUrl, {
      headers: { "User-Agent": WEB_USER_AGENT },
      signal: AbortSignal.timeout(10000),
    });
    if (!jsRes.ok) throw new Error(`Player JS HTTP ${jsRes.status}`);
    meta.playerJs = await jsRes.text();
    if (!meta.sts) {
      meta.sts = Number(meta.playerJs.match(/signatureTimestamp\s*[:=]\s*(\d{4,6})/)?.[1] || 0) || undefined;
    }
    return meta.playerJs;
  }

  async function decipherFormats(formats, forceRefresh = false) {
    if (!Array.isArray(formats) || formats.length === 0) return [];
    const meta = await ensurePlayerMeta(forceRefresh);
    const ctx = ensureVm();

    const sigSet = new Set();
    const nSet = new Set();
    const parsed = formats.map((fmt) => {
      if (!fmt || typeof fmt !== "object") return null;
      if (typeof fmt.url === "string" && fmt.url.startsWith("http")) {
        try {
          const u = new URL(fmt.url);
          const nVal = u.searchParams.get("n");
          if (nVal) nSet.add(nVal);
          return { fmt, urlObj: u, sp: null, rawSig: null, rawN: nVal || null };
        } catch {
          return null;
        }
      }
      const rawCipher = fmt.signatureCipher || fmt.cipher;
      if (typeof rawCipher === "string" && rawCipher.length > 0) {
        try {
          const sc = new URLSearchParams(rawCipher);
          const baseUrl = sc.get("url");
          const rawSig = sc.get("s");
          const sp = sc.get("sp") || "sig";
          if (!baseUrl) return null;
          const u = new URL(baseUrl);
          if (rawSig) sigSet.add(rawSig);
          const nVal = u.searchParams.get("n");
          if (nVal) nSet.add(nVal);
          return { fmt, urlObj: u, sp, rawSig, rawN: nVal || null };
        } catch {
          return null;
        }
      }
      return null;
    });

    const requests = [];
    if (sigSet.size > 0) requests.push({ type: "sig", challenges: Array.from(sigSet) });
    if (nSet.size > 0) requests.push({ type: "n", challenges: Array.from(nSet) });

    if (requests.length === 0) {
      return formats.filter((f) => f && typeof f.url === "string" && f.url.startsWith("http"));
    }

    let jscRes = null;
    if (meta.preprocessedPlayer) {
      jscRes = ctx.jsc({
        type: "preprocessed",
        preprocessed_player: meta.preprocessedPlayer,
        requests,
      });
    }

    if (!jscRes || jscRes.type !== "result") {
      const playerJs = await ensureRawPlayerJs(meta);
      jscRes = ctx.jsc({
        type: "player",
        player: playerJs,
        output_preprocessed: true,
        requests,
      });
      if (jscRes?.type === "result" && typeof jscRes.preprocessed_player === "string") {
        meta.preprocessedPlayer = jscRes.preprocessed_player;
        writeCachedPreprocessed(meta.playerHash, jscRes.preprocessed_player);
      }
    }

    if (!jscRes || jscRes.type !== "result" || !Array.isArray(jscRes.responses)) {
      return [];
    }

    const sigAnswers = {};
    const nAnswers = {};
    let rIdx = 0;
    if (sigSet.size > 0) {
      const resp = jscRes.responses[rIdx++];
      if (resp?.type === "result" && resp.data) Object.assign(sigAnswers, resp.data);
    }
    if (nSet.size > 0) {
      const resp = jscRes.responses[rIdx++];
      if (resp?.type === "result" && resp.data) Object.assign(nAnswers, resp.data);
    }

    const out = [];
    for (const item of parsed) {
      if (!item) continue;
      if (item.rawSig) {
        const decSig = sigAnswers[item.rawSig];
        if (!decSig) continue;
        item.urlObj.searchParams.set(item.sp || "sig", decSig);
      }
      if (item.rawN) {
        const decN = nAnswers[item.rawN];
        if (decN) {
          item.urlObj.searchParams.set("n", decN);
        }
      }
      out.push({
        ...item.fmt,
        url: item.urlObj.toString(),
      });
    }
    return out;
  }

  // Warm player metadata gently in the background without blocking exit or startup
  if (process.env.YTM_SKIP_SERVER_START !== "1") {
    const tmr = setTimeout(() => {
      ensurePlayerMeta(false).catch(() => {});
    }, 2500);
    if (typeof tmr.unref === "function") tmr.unref();
  }

  return {
    ensurePlayerMeta,
    decipherFormats,
    WEB_USER_AGENT,
    YTM_ORIGIN,
  };
}

module.exports = { createYtCipherSolver };
