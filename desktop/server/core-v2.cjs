"use strict";
var lx = Object.create;
var vr = Object.defineProperty;
var ux = Object.getOwnPropertyDescriptor;
var px = Object.getOwnPropertyNames;
var dx = Object.getPrototypeOf,
  fx = Object.prototype.hasOwnProperty;
var E = (t, e) => () => {
  try {
    return (e || t((e = { exports: {} }).exports, e), e.exports);
  } catch (n) {
    throw ((e = 0), n);
  }
};
var mx = (t, e) => {
  for (var n in e) vr(t, n, { get: e[n], enumerable: true });
};
var Wl = (t, e, n, i) => {
  if ((e && typeof e == "object") || typeof e == "function")
    for (let r of px(e))
      !fx.call(t, r) &&
        r !== n &&
        vr(t, r, {
          get: () => e[r],
          enumerable: !(i = ux(e, r)) || i.enumerable,
        });
  return t;
};
var zt = (t, e, n) => (
  (n = t != null ? lx(dx(t)) : {}),
  Wl(
    e || !t || !t.__esModule
      ? vr(n, "default", { value: t, enumerable: true })
      : n,
    t,
  )
);
var hx = (t) => Wl(vr({}, "__esModule", { value: true }), t);
var Yg = () => require("express");

var ck = {};
mx(ck, {
  APP_BUILD_ID: () => Et,
  app: () => ae,
  cleanArtistToken: () => cleanArtistToken,
  dedupeArtistAlbums: () => dedupeArtistAlbums,
  getAppDataDir: () => Tt,
  getAuthContext: () => Re,
  buildSapisidHeaders: () => Ui,
  getSignatureTimestamp: () => K2,
  getLocalReleaseInfo: () => sx,
  getPreferredItags: () => b0,
  getVisitor: () => sn,
  innertubeMusic: () => se,
  innertubeWeb: () => Pa,
  isArtistSeparator: () => isArtistSeparator,
  isEditionVariantTitle: () => isEditionVariantTitle,
  isSea: () => Ve,
  mountStaticAndSpa: () => mountStaticAndSpa,
  normalizeAlbumBaseTitle: () => normalizeAlbumBaseTitle,
  normalizeCookieInput: () => Vv,
  normalizePageIdInput: () => Ct,
  onShutdownRegister: () => onShutdownRegister,
  parseSessionImportInput: () => or,
  proxyArtAllowlist: () => QC,
  reportFatalStartup: () => sk,
  shouldReuseExistingInstance: () => cx,
  startServer: () => ok,
});
module.exports = hx(ck);
var ro = zt(Yg(), 1),
  it = require("node:child_process"),
  eo = zt(require("node:crypto"), 1),
  ne = zt(require("node:fs"), 1),
  cr = zt(require("node:os"), 1),
  te = zt(require("node:path"), 1),
  rt = zt(require("node:sea"), 1),
  Jv = require("node:url"),
  { AsyncLocalStorage } = require("node:async_hooks");
var Et = "4.2.1";
const reqLocaleAls = new AsyncLocalStorage();
const LOCALE_MAP = {
  fr: { hl: "fr", gl: "FR", acceptLang: "fr-FR,fr;q=0.9,en;q=0.8" },
  en: { hl: "en", gl: "US", acceptLang: "en-US,en;q=0.9" },
  es: { hl: "es", gl: "ES", acceptLang: "es-ES,es;q=0.9,en;q=0.8" },
  pt: { hl: "pt", gl: "BR", acceptLang: "pt-BR,pt;q=0.9,en;q=0.8" },
};
function resolveReqLocale(req) {
  const raw = String(req?.header?.("x-ytm-hl") || "").trim().toLowerCase().slice(0, 2);
  return LOCALE_MAP[raw] || LOCALE_MAP.fr;
}
function getReqLocale() {
  return reqLocaleAls.getStore() || LOCALE_MAP.fr;
}
var shutdownHooks = [];
function onShutdownRegister(fn) {
  if (typeof fn === "function") shutdownHooks.push(fn);
}
function runShutdownHooks() {
  for (const fn of shutdownHooks) {
    try {
      fn();
    } catch {}
  }
}
var qc = zt(require("node:crypto"), 1);
function mt(t) {
  return t ? (typeof t == "string" ? { cookie: t } : t) : {};
}
var pe = "https://music.youtube.com",
  ze = "https://www.youtube.com",
  Oc = "1.20261110.04.00",
  Lc = "2.20261112.10.00",
  Zg = "SOCS=CAISAiAD",
  Ut =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
  an =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  At = null,
  ji = null,
  Fi = null,
  Xg = 0,
  Bn = null,
  qi = null;
async function e0(t, e) {
  let n = await fetch(t, {
      headers: {
        "User-Agent": Ut,
        Cookie: Zg,
        "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(1e4),
    }),
    i = n.headers.getSetCookie?.() || [],
    r = "";
  for (let d of i)
    d.startsWith("__Secure-YEC=") && (r = d.slice(13).split(";")[0] || "");
  let a = await n.text();
  if (!r) {
    let d = a.match(/"VISITOR_DATA":"([^"]+)"/);
    d && (r = d[1]);
  }
  let o =
      a.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) ||
      a.match(/"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/),
    s = a.match(/"INNERTUBE_API_KEY":"([^"]+)"/),
    c =
      a.match(/"(?:PLAYER_JS_URL|jsUrl)"\s*:\s*"([^"]+)"/)?.[1] ||
      a.match(/(\/s\/player\/[a-zA-Z0-9_-]+\/[^"\\<>\s]*base\.js)/)?.[1] ||
      "",
    l = c ? c.replace(/\\u002[fF]/g, "/").replace(/\\\//g, "/") : "";
  return {
    version: o?.[1] || e,
    visitorData: r,
    apiKey: s?.[1] || "",
    playerJsUrl: l || void 0,
    signatureTimestamp: void 0,
    fetchedAt: Date.now(),
  };
}
async function sn(t = !1) {
  let e = Date.now();
  return !t && At && e - At.fetchedAt < 12 * 3600 * 1e3
    ? At
    : ((!t && ji) ||
        (ji = (async () => {
          try {
            return ((At = await e0(pe, Oc)), At);
          } catch {
            return (
              At || { version: Oc, visitorData: "", apiKey: "", fetchedAt: 0 }
            );
          } finally {
            ji = null;
          }
        })()),
      ji);
}
async function K2(t = !1) {
  let e = await sn(t);
  if (!t && e.signatureTimestamp && e.signatureTimestamp > 0)
    return e.signatureTimestamp;
  !t &&
    !e.playerJsUrl &&
    Date.now() - Xg > 6e4 &&
    ((Xg = Date.now()), (e = await sn(!0)));
  let n = e.playerJsUrl;
  return n
    ? ((!t && Fi) ||
        (Fi = (async () => {
          try {
            let i = n.startsWith("http")
                ? n
                : `${pe}${n.startsWith("/") ? "" : "/"}${n}`,
              r = await fetch(i, {
                headers: {
                  "User-Agent": Ut,
                  "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
                },
                signal: AbortSignal.timeout(8e3),
              });
            if (!r.ok) return e.signatureTimestamp;
            let o = (await r.text()).match(
              /signatureTimestamp\s*[:=]\s*(\d{4,6})/,
            );
            if (o) {
              let s = Number.parseInt(o[1], 10);
              if (Number.isFinite(s) && s > 0)
                return (
                  (e.signatureTimestamp = s),
                  At && At.version === e.version && (At.signatureTimestamp = s),
                  s
                );
            }
          } catch {
          } finally {
            Fi = null;
          }
          return e.signatureTimestamp;
        })()),
      Fi)
    : e.signatureTimestamp;
}
async function t0(t = !1) {
  let e = Date.now();
  return !t && Bn && e - Bn.fetchedAt < 12 * 3600 * 1e3
    ? Bn
    : ((!t && qi) ||
        (qi = (async () => {
          try {
            return ((Bn = await e0(ze, Lc)), Bn);
          } catch {
            return (
              Bn || { version: Lc, visitorData: "", apiKey: "", fetchedAt: 0 }
            );
          } finally {
            qi = null;
          }
        })()),
      qi);
}
function Ui(t, e = pe) {
  let n = t.split(";").map((d) => d.trim()),
    i = (d) => {
      let f = n.find((g) => g.startsWith(`${d}=`));
      if (!f) return "";
      let m = f.slice(d.length + 1).trim();
      return (
        m.length >= 2 &&
          m.startsWith('"') &&
          m.endsWith('"') &&
          (m = m.slice(1, -1)),
        m
      );
    },
    r = i("SAPISID"),
    a = i("__Secure-1PAPISID"),
    o = i("__Secure-3PAPISID"),
    s = Math.floor(Date.now() / 1e3),
    c = (d, f) => {
      let m = qc.default
        .createHash("sha1")
        .update(`${s} ${d} ${e}`)
        .digest("hex");
      return `${f} ${s}_${m}`;
    },
    l = [],
    u = r || o || a;
  return (
    u && l.push(c(u, "SAPISIDHASH")),
    a && l.push(c(a, "SAPISID1PHASH")),
    o && l.push(c(o, "SAPISID3PHASH")),
    l.length === 0 ? {} : { Authorization: l.join(" ") }
  );
}
async function se(t, e, n) {
  let i = mt(n),
    r = i.cookie?.trim(),
    a = i.pageId?.trim(),
    o = i.authUser?.trim(),
    s = 0;
  for (; s < 3;) {
    let c = await sn(s > 0),
      loc = getReqLocale(),
      l = {
        ...e,
        context: {
          client: {
            clientName: "WEB_REMIX",
            clientVersion: c.version,
            platform: "DESKTOP",
            originalUrl: pe,
            ...(c.visitorData ? { visitorData: c.visitorData } : {}),
            hl: loc.hl,
            gl: loc.gl,
            timeZone:
              Intl.DateTimeFormat().resolvedOptions().timeZone ||
              "Europe/Paris",
            utcOffsetMinutes: -new Date().getTimezoneOffset(),
          },
          request: { useSsl: !0 },
          user: {
            lockedSafetyMode: !1,
            ...(r && a ? { onBehalfOfUser: a } : {}),
          },
        },
      },
      u = {
        "Content-Type": "application/json",
        "User-Agent": Ut,
        "Accept-Language": loc.acceptLang,
        Origin: pe,
        "X-Origin": pe,
        Referer: `${pe}/`,
        "X-YouTube-Client-Name": "67",
        "X-YouTube-Client-Version": c.version,
        Cookie: r || Zg,
      };
    (c.visitorData && (u["X-Goog-Visitor-Id"] = c.visitorData),
      r &&
        (Object.assign(u, Ui(r, pe)),
        a && (u["X-Goog-PageId"] = a),
        o && (u["X-Goog-AuthUser"] = o)));
    let d = await fetch(`${pe}/youtubei/v1/${t}?prettyPrint=false`, {
      method: "POST",
      headers: u,
      body: JSON.stringify(l),
      signal: AbortSignal.timeout(15e3),
    });
    if (d.ok) return await d.json();
    if ((d.status === 400 || d.status === 403 || d.status >= 500) && s < 2) {
      ((s += 1), await new Promise((g) => setTimeout(g, 350 * s)));
      continue;
    }
    let f = await d.text().catch(() => ""),
      m = new Error(`InnerTube ${t} HTTP ${d.status}: ${f.slice(0, 180)}`);
    throw ((m.status = d.status), m);
  }
}
async function Pa(t, e, n) {
  let i = n.cookie?.trim();
  if (!i) return null;
  let r = await t0(!1),
    loc = getReqLocale(),
    a = n.pageId?.trim(),
    o = n.authUser?.trim(),
    s = {
      ...e,
      context: {
        client: {
          clientName: "WEB",
          clientVersion: r.version,
          platform: "DESKTOP",
          originalUrl: ze,
          ...(r.visitorData ? { visitorData: r.visitorData } : {}),
          hl: loc.hl,
          gl: loc.gl,
          timeZone:
            Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris",
          utcOffsetMinutes: -new Date().getTimezoneOffset(),
        },
        request: { useSsl: !0 },
        user: { lockedSafetyMode: !1 },
      },
    },
    c = {
      "Content-Type": "application/json",
      "User-Agent": Ut,
      "Accept-Language": loc.acceptLang,
      Origin: ze,
      "X-Origin": ze,
      Referer: `${ze}/`,
      "X-YouTube-Client-Name": "1",
      "X-YouTube-Client-Version": r.version,
      Cookie: i,
      ...Ui(i, ze),
    };
  (r.visitorData && (c["X-Goog-Visitor-Id"] = r.visitorData),
    a && (c["X-Goog-PageId"] = a),
    o && (c["X-Goog-AuthUser"] = o));
  let l = r.apiKey ? `key=${encodeURIComponent(r.apiKey)}&` : "",
    u = await fetch(`${ze}/youtubei/v1/${t}?${l}prettyPrint=false`, {
      method: "POST",
      headers: c,
      body: JSON.stringify(s),
      signal: AbortSignal.timeout(1e4),
    });
  return u.ok ? await u.json() : null;
}
var U = (t) => (Array.isArray(t) ? t : []),
  Ie = (t) => U(t?.runs);
function Z(t) {
  if (!t) return null;
  if (typeof t.simpleText == "string" && t.simpleText) return t.simpleText;
  let e = Ie(t)
    .map((n) => n?.text ?? "")
    .join("");
  return e.length > 0 ? e : null;
}
function Ba(t) {
  return (
    (t?.navigationEndpoint ?? t)?.browseEndpoint
      ?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig
      ?.pageType ?? null
  );
}
function $n(t) {
  let e = t?.navigationEndpoint?.browseEndpoint?.browseId;
  return typeof e == "string" && e.length > 0 ? e : null;
}
function dt(t) {
  return (
    U(t?.thumbnail?.thumbnails).length
      ? U(t?.thumbnail?.thumbnails)
      : U(t?.thumbnails)
  )
    .filter((n) => typeof n?.url == "string")
    .map((n) => ({
      url: n.url.startsWith("//") ? `https:${n.url}` : n.url,
      width: Number(n.width || 0),
      height: Number(n.height || 0),
    }));
}
function Nc(t) {
  return (
    t.includes(":") &&
    t.split(":").every((e) => e.length > 0 && /^\d+$/.test(e))
  );
}
function Ma(t) {
  if (!Nc(t)) return null;
  let e = 0;
  for (let n of t.split(":")) {
    let i = Number(n.trim());
    if (Number.isNaN(i)) return null;
    e = e * 60 + i;
  }
  return e;
}
function n0(t) {
  let n = t
    .replace(/[\u00a0\u202f]/g, " ")
    .trim()
    .match(/^([\d\s.,]+?)\s*(Md|M|B|K|k|m|b)?(?:\s|$)/);
  if (!n) return null;
  let i = n[1].replace(/\s+/g, ""),
    r = n[2] || "";
  if (
    (r
      ? i.includes(",") && !i.includes(".")
        ? (i = i.replace(",", "."))
        : (i = i.replace(/,/g, ""))
      : (i = i.replace(/,/g, "")),
    !i)
  )
    return null;
  let a = 1,
    o = r.toLowerCase();
  o === "k"
    ? (a = 1e3)
    : o === "m"
      ? (a = 1e6)
      : (o === "b" || o === "md") && (a = 1e9);
  let s = Number(i);
  return Number.isFinite(s) ? Math.round(s * a) : null;
}
var Q2 = new Set([
    "Song",
    "Video",
    "Episode",
    "Titre",
    "Chanson",
    "Vid\xE9o",
    "\xC9pisode",
  ]),
  Kg =
    /^\d[\d\s\u00a0\u202f.,]*\s*(?:Md|M|B|K|k|m|b)?\s*(?:de\s+|d['’])?(?:plays|views|lectures|vues|écoutes?)\b/i;
function Dc(t) {
  let e = (n) => {
    if (!n || typeof n != "object") return null;
    if (typeof n.musicVideoType == "string") return n.musicVideoType;
    if (Array.isArray(n)) {
      for (let i of n) {
        let r = e(i);
        if (r) return r;
      }
      return null;
    }
    for (let i of Object.values(n)) {
      let r = e(i);
      if (r) return r;
    }
    return null;
  };
  for (let n of t) {
    let i = e(n);
    if (i) return i;
  }
  return null;
}
function i0(t) {
  let e = t?.musicTwoRowItemRenderer,
    n = t?.musicResponsiveListItemRenderer,
    i = [
      e?.navigationEndpoint,
      n?.overlay,
      n?.flexColumns?.[0],
      t?.navigationEndpoint,
    ],
    r = Dc(i);
  return (
    r === "MUSIC_VIDEO_TYPE_OMV" ||
    r === "MUSIC_VIDEO_TYPE_UGC" ||
    r === "MUSIC_VIDEO_TYPE_OFFICIAL_SOURCE_MUSIC"
  );
}
function $i(t) {
  return Dc(t) === "MUSIC_VIDEO_TYPE_OMV";
}
const ARTIST_SEP_RE = /^(?:[•,&/+×x]|et|and|feat\.?|ft\.?|featuring|avec|with)$/i;
function cleanArtistToken(raw) {
  return String(raw || "")
    .replace(/^[\s,•&/+]+|[\s,•&/+]+$/g, "")
    .trim();
}
function isArtistSeparator(name) {
  let c = cleanArtistToken(name);
  return !c || ARTIST_SEP_RE.test(c);
}
function hasExplicitSubtitleBadge(renderer) {
  return U(renderer?.subtitleBadges).some(
    (b) => b?.musicInlineBadgeRenderer?.icon?.iconType === "MUSIC_EXPLICIT_BADGE",
  );
}
function isEditionVariantTitle(raw) {
  let t = String(raw || "").trim();
  if (!t) return !1;
  let edParen =
    /[\(\[][^()\[\]]*\b(deluxe|super\s*deluxe|r[eé][eé]dition|reedition|reissue|explicit|explicite|clean|remaster(?:ed)?|bonus(?:\s+track(?:s)?)?|expanded|complete|compl[eè]te|collector(?:'s)?|anniversary|anniversaire|special|sp[eé]ciale|platinum|platine|edition|édition|version|commentary)\b[^()\[\]]*[\)\]]/i;
  let edTrail =
    /(?:^|\s)(?:[-–—:]\s*)?(?:(?:super\s+)?deluxe(?:\s+(?:edition|édition|version))?|r[eé][eé]dition|reedition|reissue|version\s+explicite|explicit(?:\s+version)?|clean\s+version|(?:edition|édition)\s+(?:deluxe|compl[eè]te|sp[eé]ciale|collector|limit[eé]e?)|(?:expanded|complete|compl[eè]te|collector(?:'s)?|anniversary|special|sp[eé]ciale|platinum)\s+(?:edition|édition|version)|remaster(?:ed)?(?:\s+\d{4})?)\s*$/i;
  return edParen.test(t) || edTrail.test(t);
}
function normalizeAlbumBaseTitle(raw) {
  let t = String(raw || "").trim();
  if (!t) return "";
  let prev = "";
  for (let pass = 0; pass < 3 && t !== prev; pass += 1) {
    prev = t;
    t = t
      .replace(
        /\s*[\(\[][^()\[\]]*\b(deluxe|super\s*deluxe|r[eé][eé]dition|reedition|reissue|explicit|explicite|clean|remaster(?:ed)?|bonus(?:\s+track(?:s)?)?|expanded|complete|compl[eè]te|collector(?:'s)?|anniversary|anniversaire|special|sp[eé]ciale|platinum|platine|edition|édition|version|commentary)\b[^()\[\]]*[\)\]]\s*/gi,
        " ",
      )
      .replace(
        /(?:\s+[-–—:]\s*|\s+)(?:(?:super\s+)?deluxe(?:\s+(?:edition|édition|version))?|r[eé][eé]dition|reedition|reissue|version\s+explicite|explicit(?:\s+version)?|clean\s+version|(?:edition|édition)\s+(?:deluxe|compl[eè]te|sp[eé]ciale|collector|limit[eé]e?)|(?:expanded|complete|compl[eè]te|collector(?:'s)?|anniversary|special|sp[eé]ciale|platinum)\s+(?:edition|édition|version)|remaster(?:ed)?(?:\s+\d{4})?)\s*$/gi,
        " ",
      )
      .trim();
  }
  let out = t
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return (
    out ||
    String(raw || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
  );
}
const artistAlbumsRawCache = new Map();
function rememberArtistRawAlbums(artistId, albums) {
  if (!artistId || !Array.isArray(albums)) return;
  if (artistAlbumsRawCache.has(artistId)) artistAlbumsRawCache.delete(artistId);
  artistAlbumsRawCache.set(artistId, { albums, at: Date.now() });
  if (artistAlbumsRawCache.size > 60) {
    let first = artistAlbumsRawCache.keys().next().value;
    first && artistAlbumsRawCache.delete(first);
  }
}
function dedupeArtistAlbums(cards) {
  let groups = new Map();
  let order = [];
  for (let card of cards) {
    let key = normalizeAlbumBaseTitle(card?.title) || card?.target?.id || card?.title;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key).push(card);
  }
  return order.map((key) => {
    let list = groups.get(key);
    if (list.length === 1) {
      let { _explicit, ...rest } = list[0];
      return rest;
    }
    let best = list[0];
    let bestScore =
      (isEditionVariantTitle(best.title) ? 100 : 0) +
      (best._explicit ? 10 : 0) +
      String(best.title || "").length * 0.01;
    for (let k = 1; k < list.length; k += 1) {
      let c = list[k];
      let s =
        (isEditionVariantTitle(c.title) ? 100 : 0) +
        (c._explicit ? 10 : 0) +
        String(c.title || "").length * 0.01;
      if (s < bestScore) {
        best = c;
        bestScore = s;
      }
    }
    let { _explicit, ...clean } = best;
    return clean;
  });
}
function Hi(t) {
  return Ie(t)
    .filter((e) => {
      let n = Ba(e);
      return (
        n === "MUSIC_PAGE_TYPE_ARTIST" || n === "MUSIC_PAGE_TYPE_USER_CHANNEL"
      );
    })
    .map((e) => ({ name: cleanArtistToken(e.text ?? ""), id: $n(e) }))
    .filter((e) => !isArtistSeparator(e.name));
}
function Oa(t) {
  return Ie(t)
    .map((e) => ({ name: cleanArtistToken(e.text ?? ""), id: $n(e) }))
    .filter((e) => !isArtistSeparator(e.name));
}
function Bc(t) {
  let e = t?.browseEndpoint?.browseId;
  if (!e || typeof e != "string") return null;
  let n = Ba(t);
  if (n === "MUSIC_PAGE_TYPE_ALBUM" || n === "MUSIC_PAGE_TYPE_AUDIOBOOK")
    return { kind: "album", id: e };
  if (n === "MUSIC_PAGE_TYPE_ARTIST" || n === "MUSIC_PAGE_TYPE_USER_CHANNEL")
    return { kind: "artist", id: e };
  if (
    n === "MUSIC_PAGE_TYPE_PLAYLIST" ||
    n === "MUSIC_PAGE_TYPE_PODCAST_SHOW_DETAIL_PAGE"
  )
    return { kind: "playlist", id: e.startsWith("VL") ? e.slice(2) : e };
  if (!n) {
    if (e.startsWith("MPRE") || e.startsWith("FEmusic_album"))
      return { kind: "album", id: e };
    if (
      e.startsWith("VL") ||
      e.startsWith("PL") ||
      e.startsWith("RDCLAK") ||
      e.startsWith("MPSP") ||
      e.startsWith("LM") ||
      e.startsWith("OLAK") ||
      e.startsWith("SE")
    )
      return { kind: "playlist", id: e.startsWith("VL") ? e.slice(2) : e };
    if (e.startsWith("UC")) return { kind: "artist", id: e };
  }
  return null;
}
function r0(t) {
  return (t?.overlay || t?.thumbnailOverlay)?.musicItemThumbnailOverlayRenderer
    ?.content?.musicPlayButtonRenderer?.playNavigationEndpoint;
}
function J2(t) {
  for (let e of U(t?.menu?.menuRenderer?.items)) {
    let n =
      e?.menuNavigationItemRenderer?.navigationEndpoint?.watchEndpoint
        ?.videoId ??
      e?.menuServiceItemRenderer?.serviceEndpoint?.queueAddEndpoint?.queueTarget
        ?.videoId ??
      e?.menuServiceItemRenderer?.serviceEndpoint?.watchEndpoint?.videoId;
    if (typeof n == "string" && n.length > 0) return n;
  }
}
function ft(t) {
  if (!t) return null;
  let e = U(t.flexColumns),
    n = (m) => e[m]?.musicResponsiveListItemFlexColumnRenderer?.text,
    i = Z(n(0));
  if (!i) return null;
  let r =
    t?.playlistItemData?.videoId ??
    Ie(n(0)).find((m) => m?.navigationEndpoint?.watchEndpoint?.videoId)
      ?.navigationEndpoint?.watchEndpoint?.videoId ??
    t?.navigationEndpoint?.watchEndpoint?.videoId ??
    r0(t)?.watchEndpoint?.videoId ??
    t?.doubleTapCommand?.watchEndpoint?.videoId ??
    e
      .flatMap((m) => Ie(m?.musicResponsiveListItemFlexColumnRenderer?.text))
      .find((m) => m?.navigationEndpoint?.watchEndpoint?.videoId)
      ?.navigationEndpoint?.watchEndpoint?.videoId ??
    J2(t);
  if (!r) return null;
  let a = [],
    o = null,
    s = null,
    c = null,
    l = !0;
  for (let m = 1; m < e.length; m += 1) {
    let g = Ie(n(m));
    for (let v = 0; v < g.length; v += 1) {
      let x = g[v],
        y = x?.text ?? "",
        A = Ba(x),
        rawTrim = y.trim(),
        k = cleanArtistToken(y);
      (m === 1 &&
        l &&
        (rawTrim === "\u2022"
          ? (l = !1)
          : isArtistSeparator(k) ||
            (!A && Q2.has(k) && v === 0) ||
            ((!A ||
              A === "MUSIC_PAGE_TYPE_ARTIST" ||
              A === "MUSIC_PAGE_TYPE_USER_CHANNEL") &&
              !Nc(k) &&
              !Kg.test(k) &&
              a.push({ name: k, id: $n(x) })),
        l)) ||
        ((A === "MUSIC_PAGE_TYPE_ARTIST" ||
          A === "MUSIC_PAGE_TYPE_USER_CHANNEL") &&
        !isArtistSeparator(k) &&
        !a.some((S) => S.name === k)
          ? a.push({ name: k, id: $n(x) })
          : A === "MUSIC_PAGE_TYPE_ALBUM"
            ? (o = { name: y.trim(), id: $n(x) })
            : s === null && Nc(rawTrim)
              ? (s = Ma(rawTrim))
              : Kg.test(rawTrim) && (c = n0(rawTrim)));
    }
    l = !1;
  }
  let u =
    t?.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text
      ?.runs?.[0]?.text;
  if (typeof u == "string") {
    let m = Ma(u);
    m !== null && (s = m);
  }
  let d = Z(t?.index),
    f = d && /^\d+$/.test(d) ? Number(d) : void 0;
  return {
    id: r,
    title: i,
    artists: a,
    album: o,
    duration: s,
    thumbs: dt(t?.thumbnail?.musicThumbnailRenderer),
    trackNr: f,
    plays: c,
    musicVideo: $i([t?.overlay, t?.flexColumns?.[0]]),
  };
}
function on(t) {
  if (!t) return null;
  let e = Z(t.title);
  if (!e) return null;
  let n = Z(t.subtitle) || "",
    i = dt(t.thumbnailRenderer?.musicThumbnailRenderer),
    r =
      t.navigationEndpoint ||
      Ie(t.title).find((c) => c?.navigationEndpoint)?.navigationEndpoint,
    a = r0(t),
    o = Hi(t.subtitle),
    s = null;
  return (
    typeof r?.watchEndpoint?.videoId == "string"
      ? (s = {
          kind: "song",
          track: {
            id: r.watchEndpoint.videoId,
            title: e,
            artists: o.length
              ? o
              : n
                ? [{ name: n.split(" \u2022 ")[0], id: null }]
                : [],
            album: null,
            duration: null,
            thumbs: i,
            plays: null,
            musicVideo: $i([r]),
          },
        })
      : typeof r?.watchPlaylistEndpoint?.playlistId == "string"
        ? (s = { kind: "playlist", id: r.watchPlaylistEndpoint.playlistId })
        : (s = Bc(r)),
    !s && typeof a?.watchEndpoint?.videoId == "string"
      ? (s = {
          kind: "song",
          track: {
            id: a.watchEndpoint.videoId,
            title: e,
            artists: o.length
              ? o
              : n
                ? [{ name: n.split(" \u2022 ")[0], id: null }]
                : [],
            album: null,
            duration: null,
            thumbs: i,
            plays: null,
            musicVideo: $i([a]),
          },
        })
      : !s &&
        typeof a?.watchPlaylistEndpoint?.playlistId == "string" &&
        (s = { kind: "playlist", id: a.watchPlaylistEndpoint.playlistId }),
    s
      ? {
          title: e,
          subtitle: n,
          thumbs: i,
          target: s,
          round: s.kind === "artist",
          links: o,
        }
      : null
  );
}
function ja(t) {
  if (!t) return null;
  let e = t?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text,
    n =
      t.navigationEndpoint ||
      Ie(e).find((u) => u?.navigationEndpoint)?.navigationEndpoint,
    i = Bc(n);
  if (!i) return null;
  let r = (u) =>
      t?.flexColumns?.[u]?.musicResponsiveListItemFlexColumnRenderer?.text,
    a = Z(r(0));
  if (!a) return null;
  let o = r(1),
    c = Ie(o)
      .map((u) => u?.text ?? "")
      .join("")
      .split(" \u2022 ")
      .filter(Boolean);
  i.kind === "artist" && (c[0] === "Artist" || c[0] === "Artiste") && c.shift();
  let l = c.join(" \u2022 ");
  return (
    i.kind === "playlist"
      ? (l = ["Playlist", ...c.filter((u) => u !== "Playlist")].join(
          " \u2022 ",
        ))
      : i.kind === "artist" && c.length === 0 && (l = "Artiste"),
    {
      title: a,
      subtitle: l,
      thumbs: dt(t.thumbnail?.musicThumbnailRenderer),
      target: i,
      round: i.kind === "artist",
      links: Hi(o),
    }
  );
}
function Z2(t) {
  if (!t || typeof t.videoId != "string") return null;
  let e = Z(t.title);
  if (!e) return null;
  let n = t.longBylineText,
    i = Hi(n);
  if (i.length === 0) {
    let s = cleanArtistToken(Ie(n)[0]?.text);
    !isArtistSeparator(s) && i.push({ name: s, id: null });
  }
  let r = Ie(n).find((s) => Ba(s) === "MUSIC_PAGE_TYPE_ALBUM"),
    a = r ? { name: r.text ?? "", id: $n(r) } : null,
    o = Z(t.lengthText);
  return {
    id: t.videoId,
    title: e,
    artists: i,
    album: a,
    duration: o ? Ma(o) : null,
    thumbs: dt(t),
    plays: null,
    musicVideo: $i([t.navigationEndpoint]),
  };
}
function Le(t) {
  for (let n of U(t?.continuations)) {
    let i =
      n?.nextContinuationData?.continuation ||
      n?.reloadContinuationData?.continuation;
    if (i) return i;
  }
  let e = t?.continuationEndpoint;
  if (e) {
    let n =
      e?.continuationCommand?.token ||
      e?.nextContinuationData?.continuation ||
      e?.reloadContinuationData?.continuation;
    if (n) return n;
  }
  return null;
}
function a0(t, e = !1) {
  let n = t?.musicCarouselShelfRenderer;
  if (!n) return null;
  let i = n.header?.musicCarouselShelfBasicHeaderRenderer,
    r = Z(i?.title);
  if (!r) return null;
  let a = Z(i?.strapline),
    o = dt(i?.thumbnail?.musicThumbnailRenderer)[0]?.url ?? null,
    s = e ? U(n.contents) : U(n.contents).filter((u) => !i0(u));
  if (s.some((u) => !!u?.musicResponsiveListItemRenderer)) {
    let u = s
      .map((f) => ft(f?.musicResponsiveListItemRenderer))
      .filter((f) => f !== null);
    if (u.length === 0) return null;
    let d = Number(n.numItemsPerColumn || 4) || 4;
    return {
      title: r,
      strapline: a,
      strapThumb: o,
      kind: "songs",
      tracks: u,
      rows: d,
    };
  }
  let l = s
    .map((u) => on(u?.musicTwoRowItemRenderer))
    .filter((u) => u !== null);
  return l.length === 0
    ? null
    : { title: r, strapline: a, strapThumb: o, kind: "cards", cards: l };
}
function Uc(t, e = !1) {
  return U(t)
    .map((n) => a0(n, e))
    .filter((n) => n !== null);
}
async function eA(t) {
  let e = await $c(t).catch(() => null);
  if (!e) return [];
  let n = [];
  e.topSongs.length > 0 &&
    n.push({
      title: "S\xE9lection rapide",
      strapline: "TENDANCES SUR YOUTUBE MUSIC",
      strapThumb: null,
      kind: "songs",
      tracks: e.topSongs.slice(0, 20),
      rows: 4,
    });
  let i = e.newAlbums.find(
    (o) =>
      o.target.kind === "playlist" &&
      ["RELEASED", "NOUVEAUT\xC9S"].includes(o.title.toUpperCase()),
  );
  const loc = getReqLocale();
  const expLbl = {
    fr: { nr: "Nouvelles sorties", nrSub: "Nouvelle sortie", charts: "Classements et playlists \xE0 la une", disc: "\xC0 d\xE9couvrir" },
    en: { nr: "New releases", nrSub: "New release", charts: "Charts & featured playlists", disc: "Discover" },
    es: { nr: "Nuevos lanzamientos", nrSub: "Nuevo lanzamiento", charts: "Listas y playlists destacadas", disc: "Descubrir" },
    pt: { nr: "Novos lançamentos", nrSub: "Novo lançamento", charts: "Paradas e playlists em destaque", disc: "Descobrir" },
  }[loc.hl] || { nr: "Nouvelles sorties", nrSub: "Nouvelle sortie", charts: "Classements et playlists \xE0 la une", disc: "\xC0 d\xE9couvrir" };
  if (i && i.target.kind === "playlist") {
    let o = await cn(i.target.id, void 0, t).catch(() => null);
    o &&
      o.tracks.length > 0 &&
      n.push({
        title: expLbl.nr,
        strapline: "NOUVEAUT\xC9S \u2022 YOUTUBE MUSIC",
        strapThumb: null,
        kind: "cards",
        cards: o.tracks
          .slice(0, 14)
          .map((s) => ({
            title: s.title,
            subtitle:
              s.artists.map((c) => c.name).join(", ") || expLbl.nrSub,
            thumbs: s.thumbs,
            target: { kind: "song", track: s },
            round: !1,
            links: s.artists,
          })),
      });
  }
  (e.charts.length > 0 &&
    n.push({
      title: expLbl.charts,
      strapline: null,
      strapThumb: null,
      kind: "cards",
      cards: e.charts,
    }),
    e.newAlbums.length > 0 &&
      n.push({
        title: expLbl.disc,
        strapline: null,
        strapThumb: null,
        kind: "cards",
        cards: e.newAlbums,
      }));
  let r = await se(
      "browse",
      {
        browseId: "FEmusic_charts",
        params: "sgYPRkVtdXNpY19leHBsb3Jl",
        formData: { selectedValues: [loc.gl] },
      },
      t,
    ).catch(() => null),
    a = [];
  for (let o of U(
    r?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
      ?.content?.sectionListRenderer?.contents,
  )) {
    for (let s of U(o?.musicCarouselShelfRenderer?.contents)) {
      let c = ja(s?.musicResponsiveListItemRenderer);
      if (c && c.target.kind === "artist" && (a.push(c), a.length >= 16)) break;
    }
    if (a.length >= 16) break;
  }
  return (
    a.length > 0 &&
      n.push({
        title: "Artistes populaires sur YouTube Music",
        strapline: null,
        strapThumb: null,
        kind: "cards",
        cards: a,
      }),
    n
  );
}
async function o0(t, e) {
  if (t?.startsWith("discover:")) {
    let c = await Fa(t, e);
    return { chips: [], shelves: c.shelves, continuation: null };
  }
  let n = { browseId: "FEmusic_home" };
  t && (n.params = t);
  let r = (await se("browse", n, e))?.contents
      ?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer,
    a = U(r?.header?.chipCloudRenderer?.chips)
      .map((c) => {
        let l = c?.chipCloudChipRenderer;
        if (!l) return null;
        let u = Z(l.text);
        if (!u) return null;
        let d = !!l.isSelected,
          f = d ? l.onDeselectedCommand : l.navigationEndpoint;
        return {
          title: u,
          params: f?.browseEndpoint?.params ?? null,
          selected: d,
        };
      })
      .filter((c) => c !== null),
    o = Uc(r?.contents, !1);
  if (!(
    o.some((c) => c.kind === "songs") ||
    o.filter((c) => !c.title.toLowerCase().includes("podcast")).length >= 2
  )) {
    let c = a.find((l) => l.selected);
    c
      ? (o = (await Fa(`discover:${c.title}`, e)).shelves)
      : t || (o = [...(await eA(e)), ...o.filter((u) => u.kind === "songs")]);
  }
  return { chips: a, shelves: o, continuation: Le(r) };
}
async function s0(t, e) {
  let i = (await se("browse", { continuation: t }, e))?.continuationContents
    ?.sectionListContinuation;
  return { chips: [], shelves: Uc(i?.contents, !1), continuation: Le(i) };
}
async function Fa(t, e) {
  if (t.startsWith("discover:")) {
    let a = t.slice(9).trim() || "Musique",
      o = await Hc(`${a} mix`, e),
      s = [];
    return (
      o.tracks.length > 0 &&
        s.push({
          title: `S\xE9lection ${a}`,
          strapline: "MIX YOUTUBE MUSIC",
          strapThumb: null,
          kind: "songs",
          tracks: o.tracks.slice(0, 16),
          rows: 4,
        }),
      o.playlists.length > 0 &&
        s.push({
          title: `Playlists ${a}`,
          strapline: null,
          strapThumb: null,
          kind: "cards",
          cards: o.playlists,
        }),
      o.artists.length > 0 &&
        s.push({
          title: `Artistes \xB7 ${a}`,
          strapline: null,
          strapThumb: null,
          kind: "cards",
          cards: o.artists,
        }),
      o.albums.length > 0 &&
        s.push({
          title: "Albums",
          strapline: null,
          strapThumb: null,
          kind: "cards",
          cards: o.albums,
        }),
      { title: a, shelves: s }
    );
  }
  let n = await se(
      "browse",
      { browseId: "FEmusic_moods_and_genres_category", params: t },
      e,
    ),
    i =
      Z(n?.header?.musicHeaderRenderer?.title) ||
      Z(n?.header?.musicVisualHeaderRenderer?.title) ||
      "Ambiances et genres",
    r =
      n?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer?.contents;
  return { title: i, shelves: Uc(r) };
}
var tA = [
  {
    title: "\xC9nergie",
    params: "discover:\xC9nergie hits",
    stripeColor: "#ff4d4f",
  },
  {
    title: "Bonne humeur",
    params: "discover:Bonne humeur",
    stripeColor: "#ff9c1a",
  },
  {
    title: "D\xE9tente",
    params: "discover:D\xE9tente chill",
    stripeColor: "#3ec6ff",
  },
  {
    title: "Concentration",
    params: "discover:Concentration instrumental",
    stripeColor: "#8c6eff",
  },
  { title: "Sport", params: "discover:Sport workout", stripeColor: "#ff2f6e" },
  {
    title: "F\xEAte",
    params: "discover:F\xEAte dance",
    stripeColor: "#d946ef",
  },
  {
    title: "Pour la route",
    params: "discover:Route musique",
    stripeColor: "#22c55e",
  },
  {
    title: "Romance",
    params: "discover:Romance chansons",
    stripeColor: "#f43f5e",
  },
  {
    title: "Triste",
    params: "discover:Triste acoustique",
    stripeColor: "#60a5fa",
  },
  {
    title: "Sommeil",
    params: "discover:Sommeil ambient",
    stripeColor: "#6366f1",
  },
  { title: "Pop", params: "discover:Pop hits", stripeColor: "#ec4899" },
  {
    title: "Hip-Hop & Rap",
    params: "discover:Rap Hip Hop",
    stripeColor: "#f59e0b",
  },
  {
    title: "\xC9lectro",
    params: "discover:\xC9lectro house",
    stripeColor: "#06b6d4",
  },
  { title: "Rock", params: "discover:Rock", stripeColor: "#ef4444" },
  { title: "R&B", params: "discover:R&B soul", stripeColor: "#a855f7" },
  { title: "Jazz", params: "discover:Jazz", stripeColor: "#eab308" },
];
async function $c(t) {
  let [e, n, i, r] = await Promise.all([
      se(
        "browse",
        {
          browseId: "FEmusic_charts",
          params: "sgYPRkVtdXNpY19leHBsb3Jl",
          formData: { selectedValues: ["FR"] },
        },
        t,
      ).catch(() => null),
      se("browse", { browseId: "FEmusic_new_releases_albums" }, t).catch(
        () => null,
      ),
      se("browse", { browseId: "FEmusic_new_releases" }, t).catch(() => null),
      se("browse", { browseId: "FEmusic_explore" }, t).catch(() => null),
    ]),
    a = U(
      e?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer?.contents,
    ),
    o = [],
    s = [];
  for (let d of a)
    for (let f of U(d?.musicCarouselShelfRenderer?.contents)) {
      let m = on(f?.musicTwoRowItemRenderer);
      if (m) {
        m.target.kind === "playlist" && s.push(m);
        continue;
      }
      let g = f?.musicResponsiveListItemRenderer;
      if (g && o.length < 40) {
        let v = ft(g);
        v && o.push(v);
      }
    }
  if (o.length === 0 && r) {
    let d = U(
      r?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer?.contents,
    );
    for (let f of d) {
      let m = a0(f, !0);
      if (m?.kind === "songs") {
        o.push(...m.tracks);
        break;
      }
    }
  }
  let c = [],
    l = (d) => {
      for (let f of d) {
        for (let m of U(f?.gridRenderer?.items)) {
          let g = on(m?.musicTwoRowItemRenderer);
          g && c.push(g);
        }
        for (let m of U(f?.musicCarouselShelfRenderer?.contents)) {
          let g = on(m?.musicTwoRowItemRenderer);
          g && g.target.kind !== "playlist" && c.push(g);
        }
      }
    };
  (n &&
    l(
      U(
        n?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
          ?.content?.sectionListRenderer?.contents,
      ),
    ),
    c.length === 0 &&
      i &&
      l(
        U(
          i?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
            ?.content?.sectionListRenderer?.contents,
        ),
      ));
  let u = [];
  if (r) {
    let d = U(
      r?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer?.contents,
    );
    for (let f of d) {
      let m = U(f?.musicCarouselShelfRenderer?.contents);
      for (let g of m) {
        let v = g?.musicNavigationButtonRenderer;
        if (!v) continue;
        let x = Z(v.buttonText),
          y = v.clickCommand?.browseEndpoint?.params;
        if (!x || !y) continue;
        let A = v.solid?.leftStripeColor,
          k = "#FF0033";
        (typeof A == "number" &&
          (k = `#${(A & 16777215).toString(16).padStart(6, "0")}`),
          u.push({ title: x, params: y, stripeColor: k }));
      }
    }
  }
  return { newAlbums: c, charts: s, topSongs: o, moods: u.length > 0 ? u : tA };
}
async function c0(t, e) {
  let n = await se("music/get_search_suggestions", { input: t }, e),
    i = U(n?.contents?.[0]?.searchSuggestionsSectionRenderer?.contents),
    r = [];
  for (let a of i) {
    let o = a?.historySuggestionRenderer,
      s = o || a?.searchSuggestionRenderer;
    if (!s) continue;
    let c = Z(s.suggestion);
    c &&
      r.push({
        text: c,
        isHistory: !!o,
        forgetToken:
          o?.serviceEndpoint?.feedbackEndpoint?.feedbackToken ?? null,
      });
  }
  return r;
}
var Un = {
  songs: "EgWKAQIIAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D",
  videos: "EgWKAQIQAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D",
  episodes: "EgWKAQJIAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D",
  albums: "EgWKAQIYAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D",
  artists: "EgWKAQIgAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D",
  playlists: "EgeKAQQoADgBahIQAxAEEAkQDhAKEAUQERAQEBU%3D",
};
async function rn(t, e, n) {
  let i = { query: t };
  e && (i.params = e);
  let r = await se("search", i, n);
  return U(
    r?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer?.contents,
  );
}
function Tc(t) {
  let e = null,
    n = null,
    i = [];
  for (let r of t) {
    let a = r?.musicCardShelfRenderer;
    if (a) {
      let o = Z(a.title),
        s = Z(a.subtitle) || "",
        c = dt(a.thumbnail?.musicThumbnailRenderer),
        l = a.onTap || Ie(a.title)[0]?.navigationEndpoint;
      if (o)
        if (typeof l?.watchEndpoint?.videoId == "string")
          n = {
            id: l.watchEndpoint.videoId,
            title: o,
            artists: Hi(a.subtitle),
            album: null,
            duration: null,
            thumbs: c,
            plays: null,
            musicVideo: $i([l]),
          };
        else {
          let u = Bc(l);
          u &&
            (e = {
              title: o,
              subtitle: s,
              thumbs: c,
              target: u,
              round: u.kind === "artist",
              links: Hi(a.subtitle),
            });
        }
      for (let u of U(a.contents))
        u?.musicResponsiveListItemRenderer &&
          i.push(u.musicResponsiveListItemRenderer);
    }
    for (let o of U(r?.musicShelfRenderer?.contents))
      o?.musicResponsiveListItemRenderer &&
        i.push(o.musicResponsiveListItemRenderer);
    for (let o of U(r?.itemSectionRenderer?.contents))
      o?.musicResponsiveListItemRenderer &&
        i.push(o.musicResponsiveListItemRenderer);
  }
  return { topCard: e, topTrack: n, listRenderers: i };
}
function nA(t) {
  let e = new Set(),
    n = [],
    i = Math.max(0, ...t.map((r) => r.length));
  for (let r = 0; r < i; r += 1)
    for (let a of t) {
      let o = a[r];
      o && !e.has(o.id) && (e.add(o.id), n.push(o));
    }
  return n;
}
function Ic(t) {
  let e = new Set(),
    n = [];
  for (let i of t) {
    let r =
      i.target.kind === "song"
        ? `s:${i.target.track.id}`
        : i.target.kind === "mood"
          ? `m:${i.target.params}`
          : `${i.target.kind}:${i.target.id}`;
    e.has(r) || (e.add(r), n.push(i));
  }
  return n;
}
async function Hc(t, e) {
  let [n, i, r, a, o, s, c] = await Promise.all([
      rn(t, Un.songs, e).catch(() => []),
      rn(t, Un.videos, e).catch(() => []),
      rn(t, Un.episodes, e).catch(() => []),
      rn(t, Un.albums, e).catch(() => []),
      rn(t, Un.artists, e).catch(() => []),
      rn(t, Un.playlists, e).catch(() => []),
      rn(t, void 0, e).catch(() => []),
    ]),
    l = (I) =>
      Tc(I)
        .listRenderers.map((N) => ft(N))
        .filter((N) => N !== null),
    u = (I) =>
      Tc(I)
        .listRenderers.map((N) => ja(N))
        .filter((N) => N !== null),
    d = l(n),
    f = l(i),
    m = l(r),
    g = Tc(c),
    v = [
      ...(g.topTrack ? [g.topTrack] : []),
      ...g.listRenderers.map((I) => ft(I)).filter((I) => I !== null),
    ],
    x = [
      ...(g.topCard ? [g.topCard] : []),
      ...g.listRenderers.map((I) => ja(I)).filter((I) => I !== null),
    ],
    y = nA([
      d,
      v,
      d.length > 0 ? f.slice(0, 8) : f.slice(0, 20),
      m.slice(0, 4),
    ]),
    A = Ic([...u(a), ...x.filter((I) => I.target.kind === "album")]),
    k = Ic([...x.filter((I) => I.target.kind === "artist"), ...u(o)]),
    S = Ic([...u(s), ...x.filter((I) => I.target.kind === "playlist")]);
  return { query: t, tracks: y, albums: A, artists: k, playlists: S };
}
function l0(t) {
  let e = U(t?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents);
  for (let n of e) {
    let i =
      n?.musicResponsiveHeaderRenderer ||
      n?.musicEditablePlaylistDetailHeaderRenderer?.header
        ?.musicResponsiveHeaderRenderer ||
      n?.musicEditablePlaylistDetailHeaderRenderer?.header
        ?.musicDetailHeaderRenderer ||
      n?.musicDetailHeaderRenderer;
    if (i) return i;
  }
  return null;
}
async function iA(t) {
  try {
    let e = "1.73.21",
      n = await fetch(
        "https://youtubei.googleapis.com/youtubei/v1/next?prettyPrint=false",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": `com.google.android.apps.youtube.vr.pico/${e} (Linux; U; Android 10; A8110 Build/QKQ1) gzip`,
            "X-YouTube-Client-Name": "28",
            "X-YouTube-Client-Version": e,
          },
          body: JSON.stringify({
            context: {
              client: {
                clientName: "ANDROID_VR",
                clientVersion: e,
                deviceMake: "Pico",
                deviceModel: "A8110",
                osName: "Android",
                osVersion: "10",
                androidSdkVersion: 29,
                hl: "en",
                gl: "US",
              },
            },
            playlistId: t,
            contentCheckOk: !0,
            racyCheckOk: !0,
          }),
          signal: AbortSignal.timeout(7e3),
        },
      );
    if (!n.ok) return null;
    let r = (await n.json())?.contents?.singleColumnWatchNextResults?.playlist
      ?.playlist;
    if (!String(r?.title || "").startsWith("Album")) return null;
    let a = U(r?.contents),
      o = [];
    for (let s of a) {
      let c = s?.playlistPanelVideoRenderer,
        l = Z(c?.title);
      if (!c?.videoId || !l) return null;
      let u = Z(c?.lengthText);
      o.push({ id: c.videoId, title: l, duration: u ? Ma(u) : null });
    }
    return o;
  } catch {
    return null;
  }
}
async function u0(t, e) {
  let i = (await se("browse", { browseId: t }, e))?.contents
      ?.twoColumnBrowseResultsRenderer,
    r = l0(i);
  if (!r) throw new Error("Album introuvable");
  let a = Z(r.title);
  if (!a) throw new Error("Album vide");
  let o = Ie(r.subtitle)
      .map((N) => String(N?.text ?? ""))
      .filter((N) => N.trim() !== "\u2022"),
    s = o[0] || "Album",
    c = [...o].reverse().find((N) => /^\d{4}$/.test(N)),
    l = Oa(r.straplineTextOne),
    u = l.map((N) => N.name).join(", "),
    d = [s, u || null, c || null].filter(Boolean).join(" \u2022 "),
    f = dt(
      r.thumbnail?.musicThumbnailRenderer ||
        r.thumbnail?.croppedSquareThumbnailRenderer,
    ),
    m = { name: a, id: t },
    g = i?.secondaryContents?.sectionListRenderer,
    v = U(g?.contents),
    x = p0(v),
    y = [],
    otherVersions = [],
    seenOtherIds = new Set([t]);
  for (let N of v) {
    let mc = N?.musicCarouselShelfRenderer;
    if (!mc) continue;
    let hdr = Z(mc.header?.musicCarouselShelfBasicHeaderRenderer?.title) || "";
    let isOtherShelf = /\b(version|autres|other|edition|édition|deluxe|reedition|réédition)\b/i.test(hdr);
    for (let G of U(mc.contents)) {
      let B = on(G?.musicTwoRowItemRenderer);
      if (
        B &&
        B.target?.kind === "album" &&
        B.target.id &&
        !seenOtherIds.has(B.target.id) &&
        (isOtherShelf ||
          (normalizeAlbumBaseTitle(B.title) &&
            normalizeAlbumBaseTitle(B.title) === normalizeAlbumBaseTitle(a)))
      ) {
        seenOtherIds.add(B.target.id);
        otherVersions.push({
          ...B,
          subtitle: B.subtitle || ["Album", u || null].filter(Boolean).join(" \u2022 "),
          links: B.links.length ? B.links : l,
        });
      }
    }
  }
  for (let N of x) {
    let q = N?.musicShelfRenderer || N?.musicPlaylistShelfRenderer;
    q && y.push(...U(q.contents));
  }
  let A = [],
    k = [];
  for (let N of y) {
    let q = ft(N?.musicResponsiveListItemRenderer);
    q &&
      (q.thumbs.length === 0 && (q.thumbs = f),
      q.artists.length === 0 && (q.artists = l),
      q.album || (q.album = m),
      i0(N) && k.push(A.length),
      A.push(q));
  }
  let S =
    nt(y) ||
    x
      .map((N) => Le(N?.musicShelfRenderer || N?.musicPlaylistShelfRenderer))
      .find(Boolean) ||
    nt(v) ||
    Le(g) ||
    null;
  if (S) {
    let N = new Set(),
      q = Date.now(),
      z = 1;
    for (; S && !N.has(S) && z < 12 && Date.now() - q < 8e3;) {
      N.add(S);
      try {
        let G = await se("browse", { continuation: S }, e),
          B = d0(G);
        z += 1;
        for (let $ of B.tracks)
          ($.thumbs.length === 0 && ($.thumbs = f),
            $.artists.length === 0 && ($.artists = l),
            $.album || ($.album = m),
            A.push($));
        if (
          !B.continuation ||
          N.has(B.continuation) ||
          (B.tracks.length === 0 && !B.continuation)
        ) {
          S = null;
          break;
        }
        S = B.continuation;
      } catch {
        break;
      }
    }
  }
  let I = null;
  for (let N of U(r.buttons)) {
    let q = N?.musicPlayButtonRenderer?.playNavigationEndpoint,
      z =
        q?.watchPlaylistEndpoint?.playlistId ||
        q?.watchEndpoint?.playlistId ||
        N?.downloadButtonRenderer?.command?.offlinePlaylistEndpoint?.playlistId;
    if (z) {
      I = z;
      break;
    }
  }
  if (k.length > 0 && I?.startsWith("OLAK")) {
    let N = await iA(I);
    if (N && N.length === A.length) {
      let q = (z) =>
        z
          .replace(/\s*[\[(](feat|ft\.|featuring).*?[\])]\s*$/i, "")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
      for (let z of k) {
        let G = N[z],
          B = A[z];
        G &&
          B &&
          B.id !== G.id &&
          q(B.title) === q(G.title) &&
          ((B.omvVideoId = B.id),
          (B.id = G.id),
          (B.duration = G.duration ?? B.duration),
          (B.musicVideo = !1));
      }
    }
  }
  let primaryArtistId = l[0]?.id;
  if (primaryArtistId && normalizeAlbumBaseTitle(a)) {
    let cachedArt = artistAlbumsRawCache.get(primaryArtistId);
    if (!cachedArt || Date.now() - cachedArt.at > 6e5) {
      if (otherVersions.length === 0) {
        await Promise.race([
          v0(primaryArtistId, e).catch(() => null),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
        cachedArt = artistAlbumsRawCache.get(primaryArtistId);
      }
    }
    let targetBase = normalizeAlbumBaseTitle(a);
    for (let card of cachedArt?.albums || []) {
      let cid = card?.target?.id;
      if (!cid || seenOtherIds.has(cid)) continue;
      if (normalizeAlbumBaseTitle(card.title) === targetBase) {
        seenOtherIds.add(cid);
        let { _explicit, ...cleanCard } = card;
        otherVersions.push(cleanCard);
      }
    }
  }
  return {
    id: t,
    isAlbum: !0,
    saveId: I,
    title: a,
    subtitle: d,
    artists: l,
    description: Z(r.description?.musicDescriptionShelfRenderer?.description),
    thumbs: f,
    tracks: A,
    count: A.length,
    owned: !1,
    continuation: S,
    otherVersions,
  };
}
function nt(t) {
  for (let e of t) {
    let n = e?.continuationItemRenderer?.continuationEndpoint,
      i =
        n?.continuationCommand?.token ||
        n?.nextContinuationData?.continuation ||
        n?.reloadContinuationData?.continuation;
    if (i) return i;
    for (let r of U(n?.commandExecutorCommand?.commands)) {
      let a =
        r?.continuationCommand?.token ||
        r?.nextContinuationData?.continuation ||
        r?.reloadContinuationData?.continuation;
      if (a) return a;
    }
  }
  return null;
}
function p0(t) {
  let e = [];
  for (let n of t)
    if (
      !(!n || typeof n != "object") &&
      ((n.musicPlaylistShelfRenderer || n.musicShelfRenderer) && e.push(n),
      n.itemSectionRenderer)
    )
      for (let i of U(n.itemSectionRenderer.contents))
        (i?.musicPlaylistShelfRenderer || i?.musicShelfRenderer) && e.push(i);
  return e;
}
function isSuggestionMusicShelf(shelf) {
  let hdr = (
    Z(shelf?.title) ||
    Z(shelf?.header?.musicSideAlignedShelfHeaderRenderer?.title) ||
    ""
  ).toLowerCase();
  return /\b(suggest|recommand|recommended|related|similair)\b/.test(hdr);
}
function Mc(t) {
  let e = p0(t),
    n =
      e.find((a) => a?.musicPlaylistShelfRenderer) ||
      e.find((a) => a?.musicShelfRenderer && !isSuggestionMusicShelf(a.musicShelfRenderer));
  let r = n?.musicPlaylistShelfRenderer || n?.musicShelfRenderer || null;
  return r ? { shelf: r, containerToken: null } : null;
}
function d0(t) {
  let e = [],
    n = null,
    i = (o, s) => {
      for (let c of o)
        if (!(!c || typeof c != "object")) {
          if (c.musicResponsiveListItemRenderer) {
            let l = ft(c.musicResponsiveListItemRenderer);
            l && e.push(l);
          } else if (c.continuationItemRenderer) {
            let l = nt([c]);
            l && !n && (n = l);
          } else if (c.itemSectionRenderer)
            i(U(c.itemSectionRenderer.contents), c.itemSectionRenderer);
          else if (c.musicPlaylistShelfRenderer) {
            let l = c.musicPlaylistShelfRenderer;
            i(U(l.contents), l);
          } else if (c.musicShelfRenderer && !isSuggestionMusicShelf(c.musicShelfRenderer)) {
            let l = c.musicShelfRenderer;
            i(U(l.contents), l);
          }
        }
      if (s && !n) {
        let c = Le(s);
        c && (n = c);
      }
    };
  for (let o of U(t?.onResponseReceivedActions)) {
    let s = o?.appendContinuationItemsAction?.continuationItems;
    s && i(U(s));
    let c = o?.reloadContinuationItemsCommand?.continuationItems;
    c && i(U(c));
  }
  let r =
    t?.continuationContents?.musicPlaylistShelfContinuation ||
    t?.continuationContents?.musicShelfContinuation;
  r && i(U(r.contents), r);
  let a = t?.continuationContents?.sectionListContinuation;
  if (a) {
    let o = U(a.contents),
      plOnly = p0(o).find((x) => x?.musicPlaylistShelfRenderer)?.musicPlaylistShelfRenderer;
    plOnly && i(U(plOnly.contents), plOnly);
  }
  return { tracks: e, continuation: n };
}
function zi(t) {
  let e = String(t || "")
    .trim()
    .replace(/^VL/, "");
  return e === "LM" || e === "FEmusic_liked_videos";
}
function Rc(t, e) {
  let n = zi(e),
    i = n ? "LM" : e,
    r = t?.contents?.twoColumnBrowseResultsRenderer;
  if (r) {
    let S = l0(r),
      I = r?.secondaryContents?.sectionListRenderer,
      N = U(I?.contents),
      q = Mc(N);
    if (!q && N.some((me) => me?.messageRenderer) && !S)
      return { data: null, authMessage: !0 };
    if (!S && !q) return { data: null, authMessage: !1 };
    let G = Z(S?.title) || (n ? "Titres aim\xE9s" : "");
    if (!G) return { data: null, authMessage: !1 };
    let B = q?.shelf,
      $ = U(B?.contents),
      K = $.map((me) => ft(me?.musicResponsiveListItemRenderer)).filter(
        (me) => me !== null,
      ),
      ee = nt($) || Le(B) || null,
      re = S?.facepile?.avatarStackViewModel,
      D = [];
    (re?.text?.content &&
      D.push({
        name: re.text.content,
        id:
          re?.rendererContext?.commandContext?.onTap?.innertubeCommand
            ?.browseEndpoint?.browseId ?? null,
      }),
      D.push(...Oa(S?.straplineTextOne)),
      D.length === 0 &&
        D.push(...Oa(S?.subtitle).filter((me) => me.id !== null)));
    let W = [...Ie(S?.secondSubtitle), ...Ie(S?.subtitle)]
        .map((me) => String(me?.text ?? ""))
        .find((me) =>
          [
            "song",
            "track",
            "episode",
            "video",
            "titre",
            "chanson",
            "vid\xE9o",
            "\xE9pisode",
          ].some((xn) => me.toLowerCase().includes(xn)),
        )
        ?.match(/[\d\s\u00a0\u202f.,]+/)?.[0]
        ?.replace(/[\u00a0\u202f\s.,]/g, ""),
      V =
        W !== void 0 && W.length > 0 && /^\d+$/.test(W)
          ? Math.max(K.length, Number(W))
          : K.length,
      ce = [];
    (D[0]?.name && ce.push(D[0].name),
      V > 0
        ? ce.push(`${V} ${V === 1 ? "titre" : "titres"}`)
        : n && ce.push("Playlist officielle \u2022 YouTube Music"));
    let Ae =
        S?.thumbnail?.musicThumbnailRenderer ||
        S?.thumbnail?.croppedSquareThumbnailRenderer,
      It = U(r?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents),
      Pe =
        n || It.some((me) => !!me?.musicEditablePlaylistDetailHeaderRenderer);
    return {
      authMessage: !1,
      data: {
        id: i,
        isAlbum: !1,
        saveId: null,
        title: G,
        subtitle: ce.join(" \u2022 "),
        artists: D.filter((me) => me.id !== null),
        description: Z(
          S?.description?.musicDescriptionShelfRenderer?.description,
        ),
        thumbs: dt(Ae),
        tracks: K,
        count: V,
        owned: Pe,
        continuation: ee,
      },
    };
  }
  let a =
      t?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer,
    o = U(a?.contents),
    s = Mc(o),
    c = o.some((S) => S?.messageRenderer);
  if (!s) return { data: null, authMessage: c };
  let l =
      t?.header?.musicDetailHeaderRenderer ||
      t?.header?.musicEditablePlaylistDetailHeaderRenderer?.header
        ?.musicDetailHeaderRenderer ||
      t?.header?.musicEditablePlaylistDetailHeaderRenderer?.header
        ?.musicResponsiveHeaderRenderer ||
      t?.header?.musicHeaderRenderer,
    u = s.shelf,
    d = U(u?.contents),
    f = d
      .map((S) => ft(S?.musicResponsiveListItemRenderer))
      .filter((S) => S !== null),
    m = nt(d) || Le(u) || null,
    g = Z(l?.title) || (n ? "Titres aim\xE9s" : "");
  if (!g) return { data: null, authMessage: !1 };
  let x = [...Ie(l?.secondSubtitle), ...Ie(l?.subtitle)]
      .map((S) => String(S?.text ?? ""))
      .find((S) =>
        [
          "song",
          "track",
          "episode",
          "video",
          "titre",
          "chanson",
          "vid\xE9o",
          "\xE9pisode",
        ].some((I) => S.toLowerCase().includes(I)),
      )
      ?.match(/[\d\s\u00a0\u202f.,]+/)?.[0]
      ?.replace(/[\u00a0\u202f\s.,]/g, ""),
    y =
      x !== void 0 && x.length > 0 && /^\d+$/.test(x)
        ? Math.max(f.length, Number(x))
        : f.length,
    A =
      l?.thumbnail?.croppedSquareThumbnailRenderer ||
      l?.thumbnail?.musicThumbnailRenderer,
    k = Oa(l?.subtitle).filter((S) => S.id !== null);
  return {
    authMessage: !1,
    data: {
      id: i,
      isAlbum: !1,
      saveId: null,
      title: g,
      subtitle:
        Z(l?.subtitle) ||
        (y > 0
          ? `${y} ${y === 1 ? "titre" : "titres"}`
          : "Playlist officielle \u2022 YouTube Music"),
      artists: k,
      description: Z(l?.description),
      thumbs: dt(A),
      tracks: f,
      count: y,
      owned: n || !!t?.header?.musicEditablePlaylistDetailHeaderRenderer,
      continuation: m,
    },
  };
}
async function cn(t, e, n) {
  let i = t.startsWith("VL") ? t.slice(2) : t,
    r = zi(i),
    a = r ? "LM" : i,
    o = mt(n);
  if (r && !o.cookie?.trim()) {
    let u = new Error(
      "Connectez votre compte Google pour acc\xE9der \xE0 vos titres aim\xE9s YouTube Music.",
    );
    throw ((u.status = 401), u);
  }
  if (e) {
    let u = await se("browse", { continuation: e }, n),
      d = d0(u),
      f = d.continuation && d.continuation !== e ? d.continuation : null;
    return {
      id: a,
      isAlbum: !1,
      saveId: null,
      title: "",
      subtitle: "",
      artists: [],
      description: null,
      thumbs: [],
      tracks: d.tracks,
      count: null,
      owned: r,
      continuation: f,
    };
  }
  if (r) {
    let u = await se("browse", { browseId: "VLLM" }, n),
      d = Rc(u, "LM");
    if (d.data) return d.data;
    let f = await se("browse", { browseId: "FEmusic_liked_videos" }, n).catch(
      () => null,
    );
    if (f) {
      let m = Rc(f, "LM");
      if (m.data) return m.data;
      if (m.authMessage) {
        let g = new Error(
          "Session Google expir\xE9e. Reconnectez votre compte pour synchroniser vos titres aim\xE9s.",
        );
        throw ((g.status = 401), g);
      }
    }
    if (d.authMessage) {
      let m = new Error(
        "Session Google expir\xE9e. Reconnectez votre compte pour synchroniser vos titres aim\xE9s.",
      );
      throw ((m.status = 401), m);
    }
    throw new Error(
      "Playlist Titres aim\xE9s introuvable sur ce compte YouTube Music.",
    );
  }
  let s = i.startsWith("MPSP") || i.startsWith("FE") ? i : `VL${i}`,
    c = await se("browse", { browseId: s }, n),
    l = Rc(c, i);
  if (!l.data) throw new Error("Playlist introuvable");
  return l.data;
}
async function f0(t, e, n = {}) {
  let i = Math.max(1, n.maxPages ?? 30),
    r = Math.max(1500, n.budgetMs ?? 15e3),
    a = Date.now(),
    o = await cn(t, void 0, e),
    s = [...o.tracks],
    c = new Set(),
    l = o.continuation,
    u = 1;
  for (; l && !c.has(l) && u < i && Date.now() - a < r;) {
    c.add(l);
    try {
      let d = await cn(o.id, l, e);
      if (
        ((u += 1),
        d.tracks.length > 0 && s.push(...d.tracks),
        !d.continuation ||
          c.has(d.continuation) ||
          (d.tracks.length === 0 && !d.continuation))
      ) {
        l = null;
        break;
      }
      l = d.continuation;
    } catch {
      break;
    }
  }
  return {
    ...o,
    tracks: s,
    count: o.count !== null ? Math.max(o.count, s.length) : s.length,
    continuation: l,
  };
}
async function zc(t, e = {}) {
  let n = mt(t);
  if (!n.cookie?.trim()) {
    let f = new Error(
      "Connectez votre compte Google pour synchroniser vos titres aim\xE9s YouTube Music.",
    );
    throw ((f.status = 401), f);
  }
  let i = Math.max(1, e.maxPages ?? 12),
    r = Math.max(1e3, e.budgetMs ?? 8e3),
    a = Date.now(),
    o = await cn("LM", void 0, n),
    s = new Set(),
    c = [];
  for (let f of o.tracks) s.has(f.id) || (s.add(f.id), c.push(f));
  let l = new Set(),
    u = o.continuation,
    d = 1;
  for (; u && !l.has(u) && d < i && Date.now() - a < r;) {
    l.add(u);
    try {
      let f = await cn("LM", u, n);
      d += 1;
      let m = 0;
      for (let g of f.tracks) s.has(g.id) || (s.add(g.id), c.push(g), (m += 1));
      if (
        !f.continuation ||
        l.has(f.continuation) ||
        (f.tracks.length === 0 && m === 0)
      ) {
        u = null;
        break;
      }
      u = f.continuation;
    } catch {
      break;
    }
  }
  return {
    ...o,
    id: "LM",
    owned: !0,
    tracks: c,
    count: o.count !== null ? Math.max(o.count, c.length) : c.length,
    continuation: u,
  };
}
async function m0(t, e, n) {
  let i = String(t || "").trim();
  if (!i) {
    let c = new Error("Identifiant du titre manquant.");
    throw ((c.status = 400), c);
  }
  let r = mt(n);
  if (!r.cookie?.trim()) {
    let c = new Error(
      "Connectez votre compte Google pour enregistrer vos titres aim\xE9s sur YouTube Music.",
    );
    throw ((c.status = 401), c);
  }
  let o = await se(
      e ? "like/like" : "like/removelike",
      { target: { videoId: i } },
      r,
    ),
    s = Number(o?.error?.code || 0);
  if (s === 401 || s === 403) {
    let c = new Error(
      "Session Google expir\xE9e. Reconnectez votre compte pour modifier vos titres aim\xE9s.",
    );
    throw ((c.status = 401), c);
  }
  return { ok: !0, videoId: i, liked: e };
}
async function h0(t, e, n, i) {
  let r = mt(i),
    a = (u, d) => {
      let f = new Error(u);
      return ((f.status = d), f);
    };
  if (!r.cookie?.trim())
    throw a(
      "Connectez votre compte Google pour synchroniser votre biblioth\xE8que.",
      401,
    );
  let o = String(e || "").trim();
  if (!o) throw a("Identifiant manquant.", 400);
  let s = o.replace(/^VL/, "");
  if (t === "album" && !s.startsWith("OLAK")) {
    let u = await se("browse", { browseId: o }, r),
      d = JSON.stringify(u || {}).match(/"(OLAK5uy_[A-Za-z0-9_-]+)"/);
    if (!d)
      throw a(
        "Impossible de trouver l'identifiant YouTube Music de cet album.",
        502,
      );
    s = d[1];
  }
  let c = await se(
      n ? "like/like" : "like/removelike",
      { target: { playlistId: s } },
      r,
    ),
    l = Number(c?.error?.code || 0);
  if (l === 401 || l === 403)
    throw a("Session Google expir\xE9e. Reconnectez votre compte.", 401);
  if (l >= 400)
    throw a(
      c?.error?.message || "YouTube Music a refus\xE9 la modification.",
      502,
    );
  return { ok: !0, playlistId: s, saved: n };
}
function rA(t) {
  if (!t || typeof t != "object") return !1;
  if (t?.button?.buttonRenderer?.navigationEndpoint?.signInEndpoint) return !0;
  let e = JSON.stringify(t).toLowerCase();
  return (
    e.includes("signinendpoint") ||
    e.includes("sign in") ||
    e.includes("se connecter") ||
    e.includes("logged_out")
  );
}
function jc(t, e, n, i) {
  for (let r of t) {
    if (!r || typeof r != "object") continue;
    if (r.messageRenderer) {
      rA(r.messageRenderer) && (i.sawAuthMessage = !0);
      continue;
    }
    if (r.continuationItemRenderer) {
      let o = nt([r]);
      o && !n.token && (n.token = o);
      continue;
    }
    if (r.musicResponsiveListItemRenderer) {
      let o = ft(r.musicResponsiveListItemRenderer);
      o && e.push(o);
      continue;
    }
    if (r.musicTwoRowItemRenderer) {
      let o = on(r.musicTwoRowItemRenderer);
      o?.target.kind === "song" && e.push(o.target.track);
      continue;
    }
    if (r.itemSectionRenderer) {
      let o = r.itemSectionRenderer,
        s = Le(o);
      (s && !n.token && (n.token = s), jc(U(o.contents), e, n, i));
      continue;
    }
    let a =
      r.musicShelfRenderer ||
      r.musicPlaylistShelfRenderer ||
      r.musicCarouselShelfRenderer;
    if (a) {
      let o = U(a.contents),
        s = nt(o) || Le(a);
      (s && !n.token && (n.token = s), jc(o, e, n, i));
    }
  }
}
function _c(t) {
  let e = [],
    n = { token: null },
    i = { sawAuthMessage: !1 },
    r =
      t?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer,
    a =
      t?.contents?.twoColumnBrowseResultsRenderer?.secondaryContents
        ?.sectionListRenderer,
    o = t?.continuationContents?.sectionListContinuation,
    s =
      t?.continuationContents?.musicShelfContinuation ||
      t?.continuationContents?.musicPlaylistShelfContinuation,
    c = U(t?.onResponseReceivedActions).flatMap((u) => [
      ...U(u?.appendContinuationItemsAction?.continuationItems),
      ...U(u?.reloadContinuationItemsCommand?.continuationItems),
    ]),
    l = [
      ...(r ? [{ items: U(r.contents), holder: r }] : []),
      ...(a ? [{ items: U(a.contents), holder: a }] : []),
      ...(o ? [{ items: U(o.contents), holder: o }] : []),
      ...(s ? [{ items: U(s.contents), holder: s }] : []),
      ...(c.length > 0 ? [{ items: c, holder: null }] : []),
    ];
  for (let u of l) {
    jc(u.items, e, n, i);
    let d = u.holder ? Le(u.holder) : null;
    d && !n.token && (n.token = d);
  }
  return {
    tracks: e,
    continuation: n.token,
    authMessage: i.sawAuthMessage && e.length === 0,
  };
}
async function Gc(t, e = {}) {
  let n = mt(t);
  if (!n.cookie?.trim()) {
    let g = new Error(
      "Connectez votre compte Google pour acc\xE9der \xE0 votre historique YouTube Music.",
    );
    throw ((g.status = 401), g);
  }
  let i = (g, v, x) => {
    let y = 0;
    for (let A of g)
      A?.id && !v.has(A.id) && (v.add(A.id), x.push(A), (y += 1));
    return y;
  };
  if (e.continuation) {
    let g = await se("browse", { continuation: e.continuation }, n),
      v = _c(g);
    if (v.authMessage) {
      let A = new Error(
        "Session Google expir\xE9e. Reconnectez votre compte pour charger votre historique YouTube Music.",
      );
      throw ((A.status = 401), A);
    }
    let x = new Set(),
      y = [];
    return (
      i(v.tracks, x, y),
      {
        tracks: y,
        continuation:
          v.continuation && v.continuation !== e.continuation
            ? v.continuation
            : null,
      }
    );
  }
  let r = Math.max(1, e.maxPages ?? 5),
    a = Math.max(1e3, e.budgetMs ?? 6e3),
    o = Date.now(),
    s = await se("browse", { browseId: "FEmusic_history" }, n),
    c = _c(s);
  if (c.authMessage) {
    let g = new Error(
      "Session Google expir\xE9e. Reconnectez votre compte pour charger votre historique YouTube Music.",
    );
    throw ((g.status = 401), g);
  }
  let l = new Set(),
    u = [];
  i(c.tracks, l, u);
  let d = new Set(),
    f = c.continuation,
    m = 1;
  for (; f && !d.has(f) && m < r && Date.now() - o < a;) {
    d.add(f);
    try {
      let g = await se("browse", { continuation: f }, n),
        v = _c(g);
      m += 1;
      let x = i(v.tracks, l, u);
      if (
        !v.continuation ||
        d.has(v.continuation) ||
        (v.tracks.length === 0 && x === 0)
      ) {
        f = null;
        break;
      }
      f = v.continuation;
    } catch {
      break;
    }
  }
  return { tracks: u, continuation: f };
}
function aA() {
  let t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
    e = qc.default.randomBytes(16),
    n = "";
  for (let i = 0; i < 16; i += 1) n += t[e[i] % t.length];
  return n;
}
function Qg(t, e) {
  let n = new URL(t, pe);
  (n.hostname === "s.youtube.com" ||
    n.hostname === "www.youtube.com" ||
    n.hostname === "youtube.com") &&
    ((n.protocol = "https:"),
    (n.hostname = "music.youtube.com"),
    (n.port = ""));
  for (let [i, r] of Object.entries(e)) n.searchParams.set(i, r);
  return n.toString();
}
async function g0(t, e, n = {}) {
  let i = String(t || "").trim();
  if (!i || /\s/.test(i)) {
    let y = new Error("Identifiant du titre invalide.");
    throw ((y.status = 400), y);
  }
  let r = mt(e),
    a = r.cookie?.trim();
  if (!a) {
    let y = new Error(
      "Connectez votre compte Google pour synchroniser votre historique avec YouTube Music.",
    );
    throw ((y.status = 401), y);
  }
  let o = r.pageId?.trim(),
    s = r.authUser?.trim(),
    c = aA(),
    l = async (y, A = !1) => {
      let k = await sn(A),
        S = y === "WEB_REMIX" ? await K2(A) : void 0,
        I = y === "WEB_REMIX",
        N = I ? k.version : "1.02",
        q = I ? Ut : an,
        z = {
          context: {
            client: I
              ? {
                  clientName: "WEB_REMIX",
                  clientVersion: N,
                  platform: "DESKTOP",
                  originalUrl: pe,
                  ...(k.visitorData ? { visitorData: k.visitorData } : {}),
                  hl: "fr",
                  gl: "FR",
                  timeZone:
                    Intl.DateTimeFormat().resolvedOptions().timeZone ||
                    "Europe/Paris",
                  utcOffsetMinutes: -new Date().getTimezoneOffset(),
                }
              : {
                  clientName: "VISIONOS",
                  clientVersion: N,
                  deviceMake: "Apple",
                  deviceModel: "RealityDevice17,1",
                  userAgent: an,
                  osName: "visionOS",
                  osVersion: "26.5.23O471",
                  hl: "fr",
                  gl: "FR",
                  ...(k.visitorData ? { visitorData: k.visitorData } : {}),
                },
            request: { useSsl: !0 },
            user: { lockedSafetyMode: !1, ...(o ? { onBehalfOfUser: o } : {}) },
          },
          videoId: i,
          cpn: c,
          contentCheckOk: !0,
          racyCheckOk: !0,
          ...(I
            ? {
                playbackContext: {
                  contentPlaybackContext: {
                    html5Preference: "HTML5_PREF_WANTS",
                    ...(S ? { signatureTimestamp: S } : {}),
                  },
                },
              }
            : {}),
        },
        G = {
          "Content-Type": "application/json",
          "User-Agent": q,
          "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
          Origin: pe,
          "X-Origin": pe,
          Referer: `${pe}/`,
          "X-YouTube-Client-Name": I ? "67" : "101",
          "X-YouTube-Client-Version": N,
          Cookie: a,
          ...Ui(a, pe),
        };
      (k.visitorData && (G["X-Goog-Visitor-Id"] = k.visitorData),
        o && (G["X-Goog-PageId"] = o),
        s && (G["X-Goog-AuthUser"] = s));
      let B = await fetch(`${pe}/youtubei/v1/player?prettyPrint=false`, {
        method: "POST",
        headers: G,
        body: JSON.stringify(z),
        signal: AbortSignal.timeout(1e4),
      });
      if (B.status === 401 || B.status === 403) {
        let ee = new Error(
          "Session Google expir\xE9e. Reconnectez votre compte pour synchroniser votre historique YouTube Music.",
        );
        throw ((ee.status = 401), ee);
      }
      if (!B.ok) {
        let ee = new Error(`InnerTube player HTTP ${B.status}`);
        throw ((ee.status = B.status), ee);
      }
      let $ = await B.json();
      if ($?.playabilityStatus?.status === "LOGIN_REQUIRED") {
        let ee = new Error(
          "Session Google expir\xE9e. Reconnectez votre compte pour synchroniser votre historique YouTube Music.",
        );
        throw ((ee.status = 401), ee);
      }
      let K = Number($?.error?.code || 0);
      if (K === 401 || K === 403) {
        let ee = new Error(
          "Session Google expir\xE9e. Reconnectez votre compte pour synchroniser votre historique YouTube Music.",
        );
        throw ((ee.status = 401), ee);
      }
      return {
        data: $,
        clientName: y,
        clientVersion: N,
        visitorData: k.visitorData,
      };
    },
    u = null;
  try {
    ((u = await l("WEB_REMIX", !1)),
      u.data?.playbackTracking?.videostatsPlaybackUrl?.baseUrl ||
        (u = await l("VISIONOS", !1)));
  } catch (y) {
    if (Number(y?.status) === 401) throw y;
    u = await l("VISIONOS", !0);
  }
  let d = u?.data?.playbackTracking?.videostatsPlaybackUrl?.baseUrl,
    f = u?.data?.playbackTracking?.videostatsWatchtimeUrl?.baseUrl;
  if (!d)
    throw new Error("URL de suivi de lecture YouTube Music indisponible.");
  let m = Qg(d, {
      ver: "2",
      c: u.clientName,
      cver: u.clientVersion,
      cpn: c,
      lact: "1000",
      rtn: "0",
    }),
    g = {
      "User-Agent": u.clientName === "WEB_REMIX" ? Ut : an,
      "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
      Origin: pe,
      "X-Origin": pe,
      Referer: `${pe}/`,
      Cookie: a,
      ...Ui(a, pe),
    };
  (u.visitorData && (g["X-Goog-Visitor-Id"] = u.visitorData),
    o && (g["X-Goog-PageId"] = o),
    s && (g["X-Goog-AuthUser"] = s));
  let v = await fetch(m, {
    method: "GET",
    headers: g,
    signal: AbortSignal.timeout(8e3),
  });
  if (v.status === 401 || v.status === 403) {
    let y = new Error(
      "Session Google expir\xE9e. Reconnectez votre compte pour enregistrer votre historique YouTube Music.",
    );
    throw ((y.status = 401), y);
  }
  if (!v.ok && v.status !== 204)
    throw new Error(`Suivi de lecture refus\xE9 (HTTP ${v.status}).`);
  let x = !1;
  if (f) {
    let y = Number(n.elapsedSec ?? 10),
      A = Number.isFinite(y) ? Math.max(1, Math.min(600, Math.round(y))) : 10,
      k = Qg(f, {
        ver: "2",
        c: u.clientName,
        cver: u.clientVersion,
        cpn: c,
        st: "0",
        et: String(A),
        cmt: String(A),
        rt: String(A),
        state: "playing",
        lact: "1000",
        final: "1",
      }),
      S = await fetch(k, {
        method: "GET",
        headers: g,
        signal: AbortSignal.timeout(8e3),
      }).catch(() => null);
    if (S && (S.status === 401 || S.status === 403)) {
      let I = new Error(
        "Session Google expir\xE9e. Reconnectez votre compte pour enregistrer votre historique YouTube Music.",
      );
      throw ((I.status = 401), I);
    }
    x = !!(S && (S.ok || S.status === 204));
  }
  return { ok: !0, videoId: i, client: u.clientName, watchtimeReported: x };
}
async function v0(t, e) {
  let n = await se("browse", { browseId: t }, e),
    i =
      n?.header?.musicImmersiveHeaderRenderer ||
      n?.header?.musicVisualHeaderRenderer;
  if (!i) throw new Error("Artiste introuvable");
  let r = Z(i.title);
  if (!r) throw new Error("Nom de l\u2019artiste manquant");
  let a =
      i.subscriptionButton?.subscribeButtonRenderer ||
      i.subscriptionButton2?.subscribeButtonRenderer,
    o = Z(a?.subscriberCountText) || Z(a?.shortSubscriberCountText),
    s = o ? n0(o) : null,
    mlRaw = Z(i.monthlyListenerCount),
    ml = mlRaw ? n0(mlRaw) : null,
    c = Z(i.description),
    l = dt(i.thumbnail?.musicThumbnailRenderer),
    u = U(
      n?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer?.contents,
    ),
    d = { name: r, id: t },
    f = [],
    m = null,
    g = [],
    v = [],
    x = [],
    y = [],
    A = [],
    albumsMore = null,
    singlesMore = null;
  for (let k of u) {
    let S = k?.musicShelfRenderer;
    if (S && f.length === 0) {
      f = U(S.contents)
        .map(($) => ft($?.musicResponsiveListItemRenderer))
        .filter(($) => $ !== null);
      let B = (S.bottomEndpoint || S.title?.runs?.[0]?.navigationEndpoint)
        ?.browseEndpoint?.browseId;
      typeof B == "string" && (m = B.startsWith("VL") ? B.slice(2) : B);
      continue;
    }
    !c &&
      k?.musicDescriptionShelfRenderer &&
      (c = Z(k.musicDescriptionShelfRenderer.description));
    let I = k?.musicCarouselShelfRenderer;
    if (!I) continue;
    let hdr = I.header?.musicCarouselShelfBasicHeaderRenderer,
      moreEp = (hdr?.moreContentButton?.buttonRenderer?.navigationEndpoint || hdr?.title?.runs?.[0]?.navigationEndpoint)?.browseEndpoint,
      q = (Z(hdr?.title) || "").toLowerCase().startsWith("single"),
      z = q ? "Single" : "Album";
    if (moreEp?.browseId) {
      let epObj = { browseId: moreEp.browseId, params: moreEp.params || null };
      if (q && !singlesMore) singlesMore = epObj;
      else if (!q && !albumsMore) albumsMore = epObj;
    }
    for (let G of U(I.contents)) {
      let B = on(G?.musicTwoRowItemRenderer);
      if (B)
        if (B.target.kind === "album") {
          let $ = {
            ...B,
            _explicit: hasExplicitSubtitleBadge(G?.musicTwoRowItemRenderer),
            subtitle: [z, r, B.subtitle].filter(Boolean).join(" \u2022 "),
            links: B.links.length ? B.links : [d],
          };
          q ? x.push($) : v.push($);
        } else
          B.target.kind === "playlist"
            ? y.push(B)
            : B.target.kind === "artist"
              ? A.push(B)
              : B.target.kind === "song" &&
                g.push({
                  ...B.target.track,
                  artists: B.target.track.artists.length
                    ? B.target.track.artists
                    : [d],
                });
    }
  }
  rememberArtistRawAlbums(t, v);
  let cleanSingles = x.map(({ _explicit, ...rest }) => rest);
  return (
    f.length === 0 && g.length > 0 && (f = g),
    {
      id: t,
      name: r,
      banner: l,
      subscribers: s,
      monthlyListeners: ml,
      monthlyListenerText: mlRaw || null,
      description: c,
      top: f,
      topPlaylist: m,
      albums: dedupeArtistAlbums(v),
      singles: cleanSingles,
      albumsMore,
      singlesMore,
      playlists: y,
      similar: A,
    }
  );
}
async function x0(t, e) {
  let n = (c) => {
      let l =
          c?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer
            ?.watchNextTabbedResultsRenderer?.tabs?.[0]?.tabRenderer?.content
            ?.musicQueueRenderer?.content?.playlistPanelRenderer,
        u = [];
      for (let d of U(l?.contents)) {
        let m =
            d?.playlistPanelVideoWrapperRenderer?.primaryRenderer
              ?.playlistPanelVideoRenderer || d?.playlistPanelVideoRenderer,
          g = Z2(m);
        if (g) {
          let v = Dc([m?.navigationEndpoint]),
            x = v === "MUSIC_VIDEO_TYPE_OMV" || v === "MUSIC_VIDEO_TYPE_UGC";
          u.push({ track: g, isVideo: x });
        }
      }
      return u;
    },
    i = await se(
      "next",
      {
        playlistId: `RDAMVM${t}`,
        params: "wAEB8gECeAE%3D",
        enablePersistentPlaylistPanel: !0,
        isAudioOnly: !0,
        tunerSettingValue: "AUTOMIX_SETTING_NORMAL",
      },
      e,
    ),
    r = n(i),
    a = r.filter((c) => !c.isVideo).map((c) => c.track);
  if (a.length >= 6) return a;
  if (r.length >= 10) return r.map((c) => c.track);
  let o = await se(
      "next",
      {
        playlistId: `RD${t}`,
        videoId: t,
        enablePersistentPlaylistPanel: !0,
        isAudioOnly: !0,
      },
      e,
    ).catch(() => null),
    s = o ? n(o).map((c) => c.track) : [];
  return s.length > r.length ? s : r.map((c) => c.track);
}
function b0(t) {
  let e = String(t || "").toLowerCase();
  return e.includes("applewebkit") &&
    !/(?:chrome|chromium|crios|edg|edga|edgios|opr)\//.test(e)
    ? [140, 139, 251]
    : [251, 140, 139];
}
async function y0(t, e) {
  try {
    let n = await sn(!1),
      i = {
        context: {
          client: {
            clientName: "VISIONOS",
            clientVersion: "1.02",
            deviceMake: "Apple",
            deviceModel: "RealityDevice17,1",
            userAgent: an,
            osName: "visionOS",
            osVersion: "26.5.23O471",
            hl: "en",
            gl: "US",
            ...(n.visitorData ? { visitorData: n.visitorData } : {}),
          },
        },
        videoId: t,
        contentCheckOk: !0,
        racyCheckOk: !0,
      },
      r = await fetch(
        "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": an,
            "X-YouTube-Client-Name": "101",
            "X-YouTube-Client-Version": "1.02",
            Origin: "https://www.youtube.com",
            ...(n.visitorData ? { "X-Goog-Visitor-Id": n.visitorData } : {}),
          },
          body: JSON.stringify(i),
          signal: AbortSignal.timeout(7e3),
        },
      );
    if (r.ok) {
      let a = await r.json();
      if (a?.playabilityStatus?.status === "OK") {
        let o = U(a?.streamingData?.adaptiveFormats);
        for (let s of b0(e)) {
          let c = o.find((l) => l.itag === s && typeof l.url == "string");
          if (c)
            return {
              playableDirect: !0,
              streamUrl: `/api/stream/${t}`,
              mime:
                s === 251
                  ? 'audio/webm; codecs="opus"'
                  : 'audio/mp4; codecs="mp4a.40.2"',
              durationMs: Number(c.approxDurationMs || 0) || void 0,
              loudnessDb: typeof c.loudnessDb == "number" ? c.loudnessDb : null,
              fallback: "iframe",
              videoId: t,
            };
        }
      }
    }
  } catch {}
  return { playableDirect: !1, fallback: "iframe", videoId: t };
}
async function w0(t, e) {
  let n = await sn(!1),
    i = await fetch(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": an,
          "X-YouTube-Client-Name": "101",
          "X-YouTube-Client-Version": "1.02",
          Origin: "https://www.youtube.com",
          ...(n.visitorData ? { "X-Goog-Visitor-Id": n.visitorData } : {}),
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "VISIONOS",
              clientVersion: "1.02",
              deviceMake: "Apple",
              deviceModel: "RealityDevice17,1",
              userAgent: an,
              osName: "visionOS",
              osVersion: "26.5.23O471",
              hl: "en",
              gl: "US",
              ...(n.visitorData ? { visitorData: n.visitorData } : {}),
            },
          },
          videoId: t,
          contentCheckOk: !0,
          racyCheckOk: !0,
        }),
        signal: AbortSignal.timeout(7e3),
      },
    );
  if (!i.ok) return null;
  let r = await i.json();
  if (r?.playabilityStatus?.status !== "OK") return null;
  let a = U(r?.streamingData?.adaptiveFormats);
  for (let o of b0(e)) {
    let s = a.find((c) => c.itag === o && typeof c.url == "string");
    if (s)
      return {
        url: s.url,
        mime: o === 251 ? "audio/webm" : "audio/mp4",
        contentLength: s.contentLength,
      };
  }
  return null;
}
function Pc() {
  return {
    signedIn: !1,
    name: null,
    email: null,
    avatar: null,
    activeProfileId: null,
    pageId: null,
    authUser: null,
    profiles: [],
  };
}
function qa(t, e, n = []) {
  if (!t || typeof t != "object") return n;
  if (Array.isArray(t)) {
    for (let i of t) qa(i, e, n);
    return n;
  }
  e in t && t[e] && n.push(t[e]);
  for (let i of Object.values(t)) i && typeof i == "object" && qa(i, e, n);
  return n;
}
var Bt = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function S0(t) {
  let e = String(t || "")
    .replace(/^\uFEFF/, "")
    .replace(/^\)\]\}'\s*\n?/, "")
    .trim();
  if (!e || e.startsWith("<")) return null;
  try {
    return JSON.parse(e);
  } catch {
    return null;
  }
}
function oA(t, e) {
  let n = e.exec(t);
  if (!n) return null;
  let i = t.indexOf("{", n.index + n[0].length - 1);
  if (i === -1) return null;
  let r = 0,
    a = !1,
    o = !1;
  for (let s = i; s < t.length; s += 1) {
    let c = t[s];
    if (a) {
      o ? (o = !1) : c === "\\" ? (o = !0) : c === '"' && (a = !1);
      continue;
    }
    if (c === '"') {
      a = !0;
      continue;
    }
    if (c === "{") r += 1;
    else if (c === "}" && ((r -= 1), r === 0))
      try {
        return JSON.parse(t.slice(i, s + 1));
      } catch {
        return null;
      }
  }
  return null;
}
function Fc(t, e = []) {
  if (!t || typeof t != "object") return e;
  if (Array.isArray(t)) {
    for (let n of t) Fc(n, e);
    return e;
  }
  for (let n of ["url", "signinUrl", "targetUrl", "href"])
    typeof t[n] == "string" && t[n] && e.push(t[n]);
  for (let n of Object.values(t)) n && typeof n == "object" && Fc(n, e);
  return e;
}
function sA(t) {
  let e = [],
    n = String(t || "").trim();
  if (!n) return e;
  e.push(n);
  for (let i = 0; i < 3; i += 1)
    try {
      let r = decodeURIComponent(n);
      if (r === n) break;
      (e.push(r), (n = r));
    } catch {
      break;
    }
  return e;
}
function cA(t, e) {
  let n = new Map();
  for (let i of t.split(";")) {
    let r = i.trim(),
      a = r.indexOf("=");
    a > 0 && n.set(r.slice(0, a).trim(), r.slice(a + 1).trim());
  }
  for (let i of e) {
    let r = i.split(";")[0]?.trim() || "",
      a = r.indexOf("=");
    a > 0 && n.set(r.slice(0, a).trim(), r.slice(a + 1).trim());
  }
  return [...n.entries()].map(([i, r]) => `${i}=${r}`).join("; ");
}
function lA(t) {
  let e = t.toLowerCase();
  return e === "youtube.com" || e.endsWith(".youtube.com");
}
async function E0(t, e, n, i = 5) {
  let r = t,
    a = n;
  for (let o = 0; o <= i; o += 1) {
    let s = { ...e, Cookie: a },
      c = await fetch(r, {
        method: "GET",
        headers: s,
        redirect: "manual",
        signal: AbortSignal.timeout(9e3),
      }),
      l = c.headers.getSetCookie?.() || [];
    if ((l.length > 0 && (a = cA(a, l)), c.status >= 300 && c.status < 400)) {
      let u = c.headers.get("location");
      if (!u) return null;
      let d;
      try {
        d = new URL(u, r);
      } catch {
        return null;
      }
      if (d.protocol !== "https:" || !lA(d.hostname)) return null;
      r = d.toString();
      continue;
    }
    return c;
  }
  return null;
}
function Da(t, e = []) {
  if (!t || typeof t != "object") return e;
  if (Array.isArray(t)) {
    for (let r of t) Da(r, e);
    return e;
  }
  let n = t.continuationItemRenderer;
  if (n && typeof n == "object") {
    let r =
      n.continuationEndpoint?.continuationCommand?.token ||
      n.continuationEndpoint?.nextContinuationData?.continuation;
    typeof r == "string" && r && !e.includes(r) && e.push(r);
  }
  let i = t.nextContinuationData?.continuation;
  typeof i == "string" && i && !e.includes(i) && e.push(i);
  for (let r of Object.values(t)) r && typeof r == "object" && Da(r, e);
  return e;
}
function Di(t, e = "0", n = { byKey: new Map(), emails: [] }) {
  if (!t || typeof t != "object") return n;
  let i = new WeakSet(),
    r = (c) => {
      c &&
        Bt.test(c.trim()) &&
        !n.emails.includes(c.trim()) &&
        n.emails.push(c.trim());
    },
    a = (c, l, u) => {
      let d = c?.accountItemRenderer || c;
      if (
        !d ||
        typeof d != "object" ||
        (!("accountName" in d) &&
          !("title" in d) &&
          !("accountPhoto" in d) &&
          !("serviceEndpoint" in d) &&
          !("navigationEndpoint" in d))
      )
        return;
      let f = Z(d.accountName) || Z(d.title) || "Profil YouTube",
        m = Z(d.channelHandle) || null,
        g = Z(d.accountByline) || null,
        v =
          m && g ? (g.includes(m) ? g : `${m} \xB7 ${g}`) : m || g || l || null,
        x = U(d.accountPhoto?.thumbnails),
        y = x[x.length - 1]?.url ?? null,
        A = [
          ...qa(d, "selectActiveIdentityEndpoint"),
          ...(d.serviceEndpoint?.selectActiveIdentityEndpoint
            ? [d.serviceEndpoint.selectActiveIdentityEndpoint]
            : []),
          ...(d.navigationEndpoint?.selectActiveIdentityEndpoint
            ? [d.navigationEndpoint.selectActiveIdentityEndpoint]
            : []),
        ],
        k = null,
        S = null,
        I = null,
        N = null,
        q = null;
      for (let W of A)
        for (let V of U(W?.supportedTokens))
          (V?.pageIdToken?.pageId &&
            (k = String(V.pageIdToken.pageId).trim() || null),
            V?.accountStateToken?.obfuscatedGaiaId &&
              (S = String(V.accountStateToken.obfuscatedGaiaId).trim() || null),
            V?.datasyncIdToken?.datasyncIdToken &&
              (I = String(V.datasyncIdToken.datasyncIdToken).trim() || null),
            V?.sessionIndexToken?.sessionIndex !== void 0 &&
              V?.sessionIndexToken?.sessionIndex !== null &&
              (N = String(V.sessionIndexToken.sessionIndex).trim()),
            V?.accountSigninToken?.signinUrl &&
              (q = String(V.accountSigninToken.signinUrl).trim() || null));
      if (!k)
        for (let W of ["delegatedSessionId", "onBehalfOfUser", "pageId"]) {
          let V = d?.[W];
          if (typeof V == "string" && /^\d{10,30}$/.test(V.trim())) {
            k = V.trim();
            break;
          }
        }
      if (!k || N === null)
        for (let W of Fc(d))
          for (let V of sA(W)) {
            if (!k) {
              let ce =
                V.match(
                  /[?&#/](?:pageId|pageid|delegated_session_id)=(\d{10,30})\b/i,
                ) || V.match(/\/(?:brandaccounts|b)\/(\d{10,30})\b/i);
              ce?.[1] && (k = ce[1]);
            }
            if (N === null) {
              let ce = V.match(/[?&#](?:authuser|u)=(\d+)\b/i);
              ce?.[1] && (N = ce[1]);
            }
          }
      if (q && !k && !S && !I && N === null) return;
      let z = N || e || "0",
        G = k
          ? `page:${k}`
          : S
            ? `owner:${z}:${S}`
            : I
              ? `owner-ds:${z}:${I}`
              : `owner-txt:${z}:${f.toLowerCase()}`;
      if (!k && !n.byKey.has(G)) {
        for (let [W, V] of n.byKey.entries())
          if (
            !V.pageId &&
            (V.authUser || "0") === z &&
            V.name.toLowerCase() === f.toLowerCase()
          ) {
            G = W;
            break;
          }
      }
      let B = !!d.isSelected,
        $ = {
          id: `${z}:${k || S || u}`,
          name: f,
          byline: v,
          avatar: y,
          pageId: k,
          authUser: z,
          isSelected: B,
          isPrimary: !k,
        },
        K = n.byKey.get(G);
      if (!K) {
        n.byKey.set(G, $);
        return;
      }
      let ee = (W) =>
          !!(W && /(?:^|\s)@[A-Za-z0-9._-]+/.test(W) && !Bt.test(W.trim())),
        re = !!(K.byline && Bt.test(K.byline.trim())),
        D = !!($.byline && Bt.test($.byline.trim())),
        O =
          $.byline &&
          (!K.byline ||
            (ee($.byline) && !ee(K.byline)) ||
            (re && !D) ||
            (!D && $.byline.length > K.byline.length))
            ? $.byline
            : K.byline;
      n.byKey.set(G, {
        ...K,
        name:
          K.name === "Profil YouTube" && $.name !== "Profil YouTube"
            ? $.name
            : K.name,
        byline: O,
        avatar: K.avatar || $.avatar,
        isSelected: K.isSelected || $.isSelected,
      });
    },
    o = 0,
    s = (c, l) => {
      if (!c || typeof c != "object" || i.has(c)) return;
      if ((i.add(c), Array.isArray(c))) {
        for (let f of c) s(f, l);
        return;
      }
      let u = l,
        d =
          Z(c.googleAccountHeaderRenderer?.email) ||
          Z(c.header?.googleAccountHeaderRenderer?.email) ||
          Z(c.googleAccountHeaderRenderer?.name) ||
          Z(c.header?.googleAccountHeaderRenderer?.name) ||
          Z(c.accountItemSectionHeaderRenderer?.title) ||
          Z(c.header?.accountItemSectionHeaderRenderer?.title);
      (d && Bt.test(d.trim()) && ((u = d.trim()), r(u)),
        (c.accountItemRenderer || c.accountItem) &&
          ((o += 1), a(c.accountItemRenderer || c.accountItem, u, o)));
      for (let [f, m] of Object.entries(c))
        f === "accountItemRenderer" ||
          f === "accountItem" ||
          (m && typeof m == "object" && s(m, u));
    };
  return (s(t, null), n);
}
function uA(t) {
  return t
    .replace(/\\x([0-9a-fA-F]{2})/g, (e, n) =>
      String.fromCharCode(Number.parseInt(n, 16)),
    )
    .replace(/\\u([0-9a-fA-F]{4})/g, (e, n) =>
      String.fromCharCode(Number.parseInt(n, 16)),
    )
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(
      /\\n/g,
      `
`,
    )
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "	")
    .replace(/\\\\/g, "\\");
}
function pA(t) {
  let e = oA(
    t,
    /(?:var\s+ytInitialData|window\[["']ytInitialData["']\]|\bytInitialData)\s*=\s*\{/,
  );
  if (e) return e;
  let n = t.match(
    /(?:var\s+ytInitialData|window\[["']ytInitialData["']\]|\bytInitialData)\s*=\s*JSON\.parse\(\s*'((?:\\.|[^'\\])*)'\s*\)/,
  );
  if (n?.[1])
    try {
      return JSON.parse(uA(n[1]));
    } catch {}
  return null;
}
async function Bi(t, e, n, i, r, a, o, s = {}) {
  let c = {
    "User-Agent": Ut,
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
    Referer: `${t}/`,
    "X-YouTube-Client-Name": r,
    "X-YouTube-Client-Version": a,
    Cookie: e,
  };
  (t === ze &&
    ((c["X-YouTube-Account-Switcher-Popup"] = "true"),
    (c["X-YouTube-Account-Switcher-Disable-Signout"] = "true")),
    !s.omitAuthUser && n && (c["X-Goog-AuthUser"] = n),
    o && (c["X-Goog-Visitor-Id"] = o),
    s.withSapisidAuth &&
      ((c.Origin = t),
      (c["X-Origin"] = t),
      Object.assign(c, Ui(e, t)),
      i && (c["X-Goog-PageId"] = i)));
  let l = await E0(`${t}/getAccountSwitcherEndpoint`, c, e);
  if (!l || !l.ok) return null;
  let u = await l.text().catch(() => "");
  return S0(u);
}
async function dA(t, e) {
  let n = [
    `${ze}/channel_switcher`,
    `${ze}/channel_switcher?next=${encodeURIComponent(`${pe}/`)}`,
  ];
  for (let i of n)
    try {
      let r = await E0(
        i,
        {
          "User-Agent": Ut,
          "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
          Referer: `${ze}/`,
          "X-Goog-AuthUser": e,
          Cookie: t,
        },
        t,
      );
      if (!r || !r.ok) continue;
      let a = await r.text().catch(() => ""),
        o = pA(a);
      if (o) return o;
    } catch {}
  return null;
}
async function Ua(t) {
  let e = mt(t),
    n = e.cookie?.trim();
  if (!n) return Pc();
  try {
    let i = e.authUser?.trim() || "0",
      r = e.pageId?.trim() || null,
      a = {
        requestType: "ACCOUNTS_LIST_REQUEST_TYPE_CHANNEL_SWITCHER",
        callCircumstance: "SWITCHING_USERS_FULL",
      },
      o = {
        accountReadMask: {
          returnOwner: !0,
          returnBrandAccounts: !0,
          returnDelegatedAccounts: !0,
        },
      },
      [s, c] = await Promise.all([
        sn().catch(() => ({
          version: Oc,
          visitorData: "",
          apiKey: "",
          fetchedAt: 0,
        })),
        t0().catch(() => ({
          version: Lc,
          visitorData: "",
          apiKey: "",
          fetchedAt: 0,
        })),
      ]),
      l = [...new Set([i, "0", "1", "2"])],
      [u, ...d] = await Promise.all([
        se(
          "account/account_menu",
          {},
          { cookie: n, pageId: r || void 0, authUser: i },
        ),
        ...l.map((D) =>
          Bi(pe, n, D, void 0, "67", s.version, s.visitorData, {
            withSapisidAuth: !1,
          })
            .then((O) => ({ au: D, source: "ytm-switcher", data: O }))
            .catch(() => ({ au: D, source: "ytm-switcher", data: null })),
        ),
        ...[...new Set([i, "0"])].map((D) =>
          Pa("account/accounts_list", a, { cookie: n, authUser: D })
            .then((O) => ({ au: D, source: "yt-accounts-list", data: O }))
            .catch(() => ({ au: D, source: "yt-accounts-list", data: null })),
        ),
        se("account/accounts_list", a, { cookie: n, authUser: i })
          .then((D) => ({ au: i, source: "ytm-accounts-list", data: D }))
          .catch(() => ({ au: i, source: "ytm-accounts-list", data: null })),
        se("account/accounts_list", o, { cookie: n, authUser: i })
          .then((D) => ({ au: i, source: "ytm-accounts-list-mask", data: D }))
          .catch(() => ({
            au: i,
            source: "ytm-accounts-list-mask",
            data: null,
          })),
        Bi(ze, n, i, void 0, "1", c.version, c.visitorData, {
          withSapisidAuth: !1,
        })
          .then((D) => ({ au: i, source: "yt-switcher", data: D }))
          .catch(() => ({ au: i, source: "yt-switcher", data: null })),
      ]),
      f = qa(u, "activeAccountHeaderRenderer")[0];
    if (!f) return Pc();
    let m = Z(f.accountName),
      g = m || "Compte Google",
      v = Z(f.email),
      x = v && Bt.test(v.trim()) ? v.trim() : null,
      y = Z(f.channelHandle) || null,
      A = U(f.accountPhoto?.thumbnails),
      k = A[A.length - 1]?.url ?? null,
      S = { byKey: new Map(), emails: [] };
    x && S.emails.push(x);
    for (let D of U(e.seedPayloads)) {
      let O = typeof D == "string" ? S0(D) : D;
      O && typeof O == "object" && Di(O, i, S);
    }
    Di(u, i, S);
    let I = new Set(),
      N = [];
    for (let { au: D, source: O, data: W } of d)
      if (W && (Di(W, D, S), O.startsWith("yt-accounts-list")))
        for (let V of Da(W))
          I.has(V) || (I.add(V), N.push({ token: V, au: D }));
    for (let D = 0; D < 2 && N.length > 0; D += 1) {
      let O = N.splice(0, 3),
        W = await Promise.all(
          O.map(({ token: V, au: ce }) =>
            Pa(
              "account/accounts_list",
              { continuation: V },
              { cookie: n, authUser: ce },
            )
              .then((Ae) => ({ au: ce, data: Ae }))
              .catch(() => ({ au: ce, data: null })),
          ),
        );
      for (let { au: V, data: ce } of W)
        if (ce) {
          Di(ce, V, S);
          for (let Ae of Da(ce))
            I.has(Ae) || (I.add(Ae), N.push({ token: Ae, au: V }));
        }
    }
    if (S.byKey.size <= 1) {
      let D = await Promise.all([
        ...l.slice(0, 2).map((O) =>
          dA(n, O)
            .then((W) => ({ au: O, data: W }))
            .catch(() => ({ au: O, data: null })),
        ),
        Bi(pe, n, i, r || void 0, "67", s.version, s.visitorData, {
          withSapisidAuth: !0,
        })
          .then((O) => ({ au: i, data: O }))
          .catch(() => ({ au: i, data: null })),
        Bi(pe, n, "", void 0, "67", s.version, s.visitorData, {
          withSapisidAuth: !1,
          omitAuthUser: !0,
        })
          .then((O) => ({ au: i, data: O }))
          .catch(() => ({ au: i, data: null })),
        Bi(ze, n, i, r || void 0, "1", c.version, c.visitorData, {
          withSapisidAuth: !0,
        })
          .then((O) => ({ au: i, data: O }))
          .catch(() => ({ au: i, data: null })),
        ...[...new Set([i, "0"])].flatMap((O) => [
          Pa("account/account_menu", {}, { cookie: n, authUser: O })
            .then((W) => ({ au: O, data: W }))
            .catch(() => ({ au: O, data: null })),
          Pa("account/accounts_list", o, { cookie: n, authUser: O })
            .then((W) => ({ au: O, data: W }))
            .catch(() => ({ au: O, data: null })),
        ]),
      ]);
      for (let { au: O, data: W } of D) W && Di(W, O, S);
    }
    for (let D of U(e.knownProfiles)) {
      if (!D || typeof D.name != "string") continue;
      let O = (D.authUser || i || "0").trim() || "0",
        W = D.pageId?.trim() || null;
      if (W) {
        let V = `page:${W}`;
        S.byKey.has(V) ||
          S.byKey.set(V, {
            ...D,
            id: D.id || `${O}:${W}`,
            pageId: W,
            authUser: O,
            isSelected: !1,
            isPrimary: !1,
          });
      } else if (
        ![...S.byKey.values()].some(
          (ce) =>
            !ce.pageId &&
            (ce.authUser || "0") === O &&
            ce.name.toLowerCase() === D.name.toLowerCase(),
        )
      ) {
        let ce = `known-owner:${O}:${D.name.toLowerCase()}`;
        S.byKey.set(ce, {
          ...D,
          id: D.id || `${O}:primary`,
          pageId: null,
          authUser: O,
          isSelected: !1,
          isPrimary: !0,
        });
      }
    }
    let q = [...S.byKey.values()],
      z = [...q.filter((D) => D.isPrimary), ...q.filter((D) => !D.isPrimary)];
    z.length === 0 &&
      z.push({
        id: `${i}:${r || "primary"}`,
        name: g,
        byline: [y, x].filter(Boolean).join(" \xB7 ") || null,
        avatar: k,
        pageId: r,
        authUser: i,
        isSelected: !0,
        isPrimary: !r,
      });
    let G = i,
      B = r,
      $ = z.findIndex(
        (D) => (D.authUser || "0") === G && (D.pageId || null) === B,
      );
    ($ === -1 && B && ($ = z.findIndex((D) => D.pageId === B)),
      $ === -1 &&
        B &&
        (z.push({
          id: `${G}:${B}`,
          name: g,
          byline: [y, `Cha\xEEne ${B}`].filter(Boolean).join(" \xB7 "),
          avatar: k,
          pageId: B,
          authUser: G,
          isSelected: !0,
          isPrimary: !1,
        }),
        ($ = z.length - 1)),
      $ === -1 && !B && ($ = z.findIndex((D) => D.isSelected)),
      $ === -1 && ($ = 0));
    let K = z.map((D, O) => ({ ...D, isSelected: O === $ })),
      ee = K[$] || K[0],
      re =
        x ||
        S.emails.find((D) => Bt.test(D)) ||
        K.find((D) => D.byline && Bt.test(D.byline))?.byline ||
        null;
    return {
      signedIn: !0,
      name: m ? g : ee?.name || g,
      email: re,
      avatar: k || ee?.avatar || null,
      activeProfileId: ee?.id || null,
      pageId: ee?.pageId || r,
      authUser: ee?.authUser || i,
      profiles: K,
    };
  } catch {
    return Pc();
  }
}
var fA =
    "4qmFsgIrEhdGRW11c2ljX2xpa2VkX3BsYXlsaXN0cxoQZ2dNR0tnUUlBQkFCb0FZQg%3D%3D",
  mA = "4qmFsgIoEhRGRW11c2ljX2xpa2VkX2FsYnVtcxoQZ2dNR0tnUUlBQkFCb0FZQg%3D%3D";
function La(t) {
  let e = [],
    n = null,
    i = (u, d) => {
      for (let f of u)
        if (!(!f || typeof f != "object")) {
          if (f.continuationItemRenderer) {
            let m = nt([f]);
            m && !n && (n = m);
            continue;
          }
          if (f.musicTwoRowItemRenderer) {
            let m = on(f.musicTwoRowItemRenderer);
            m && e.push(m);
            continue;
          }
          if (f.musicResponsiveListItemRenderer) {
            let m = ja(f.musicResponsiveListItemRenderer);
            m && e.push(m);
            continue;
          }
          if (f.gridRenderer) {
            i(U(f.gridRenderer.items), f.gridRenderer);
            continue;
          }
          if (f.musicShelfRenderer) {
            i(U(f.musicShelfRenderer.contents), f.musicShelfRenderer);
            continue;
          }
          if (f.musicCarouselShelfRenderer) {
            i(
              U(f.musicCarouselShelfRenderer.contents),
              f.musicCarouselShelfRenderer,
            );
            continue;
          }
          f.itemSectionRenderer &&
            i(U(f.itemSectionRenderer.contents), f.itemSectionRenderer);
        }
      if (d && !n) {
        let f = Le(d);
        f && (n = f);
      }
    },
    r =
      t?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer,
    a =
      t?.contents?.twoColumnBrowseResultsRenderer?.secondaryContents
        ?.sectionListRenderer,
    o = t?.continuationContents?.sectionListContinuation,
    s = t?.continuationContents?.gridContinuation,
    c =
      t?.continuationContents?.musicShelfContinuation ||
      t?.continuationContents?.musicPlaylistShelfContinuation,
    l = U(t?.onResponseReceivedActions).flatMap((u) => [
      ...U(u?.appendContinuationItemsAction?.continuationItems),
      ...U(u?.reloadContinuationItemsCommand?.continuationItems),
    ]);
  return (
    r && i(U(r.contents), r),
    a && i(U(a.contents), a),
    o && i(U(o.contents), o),
    s && i(U(s.items), s),
    c && i(U(c.contents), c),
    l.length > 0 && i(l),
    { cards: e, continuation: n }
  );
}
function Na(t, e, n, i, r) {
  let a = 0;
  for (let o of t) {
    if (e === "playlists" && o.target.kind === "playlist") {
      if (zi(o.target.id)) {
        r && !r.card && (r.card = o);
        continue;
      }
      let l = o.target.id.replace(/^VL/, ""),
        u = `playlist:${l}`;
      if (n.has(u)) continue;
      (n.add(u),
        i.push(
          l === o.target.id ? o : { ...o, target: { kind: "playlist", id: l } },
        ),
        (a += 1));
      continue;
    }
    let s =
        o.target.kind === "album" ||
        o.target.kind === "artist" ||
        o.target.kind === "playlist"
          ? o.target.id.replace(/^VL/, "")
          : o.target.kind === "song"
            ? o.target.track.id
            : `${o.target.kind}:${o.title}`,
      c = `${o.target.kind}:${s}`;
    n.has(c) || (n.add(c), i.push(o), (a += 1));
  }
  return a;
}
async function A0(t, e, n, i = {}) {
  let r = mt(n);
  if (!r.cookie?.trim()) {
    let m = new Error(
      "Connectez votre compte Google pour charger votre biblioth\xE8que YouTube Music.",
    );
    throw ((m.status = 401), m);
  }
  let a = Math.max(1, i.maxPages ?? 10),
    o = Math.max(1e3, i.budgetMs ?? 6e3),
    s = Date.now(),
    c = [],
    l = new Set(),
    u = new Set(),
    d = e,
    f = 0;
  for (; d && !u.has(d) && f < a && Date.now() - s < o;) {
    u.add(d);
    let m = await se("browse", { continuation: d }, r),
      g = La(m);
    f += 1;
    let v = Na(g.cards, t, l, c);
    if (
      !g.continuation ||
      u.has(g.continuation) ||
      (g.cards.length === 0 && v === 0)
    ) {
      d = null;
      break;
    }
    d = g.continuation;
  }
  return { cards: c, continuation: d };
}
async function Jg(t, e, n = {}) {
  let i = Math.max(1, n.maxPages ?? 20),
    r = Math.max(1e3, n.budgetMs ?? 8e3),
    a = Date.now(),
    o = t === "playlists" ? fA : mA,
    s =
      t === "playlists"
        ? "FEmusic_liked_playlists"
        : t === "artists"
          ? "FEmusic_library_corpus_artists"
          : "FEmusic_liked_albums",
    c = [],
    l = new Set(),
    u = new Set(),
    d = { card: null },
    f = null;
  if (t !== "artists") {
    try {
      let g = await se("browse", { continuation: o }, e),
        v = La(g);
      (Na(v.cards, t, l, c, d), (f = v.continuation), u.add(o));
    } catch {}
  }
  if (c.length === 0 && !d.card && !f)
    try {
      let g = await se("browse", { browseId: s }, e),
        v = La(g);
      (Na(v.cards, t, l, c, d), (f = v.continuation));
    } catch {}
  if (t === "artists" && c.length === 0 && !f)
    try {
      let g = await se("browse", { browseId: "FEmusic_library_corpus_artists" }, e),
        v = La(g);
      (Na(v.cards, t, l, c, d), (f = v.continuation));
    } catch {}
  let m = 1;
  for (; f && !u.has(f) && m < i && Date.now() - a < r;) {
    u.add(f);
    try {
      let g = await se("browse", { continuation: f }, e),
        v = La(g);
      m += 1;
      let x = Na(v.cards, t, l, c, d);
      if (
        !v.continuation ||
        u.has(v.continuation) ||
        (v.cards.length === 0 && x === 0)
      ) {
        f = null;
        break;
      }
      f = v.continuation;
    } catch {
      break;
    }
  }
  return { cards: c, continuation: f, likedCard: d.card };
}
async function C0(t) {
  let e = mt(t);
  if (!e.cookie?.trim())
    return {
      playlists: [],
      albums: [],
      artists: [],
      playlistsContinuation: null,
      albumsContinuation: null,
      artistsContinuation: null,
      history: [],
      historyContinuation: null,
      liked: null,
    };
  let [n, i, ar, r, a] = await Promise.all([
      Jg("playlists", e, { maxPages: 20, budgetMs: 8e3 }).catch(() => ({
        cards: [],
        continuation: null,
        likedCard: null,
      })),
      Jg("albums", e, { maxPages: 20, budgetMs: 8e3 }).catch(() => ({
        cards: [],
        continuation: null,
        likedCard: null,
      })),
      Jg("artists", e, { maxPages: 8, budgetMs: 6e3 }).catch(() => ({
        cards: [],
        continuation: null,
        likedCard: null,
      })),
      Gc(e, { maxPages: 5, budgetMs: 6e3 }).catch(() => ({
        tracks: [],
        continuation: null,
      })),
      zc(e, { maxPages: 12, budgetMs: 8e3 }).catch(() => null),
    ]),
    o = n.cards,
    s = i.cards,
    c = n.likedCard,
    l = null;
  return (
    a
      ? (l = {
          title: a.title || c?.title || "Titres aim\xE9s",
          subtitle:
            a.subtitle ||
            c?.subtitle ||
            "Playlist officielle \u2022 YouTube Music",
          thumbs:
            a.thumbs.length > 0
              ? a.thumbs
              : c?.thumbs?.length
                ? c.thumbs
                : a.tracks[0]?.thumbs || [],
          tracks: a.tracks,
          count: a.count,
          continuation: a.continuation,
        })
      : c &&
        (l = {
          title: c.title || "Titres aim\xE9s",
          subtitle: c.subtitle || "Playlist officielle \u2022 YouTube Music",
          thumbs: c.thumbs,
          tracks: [],
          count: null,
          continuation: null,
        }),
    {
      playlists: o,
      albums: s,
      artists: ar.cards,
      playlistsContinuation: n.continuation,
      albumsContinuation: i.continuation,
      artistsContinuation: ar.continuation,
      history: r.tracks,
      historyContinuation: r.continuation,
      liked: l,
    }
  );
}
var k0 =
    ":A-Za-z_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD",
  hA = k0 + "\\-.\\d\\u00B7\\u0300-\\u036F\\u203F-\\u2040",
  gA = "[" + k0 + "][" + hA + "]*",
  vA = new RegExp("^" + gA + "$");
function T0(t, e) {
  let n = [],
    i = e.exec(t);
  for (; i;) {
    let r = [];
    r.startIndex = e.lastIndex - i[0].length;
    let a = i.length;
    for (let o = 0; o < a; o++) r.push(i[o]);
    (n.push(r), (i = e.exec(t)));
  }
  return n;
}
var Vc = function (t) {
  let e = vA.exec(t);
  return !(e === null || typeof e > "u");
};
function I0(t) {
  return typeof t < "u";
}
var Gi = [
    "hasOwnProperty",
    "toString",
    "valueOf",
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
  ],
  $a = ["__proto__", "constructor", "prototype"];
var xA = { allowBooleanAttributes: !1, unpairedTags: [] };
function O0(t, e) {
  e = Object.assign({}, xA, e);
  let n = [],
    i = !1,
    r = !1;
  t[0] === "\uFEFF" && (t = t.substr(1));
  for (let a = 0; a < t.length; a++)
    if (t[a] === "<" && t[a + 1] === "?") {
      if (((a += 2), (a = R0(t, a)), a.err)) return a;
    } else if (t[a] === "<") {
      let o = a;
      if ((a++, t[a] === "!")) {
        a = _0(t, a);
        continue;
      } else {
        let s = !1;
        t[a] === "/" && ((s = !0), a++);
        let c = "";
        for (
          ;
          a < t.length &&
          t[a] !== ">" &&
          t[a] !== " " &&
          t[a] !== "	" &&
          t[a] !==
            `
` &&
          t[a] !== "\r";
          a++
        )
          c += t[a];
        if (
          ((c = c.trim()),
          c[c.length - 1] === "/" && ((c = c.substring(0, c.length - 1)), a--),
          !kA(c))
        ) {
          let d;
          return (
            c.trim().length === 0
              ? (d = "Invalid space after '<'.")
              : (d = "Tag '" + c + "' is an invalid name."),
            be("InvalidTag", d, Ne(t, a))
          );
        }
        let l = wA(t, a);
        if (l === !1)
          return be(
            "InvalidAttr",
            "Attributes for '" + c + "' have open quote.",
            Ne(t, a),
          );
        let u = l.value;
        if (((a = l.index), u[u.length - 1] === "/")) {
          let d = a - u.length;
          u = u.substring(0, u.length - 1);
          let f = P0(u, e);
          if (f === !0) i = !0;
          else return be(f.err.code, f.err.msg, Ne(t, d + f.err.line));
        } else if (s)
          if (l.tagClosed) {
            if (u.trim().length > 0)
              return be(
                "InvalidTag",
                "Closing tag '" +
                  c +
                  "' can't have attributes or invalid starting.",
                Ne(t, o),
              );
            if (n.length === 0)
              return be(
                "InvalidTag",
                "Closing tag '" + c + "' has not been opened.",
                Ne(t, o),
              );
            {
              let d = n.pop();
              if (c !== d.tagName) {
                let f = Ne(t, d.tagStartPos);
                return be(
                  "InvalidTag",
                  "Expected closing tag '" +
                    d.tagName +
                    "' (opened in line " +
                    f.line +
                    ", col " +
                    f.col +
                    ") instead of closing tag '" +
                    c +
                    "'.",
                  Ne(t, o),
                );
              }
              n.length == 0 && (r = !0);
            }
          } else
            return be(
              "InvalidTag",
              "Closing tag '" + c + "' doesn't have proper closing.",
              Ne(t, a),
            );
        else {
          let d = P0(u, e);
          if (d !== !0)
            return be(d.err.code, d.err.msg, Ne(t, a - u.length + d.err.line));
          if (r === !0)
            return be(
              "InvalidXml",
              "Multiple possible root nodes found.",
              Ne(t, a),
            );
          (e.unpairedTags.indexOf(c) !== -1 ||
            n.push({ tagName: c, tagStartPos: o }),
            (i = !0));
        }
        for (a++; a < t.length; a++)
          if (t[a] === "<")
            if (t[a + 1] === "!") {
              (a++, (a = _0(t, a)));
              continue;
            } else if (t[a + 1] === "?") {
              if (((a = R0(t, ++a)), a.err)) return a;
            } else break;
          else if (t[a] === "&") {
            let d = AA(t, a);
            if (d == -1)
              return be("InvalidChar", "char '&' is not expected.", Ne(t, a));
            a = d;
          } else if (r === !0 && !Hn(t[a]))
            return be("InvalidXml", "Extra text at the end", Ne(t, a));
        t[a] === "<" && a--;
      }
    } else {
      if (Hn(t[a])) continue;
      return be(
        "InvalidChar",
        "char '" + t[a] + "' is not expected.",
        Ne(t, a),
      );
    }
  if (i) {
    if (n.length == 1)
      return be(
        "InvalidTag",
        "Unclosed tag '" + n[0].tagName + "'.",
        Ne(t, n[0].tagStartPos),
      );
    if (n.length > 0)
      return be(
        "InvalidXml",
        "Invalid '" +
          JSON.stringify(
            n.map((a) => a.tagName),
            null,
            4,
          ).replace(/\r?\n/g, "") +
          "' found.",
        { line: 1, col: 1 },
      );
  } else return be("InvalidXml", "Start tag expected.", 1);
  return !0;
}
function Hn(t) {
  return (
    t === " " ||
    t === "	" ||
    t ===
      `
` ||
    t === "\r"
  );
}
function R0(t, e) {
  let n = e;
  for (; e < t.length; e++)
    if (t[e] == "?" || t[e] == " ") {
      let i = t.substr(n, e - n);
      if (e > 5 && i === "xml")
        return be(
          "InvalidXml",
          "XML declaration allowed only at the start of the document.",
          Ne(t, e),
        );
      if (t[e] == "?" && t[e + 1] == ">") {
        e++;
        break;
      } else continue;
    }
  return e;
}
function _0(t, e) {
  if (t.length > e + 5 && t[e + 1] === "-" && t[e + 2] === "-") {
    for (e += 3; e < t.length; e++)
      if (t[e] === "-" && t[e + 1] === "-" && t[e + 2] === ">") {
        e += 2;
        break;
      }
  } else if (
    t.length > e + 8 &&
    t[e + 1] === "D" &&
    t[e + 2] === "O" &&
    t[e + 3] === "C" &&
    t[e + 4] === "T" &&
    t[e + 5] === "Y" &&
    t[e + 6] === "P" &&
    t[e + 7] === "E"
  ) {
    let n = 1;
    for (e += 8; e < t.length; e++)
      if (t[e] === "<") n++;
      else if (t[e] === ">" && (n--, n === 0)) break;
  } else if (
    t.length > e + 9 &&
    t[e + 1] === "[" &&
    t[e + 2] === "C" &&
    t[e + 3] === "D" &&
    t[e + 4] === "A" &&
    t[e + 5] === "T" &&
    t[e + 6] === "A" &&
    t[e + 7] === "["
  ) {
    for (e += 8; e < t.length; e++)
      if (t[e] === "]" && t[e + 1] === "]" && t[e + 2] === ">") {
        e += 2;
        break;
      }
  }
  return e;
}
var bA = '"',
  yA = "'";
function wA(t, e) {
  let n = "",
    i = "",
    r = !1;
  for (; e < t.length; e++) {
    if (t[e] === bA || t[e] === yA)
      i === "" ? (i = t[e]) : i !== t[e] || (i = "");
    else if (t[e] === ">" && i === "") {
      r = !0;
      break;
    }
    n += t[e];
  }
  return i !== "" ? !1 : { value: n, index: e, tagClosed: r };
}
function SA(t) {
  let e = [],
    n = t.length,
    i = 0;
  for (; i < n;) {
    let r = i;
    for (; i < n && Hn(t[i]);) i++;
    if (i >= n) break;
    if (t[i] === "=") {
      i++;
      continue;
    }
    let a = t.slice(r, i),
      o = i;
    for (; i < n && !Hn(t[i]) && t[i] !== "=";) i++;
    let s = t.slice(o, i),
      c,
      l = i;
    for (; l < n && Hn(t[l]);) l++;
    l < n && t[l] === "=" && ((c = t.slice(i, l + 1)), (i = l + 1));
    let u,
      d,
      f = i;
    for (; f < n && Hn(t[f]);) f++;
    if (f < n && (t[f] === '"' || t[f] === "'")) {
      let g = f + 1,
        v = t.indexOf(t[f], g);
      v !== -1 && ((u = t[f]), (d = t.slice(g, v)), (i = v + 1));
    }
    let m = { startIndex: r };
    ((m[1] = a),
      (m[2] = s),
      (m[3] = c),
      (m[4] = u !== void 0 ? !0 : void 0),
      (m[5] = u),
      (m[6] = d),
      e.push(m));
  }
  return e;
}
function P0(t, e) {
  let n = SA(t),
    i = {};
  for (let r = 0; r < n.length; r++) {
    if (n[r][1].length === 0)
      return be(
        "InvalidAttr",
        "Attribute '" + n[r][2] + "' has no space in starting.",
        Vi(n[r]),
      );
    if (n[r][3] !== void 0 && n[r][4] === void 0)
      return be(
        "InvalidAttr",
        "Attribute '" + n[r][2] + "' is without value.",
        Vi(n[r]),
      );
    if (n[r][3] === void 0 && !e.allowBooleanAttributes)
      return be(
        "InvalidAttr",
        "boolean attribute '" + n[r][2] + "' is not allowed.",
        Vi(n[r]),
      );
    let a = n[r][2];
    if (!CA(a))
      return be(
        "InvalidAttr",
        "Attribute '" + a + "' is an invalid name.",
        Vi(n[r]),
      );
    if (!Object.prototype.hasOwnProperty.call(i, a)) i[a] = 1;
    else
      return be("InvalidAttr", "Attribute '" + a + "' is repeated.", Vi(n[r]));
  }
  return !0;
}
function EA(t, e) {
  let n = /\d/;
  for (t[e] === "x" && (e++, (n = /[\da-fA-F]/)); e < t.length; e++) {
    if (t[e] === ";") return e;
    if (!t[e].match(n)) break;
  }
  return -1;
}
function AA(t, e) {
  if ((e++, t[e] === ";")) return -1;
  if (t[e] === "#") return (e++, EA(t, e));
  let n = 0;
  for (; e < t.length; e++, n++)
    if (!(t[e].match(/\w/) && n < 20)) {
      if (t[e] === ";") break;
      return -1;
    }
  return e;
}
function be(t, e, n) {
  return { err: { code: t, msg: e, line: n.line || n, col: n.col } };
}
function CA(t) {
  return Vc(t);
}
function kA(t) {
  return Vc(t);
}
function Ne(t, e) {
  let n = t.substring(0, e).split(/\r?\n/);
  return { line: n.length, col: n[n.length - 1].length + 1 };
}
function Vi(t) {
  return t.startIndex + t[1].length;
}
var Wc = {
  cent: "\xA2",
  pound: "\xA3",
  curren: "\xA4",
  yen: "\xA5",
  euro: "\u20AC",
  dollar: "$",
  fnof: "\u0192",
  inr: "\u20B9",
  af: "\u060B",
  birr: "\u1265\u122D",
  peso: "\u20B1",
  rub: "\u20BD",
  won: "\u20A9",
  yuan: "\xA5",
  cedil: "\xB8",
};
var Wi = { amp: "&", apos: "'", gt: ">", lt: "<", quot: '"' },
  Yc = {
    nbsp: "\xA0",
    copy: "\xA9",
    reg: "\xAE",
    trade: "\u2122",
    mdash: "\u2014",
    ndash: "\u2013",
    hellip: "\u2026",
    laquo: "\xAB",
    raquo: "\xBB",
    lsquo: "\u2018",
    rsquo: "\u2019",
    ldquo: "\u201C",
    rdquo: "\u201D",
    bull: "\u2022",
    para: "\xB6",
    sect: "\xA7",
    deg: "\xB0",
    frac12: "\xBD",
    frac14: "\xBC",
    frac34: "\xBE",
  };
var zn = Object.freeze({ ALLOW: "allow", BLOCK: "block", THROW: "throw" }),
  TA = new Set("!?\\\\/[]$%{}^&*()<>|+");
function L0(t) {
  if (t[0] === "#")
    throw new Error(
      `[EntityReplacer] Invalid character '#' in entity name: "${t}"`,
    );
  for (let e of t)
    if (TA.has(e))
      throw new Error(
        `[EntityReplacer] Invalid character '${e}' in entity name: "${t}"`,
      );
  return t;
}
function Yi(...t) {
  let e = Object.create(null);
  for (let n of t)
    if (n)
      for (let i of Object.keys(n)) {
        let r = n[i];
        if (typeof r == "string") e[i] = r;
        else if (r && typeof r == "object" && r.val !== void 0) {
          let a = r.val;
          typeof a == "string" && (e[i] = a);
        }
      }
  return e;
}
var ln = "external",
  Ha = "base",
  Xc = "all";
function IA(t) {
  return !t || t === ln
    ? new Set([ln])
    : t === Xc
      ? new Set([Xc])
      : t === Ha
        ? new Set([Ha])
        : Array.isArray(t)
          ? new Set(t)
          : new Set([ln]);
}
var Fe = Object.freeze({ allow: 0, leave: 1, remove: 2, throw: 3 }),
  RA = new Set([9, 10, 13]);
function _A(t) {
  if (!t) return { xmlVersion: 1, onLevel: Fe.allow, nullLevel: Fe.remove };
  let e = t.xmlVersion === 1.1 ? 1.1 : 1,
    n = Fe[t.onNCR] ?? Fe.allow,
    i = Fe[t.nullNCR] ?? Fe.remove,
    r = Math.max(i, Fe.remove);
  return { xmlVersion: e, onLevel: n, nullLevel: r };
}
var Gn = class {
  constructor(e = {}) {
    ((this._limit = e.limit || {}),
      (this._maxTotalExpansions = this._limit.maxTotalExpansions || 0),
      (this._maxExpandedLength = this._limit.maxExpandedLength || 0),
      (this._postCheck =
        typeof e.postCheck == "function" ? e.postCheck : (i) => i),
      (this._limitTiers = IA(this._limit.applyLimitsTo ?? ln)),
      (this._numericAllowed = e.numericAllowed ?? !0),
      (this._baseMap = Yi(Wi, e.namedEntities || null)),
      (this._externalMap = Object.create(null)),
      (this._inputMap = Object.create(null)),
      (this._totalExpansions = 0),
      (this._expandedLength = 0),
      (this._removeSet = new Set(
        e.remove && Array.isArray(e.remove) ? e.remove : [],
      )),
      (this._leaveSet = new Set(
        e.leave && Array.isArray(e.leave) ? e.leave : [],
      )));
    let n = _A(e.ncr);
    ((this._ncrXmlVersion = n.xmlVersion),
      (this._ncrOnLevel = n.onLevel),
      (this._ncrNullLevel = n.nullLevel),
      (this._onExternalEntity =
        typeof e.onExternalEntity == "function" ? e.onExternalEntity : null),
      (this._onInputEntity =
        typeof e.onInputEntity == "function" ? e.onInputEntity : null));
  }
  _applyRegistrationHook(e, n, i, r) {
    if (!e) return !0;
    let a = e(n, i);
    if (a === zn.BLOCK) return !1;
    if (a === zn.THROW)
      throw new Error(
        `[EntityDecoder] Registration of ${r} entity "&${n};" was rejected by hook`,
      );
    return !0;
  }
  setExternalEntities(e) {
    if (e) for (let r of Object.keys(e)) L0(r);
    if (!this._onExternalEntity) {
      this._externalMap = Yi(e);
      return;
    }
    let n = Yi(e),
      i = Object.create(null);
    for (let [r, a] of Object.entries(n))
      this._applyRegistrationHook(this._onExternalEntity, r, a, "external") &&
        (i[r] = a);
    this._externalMap = i;
  }
  addExternalEntity(e, n) {
    (L0(e),
      typeof n == "string" &&
        n.indexOf("&") === -1 &&
        this._applyRegistrationHook(this._onExternalEntity, e, n, "external") &&
        (this._externalMap[e] = n));
  }
  addInputEntities(e) {
    if (
      ((this._totalExpansions = 0),
      (this._expandedLength = 0),
      !this._onInputEntity)
    ) {
      this._inputMap = Yi(e);
      return;
    }
    let n = Yi(e),
      i = Object.create(null);
    for (let [r, a] of Object.entries(n))
      this._applyRegistrationHook(this._onInputEntity, r, a, "input") &&
        (i[r] = a);
    this._inputMap = i;
  }
  reset() {
    return (
      (this._inputMap = Object.create(null)),
      (this._totalExpansions = 0),
      (this._expandedLength = 0),
      this
    );
  }
  setXmlVersion(e) {
    this._ncrXmlVersion = e === 1.1 ? 1.1 : 1;
  }
  decode(e) {
    if (typeof e != "string" || e.length === 0 || e.indexOf("&") === -1)
      return e;
    let n = e,
      i = [],
      r = e.length,
      a = 0,
      o = 0,
      s = this._maxTotalExpansions > 0,
      c = this._maxExpandedLength > 0,
      l = s || c;
    for (; o < r;) {
      if (e.charCodeAt(o) !== 38) {
        o++;
        continue;
      }
      let d = o + 1;
      for (; d < r && e.charCodeAt(d) !== 59 && d - o <= 32;) d++;
      if (d >= r || e.charCodeAt(d) !== 59) {
        o++;
        continue;
      }
      let f = e.slice(o + 1, d);
      if (f.length === 0) {
        o++;
        continue;
      }
      let m, g;
      if (this._removeSet.has(f)) ((m = ""), g === void 0 && (g = ln));
      else if (this._leaveSet.has(f)) {
        o++;
        continue;
      } else if (f.charCodeAt(0) === 35) {
        let v = this._resolveNCR(f);
        if (v === void 0) {
          o++;
          continue;
        }
        ((m = v), (g = Ha));
      } else {
        let v = this._resolveName(f);
        ((m = v?.value), (g = v?.tier));
      }
      if (m === void 0) {
        o++;
        continue;
      }
      if (
        (o > a && i.push(e.slice(a, o)),
        i.push(m),
        (a = d + 1),
        (o = a),
        l && this._tierCounts(g))
      ) {
        if (
          s &&
          (this._totalExpansions++,
          this._totalExpansions > this._maxTotalExpansions)
        )
          throw new Error(
            `[EntityReplacer] Entity expansion count limit exceeded: ${this._totalExpansions} > ${this._maxTotalExpansions}`,
          );
        if (c) {
          let v = m.length - (f.length + 2);
          if (
            v > 0 &&
            ((this._expandedLength += v),
            this._expandedLength > this._maxExpandedLength)
          )
            throw new Error(
              `[EntityReplacer] Expanded content length limit exceeded: ${this._expandedLength} > ${this._maxExpandedLength}`,
            );
        }
      }
    }
    a < r && i.push(e.slice(a));
    let u = i.length === 0 ? e : i.join("");
    return this._postCheck(u, n);
  }
  _tierCounts(e) {
    return this._limitTiers.has(Xc) ? !0 : this._limitTiers.has(e);
  }
  _resolveName(e) {
    if (e in this._inputMap) return { value: this._inputMap[e], tier: ln };
    if (e in this._externalMap)
      return { value: this._externalMap[e], tier: ln };
    if (e in this._baseMap) return { value: this._baseMap[e], tier: Ha };
  }
  _classifyNCR(e) {
    return e === 0
      ? this._ncrNullLevel
      : (e >= 55296 && e <= 57343) ||
          (this._ncrXmlVersion === 1 && e >= 1 && e <= 31 && !RA.has(e))
        ? Fe.remove
        : -1;
  }
  _applyNCRAction(e, n, i) {
    switch (e) {
      case Fe.allow:
        return String.fromCodePoint(i);
      case Fe.remove:
        return "";
      case Fe.leave:
        return;
      case Fe.throw:
        throw new Error(
          `[EntityDecoder] Prohibited numeric character reference &${n}; (U+${i.toString(16).toUpperCase().padStart(4, "0")})`,
        );
      default:
        return String.fromCodePoint(i);
    }
  }
  _resolveNCR(e) {
    let n = e.charCodeAt(1),
      i;
    if (
      (n === 120 || n === 88
        ? (i = parseInt(e.slice(2), 16))
        : (i = parseInt(e.slice(1), 10)),
      Number.isNaN(i) || i < 0 || i > 1114111)
    )
      return;
    let r = this._classifyNCR(i);
    if (!this._numericAllowed && r < Fe.remove) return;
    let a = r === -1 ? this._ncrOnLevel : Math.max(this._ncrOnLevel, r);
    return this._applyNCRAction(a, e, i);
  }
};
var N0 = (t) => (Gi.includes(t) ? "__" + t : t),
  PA = {
    preserveOrder: !1,
    attributeNamePrefix: "@_",
    attributesGroupName: !1,
    textNodeName: "#text",
    ignoreAttributes: !0,
    removeNSPrefix: !1,
    allowBooleanAttributes: !1,
    parseTagValue: !0,
    parseAttributeValue: !1,
    trimValues: !0,
    cdataPropName: !1,
    numberParseOptions: {
      hex: !0,
      leadingZeros: !0,
      eNotation: !0,
      unicode: !1,
    },
    tagValueProcessor: function (t, e) {
      return e;
    },
    attributeValueProcessor: function (t, e) {
      return e;
    },
    stopNodes: [],
    alwaysCreateTextNode: !1,
    isArray: () => !1,
    commentPropName: !1,
    unpairedTags: [],
    processEntities: !0,
    htmlEntities: !1,
    entityDecoder: null,
    ignoreDeclaration: !1,
    ignorePiTags: !1,
    transformTagName: !1,
    transformAttributeName: !1,
    updateTag: function (t, e, n) {
      return t;
    },
    captureMetaData: !1,
    maxNestedTags: 100,
    strictReservedNames: !0,
    jPath: !0,
    onDangerousProperty: N0,
  };
function OA(t, e) {
  if (typeof t != "string") return;
  let n = t.toLowerCase();
  if (Gi.some((i) => n === i.toLowerCase()))
    throw new Error(
      `[SECURITY] Invalid ${e}: "${t}" is a reserved JavaScript keyword that could cause prototype pollution`,
    );
  if ($a.some((i) => n === i.toLowerCase()))
    throw new Error(
      `[SECURITY] Invalid ${e}: "${t}" is a reserved JavaScript keyword that could cause prototype pollution`,
    );
}
function M0(t, e) {
  return typeof t == "boolean"
    ? {
        enabled: t,
        maxEntitySize: 1e4,
        maxExpansionDepth: 1e4,
        maxTotalExpansions: 1 / 0,
        maxExpandedLength: 1e5,
        maxEntityCount: 1e3,
        allowedTags: null,
        tagFilter: null,
        appliesTo: "all",
      }
    : typeof t == "object" && t !== null
      ? {
          enabled: t.enabled !== !1,
          maxEntitySize: Math.max(1, t.maxEntitySize ?? 1e4),
          maxExpansionDepth: Math.max(1, t.maxExpansionDepth ?? 1e4),
          maxTotalExpansions: Math.max(1, t.maxTotalExpansions ?? 1 / 0),
          maxExpandedLength: Math.max(1, t.maxExpandedLength ?? 1e5),
          maxEntityCount: Math.max(1, t.maxEntityCount ?? 1e3),
          allowedTags: t.allowedTags ?? null,
          tagFilter: t.tagFilter ?? null,
          appliesTo: t.appliesTo ?? "all",
        }
      : M0(!0);
}
var j0 = function (t) {
  let e = Object.assign({}, PA, t),
    n = [
      { value: e.attributeNamePrefix, name: "attributeNamePrefix" },
      { value: e.attributesGroupName, name: "attributesGroupName" },
      { value: e.textNodeName, name: "textNodeName" },
      { value: e.cdataPropName, name: "cdataPropName" },
      { value: e.commentPropName, name: "commentPropName" },
    ];
  for (let { value: i, name: r } of n) i && OA(i, r);
  return (
    e.onDangerousProperty === null && (e.onDangerousProperty = N0),
    (e.processEntities = M0(e.processEntities, e.htmlEntities)),
    (e.unpairedTagsSet = new Set(e.unpairedTags)),
    e.stopNodes &&
      Array.isArray(e.stopNodes) &&
      (e.stopNodes = e.stopNodes.map((i) =>
        typeof i == "string" && i.startsWith("*.") ? ".." + i.substring(2) : i,
      )),
    e
  );
};
var un;
typeof Symbol != "function"
  ? (un = "@@xmlMetadata")
  : (un = Symbol("XML Node Metadata"));
var qe = class {
  constructor(e) {
    ((this.tagname = e), (this.child = []), (this[":@"] = Object.create(null)));
  }
  add(e, n) {
    (e === "__proto__" && (e = "#__proto__"), this.child.push({ [e]: n }));
  }
  addChild(e, n) {
    (e.tagname === "__proto__" && (e.tagname = "#__proto__"),
      e[":@"] && Object.keys(e[":@"]).length > 0
        ? this.child.push({ [e.tagname]: e.child, ":@": e[":@"] })
        : this.child.push({ [e.tagname]: e.child }),
      this.addStartIndex(n));
  }
  addStartIndex(e) {
    e !== void 0 && (this.child[this.child.length - 1][un] = { startIndex: e });
  }
  addEndIndex(e) {
    let n = this.child[this.child.length - 1];
    n !== void 0 &&
      n[un] !== void 0 &&
      n[un].endIndex === void 0 &&
      (n[un].endIndex = e);
  }
  static getMetaDataSymbol() {
    return un;
  }
};
var F0 =
    ":A-Za-z_\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD",
  LA = F0 + "\\-\\.\\d\xB7\u0300-\u036F\u203F-\u2040",
  q0 =
    ":A-Za-z_\xC0-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}",
  NA = q0 + "\\-\\.\\d\xB7\u0300-\u036F\u0487\u203F-\u2040",
  Kc = (t, e, n = "") => {
    let i = t.replace(":", ""),
      r = e.replace(":", ""),
      a = `[${i}][${r}]*`;
    return {
      name: new RegExp(`^[${t}][${e}]*$`, n),
      ncName: new RegExp(`^${a}$`, n),
      qName: new RegExp(`^${a}(?::${a})?$`, n),
      nmToken: new RegExp(`^[${e}]+$`, n),
      nmTokens: new RegExp(`^[${e}]+(?:\\s+[${e}]+)*$`, n),
    };
  },
  MA = Kc(F0, LA),
  jA = Kc(q0, NA, "u"),
  D0 = ":A-Za-z_",
  FA = D0 + "\\-\\.\\d",
  qA = Kc(D0, FA),
  DA = (t = "1.0", e = !1) => (e ? qA : t === "1.1" ? jA : MA);
var Qc = (t, { xmlVersion: e = "1.0", asciiOnly: n = !1 } = {}) =>
  DA(e, n).qName.test(t);
var Ki = class {
    constructor(e, n) {
      ((this.suppressValidationErr = !e),
        (this.options = e),
        (this.xmlVersion = n || 1));
    }
    setXmlVersion(e = 1) {
      this.xmlVersion = e;
    }
    readDocType(e, n) {
      let i = Object.create(null),
        r = 0;
      if (
        e[n + 3] === "O" &&
        e[n + 4] === "C" &&
        e[n + 5] === "T" &&
        e[n + 6] === "Y" &&
        e[n + 7] === "P" &&
        e[n + 8] === "E"
      ) {
        n = n + 9;
        let a = 1,
          o = !1,
          s = !1,
          c = null,
          l = "";
        for (; n < e.length; n++) {
          if (c !== null) {
            (e[n] === c && (c = null), (l += e[n]));
            continue;
          }
          if (!o && !s && (e[n] === '"' || e[n] === "'")) {
            ((c = e[n]), (l += e[n]));
            continue;
          }
          if (e[n] === "<" && !s) {
            if (o && pn(e, "!ENTITY", n)) {
              n += 7;
              let u, d;
              if (
                (([u, d, n] = this.readEntityExp(
                  e,
                  n + 1,
                  this.suppressValidationErr,
                )),
                d.indexOf("&") === -1)
              ) {
                if (
                  this.options.enabled !== !1 &&
                  this.options.maxEntityCount != null &&
                  r >= this.options.maxEntityCount
                )
                  throw new Error(
                    `Entity count (${r + 1}) exceeds maximum allowed (${this.options.maxEntityCount})`,
                  );
                ((i[u] = d), r++);
              }
            } else if (o && pn(e, "!ELEMENT", n)) {
              n += 8;
              let { index: u } = this.readElementExp(e, n + 1);
              n = u;
            } else if (o && pn(e, "!ATTLIST", n)) n += 8;
            else if (o && pn(e, "!NOTATION", n)) {
              n += 9;
              let { index: u } = this.readNotationExp(
                e,
                n + 1,
                this.suppressValidationErr,
              );
              n = u;
            } else if (pn(e, "!--", n)) s = !0;
            else throw new Error("Invalid DOCTYPE");
            (a++, (l = ""));
          } else if (e[n] === ">") {
            if (
              (s
                ? e[n - 1] === "-" && e[n - 2] === "-" && ((s = !1), a--)
                : a--,
              a === 0)
            )
              break;
          } else e[n] === "[" ? (o = !0) : (l += e[n]);
        }
        if (c !== null || a !== 0) throw new Error("Unclosed DOCTYPE");
      } else throw new Error("Invalid Tag instead of DOCTYPE");
      return { entities: i, i: n };
    }
    readEntityExp(e, n) {
      n = De(e, n);
      let i = n;
      for (; n < e.length && !/\s/.test(e[n]) && e[n] !== '"' && e[n] !== "'";)
        n++;
      let r = e.substring(i, n);
      if (
        (Xi(r, { xmlVersion: this.xmlVersion }),
        (n = De(e, n)),
        !this.suppressValidationErr)
      ) {
        if (e.substring(n, n + 6).toUpperCase() === "SYSTEM")
          throw new Error("External entities are not supported");
        if (e[n] === "%")
          throw new Error("Parameter entities are not supported");
      }
      let a = "";
      if (
        (([n, a] = this.readIdentifierVal(e, n, "entity")),
        this.options.enabled !== !1 &&
          this.options.maxEntitySize != null &&
          a.length > this.options.maxEntitySize)
      )
        throw new Error(
          `Entity "${r}" size (${a.length}) exceeds maximum allowed size (${this.options.maxEntitySize})`,
        );
      return (n--, [r, a, n]);
    }
    readNotationExp(e, n) {
      n = De(e, n);
      let i = n;
      for (; n < e.length && !/\s/.test(e[n]);) n++;
      let r = e.substring(i, n);
      (!this.suppressValidationErr && Xi(r, { xmlVersion: this.xmlVersion }),
        (n = De(e, n)));
      let a = e.substring(n, n + 6).toUpperCase();
      if (!this.suppressValidationErr && a !== "SYSTEM" && a !== "PUBLIC")
        throw new Error(`Expected SYSTEM or PUBLIC, found "${a}"`);
      ((n += a.length), (n = De(e, n)));
      let o = null,
        s = null;
      if (a === "PUBLIC")
        (([n, o] = this.readIdentifierVal(e, n, "publicIdentifier")),
          (n = De(e, n)),
          (e[n] === '"' || e[n] === "'") &&
            ([n, s] = this.readIdentifierVal(e, n, "systemIdentifier")));
      else if (
        a === "SYSTEM" &&
        (([n, s] = this.readIdentifierVal(e, n, "systemIdentifier")),
        !this.suppressValidationErr && !s)
      )
        throw new Error(
          "Missing mandatory system identifier for SYSTEM notation",
        );
      return {
        notationName: r,
        publicIdentifier: o,
        systemIdentifier: s,
        index: --n,
      };
    }
    readIdentifierVal(e, n, i) {
      let r = "",
        a = e[n];
      if (a !== '"' && a !== "'")
        throw new Error(`Expected quoted string, found "${a}"`);
      n++;
      let o = n;
      for (; n < e.length && e[n] !== a;) n++;
      if (((r = e.substring(o, n)), e[n] !== a))
        throw new Error(`Unterminated ${i} value`);
      return (n++, [n, r]);
    }
    readElementExp(e, n) {
      n = De(e, n);
      let i = n;
      for (; n < e.length && !/\s/.test(e[n]);) n++;
      let r = e.substring(i, n);
      if (
        !this.suppressValidationErr &&
        !Qc(r, { xmlVersion: this.xmlVersion })
      )
        throw new Error(`Invalid element name: "${r}"`);
      n = De(e, n);
      let a = "";
      if (e[n] === "E" && pn(e, "MPTY", n)) n += 4;
      else if (e[n] === "A" && pn(e, "NY", n)) n += 2;
      else if (e[n] === "(") {
        n++;
        let o = n;
        for (; n < e.length && e[n] !== ")";) n++;
        if (((a = e.substring(o, n)), e[n] !== ")"))
          throw new Error("Unterminated content model");
      } else if (!this.suppressValidationErr)
        throw new Error(`Invalid Element Expression, found "${e[n]}"`);
      return { elementName: r, contentModel: a.trim(), index: n };
    }
    readAttlistExp(e, n) {
      n = De(e, n);
      let i = n;
      for (; n < e.length && !/\s/.test(e[n]);) n++;
      let r = e.substring(i, n);
      for (
        Xi(r, { xmlVersion: this.xmlVersion }), n = De(e, n), i = n;
        n < e.length && !/\s/.test(e[n]);
      )
        n++;
      let a = e.substring(i, n);
      if (!Xi(a, { xmlVersion: this.xmlVersion }))
        throw new Error(`Invalid attribute name: "${a}"`);
      n = De(e, n);
      let o = "";
      if (e.substring(n, n + 8).toUpperCase() === "NOTATION") {
        if (((o = "NOTATION"), (n += 8), (n = De(e, n)), e[n] !== "("))
          throw new Error(`Expected '(', found "${e[n]}"`);
        n++;
        let c = [];
        for (; n < e.length && e[n] !== ")";) {
          let l = n;
          for (; n < e.length && e[n] !== "|" && e[n] !== ")";) n++;
          let u = e.substring(l, n);
          if (((u = u.trim()), !Xi(u, { xmlVersion: this.xmlVersion })))
            throw new Error(`Invalid notation name: "${u}"`);
          (c.push(u), e[n] === "|" && (n++, (n = De(e, n))));
        }
        if (e[n] !== ")") throw new Error("Unterminated list of notations");
        (n++, (o += " (" + c.join("|") + ")"));
      } else {
        let c = n;
        for (; n < e.length && !/\s/.test(e[n]);) n++;
        o += e.substring(c, n);
        let l = [
          "CDATA",
          "ID",
          "IDREF",
          "IDREFS",
          "ENTITY",
          "ENTITIES",
          "NMTOKEN",
          "NMTOKENS",
        ];
        if (!this.suppressValidationErr && !l.includes(o.toUpperCase()))
          throw new Error(`Invalid attribute type: "${o}"`);
      }
      n = De(e, n);
      let s = "";
      return (
        e.substring(n, n + 8).toUpperCase() === "#REQUIRED"
          ? ((s = "#REQUIRED"), (n += 8))
          : e.substring(n, n + 7).toUpperCase() === "#IMPLIED"
            ? ((s = "#IMPLIED"), (n += 7))
            : ([n, s] = this.readIdentifierVal(e, n, "ATTLIST")),
        {
          elementName: r,
          attributeName: a,
          attributeType: o,
          defaultValue: s,
          index: n,
        }
      );
    }
  },
  De = (t, e) => {
    for (; e < t.length && /\s/.test(t[e]);) e++;
    return e;
  };
function pn(t, e, n) {
  for (let i = 0; i < e.length; i++) if (e[i] !== t[n + i + 1]) return !1;
  return !0;
}
function Xi(t, e) {
  if (Qc(t, { xmlVersion: e })) return t;
  throw new Error(`Invalid entity name ${t}`);
}
var BA = [
    48, 1632, 1776, 2406, 2534, 2662, 2790, 2918, 3046, 3174, 3302, 3430, 3558,
    3664, 3792, 3872, 4160, 4240, 6112, 6160, 6470, 6608, 6784, 6800, 6992,
    7088, 7232, 7248, 65296, 120782, 120792, 120802, 120812, 120822, 66720,
    68912, 69734, 69872, 69942, 70096, 70384, 70736, 70864, 71248, 71360, 71472,
    71904, 72016, 72688, 72784, 73040, 73120, 73552, 92768, 92864, 93008,
    123200, 123632, 124144, 125264, 130032,
  ],
  za = 255,
  Ga = new Map(),
  B0 = 65535,
  U0 = 1632,
  Vn = U0,
  UA = B0 - U0 + 1,
  Va = new Uint8Array(UA).fill(za);
for (let t of BA)
  for (let e = 0; e < 10; e++) {
    let n = t + e;
    n <= B0 ? (Va[n - Vn] = e) : Ga.set(n, e);
  }
var $0 = 48,
  H0 = 57,
  z0 = 45,
  Wa = new Set([8722, 65293, 65123]);
function $A(t) {
  if (typeof t != "string") return t;
  let e = t.length;
  if (e === 0) return t;
  let n = -1;
  for (let r = 0; r < e; r++) {
    let a = t.charCodeAt(r);
    if (!((a >= $0 && a <= H0) || a === z0)) {
      if (a < Vn) {
        if (Wa.has(a)) {
          n = r;
          break;
        }
        continue;
      }
      if (a >= 55296 && a <= 56319) {
        if (r + 1 < e) {
          let o = t.charCodeAt(r + 1);
          if (o >= 56320 && o <= 57343) {
            let s = 65536 + ((a - 55296) << 10) + (o - 56320);
            if (Ga.has(s)) {
              n = r;
              break;
            }
          }
        }
        continue;
      }
      if (Va[a - Vn] !== za || Wa.has(a)) {
        n = r;
        break;
      }
    }
  }
  if (n === -1) return t;
  let i = [];
  n > 0 && i.push(t.slice(0, n));
  for (let r = n; r < e; r++) {
    let a = t.charCodeAt(r);
    if ((a >= $0 && a <= H0) || a === z0) {
      i.push(t[r]);
      continue;
    }
    if (a < Vn) {
      i.push(Wa.has(a) ? "-" : t[r]);
      continue;
    }
    if (a >= 55296 && a <= 56319) {
      if (r + 1 < e) {
        let s = t.charCodeAt(r + 1);
        if (s >= 56320 && s <= 57343) {
          let c = 65536 + ((a - 55296) << 10) + (s - 56320),
            l = Ga.get(c);
          if (l !== void 0) {
            (i.push(String.fromCharCode(l + 48)), r++);
            continue;
          }
        }
      }
      i.push(t[r]);
      continue;
    }
    if (Wa.has(a)) {
      i.push("-");
      continue;
    }
    let o = Va[a - Vn];
    i.push(o !== za ? String.fromCharCode(o + 48) : t[r]);
  }
  return i.join("");
}
var G0 = $A;
var HA = /^[-+]?0x[a-fA-F0-9]+$/,
  zA = /^0b[01]+$/,
  GA = /^0o[0-7]+$/,
  VA = /^([\-\+])?(0*)([0-9]*(\.[0-9]*)?)$/,
  WA = {
    hex: !0,
    binary: !1,
    octal: !1,
    leadingZeros: !0,
    decimalPoint: ".",
    eNotation: !0,
    infinity: "original",
    unicode: !1,
  };
function Zc(t, e = {}) {
  if (((e = Object.assign({}, WA, e)), !t || typeof t != "string")) return t;
  let n = t.trim();
  if (n.length === 0) return t;
  if (e.skipLike !== void 0 && e.skipLike.test(n)) return t;
  if (n === "0" || (e.unicode && ((n = G0(n)), n === "0"))) return 0;
  if (e.hex && HA.test(n)) return Jc(n, 16);
  if (e.binary && zA.test(n)) return Jc(n, 2);
  if (e.octal && GA.test(n)) return Jc(n, 8);
  if (isFinite(n)) {
    if (n.includes("e") || n.includes("E")) return XA(t, n, e);
    {
      let i = VA.exec(n);
      if (i) {
        let r = i[1] || "",
          a = i[2],
          o = KA(i[3]),
          s = r ? n[a.length + 1] === "." : n[a.length] === ".";
        if (!e.leadingZeros && (a.length > 1 || (a.length === 1 && !s)))
          return t;
        {
          let c = Number(n),
            l = String(c);
          if (c === 0) return c;
          if (l.search(/[eE]/) !== -1) return e.eNotation ? c : t;
          if (n.indexOf(".") !== -1)
            return l === "0" || l === o || l === `${r}${o}` ? c : t;
          let u = a ? o : n;
          return a
            ? u === l || r + u === l
              ? c
              : t
            : u === l || u === r + l
              ? c
              : t;
        }
      } else return t;
    }
  } else {
    let i = Number(n);
    return Number.isNaN(i) ? t : QA(t, i, e);
  }
}
var YA = /^([-+])?(0*)(\d*(\.\d*)?[eE][-\+]?\d+)$/;
function XA(t, e, n) {
  if (!n.eNotation) return t;
  let i = e.match(YA);
  if (i) {
    let r = i[1] || "",
      a = i[3].indexOf("e") === -1 ? "E" : "e",
      o = i[2],
      s = r ? e[o.length + 1] === a : e[o.length] === a;
    return o.length > 1 && s
      ? t
      : o.length === 1 && (i[3].startsWith(`.${a}`) || i[3][0] === a)
        ? Number(e)
        : o.length > 0
          ? n.leadingZeros && !s
            ? Number(e)
            : t
          : Number(e);
  } else return t;
}
function KA(t) {
  if (t && t.indexOf(".") !== -1) {
    let e = t.length;
    for (; e > 0 && t.charCodeAt(e - 1) === 48;) e--;
    return (
      (t = t.slice(0, e)),
      t === "."
        ? (t = "0")
        : t[0] === "."
          ? (t = "0" + t)
          : t[t.length - 1] === "." && (t = t.substring(0, t.length - 1)),
      t
    );
  }
  return t;
}
function Jc(t, e) {
  let n = t.trim();
  if (((e === 2 || e === 8) && (t = n.substring(2)), parseInt))
    return parseInt(t, e);
  if (Number.parseInt) return Number.parseInt(t, e);
  if (window && window.parseInt) return window.parseInt(t, e);
  throw new Error(
    "parseInt, Number.parseInt, window.parseInt are not supported",
  );
}
function QA(t, e, n) {
  let i = e === 1 / 0;
  switch (n.infinity.toLowerCase()) {
    case "null":
      return null;
    case "infinity":
      return e;
    case "string":
      return i ? "Infinity" : "-Infinity";
    default:
      return t;
  }
}
function el(t) {
  return typeof t == "function"
    ? t
    : Array.isArray(t)
      ? (e) => {
          for (let n of t)
            if (
              (typeof n == "string" && e === n) ||
              (n instanceof RegExp && n.test(e))
            )
              return !0;
        }
      : () => !1;
}
var dn = class {
  constructor(e, n = {}, i) {
    ((this.pattern = e),
      (this.separator = n.separator || "."),
      (this.segments = this._parse(e)),
      (this.data = i),
      (this._hasDeepWildcard = this.segments.some(
        (r) => r.type === "deep-wildcard",
      )),
      (this._hasAttributeCondition = this.segments.some(
        (r) => r.attrName !== void 0,
      )),
      (this._hasPositionSelector = this.segments.some(
        (r) => r.position !== void 0,
      )));
  }
  _parse(e) {
    let n = [],
      i = 0,
      r = "";
    for (; i < e.length;)
      e[i] === this.separator
        ? i + 1 < e.length && e[i + 1] === this.separator
          ? (r.trim() && (n.push(this._parseSegment(r.trim())), (r = "")),
            n.push({ type: "deep-wildcard" }),
            (i += 2))
          : (r.trim() && n.push(this._parseSegment(r.trim())), (r = ""), i++)
        : ((r += e[i]), i++);
    return (r.trim() && n.push(this._parseSegment(r.trim())), n);
  }
  _parseSegment(e) {
    let n = { type: "tag" },
      i = null,
      r = e,
      a = e.match(/^([^\[]+)(\[[^\]]*\])(.*)$/);
    if (a && ((r = a[1] + a[3]), a[2])) {
      let u = a[2].slice(1, -1);
      u && (i = u);
    }
    let o,
      s = r;
    if (r.includes("::")) {
      let u = r.indexOf("::");
      if (((o = r.substring(0, u).trim()), (s = r.substring(u + 2).trim()), !o))
        throw new Error(`Invalid namespace in pattern: ${e}`);
    }
    let c,
      l = null;
    if (s.includes(":")) {
      let u = s.lastIndexOf(":"),
        d = s.substring(0, u).trim(),
        f = s.substring(u + 1).trim();
      ["first", "last", "odd", "even"].includes(f) || /^nth\(\d+\)$/.test(f)
        ? ((c = d), (l = f))
        : (c = s);
    } else c = s;
    if (!c) throw new Error(`Invalid segment pattern: ${e}`);
    if (((n.tag = c), o && (n.namespace = o), i))
      if (i.includes("=")) {
        let u = i.indexOf("=");
        ((n.attrName = i.substring(0, u).trim()),
          (n.attrValue = i.substring(u + 1).trim()));
      } else n.attrName = i.trim();
    if (l) {
      let u = l.match(/^nth\((\d+)\)$/);
      u
        ? ((n.position = "nth"), (n.positionValue = parseInt(u[1], 10)))
        : (n.position = l);
    }
    return n;
  }
  get length() {
    return this.segments.length;
  }
  hasDeepWildcard() {
    return this._hasDeepWildcard;
  }
  hasAttributeCondition() {
    return this._hasAttributeCondition;
  }
  hasPositionSelector() {
    return this._hasPositionSelector;
  }
  toString() {
    return this.pattern;
  }
};
var Wn = class {
  constructor() {
    ((this._byDepthAndTag = new Map()),
      (this._wildcardByDepth = new Map()),
      (this._deepWildcards = []),
      (this._deepByTerminalTag = new Map()),
      (this._patterns = new Set()),
      (this._sealed = !1));
  }
  add(e) {
    if (this._sealed)
      throw new TypeError(
        "ExpressionSet is sealed. Create a new ExpressionSet to add more expressions.",
      );
    if (this._patterns.has(e.pattern)) return this;
    if ((this._patterns.add(e.pattern), e.hasDeepWildcard())) {
      let a = e.segments[e.segments.length - 1];
      if (a && a.type !== "deep-wildcard" && a.tag !== "*") {
        let o = a.tag;
        (this._deepByTerminalTag.has(o) || this._deepByTerminalTag.set(o, []),
          this._deepByTerminalTag.get(o).push(e));
      } else this._deepWildcards.push(e);
      return this;
    }
    let n = e.length,
      r = e.segments[e.segments.length - 1]?.tag;
    if (!r || r === "*")
      (this._wildcardByDepth.has(n) || this._wildcardByDepth.set(n, []),
        this._wildcardByDepth.get(n).push(e));
    else {
      let a = `${n}:${r}`;
      (this._byDepthAndTag.has(a) || this._byDepthAndTag.set(a, []),
        this._byDepthAndTag.get(a).push(e));
    }
    return this;
  }
  addAll(e) {
    for (let n of e) this.add(n);
    return this;
  }
  has(e) {
    return this._patterns.has(e.pattern);
  }
  get size() {
    return this._patterns.size;
  }
  seal() {
    return ((this._sealed = !0), this);
  }
  get isSealed() {
    return this._sealed;
  }
  matchesAny(e) {
    return this.findMatch(e) !== null;
  }
  findMatch(e) {
    let n = e.getDepth(),
      i = e.getCurrentTag(),
      r = `${n}:${i}`,
      a = this._byDepthAndTag.get(r);
    if (a) {
      for (let c = 0; c < a.length; c++) if (e.matches(a[c])) return a[c];
    }
    let o = this._wildcardByDepth.get(n);
    if (o) {
      for (let c = 0; c < o.length; c++) if (e.matches(o[c])) return o[c];
    }
    let s = this._deepByTerminalTag.get(i);
    if (s) {
      for (let c = 0; c < s.length; c++) if (e.matches(s[c])) return s[c];
    }
    for (let c = 0; c < this._deepWildcards.length; c++)
      if (e.matches(this._deepWildcards[c])) return this._deepWildcards[c];
    return null;
  }
};
var tl = class {
    constructor(e) {
      this._matcher = e;
    }
    get separator() {
      return this._matcher.separator;
    }
    getCurrentTag() {
      let e = this._matcher.path;
      return e.length > 0 ? e[e.length - 1].tag : void 0;
    }
    getCurrentNamespace() {
      let e = this._matcher.path;
      return e.length > 0 ? e[e.length - 1].namespace : void 0;
    }
    getAttrValue(e) {
      let n = this._matcher.path;
      if (n.length !== 0) return n[n.length - 1].values?.[e];
    }
    hasAttr(e) {
      let n = this._matcher.path;
      if (n.length === 0) return !1;
      let i = n[n.length - 1];
      return i.values !== void 0 && e in i.values;
    }
    getAnyParentAttr(e) {
      return this._matcher.getAnyParentAttr(e);
    }
    hasAnyParentAttr(e) {
      return this._matcher.hasAnyParentAttr(e);
    }
    getPosition() {
      let e = this._matcher.path;
      return e.length === 0 ? -1 : (e[e.length - 1].position ?? 0);
    }
    getCounter() {
      let e = this._matcher.path;
      return e.length === 0 ? -1 : (e[e.length - 1].counter ?? 0);
    }
    getIndex() {
      return this.getPosition();
    }
    getDepth() {
      return this._matcher.path.length;
    }
    toString(e, n = !0) {
      return this._matcher.toString(e, n);
    }
    toArray() {
      return this._matcher.path.map((e) => e.tag);
    }
    matches(e) {
      return this._matcher.matches(e);
    }
    matchesAny(e) {
      return e.matchesAny(this._matcher);
    }
  },
  Yn = class {
    constructor(e = {}) {
      ((this.separator = e.separator || "."),
        (this.path = []),
        (this.siblingStacks = []),
        (this._pathStringCache = null),
        (this._view = new tl(this)),
        (this._keptAttrs = []));
    }
    push(e, n = null, i = null, r = null) {
      ((this._pathStringCache = null),
        this.path.length > 0 &&
          (this.path[this.path.length - 1].values = void 0));
      let a = this.path.length,
        o = this.siblingStacks[a];
      o || ((o = { counts: new Map(), total: 0 }), (this.siblingStacks[a] = o));
      let s = i ? `${i}:${e}` : e,
        c = o.counts.get(s) || 0,
        l = o.total;
      (o.counts.set(s, c + 1), o.total++);
      let u = { tag: e, position: l, counter: c };
      (i != null && (u.namespace = i),
        n != null && (u.values = n),
        this.path.push(u));
      let d = this.path.length,
        f = r !== null ? r.keep : null;
      if (f != null && f.length > 0 && n)
        for (let m = 0; m < f.length; m++) {
          let g = f[m];
          n[g] !== void 0 &&
            this._keptAttrs.push({ depth: d, name: g, value: n[g] });
        }
    }
    pop() {
      if (this.path.length === 0) return;
      this._pathStringCache = null;
      let e = this.path.pop();
      this.siblingStacks.length > this.path.length + 1 &&
        (this.siblingStacks.length = this.path.length + 1);
      let n = this.path.length + 1;
      for (
        ;
        this._keptAttrs.length > 0 &&
        this._keptAttrs[this._keptAttrs.length - 1].depth >= n;
      )
        this._keptAttrs.pop();
      return e;
    }
    updateCurrent(e) {
      if (this.path.length > 0) {
        let n = this.path[this.path.length - 1];
        e != null && (n.values = e);
      }
    }
    getCurrentTag() {
      return this.path.length > 0
        ? this.path[this.path.length - 1].tag
        : void 0;
    }
    getCurrentNamespace() {
      return this.path.length > 0
        ? this.path[this.path.length - 1].namespace
        : void 0;
    }
    getAttrValue(e) {
      if (this.path.length !== 0)
        return this.path[this.path.length - 1].values?.[e];
    }
    hasAttr(e) {
      if (this.path.length === 0) return !1;
      let n = this.path[this.path.length - 1];
      return n.values !== void 0 && e in n.values;
    }
    getAnyParentAttr(e) {
      let n = this._keptAttrs;
      for (let i = n.length - 1; i >= 0; i--)
        if (n[i].name === e) return n[i].value;
    }
    hasAnyParentAttr(e) {
      let n = this._keptAttrs;
      for (let i = n.length - 1; i >= 0; i--) if (n[i].name === e) return !0;
      return !1;
    }
    getPosition() {
      return this.path.length === 0
        ? -1
        : (this.path[this.path.length - 1].position ?? 0);
    }
    getCounter() {
      return this.path.length === 0
        ? -1
        : (this.path[this.path.length - 1].counter ?? 0);
    }
    getIndex() {
      return this.getPosition();
    }
    getDepth() {
      return this.path.length;
    }
    toString(e, n = !0) {
      let i = e || this.separator;
      if (i === this.separator && n === !0) {
        if (this._pathStringCache !== null) return this._pathStringCache;
        let a = this.path
          .map((o) => (o.namespace ? `${o.namespace}:${o.tag}` : o.tag))
          .join(i);
        return ((this._pathStringCache = a), a);
      }
      return this.path
        .map((a) => (n && a.namespace ? `${a.namespace}:${a.tag}` : a.tag))
        .join(i);
    }
    toArray() {
      return this.path.map((e) => e.tag);
    }
    reset() {
      ((this._pathStringCache = null),
        (this.path = []),
        (this.siblingStacks = []),
        (this._keptAttrs = []));
    }
    matches(e) {
      let n = e.segments;
      return n.length === 0
        ? !1
        : e.hasDeepWildcard()
          ? this._matchWithDeepWildcard(n)
          : this._matchSimple(n);
    }
    _matchSimple(e) {
      if (this.path.length !== e.length) return !1;
      for (let n = 0; n < e.length; n++)
        if (!this._matchSegment(e[n], this.path[n], n === this.path.length - 1))
          return !1;
      return !0;
    }
    _matchWithDeepWildcard(e) {
      let n = this.path.length - 1,
        i = e.length - 1;
      for (; i >= 0 && n >= 0;) {
        let r = e[i];
        if (r.type === "deep-wildcard") {
          if ((i--, i < 0)) return !0;
          let a = e[i],
            o = !1;
          for (let s = n; s >= 0; s--)
            if (
              this._matchSegment(a, this.path[s], s === this.path.length - 1)
            ) {
              ((n = s - 1), i--, (o = !0));
              break;
            }
          if (!o) return !1;
        } else {
          if (!this._matchSegment(r, this.path[n], n === this.path.length - 1))
            return !1;
          (n--, i--);
        }
      }
      return i < 0;
    }
    _matchSegment(e, n, i) {
      if (
        (e.tag !== "*" && e.tag !== n.tag) ||
        (e.namespace !== void 0 &&
          e.namespace !== "*" &&
          e.namespace !== n.namespace) ||
        (e.attrName !== void 0 &&
          (!i ||
            !n.values ||
            !(e.attrName in n.values) ||
            (e.attrValue !== void 0 &&
              String(n.values[e.attrName]) !== String(e.attrValue))))
      )
        return !1;
      if (e.position !== void 0) {
        if (!i) return !1;
        let r = n.counter ?? 0;
        if (e.position === "first" && r !== 0) return !1;
        if (e.position === "odd" && r % 2 !== 1) return !1;
        if (e.position === "even" && r % 2 !== 0) return !1;
        if (e.position === "nth" && r !== e.positionValue) return !1;
      }
      return !0;
    }
    matchesAny(e) {
      return e.matchesAny(this);
    }
    snapshot() {
      return {
        path: this.path.map((e) => ({ ...e })),
        siblingStacks: this.siblingStacks.map(
          (e) => e && { counts: new Map(e.counts), total: e.total },
        ),
        keptAttrs: this._keptAttrs.map((e) => ({ ...e })),
      };
    }
    restore(e) {
      ((this._pathStringCache = null),
        (this.path = e.path.map((n) => ({ ...n }))),
        (this.siblingStacks = e.siblingStacks.map(
          (n) => n && { counts: new Map(n.counts), total: n.total },
        )),
        (this._keptAttrs = (e.keptAttrs || []).map((n) => ({ ...n }))));
    }
    readOnly() {
      return this._view;
    }
  };
var JA = [
    {
      id: "html-script-open",
      description: "<script opening tag",
      pattern: /<script[\s>/]/i,
    },
    {
      id: "html-script-close",
      description: "</script closing tag",
      pattern: /<\/script[\s>]/i,
    },
    {
      id: "html-javascript-protocol",
      description: "javascript: URI scheme (with optional whitespace/encoding)",
      pattern:
        /j[\t\n\r ]*a[\t\n\r ]*v[\t\n\r ]*a[\t\n\r ]*s[\t\n\r ]*c[\t\n\r ]*r[\t\n\r ]*i[\t\n\r ]*p[\t\n\r ]*t[\t\n\r ]*:/i,
    },
    {
      id: "html-vbscript-protocol",
      description: "vbscript: URI scheme",
      pattern: /vbscript[\t\n\r ]*:/i,
    },
    {
      id: "html-data-html",
      description: "data:text/html URI \u2014 can execute scripts in browsers",
      pattern: /data[\t\n\r ]*:[\t\n\r ]*text\/html/i,
    },
    {
      id: "html-data-xhtml",
      description: "data:application/xhtml+xml URI",
      pattern: /data[\t\n\r ]*:[\t\n\r ]*application\/xhtml/i,
    },
    {
      id: "html-data-svg",
      description: "data:image/svg+xml URI \u2014 can execute scripts",
      pattern: /data[\t\n\r ]*:[\t\n\r ]*image\/svg\+xml/i,
    },
    {
      id: "html-inline-event-handler",
      description:
        "Inline event handler attributes: onclick=, onerror=, onload=, etc.",
      pattern: /\bon\w{1,30}\s*=/i,
    },
    {
      id: "html-entity-obfuscated-script",
      description:
        "HTML-entity-encoded <script (e.g. &#x3C;script or &lt;script)",
      pattern: /(?:&#x0*3[Cc];?|&#0*60;?|&lt;)\s*script/i,
    },
    {
      id: "html-entity-obfuscated-javascript",
      description:
        'HTML-entity-encoded javascript: (partial \u2014 catches common &#106; or &#x6a; for "j")',
      pattern:
        /(?:&#x0*6[Aa];?|&#0*106;?)\s*(?:&#x0*61;?|a)[\s\S]{0,80}script\s*:/i,
    },
    {
      id: "html-style-expression",
      description:
        "CSS expression() \u2014 IE-era code execution in style attributes",
      pattern: /style[\s\S]{0,20}expression\s*\(/i,
    },
    {
      id: "html-object-embed",
      description: "<object or <embed tags that can load active content",
      pattern: /<(?:object|embed)[\s>/]/i,
    },
    {
      id: "html-base-tag",
      description: "<base href= \u2014 can hijack all relative URLs on a page",
      pattern: /<base[\s>]/i,
    },
    {
      id: "html-meta-refresh",
      description: '<meta http-equiv="refresh" \u2014 can redirect users',
      pattern: /<meta[\s\S]{0,40}http-equiv[\s\S]{0,20}refresh/i,
    },
    {
      id: "html-srcdoc",
      description:
        "srcdoc= attribute on iframes \u2014 embeds HTML that can run scripts",
      pattern: /srcdoc\s*=/i,
    },
    {
      id: "html-iframe",
      description: "<iframe tag",
      pattern: /<iframe[\s>/]/i,
    },
    {
      id: "html-form",
      description:
        "<form tag \u2014 can be used for phishing / credential harvesting injection",
      pattern: /<form[\s>/]/i,
    },
  ],
  fn = JA;
var ZA = [
    {
      id: "xml-cdata-injection",
      description:
        "CDATA section injection: <![CDATA[ breaks out of text node context",
      pattern: /<!\[CDATA\[/i,
    },
    {
      id: "xml-cdata-close",
      description:
        "CDATA close sequence: ]]> can terminate an enclosing CDATA section",
      pattern: /\]\]>/,
    },
    {
      id: "xml-processing-instruction",
      description: "XML processing instruction: <?xml-stylesheet or <?php etc.",
      pattern: /<\?(?:xml[\- ]|php|asp)/i,
    },
    {
      id: "xml-doctype-injection",
      description:
        "DOCTYPE declaration embedded in content \u2014 can define entities",
      pattern: /<!DOCTYPE(?:[\s[]|$)/i,
    },
    {
      id: "xml-entity-system",
      description:
        "SYSTEM keyword \u2014 used in external entity declarations (XXE)",
      pattern: /\bSYSTEM\s+["']/i,
    },
    {
      id: "xml-entity-public",
      description:
        "PUBLIC keyword \u2014 used in external entity declarations (XXE)",
      pattern: /\bPUBLIC\s+["']/i,
    },
    {
      id: "xml-entity-declaration",
      description:
        "<!ENTITY declaration \u2014 defines entities, potential XXE or entity expansion",
      pattern: /<!ENTITY[\s%]/i,
    },
    {
      id: "xml-billion-laughs",
      description:
        "Entity reference chaining / billion laughs: repeated &eX; style references",
      pattern: /(?:&\w{1,20};){3,}/,
    },
    {
      id: "xml-namespace-confusion",
      description:
        "xmlns: attribute injection \u2014 can redefine namespaces to confuse parsers",
      pattern: /\bxmlns(?::\w{1,40})?\s*=/i,
    },
    {
      id: "xml-comment-injection",
      description:
        "<!-- comment injection \u2014 can hide content from some parsers",
      pattern: /<!--/,
    },
    {
      id: "xml-comment-close",
      description: "--> closes an enclosing XML comment",
      pattern: /-->/,
    },
    {
      id: "xml-pi-close",
      description: "?> closes an enclosing processing instruction",
      pattern: /\?>/,
    },
  ],
  mn = ZA;
var eC = [
    {
      id: "svg-script-element",
      description: "<script element inside SVG executes JavaScript",
      pattern: /<script[\s>/]/i,
    },
    {
      id: "svg-xlink-href-javascript",
      description:
        "xlink:href with javascript: \u2014 classic SVG XSS via <a> or <use>",
      pattern: /xlink\s*:\s*href\s*=\s*["']?\s*javascript\s*:/i,
    },
    {
      id: "svg-href-javascript",
      description:
        "href= with javascript: in SVG context (<a>, <animate>, etc.)",
      pattern: /href\s*=\s*["']?\s*javascript\s*:/i,
    },
    {
      id: "svg-foreignobject",
      description:
        "<foreignObject embeds HTML inside SVG \u2014 can execute scripts",
      pattern: /<foreignObject[\s>/]/i,
    },
    {
      id: "svg-use-external",
      description:
        "<use xlink:href or href pointing to external resource (non-fragment URL)",
      pattern:
        /<use[\s\S]{0,60}(?:xlink\s*:\s*)?href\s*=\s*(?:["'][^#]|[^"'#\s>])/i,
    },
    {
      id: "svg-animate-href",
      description:
        '<animate attributeName="href" \u2014 can dynamically change href to javascript:',
      pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*href["']/i,
    },
    {
      id: "svg-animate-xlinkhref",
      description: '<animate attributeName="xlink:href"',
      pattern:
        /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*xlink\s*:\s*href["']/i,
    },
    {
      id: "svg-set-javascript",
      description:
        '<set to="javascript:..." \u2014 sets an attribute to a javascript: URI',
      pattern: /<set[\s\S]{0,80}to\s*=\s*["']?\s*javascript\s*:/i,
    },
    {
      id: "svg-event-handler",
      description:
        "SVG-specific event handler attributes: onload=, onerror=, onactivate=, etc.",
      pattern:
        /\bon(?:load|error|activate|begin|end|repeat|focus|blur|click|mouse\w{1,20}|key\w{1,20})\s*=/i,
    },
    {
      id: "svg-handler-generic",
      description: "Generic on* handler catch-all for SVG attributes",
      pattern: /\bon\w{1,30}\s*=/i,
    },
    {
      id: "svg-filter-feimage",
      description:
        "<feImage href= \u2014 filter primitive that can load external resources",
      pattern: /<feImage[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=/i,
    },
    {
      id: "svg-image-external",
      description: "<image xlink:href with http/https or javascript protocol",
      pattern:
        /<image[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=\s*["']?\s*(?:https?|javascript)\s*:/i,
    },
    {
      id: "svg-style-javascript",
      description:
        "style= attribute containing javascript: (e.g. background:url(javascript:...))",
      pattern: /style\s*=[\s\S]{0,60}javascript\s*:/i,
    },
  ],
  Ya = eC;
var tC = [
    {
      id: "sql-block-comment-open",
      description:
        "SQL block comment open: /* ... */ \u2014 unusual in legitimate user text",
      pattern: /\/\*/,
    },
    {
      id: "sql-union-select",
      description:
        "UNION SELECT \u2014 most common SQL injection aggregation attack",
      pattern: /\bUNION\s{1,20}(?:ALL\s{1,20})?SELECT\b/i,
    },
    {
      id: "sql-drop-table",
      description: "DROP TABLE \u2014 destructive DDL injection",
      pattern: /\bDROP\s{1,20}TABLE\b/i,
    },
    {
      id: "sql-drop-database",
      description: "DROP DATABASE \u2014 destructive DDL injection",
      pattern: /\bDROP\s{1,20}DATABASE\b/i,
    },
    {
      id: "sql-insert-into",
      description: "INSERT INTO \u2014 data injection",
      pattern: /\bINSERT\s{1,20}INTO\b/i,
    },
    {
      id: "sql-delete-from",
      description: "DELETE FROM \u2014 data deletion injection",
      pattern: /\bDELETE\s{1,20}FROM\b/i,
    },
    {
      id: "sql-update-set",
      description: "UPDATE ... SET \u2014 data modification injection",
      pattern: /\bUPDATE\b[\s\S]{1,60}\bSET\b/i,
    },
    {
      id: "sql-exec-xp",
      description: "EXEC xp_ \u2014 MSSQL extended stored procedure execution",
      pattern: /\bEXEC(?:UTE)?\s{1,20}xp_/i,
    },
    {
      id: "sql-tautology-string",
      description: `Classic string tautology: ' OR '1'='1 or " OR "1"="1"`,
      pattern: /'\s{0,10}OR\s{0,10}'[^']{0,20}'\s*=\s*'[^']{0,20}/i,
    },
    {
      id: "sql-tautology-numeric",
      description: "Numeric tautology: OR 1=1",
      pattern: /\bOR\s{1,10}1\s*=\s*1\b/i,
    },
    {
      id: "sql-always-true-zero",
      description: "Numeric tautology: OR 0=0",
      pattern: /\bOR\s{1,10}0\s*=\s*0\b/i,
    },
    {
      id: "sql-sleep-benchmark",
      description: "Time-based blind injection: SLEEP() or BENCHMARK()",
      pattern: /\b(?:SLEEP|BENCHMARK)\s*\(/i,
    },
    {
      id: "sql-waitfor-delay",
      description: "MSSQL time-based blind injection: WAITFOR DELAY",
      pattern: /\bWAITFOR\s{1,20}DELAY\b/i,
    },
    {
      id: "sql-char-function",
      description: "CHAR() function \u2014 used to obfuscate injected strings",
      pattern: /\bCHAR\s*\(\s*\d{1,3}/i,
    },
    {
      id: "sql-information-schema",
      description:
        "INFORMATION_SCHEMA \u2014 reconnaissance query for table/column enumeration",
      pattern: /\bINFORMATION_SCHEMA\b/i,
    },
  ],
  Qi = tC;
var nC = [
    {
      id: "shell-path-traversal-unix",
      description:
        "Unix path traversal: ../  \u2014 climbing the directory tree",
      pattern: /\.\.\//,
    },
    {
      id: "shell-path-traversal-windows",
      description:
        "Windows path traversal: ..\\ \u2014 climbing the directory tree",
      pattern: /\.\.\\/,
    },
    {
      id: "shell-path-traversal-encoded",
      description: "URL-encoded path traversal: %2e%2e or %2f variants",
      pattern: /%2e%2e|%2f\.\.|\.\.%2f/i,
    },
    {
      id: "shell-null-byte",
      description:
        "Null byte injection: \\x00 or %00 \u2014 truncates strings in C-backed functions",
      pattern: /\x00|%00/,
    },
    {
      id: "shell-semicolon",
      description: "Semicolon command separator: cmd1; cmd2",
      pattern: /;/,
    },
    {
      id: "shell-pipe",
      description: "Pipe operator: cmd1 | cmd2",
      pattern: /\|/,
    },
    {
      id: "shell-and-operator",
      description: "AND operator: cmd1 && cmd2",
      pattern: /&&/,
    },
    {
      id: "shell-or-operator",
      description: "OR operator: cmd1 || cmd2",
      pattern: /\|\|/,
    },
    {
      id: "shell-backtick",
      description: "Backtick command substitution: `cmd`",
      pattern: /`/,
    },
    {
      id: "shell-dollar-paren",
      description: "Dollar-paren command substitution: $(cmd)",
      pattern: /\$\(/,
    },
    {
      id: "shell-dollar-brace",
      description:
        "Dollar-brace variable expansion: ${var} \u2014 can be abused for injection",
      pattern: /\$\{/,
    },
    {
      id: "shell-redirect-out",
      description: "Output redirection: cmd > file or cmd >> file",
      pattern: />{1,2}/,
    },
    {
      id: "shell-redirect-in",
      description: "Input redirection: cmd < file",
      pattern: /</,
    },
    {
      id: "shell-newline-injection",
      description:
        "Newline injection: \\n or \\r \u2014 can inject new shell commands",
      pattern: /[\n\r]/,
    },
    {
      id: "shell-glob-star",
      description:
        "Glob expansion: * or ? \u2014 can expand to unintended files",
      pattern: /[/\\][*?]/,
    },
    {
      id: "shell-absolute-root",
      description:
        "Absolute root path injection: string starting with / or \\ (Windows UNC)",
      pattern: /^(?:\/|\\\\)/,
    },
    {
      id: "shell-windows-drive",
      description: "Windows drive letter path injection: C:\\ or D:/",
      pattern: /^[a-zA-Z]:[/\\]/,
    },
    {
      id: "shell-curl-wget",
      description:
        "curl/wget with URL or flags \u2014 can exfiltrate data or download payloads",
      pattern: /\b(?:curl|wget)\s+(?:https?:\/\/|ftp:\/\/|-)/i,
    },
  ],
  nl = nC;
var iC = [
    {
      id: "redos-nested-quantifier-plus",
      description:
        "Nested + quantifier inside a group with outer quantifier: (a+)+, (.+b)*, etc.",
      pattern: /\([^)]*\+[^)]*\)[+*]/,
    },
    {
      id: "redos-nested-quantifier-star",
      description:
        "Nested * quantifier: (a*)* or (a*)+ \u2014 catastrophic backtracking",
      pattern: /\([^)]*\*[^)]*\)[*+]/,
    },
    {
      id: "redos-nested-groups",
      description:
        "Doubly nested quantified groups: ((a+)+) \u2014 guaranteed catastrophic",
      pattern: /\(\([^)]{0,40}\)[+*]\)[+*]/,
    },
    {
      id: "redos-alternation-overlap",
      description:
        "Overlapping alternation under quantifier: (a|a)+ \u2014 ambiguous NFA paths",
      pattern: /\(([^|()]{1,20})\|(?:\1)(?:\|[^|()]{1,20}){0,5}\)[+*?]{1,2}/,
    },
    {
      id: "redos-star-plus-concat",
      description: "(x*x)+ pattern \u2014 triggers super-linear backtracking",
      pattern: /\([^)]{0,10}\*[^)]{0,10}\)[+*]/,
    },
    {
      id: "redos-dot-star-greedy",
      description:
        "(.*){n,} or (.+){n,} \u2014 repeated greedy dot quantifiers",
      pattern: /\(\.[*+]\)\{?\d/,
    },
    {
      id: "redos-large-repetition",
      description:
        "Very large fixed or range repetition count {1000,} or {1000,n} \u2014 denial of service via backtracking",
      pattern: /\{\d{4,}(?:,\d*)?\}/,
    },
    {
      id: "redos-catastrophic-alternation",
      description:
        "Long alternation with many similar branches \u2014 polynomial backtracking risk",
      pattern: /\([^)]{0,200}(?:\|[^|)]{0,50}){9,}\)/,
    },
  ],
  il = iC;
var Ge = `["'\\s]*:`,
  rC = [
    {
      id: "nosql-where-operator",
      description:
        "$where \u2014 executes arbitrary JavaScript server-side in MongoDB",
      pattern: new RegExp(`\\$where${Ge}`, "i"),
    },
    {
      id: "nosql-ne-operator",
      description:
        '$ne \u2014 "not equal" operator used to bypass equality checks',
      pattern: new RegExp(`\\$ne${Ge}`, "i"),
    },
    {
      id: "nosql-gt-operator",
      description:
        '$gt \u2014 "greater than" used to bypass password/value checks',
      pattern: new RegExp(`\\$gte?${Ge}`, "i"),
    },
    {
      id: "nosql-lt-operator",
      description: '$lt / $lte \u2014 "less than" bypass variants',
      pattern: new RegExp(`\\$lte?${Ge}`, "i"),
    },
    {
      id: "nosql-regex-operator",
      description:
        "$regex \u2014 can be used to extract data character by character (blind injection)",
      pattern: new RegExp(`\\$regex${Ge}`, "i"),
    },
    {
      id: "nosql-or-operator",
      description:
        "$or \u2014 logical OR; used to create always-true conditions",
      pattern: new RegExp(`\\$or${Ge}\\s*\\[`, "i"),
    },
    {
      id: "nosql-and-operator",
      description: "$and \u2014 logical AND operator injection",
      pattern: new RegExp(`\\$and${Ge}\\s*\\[`, "i"),
    },
    {
      id: "nosql-nor-operator",
      description: "$nor \u2014 logical NOR operator injection",
      pattern: new RegExp(`\\$nor${Ge}\\s*\\[`, "i"),
    },
    {
      id: "nosql-exists-operator",
      description: "$exists \u2014 can enumerate fields to determine schema",
      pattern: new RegExp(`\\$exists${Ge}`, "i"),
    },
    {
      id: "nosql-in-operator",
      description:
        "$in \u2014 matches any value in a list; can enumerate values",
      pattern: new RegExp(`\\$in${Ge}\\s*\\[`, "i"),
    },
    {
      id: "nosql-expr-operator",
      description:
        "$expr \u2014 allows aggregation expressions in queries (MongoDB 3.6+)",
      pattern: new RegExp(`\\$expr${Ge}`, "i"),
    },
    {
      id: "nosql-function-operator",
      description:
        "$function \u2014 executes arbitrary JavaScript in MongoDB 4.4+",
      pattern: new RegExp(`\\$function${Ge}`, "i"),
    },
    {
      id: "nosql-accumulator-operator",
      description:
        "$accumulator \u2014 custom aggregation with arbitrary JS execution",
      pattern: new RegExp(`\\$accumulator${Ge}`, "i"),
    },
    {
      id: "nosql-proto-pollution",
      description:
        "__proto__ \u2014 prototype pollution via object key injection",
      pattern: /__proto__/,
    },
    {
      id: "nosql-constructor-prototype",
      description:
        "constructor.prototype \u2014 alternative prototype pollution vector (dot notation or JSON key)",
      pattern: /constructor[\s"':.,{\[]*prototype/i,
    },
    {
      id: "nosql-proto-bracket",
      description: '["__proto__"] \u2014 bracket-notation prototype pollution',
      pattern: /\[["']__proto__["']\]/,
    },
  ],
  rl = rC;
var aC = [
    {
      id: "log-crlf-injection",
      description: "CRLF injection: literal \\r or \\n embeds fake log lines",
      pattern: /[\r\n]/,
    },
    {
      id: "log-url-encoded-crlf",
      description:
        "URL-encoded CRLF: %0d, %0a, %0D, %0A \u2014 decoded by some log parsers",
      pattern: /%0[dDaA]/,
    },
    {
      id: "log-unicode-newline",
      description:
        "Unicode newline variants: U+2028 (line separator), U+2029 (paragraph separator)",
      pattern: /[\u2028\u2029]/,
    },
    {
      id: "log-log4shell-jndi",
      description:
        "Log4Shell: ${jndi:...} triggers remote code execution in Apache Log4j",
      pattern: /\$\{jndi\s*:/i,
    },
    {
      id: "log-log4shell-obfuscated",
      description:
        "Obfuscated Log4Shell: ${::-j}... lookup-bypass prefix used to evade WAF detection",
      pattern: /\$\{::-/,
    },
    {
      id: "log-log4j-lookup",
      description:
        "Log4j lookup syntax: ${env:...}, ${sys:...}, ${ctx:...} \u2014 data exfiltration",
      pattern: /\$\{(?:env|sys|ctx|main|map|sd|web|docker|k8s|spring)\s*:/i,
    },
    {
      id: "log-ssti-double-brace",
      description:
        "SSTI double-brace: {{expression}} \u2014 Jinja2, Twig, Handlebars, etc.",
      pattern: /\{\{[\s\S]{0,80}\}\}/,
    },
    {
      id: "log-ssti-hash-brace",
      description:
        "SSTI hash-brace: #{expression} \u2014 Thymeleaf, Velocity, Ruby ERB",
      pattern: /#\{[\s\S]{0,80}\}/,
    },
    {
      id: "log-ssti-dollar-brace",
      description:
        "SSTI/EL injection: ${expression with operators or method calls} \u2014 JSP EL, Freemarker, SpEL",
      pattern:
        /\$\{[^}]*(?:\.|\(|\*|\+|\bclass\b|\bruntime\b|\bprocess\b|\bexec\b)[^}]{0,80}\}/i,
    },
    {
      id: "log-ssti-percent-tag",
      description: "SSTI ERB/ASP tag: <%= expression %> \u2014 Ruby ERB, ASP",
      pattern: /<%=[\s\S]{0,80}%>/,
    },
    {
      id: "log-null-byte",
      description:
        "Null byte: \\x00 or %00 \u2014 can truncate log entries in C-backed loggers",
      pattern: /\x00|%00/,
    },
    {
      id: "log-ansi-escape",
      description:
        "ANSI escape sequence: ESC[ \u2014 can manipulate terminal output when logs are tailed",
      pattern: /\x1b\[/,
    },
  ],
  al = aC;
var oC = [
    {
      id: "sql-line-comment",
      description:
        "SQL line comment: -- followed by whitespace or end of string",
      pattern: /--(?:\s|$)/,
    },
    {
      id: "sql-stacked-query",
      description:
        "Stacked queries: semicolon immediately followed by a SQL keyword",
      pattern:
        /;\s{0,10}(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC)\b/i,
    },
    {
      id: "sql-hex-encoding",
      description: "Hex-encoded string injection: 0x41414141 style (MySQL)",
      pattern: /\b0x[0-9a-f]{4,}/i,
    },
  ],
  sC = [...Qi, ...oC],
  ol = sC;
var V0 = Object.freeze({
    colon: ":",
    Tab: "	",
    NewLine: `
`,
  }),
  cC =
    /&(?:#[xX]0*([0-9a-fA-F]{1,6});?|#0*([0-9]{1,7});?|([a-zA-Z][a-zA-Z0-9]{1,15});)/g;
function sl(t) {
  return t.indexOf("&") === -1
    ? t
    : t.replace(cC, (e, n, i, r) => {
        if (r !== void 0)
          return Object.prototype.hasOwnProperty.call(V0, r) ? V0[r] : e;
        let a = n !== void 0 ? parseInt(n, 16) : parseInt(i, 10);
        return !Number.isFinite(a) || a > 1114111 ? e : String.fromCodePoint(a);
      });
}
fn.label = "HTML";
mn.label = "XML";
Ya.label = "SVG";
fn.decodeEntities = !0;
mn.decodeEntities = !0;
Ya.decodeEntities = !0;
Qi.label = "SQL";
ol.label = "SQL-STRICT";
nl.label = "SHELL";
il.label = "REDOS";
rl.label = "NOSQL";
al.label = "LOG";
var GI = Object.freeze({
  HTML: fn,
  XML: mn,
  SVG: Ya,
  SQL: Qi,
  "SQL-STRICT": ol,
  SHELL: nl,
  REDOS: il,
  NOSQL: rl,
  LOG: al,
});
function lC(t) {
  if (typeof t != "string")
    throw new TypeError(
      `is-unsafe: first argument must be a string, got ${typeof t}`,
    );
}
function uC(t) {
  if (!(t instanceof RegExp)) {
    if (Array.isArray(t)) {
      if (t.length === 0)
        throw new TypeError("is-unsafe: context must not be an empty array");
      if (Array.isArray(t[0])) {
        for (let e of t)
          if (!Array.isArray(e) || e.length === 0)
            throw new TypeError(
              "is-unsafe: each context in the array must be a non-empty pattern array (PatternList)",
            );
      }
      return;
    }
    throw new TypeError(
      `is-unsafe: second argument must be a PatternList (e.g. HTML), an array of PatternLists (e.g. [HTML, XML]), or a RegExp. Got: ${typeof t}`,
    );
  }
}
function pC(t) {
  return t instanceof RegExp
    ? { lists: null, regex: t }
    : Array.isArray(t[0])
      ? { lists: t, regex: null }
      : { lists: [t], regex: null };
}
function dC(t, e) {
  if (!e.decodeEntities) return null;
  let n = sl(t);
  return n === t ? null : n;
}
function fC(t, e) {
  let n = e.label ?? "CUSTOM",
    i = dC(t, e);
  for (let r of e)
    if (r.pattern.test(t) || (i !== null && r.pattern.test(i)))
      return {
        context: n,
        id: r.id,
        description: r.description,
        pattern: r.pattern,
      };
  return null;
}
function W0(t, e) {
  (lC(t), uC(e));
  let { lists: n, regex: i } = pC(e);
  if (i) return i.test(t);
  for (let r of n) if (fC(t, r) !== null) return !0;
  return !1;
}
function mC(t, e) {
  if (!t) return {};
  let n = e.attributesGroupName ? t[e.attributesGroupName] : t;
  if (!n) return {};
  let i = {};
  for (let r in n)
    if (r.startsWith(e.attributeNamePrefix)) {
      let a = r.substring(e.attributeNamePrefix.length);
      i[a] = n[r];
    } else i[r] = n[r];
  return i;
}
function hC(t) {
  if (!t || typeof t != "string") return;
  let e = t.indexOf(":");
  if (e !== -1 && e > 0) {
    let n = t.substring(0, e);
    if (n !== "xmlns") return n;
  }
}
var Ji = class {
  constructor(e, n) {
    ((this.options = e),
      (this.currentNode = null),
      (this.tagsNodeStack = []),
      (this.parseXml = yC),
      (this.parseTextData = gC),
      (this.resolveNameSpace = vC),
      (this.buildAttributesMap = bC),
      (this.isItStopNode = AC),
      (this.replaceEntitiesValue = SC),
      (this.readStopNodeData = TC),
      (this.saveTextToParentTag = EC),
      (this.addChild = wC),
      (this.ignoreAttributesFn = el(this.options.ignoreAttributes)),
      (this.entityExpansionCount = 0),
      (this.currentExpandedLength = 0),
      (this.doctypefound = !1));
    let i = { ...Wi };
    (this.options.entityDecoder
      ? (this.entityDecoder = this.options.entityDecoder)
      : (typeof this.options.htmlEntities == "object"
          ? (i = this.options.htmlEntities)
          : this.options.htmlEntities === !0 && (i = { ...Yc, ...Wc }),
        (this.entityDecoder = new Gn({
          namedEntities: { ...i, ...n },
          numericAllowed: this.options.htmlEntities,
          limit: {
            maxTotalExpansions: this.options.processEntities.maxTotalExpansions,
            maxExpandedLength: this.options.processEntities.maxExpandedLength,
            applyLimitsTo: this.options.processEntities.appliesTo,
          },
          onInputEntity: (a, o) => (W0(o, [fn, mn]) ? zn.BLOCK : zn.ALLOW),
        }))),
      (this.matcher = new Yn()),
      (this.readonlyMatcher = this.matcher.readOnly()),
      (this.isCurrentNodeStopNode = !1),
      (this.stopNodeExpressionsSet = new Wn()));
    let r = this.options.stopNodes;
    if (r && r.length > 0) {
      for (let a = 0; a < r.length; a++) {
        let o = r[a];
        typeof o == "string"
          ? this.stopNodeExpressionsSet.add(new dn(o))
          : o instanceof dn && this.stopNodeExpressionsSet.add(o);
      }
      this.stopNodeExpressionsSet.seal();
    }
  }
};
function gC(t, e, n, i, r, a, o) {
  let s = this.options;
  if (t !== void 0 && (s.trimValues && !i && (t = t.trim()), t.length > 0)) {
    o || (t = this.replaceEntitiesValue(t, e, n));
    let c = s.jPath ? n.toString() : n,
      l = s.tagValueProcessor(e, t, c, r, a);
    return l == null
      ? t
      : typeof l != typeof t || l !== t
        ? l
        : s.trimValues || t.trim() === t
          ? ul(t, s.parseTagValue, s.numberParseOptions)
          : t;
  }
}
function vC(t) {
  if (this.options.removeNSPrefix) {
    let e = t.split(":"),
      n = t.charAt(0) === "/" ? "/" : "";
    if (e[0] === "xmlns") return "";
    e.length === 2 && (t = n + e[1]);
  }
  return t;
}
var xC = /([^\s=]+)\s*(=\s*(?:"([^"]*)"|'([^']*)'))?/gm;
function Y0(t) {
  return t[3] !== void 0 ? t[3] : t[4];
}
function bC(t, e, n, i = !1) {
  let r = this.options;
  if (i === !0 || (r.ignoreAttributes !== !0 && typeof t == "string")) {
    let a = T0(t, xC),
      o = a.length,
      s = {},
      c = new Array(o),
      l = !1,
      u = {};
    for (let m = 0; m < o; m++) {
      let g = this.resolveNameSpace(a[m][1]),
        v = Y0(a[m]);
      if (g.length && v !== void 0) {
        let x = v;
        (r.trimValues && (x = x.trim()),
          (x = this.replaceEntitiesValue(x, n, this.readonlyMatcher)),
          (c[m] = x),
          (u[g] = x),
          (l = !0));
      }
    }
    l && typeof e == "object" && e.updateCurrent && e.updateCurrent(u);
    let d = r.jPath ? e.toString() : this.readonlyMatcher,
      f = !1;
    for (let m = 0; m < o; m++) {
      let g = this.resolveNameSpace(a[m][1]);
      if (this.ignoreAttributesFn(g, d)) continue;
      let v = r.attributeNamePrefix + g;
      if (g.length)
        if (
          (r.transformAttributeName && (v = r.transformAttributeName(v)),
          (v = X0(v, r)),
          Y0(a[m]) !== void 0)
        ) {
          let x = c[m],
            y = r.attributeValueProcessor(g, x, d);
          (y == null
            ? (s[v] = x)
            : typeof y != typeof x || y !== x
              ? (s[v] = y)
              : (s[v] = ul(x, r.parseAttributeValue, r.numberParseOptions)),
            (f = !0));
        } else r.allowBooleanAttributes && ((s[v] = !0), (f = !0));
    }
    if (!f) return;
    if (r.attributesGroupName && !r.preserveOrder) {
      let m = {};
      return ((m[r.attributesGroupName] = s), m);
    }
    return s;
  }
}
var yC = function (t) {
  let e = this.options,
    n = e.captureMetaData ? [] : void 0;
  t = t.replace(
    /\r\n?/g,
    e.captureMetaData
      ? (c, l) => (
          c.length === 2 && n.push(l - n.length),
          `
`
        )
      : `
`,
  );
  let i = new qe("!xml"),
    r = i,
    a = "";
  (this.matcher.reset(),
    this.entityDecoder.reset(),
    (this.entityExpansionCount = 0),
    (this.currentExpandedLength = 0),
    (this.doctypefound = !1));
  let o = new Ki(e.processEntities),
    s = t.length;
  for (let c = 0; c < s; c++)
    if (t[c] === "<") {
      let u = t.charCodeAt(c + 1);
      if (u === 47) {
        let d = Xn(t, ">", c, "Closing Tag is not closed."),
          f = t.substring(c + 2, d).trim();
        if (e.removeNSPrefix) {
          let g = f.indexOf(":");
          g !== -1 && (f = f.substr(g + 1));
        }
        ((f = cl(e.transformTagName, f, "", e).tagName),
          r && (a = this.saveTextToParentTag(a, r, this.readonlyMatcher)));
        let m = this.matcher.getCurrentTag();
        if (f && e.unpairedTagsSet.has(f))
          throw new Error(
            `Unpaired tag can not be used as closing tag: </${f}>`,
          );
        (m &&
          e.unpairedTagsSet.has(m) &&
          (this.matcher.pop(), this.tagsNodeStack.pop()),
          this.matcher.pop(),
          (this.isCurrentNodeStopNode = !1),
          (r = this.tagsNodeStack.pop() || i),
          e.captureMetaData && r && r.addEndIndex(hn(d + 1, n)),
          (a = ""),
          (c = d));
      } else if (u === 63) {
        let d = ll(t, c, !1, "?>");
        if (!d) throw new Error("Pi Tag is not closed.");
        a = this.saveTextToParentTag(a, r, this.readonlyMatcher);
        let f = this.buildAttributesMap(d.tagExp, this.matcher, d.tagName, !0);
        if (f) {
          let m = f[this.options.attributeNamePrefix + "version"];
          (this.entityDecoder.setXmlVersion(Number(m) || 1),
            o.setXmlVersion(Number(m) || 1));
        }
        if (!(
          (e.ignoreDeclaration && d.tagName === "?xml") ||
          e.ignorePiTags
        )) {
          let m = new qe(d.tagName);
          (m.add(e.textNodeName, ""),
            d.tagName !== d.tagExp &&
              d.attrExpPresent &&
              e.ignoreAttributes !== !0 &&
              (m[":@"] = f));
          let g = e.captureMetaData ? hn(c, n) : c;
          (this.addChild(r, m, this.readonlyMatcher, g),
            e.captureMetaData && r.addEndIndex(hn(d.closeIndex + 2, n)));
        }
        c = d.closeIndex + 1;
      } else if (
        u === 33 &&
        t.charCodeAt(c + 2) === 45 &&
        t.charCodeAt(c + 3) === 45
      ) {
        let d = Xn(t, "-->", c + 4, "Comment is not closed.");
        if (e.commentPropName) {
          let f = t.substring(c + 4, d - 2);
          ((a = this.saveTextToParentTag(a, r, this.readonlyMatcher)),
            r.add(e.commentPropName, [{ [e.textNodeName]: f }]));
        }
        c = d;
      } else if (u === 33 && t.charCodeAt(c + 2) === 68) {
        if (this.doctypefound)
          throw new Error("Multiple DOCTYPE declarations found.");
        this.doctypefound = !0;
        let d = o.readDocType(t, c);
        (this.entityDecoder.addInputEntities(d.entities), (c = d.i));
      } else if (u === 33 && t.charCodeAt(c + 2) === 91) {
        let d = Xn(t, "]]>", c, "CDATA is not closed.") - 2,
          f = t.substring(c + 9, d);
        a = this.saveTextToParentTag(a, r, this.readonlyMatcher);
        let m = this.parseTextData(
          f,
          r.tagname,
          this.readonlyMatcher,
          !0,
          !1,
          !0,
          !0,
        );
        (m == null && (m = ""),
          e.cdataPropName
            ? r.add(e.cdataPropName, [{ [e.textNodeName]: f }])
            : r.add(e.textNodeName, m),
          (c = d + 2));
      } else {
        let d = ll(t, c, e.removeNSPrefix);
        if (!d) {
          let q = t.substring(Math.max(0, c - 50), Math.min(s, c + 50));
          throw new Error(
            `readTagExp returned undefined at position ${c}. Context: "${q}"`,
          );
        }
        let f = d.tagName,
          m = d.rawTagName,
          g = d.tagExp,
          v = d.attrExpPresent,
          x = d.closeIndex;
        if (
          (({ tagName: f, tagExp: g } = cl(e.transformTagName, f, g, e)),
          e.strictReservedNames &&
            (f === e.commentPropName ||
              f === e.cdataPropName ||
              f === e.textNodeName ||
              f === e.attributesGroupName))
        )
          throw new Error(`Invalid tag name: ${f}`);
        r &&
          a &&
          r.tagname !== "!xml" &&
          (a = this.saveTextToParentTag(a, r, this.readonlyMatcher, !1));
        let y = r;
        y &&
          e.unpairedTagsSet.has(y.tagname) &&
          ((r = this.tagsNodeStack.pop()), this.matcher.pop());
        let A = !1;
        g.length > 0 &&
          g.lastIndexOf("/") === g.length - 1 &&
          ((A = !0),
          f[f.length - 1] === "/"
            ? ((f = f.substr(0, f.length - 1)), (g = f))
            : (g = g.substr(0, g.length - 1)),
          (v = f !== g));
        let k = null,
          S = {},
          I;
        ((I = hC(m)),
          f !== i.tagname && this.matcher.push(f, {}, I),
          f !== g &&
            v &&
            ((k = this.buildAttributesMap(g, this.matcher, f)),
            k && (S = mC(k, e))),
          f !== i.tagname &&
            (this.isCurrentNodeStopNode = this.isItStopNode()));
        let N = e.captureMetaData ? hn(c, n) : c;
        if (this.isCurrentNodeStopNode) {
          let q = "";
          if (A) c = d.closeIndex;
          else if (e.unpairedTagsSet.has(f)) c = d.closeIndex;
          else {
            let G = this.readStopNodeData(t, m, x + 1);
            if (!G) throw new Error(`Unexpected end of ${m}`);
            ((c = G.i), (q = G.tagContent));
          }
          let z = new qe(f);
          (k && (z[":@"] = k),
            z.add(e.textNodeName, q),
            this.matcher.pop(),
            (this.isCurrentNodeStopNode = !1),
            this.addChild(r, z, this.readonlyMatcher, N),
            e.captureMetaData && r.addEndIndex(hn(c + 1, n)));
        } else {
          if (A) {
            ({ tagName: f, tagExp: g } = cl(e.transformTagName, f, g, e));
            let q = new qe(f);
            (k && (q[":@"] = k),
              this.addChild(r, q, this.readonlyMatcher, N),
              e.captureMetaData && r.addEndIndex(hn(x + 1, n)),
              this.matcher.pop(),
              (this.isCurrentNodeStopNode = !1));
          } else if (e.unpairedTagsSet.has(f)) {
            let q = new qe(f);
            (k && (q[":@"] = k),
              this.addChild(r, q, this.readonlyMatcher, N),
              e.captureMetaData && r.addEndIndex(hn(d.closeIndex + 1, n)),
              this.matcher.pop(),
              (this.isCurrentNodeStopNode = !1),
              (c = d.closeIndex));
            continue;
          } else {
            let q = new qe(f);
            if (this.tagsNodeStack.length > e.maxNestedTags)
              throw new Error("Maximum nested tags exceeded");
            (this.tagsNodeStack.push(r),
              k && (q[":@"] = k),
              this.addChild(r, q, this.readonlyMatcher, N),
              (r = q));
          }
          ((a = ""), (c = x));
        }
      }
    } else a += t[c];
  return i.child;
};
function hn(t, e) {
  let n = 0,
    i = e.length;
  for (; n < i;) {
    let r = Math.floor((n + i) / 2);
    e[r] < t ? (n = r + 1) : (i = r);
  }
  return t + n;
}
function wC(t, e, n, i) {
  this.options.captureMetaData || (i = void 0);
  let r = this.options.jPath ? n.toString() : n,
    a = this.options.updateTag(e.tagname, r, e[":@"]);
  a === !1 || (typeof a == "string" && (e.tagname = a), t.addChild(e, i));
}
function SC(t, e, n) {
  let i = this.options.processEntities;
  if (!i || !i.enabled) return t;
  if (i.allowedTags) {
    let r = this.options.jPath ? n.toString() : n;
    if (
      !(Array.isArray(i.allowedTags)
        ? i.allowedTags.includes(e)
        : i.allowedTags(e, r))
    )
      return t;
  }
  if (i.tagFilter) {
    let r = this.options.jPath ? n.toString() : n;
    if (!i.tagFilter(e, r)) return t;
  }
  return this.entityDecoder.decode(t);
}
function EC(t, e, n, i) {
  return (
    t &&
      (i === void 0 && (i = e.child.length === 0),
      (t = this.parseTextData(
        t,
        e.tagname,
        n,
        !1,
        e[":@"] ? Object.keys(e[":@"]).length !== 0 : !1,
        i,
      )),
      t !== void 0 && t !== "" && e.add(this.options.textNodeName, t),
      (t = "")),
    t
  );
}
function AC() {
  return this.stopNodeExpressionsSet.size === 0
    ? !1
    : this.matcher.matchesAny(this.stopNodeExpressionsSet);
}
function CC(t, e, n = ">") {
  let i = t.length,
    r = n.charCodeAt(0),
    a = n.length > 1 ? n.charCodeAt(1) : -1,
    o = "",
    s = e;
  for (let c = e; c < i; c++) {
    let l = t.charCodeAt(c);
    if (l === 34 || l === 39) {
      if (((c = t.indexOf(t[c], c + 1)), c === -1)) return;
    } else if (l === r)
      if (a !== -1) {
        if (t.charCodeAt(c + 1) === a)
          return ((o += t.substring(s, c)), { data: o, index: c });
      } else return ((o += t.substring(s, c)), { data: o, index: c });
    else l === 9 && ((o += t.substring(s, c) + " "), (s = c + 1));
  }
}
function Xn(t, e, n, i) {
  let r = t.indexOf(e, n);
  if (r === -1) throw new Error(i);
  return r + e.length - 1;
}
function kC(t, e, n, i) {
  let r = t.indexOf(e, n);
  if (r === -1) throw new Error(i);
  return r;
}
function ll(t, e, n, i = ">") {
  let r = CC(t, e + 1, i);
  if (!r) return;
  let a = r.data,
    o = r.index,
    s = a.search(/\s/),
    c = a,
    l = !0;
  s !== -1 && ((c = a.substring(0, s)), (a = a.substring(s + 1).trimStart()));
  let u = c;
  if (n) {
    let d = c.indexOf(":");
    d !== -1 && ((c = c.substr(d + 1)), (l = c !== r.data.substr(d + 1)));
  }
  return {
    tagName: c,
    tagExp: a,
    closeIndex: o,
    attrExpPresent: l,
    rawTagName: u,
  };
}
function TC(t, e, n) {
  let i = n,
    r = 1,
    a = !1,
    o = -1,
    s = t.length;
  for (; n < s; n++)
    if (t[n] === "<") {
      let c = t.charCodeAt(n + 1);
      if (c === 47) {
        let l = kC(t, ">", n, `${e} is not closed`);
        if (t.substring(n + 2, l).trim() === e && (r--, r === 0))
          return { tagContent: t.substring(i, n), i: l };
        n = l;
      } else if (c === 63) n = Xn(t, "?>", n + 1, "StopNode is not closed.");
      else if (
        c === 33 &&
        t.charCodeAt(n + 2) === 45 &&
        t.charCodeAt(n + 3) === 45
      )
        n = Xn(t, "-->", n + 3, "StopNode is not closed.");
      else if (c === 33 && t.charCodeAt(n + 2) === 91)
        n = Xn(t, "]]>", n, "StopNode is not closed.") - 2;
      else {
        let l = a ? void 0 : ll(t, n, !1);
        if (l)
          (l.tagName === e && l.tagExp[l.tagExp.length - 1] !== "/" && r++,
            (n = l.closeIndex));
        else {
          if (((a = !0), o < n && ((o = t.indexOf(">", n)), o === -1))) return;
          let u = t.indexOf("<", n + 1);
          if (u === -1 || u > o) {
            let d = t.substring(n + 1, o),
              f = d.search(/\s/);
            ((f === -1 ? d : d.substring(0, f)) === e &&
              d[d.length - 1] !== "/" &&
              r++,
              (n = o));
          }
        }
      }
    }
}
function ul(t, e, n) {
  if (e && typeof t == "string") {
    let i = t.trim();
    return i === "true" ? !0 : i === "false" ? !1 : Zc(t, n);
  } else return I0(t) ? t : "";
}
function cl(t, e, n, i) {
  if (t) {
    let r = t(e);
    (n === e && (n = r), (e = r));
  }
  return ((e = X0(e, i)), { tagName: e, tagExp: n });
}
function X0(t, e) {
  if ($a.includes(t))
    throw new Error(
      `[SECURITY] Invalid name: "${t}" is a reserved JavaScript keyword that could cause prototype pollution`,
    );
  return Gi.includes(t) ? e.onDangerousProperty(t) : t;
}
var pl = qe.getMetaDataSymbol();
function IC(t, e) {
  if (!t || typeof t != "object") return {};
  if (!e) return t;
  let n = {};
  for (let i in t)
    if (i.startsWith(e)) {
      let r = i.substring(e.length);
      n[r] = t[i];
    } else n[i] = t[i];
  return n;
}
function dl(t, e, n, i) {
  return K0(t, e, n, i);
}
function K0(t, e, n, i) {
  let r,
    a = {};
  for (let o = 0; o < t.length; o++) {
    let s = t[o],
      c = RC(s);
    if (c !== void 0 && c !== e.textNodeName) {
      let l = IC(s[":@"] || {}, e.attributeNamePrefix);
      n.push(c, l);
    }
    if (c === e.textNodeName) r === void 0 ? (r = s[c]) : (r += "" + s[c]);
    else {
      if (c === void 0) continue;
      if (s[c]) {
        let l = K0(s[c], e, n, i),
          u = PC(l, e);
        if (
          (Object.keys(l).length === 0 &&
            e.alwaysCreateTextNode &&
            (l[e.textNodeName] = ""),
          s[":@"]
            ? _C(l, s[":@"], i, e)
            : Object.keys(l).length === 1 &&
                l[e.textNodeName] !== void 0 &&
                !e.alwaysCreateTextNode
              ? (l = l[e.textNodeName])
              : Object.keys(l).length === 0 &&
                (e.alwaysCreateTextNode ? (l[e.textNodeName] = "") : (l = "")),
          s[pl] !== void 0 &&
            typeof l == "object" &&
            l !== null &&
            (l[pl] = s[pl]),
          a[c] !== void 0 && Object.prototype.hasOwnProperty.call(a, c))
        )
          (Array.isArray(a[c]) || (a[c] = [a[c]]), a[c].push(l));
        else {
          let d = e.jPath ? i.toString() : i;
          e.isArray(c, d, u) ? (a[c] = [l]) : (a[c] = l);
        }
        c !== void 0 && c !== e.textNodeName && n.pop();
      }
    }
  }
  return (
    typeof r == "string"
      ? r.length > 0 && (a[e.textNodeName] = r)
      : r !== void 0 && (a[e.textNodeName] = r),
    a
  );
}
function RC(t) {
  let e = Object.keys(t);
  for (let n = 0; n < e.length; n++) {
    let i = e[n];
    if (i !== ":@") return i;
  }
}
function _C(t, e, n, i) {
  if (e) {
    let r = Object.keys(e),
      a = r.length;
    for (let o = 0; o < a; o++) {
      let s = r[o],
        c = s.startsWith(i.attributeNamePrefix)
          ? s.substring(i.attributeNamePrefix.length)
          : s,
        l = i.jPath ? n.toString() + "." + c : n;
      i.isArray(s, l, !0, !0) ? (t[s] = [e[s]]) : (t[s] = e[s]);
    }
  }
}
function PC(t, e) {
  let { textNodeName: n } = e,
    i = Object.keys(t).length;
  return !!(
    i === 0 ||
    (i === 1 && (t[n] || typeof t[n] == "boolean" || t[n] === 0))
  );
}
var Kn = class {
  constructor(e) {
    ((this.externalEntities = {}), (this.options = j0(e)));
  }
  parse(e, n) {
    if (typeof e != "string" && e.toString)
      e instanceof Uint8Array && !(typeof Buffer < "u" && Buffer.isBuffer(e))
        ? (e = new TextDecoder("utf-8", { ignoreBOM: !0 }).decode(e))
        : (e = e.toString());
    else if (typeof e != "string")
      throw new Error("XML data is accepted in String or Bytes[] form.");
    if (n) {
      n === !0 && (n = {});
      let a = O0(e, n);
      if (a !== !0) throw Error(`${a.err.msg}:${a.err.line}:${a.err.col}`);
    }
    let i = new Ji(this.options, this.externalEntities),
      r = i.parseXml(e);
    return this.options.preserveOrder || r === void 0
      ? r
      : dl(r, this.options, i.matcher, i.readonlyMatcher);
  }
  addEntity(e, n) {
    if (n.indexOf("&") !== -1) throw new Error("Entity value can't have '&'");
    if (e.indexOf("&") !== -1 || e.indexOf(";") !== -1)
      throw new Error(
        "An entity must be set without '&' and ';'. Eg. use '#xD' for '&#xD;'",
      );
    if (n === "&") throw new Error("An entity with value '&' is not permitted");
    this.externalEntities[e] = n;
  }
  static getMetaDataSymbol() {
    return qe.getMetaDataSymbol();
  }
};
function OC(t) {
  return t && t.__esModule && Object.prototype.hasOwnProperty.call(t, "default")
    ? t.default
    : t;
}
var _e = {},
  Xa = {},
  $t = {},
  Q0;
function Zi() {
  if (Q0) return $t;
  Q0 = 1;
  function t(o) {
    return typeof o > "u" || o === null;
  }
  function e(o) {
    return typeof o == "object" && o !== null;
  }
  function n(o) {
    return Array.isArray(o) ? o : t(o) ? [] : [o];
  }
  function i(o, s) {
    if (s) {
      let c = Object.keys(s);
      for (let l = 0, u = c.length; l < u; l += 1) {
        let d = c[l];
        o[d] = s[d];
      }
    }
    return o;
  }
  function r(o, s) {
    let c = "";
    for (let l = 0; l < s; l += 1) c += o;
    return c;
  }
  function a(o) {
    return o === 0 && Number.NEGATIVE_INFINITY === 1 / o;
  }
  return (
    ($t.isNothing = t),
    ($t.isObject = e),
    ($t.toArray = n),
    ($t.repeat = r),
    ($t.isNegativeZero = a),
    ($t.extend = i),
    $t
  );
}
var fl, J0;
function er() {
  if (J0) return fl;
  J0 = 1;
  function t(n, i) {
    let r = "",
      a = n.reason || "(unknown reason)";
    return n.mark
      ? (n.mark.name && (r += 'in "' + n.mark.name + '" '),
        (r += "(" + (n.mark.line + 1) + ":" + (n.mark.column + 1) + ")"),
        !i &&
          n.mark.snippet &&
          (r +=
            `

` + n.mark.snippet),
        a + " " + r)
      : a;
  }
  function e(n, i) {
    (Error.call(this),
      (this.name = "YAMLException"),
      (this.reason = n),
      (this.mark = i),
      (this.message = t(this, !1)),
      Error.captureStackTrace
        ? Error.captureStackTrace(this, this.constructor)
        : (this.stack = new Error().stack || ""));
  }
  return (
    (e.prototype = Object.create(Error.prototype)),
    (e.prototype.constructor = e),
    (e.prototype.toString = function (i) {
      return this.name + ": " + t(this, i);
    }),
    (fl = e),
    fl
  );
}
var ml, Z0;
function LC() {
  if (Z0) return ml;
  Z0 = 1;
  let t = Zi();
  function e(r, a, o, s, c) {
    let l = "",
      u = "",
      d = Math.floor(c / 2) - 1;
    return (
      s - a > d && ((l = " ... "), (a = s - d + l.length)),
      o - s > d && ((u = " ..."), (o = s + d - u.length)),
      {
        str: l + r.slice(a, o).replace(/\t/g, "\u2192") + u,
        pos: s - a + l.length,
      }
    );
  }
  function n(r, a) {
    return t.repeat(" ", a - r.length) + r;
  }
  function i(r, a) {
    if (((a = Object.create(a || null)), !r.buffer)) return null;
    (a.maxLength || (a.maxLength = 79),
      typeof a.indent != "number" && (a.indent = 1),
      typeof a.linesBefore != "number" && (a.linesBefore = 3),
      typeof a.linesAfter != "number" && (a.linesAfter = 2));
    let o = /\r?\n|\r|\0/g,
      s = [0],
      c = [],
      l,
      u = -1;
    for (; (l = o.exec(r.buffer));)
      (c.push(l.index),
        s.push(l.index + l[0].length),
        r.position <= l.index && u < 0 && (u = s.length - 2));
    u < 0 && (u = s.length - 1);
    let d = "",
      f = Math.min(r.line + a.linesAfter, c.length).toString().length,
      m = a.maxLength - (a.indent + f + 3);
    for (let v = 1; v <= a.linesBefore && !(u - v < 0); v++) {
      let x = e(
        r.buffer,
        s[u - v],
        c[u - v],
        r.position - (s[u] - s[u - v]),
        m,
      );
      d =
        t.repeat(" ", a.indent) +
        n((r.line - v + 1).toString(), f) +
        " | " +
        x.str +
        `
` +
        d;
    }
    let g = e(r.buffer, s[u], c[u], r.position, m);
    ((d +=
      t.repeat(" ", a.indent) +
      n((r.line + 1).toString(), f) +
      " | " +
      g.str +
      `
`),
      (d +=
        t.repeat("-", a.indent + f + 3 + g.pos) +
        `^
`));
    for (let v = 1; v <= a.linesAfter && !(u + v >= c.length); v++) {
      let x = e(
        r.buffer,
        s[u + v],
        c[u + v],
        r.position - (s[u] - s[u + v]),
        m,
      );
      d +=
        t.repeat(" ", a.indent) +
        n((r.line + v + 1).toString(), f) +
        " | " +
        x.str +
        `
`;
    }
    return d.replace(/\n$/, "");
  }
  return ((ml = i), ml);
}
var hl, ev;
function Me() {
  if (ev) return hl;
  ev = 1;
  let t = er(),
    e = [
      "kind",
      "multi",
      "resolve",
      "construct",
      "instanceOf",
      "predicate",
      "represent",
      "representName",
      "defaultStyle",
      "styleAliases",
    ],
    n = ["scalar", "sequence", "mapping"];
  function i(a) {
    let o = {};
    return (
      a !== null &&
        Object.keys(a).forEach(function (s) {
          a[s].forEach(function (c) {
            o[String(c)] = s;
          });
        }),
      o
    );
  }
  function r(a, o) {
    if (
      ((o = o || {}),
      Object.keys(o).forEach(function (s) {
        if (e.indexOf(s) === -1)
          throw new t(
            'Unknown option "' +
              s +
              '" is met in definition of "' +
              a +
              '" YAML type.',
          );
      }),
      (this.options = o),
      (this.tag = a),
      (this.kind = o.kind || null),
      (this.resolve =
        o.resolve ||
        function () {
          return !0;
        }),
      (this.construct =
        o.construct ||
        function (s) {
          return s;
        }),
      (this.instanceOf = o.instanceOf || null),
      (this.predicate = o.predicate || null),
      (this.represent = o.represent || null),
      (this.representName = o.representName || null),
      (this.defaultStyle = o.defaultStyle || null),
      (this.multi = o.multi || !1),
      (this.styleAliases = i(o.styleAliases || null)),
      n.indexOf(this.kind) === -1)
    )
      throw new t(
        'Unknown kind "' +
          this.kind +
          '" is specified for "' +
          a +
          '" YAML type.',
      );
  }
  return ((hl = r), hl);
}
var gl, tv;
function Sv() {
  if (tv) return gl;
  tv = 1;
  let t = er(),
    e = Me();
  function n(a, o) {
    let s = [];
    return (
      a[o].forEach(function (c) {
        let l = s.length;
        (s.forEach(function (u, d) {
          u.tag === c.tag &&
            u.kind === c.kind &&
            u.multi === c.multi &&
            (l = d);
        }),
          (s[l] = c));
      }),
      s
    );
  }
  function i() {
    let a = {
      scalar: {},
      sequence: {},
      mapping: {},
      fallback: {},
      multi: { scalar: [], sequence: [], mapping: [], fallback: [] },
    };
    function o(s) {
      s.multi
        ? (a.multi[s.kind].push(s), a.multi.fallback.push(s))
        : (a[s.kind][s.tag] = a.fallback[s.tag] = s);
    }
    for (let s = 0, c = arguments.length; s < c; s += 1)
      arguments[s].forEach(o);
    return a;
  }
  function r(a) {
    return this.extend(a);
  }
  return (
    (r.prototype.extend = function (o) {
      let s = [],
        c = [];
      if (o instanceof e) c.push(o);
      else if (Array.isArray(o)) c = c.concat(o);
      else if (o && (Array.isArray(o.implicit) || Array.isArray(o.explicit)))
        (o.implicit && (s = s.concat(o.implicit)),
          o.explicit && (c = c.concat(o.explicit)));
      else
        throw new t(
          "Schema.extend argument should be a Type, [ Type ], or a schema definition ({ implicit: [...], explicit: [...] })",
        );
      (s.forEach(function (u) {
        if (!(u instanceof e))
          throw new t(
            "Specified list of YAML types (or a single Type object) contains a non-Type object.",
          );
        if (u.loadKind && u.loadKind !== "scalar")
          throw new t(
            "There is a non-scalar type in the implicit list of a schema. Implicit resolving of such types is not supported.",
          );
        if (u.multi)
          throw new t(
            "There is a multi type in the implicit list of a schema. Multi tags can only be listed as explicit.",
          );
      }),
        c.forEach(function (u) {
          if (!(u instanceof e))
            throw new t(
              "Specified list of YAML types (or a single Type object) contains a non-Type object.",
            );
        }));
      let l = Object.create(r.prototype);
      return (
        (l.implicit = (this.implicit || []).concat(s)),
        (l.explicit = (this.explicit || []).concat(c)),
        (l.compiledImplicit = n(l, "implicit")),
        (l.compiledExplicit = n(l, "explicit")),
        (l.compiledTypeMap = i(l.compiledImplicit, l.compiledExplicit)),
        l
      );
    }),
    (gl = r),
    gl
  );
}
var vl, nv;
function Ev() {
  if (nv) return vl;
  nv = 1;
  let t = Me();
  return (
    (vl = new t("tag:yaml.org,2002:str", {
      kind: "scalar",
      construct: function (e) {
        return e !== null ? e : "";
      },
    })),
    vl
  );
}
var xl, iv;
function Av() {
  if (iv) return xl;
  iv = 1;
  let t = Me();
  return (
    (xl = new t("tag:yaml.org,2002:seq", {
      kind: "sequence",
      construct: function (e) {
        return e !== null ? e : [];
      },
    })),
    xl
  );
}
var bl, rv;
function Cv() {
  if (rv) return bl;
  rv = 1;
  let t = Me();
  return (
    (bl = new t("tag:yaml.org,2002:map", {
      kind: "mapping",
      construct: function (e) {
        return e !== null ? e : {};
      },
    })),
    bl
  );
}
var yl, av;
function kv() {
  if (av) return yl;
  av = 1;
  let t = Sv();
  return ((yl = new t({ explicit: [Ev(), Av(), Cv()] })), yl);
}
var wl, ov;
function Tv() {
  if (ov) return wl;
  ov = 1;
  let t = Me();
  function e(r) {
    if (r === null) return !0;
    let a = r.length;
    return (
      (a === 1 && r === "~") ||
      (a === 4 && (r === "null" || r === "Null" || r === "NULL"))
    );
  }
  function n() {
    return null;
  }
  function i(r) {
    return r === null;
  }
  return (
    (wl = new t("tag:yaml.org,2002:null", {
      kind: "scalar",
      resolve: e,
      construct: n,
      predicate: i,
      represent: {
        canonical: function () {
          return "~";
        },
        lowercase: function () {
          return "null";
        },
        uppercase: function () {
          return "NULL";
        },
        camelcase: function () {
          return "Null";
        },
        empty: function () {
          return "";
        },
      },
      defaultStyle: "lowercase",
    })),
    wl
  );
}
var Sl, sv;
function Iv() {
  if (sv) return Sl;
  sv = 1;
  let t = Me();
  function e(r) {
    if (r === null) return !1;
    let a = r.length;
    return (
      (a === 4 && (r === "true" || r === "True" || r === "TRUE")) ||
      (a === 5 && (r === "false" || r === "False" || r === "FALSE"))
    );
  }
  function n(r) {
    return r === "true" || r === "True" || r === "TRUE";
  }
  function i(r) {
    return Object.prototype.toString.call(r) === "[object Boolean]";
  }
  return (
    (Sl = new t("tag:yaml.org,2002:bool", {
      kind: "scalar",
      resolve: e,
      construct: n,
      predicate: i,
      represent: {
        lowercase: function (r) {
          return r ? "true" : "false";
        },
        uppercase: function (r) {
          return r ? "TRUE" : "FALSE";
        },
        camelcase: function (r) {
          return r ? "True" : "False";
        },
      },
      defaultStyle: "lowercase",
    })),
    Sl
  );
}
var El, cv;
function Rv() {
  if (cv) return El;
  cv = 1;
  let t = Zi(),
    e = Me();
  function n(l) {
    return (
      (l >= 48 && l <= 57) || (l >= 65 && l <= 70) || (l >= 97 && l <= 102)
    );
  }
  function i(l) {
    return l >= 48 && l <= 55;
  }
  function r(l) {
    return l >= 48 && l <= 57;
  }
  function a(l) {
    if (l === null) return !1;
    let u = l.length,
      d = 0,
      f = !1;
    if (!u) return !1;
    let m = l[d];
    if (((m === "-" || m === "+") && (m = l[++d]), m === "0")) {
      if (d + 1 === u) return !0;
      if (((m = l[++d]), m === "b")) {
        for (d++; d < u; d++) {
          if (((m = l[d]), m !== "0" && m !== "1")) return !1;
          f = !0;
        }
        return f && isFinite(o(l));
      }
      if (m === "x") {
        for (d++; d < u; d++) {
          if (!n(l.charCodeAt(d))) return !1;
          f = !0;
        }
        return f && isFinite(o(l));
      }
      if (m === "o") {
        for (d++; d < u; d++) {
          if (!i(l.charCodeAt(d))) return !1;
          f = !0;
        }
        return f && isFinite(o(l));
      }
    }
    for (; d < u; d++) {
      if (!r(l.charCodeAt(d))) return !1;
      f = !0;
    }
    return f ? isFinite(o(l)) : !1;
  }
  function o(l) {
    let u = l,
      d = 1,
      f = u[0];
    if (
      ((f === "-" || f === "+") &&
        (f === "-" && (d = -1), (u = u.slice(1)), (f = u[0])),
      u === "0")
    )
      return 0;
    if (f === "0") {
      if (u[1] === "b") return d * parseInt(u.slice(2), 2);
      if (u[1] === "x") return d * parseInt(u.slice(2), 16);
      if (u[1] === "o") return d * parseInt(u.slice(2), 8);
    }
    return d * parseInt(u, 10);
  }
  function s(l) {
    return o(l);
  }
  function c(l) {
    return (
      Object.prototype.toString.call(l) === "[object Number]" &&
      l % 1 === 0 &&
      !t.isNegativeZero(l)
    );
  }
  return (
    (El = new e("tag:yaml.org,2002:int", {
      kind: "scalar",
      resolve: a,
      construct: s,
      predicate: c,
      represent: {
        binary: function (l) {
          return l >= 0 ? "0b" + l.toString(2) : "-0b" + l.toString(2).slice(1);
        },
        octal: function (l) {
          return l >= 0 ? "0o" + l.toString(8) : "-0o" + l.toString(8).slice(1);
        },
        decimal: function (l) {
          return l.toString(10);
        },
        hexadecimal: function (l) {
          return l >= 0
            ? "0x" + l.toString(16).toUpperCase()
            : "-0x" + l.toString(16).toUpperCase().slice(1);
        },
      },
      defaultStyle: "decimal",
      styleAliases: {
        binary: [2, "bin"],
        octal: [8, "oct"],
        decimal: [10, "dec"],
        hexadecimal: [16, "hex"],
      },
    })),
    El
  );
}
var Al, lv;
function _v() {
  if (lv) return Al;
  lv = 1;
  let t = Zi(),
    e = Me(),
    n = new RegExp(
      "^(?:[-+]?(?:[0-9]+)(?:\\.[0-9]*)?(?:[eE][-+]?[0-9]+)?|\\.[0-9]+(?:[eE][-+]?[0-9]+)?|[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$",
    ),
    i = new RegExp("^(?:[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$");
  function r(l) {
    return l === null || !n.test(l)
      ? !1
      : isFinite(parseFloat(l, 10))
        ? !0
        : i.test(l);
  }
  function a(l) {
    let u = l.toLowerCase(),
      d = u[0] === "-" ? -1 : 1;
    return (
      "+-".indexOf(u[0]) >= 0 && (u = u.slice(1)),
      u === ".inf"
        ? d === 1
          ? Number.POSITIVE_INFINITY
          : Number.NEGATIVE_INFINITY
        : u === ".nan"
          ? NaN
          : d * parseFloat(u, 10)
    );
  }
  let o = /^[-+]?[0-9]+e/;
  function s(l, u) {
    if (isNaN(l))
      switch (u) {
        case "lowercase":
          return ".nan";
        case "uppercase":
          return ".NAN";
        case "camelcase":
          return ".NaN";
      }
    else if (Number.POSITIVE_INFINITY === l)
      switch (u) {
        case "lowercase":
          return ".inf";
        case "uppercase":
          return ".INF";
        case "camelcase":
          return ".Inf";
      }
    else if (Number.NEGATIVE_INFINITY === l)
      switch (u) {
        case "lowercase":
          return "-.inf";
        case "uppercase":
          return "-.INF";
        case "camelcase":
          return "-.Inf";
      }
    else if (t.isNegativeZero(l)) return "-0.0";
    let d = l.toString(10);
    return o.test(d) ? d.replace("e", ".e") : d;
  }
  function c(l) {
    return (
      Object.prototype.toString.call(l) === "[object Number]" &&
      (l % 1 !== 0 || t.isNegativeZero(l))
    );
  }
  return (
    (Al = new e("tag:yaml.org,2002:float", {
      kind: "scalar",
      resolve: r,
      construct: a,
      predicate: c,
      represent: s,
      defaultStyle: "lowercase",
    })),
    Al
  );
}
var Cl, uv;
function Pv() {
  return (
    uv ||
      ((uv = 1), (Cl = kv().extend({ implicit: [Tv(), Iv(), Rv(), _v()] }))),
    Cl
  );
}
var kl, pv;
function Ov() {
  return (pv || ((pv = 1), (kl = Pv())), kl);
}
var Tl, dv;
function Lv() {
  if (dv) return Tl;
  dv = 1;
  let t = Me(),
    e = new RegExp("^([0-9][0-9][0-9][0-9])-([0-9][0-9])-([0-9][0-9])$"),
    n = new RegExp(
      "^([0-9][0-9][0-9][0-9])-([0-9][0-9]?)-([0-9][0-9]?)(?:[Tt]|[ \\t]+)([0-9][0-9]?):([0-9][0-9]):([0-9][0-9])(?:\\.([0-9]*))?(?:[ \\t]*(Z|([-+])([0-9][0-9]?)(?::([0-9][0-9]))?))?$",
    );
  function i(o) {
    return o === null ? !1 : e.exec(o) !== null || n.exec(o) !== null;
  }
  function r(o) {
    let s = 0,
      c = null,
      l = e.exec(o);
    if ((l === null && (l = n.exec(o)), l === null))
      throw new Error("Date resolve error");
    let u = +l[1],
      d = +l[2] - 1,
      f = +l[3];
    if (!l[4]) return new Date(Date.UTC(u, d, f));
    let m = +l[4],
      g = +l[5],
      v = +l[6];
    if (l[7]) {
      for (s = l[7].slice(0, 3); s.length < 3;) s += "0";
      s = +s;
    }
    if (l[9]) {
      let y = +l[10],
        A = +(l[11] || 0);
      ((c = (y * 60 + A) * 6e4), l[9] === "-" && (c = -c));
    }
    let x = new Date(Date.UTC(u, d, f, m, g, v, s));
    return (c && x.setTime(x.getTime() - c), x);
  }
  function a(o) {
    return o.toISOString();
  }
  return (
    (Tl = new t("tag:yaml.org,2002:timestamp", {
      kind: "scalar",
      resolve: i,
      construct: r,
      instanceOf: Date,
      represent: a,
    })),
    Tl
  );
}
var Il, fv;
function Nv() {
  if (fv) return Il;
  fv = 1;
  let t = Me();
  function e(n) {
    return n === "<<" || n === null;
  }
  return (
    (Il = new t("tag:yaml.org,2002:merge", { kind: "scalar", resolve: e })),
    Il
  );
}
var Rl, mv;
function Mv() {
  if (mv) return Rl;
  mv = 1;
  let t = Me(),
    e = `ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=
\r`;
  function n(o) {
    if (o === null) return !1;
    let s = 0,
      c = o.length,
      l = e;
    for (let u = 0; u < c; u++) {
      let d = l.indexOf(o.charAt(u));
      if (!(d > 64)) {
        if (d < 0) return !1;
        s += 6;
      }
    }
    return s % 8 === 0;
  }
  function i(o) {
    let s = o.replace(/[\r\n=]/g, ""),
      c = s.length,
      l = e,
      u = 0,
      d = [];
    for (let m = 0; m < c; m++)
      (m % 4 === 0 &&
        m &&
        (d.push((u >> 16) & 255), d.push((u >> 8) & 255), d.push(u & 255)),
        (u = (u << 6) | l.indexOf(s.charAt(m))));
    let f = (c % 4) * 6;
    return (
      f === 0
        ? (d.push((u >> 16) & 255), d.push((u >> 8) & 255), d.push(u & 255))
        : f === 18
          ? (d.push((u >> 10) & 255), d.push((u >> 2) & 255))
          : f === 12 && d.push((u >> 4) & 255),
      new Uint8Array(d)
    );
  }
  function r(o) {
    let s = "",
      c = 0,
      l = o.length,
      u = e;
    for (let f = 0; f < l; f++)
      (f % 3 === 0 &&
        f &&
        ((s += u[(c >> 18) & 63]),
        (s += u[(c >> 12) & 63]),
        (s += u[(c >> 6) & 63]),
        (s += u[c & 63])),
        (c = (c << 8) + o[f]));
    let d = l % 3;
    return (
      d === 0
        ? ((s += u[(c >> 18) & 63]),
          (s += u[(c >> 12) & 63]),
          (s += u[(c >> 6) & 63]),
          (s += u[c & 63]))
        : d === 2
          ? ((s += u[(c >> 10) & 63]),
            (s += u[(c >> 4) & 63]),
            (s += u[(c << 2) & 63]),
            (s += u[64]))
          : d === 1 &&
            ((s += u[(c >> 2) & 63]),
            (s += u[(c << 4) & 63]),
            (s += u[64]),
            (s += u[64])),
      s
    );
  }
  function a(o) {
    return Object.prototype.toString.call(o) === "[object Uint8Array]";
  }
  return (
    (Rl = new t("tag:yaml.org,2002:binary", {
      kind: "scalar",
      resolve: n,
      construct: i,
      predicate: a,
      represent: r,
    })),
    Rl
  );
}
var _l, hv;
function jv() {
  if (hv) return _l;
  hv = 1;
  let t = Me(),
    e = Object.prototype.hasOwnProperty,
    n = Object.prototype.toString;
  function i(a) {
    if (a === null) return !0;
    let o = {},
      s = a;
    for (let c = 0, l = s.length; c < l; c += 1) {
      let u = s[c],
        d = !1;
      if (n.call(u) !== "[object Object]") return !1;
      let f;
      for (f in u)
        if (e.call(u, f))
          if (!d) d = !0;
          else return !1;
      if (!d || e.call(o, f)) return !1;
      Object.defineProperty(o, f, { value: !0 });
    }
    return !0;
  }
  function r(a) {
    return a !== null ? a : [];
  }
  return (
    (_l = new t("tag:yaml.org,2002:omap", {
      kind: "sequence",
      resolve: i,
      construct: r,
    })),
    _l
  );
}
var Pl, gv;
function Fv() {
  if (gv) return Pl;
  gv = 1;
  let t = Me(),
    e = Object.prototype.toString;
  function n(r) {
    if (r === null) return !0;
    let a = r,
      o = new Array(a.length);
    for (let s = 0, c = a.length; s < c; s += 1) {
      let l = a[s];
      if (e.call(l) !== "[object Object]") return !1;
      let u = Object.keys(l);
      if (u.length !== 1) return !1;
      o[s] = [u[0], l[u[0]]];
    }
    return !0;
  }
  function i(r) {
    if (r === null) return [];
    let a = r,
      o = new Array(a.length);
    for (let s = 0, c = a.length; s < c; s += 1) {
      let l = a[s],
        u = Object.keys(l);
      o[s] = [u[0], l[u[0]]];
    }
    return o;
  }
  return (
    (Pl = new t("tag:yaml.org,2002:pairs", {
      kind: "sequence",
      resolve: n,
      construct: i,
    })),
    Pl
  );
}
var Ol, vv;
function qv() {
  if (vv) return Ol;
  vv = 1;
  let t = Me(),
    e = Object.prototype.hasOwnProperty;
  function n(r) {
    if (r === null) return !0;
    let a = r;
    for (let o in a) if (e.call(a, o) && a[o] !== null) return !1;
    return !0;
  }
  function i(r) {
    return r !== null ? r : {};
  }
  return (
    (Ol = new t("tag:yaml.org,2002:set", {
      kind: "mapping",
      resolve: n,
      construct: i,
    })),
    Ol
  );
}
var Ll, xv;
function Ml() {
  return (
    xv ||
      ((xv = 1),
      (Ll = Ov().extend({
        implicit: [Lv(), Nv()],
        explicit: [Mv(), jv(), Fv(), qv()],
      }))),
    Ll
  );
}
var bv;
function NC() {
  if (bv) return Xa;
  bv = 1;
  let t = Zi(),
    e = er(),
    n = LC(),
    i = Ml(),
    r = Object.prototype.hasOwnProperty,
    a = 1,
    o = 2,
    s = 3,
    c = 4,
    l = 1,
    u = 2,
    d = 3,
    f =
      /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x84\x86-\x9F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/,
    m = /[\x85\u2028\u2029]/,
    g = /[,\[\]{}]/,
    v = /^(?:!|!!|![0-9A-Za-z-]+!)$/,
    x =
      /^(?:!|[^,\[\]{}])(?:%[0-9a-f]{2}|[0-9a-z\-#;/?:@&=+$,_.!~*'()\[\]])*$/i;
  function y(p) {
    return Object.prototype.toString.call(p);
  }
  function A(p) {
    return p === 10 || p === 13;
  }
  function k(p) {
    return p === 9 || p === 32;
  }
  function S(p) {
    return p === 9 || p === 32 || p === 10 || p === 13;
  }
  function I(p) {
    return p === 44 || p === 91 || p === 93 || p === 123 || p === 125;
  }
  function N(p) {
    if (p >= 48 && p <= 57) return p - 48;
    let b = p | 32;
    return b >= 97 && b <= 102 ? b - 97 + 10 : -1;
  }
  function q(p) {
    return p === 120 ? 2 : p === 117 ? 4 : p === 85 ? 8 : 0;
  }
  function z(p) {
    return p >= 48 && p <= 57 ? p - 48 : -1;
  }
  function G(p) {
    switch (p) {
      case 48:
        return "\0";
      case 97:
        return "\x07";
      case 98:
        return "\b";
      case 116:
        return "	";
      case 9:
        return "	";
      case 110:
        return `
`;
      case 118:
        return "\v";
      case 102:
        return "\f";
      case 114:
        return "\r";
      case 101:
        return "\x1B";
      case 32:
        return " ";
      case 34:
        return '"';
      case 47:
        return "/";
      case 92:
        return "\\";
      case 78:
        return "\x85";
      case 95:
        return "\xA0";
      case 76:
        return "\u2028";
      case 80:
        return "\u2029";
      default:
        return "";
    }
  }
  function B(p) {
    return p <= 65535
      ? String.fromCharCode(p)
      : String.fromCharCode(
          ((p - 65536) >> 10) + 55296,
          ((p - 65536) & 1023) + 56320,
        );
  }
  function $(p, b, _) {
    b === "__proto__"
      ? Object.defineProperty(p, b, {
          configurable: !0,
          enumerable: !0,
          writable: !0,
          value: _,
        })
      : (p[b] = _);
  }
  let K = new Array(256),
    ee = new Array(256);
  for (let p = 0; p < 256; p++) ((K[p] = G(p) ? 1 : 0), (ee[p] = G(p)));
  function re(p, b) {
    ((this.input = p),
      (this.filename = b.filename || null),
      (this.schema = b.schema || i),
      (this.onWarning = b.onWarning || null),
      (this.legacy = b.legacy || !1),
      (this.json = b.json || !1),
      (this.listener = b.listener || null),
      (this.maxDepth = typeof b.maxDepth == "number" ? b.maxDepth : 100),
      (this.maxTotalMergeKeys =
        typeof b.maxTotalMergeKeys == "number" ? b.maxTotalMergeKeys : 1e4),
      (this.implicitTypes = this.schema.compiledImplicit),
      (this.typeMap = this.schema.compiledTypeMap),
      (this.length = p.length),
      (this.position = 0),
      (this.line = 0),
      (this.lineStart = 0),
      (this.lineIndent = 0),
      (this.depth = 0),
      (this.totalMergeKeys = 0),
      (this.firstTabInLine = -1),
      (this.documents = []),
      (this.anchorMapTransactions = []));
  }
  function D(p, b) {
    let _ = {
      name: p.filename,
      buffer: p.input.slice(0, -1),
      position: p.position,
      line: p.line,
      column: p.position - p.lineStart,
    };
    return ((_.snippet = n(_)), new e(b, _));
  }
  function O(p, b) {
    throw D(p, b);
  }
  function W(p, b) {
    p.onWarning && p.onWarning.call(null, D(p, b));
  }
  function V(p, b, _) {
    let P = p.anchorMapTransactions;
    if (P.length !== 0) {
      let T = P[P.length - 1];
      r.call(T, b) ||
        (T[b] = { existed: r.call(p.anchorMap, b), value: p.anchorMap[b] });
    }
    p.anchorMap[b] = _;
  }
  function ce(p) {
    p.anchorMapTransactions.push(Object.create(null));
  }
  function Ae(p) {
    let b = p.anchorMapTransactions.pop(),
      _ = p.anchorMapTransactions;
    if (_.length === 0) return;
    let P = _[_.length - 1],
      T = Object.keys(b);
    for (let h = 0, w = T.length; h < w; h += 1) {
      let C = T[h];
      r.call(P, C) || (P[C] = b[C]);
    }
  }
  function It(p) {
    let b = p.anchorMapTransactions.pop(),
      _ = Object.keys(b);
    for (let P = _.length - 1; P >= 0; P -= 1) {
      let T = b[_[P]];
      T.existed ? (p.anchorMap[_[P]] = T.value) : delete p.anchorMap[_[P]];
    }
  }
  function Pe(p) {
    return {
      position: p.position,
      line: p.line,
      lineStart: p.lineStart,
      lineIndent: p.lineIndent,
      firstTabInLine: p.firstTabInLine,
      tag: p.tag,
      anchor: p.anchor,
      kind: p.kind,
      result: p.result,
    };
  }
  function me(p, b) {
    ((p.position = b.position),
      (p.line = b.line),
      (p.lineStart = b.lineStart),
      (p.lineIndent = b.lineIndent),
      (p.firstTabInLine = b.firstTabInLine),
      (p.tag = b.tag),
      (p.anchor = b.anchor),
      (p.kind = b.kind),
      (p.result = b.result));
  }
  let xn = {
    YAML: function (b, _, P) {
      (b.version !== null && O(b, "duplication of %YAML directive"),
        P.length !== 1 && O(b, "YAML directive accepts exactly one argument"));
      let T = /^([0-9]+)\.([0-9]+)$/.exec(P[0]);
      T === null && O(b, "ill-formed argument of the YAML directive");
      let h = parseInt(T[1], 10),
        w = parseInt(T[2], 10);
      (h !== 1 && O(b, "unacceptable YAML version of the document"),
        (b.version = P[0]),
        (b.checkLineBreaks = w < 2),
        w !== 1 && w !== 2 && W(b, "unsupported YAML version of the document"));
    },
    TAG: function (b, _, P) {
      let T;
      P.length !== 2 && O(b, "TAG directive accepts exactly two arguments");
      let h = P[0];
      ((T = P[1]),
        v.test(h) ||
          O(b, "ill-formed tag handle (first argument) of the TAG directive"),
        r.call(b.tagMap, h) &&
          O(
            b,
            'there is a previously declared suffix for "' + h + '" tag handle',
          ),
        x.test(T) ||
          O(b, "ill-formed tag prefix (second argument) of the TAG directive"));
      try {
        T = decodeURIComponent(T);
      } catch {
        O(b, "tag prefix is malformed: " + T);
      }
      b.tagMap[h] = T;
    },
  };
  function Be(p, b, _, P) {
    if (b < _) {
      let T = p.input.slice(b, _);
      if (P)
        for (let h = 0, w = T.length; h < w; h += 1) {
          let C = T.charCodeAt(h);
          C === 9 ||
            (C >= 32 && C <= 1114111) ||
            O(p, "expected valid JSON character");
        }
      else f.test(T) && O(p, "the stream contains non-printable characters");
      p.result += T;
    }
  }
  function Rt(p) {
    (p.totalMergeKeys++,
      p.maxTotalMergeKeys !== -1 &&
        p.totalMergeKeys > p.maxTotalMergeKeys &&
        O(
          p,
          "merge keys exceeded maxTotalMergeKeys (" + p.maxTotalMergeKeys + ")",
        ));
  }
  function ei(p, b, _, P) {
    (t.isObject(_) ||
      O(p, "cannot merge mappings; the provided source object is unacceptable"),
      Rt(p));
    let T = Object.keys(_);
    for (let h = 0, w = T.length; h < w; h += 1) {
      let C = T[h];
      (Rt(p), r.call(b, C) || ($(b, C, _[C]), (P[C] = !0)));
    }
  }
  function ht(p, b, _, P, T, h, w, C, L) {
    if (Array.isArray(T)) {
      T = Array.prototype.slice.call(T);
      for (let M = 0, j = T.length; M < j; M += 1)
        (Array.isArray(T[M]) &&
          O(p, "nested arrays are not supported inside keys"),
          typeof T == "object" &&
            y(T[M]) === "[object Object]" &&
            (T[M] = "[object Object]"));
    }
    if (
      (typeof T == "object" &&
        y(T) === "[object Object]" &&
        (T = "[object Object]"),
      (T = String(T)),
      b === null && (b = {}),
      P === "tag:yaml.org,2002:merge")
    )
      if (Array.isArray(h)) {
        h.length > 100 && O(p, "abnormal merge sequence size");
        for (let M = 0, j = h.length; M < j; M += 1) ei(p, b, h[M], _);
      } else ei(p, b, h, _);
    else
      (!p.json &&
        !r.call(_, T) &&
        r.call(b, T) &&
        ((p.line = w || p.line),
        (p.lineStart = C || p.lineStart),
        (p.position = L || p.position),
        O(p, "duplicated mapping key")),
        $(b, T, h),
        delete _[T]);
    return b;
  }
  function ti(p) {
    let b = p.input.charCodeAt(p.position);
    (b === 10
      ? p.position++
      : b === 13
        ? (p.position++, p.input.charCodeAt(p.position) === 10 && p.position++)
        : O(p, "a line break is expected"),
      (p.line += 1),
      (p.lineStart = p.position),
      (p.firstTabInLine = -1));
  }
  function he(p, b, _) {
    let P = 0,
      T = p.input.charCodeAt(p.position);
    for (; T !== 0;) {
      for (; k(T);)
        (T === 9 && p.firstTabInLine === -1 && (p.firstTabInLine = p.position),
          (T = p.input.charCodeAt(++p.position)));
      if (b && T === 35)
        do T = p.input.charCodeAt(++p.position);
        while (T !== 10 && T !== 13 && T !== 0);
      if (A(T))
        for (
          ti(p), T = p.input.charCodeAt(p.position), P++, p.lineIndent = 0;
          T === 32;
        )
          (p.lineIndent++, (T = p.input.charCodeAt(++p.position)));
      else break;
    }
    return (
      _ !== -1 && P !== 0 && p.lineIndent < _ && W(p, "deficient indentation"),
      P
    );
  }
  function at(p) {
    let b = p.position,
      _ = p.input.charCodeAt(b);
    return !!(
      (_ === 45 || _ === 46) &&
      _ === p.input.charCodeAt(b + 1) &&
      _ === p.input.charCodeAt(b + 2) &&
      ((b += 3), (_ = p.input.charCodeAt(b)), _ === 0 || S(_))
    );
  }
  function bn(p, b) {
    b === 1
      ? (p.result += " ")
      : b > 1 &&
        (p.result += t.repeat(
          `
`,
          b - 1,
        ));
  }
  function lr(p, b, _) {
    let P,
      T,
      h,
      w,
      C,
      L,
      M = p.kind,
      j = p.result,
      R = p.input.charCodeAt(p.position);
    if (
      S(R) ||
      I(R) ||
      R === 35 ||
      R === 38 ||
      R === 42 ||
      R === 33 ||
      R === 124 ||
      R === 62 ||
      R === 39 ||
      R === 34 ||
      R === 37 ||
      R === 64 ||
      R === 96
    )
      return !1;
    if (R === 63 || R === 45) {
      let F = p.input.charCodeAt(p.position + 1);
      if (S(F) || (_ && I(F))) return !1;
    }
    for (
      p.kind = "scalar", p.result = "", P = T = p.position, h = !1;
      R !== 0;
    ) {
      if (R === 58) {
        let F = p.input.charCodeAt(p.position + 1);
        if (S(F) || (_ && I(F))) break;
      } else if (R === 35) {
        let F = p.input.charCodeAt(p.position - 1);
        if (S(F)) break;
      } else {
        if ((p.position === p.lineStart && at(p)) || (_ && I(R))) break;
        if (A(R))
          if (
            ((w = p.line),
            (C = p.lineStart),
            (L = p.lineIndent),
            he(p, !1, -1),
            p.lineIndent >= b)
          ) {
            ((h = !0), (R = p.input.charCodeAt(p.position)));
            continue;
          } else {
            ((p.position = T),
              (p.line = w),
              (p.lineStart = C),
              (p.lineIndent = L));
            break;
          }
      }
      (h &&
        (Be(p, P, T, !1), bn(p, p.line - w), (P = T = p.position), (h = !1)),
        k(R) || (T = p.position + 1),
        (R = p.input.charCodeAt(++p.position)));
    }
    return (
      Be(p, P, T, !1),
      p.result ? !0 : ((p.kind = M), (p.result = j), !1)
    );
  }
  function ni(p, b) {
    let _,
      P,
      T = p.input.charCodeAt(p.position);
    if (T !== 39) return !1;
    for (
      p.kind = "scalar", p.result = "", p.position++, _ = P = p.position;
      (T = p.input.charCodeAt(p.position)) !== 0;
    )
      if (T === 39)
        if (
          (Be(p, _, p.position, !0),
          (T = p.input.charCodeAt(++p.position)),
          T === 39)
        )
          ((_ = p.position), p.position++, (P = p.position));
        else return !0;
      else
        A(T)
          ? (Be(p, _, P, !0), bn(p, he(p, !1, b)), (_ = P = p.position))
          : p.position === p.lineStart && at(p)
            ? O(
                p,
                "unexpected end of the document within a single quoted scalar",
              )
            : (p.position++, k(T) || (P = p.position));
    O(p, "unexpected end of the stream within a single quoted scalar");
  }
  function ur(p, b) {
    let _,
      P,
      T,
      h = p.input.charCodeAt(p.position);
    if (h !== 34) return !1;
    for (
      p.kind = "scalar", p.result = "", p.position++, _ = P = p.position;
      (h = p.input.charCodeAt(p.position)) !== 0;
    ) {
      if (h === 34) return (Be(p, _, p.position, !0), p.position++, !0);
      if (h === 92) {
        if (
          (Be(p, _, p.position, !0),
          (h = p.input.charCodeAt(++p.position)),
          A(h))
        )
          he(p, !1, b);
        else if (h < 256 && K[h]) ((p.result += ee[h]), p.position++);
        else if ((T = q(h)) > 0) {
          let w = T,
            C = 0;
          for (; w > 0; w--)
            ((h = p.input.charCodeAt(++p.position)),
              (T = N(h)) >= 0
                ? (C = (C << 4) + T)
                : O(p, "expected hexadecimal character"));
          ((p.result += B(C)), p.position++);
        } else O(p, "unknown escape sequence");
        _ = P = p.position;
      } else
        A(h)
          ? (Be(p, _, P, !0), bn(p, he(p, !1, b)), (_ = P = p.position))
          : p.position === p.lineStart && at(p)
            ? O(
                p,
                "unexpected end of the document within a double quoted scalar",
              )
            : (p.position++, k(h) || (P = p.position));
    }
    O(p, "unexpected end of the stream within a double quoted scalar");
  }
  function pr(p, b) {
    let _ = !0,
      P,
      T,
      h,
      w = p.tag,
      C,
      L = p.anchor,
      M,
      j,
      R,
      F,
      H = Object.create(null),
      Y,
      X,
      J,
      ie = p.input.charCodeAt(p.position);
    if (ie === 91) ((M = 93), (F = !1), (C = []));
    else if (ie === 123) ((M = 125), (F = !0), (C = {}));
    else return !1;
    for (
      p.anchor !== null && V(p, p.anchor, C),
        ie = p.input.charCodeAt(++p.position);
      ie !== 0;
    ) {
      if ((he(p, !0, b), (ie = p.input.charCodeAt(p.position)), ie === M))
        return (
          p.position++,
          (p.tag = w),
          (p.anchor = L),
          (p.kind = F ? "mapping" : "sequence"),
          (p.result = C),
          !0
        );
      if (
        (_
          ? ie === 44 && O(p, "expected the node content, but found ','")
          : O(p, "missed comma between flow collection entries"),
        (X = Y = J = null),
        (j = R = !1),
        ie === 63)
      ) {
        let Ot = p.input.charCodeAt(p.position + 1);
        S(Ot) && ((j = R = !0), p.position++, he(p, !0, b));
      }
      ((P = p.line),
        (T = p.lineStart),
        (h = p.position),
        Pt(p, b, a, !1, !0),
        (X = p.tag),
        (Y = p.result),
        he(p, !0, b),
        (ie = p.input.charCodeAt(p.position)),
        (R || p.line === P) &&
          ie === 58 &&
          ((j = !0),
          (ie = p.input.charCodeAt(++p.position)),
          he(p, !0, b),
          Pt(p, b, a, !1, !0),
          (J = p.result)),
        F
          ? ht(p, C, H, X, Y, J, P, T, h)
          : j
            ? C.push(ht(p, null, H, X, Y, J, P, T, h))
            : C.push(Y),
        he(p, !0, b),
        (ie = p.input.charCodeAt(p.position)),
        ie === 44
          ? ((_ = !0), (ie = p.input.charCodeAt(++p.position)))
          : (_ = !1));
    }
    O(p, "unexpected end of the stream within a flow collection");
  }
  function _t(p, b) {
    let _,
      P = l,
      T = !1,
      h = !1,
      w = b,
      C = 0,
      L = !1,
      M,
      j = p.input.charCodeAt(p.position);
    if (j === 124) _ = !1;
    else if (j === 62) _ = !0;
    else return !1;
    for (p.kind = "scalar", p.result = ""; j !== 0;)
      if (((j = p.input.charCodeAt(++p.position)), j === 43 || j === 45))
        l === P
          ? (P = j === 43 ? d : u)
          : O(p, "repeat of a chomping mode identifier");
      else if ((M = z(j)) >= 0)
        M === 0
          ? O(
              p,
              "bad explicit indentation width of a block scalar; it cannot be less than one",
            )
          : h
            ? O(p, "repeat of an indentation width identifier")
            : ((w = b + M - 1), (h = !0));
      else break;
    if (k(j)) {
      do j = p.input.charCodeAt(++p.position);
      while (k(j));
      if (j === 35)
        do j = p.input.charCodeAt(++p.position);
        while (!A(j) && j !== 0);
    }
    for (; j !== 0;) {
      for (
        ti(p), p.lineIndent = 0, j = p.input.charCodeAt(p.position);
        (!h || p.lineIndent < w) && j === 32;
      )
        (p.lineIndent++, (j = p.input.charCodeAt(++p.position)));
      if ((!h && p.lineIndent > w && (w = p.lineIndent), A(j))) {
        C++;
        continue;
      }
      if (
        (!h && w === 0 && O(p, "missing indentation for block scalar"),
        p.lineIndent < w)
      ) {
        P === d
          ? (p.result += t.repeat(
              `
`,
              T ? 1 + C : C,
            ))
          : P === l &&
            T &&
            (p.result += `
`);
        break;
      }
      (_
        ? k(j)
          ? ((L = !0),
            (p.result += t.repeat(
              `
`,
              T ? 1 + C : C,
            )))
          : L
            ? ((L = !1),
              (p.result += t.repeat(
                `
`,
                C + 1,
              )))
            : C === 0
              ? T && (p.result += " ")
              : (p.result += t.repeat(
                  `
`,
                  C,
                ))
        : (p.result += t.repeat(
            `
`,
            T ? 1 + C : C,
          )),
        (T = !0),
        (h = !0),
        (C = 0));
      let R = p.position;
      for (; !A(j) && j !== 0;) j = p.input.charCodeAt(++p.position);
      Be(p, R, p.position, !1);
    }
    return !0;
  }
  function dr(p, b) {
    let _ = p.tag,
      P = p.anchor,
      T = [],
      h = !1;
    if (p.firstTabInLine !== -1) return !1;
    p.anchor !== null && V(p, p.anchor, T);
    let w = p.input.charCodeAt(p.position);
    for (
      ;
      w !== 0 &&
      (p.firstTabInLine !== -1 &&
        ((p.position = p.firstTabInLine),
        O(p, "tab characters must not be used in indentation")),
      w === 45);
    ) {
      let C = p.input.charCodeAt(p.position + 1);
      if (!S(C)) break;
      if (((h = !0), p.position++, he(p, !0, -1) && p.lineIndent <= b)) {
        (T.push(null), (w = p.input.charCodeAt(p.position)));
        continue;
      }
      let L = p.line;
      if (
        (Pt(p, b, s, !1, !0),
        T.push(p.result),
        he(p, !0, -1),
        (w = p.input.charCodeAt(p.position)),
        (p.line === L || p.lineIndent > b) && w !== 0)
      )
        O(p, "bad indentation of a sequence entry");
      else if (p.lineIndent < b) break;
    }
    return h
      ? ((p.tag = _), (p.anchor = P), (p.kind = "sequence"), (p.result = T), !0)
      : !1;
  }
  function fr(p, b, _) {
    let P,
      T,
      h,
      w,
      C = p.tag,
      L = p.anchor,
      M = {},
      j = Object.create(null),
      R = null,
      F = null,
      H = null,
      Y = !1,
      X = !1;
    if (p.firstTabInLine !== -1) return !1;
    p.anchor !== null && V(p, p.anchor, M);
    let J = p.input.charCodeAt(p.position);
    for (; J !== 0;) {
      !Y &&
        p.firstTabInLine !== -1 &&
        ((p.position = p.firstTabInLine),
        O(p, "tab characters must not be used in indentation"));
      let ie = p.input.charCodeAt(p.position + 1),
        Ot = p.line;
      if ((J === 63 || J === 58) && S(ie))
        (J === 63
          ? (Y && (ht(p, M, j, R, F, null, T, h, w), (R = F = H = null)),
            (X = !0),
            (Y = !0),
            (P = !0))
          : Y
            ? ((Y = !1), (P = !0))
            : O(
                p,
                "incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line",
              ),
          (p.position += 1),
          (J = ie));
      else {
        if (
          ((T = p.line),
          (h = p.lineStart),
          (w = p.position),
          !Pt(p, _, o, !1, !0))
        )
          break;
        if (p.line === Ot) {
          for (J = p.input.charCodeAt(p.position); k(J);)
            J = p.input.charCodeAt(++p.position);
          if (J === 58)
            ((J = p.input.charCodeAt(++p.position)),
              S(J) ||
                O(
                  p,
                  "a whitespace character is expected after the key-value separator within a block mapping",
                ),
              Y && (ht(p, M, j, R, F, null, T, h, w), (R = F = H = null)),
              (X = !0),
              (Y = !1),
              (P = !1),
              (R = p.tag),
              (F = p.result));
          else if (X)
            O(p, "can not read an implicit mapping pair; a colon is missed");
          else return ((p.tag = C), (p.anchor = L), !0);
        } else if (X)
          O(
            p,
            "can not read a block mapping entry; a multiline key may not be an implicit key",
          );
        else return ((p.tag = C), (p.anchor = L), !0);
      }
      if (
        ((p.line === Ot || p.lineIndent > b) &&
          (Y && ((T = p.line), (h = p.lineStart), (w = p.position)),
          Pt(p, b, c, !0, P) && (Y ? (F = p.result) : (H = p.result)),
          Y || (ht(p, M, j, R, F, H, T, h, w), (R = F = H = null)),
          he(p, !0, -1),
          (J = p.input.charCodeAt(p.position))),
        (p.line === Ot || p.lineIndent > b) && J !== 0)
      )
        O(p, "bad indentation of a mapping entry");
      else if (p.lineIndent < b) break;
    }
    return (
      Y && ht(p, M, j, R, F, null, T, h, w),
      X && ((p.tag = C), (p.anchor = L), (p.kind = "mapping"), (p.result = M)),
      X
    );
  }
  function mr(p) {
    let b = !1,
      _ = !1,
      P,
      T,
      h = p.input.charCodeAt(p.position);
    if (h !== 33) return !1;
    (p.tag !== null && O(p, "duplication of a tag property"),
      (h = p.input.charCodeAt(++p.position)),
      h === 60
        ? ((b = !0), (h = p.input.charCodeAt(++p.position)))
        : h === 33
          ? ((_ = !0), (P = "!!"), (h = p.input.charCodeAt(++p.position)))
          : (P = "!"));
    let w = p.position;
    if (b) {
      do h = p.input.charCodeAt(++p.position);
      while (h !== 0 && h !== 62);
      p.position < p.length
        ? ((T = p.input.slice(w, p.position)),
          (h = p.input.charCodeAt(++p.position)))
        : O(p, "unexpected end of the stream within a verbatim tag");
    } else {
      for (; h !== 0 && !S(h);)
        (h === 33 &&
          (_
            ? O(p, "tag suffix cannot contain exclamation marks")
            : ((P = p.input.slice(w - 1, p.position + 1)),
              v.test(P) ||
                O(p, "named tag handle cannot contain such characters"),
              (_ = !0),
              (w = p.position + 1))),
          (h = p.input.charCodeAt(++p.position)));
      ((T = p.input.slice(w, p.position)),
        g.test(T) &&
          O(p, "tag suffix cannot contain flow indicator characters"));
    }
    T && !x.test(T) && O(p, "tag name cannot contain such characters: " + T);
    try {
      T = decodeURIComponent(T);
    } catch {
      O(p, "tag name is malformed: " + T);
    }
    return (
      b
        ? (p.tag = T)
        : r.call(p.tagMap, P)
          ? (p.tag = p.tagMap[P] + T)
          : P === "!"
            ? (p.tag = "!" + T)
            : P === "!!"
              ? (p.tag = "tag:yaml.org,2002:" + T)
              : O(p, 'undeclared tag handle "' + P + '"'),
      !0
    );
  }
  function hr(p) {
    let b = p.input.charCodeAt(p.position);
    if (b !== 38) return !1;
    (p.anchor !== null && O(p, "duplication of an anchor property"),
      (b = p.input.charCodeAt(++p.position)));
    let _ = p.position;
    for (; b !== 0 && !S(b) && !I(b);) b = p.input.charCodeAt(++p.position);
    return (
      p.position === _ &&
        O(p, "name of an anchor node must contain at least one character"),
      (p.anchor = p.input.slice(_, p.position)),
      !0
    );
  }
  function oo(p) {
    let b = p.input.charCodeAt(p.position);
    if (b !== 42) return !1;
    b = p.input.charCodeAt(++p.position);
    let _ = p.position;
    for (; b !== 0 && !S(b) && !I(b);) b = p.input.charCodeAt(++p.position);
    p.position === _ &&
      O(p, "name of an alias node must contain at least one character");
    let P = p.input.slice(_, p.position);
    return (
      r.call(p.anchorMap, P) || O(p, 'unidentified alias "' + P + '"'),
      (p.result = p.anchorMap[P]),
      he(p, !0, -1),
      !0
    );
  }
  function gr(p, b, _, P) {
    let T = Pe(p);
    return (
      ce(p),
      me(p, b),
      (p.tag = null),
      (p.anchor = null),
      (p.kind = null),
      (p.result = null),
      fr(p, _, P) && p.kind === "mapping" ? (Ae(p), !0) : (It(p), me(p, T), !1)
    );
  }
  function Pt(p, b, _, P, T) {
    let h,
      w,
      C = 1,
      L = !1,
      M = !1,
      j = null,
      R,
      F,
      H;
    (p.depth >= p.maxDepth &&
      O(p, "nesting exceeded maxDepth (" + p.maxDepth + ")"),
      (p.depth += 1),
      p.listener !== null && p.listener("open", p),
      (p.tag = null),
      (p.anchor = null),
      (p.kind = null),
      (p.result = null));
    let Y = (h = w = c === _ || s === _);
    if (
      (P &&
        he(p, !0, -1) &&
        ((L = !0),
        p.lineIndent > b
          ? (C = 1)
          : p.lineIndent === b
            ? (C = 0)
            : p.lineIndent < b && (C = -1)),
      C === 1)
    )
      for (;;) {
        let X = p.input.charCodeAt(p.position),
          J = Pe(p);
        if (
          (L &&
            ((X === 33 && p.tag !== null) ||
              (X === 38 && p.anchor !== null))) ||
          (!mr(p) && !hr(p))
        )
          break;
        (j === null && (j = J),
          he(p, !0, -1)
            ? ((L = !0),
              (w = Y),
              p.lineIndent > b
                ? (C = 1)
                : p.lineIndent === b
                  ? (C = 0)
                  : p.lineIndent < b && (C = -1))
            : (w = !1));
      }
    if ((w && (w = L || T), C === 1 || c === _))
      if (
        (a === _ || o === _ ? (F = b) : (F = b + 1),
        (H = p.position - p.lineStart),
        C === 1)
      )
        if ((w && (dr(p, H) || fr(p, H, F))) || pr(p, F)) M = !0;
        else {
          let X = p.input.charCodeAt(p.position);
          ((j !== null &&
            Y &&
            !w &&
            X !== 124 &&
            X !== 62 &&
            gr(p, j, j.position - j.lineStart, F)) ||
          (h && _t(p, F)) ||
          ni(p, F) ||
          ur(p, F)
            ? (M = !0)
            : oo(p)
              ? ((M = !0),
                (p.tag !== null || p.anchor !== null) &&
                  O(p, "alias node should not have any properties"))
              : lr(p, F, a === _) &&
                ((M = !0), p.tag === null && (p.tag = "?")),
            p.anchor !== null && V(p, p.anchor, p.result));
        }
      else C === 0 && (M = w && dr(p, H));
    if (p.tag === null) p.anchor !== null && V(p, p.anchor, p.result);
    else if (p.tag === "?") {
      p.result !== null &&
        p.kind !== "scalar" &&
        O(
          p,
          'unacceptable node kind for !<?> tag; it should be "scalar", not "' +
            p.kind +
            '"',
        );
      for (let X = 0, J = p.implicitTypes.length; X < J; X += 1)
        if (((R = p.implicitTypes[X]), R.resolve(p.result))) {
          ((p.result = R.construct(p.result)),
            (p.tag = R.tag),
            p.anchor !== null && V(p, p.anchor, p.result));
          break;
        }
    } else if (p.tag !== "!") {
      if (r.call(p.typeMap[p.kind || "fallback"], p.tag))
        R = p.typeMap[p.kind || "fallback"][p.tag];
      else {
        R = null;
        let X = p.typeMap.multi[p.kind || "fallback"];
        for (let J = 0, ie = X.length; J < ie; J += 1)
          if (p.tag.slice(0, X[J].tag.length) === X[J].tag) {
            R = X[J];
            break;
          }
      }
      (R || O(p, "unknown tag !<" + p.tag + ">"),
        p.result !== null &&
          R.kind !== p.kind &&
          O(
            p,
            "unacceptable node kind for !<" +
              p.tag +
              '> tag; it should be "' +
              R.kind +
              '", not "' +
              p.kind +
              '"',
          ),
        R.resolve(p.result, p.tag)
          ? ((p.result = R.construct(p.result, p.tag)),
            p.anchor !== null && V(p, p.anchor, p.result))
          : O(p, "cannot resolve a node with !<" + p.tag + "> explicit tag"));
    }
    return (
      p.listener !== null && p.listener("close", p),
      (p.depth -= 1),
      p.tag !== null || p.anchor !== null || M
    );
  }
  function so(p) {
    let b = p.position,
      _ = !1,
      P;
    for (
      p.version = null,
        p.checkLineBreaks = p.legacy,
        p.tagMap = Object.create(null),
        p.anchorMap = Object.create(null);
      (P = p.input.charCodeAt(p.position)) !== 0 &&
      (he(p, !0, -1),
      (P = p.input.charCodeAt(p.position)),
      !(p.lineIndent > 0 || P !== 37));
    ) {
      ((_ = !0), (P = p.input.charCodeAt(++p.position)));
      let T = p.position;
      for (; P !== 0 && !S(P);) P = p.input.charCodeAt(++p.position);
      let h = p.input.slice(T, p.position),
        w = [];
      for (
        h.length < 1 &&
        O(p, "directive name must not be less than one character in length");
        P !== 0;
      ) {
        for (; k(P);) P = p.input.charCodeAt(++p.position);
        if (P === 35) {
          do P = p.input.charCodeAt(++p.position);
          while (P !== 0 && !A(P));
          break;
        }
        if (A(P)) break;
        for (T = p.position; P !== 0 && !S(P);)
          P = p.input.charCodeAt(++p.position);
        w.push(p.input.slice(T, p.position));
      }
      (P !== 0 && ti(p),
        r.call(xn, h)
          ? xn[h](p, h, w)
          : W(p, 'unknown document directive "' + h + '"'));
    }
    if (
      (he(p, !0, -1),
      p.lineIndent === 0 &&
      p.input.charCodeAt(p.position) === 45 &&
      p.input.charCodeAt(p.position + 1) === 45 &&
      p.input.charCodeAt(p.position + 2) === 45
        ? ((p.position += 3), he(p, !0, -1))
        : _ && O(p, "directives end mark is expected"),
      Pt(p, p.lineIndent - 1, c, !1, !0),
      he(p, !0, -1),
      p.checkLineBreaks &&
        m.test(p.input.slice(b, p.position)) &&
        W(p, "non-ASCII line breaks are interpreted as content"),
      p.documents.push(p.result),
      p.position === p.lineStart && at(p))
    ) {
      p.input.charCodeAt(p.position) === 46 &&
        ((p.position += 3), he(p, !0, -1));
      return;
    }
    p.position < p.length - 1 &&
      O(p, "end of the stream or a document separator is expected");
  }
  function ii(p, b) {
    ((p = String(p)),
      (b = b || {}),
      p.length !== 0 &&
        (p.charCodeAt(p.length - 1) !== 10 &&
          p.charCodeAt(p.length - 1) !== 13 &&
          (p += `
`),
        p.charCodeAt(0) === 65279 && (p = p.slice(1))));
    let _ = new re(p, b),
      P = p.indexOf("\0");
    for (
      P !== -1 && ((_.position = P), O(_, "null byte is not allowed in input")),
        _.input += "\0";
      _.input.charCodeAt(_.position) === 32;
    )
      ((_.lineIndent += 1), (_.position += 1));
    for (; _.position < _.length - 1;) so(_);
    return _.documents;
  }
  function co(p, b, _) {
    b !== null &&
      typeof b == "object" &&
      typeof _ > "u" &&
      ((_ = b), (b = null));
    let P = ii(p, _);
    if (typeof b != "function") return P;
    for (let T = 0, h = P.length; T < h; T += 1) b(P[T]);
  }
  function lo(p, b) {
    let _ = ii(p, b);
    if (_.length !== 0) {
      if (_.length === 1) return _[0];
      throw new e("expected a single document in the stream, but found more");
    }
  }
  return ((Xa.loadAll = co), (Xa.load = lo), Xa);
}
var Nl = {},
  yv;
function MC() {
  if (yv) return Nl;
  yv = 1;
  let t = Zi(),
    e = er(),
    n = Ml(),
    i = Object.prototype.toString,
    r = Object.prototype.hasOwnProperty,
    a = 65279,
    o = 9,
    s = 10,
    c = 13,
    l = 32,
    u = 33,
    d = 34,
    f = 35,
    m = 37,
    g = 38,
    v = 39,
    x = 42,
    y = 44,
    A = 45,
    k = 58,
    S = 61,
    I = 62,
    N = 63,
    q = 64,
    z = 91,
    G = 93,
    B = 96,
    $ = 123,
    K = 124,
    ee = 125,
    re = {};
  ((re[0] = "\\0"),
    (re[7] = "\\a"),
    (re[8] = "\\b"),
    (re[9] = "\\t"),
    (re[10] = "\\n"),
    (re[11] = "\\v"),
    (re[12] = "\\f"),
    (re[13] = "\\r"),
    (re[27] = "\\e"),
    (re[34] = '\\"'),
    (re[92] = "\\\\"),
    (re[133] = "\\N"),
    (re[160] = "\\_"),
    (re[8232] = "\\L"),
    (re[8233] = "\\P"));
  let D = [
      "y",
      "Y",
      "yes",
      "Yes",
      "YES",
      "on",
      "On",
      "ON",
      "n",
      "N",
      "no",
      "No",
      "NO",
      "off",
      "Off",
      "OFF",
    ],
    O = /^[-+]?[0-9_]+(?::[0-9_]+)+(?:\.[0-9_]*)?$/;
  function W(h, w) {
    if (w === null) return {};
    let C = {},
      L = Object.keys(w);
    for (let M = 0, j = L.length; M < j; M += 1) {
      let R = L[M],
        F = String(w[R]);
      R.slice(0, 2) === "!!" && (R = "tag:yaml.org,2002:" + R.slice(2));
      let H = h.compiledTypeMap.fallback[R];
      (H && r.call(H.styleAliases, F) && (F = H.styleAliases[F]), (C[R] = F));
    }
    return C;
  }
  function V(h) {
    let w,
      C,
      L = h.toString(16).toUpperCase();
    if (h <= 255) ((w = "x"), (C = 2));
    else if (h <= 65535) ((w = "u"), (C = 4));
    else if (h <= 4294967295) ((w = "U"), (C = 8));
    else
      throw new e(
        "code point within a string may not be greater than 0xFFFFFFFF",
      );
    return "\\" + w + t.repeat("0", C - L.length) + L;
  }
  let ce = 1,
    Ae = 2;
  function It(h) {
    ((this.schema = h.schema || n),
      (this.indent = Math.max(1, h.indent || 2)),
      (this.noArrayIndent = h.noArrayIndent || !1),
      (this.skipInvalid = h.skipInvalid || !1),
      (this.flowLevel = t.isNothing(h.flowLevel) ? -1 : h.flowLevel),
      (this.styleMap = W(this.schema, h.styles || null)),
      (this.sortKeys = h.sortKeys || !1),
      (this.lineWidth = h.lineWidth || 80),
      (this.noRefs = h.noRefs || !1),
      (this.noCompatMode = h.noCompatMode || !1),
      (this.condenseFlow = h.condenseFlow || !1),
      (this.quotingType = h.quotingType === '"' ? Ae : ce),
      (this.forceQuotes = h.forceQuotes || !1),
      (this.replacer = typeof h.replacer == "function" ? h.replacer : null),
      (this.implicitTypes = this.schema.compiledImplicit),
      (this.explicitTypes = this.schema.compiledExplicit),
      (this.tag = null),
      (this.result = ""),
      (this.duplicates = []),
      (this.usedDuplicates = null));
  }
  function Pe(h, w) {
    let C = t.repeat(" ", w),
      L = 0,
      M = "",
      j = h.length;
    for (; L < j;) {
      let R,
        F = h.indexOf(
          `
`,
          L,
        );
      (F === -1
        ? ((R = h.slice(L)), (L = j))
        : ((R = h.slice(L, F + 1)), (L = F + 1)),
        R.length &&
          R !==
            `
` &&
          (M += C),
        (M += R));
    }
    return M;
  }
  function me(h, w) {
    return (
      `
` + t.repeat(" ", h.indent * w)
    );
  }
  function xn(h, w) {
    for (let C = 0, L = h.implicitTypes.length; C < L; C += 1)
      if (h.implicitTypes[C].resolve(w)) return !0;
    return !1;
  }
  function Be(h) {
    return h === l || h === o;
  }
  function Rt(h) {
    return (
      (h >= 32 && h <= 126) ||
      (h >= 161 && h <= 55295 && h !== 8232 && h !== 8233) ||
      (h >= 57344 && h <= 65533 && h !== a) ||
      (h >= 65536 && h <= 1114111)
    );
  }
  function ei(h) {
    return Rt(h) && h !== a && h !== c && h !== s;
  }
  function ht(h, w, C) {
    let L = ei(h),
      M = L && !Be(h);
    return (
      ((C ? L : L && h !== y && h !== z && h !== G && h !== $ && h !== ee) &&
        h !== f &&
        !(w === k && !M)) ||
      (ei(w) && !Be(w) && h === f) ||
      (w === k && M)
    );
  }
  function ti(h) {
    return (
      Rt(h) &&
      h !== a &&
      !Be(h) &&
      h !== A &&
      h !== N &&
      h !== k &&
      h !== y &&
      h !== z &&
      h !== G &&
      h !== $ &&
      h !== ee &&
      h !== f &&
      h !== g &&
      h !== x &&
      h !== u &&
      h !== K &&
      h !== S &&
      h !== I &&
      h !== v &&
      h !== d &&
      h !== m &&
      h !== q &&
      h !== B
    );
  }
  function he(h) {
    return !Be(h) && h !== k;
  }
  function at(h, w) {
    let C = h.charCodeAt(w),
      L;
    return C >= 55296 &&
      C <= 56319 &&
      w + 1 < h.length &&
      ((L = h.charCodeAt(w + 1)), L >= 56320 && L <= 57343)
      ? (C - 55296) * 1024 + L - 56320 + 65536
      : C;
  }
  function bn(h) {
    return /^\n* /.test(h);
  }
  let lr = 1,
    ni = 2,
    ur = 3,
    pr = 4,
    _t = 5;
  function dr(h, w, C, L, M, j, R, F) {
    let H,
      Y = 0,
      X = null,
      J = !1,
      ie = !1,
      Ot = L !== -1,
      ri = -1,
      ai = ti(at(h, 0)) && he(at(h, h.length - 1));
    if (w || R)
      for (H = 0; H < h.length; Y >= 65536 ? (H += 2) : H++) {
        if (((Y = at(h, H)), !Rt(Y))) return _t;
        ((ai = ai && ht(Y, X, F)), (X = Y));
      }
    else {
      for (H = 0; H < h.length; Y >= 65536 ? (H += 2) : H++) {
        if (((Y = at(h, H)), Y === s))
          ((J = !0),
            Ot &&
              ((ie = ie || (H - ri - 1 > L && h[ri + 1] !== " ")), (ri = H)));
        else if (!Rt(Y)) return _t;
        ((ai = ai && ht(Y, X, F)), (X = Y));
      }
      ie = ie || (Ot && H - ri - 1 > L && h[ri + 1] !== " ");
    }
    return !J && !ie
      ? ai && !R && !M(h)
        ? lr
        : j === Ae
          ? _t
          : ni
      : C > 9 && bn(h)
        ? _t
        : R
          ? j === Ae
            ? _t
            : ni
          : ie
            ? pr
            : ur;
  }
  function fr(h, w, C, L, M) {
    h.dump = (function () {
      if (w.length === 0) return h.quotingType === Ae ? '""' : "''";
      if (!h.noCompatMode && (D.indexOf(w) !== -1 || O.test(w)))
        return h.quotingType === Ae ? '"' + w + '"' : "'" + w + "'";
      let j = h.indent * Math.max(1, C),
        R =
          h.lineWidth === -1
            ? -1
            : Math.max(Math.min(h.lineWidth, 40), h.lineWidth - j),
        F = L || (h.flowLevel > -1 && C >= h.flowLevel);
      function H(Y) {
        return xn(h, Y);
      }
      switch (dr(w, F, h.indent, R, H, h.quotingType, h.forceQuotes && !L, M)) {
        case lr:
          return w;
        case ni:
          return "'" + w.replace(/'/g, "''") + "'";
        case ur:
          return "|" + mr(w, h.indent) + hr(Pe(w, j));
        case pr:
          return ">" + mr(w, h.indent) + hr(Pe(oo(w, R), j));
        case _t:
          return '"' + Pt(w) + '"';
        default:
          throw new e("impossible error: invalid scalar style");
      }
    })();
  }
  function mr(h, w) {
    let C = bn(h) ? String(w) : "",
      L =
        h[h.length - 1] ===
        `
`,
      j =
        L &&
        (h[h.length - 2] ===
          `
` ||
          h ===
            `
`)
          ? "+"
          : L
            ? ""
            : "-";
    return (
      C +
      j +
      `
`
    );
  }
  function hr(h) {
    return h[h.length - 1] ===
      `
`
      ? h.slice(0, -1)
      : h;
  }
  function oo(h, w) {
    let C = /(\n+)([^\n]*)/g,
      L = (function () {
        let F = h.indexOf(`
`);
        return (
          (F = F !== -1 ? F : h.length),
          (C.lastIndex = F),
          gr(h.slice(0, F), w)
        );
      })(),
      M =
        h[0] ===
          `
` || h[0] === " ",
      j,
      R;
    for (; (R = C.exec(h));) {
      let F = R[1],
        H = R[2];
      ((j = H[0] === " "),
        (L +=
          F +
          (!M && !j && H !== ""
            ? `
`
            : "") +
          gr(H, w)),
        (M = j));
    }
    return L;
  }
  function gr(h, w) {
    if (h === "" || h[0] === " ") return h;
    let C = / [^ ]/g,
      L,
      M = 0,
      j,
      R = 0,
      F = 0,
      H = "";
    for (; (L = C.exec(h));)
      ((F = L.index),
        F - M > w &&
          ((j = R > M ? R : F),
          (H +=
            `
` + h.slice(M, j)),
          (M = j + 1)),
        (R = F));
    return (
      (H += `
`),
      h.length - M > w && R > M
        ? (H +=
            h.slice(M, R) +
            `
` +
            h.slice(R + 1))
        : (H += h.slice(M)),
      H.slice(1)
    );
  }
  function Pt(h) {
    let w = "",
      C = 0;
    for (let L = 0; L < h.length; C >= 65536 ? (L += 2) : L++) {
      C = at(h, L);
      let M = re[C];
      !M && Rt(C)
        ? ((w += h[L]), C >= 65536 && (w += h[L + 1]))
        : (w += M || V(C));
    }
    return w;
  }
  function so(h, w, C) {
    let L = "",
      M = h.tag;
    for (let j = 0, R = C.length; j < R; j += 1) {
      let F = C[j];
      (h.replacer && (F = h.replacer.call(C, String(j), F)),
        (b(h, w, F, !1, !1) || (typeof F > "u" && b(h, w, null, !1, !1))) &&
          (L !== "" && (L += "," + (h.condenseFlow ? "" : " ")),
          (L += h.dump)));
    }
    ((h.tag = M), (h.dump = "[" + L + "]"));
  }
  function ii(h, w, C, L) {
    let M = "",
      j = h.tag;
    for (let R = 0, F = C.length; R < F; R += 1) {
      let H = C[R];
      (h.replacer && (H = h.replacer.call(C, String(R), H)),
        (b(h, w + 1, H, !0, !0, !1, !0) ||
          (typeof H > "u" && b(h, w + 1, null, !0, !0, !1, !0))) &&
          ((!L || M !== "") && (M += me(h, w)),
          h.dump && s === h.dump.charCodeAt(0) ? (M += "-") : (M += "- "),
          (M += h.dump)));
    }
    ((h.tag = j), (h.dump = M || "[]"));
  }
  function co(h, w, C) {
    let L = "",
      M = h.tag,
      j = Object.keys(C);
    for (let R = 0, F = j.length; R < F; R += 1) {
      let H = "";
      (L !== "" && (H += ", "), h.condenseFlow && (H += '"'));
      let Y = j[R],
        X = C[Y];
      (h.replacer && (X = h.replacer.call(C, Y, X)),
        b(h, w, Y, !1, !1) &&
          (h.dump.length > 1024 && (H += "? "),
          (H +=
            h.dump +
            (h.condenseFlow ? '"' : "") +
            ":" +
            (h.condenseFlow ? "" : " ")),
          b(h, w, X, !1, !1) && ((H += h.dump), (L += H))));
    }
    ((h.tag = M), (h.dump = "{" + L + "}"));
  }
  function lo(h, w, C, L) {
    let M = "",
      j = h.tag,
      R = Object.keys(C);
    if (h.sortKeys === !0) R.sort();
    else if (typeof h.sortKeys == "function") R.sort(h.sortKeys);
    else if (h.sortKeys)
      throw new e("sortKeys must be a boolean or a function");
    for (let F = 0, H = R.length; F < H; F += 1) {
      let Y = "";
      (!L || M !== "") && (Y += me(h, w));
      let X = R[F],
        J = C[X];
      if (
        (h.replacer && (J = h.replacer.call(C, X, J)),
        !b(h, w + 1, X, !0, !0, !0))
      )
        continue;
      let ie =
        (h.tag !== null && h.tag !== "?") || (h.dump && h.dump.length > 1024);
      (ie && (h.dump && s === h.dump.charCodeAt(0) ? (Y += "?") : (Y += "? ")),
        (Y += h.dump),
        ie && (Y += me(h, w)),
        b(h, w + 1, J, !0, ie) &&
          (h.dump && s === h.dump.charCodeAt(0) ? (Y += ":") : (Y += ": "),
          (Y += h.dump),
          (M += Y)));
    }
    ((h.tag = j), (h.dump = M || "{}"));
  }
  function p(h, w, C) {
    let L = C ? h.explicitTypes : h.implicitTypes;
    for (let M = 0, j = L.length; M < j; M += 1) {
      let R = L[M];
      if (
        (R.instanceOf || R.predicate) &&
        (!R.instanceOf ||
          (typeof w == "object" && w instanceof R.instanceOf)) &&
        (!R.predicate || R.predicate(w))
      ) {
        if (
          (C
            ? R.multi && R.representName
              ? (h.tag = R.representName(w))
              : (h.tag = R.tag)
            : (h.tag = "?"),
          R.represent)
        ) {
          let F = h.styleMap[R.tag] || R.defaultStyle,
            H;
          if (i.call(R.represent) === "[object Function]")
            H = R.represent(w, F);
          else if (r.call(R.represent, F)) H = R.represent[F](w, F);
          else
            throw new e(
              "!<" + R.tag + '> tag resolver accepts not "' + F + '" style',
            );
          h.dump = H;
        }
        return !0;
      }
    }
    return !1;
  }
  function b(h, w, C, L, M, j, R) {
    ((h.tag = null), (h.dump = C), p(h, C, !1) || p(h, C, !0));
    let F = i.call(h.dump),
      H = L;
    L && (L = h.flowLevel < 0 || h.flowLevel > w);
    let Y = F === "[object Object]" || F === "[object Array]",
      X,
      J;
    if (
      (Y && ((X = h.duplicates.indexOf(C)), (J = X !== -1)),
      ((h.tag !== null && h.tag !== "?") || J || (h.indent !== 2 && w > 0)) &&
        (M = !1),
      J && h.usedDuplicates[X])
    )
      h.dump = "*ref_" + X;
    else {
      if (
        (Y && J && !h.usedDuplicates[X] && (h.usedDuplicates[X] = !0),
        F === "[object Object]")
      )
        L && Object.keys(h.dump).length !== 0
          ? (lo(h, w, h.dump, M), J && (h.dump = "&ref_" + X + h.dump))
          : (co(h, w, h.dump), J && (h.dump = "&ref_" + X + " " + h.dump));
      else if (F === "[object Array]")
        L && h.dump.length !== 0
          ? (h.noArrayIndent && !R && w > 0
              ? ii(h, w - 1, h.dump, M)
              : ii(h, w, h.dump, M),
            J && (h.dump = "&ref_" + X + h.dump))
          : (so(h, w, h.dump), J && (h.dump = "&ref_" + X + " " + h.dump));
      else if (F === "[object String]") h.tag !== "?" && fr(h, h.dump, w, j, H);
      else {
        if (F === "[object Undefined]") return !1;
        if (h.skipInvalid) return !1;
        throw new e("unacceptable kind of an object to dump " + F);
      }
      if (h.tag !== null && h.tag !== "?") {
        let ie = encodeURI(h.tag[0] === "!" ? h.tag.slice(1) : h.tag).replace(
          /!/g,
          "%21",
        );
        (h.tag[0] === "!"
          ? (ie = "!" + ie)
          : ie.slice(0, 18) === "tag:yaml.org,2002:"
            ? (ie = "!!" + ie.slice(18))
            : (ie = "!<" + ie + ">"),
          (h.dump = ie + " " + h.dump));
      }
    }
    return !0;
  }
  function _(h, w) {
    let C = [],
      L = [];
    P(h, C, L);
    let M = L.length;
    for (let j = 0; j < M; j += 1) w.duplicates.push(C[L[j]]);
    w.usedDuplicates = new Array(M);
  }
  function P(h, w, C) {
    if (h !== null && typeof h == "object") {
      let L = w.indexOf(h);
      if (L !== -1) C.indexOf(L) === -1 && C.push(L);
      else if ((w.push(h), Array.isArray(h)))
        for (let M = 0, j = h.length; M < j; M += 1) P(h[M], w, C);
      else {
        let M = Object.keys(h);
        for (let j = 0, R = M.length; j < R; j += 1) P(h[M[j]], w, C);
      }
    }
  }
  function T(h, w) {
    w = w || {};
    let C = new It(w);
    C.noRefs || _(h, C);
    let L = h;
    return (
      C.replacer && (L = C.replacer.call({ "": L }, "", L)),
      b(C, 0, L, !0, !0)
        ? C.dump +
          `
`
        : ""
    );
  }
  return ((Nl.dump = T), Nl);
}
var wv;
function jC() {
  if (wv) return _e;
  wv = 1;
  let t = NC(),
    e = MC();
  function n(i, r) {
    return function () {
      throw new Error(
        "Function yaml." +
          i +
          " is removed in js-yaml 4. Use yaml." +
          r +
          " instead, which is now safe by default.",
      );
    };
  }
  return (
    (_e.Type = Me()),
    (_e.Schema = Sv()),
    (_e.FAILSAFE_SCHEMA = kv()),
    (_e.JSON_SCHEMA = Pv()),
    (_e.CORE_SCHEMA = Ov()),
    (_e.DEFAULT_SCHEMA = Ml()),
    (_e.load = t.load),
    (_e.loadAll = t.loadAll),
    (_e.dump = e.dump),
    (_e.YAMLException = er()),
    (_e.types = {
      binary: Mv(),
      float: _v(),
      map: Cv(),
      null: Tv(),
      pairs: Fv(),
      set: qv(),
      timestamp: Lv(),
      bool: Iv(),
      int: Rv(),
      merge: Nv(),
      omap: jv(),
      seq: Av(),
      str: Ev(),
    }),
    (_e.safeLoad = n("safeLoad", "load")),
    (_e.safeLoadAll = n("safeLoadAll", "loadAll")),
    (_e.safeDump = n("safeDump", "dump")),
    _e
  );
}
var FC = jC(),
  jl = OC(FC),
  {
    Type: h3,
    Schema: g3,
    FAILSAFE_SCHEMA: v3,
    JSON_SCHEMA: x3,
    CORE_SCHEMA: b3,
    DEFAULT_SCHEMA: y3,
    load: w3,
    loadAll: S3,
    dump: E3,
    YAMLException: A3,
    types: C3,
    safeLoad: k3,
    safeLoadAll: T3,
    safeDump: I3,
  } = jl;
var rr = "YTM-BitChord/1.0 (+https://music.youtube.com)",
  Fl = 5e3,
  tr = new Map();
function ql(t) {
  return t
    .toLowerCase()
    .replace(
      /[^a-z0-9\u00c0-\u024f\u0400-\u04ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g,
      " ",
    )
    .trim();
}
function Ka(t) {
  let e = t.split(" (")[0].split(" [")[0].split(" - ")[0];
  return ql(e);
}
function Qa(t, e) {
  if (t.length === 0) return t;
  let n = [];
  t[0].start > Fl &&
    n.push({
      start: 0,
      dur: t[0].start,
      text: "",
      parts: [],
      instrumental: !0,
    });
  for (let a = 0; a < t.length; a += 1) {
    let o = t[a];
    if ((n.push(o), a + 1 < t.length)) {
      let s = o.start + Math.max(0, o.dur),
        c = t[a + 1].start - s;
      c > Fl &&
        n.push({ start: s, dur: c, text: "", parts: [], instrumental: !0 });
    }
  }
  let i = t[t.length - 1],
    r = i.start + Math.max(0, i.dur);
  return (
    e > 0 &&
      e - r > Fl &&
      n.push({ start: r, dur: e - r, text: "", parts: [], instrumental: !0 }),
    n
  );
}
function Bl(t) {
  return t.some((e) => !e.instrumental && e.parts.some((n) => n.dur > 0))
    ? "word"
    : t.every((e) => e.start === 0)
      ? "unsynced"
      : "line";
}
function Dv(t) {
  let e = t.split(":");
  return e.length === 1
    ? Math.round((Number(e[0]) || 0) * 1e3)
    : e.length === 2
      ? Math.round(
          Math.trunc(Number(e[0]) || 0) * 6e4 + (Number(e[1]) || 0) * 1e3,
        )
      : e.length === 3
        ? Math.round(
            Math.trunc(Number(e[0]) || 0) * 36e5 +
              Math.trunc(Number(e[1]) || 0) * 6e4 +
              (Number(e[2]) || 0) * 1e3,
          )
        : 0;
}
var qC =
  /^(written\s*by|lyrics\s*by|composed\s*by|produced\s*by|arranged\s*by|mixing|mastering|producer|作[词詞曲]|编曲|製作人|混音)\s*[:：]/i;
function Uv(t, e = 0) {
  let n = [],
    i = [],
    r = 0;
  for (let o of t.split(`
`)) {
    let s = o.trim();
    if (!s) continue;
    let c = s.match(/^\[([a-zA-Z_#]+):([^\]]*)\]$/);
    if (c) {
      let N = c[1].toLowerCase(),
        q = c[2].trim();
      N === "offset"
        ? (r = Number(q) || 0)
        : (N === "au" || N === "lr") &&
          q &&
          i.push(
            ...q
              .split(/[/、，,]/)
              .map((z) => z.trim())
              .filter(Boolean),
          );
      continue;
    }
    let l = /\[(\d+:\d+(?:\.\d+)?)\]/g,
      u = [],
      d;
    for (; (d = l.exec(s)) !== null;) u.push(Dv(d[1]));
    if (u.length === 0) continue;
    let f = Math.min(...u),
      m = Math.max(...u),
      g = s.replace(l, "").trim(),
      v = g,
      x = null,
      y = g.lastIndexOf("[bg:");
    y !== -1 &&
      g.endsWith("]") &&
      ((v = g.slice(0, y).trim()), (x = g.slice(y + 4, -1).trim()));
    let A = v.replace(/<\d+:\d+(?:\.\d+)?>/g, "").trim();
    if (qC.test(A)) {
      let N = A.search(/[:：]/);
      if (N !== -1) {
        let q = A.slice(N + 1).trim();
        /^(written|lyrics|composed|作[词詞曲])/i.test(A) &&
          i.push(
            ...q
              .split(/[/、，,]/)
              .map((z) => z.trim())
              .filter(Boolean),
          );
      }
      continue;
    }
    let k = [],
      S = "",
      I = (N, q) => {
        let z = N.split(/<(\d+:\d+(?:\.\d+)?)>/g),
          G = null;
        for (let B = 0; B < z.length; B += 1)
          if (B % 2 === 0) {
            let $ = z[B];
            if (!$) continue;
            ((S += $), k.length > 0 && (k[k.length - 1].text += $));
          } else {
            let $ = Dv(z[B]);
            (G !== null &&
              k.length > 0 &&
              (k[k.length - 1].dur = Math.max(0, $ - G)),
              k.push({ start: $, dur: 0, text: "", bg: q }),
              (G = $));
          }
      };
    (I(v, !1),
      x && I(x, !0),
      n.push({ start: f, dur: m - f, text: (S || A).trim(), parts: k }));
  }
  for (let o = 0; o < n.length; o += 1) {
    let s = n[o],
      c = o + 1 < n.length ? n[o + 1].start : e;
    if (
      (s.dur === 0 && c > s.start && (s.dur = c - s.start), s.parts.length > 0)
    ) {
      let l = s.parts[s.parts.length - 1];
      l.dur === 0 && c > l.start && (l.dur = c - l.start);
    }
  }
  if (r !== 0) {
    let o = Math.round(r * 1e3);
    for (let s of n) {
      s.start = Math.max(0, s.start - o);
      for (let c of s.parts) c.start = Math.max(0, c.start - o);
    }
  }
  let a = n.filter((o) => o.text.length > 0);
  return { lines: Qa(a, e), songwriters: Array.from(new Set(i)) };
}
function nr(t) {
  if (!t) return 0;
  let e = t.trim();
  if (!e) return 0;
  if (e.endsWith("ms")) return Math.round(Number(e.slice(0, -2)) || 0);
  if (e.endsWith("h")) return Math.round((Number(e.slice(0, -1)) || 0) * 36e5);
  if (e.endsWith("m")) return Math.round((Number(e.slice(0, -1)) || 0) * 6e4);
  if (e.endsWith("s")) return Math.round((Number(e.slice(0, -1)) || 0) * 1e3);
  let n = e.split(":").map((i) => Number(i) || 0);
  return n.length === 1
    ? Math.round(n[0] * 1e3)
    : n.length === 2
      ? Math.round(Math.trunc(n[0]) * 6e4 + n[1] * 1e3)
      : n.length === 3
        ? Math.round(
            Math.trunc(n[0]) * 36e5 + Math.trunc(n[1]) * 6e4 + n[2] * 1e3,
          )
        : 0;
}
var DC = new Kn({
  preserveOrder: !0,
  ignoreAttributes: !1,
  attributeNamePrefix: "@_",
  trimValues: !1,
  parseTagValue: !1,
});
function Dl(t) {
  let e = "";
  for (let n of t || [])
    "#text" in n ? (e += String(n["#text"])) : "span" in n && (e += Dl(n.span));
  return e;
}
function ir(t, e) {
  let n = [];
  for (let i of t || [])
    if (!(!i || typeof i != "object")) {
      e in i && n.push(i);
      for (let [r, a] of Object.entries(i))
        r !== ":@" && r !== "#text" && Array.isArray(a) && n.push(...ir(a, e));
    }
  return n;
}
function $v(t, e = 0) {
  let n = [];
  try {
    n = DC.parse(t);
  } catch {
    return { lines: [], wordSynced: !1, language: null, songwriters: [] };
  }
  let r = ir(n, "tt")[0]?.[":@"] || {},
    a = r["@_xml:lang"] || null,
    o = String(r["@_lrc:timing"] || r["@_itunes:timing"] || ""),
    s = ir(n, "body")[0],
    c = nr(s?.[":@"]?.["@_dur"]) || e,
    l = ir(n, "songwriter")
      .map((g) => Dl(g.songwriter).trim())
      .filter(Boolean),
    u = [],
    d = !1,
    f = ir(n, "p");
  for (let g of f) {
    let v = g[":@"] || {},
      x = nr(v["@_begin"]),
      y = nr(v["@_end"]),
      A = Math.max(0, y - x),
      k = v["@_ttm:agent"] || null,
      S = [],
      I = "",
      N = (z, G) => {
        for (let B of z || [])
          if ("#text" in B) {
            let $ = String(B["#text"]);
            if (!$) continue;
            I += $;
            let K =
              S.length > 0 ? S[S.length - 1].start + S[S.length - 1].dur : x;
            S.push({ start: K, dur: 0, text: $, bg: G });
          } else if ("span" in B) {
            let $ = B[":@"] || {},
              K = $["@_ttm:role"] || $["@_role"] || "";
            if (K === "x-bg") {
              N(B.span, !0);
              continue;
            }
            if (K === "x-translation" || K === "x-roman") continue;
            let ee = Dl(B.span);
            if (!ee) continue;
            let re = nr($["@_begin"]),
              D = nr($["@_end"]);
            ((I += ee),
              (re > 0 || D > 0) && (d = !0),
              S.push({
                start: re || x,
                dur: Math.max(0, D - re),
                text: ee,
                bg: G,
              }));
          }
      };
    N(g.p, !1);
    let q = I.trim();
    q && u.push({ start: x, dur: A, text: q, parts: d ? S : [], agent: k });
  }
  for (let g = 0; g < u.length; g += 1)
    if (u[g].dur === 0) {
      let v = g + 1 < u.length ? u[g + 1].start : c;
      v > u[g].start && (u[g].dur = v - u[g].start);
    }
  let m = o === "Word" || o === "Syllable" ? !0 : o === "Line" ? !1 : d;
  return {
    lines: Qa(u, c),
    wordSynced: m,
    language: a,
    songwriters: Array.from(new Set(l)),
  };
}
function BC(t, e) {
  try {
    let n = jl.load(t);
    if (!n || !Array.isArray(n.lines)) return null;
    let i = [];
    for (let o = 0; o < n.lines.length; o += 1) {
      let s = n.lines[o],
        c = String(s?.text ?? "").trim();
      if (!c) continue;
      let l = Math.round(Number(s.start_ms || 0)),
        u =
          o + 1 < n.lines.length
            ? Math.round(Number(n.lines[o + 1].start_ms || 0))
            : e,
        d = Math.round(Number(s.end_ms || 0)) || u || l + 2500,
        f = Math.max(200, d - l),
        m = [];
      if (Array.isArray(s.words) && s.words.length > 0)
        for (let g = 0; g < s.words.length; g += 1) {
          let v = s.words[g],
            x = String(v?.text ?? "");
          if (!x) continue;
          let y = Math.round(Number(v.start_ms ?? l)),
            A =
              g + 1 < s.words.length
                ? Math.round(Number(s.words[g + 1].start_ms ?? d))
                : d,
            k = Math.round(Number(v.end_ms || 0)) || A;
          m.push({ start: y, dur: Math.max(80, k - y), text: x });
        }
      i.push({ start: l, dur: f, text: c, parts: m });
    }
    if (i.length === 0) return null;
    let r = Number(n?.metadata?.duration_ms || 0) || e,
      a = Qa(i, r);
    return {
      provider: "LRCLib WordSync",
      providerKey: "lrclib-word",
      sync: Bl(a),
      language: n?.metadata?.language ?? null,
      songwriters: [],
      lines: a,
    };
  } catch {
    return null;
  }
}
async function UC(t) {
  try {
    let e = t.artist ? `${t.song} ${t.artist}` : t.song,
      n = `https://lrc.red/search.json?q=${encodeURIComponent(e)}`,
      i = await fetch(n, {
        headers: { "User-Agent": rr },
        signal: AbortSignal.timeout(7e3),
      });
    if (!i.ok) return [];
    let r = await i.json(),
      a = Array.isArray(r?.hits) ? r.hits : [],
      o = Ka(t.song),
      s = ql(t.artist),
      c = null;
    for (let g of a) {
      let v = Ka(String(g.title || "")),
        x = ql(String(g.artist || "")),
        y = o && (v === o || v.includes(o) || o.includes(v)),
        A = !s || x === s || x.includes(s) || s.includes(x);
      if (!y || !A) continue;
      let k =
        t.durationSec && g.duration
          ? Math.abs(t.durationSec - Number(g.duration))
          : 0;
      if (k > 22) continue;
      let S = (v === o ? 100 : 60) + (22 - k);
      (!c || S > c.score) && (c = { score: S, hit: g });
    }
    let l = c?.hit?.isrc;
    if (!l || !/^[A-Za-z0-9]+$/.test(l)) return [];
    let u = await fetch(`https://lrc.red/s/${l}.ttml`, {
      headers: { "User-Agent": rr },
      signal: AbortSignal.timeout(7e3),
    });
    if (!u.ok) return [];
    let d = await u.text(),
      f = $v(d, (t.durationSec || 0) * 1e3);
    if (f.lines.length === 0) return [];
    let m = d.includes('lrc:timing="Syllable"')
      ? "syllable"
      : f.wordSynced
        ? "word"
        : "line";
    return [
      {
        provider: "lrc.red",
        providerKey: m === "line" ? "lrcred-synced" : "lrcred-richsynced",
        sync: m,
        language: f.language,
        songwriters: f.songwriters,
        lines: f.lines,
      },
    ];
  } catch {
    return [];
  }
}
async function $C(t) {
  try {
    let e = new URLSearchParams({
      track_name: Ka(t.song) || t.song,
      artist_name: t.artist,
    });
    (t.album && e.set("album_name", t.album),
      t.durationSec &&
        t.durationSec > 0 &&
        e.set("duration", String(Math.round(t.durationSec))));
    let n = null,
      i = await fetch(`https://lrclib.net/api/get?${e.toString()}`, {
        headers: { "User-Agent": rr },
        signal: AbortSignal.timeout(7e3),
      });
    if (i.ok) n = await i.json();
    else {
      let o = new URLSearchParams({
          q: `${Ka(t.song) || t.song} ${t.artist}`.trim(),
        }),
        s = await fetch(`https://lrclib.net/api/search?${o.toString()}`, {
          headers: { "User-Agent": rr },
          signal: AbortSignal.timeout(7e3),
        });
      if (s.ok) {
        let c = await s.json();
        Array.isArray(c) &&
          c.length > 0 &&
          (n =
            c.find((l) => {
              let u = Number(l.duration || 0);
              return !t.durationSec || Math.abs(u - t.durationSec) < 20;
            }) || c[0]);
      }
    }
    if (!n || n.instrumental) return [];
    let r = [],
      a = Math.round(Number(n.duration || t.durationSec || 0) * 1e3);
    if (typeof n.lyricsfile == "string" && n.lyricsfile.trim()) {
      let o = BC(n.lyricsfile, a);
      o && o.lines.length > 0 && r.push(o);
    }
    if (typeof n.syncedLyrics == "string" && n.syncedLyrics.trim()) {
      let o = Uv(n.syncedLyrics, a);
      o.lines.length > 0 &&
        r.push({
          provider: "LRCLib",
          providerKey: "lrclib-synced",
          sync: Bl(o.lines),
          language: null,
          songwriters: o.songwriters,
          lines: o.lines,
        });
    }
    if (typeof n.plainLyrics == "string" && n.plainLyrics.trim()) {
      let o = n.plainLyrics
        .split(
          `
`,
        )
        .map((s) => ({ start: 0, dur: 0, text: s.trim(), parts: [] }))
        .filter((s) => s.text.length > 0);
      o.length > 0 &&
        r.push({
          provider: "LRCLib Plain",
          providerKey: "lrclib-plain",
          sync: "unsynced",
          language: null,
          songwriters: [],
          lines: o,
        });
    }
    return r;
  } catch {
    return [];
  }
}
async function HC(t) {
  try {
    let e = new URLSearchParams({
      v: t.videoId,
      song: t.song,
      artist: t.artist,
      duration: String(Math.round(t.durationSec || 0)),
    });
    t.album && e.set("album", t.album);
    let n = await fetch(
      `https://unison.betterlyrics.org/lyrics?${e.toString()}`,
      { headers: { "User-Agent": rr }, signal: AbortSignal.timeout(6e3) },
    );
    if (!n.ok) return [];
    let i = (await n.json())?.data;
    if (!i?.format || !i?.lyrics) return [];
    let r = (t.durationSec || 0) * 1e3;
    if (i.format === "ttml") {
      let o = $v(String(i.lyrics), r);
      return o.lines.length === 0
        ? []
        : [
            {
              provider: "Unison",
              providerKey: o.wordSynced ? "unison-richsynced" : "unison-synced",
              sync: o.wordSynced ? "syllable" : "line",
              language: o.language,
              songwriters: o.songwriters,
              lines: o.lines,
            },
          ];
    }
    if (i.format === "lrc") {
      let o = Uv(String(i.lyrics), r);
      return o.lines.length === 0
        ? []
        : [
            {
              provider: "Unison",
              providerKey:
                i.syncType === "richsync"
                  ? "unison-wordsynced"
                  : "unison-synced",
              sync: Bl(o.lines),
              language: i.language ?? null,
              songwriters: o.songwriters,
              lines: o.lines,
            },
          ];
    }
    let a = String(i.lyrics)
      .split(
        `
`,
      )
      .map((o) => ({ start: 0, dur: 0, text: o.trim(), parts: [] }))
      .filter((o) => o.text.length > 0);
    return a.length === 0
      ? []
      : [
          {
            provider: "Unison Plain",
            providerKey: "unison-plain",
            sync: "unsynced",
            language: null,
            songwriters: [],
            lines: a,
          },
        ];
  } catch {
    return [];
  }
}
async function zC(t) {
  try {
    let n = (await se("next", { videoId: t, isAudioOnly: !0 }))?.contents
        ?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer
        ?.watchNextTabbedResultsRenderer?.tabs,
      r = (
        Array.isArray(n)
          ? n.find((s) =>
              String(
                s?.tabRenderer?.endpoint?.browseEndpoint?.browseId || "",
              ).startsWith("MPLYt"),
            )
          : null
      )?.tabRenderer?.endpoint?.browseEndpoint?.browseId;
    if (!r) return [];
    let o = (await se("browse", { browseId: r }))?.contents?.sectionListRenderer
      ?.contents;
    if (!Array.isArray(o)) return [];
    for (let s of o) {
      let c = s?.musicTimedLyricsRenderer?.timedLyricsData;
      if (Array.isArray(c) && c.length > 0) {
        let u = c
          .filter((d) => d?.lyricLine)
          .map((d) => {
            let f = Number(d?.cueRange?.startTimeMilliseconds || 0),
              m = Number(d?.cueRange?.endTimeMilliseconds || 0);
            return {
              start: f,
              dur: Math.max(300, m - f),
              text: String(d.lyricLine).trim(),
              parts: [],
            };
          });
        if (u.length > 0)
          return [
            {
              provider: "YouTube Music",
              providerKey: "ytm-synced",
              sync: "line",
              language: null,
              songwriters: [],
              lines: Qa(u, 0),
            },
          ];
      }
      let l = s?.musicDescriptionShelfRenderer?.description?.runs;
      if (Array.isArray(l)) {
        let d = l
          .map((f) => f?.text ?? "")
          .join("")
          .split(
            `
`,
          )
          .map((f) => ({ start: 0, dur: 0, text: f.trim(), parts: [] }))
          .filter((f) => f.text.length > 0);
        if (d.length > 0)
          return [
            {
              provider: "YouTube Music Plain",
              providerKey: "ytm-plain",
              sync: "unsynced",
              language: null,
              songwriters: [],
              lines: d,
            },
          ];
      }
    }
    return [];
  } catch {
    return [];
  }
}
var Bv = { syllable: 0, word: 1, line: 2, unsynced: 3 };
async function Hv(t) {
  let e = tr.get(t.videoId);
  if (e && Date.now() - e.at < 1800 * 1e3) return e.sources;
  let [n, i, r, a] = await Promise.all([UC(t), $C(t), HC(t), zC(t.videoId)]),
    o = [...r, ...n, ...i, ...a];
  if (
    (o.sort((s, c) => Bv[s.sync] - Bv[c.sync]),
    tr.set(t.videoId, { at: Date.now(), sources: o }),
    tr.size > 40)
  ) {
    let s = tr.keys().next().value;
    s && tr.delete(s);
  }
  return o;
}
function Ct(t) {
  let e = String(t || "").trim();
  if (!e) return "";
  let n = e.match(/\/(?:brandaccounts|b)\/(\d{10,30})\b/i);
  if (n?.[1]) return n[1];
  let i = e.match(/[?&](?:pageId|pageid)=(\d{10,30})\b/);
  return i?.[1] ? i[1] : e;
}
function GC(t) {
  let e = t.replace(/\^\r?\n/g, " "),
    n = "";
  for (let i = 0; i < e.length; i += 1)
    e[i] === "^" && i + 1 < e.length
      ? ((n += e[i + 1]), (i += 1))
      : (n += e[i]);
  return n;
}
function VC(t) {
  let e = "";
  for (let n = 0; n < t.length; n += 1) {
    let i = t[n];
    if (i !== "\\" || n + 1 >= t.length) {
      e += i;
      continue;
    }
    let r = t[n + 1];
    switch (((n += 1), r)) {
      case "n":
        e += `
`;
        break;
      case "r":
        e += "\r";
        break;
      case "t":
        e += "	";
        break;
      case "\\":
        e += "\\";
        break;
      case "'":
        e += "'";
        break;
      case '"':
        e += '"';
        break;
      case "x": {
        let a = t.slice(n + 1, n + 3);
        /^[0-9a-fA-F]{2}$/.test(a)
          ? ((e += String.fromCharCode(Number.parseInt(a, 16))), (n += 2))
          : (e += "\\x");
        break;
      }
      case "u": {
        let a = t.slice(n + 1, n + 5);
        /^[0-9a-fA-F]{4}$/.test(a)
          ? ((e += String.fromCharCode(Number.parseInt(a, 16))), (n += 4))
          : (e += "\\u");
        break;
      }
      default:
        e += r;
        break;
    }
  }
  return e;
}
function WC(t) {
  let e = [],
    n = "",
    i = !1,
    r = 0;
  for (; r < t.length;) {
    let a = t[r];
    if (/\s/.test(a)) {
      (i && (e.push(n), (n = ""), (i = !1)), (r += 1));
      continue;
    }
    if (a === "$" && t[r + 1] === "'") {
      ((i = !0), (r += 2));
      let o = "";
      for (; r < t.length;) {
        if (t[r] === "\\" && r + 1 < t.length) {
          ((o += t[r] + t[r + 1]), (r += 2));
          continue;
        }
        if (t[r] === "'") {
          r += 1;
          break;
        }
        ((o += t[r]), (r += 1));
      }
      n += VC(o);
      continue;
    }
    if (a === "'") {
      for (i = !0, r += 1; r < t.length && t[r] !== "'";)
        ((n += t[r]), (r += 1));
      t[r] === "'" && (r += 1);
      continue;
    }
    if (a === '"') {
      for (i = !0, r += 1; r < t.length && t[r] !== '"';) {
        if (t[r] === "\\" && r + 1 < t.length) {
          let o = t[r + 1];
          if (
            o === '"' ||
            o === "\\" ||
            o === "$" ||
            o === "`" ||
            o ===
              `
`
          ) {
            (o !==
              `
` && (n += o),
              (r += 2));
            continue;
          }
        }
        ((n += t[r]), (r += 1));
      }
      t[r] === '"' && (r += 1);
      continue;
    }
    if (a === "\\" && r + 1 < t.length) {
      if (
        t[r + 1] ===
        `
`
      ) {
        r += 2;
        continue;
      }
      if (
        t[r + 1] === "\r" &&
        t[r + 2] ===
          `
`
      ) {
        r += 3;
        continue;
      }
      ((i = !0), (n += t[r + 1]), (r += 2));
      continue;
    }
    ((i = !0), (n += a), (r += 1));
  }
  return (i && e.push(n), e);
}
function zv(t) {
  return /(?:^|;\s*)(?:__Secure-[13]PAPISID|SAPISID)=/i.test(t);
}
function Ja(t, e) {
  let n = String(e || "").trim();
  return n && (!t || (!zv(t) && zv(n))) ? n : t;
}
function ar(t) {
  let e = String(t || "").trim();
  if (!e) return "";
  if (e.startsWith("{"))
    try {
      let i = JSON.parse(e),
        r =
          i?.context?.user?.onBehalfOfUser ??
          i?.delegatedSessionId ??
          i?.pageId;
      if (typeof r == "string" && /^\d{10,30}$/.test(r.trim())) return Ct(r);
    } catch {}
  let n = e.match(
    /(?:"|\\")(?:onBehalfOfUser|delegatedSessionId)(?:"|\\")\s*:\s*(?:"|\\")(\d{10,30})(?:"|\\")/,
  );
  return n?.[1] ? Ct(n[1]) : "";
}
function Gv(t, e) {
  if (t === '"')
    try {
      return JSON.parse(`"${e}"`);
    } catch {
      return e.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
  return e.replace(/\\'/g, "'").replace(/\\\\/g, "\\");
}
function or(t) {
  let e = String(t || "").trim();
  if (!e) return { cookie: "", pageId: "", authUser: "" };
  if (e.startsWith("[") || e.startsWith("{"))
    try {
      let r = JSON.parse(e),
        a = Array.isArray(r) ? r : Array.isArray(r?.cookies) ? r.cookies : null;
      if (a) {
        let o = [];
        for (let s of a)
          s &&
            typeof s.name == "string" &&
            typeof s.value == "string" &&
            o.push(`${s.name}=${s.value}`);
        if (o.length > 0)
          return { cookie: o.join("; "), pageId: "", authUser: "" };
      }
    } catch {}
  if (/^\s*curl(?:\.exe)?\b/i.test(e)) {
    let r = /^curl(?:\.exe)?\s+(?:-[a-zA-Z-]+\s+)*'/i.test(e),
      o =
        /\^\r?\n/.test(e) || (!r && (/\^["{}&%<>|]/.test(e) || /\^\^/.test(e)))
          ? GC(e)
          : e.replace(/\\\r?\n/g, " "),
      s = WC(o),
      c = "",
      l = "",
      u = "",
      d = "",
      f = "",
      m = "",
      g = (v) => {
        let x = v.indexOf(":");
        if (x === -1) return;
        let y = v.slice(0, x).trim().toLowerCase(),
          A = v.slice(x + 1).trim();
        A &&
          (y === "cookie"
            ? (c = Ja(c, A))
            : y === "x-goog-pageid" && !l
              ? (l = Ct(A))
              : y === "x-goog-authuser" && !f && (f = A));
      };
    for (let v = 1; v < s.length; v += 1) {
      let x = s[v],
        y = s[v + 1];
      if ((x === "-b" || x === "--cookie") && y !== void 0)
        ((c = Ja(c, y)), (v += 1));
      else if (x.startsWith("--cookie=")) c = Ja(c, x.slice(9));
      else if (x.startsWith("-b") && x.length > 2) c = Ja(c, x.slice(2));
      else if ((x === "-H" || x === "--header") && y !== void 0)
        (g(y), (v += 1));
      else if (x.startsWith("--header=")) g(x.slice(9));
      else if (x.startsWith("-H") && x.length > 2) g(x.slice(2));
      else if (
        (x === "--data-raw" ||
          x === "--data" ||
          x === "--data-binary" ||
          x === "-d") &&
        y !== void 0
      )
        (u || (u = ar(y)), (v += 1));
      else if (/^--data(?:-(?:raw|binary|ascii|urlencode))?=/.test(x)) {
        let A = x.indexOf("=");
        !u && A !== -1 && (u = ar(x.slice(A + 1)));
      } else if (/^https?:\/\//i.test(x)) {
        let A = [x],
          k = x;
        for (let S = 0; S < 2; S += 1)
          try {
            let I = decodeURIComponent(k);
            if (I === k) break;
            (A.push(I), (k = I));
          } catch {
            break;
          }
        for (let S of A) {
          if (!d) {
            let I =
              S.match(
                /[?&#/](?:pageId|pageid|delegated_session_id)=(\d{10,30})\b/i,
              ) || S.match(/\/(?:brandaccounts|b)\/(\d{10,30})\b/i);
            I?.[1] && (d = I[1]);
          }
          if (!m) {
            let I = S.match(/[?&#](?:authuser|u)=(\d+)\b/i);
            I?.[1] && (m = I[1]);
          }
        }
      }
    }
    if (c) return { cookie: c, pageId: l || u || d, authUser: f || m };
  }
  if (/^\s*fetch\s*\(/i.test(e)) {
    let r = (l) => {
        let u = new RegExp(
            `(["'])${l}\\1\\s*:\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|'((?:[^'\\\\]|\\\\.)*)')`,
            "i",
          ),
          d = e.match(u);
        return d
          ? d[2] !== void 0
            ? Gv('"', d[2]).trim()
            : d[3] !== void 0
              ? Gv("'", d[3]).trim()
              : ""
          : "";
      },
      a = r("cookie"),
      o = r("x-goog-pageid"),
      s = o ? Ct(o) : ar(e),
      c = r("x-goog-authuser");
    if (a) return { cookie: a, pageId: s, authUser: c };
  }
  if (/System\.Net\.Cookie/i.test(e) || /\$session\s*=\s*New-Object/i.test(e)) {
    let r = [],
      a = /System\.Net\.Cookie\(\s*(["'])([^"']+)\1\s*,\s*(["'])([\s\S]*?)\3/gi;
    for (let o of e.matchAll(a)) r.push(`${o[2]}=${o[4]}`);
    if (r.length > 0) {
      let o = e.match(/(["'])x-goog-pageid\1\s*=\s*(["'])([\s\S]*?)\2/i),
        s = e.match(/(["'])x-goog-authuser\1\s*=\s*(["'])([\s\S]*?)\2/i);
      return {
        cookie: r.join("; "),
        pageId: o ? Ct(o[3]) : ar(e),
        authUser: s ? s[3].trim() : "",
      };
    }
  }
  let n = e.split(/\r?\n/).map((r) => r.trim()),
    i = n.find((r) => /^cookie:\s*/i.test(r));
  if (i) {
    let r = n.find((o) => /^x-goog-pageid:\s*/i.test(o)),
      a = n.find((o) => /^x-goog-authuser:\s*/i.test(o));
    return {
      cookie: i.replace(/^cookie:\s*/i, "").trim(),
      pageId: r ? Ct(r.replace(/^x-goog-pageid:\s*/i, "")) : ar(e),
      authUser: a ? a.replace(/^x-goog-authuser:\s*/i, "").trim() : "",
    };
  }
  return {
    cookie: e
      .replace(/^cookie:\s*/i, "")
      .replace(/[\r\n]+/g, " ")
      .trim(),
    pageId: "",
    authUser: "",
  };
}
function Vv(t) {
  return or(t).cookie;
}
var Ul = {};
function YC() {
  try {
    if (typeof __dirname == "string") return __dirname;
    if (typeof Ul < "u" && Ul.url)
      return te.default.dirname((0, Jv.fileURLToPath)(Ul.url));
  } catch {}
  return process.cwd();
}
var Zv = YC(),
  Ve = typeof rt.isSea == "function" && rt.isSea(),
  isDesktopMode = Ve || process.env.YTM_DESKTOP === "1",
  ae = (0, ro.default)(),
  Wv = Number(
    process.env.PORT || (process.env.SERVE_STATIC || isDesktopMode ? 5173 : 3001),
  );
ae.use(ro.default.json({ limit: "2mb" }));
ae.use((t, _e, n) => reqLocaleAls.run(resolveReqLocale(t), n));
function Tt() {
  if (process.platform === "win32") {
    let t =
      process.env.LOCALAPPDATA ||
      te.default.join(cr.default.homedir(), "AppData", "Local");
    return te.default.join(t, "YT-Music-BitChord");
  }
  return process.platform === "darwin"
    ? te.default.join(
        cr.default.homedir(),
        "Library",
        "Application Support",
        "YT-Music-BitChord",
      )
    : te.default.join(cr.default.homedir(), ".ytm-bitchord");
}
var Qn = new Map(),
  Ht = new Map();
function Zn(t) {
  let e = t.trim();
  return e ? eo.default.createHash("sha256").update(e).digest("hex") : "";
}
function zl(t, e, n) {
  let i = Zn(t);
  if (i) {
    if (n && n.length > 0) {
      if (Qn.size >= 8) {
        let r = Qn.keys().next().value;
        r && Qn.delete(r);
      }
      Qn.set(i, n);
    }
    if (e?.signedIn && e.profiles.length > 0) {
      let r = Ht.get(i) || [],
        a = new Map();
      for (let o of [...r, ...e.profiles]) {
        let s = o.pageId
          ? `page:${o.pageId}`
          : `primary:${o.authUser || "0"}:${o.name.toLowerCase()}`;
        a.set(s, { ...o, isSelected: !1 });
      }
      if (Ht.size >= 8) {
        let o = Ht.keys().next().value;
        o && Ht.delete(o);
      }
      Ht.set(i, [...a.values()]);
    }
  }
}
function ex(t, e = !0) {
  if (!t) return {};
  let n = Zn(t);
  if (!n) return {};
  let i = Qn.get(n),
    r = e ? Ht.get(n) : void 0;
  if (e && !r) {
    let a = ao();
    a?.cookieHash === n &&
      Array.isArray(a.cachedProfiles) &&
      a.cachedProfiles.length > 0 &&
      ((r = a.cachedProfiles), Ht.set(n, r));
  }
  return {
    ...(i ? { seedPayloads: i } : {}),
    ...(r ? { knownProfiles: r } : {}),
  };
}
function Gl() {
  return te.default.join(Tt(), "session.json");
}
function ao() {
  try {
    let t = Gl();
    if (!ne.default.existsSync(t)) return null;
    let e = JSON.parse(ne.default.readFileSync(t, "utf8"));
    if (!e || typeof e.cookie != "string" || !e.cookie.trim()) return null;
    let n = e.cookie.trim();
    return {
      cookie: n,
      cookieHash: typeof e.cookieHash == "string" ? e.cookieHash : Zn(n),
      pageId: typeof e.pageId == "string" ? e.pageId.trim() : "",
      authUser: typeof e.authUser == "string" ? e.authUser.trim() : "0",
      profileId: typeof e.profileId == "string" ? e.profileId.trim() : "",
      cachedProfiles: Array.isArray(e.cachedProfiles)
        ? e.cachedProfiles
        : void 0,
      updatedAt: Number(e.updatedAt || Date.now()),
    };
  } catch {
    return null;
  }
}
function tx(t) {
  try {
    let e = Tt();
    ne.default.mkdirSync(e, { recursive: !0 });
    let n = Gl(),
      i = { ...t, cookieHash: t.cookieHash || Zn(t.cookie) };
    ne.default.writeFileSync(n, JSON.stringify(i, null, 2), { mode: 384 });
  } catch {}
}
function XC() {
  (Qn.clear(), Ht.clear());
  try {
    let t = Gl();
    ne.default.existsSync(t) && ne.default.unlinkSync(t);
  } catch {}
}
function Re(t) {
  let e = t.header("x-ytm-cookie"),
    n = t.header("x-ytm-page-id")?.trim(),
    i = t.header("x-ytm-authuser")?.trim();
  if (e !== void 0) {
    let a = or(e);
    return a.cookie
      ? {
          cookie: a.cookie,
          pageId: n || a.pageId || void 0,
          authUser: i || a.authUser || void 0,
        }
      : {};
  }
  let r = ao();
  return r?.cookie
    ? {
        cookie: r.cookie,
        pageId: n || r.pageId || void 0,
        authUser: i || r.authUser || void 0,
      }
    : {};
}
var KC = [
  "lh3.googleusercontent.com",
  "yt3.googleusercontent.com",
  "yt3.ggpht.com",
  "i.ytimg.com",
  "i9.ytimg.com",
  "www.gstatic.com",
  "gstatic.com",
  "lrc.red",
  "music.youtube.com",
  "mzstatic.com",
];
function QC(t) {
  try {
    let e = new URL(t);
    return e.protocol !== "https:"
      ? null
      : KC.some((n) => e.hostname === n || e.hostname.endsWith(`.${n}`))
        ? e
        : null;
  } catch {
    return null;
  }
}
ae.get("/api/health", (t, e) => {
  e.json({ ok: !0, buildId: Et, pid: process.pid });
});
ae.get("/api/art", async (t, e) => {
  let n = String(t.query.url || ""),
    i = QC(n);
  if (!i) {
    e.status(400).send("URL de pochette invalide");
    return;
  }
  try {
    let r = await fetch(i.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Referer: "https://music.youtube.com/",
      },
      signal: AbortSignal.timeout(1e4),
    });
    if (!r.ok) {
      e.status(r.status).send("Erreur du serveur de pochettes");
      return;
    }
    let a = r.headers.get("content-type") || "image/jpeg",
      o = Buffer.from(await r.arrayBuffer());
    (e.setHeader("Content-Type", a),
      e.setHeader("Access-Control-Allow-Origin", "*"),
      e.setHeader("Cache-Control", "public, max-age=86400"),
      e.send(o));
  } catch (r) {
    e.status(502).send(r?.message || "Impossible de charger la pochette");
  }
});
ae.get("/api/home", async (t, e) => {
  try {
    let n = t.query.continuation ? String(t.query.continuation) : void 0,
      i = t.query.params ? String(t.query.params) : void 0,
      r = Re(t),
      a = n ? await s0(n, r) : await o0(i, r);
    e.json(a);
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de charger l\u2019accueil",
    });
  }
});
ae.get("/api/explore", async (t, e) => {
  try {
    let n = await $c(Re(t));
    e.json(n);
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de charger Explorer",
    });
  }
});
ae.get("/api/mood", async (t, e) => {
  try {
    let n = String(t.query.params || "");
    if (!n) {
      e.status(400).json({ error: "Param\xE8tre manquant" });
      return;
    }
    let i = await Fa(n, Re(t));
    e.json(i);
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de charger cette cat\xE9gorie",
    });
  }
});
ae.get("/api/suggestions", async (t, e) => {
  try {
    let n = String(t.query.input ?? t.query.q ?? ""),
      i = await c0(n, Re(t));
    e.json({ items: i });
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de charger les suggestions",
    });
  }
});
ae.get("/api/search", async (t, e) => {
  try {
    let n = String(t.query.q || "").trim();
    if (!n) {
      e.json({ query: "", tracks: [], artists: [], albums: [], playlists: [] });
      return;
    }
    let i = await Hc(n, Re(t));
    e.json(i);
  } catch (n) {
    e.status(502).json({ error: n?.message || "\xC9chec de la recherche" });
  }
});
ae.get("/api/album/:id", async (t, e) => {
  try {
    let n = await u0(t.params.id, Re(t));
    e.json(n);
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de charger l\u2019album",
    });
  }
});
ae.get("/api/playlist/:id", async (t, e) => {
  try {
    let n = Re(t);
    if (zi(t.params.id) && !n.cookie?.trim()) {
      e.status(401).json({
        error:
          "Connectez votre compte Google pour acc\xE9der \xE0 vos titres aim\xE9s YouTube Music.",
      });
      return;
    }
    let i = t.query.continuation ? String(t.query.continuation) : void 0,
      a =
        (t.query.all === "1" || t.query.all === "true") && !i
          ? await f0(t.params.id, n)
          : await cn(t.params.id, i, n);
    e.json(a);
  } catch (n) {
    let i = Number(n?.status || 0);
    if (
      i === 401 ||
      i === 403 ||
      /HTTP (401|403)/.test(String(n?.message || ""))
    ) {
      e.status(401).json({
        error: n?.message || "Session Google requise ou expir\xE9e.",
      });
      return;
    }
    e.status(502).json({
      error: n?.message || "Impossible de charger la playlist",
    });
  }
});
const artistThumbCache = new Map();
ae.post("/api/artists/thumbs", async (t, e) => {
  try {
    let rawIds = Array.isArray(t.body?.ids) ? t.body.ids : [];
    let ids = [...new Set(rawIds.map((x) => String(x || "").trim()).filter(Boolean))].slice(0, 30);
    let out = {};
    let pending = [];
    for (let id of ids) {
      if (artistThumbCache.has(id)) {
        let hit = artistThumbCache.get(id);
        if (hit) out[id] = hit;
      } else {
        pending.push(id);
      }
    }
    if (pending.length > 0) {
      let auth = Re(t);
      let cursor = 0;
      let worker = async () => {
        while (cursor < pending.length) {
          let id = pending[cursor++];
          try {
            let n = await se("browse", { browseId: id }, auth);
            let h = n?.header?.musicImmersiveHeaderRenderer || n?.header?.musicVisualHeaderRenderer;
            let list = dt(h?.thumbnail?.musicThumbnailRenderer);
            let chosen = Array.isArray(list) && list.length > 0
              ? (list.find((x) => (x.width || 0) >= 180) || list[0])?.url || ""
              : "";
            artistThumbCache.set(id, chosen);
            if (artistThumbCache.size > 500) {
              let firstKey = artistThumbCache.keys().next().value;
              if (firstKey) artistThumbCache.delete(firstKey);
            }
            if (chosen) out[id] = chosen;
          } catch {
            artistThumbCache.set(id, "");
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, pending.length) }, () => worker()));
    }
    e.json({ thumbs: out });
  } catch {
    e.json({ thumbs: {} });
  }
});
ae.get("/api/artist/:id", async (t, e) => {
  try {
    let n = await v0(t.params.id, Re(t));
    e.json(n);
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de charger l\u2019artiste",
    });
  }
});
ae.get("/api/artist-releases", async (t, e) => {
  try {
    let browseId = String(t.query.browseId || "").trim();
    if (!browseId) {
      return e.json({ items: [] });
    }
    let params = String(t.query.params || "").trim() || void 0;
    let kind = String(t.query.kind || "album").toLowerCase() === "single" ? "single" : "album";
    let artistName = String(t.query.artistName || "").trim();
    let artistId = String(t.query.artistId || "").trim();
    let auth = Re(t);
    let label = kind === "single" ? "Single" : "Album";
    let fallbackLinks = artistId && artistName ? [{ name: artistName, id: artistId }] : [];
    let rawCards = [];
    let nextToken = null;

    const collectPage = (resp) => {
      nextToken = null;
      let secs = U(
        resp?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ||
          resp?.continuationContents?.sectionListContinuation?.contents,
      );
      let gridDirect = resp?.continuationContents?.gridContinuation;
      let itemsList = [];
      for (let sec of secs) {
        if (sec?.gridRenderer?.items) itemsList.push(...U(sec.gridRenderer.items));
        if (sec?.musicGridRenderer?.items) itemsList.push(...U(sec.musicGridRenderer.items));
        if (sec?.musicCarouselShelfRenderer?.contents) itemsList.push(...U(sec.musicCarouselShelfRenderer.contents));
        if (!nextToken) {
          let cont =
            sec?.gridRenderer?.continuations?.[0]?.nextContinuationData?.continuation ||
            sec?.musicGridRenderer?.continuations?.[0]?.nextContinuationData?.continuation;
          if (cont) nextToken = cont;
        }
      }
      if (gridDirect?.items) {
        itemsList.push(...U(gridDirect.items));
        let cont = gridDirect?.continuations?.[0]?.nextContinuationData?.continuation;
        if (cont) nextToken = cont;
      }
      for (let entry of itemsList) {
        let mtr = entry?.musicTwoRowItemRenderer;
        let card = on(mtr);
        if (!card || card.target?.kind !== "album") continue;
        rawCards.push({
          ...card,
          _explicit: hasExplicitSubtitleBadge(mtr),
          subtitle: [label, artistName, card.subtitle].filter(Boolean).join(" \u2022 "),
          links: card.links?.length ? card.links : fallbackLinks,
        });
      }
    };

    let firstResp = await se("browse", params ? { browseId, params } : { browseId }, auth);
    collectPage(firstResp);
    for (let step = 0; step < 3 && nextToken; step += 1) {
      let contResp = await se("browse", { continuation: nextToken }, auth).catch(() => null);
      if (!contResp) break;
      collectPage(contResp);
    }

    let items =
      kind === "album"
        ? dedupeArtistAlbums(rawCards)
        : rawCards.map(({ _explicit, ...rest }) => rest);
    e.json({ items });
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de charger la discographie",
    });
  }
});
ae.get("/api/radio/:videoId", async (t, e) => {
  try {
    let n = await x0(t.params.videoId, Re(t));
    e.json({ tracks: n });
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de d\xE9marrer la radio",
    });
  }
});
ae.get("/api/lyrics", async (t, e) => {
  try {
    let n = String(t.query.videoId || ""),
      i = String(t.query.song || ""),
      r = String(t.query.artist || ""),
      a = t.query.album ? String(t.query.album) : void 0,
      o = t.query.duration ? Number(t.query.duration) : void 0;
    if (!i && !n) {
      e.json({ sources: [] });
      return;
    }
    let s = await Hv({
      videoId: n,
      song: i,
      artist: r,
      album: a,
      durationSec: Number.isFinite(o) ? o : void 0,
    });
    e.json({ sources: s });
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de charger les paroles",
    });
  }
});
ae.get("/api/account/profile", async (t, e) => {
  let n = Re(t),
    i = t.query.fresh === "1",
    r = ex(n.cookie, !i),
    a = await Ua({ ...n, ...r });
  (n.cookie && a.signedIn && zl(n.cookie, a), e.json(a));
});
ae.get("/api/account/library", async (t, e) => {
  let n = Re(t),
    i = await C0(n);
  e.json(i);
});
ae.get("/api/account/library/more", async (t, e) => {
  let n = Re(t);
  if (!n.cookie?.trim()) {
    e.status(401).json({
      error:
        "Connectez votre compte Google pour charger votre biblioth\xE8que.",
    });
    return;
  }
  let i = String(t.query.kind || "").trim(),
    r = String(t.query.continuation || "").trim();
  if ((i !== "playlists" && i !== "albums") || !r) {
    e.status(400).json({
      error: "Param\xE8tres kind ou continuation invalides.",
    });
    return;
  }
  try {
    let a = Number(t.query.maxPages || 10),
      o = Number.isFinite(a) ? Math.min(20, Math.max(1, Math.floor(a))) : 10,
      s = await A0(i, r, n, { maxPages: o });
    e.json(s);
  } catch (a) {
    let o = Number(a?.status || 0);
    if (
      o === 401 ||
      o === 403 ||
      /HTTP (401|403)/.test(String(a?.message || ""))
    ) {
      e.status(401).json({ error: a?.message || "Session Google expir\xE9e." });
      return;
    }
    e.status(502).json({
      error:
        a?.message || "Impossible de charger la suite de la biblioth\xE8que.",
    });
  }
});
ae.get("/api/account/likes", async (t, e) => {
  let n = Re(t);
  if (!n.cookie?.trim()) {
    e.status(401).json({
      error:
        "Connectez votre compte Google pour synchroniser vos titres aim\xE9s.",
    });
    return;
  }
  try {
    let i = Number(t.query.maxPages || 15),
      r = Number.isFinite(i) ? Math.min(40, Math.max(1, Math.floor(i))) : 15,
      a = await zc(n, { maxPages: r, budgetMs: 1e4 });
    e.json(a);
  } catch (i) {
    let r = Number(i?.status || 0);
    if (
      r === 401 ||
      r === 403 ||
      /HTTP (401|403)/.test(String(i?.message || ""))
    ) {
      e.status(401).json({ error: i?.message || "Session Google expir\xE9e." });
      return;
    }
    e.status(502).json({
      error:
        i?.message ||
        "Impossible de charger les titres aim\xE9s YouTube Music.",
    });
  }
});
ae.post("/api/account/like", async (t, e) => {
  let n = Re(t);
  if (!n.cookie?.trim()) {
    e.status(401).json({
      error:
        "Connectez votre compte Google pour synchroniser vos titres aim\xE9s sur YouTube Music.",
    });
    return;
  }
  try {
    let i = t.body || {};
    if (
      typeof i.videoId != "string" ||
      !i.videoId.trim() ||
      typeof i.liked != "boolean"
    ) {
      e.status(400).json({
        error: "Param\xE8tres videoId ou liked invalides.",
      });
      return;
    }
    let r = await m0(i.videoId, i.liked, n);
    e.json(r);
  } catch (i) {
    let r = Number(i?.status || 0);
    if (r === 400) {
      e.status(400).json({ error: i?.message || "Requ\xEAte invalide." });
      return;
    }
    if (
      r === 401 ||
      r === 403 ||
      /HTTP (401|403)/.test(String(i?.message || ""))
    ) {
      e.status(401).json({
        error:
          "Session Google expir\xE9e ou insuffisante pour modifier vos titres aim\xE9s.",
      });
      return;
    }
    e.status(502).json({
      error:
        i?.message ||
        "Impossible de mettre \xE0 jour le titre aim\xE9 sur YouTube Music.",
    });
  }
});
ae.post("/api/account/library/save", async (t, e) => {
  let n = Re(t),
    i = t.body || {};
  if (
    (i.kind !== "album" && i.kind !== "playlist") ||
    typeof i.id != "string" ||
    typeof i.saved != "boolean"
  ) {
    e.status(400).json({ error: "Param\xE8tres invalides." });
    return;
  }
  try {
    e.json(await h0(i.kind, i.id, i.saved, n));
  } catch (r) {
    let a = Number(r?.status || 0),
      o = String(r?.message || "");
    if (a === 401 || a === 403 || /HTTP (401|403)/.test(o)) {
      e.status(401).json({ error: o || "Session Google expir\xE9e." });
      return;
    }
    e.status(a === 400 ? 400 : 502).json({
      error:
        o || "Impossible de synchroniser la biblioth\xE8que YouTube Music.",
    });
  }
});
ae.get("/api/account/history", async (t, e) => {
  let n = Re(t);
  if (!n.cookie?.trim()) {
    e.status(401).json({
      error:
        "Connectez votre compte Google pour synchroniser votre historique YouTube Music.",
    });
    return;
  }
  try {
    let i = t.query.continuation ? String(t.query.continuation) : void 0,
      r = Number(t.query.maxPages || 6),
      a = Number.isFinite(r) ? Math.min(20, Math.max(1, Math.floor(r))) : 6,
      o = await Gc(n, { continuation: i, maxPages: a });
    e.json(o);
  } catch (i) {
    let r = Number(i?.status || 0);
    if (
      r === 401 ||
      r === 403 ||
      /HTTP (401|403)/.test(String(i?.message || ""))
    ) {
      e.status(401).json({ error: i?.message || "Session Google expir\xE9e." });
      return;
    }
    e.status(502).json({
      error:
        i?.message || "Impossible de charger l\u2019historique YouTube Music.",
    });
  }
});
ae.post("/api/account/history", async (t, e) => {
  let n = Re(t);
  if (!n.cookie?.trim()) {
    e.status(401).json({
      error:
        "Connectez votre compte Google pour enregistrer votre historique sur YouTube Music.",
    });
    return;
  }
  try {
    let i = t.body || {};
    if (typeof i.videoId != "string" || !i.videoId.trim()) {
      e.status(400).json({ error: "Param\xE8tre videoId invalide." });
      return;
    }
    let r =
        typeof i.elapsedSec == "number" && Number.isFinite(i.elapsedSec)
          ? i.elapsedSec
          : void 0,
      a = await g0(i.videoId, n, { elapsedSec: r });
    e.json(a);
  } catch (i) {
    let r = Number(i?.status || 0);
    if (r === 400) {
      e.status(400).json({ error: i?.message || "Requ\xEAte invalide." });
      return;
    }
    if (
      r === 401 ||
      r === 403 ||
      /HTTP (401|403)/.test(String(i?.message || ""))
    ) {
      e.status(401).json({
        error:
          "Session Google expir\xE9e ou insuffisante pour enregistrer l\u2019historique YouTube Music.",
      });
      return;
    }
    e.status(502).json({
      error:
        i?.message ||
        "Impossible d\u2019enregistrer la lecture dans l\u2019historique YouTube Music.",
    });
  }
});
ae.get("/api/account/session", (t, e) => {
  let n = ao();
  e.json(n || { cookie: "", pageId: "", authUser: "", profileId: "" });
});
ae.post("/api/account/session", async (t, e) => {
  try {
    let n = t.body || {},
      i = ao(),
      r = n.rawInput !== void 0,
      a = r ? n.rawInput : n.cookie,
      o = a !== void 0 ? or(a) : null,
      s = o ? o.cookie : i?.cookie || "";
    if (!s) {
      e.status(400).json({
        error: "Aucun cookie Google ou commande cURL valide d\xE9tect\xE9.",
      });
      return;
    }
    let c =
        n.pageId !== void 0
          ? Ct(String(n.pageId || ""))
          : o?.pageId || (r ? "" : i?.pageId || ""),
      l =
        n.authUser !== void 0
          ? String(n.authUser || "").trim()
          : o?.authUser || (r ? "0" : i?.authUser || "0"),
      u = ex(s, !r),
      d = await Ua({
        cookie: s,
        pageId: c || void 0,
        authUser: l || void 0,
        ...u,
      });
    if (!d.signedIn) {
      e.status(401).json({
        error: c
          ? "Identifiant de cha\xEEne invalide ou session expir\xE9e. V\xE9rifiez le cookie ou l\u2019ID de page YouTube."
          : "Session expir\xE9e ou invalide. Reconnectez votre compte Google ou collez un cookie YouTube Music actif.",
      });
      return;
    }
    zl(s, d);
    let f = {
      cookie: s,
      cookieHash: Zn(s),
      pageId: d.pageId ?? "",
      authUser: d.authUser || l || "0",
      profileId: n.profileId || d.activeProfileId || "",
      cachedProfiles: d.profiles,
      updatedAt: Date.now(),
    };
    (tx(f),
      e.json({
        cookie: f.cookie,
        pageId: f.pageId,
        authUser: f.authUser,
        profileId: f.profileId,
        profile: d,
      }));
  } catch (n) {
    e.status(502).json({
      error: n?.message || "Impossible de valider la session Google.",
    });
  }
});
ae.delete("/api/account/session", (t, e) => {
  (XC(), e.json({ ok: !0 }));
});
function nx() {
  let t = [];
  if (process.platform === "win32") {
    let e = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)",
      n = process.env.ProgramFiles || "C:\\Program Files",
      i = process.env.LOCALAPPDATA || "";
    t = [
      {
        name: "Microsoft Edge",
        exe: te.default.join(
          e,
          "Microsoft",
          "Edge",
          "Application",
          "msedge.exe",
        ),
      },
      {
        name: "Microsoft Edge",
        exe: te.default.join(
          n,
          "Microsoft",
          "Edge",
          "Application",
          "msedge.exe",
        ),
      },
      ...(i
        ? [
            {
              name: "Microsoft Edge",
              exe: te.default.join(
                i,
                "Microsoft",
                "Edge",
                "Application",
                "msedge.exe",
              ),
            },
          ]
        : []),
      {
        name: "Google Chrome",
        exe: te.default.join(
          n,
          "Google",
          "Chrome",
          "Application",
          "chrome.exe",
        ),
      },
      {
        name: "Google Chrome",
        exe: te.default.join(
          e,
          "Google",
          "Chrome",
          "Application",
          "chrome.exe",
        ),
      },
      ...(i
        ? [
            {
              name: "Google Chrome",
              exe: te.default.join(
                i,
                "Google",
                "Chrome",
                "Application",
                "chrome.exe",
              ),
            },
          ]
        : []),
      {
        name: "Brave",
        exe: te.default.join(
          n,
          "BraveSoftware",
          "Brave-Browser",
          "Application",
          "brave.exe",
        ),
      },
      ...(i
        ? [
            {
              name: "Brave",
              exe: te.default.join(
                i,
                "BraveSoftware",
                "Brave-Browser",
                "Application",
                "brave.exe",
              ),
            },
          ]
        : []),
      ...(i
        ? [
            {
              name: "Vivaldi",
              exe: te.default.join(i, "Vivaldi", "Application", "vivaldi.exe"),
            },
          ]
        : []),
    ];
  } else if (process.platform === "darwin") {
    let e = te.default.join(cr.default.homedir(), "Applications");
    t = [
      {
        name: "Google Chrome",
        exe: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      },
      {
        name: "Arc",
        exe: "/Applications/Arc.app/Contents/MacOS/Arc",
      },
      {
        name: "Brave Browser",
        exe: "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      },
      {
        name: "Microsoft Edge",
        exe: "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      },
      {
        name: "Chromium",
        exe: "/Applications/Chromium.app/Contents/MacOS/Chromium",
      },
      {
        name: "Vivaldi",
        exe: "/Applications/Vivaldi.app/Contents/MacOS/Vivaldi",
      },
      {
        name: "Opera",
        exe: "/Applications/Opera.app/Contents/MacOS/Opera",
      },
      {
        name: "Google Chrome",
        exe: te.default.join(
          e,
          "Google Chrome.app/Contents/MacOS/Google Chrome",
        ),
      },
      {
        name: "Arc",
        exe: te.default.join(e, "Arc.app/Contents/MacOS/Arc"),
      },
      {
        name: "Microsoft Edge",
        exe: te.default.join(
          e,
          "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        ),
      },
      {
        name: "Brave Browser",
        exe: te.default.join(
          e,
          "Brave Browser.app/Contents/MacOS/Brave Browser",
        ),
      },
      {
        name: "Chromium",
        exe: te.default.join(e, "Chromium.app/Contents/MacOS/Chromium"),
      },
    ];
  } else
    process.platform === "linux" &&
      (t = [
        { name: "Google Chrome", exe: "/usr/bin/google-chrome" },
        { name: "Google Chrome", exe: "/usr/bin/google-chrome-stable" },
        { name: "Chromium", exe: "/usr/bin/chromium" },
        { name: "Chromium", exe: "/usr/bin/chromium-browser" },
        { name: "Microsoft Edge", exe: "/usr/bin/microsoft-edge" },
        { name: "Brave", exe: "/usr/bin/brave-browser" },
      ]);
  for (let e of t)
    try {
      if (ne.default.existsSync(e.exe)) return e;
    } catch {}
  return null;
}
function JC() {
  return nx()?.exe || null;
}
function Yv() {
  if (!(process.platform !== "win32" || !Ve))
    try {
      let t = Tt();
      (ne.default.mkdirSync(t, { recursive: !0 }),
        ne.default.writeFileSync(
          te.default.join(t, "app-path.txt"),
          process.execPath,
          "utf8",
        ));
    } catch {}
}
function Xv(t, e) {
  try {
    if (ne.default.existsSync(t) && ne.default.statSync(t).size === e.length) {
      let i = ne.default.readFileSync(t),
        r = eo.default.createHash("sha256").update(i).digest("hex"),
        a = eo.default.createHash("sha256").update(e).digest("hex");
      if (r === a) return;
    }
  } catch {}
  let n = `${t}.tmp-${process.pid}`;
  ne.default.writeFileSync(n, e);
  try {
    ne.default.renameSync(n, t);
  } catch {
    (ne.default.rmSync(n, { force: !0 }),
      ne.default.existsSync(t) || ne.default.writeFileSync(t, e));
  }
}
function getSeaAssetKeys() {
  if (typeof rt.getAssetKeys === "function") return rt.getAssetKeys();
  try {
    return JSON.parse(
      Buffer.from(rt.getRawAsset("sea-manifest.json")).toString("utf8"),
    );
  } catch {
    return [];
  }
}
function ix() {
  if (process.platform !== "win32" || !Ve) return null;
  try {
    let t = new Set(getSeaAssetKeys());
    if (!t.has("win/YTM-WebViewHost.exe") || !t.has("win/WebView2Loader.dll"))
      return null;
    let e = Tt(),
      n = te.default.join(e, "webview2-host", `v${Et}`),
      i = te.default.join(e, "webview2-data");
    (ne.default.mkdirSync(n, { recursive: !0 }),
      ne.default.mkdirSync(i, { recursive: !0 }));
    let r = te.default.join(n, "YTM-WebViewHost.exe"),
      a = te.default.join(n, "WebView2Loader.dll");
    return (
      Xv(r, Buffer.from(rt.getRawAsset("win/YTM-WebViewHost.exe"))),
      Xv(a, Buffer.from(rt.getRawAsset("win/WebView2Loader.dll"))),
      { hostExe: r, loaderDll: a, dataDir: i }
    );
  } catch {
    return null;
  }
}
function ZC(t) {
  return new Promise((e) => {
    try {
      (0, it.execFile)(
        t,
        ["--focus-existing", "--class-name=YTMusicBitChordMainWindow"],
        { windowsHide: !0, timeout: 2500 },
        (n) => {
          e(!n);
        },
      );
    } catch {
      e(!1);
    }
  });
}
function Kv(t, e, n = process.pid) {
  if (
    (process.platform !== "win32" && process.platform !== "darwin") ||
    process.env.NO_LAUNCH === "1" ||
    process.env.YTM_NATIVE_HOST === "1"
  )
    return;
  let i = () => {
      process.platform === "win32"
        ? (0, it.spawn)("cmd", ["/c", "start", "", t], {
            detached: !0,
            windowsHide: !0,
            stdio: "ignore",
          }).unref()
        : process.platform === "darwin" &&
          (0, it.spawn)("open", [t], { detached: !0, stdio: "ignore" }).unref();
    },
    r = () => {
      let a = JC(),
        o = te.default.join(Tt(), "profile");
      if (a) {
        try {
          ne.default.mkdirSync(o, { recursive: !0 });
        } catch {}
        let s = Date.now(),
          c = (0, it.spawn)(
            a,
            [
              `--app=${t}`,
              `--user-data-dir=${o}`,
              "--window-size=1320,840",
              "--no-first-run",
              "--no-default-browser-check",
              "--disable-features=Translate",
              "--lang=fr",
            ],
            { detached: !1, stdio: "ignore" },
          );
        (c.on("exit", () => {
          e && Date.now() - s > 2e3 && e();
        }),
          c.on("error", i));
        return;
      }
      i();
    };
  if (process.platform === "win32") {
    let a = ix();
    if (a) {
      let o = !1,
        s = () => {
          o || ((o = !0), r());
        };
      try {
        let c = (0, it.spawn)(
          a.hostExe,
          [
            `--url=${t}`,
            "--title=BitChord+",
            "--width=1320",
            "--height=840",
            "--min-width=880",
            "--min-height=580",
            "--resizable=1",
            `--data-dir=${a.dataDir}`,
            `--loader-dll=${a.loaderDll}`,
            "--app-id=BitChord.YouTubeMusic",
            `--relaunch-exe=${process.execPath}`,
            "--relaunch-name=BitChord+",
            "--prevent-pin=0",
            "--class-name=YTMusicBitChordMainWindow",
            `--parent-pid=${n}`,
          ],
          { detached: !1, stdio: "ignore" },
        );
        (c.on("error", s),
          c.on("exit", (l) => {
            if (l === 2) {
              s();
              return;
            }
            o || e?.();
          }));
        return;
      } catch {
        s();
        return;
      }
    }
  }
  r();
}
var ue = {
  id: "",
  phase: "idle",
  message: "",
  browserName: null,
  cookie: null,
  profile: null,
  browser: null,
  authProfileDir: "",
  child: null,
  timer: null,
  ws: null,
  completing: !1,
  cancelledByUser: !1,
};
function gn(t) {
  return !!(t && t.pid && t.exitCode === null && t.signalCode === null);
}
function kt(t, e = !1) {
  if ((t.timer && (clearTimeout(t.timer), (t.timer = null)), t.ws)) {
    try {
      t.ws.close();
    } catch {}
    t.ws = null;
  }
  if (e && gn(t.child))
    try {
      t.child.kill(process.platform === "win32" ? "SIGTERM" : "SIGINT");
    } catch {}
  e && (t.child = null);
}
function Jn() {
  return {
    id: ue.id,
    phase: ue.phase,
    message: ue.message,
    browserName: ue.browserName,
    cookie: ue.cookie,
    profile: ue.profile,
  };
}
var $l = class {
  ws;
  nextId = 1;
  pending = new Map();
  constructor(e) {
    ((this.ws = e),
      e.addEventListener("message", (n) => {
        try {
          let i = JSON.parse(String(n.data));
          if (typeof i.id == "number") {
            let r = this.pending.get(i.id);
            r &&
              (this.pending.delete(i.id),
              i.error
                ? r.reject(new Error(i.error.message || "Erreur CDP"))
                : r.resolve(i.result));
          }
        } catch {}
      }),
      e.addEventListener("close", () => {
        for (let [, n] of this.pending)
          n.reject(new Error("Connexion CDP ferm\xE9e"));
        this.pending.clear();
      }));
  }
  call(e, n = {}, i) {
    return new Promise((r, a) => {
      if (this.ws.readyState !== 1) {
        a(new Error("WebSocket CDP non pr\xEAt"));
        return;
      }
      let o = this.nextId++;
      this.pending.set(o, { resolve: r, reject: a });
      let s = { id: o, method: e, params: n };
      i && (s.sessionId = i);
      try {
        this.ws.send(JSON.stringify(s));
      } catch (c) {
        (this.pending.delete(o),
          a(c instanceof Error ? c : new Error("Erreur envoi CDP")));
      }
      setTimeout(() => {
        this.pending.has(o) &&
          (this.pending.delete(o), a(new Error(`Timeout CDP (${e})`)));
      }, 4500);
    });
  }
};
function ek(t) {
  let e = new Map();
  for (let n of t) {
    let i = String(n.domain || "").toLowerCase();
    (i === ".youtube.com" || i === "youtube.com" || i === "www.youtube.com") &&
      e.set(n.name, n.value);
  }
  for (let n of t) {
    let i = String(n.domain || "").toLowerCase();
    (i === "music.youtube.com" || i === ".music.youtube.com") &&
      e.set(n.name, n.value);
  }
  return [...e.entries()].map(([n, i]) => `${n}=${i}`).join("; ");
}
function Hl(t) {
  let e = new Set(
      t
        .filter((r) => {
          let a = String(r.domain || "").toLowerCase();
          return a === "youtube.com" || a.endsWith(".youtube.com");
        })
        .map((r) => r.name),
    ),
    n =
      e.has("SAPISID") ||
      e.has("__Secure-3PAPISID") ||
      e.has("__Secure-1PAPISID"),
    i =
      e.has("SID") ||
      e.has("__Secure-3PSID") ||
      e.has("__Secure-1PSID") ||
      e.has("HSID");
  return n && i;
}
function sr(t, e) {
  return t.exitCode !== null || t.signalCode !== null
    ? Promise.resolve(!0)
    : new Promise((n) => {
        let i = !1,
          r = (s) => {
            i || ((i = !0), clearTimeout(o), t.off("exit", a), n(s));
          },
          a = () => r(!0),
          o = setTimeout(() => r(!1), e);
        t.once("exit", a);
      });
}
function tk(t) {
  try {
    return (ne.default.lstatSync(t), !0);
  } catch {
    return !1;
  }
}
async function Vl(t, e = 1500) {
  if (!t) return;
  let n = ["SingletonLock", "SingletonSocket", "SingletonCookie", "lockfile"],
    i = Date.now() + e;
  for (; Date.now() < i;) {
    if (!n.some((a) => tk(te.default.join(t, a)))) return;
    await new Promise((a) => setTimeout(a, 80));
  }
}
function Qv(t, e) {
  return new Promise((n) => {
    (0, it.execFile)(t, e, { windowsHide: !0 }, () => n());
  });
}
async function vn(t, e = "") {
  if (gn(t)) {
    let n = t.pid;
    if (process.platform === "win32")
      (await Qv("taskkill", ["/PID", String(n)]),
        !(await sr(t, 3500)) &&
          gn(t) &&
          (await Qv("taskkill", ["/PID", String(n), "/T", "/F"]),
          await sr(t, 1e3)));
    else {
      try {
        t.kill("SIGINT");
      } catch {}
      if (!(await sr(t, 3500)) && gn(t)) {
        try {
          t.kill("SIGTERM");
        } catch {}
        if (!(await sr(t, 1200)) && gn(t)) {
          try {
            t.kill("SIGKILL");
          } catch {}
          await sr(t, 500);
        }
      }
    }
  }
  await Vl(e, 1500);
}
function rx() {
  return process.platform === "linux" && process.env.CHROME_NO_SANDBOX === "1";
}
async function nk(t) {
  let e = [],
    n = Date.now() + 7e3,
    i = "";
  try {
    let o = ((await t.call("Target.getTargets"))?.targetInfos || []).filter(
      (c) => c.type === "page",
    )[0]?.targetId;
    if (
      (o ||
        (o = (await t.call("Target.createTarget", { url: "about:blank" }))
          ?.targetId),
      !o)
    )
      return e;
    i =
      (await t.call("Target.attachToTarget", { targetId: o, flatten: !0 }))
        ?.sessionId || "";
  } catch {
    return e;
  }
  if (!i) return e;
  try {
    (await t.call("Page.enable", {}, i).catch(() => {}),
      await t.call("Runtime.enable", {}, i).catch(() => {}));
    let r = async (o, s) => {
        if (Date.now() > n) return null;
        try {
          await t.call("Page.navigate", { url: o }, i);
          let c = Math.min(n - 600, Date.now() + 2600);
          for (; Date.now() < c;) {
            await new Promise((f) => setTimeout(f, 150));
            let d = (
              await t
                .call(
                  "Runtime.evaluate",
                  {
                    expression:
                      "({rs: document.readyState, href: location.href, hasData: Boolean(window.ytInitialData)})",
                    returnByValue: !0,
                  },
                  i,
                )
                .catch(() => null)
            )?.result?.value;
            if (
              d &&
              d.href &&
              d.href !== "about:blank" &&
              !d.href.includes("accounts.google.") &&
              (d.rs === "complete" || (d.rs === "interactive" && d.hasData))
            )
              break;
          }
          return (
            (
              await t.call(
                "Runtime.evaluate",
                { expression: s, awaitPromise: !0, returnByValue: !0 },
                i,
              )
            )?.result?.value ?? null
          );
        } catch {
          return null;
        }
      },
      a = await r(
        "https://www.youtube.com/channel_switcher",
        `(async () => {
        const withTimeout = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), 2600))]);
        const res = { initialData: window.ytInitialData || null, switcher: null, accountsList: null };
        try {
          const r = await withTimeout(fetch('/getAccountSwitcherEndpoint', { credentials: 'include' }));
          if (r && r.ok) res.switcher = await r.text();
        } catch {}
        try {
          const getCookie = (n) => {
            const hit = document.cookie.split(';').map((s) => s.trim()).find((s) => s.startsWith(n + '='));
            return hit ? hit.slice(n.length + 1).replace(/^"|"$/g, '') : '';
          };
          const sapi = getCookie('SAPISID') || getCookie('__Secure-3PAPISID') || getCookie('__Secure-1PAPISID');
          const cfgGet = window.ytcfg && typeof window.ytcfg.get === 'function' ? (k) => window.ytcfg.get(k) : () => null;
          const ctx = cfgGet('INNERTUBE_CONTEXT');
          const key = cfgGet('INNERTUBE_API_KEY') || '';
          if (sapi && ctx && crypto && crypto.subtle) {
            const ts = Math.floor(Date.now() / 1000);
            const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(ts + ' ' + sapi + ' ' + location.origin));
            const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
            const qs = key ? 'key=' + encodeURIComponent(key) + '&' : '';
            const lr = await withTimeout(fetch('/youtubei/v1/account/accounts_list?' + qs + 'prettyPrint=false', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'content-type': 'application/json',
                'authorization': 'SAPISIDHASH ' + ts + '_' + hex,
                'x-origin': location.origin,
              },
              body: JSON.stringify({
                context: ctx,
                requestType: 'ACCOUNTS_LIST_REQUEST_TYPE_CHANNEL_SWITCHER',
                callCircumstance: 'SWITCHING_USERS_FULL',
              }),
            }));
            if (lr && lr.ok) res.accountsList = await lr.text();
          }
        } catch {}
        return res;
      })()`,
      );
    if (
      (a?.initialData && e.push(a.initialData),
      a?.switcher && e.push(a.switcher),
      a?.accountsList && e.push(a.accountsList),
      Date.now() < n - 700)
    ) {
      let o = await r(
        "https://music.youtube.com/",
        `(async () => {
          const withTimeout = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), 2400))]);
          try {
            const r = await withTimeout(fetch('/getAccountSwitcherEndpoint', { credentials: 'include' }));
            if (r && r.ok) return await r.text();
            const r2 = await withTimeout(fetch('/getAccountSwitcherEndpoint?next=%2F', { credentials: 'include' }));
            return r2 && r2.ok ? await r2.text() : null;
          } catch {
            return null;
          }
        })()`,
      );
      o && e.push(o);
    }
  } catch {}
  return e;
}
async function ik(t, e) {
  let n = te.default.join(e, "DevToolsActivePort");
  try {
    ne.default.existsSync(n) && ne.default.unlinkSync(n);
  } catch {}
  await Vl(e, 1200);
  let i = [
      "--headless=new",
      `--user-data-dir=${e}`,
      "--remote-debugging-port=0",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-session-crashed-bubble",
      "--mute-audio",
      ...(rx() ? ["--no-sandbox", "--password-store=basic"] : []),
      "about:blank",
    ],
    r = (0, it.spawn)(t.exe, i, { detached: !1, stdio: "ignore" }),
    a = null,
    o = !1;
  (r.once("exit", () => {
    o = !0;
  }),
    r.once("error", () => {
      o = !0;
    }));
  try {
    let s = "";
    for (let d = 0; d < 80 && !o; d += 1) {
      try {
        if (ne.default.existsSync(n)) {
          let f = ne.default
            .readFileSync(n, "utf8")
            .split(/\r?\n/)
            .map((m) => m.trim())
            .filter(Boolean);
          if (f.length >= 2 && /^\d+$/.test(f[0])) {
            s = `ws://127.0.0.1:${f[0]}${f[1]}`;
            break;
          }
        }
      } catch {}
      await new Promise((f) => setTimeout(f, 125));
    }
    if (!s) throw new Error(`Impossible de lire les cookies via ${t.name}.`);
    ((a = new globalThis.WebSocket(s)),
      await new Promise((d, f) => {
        let m = setTimeout(() => f(new Error("Timeout WebSocket CDP")), 5e3);
        (a.addEventListener("open", () => {
          (clearTimeout(m), d());
        }),
          a.addEventListener("error", () => {
            (clearTimeout(m),
              f(new Error("Connexion WebSocket CDP refus\xE9e")));
          }));
      }));
    let c = new $l(a),
      l = [],
      u = [];
    try {
      let d = await c.call("Storage.getCookies", {});
      Array.isArray(d?.cookies) && d.cookies.length > 0 && (l = d.cookies);
    } catch {}
    if (l.length === 0)
      try {
        let f = ((await c.call("Target.getTargets"))?.targetInfos || []).filter(
          (m) => m.type === "page",
        );
        if (f[0]?.targetId) {
          let m = await c.call("Target.attachToTarget", {
            targetId: f[0].targetId,
            flatten: !0,
          });
          if (m?.sessionId) {
            let g = await c
              .call("Network.getAllCookies", {}, m.sessionId)
              .catch(() => null);
            if (Array.isArray(g?.cookies) && g.cookies.length > 0)
              l = g.cookies;
            else {
              let v = await c.call(
                "Network.getCookies",
                {
                  urls: [
                    "https://music.youtube.com/",
                    "https://www.youtube.com/",
                  ],
                },
                m.sessionId,
              );
              Array.isArray(v?.cookies) && (l = v.cookies);
            }
          }
        }
      } catch {}
    if (Hl(l)) {
      u = await nk(c);
      try {
        let d = await c.call("Storage.getCookies", {});
        Array.isArray(d?.cookies) && Hl(d.cookies) && (l = d.cookies);
      } catch {}
    }
    try {
      await c.call("Browser.close");
    } catch {}
    return { cookies: l, seedPayloads: u };
  } finally {
    if (a)
      try {
        a.close();
      } catch {}
    await vn(r, e);
  }
}
async function ax(t, e) {
  let n = t.id,
    i = t.browser,
    r = t.authProfileDir;
  if (!i || !r) {
    ((t.phase = "error"),
      (t.message = "Configuration navigateur introuvable."),
      (t.completing = !1));
    return;
  }
  if (
    (t.timer && (clearTimeout(t.timer), (t.timer = null)),
    !e.fromAutoClose && gn(t.child)
      ? ((t.message = `Fermeture de ${i.name} et sauvegarde des cookies\u2026`),
        await vn(t.child, r))
      : await Vl(r, 1500),
    (t.child = null),
    await new Promise((l) => setTimeout(l, 120)),
    ue.id !== n || t.cancelledByUser)
  )
    return;
  t.message = "Lecture s\xE9curis\xE9e de la session Google\u2026";
  let a = [],
    o = [];
  try {
    let l = await ik(i, r);
    ((a = l.cookies), (o = l.seedPayloads));
  } catch (l) {
    if (ue.id !== n || t.cancelledByUser) return;
    ((t.phase = "unsupported"),
      (t.message =
        l?.message ||
        `Impossible d\u2019extraire les cookies depuis ${i.name}. Utilisez l\u2019onglet \xAB Importer / cURL / Safari \xBB.`),
      (t.completing = !1));
    return;
  }
  if (ue.id !== n || t.cancelledByUser) return;
  if (!Hl(a)) {
    ((t.completing = !1),
      e.fromAutoClose
        ? ((t.phase = "cancelled"),
          (t.message =
            "Fen\xEAtre ferm\xE9e avant la fin de la connexion Google. Cliquez sur \xAB Se connecter avec Google \xBB pour r\xE9essayer."))
        : ((t.phase = "error"),
          (t.message =
            "Session Google introuvable dans cette fen\xEAtre. Connectez-vous jusqu\u2019\xE0 l\u2019apparition de YouTube Music puis r\xE9essayez.")));
    return;
  }
  let s = ek(a);
  t.message =
    "V\xE9rification du compte et chargement des profils YouTube\u2026";
  let c = await Ua({ cookie: s, seedPayloads: o });
  ue.id !== n ||
    t.cancelledByUser ||
    ((t.completing = !1),
    c.signedIn
      ? (zl(s, c, o),
        tx({
          cookie: s,
          cookieHash: Zn(s),
          pageId: c.pageId || "",
          authUser: c.authUser || "0",
          profileId: c.activeProfileId || "",
          cachedProfiles: c.profiles,
          updatedAt: Date.now(),
        }),
        (t.cookie = s),
        (t.profile = c),
        (t.phase = "success"),
        (t.message =
          "Compte connect\xE9 ! Choisissez le profil \xE0 utiliser."))
      : ((t.phase = "error"),
        (t.message =
          "Cookies Google d\xE9tect\xE9s mais la validation YouTube Music a \xE9chou\xE9. R\xE9essayez ou utilisez l\u2019onglet \xAB Importer / cURL / Safari \xBB.")));
}
async function rk(t, e, n, i) {
  let r = t.id,
    a = t.browser,
    o = t.authProfileDir;
  if (
    !a ||
    !o ||
    ((gn(n) || i) && (await vn(n, i)), ue.id !== r || t.cancelledByUser)
  )
    return;
  try {
    ne.default.mkdirSync(o, { recursive: !0 });
    let d = te.default.join(o, "DevToolsActivePort");
    ne.default.existsSync(d) && ne.default.unlinkSync(d);
  } catch {}
  let s = encodeURIComponent("https://music.youtube.com/"),
    c = e
      ? `https://accounts.google.com/AccountChooser?service=youtube&hl=fr&continue=${s}`
      : `https://accounts.google.com/ServiceLogin?service=youtube&passive=true&hl=fr&continue=${s}`,
    l = [
      `--user-data-dir=${o}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-session-crashed-bubble",
      "--window-size=640,780",
      "--lang=fr",
      ...(rx() ? ["--no-sandbox", "--password-store=basic"] : []),
      "--new-window",
      c,
    ],
    u = (0, it.spawn)(a.exe, l, { detached: !1, stdio: "ignore" });
  if (ue.id !== r || t.cancelledByUser) {
    vn(u, o).catch(() => {});
    return;
  }
  ((t.child = u),
    (t.phase = "waiting_user"),
    (t.message = `Connectez-vous dans la fen\xEAtre ${a.name} qui vient de s\u2019ouvrir, puis fermez-la (ou cliquez sur \xAB J\u2019ai termin\xE9 la connexion \xBB).`),
    (t.timer = setTimeout(() => {
      if (ue.id !== r || t.completing || t.cancelledByUser) return;
      t.cancelledByUser = !0;
      let d = t.child;
      (kt(t, !1),
        vn(d, o).catch(() => {}),
        (t.phase = "error"),
        (t.message =
          "D\xE9lai de connexion d\xE9pass\xE9 (10 min). Veuillez r\xE9essayer."));
    }, 600 * 1e3)),
    u.on("error", (d) => {
      ue.id !== r ||
        t.cancelledByUser ||
        (kt(t, !1),
        (t.phase = "error"),
        (t.message = `Impossible de lancer ${a.name} : ${d.message}`));
    }),
    u.on("exit", () => {
      ue.id !== r ||
        t.cancelledByUser ||
        t.completing ||
        ((t.phase === "launching" || t.phase === "waiting_user") &&
          ((t.completing = !0),
          (t.phase = "verifying"),
          (t.message =
            "Fen\xEAtre ferm\xE9e \u2014 importation de la session Google\u2026"),
          ax(t, { fromAutoClose: !0 }).catch((d) => {
            ue.id !== r ||
              t.cancelledByUser ||
              ((t.completing = !1),
              (t.phase = "error"),
              (t.message =
                d?.message ||
                "Erreur lors de la r\xE9cup\xE9ration de la session Google."));
          })));
    }));
}
ae.post("/api/account/google-login/start", (t, e) => {
  let i = !!(t.body || {}).switchAccount,
    r = ue;
  r.cancelledByUser = !0;
  let a = r.child,
    o = r.authProfileDir;
  kt(r, !1);
  let s = nx(),
    c = `glogin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    l = te.default.join(Tt(), "google-auth-profile");
  if (!s) {
    (vn(a, o).catch(() => {}),
      (ue = {
        id: c,
        phase: "unsupported",
        message:
          "Aucun navigateur Chromium (Chrome, Edge, Brave) d\xE9tect\xE9 sur cet appareil. Utilisez l\u2019onglet \xAB Importer / cURL / Safari \xBB.",
        browserName: null,
        cookie: null,
        profile: null,
        browser: null,
        authProfileDir: l,
        child: null,
        timer: null,
        ws: null,
        completing: !1,
        cancelledByUser: !1,
      }),
      e.json(Jn()));
    return;
  }
  let u = {
    id: c,
    phase: "launching",
    message: `Ouverture de ${s.name}\u2026`,
    browserName: s.name,
    cookie: null,
    profile: null,
    browser: s,
    authProfileDir: l,
    child: null,
    timer: null,
    ws: null,
    completing: !1,
    cancelledByUser: !1,
  };
  ((ue = u),
    rk(u, i, a, o).catch((d) => {
      ue.id !== c ||
        u.cancelledByUser ||
        (kt(u, !1),
        (u.phase = "error"),
        (u.message =
          d?.message || "Erreur inattendue lors de la connexion Google."));
    }),
    e.json(Jn()));
});
ae.post("/api/account/google-login/complete", (t, e) => {
  let n = ue;
  if (!n.id || !n.browser) {
    e.status(400).json({
      error: "Aucune session de connexion Google en cours.",
    });
    return;
  }
  if (n.phase === "success" || n.completing || n.phase === "verifying") {
    e.json(Jn());
    return;
  }
  ((n.completing = !0),
    (n.phase = "verifying"),
    (n.message = `Fermeture de ${n.browser.name} et importation de votre session\u2026`),
    ax(n, { fromAutoClose: !1 }).catch((i) => {
      ue.id !== n.id ||
        n.cancelledByUser ||
        ((n.completing = !1),
        (n.phase = "error"),
        (n.message =
          i?.message || "Impossible de r\xE9cup\xE9rer la session Google."));
    }),
    e.json(Jn()));
});
ae.get("/api/account/google-login/status", (t, e) => {
  e.json(Jn());
});
ae.post("/api/account/google-login/cancel", (t, e) => {
  let n = ue;
  n.cancelledByUser = !0;
  let i = n.child,
    r = n.authProfileDir;
  (kt(n, !1),
    (n.child = null),
    (n.completing = !1),
    (n.phase = "cancelled"),
    (n.message = "Connexion annul\xE9e."),
    vn(i, r).catch(() => {}),
    e.json(Jn()));
});
var to = "YT-Music-BitChord-Windows-macOS.zip",
  no = "YT-Music-BitChord.exe",
  io = "YT-Music-BitChord-Setup.exe";
function ox() {
  let t = te.default.resolve(Zv, "..");
  return {
    zipPath: te.default.join(t, to),
    exePath: te.default.join(t, no),
    setupPath: te.default.join(t, io),
  };
}
function Za(t) {
  try {
    let e = ne.default.statSync(t);
    return e.isFile() ? e.size : 0;
  } catch {
    return 0;
  }
}
function sx() {
  if (Ve)
    return {
      available: !1,
      zipFilename: to,
      zipSize: 0,
      exeAvailable: !1,
      exeFilename: no,
      exeSize: 0,
      setupAvailable: !1,
      setupFilename: io,
      setupSize: 0,
    };
  let { zipPath: t, exePath: e, setupPath: n } = ox(),
    i = Za(t),
    r = Za(e),
    a = Za(n);
  return {
    available: i > 0,
    zipFilename: to,
    zipSize: i,
    exeAvailable: r > 0,
    exeFilename: no,
    exeSize: r,
    setupAvailable: a > 0,
    setupFilename: io,
    setupSize: a,
  };
}
ae.get("/api/release/info", (t, e) => {
  e.json(sx());
});
ae.get("/api/release/download", (t, e) => {
  if (Ve) {
    e.status(404).json({
      error:
        "T\xE9l\xE9chargement indisponible dans l\u2019application autonome.",
    });
    return;
  }
  let n = t.query.target,
    i = n === "setup" ? "setup" : n === "exe" ? "exe" : "zip",
    { zipPath: r, exePath: a, setupPath: o } = ox(),
    s = i === "setup" ? o : i === "exe" ? a : r,
    c = i === "setup" ? io : i === "exe" ? no : to;
  if (Za(s) <= 0) {
    e.status(404).json({ error: "Archive introuvable sur ce serveur." });
    return;
  }
  (e.setHeader("Cache-Control", "no-store"),
    e.download(s, c, (l) => {
      l &&
        !e.headersSent &&
        e
          .status(500)
          .json({ error: "Impossible de t\xE9l\xE9charger le fichier." });
    }));
});
var ak = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".m4a": "audio/mp4",
  ".webm": "audio/webm",
  ".opus": "audio/opus",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
};
function mountStaticAndSpa() {
  if (Ve) {
    let t = new Map();
    for (let e of getSeaAssetKeys()) {
      if (!e.startsWith("dist/")) continue;
      let n = `/${e.slice(5)}`,
        i = te.default.extname(n).toLowerCase();
      t.set(n, {
        key: e,
        mime: ak[i] || "application/octet-stream",
        immutable: n.startsWith("/assets/") || n.startsWith("/fonts/"),
      });
    }
    ae.use((e, n, i) => {
      if (e.method !== "GET" && e.method !== "HEAD") return i();
      let r = e.path === "/" ? "/index.html" : e.path,
        a = t.get(r);
      if (!a) {
        if (e.path.startsWith("/api/")) return i();
        let s = t.get("/index.html");
        if (!s) return i();
        let c = Buffer.from(rt.getRawAsset(s.key));
        (n.setHeader("Content-Type", s.mime),
          n.setHeader("Cache-Control", "no-cache"),
          n.send(c));
        return;
      }
      let o = Buffer.from(rt.getRawAsset(a.key));
      (n.setHeader("Content-Type", a.mime),
        n.setHeader(
          "Cache-Control",
          a.immutable ? "public, max-age=31536000, immutable" : "no-cache",
        ),
        n.send(o));
    });
  } else if (process.env.SERVE_STATIC || isDesktopMode) {
    let candidates = [
      process.env.YTM_STATIC_DIR ? te.default.resolve(process.env.YTM_STATIC_DIR) : null,
      te.default.resolve(Zv, "dist"),
      te.default.resolve(Zv, "..", "dist"),
    ].filter(Boolean);
    let t =
      candidates.find((dir) => ne.default.existsSync(te.default.join(dir, "index.html"))) ||
      candidates[0];
    (ae.use(ro.default.static(t)),
      ae.use((e, n) => {
        if (e.path.startsWith("/api/")) return n.status(404).json({ error: "Not found" });
        n.sendFile(te.default.join(t, "index.html"));
      }));
  }
}
function cx(t, e = Et) {
  return !!(t && t.ok === !0 && t.buildId === e);
}
ae.post("/api/internal/shutdown", (t, e) => {
  let n = t.socket?.remoteAddress || "";
  if (
    (!isDesktopMode && process.env.ALLOW_LOCAL_SHUTDOWN !== "1") ||
    !(n === "127.0.0.1" || n === "::1" || n === "::ffff:127.0.0.1")
  ) {
    e.status(403).json({ error: "Interdit" });
    return;
  }
  (e.json({ ok: !0 }),
    setTimeout(() => {
      runShutdownHooks();
      kt(ue, !0);
      try {
        let r = te.default.join(Tt(), "instance.json");
        ne.default.existsSync(r) &&
          JSON.parse(ne.default.readFileSync(r, "utf8"))?.pid === process.pid &&
          ne.default.unlinkSync(r);
      } catch {}
      process.exit(0);
    }, 60));
});
async function ok() {
  let t = Tt(),
    e = te.default.join(t, "instance.json");
  if (
    isDesktopMode &&
    process.env.NO_LAUNCH !== "1" &&
    process.env.YTM_NATIVE_HOST !== "1"
  )
    try {
      if (ne.default.existsSync(e)) {
        let c = JSON.parse(ne.default.readFileSync(e, "utf8"));
        if (c?.port) {
          let l = await fetch(`http://127.0.0.1:${c.port}/api/health`, {
            signal: AbortSignal.timeout(450),
          });
          if (l.ok) {
            let u = await l.json().catch(() => null);
            if (cx(u, Et)) {
              let d = `http://127.0.0.1:${c.port}`;
              (console.log(
                `YouTube Music \u2014 BitChord v${Et} est d\xE9j\xE0 ouvert (${d}).`,
              ),
                Yv());
              let f = process.platform === "win32" ? ix() : null,
                m = f ? await ZC(f.hostExe) : !1;
              if (!m) {
                let g =
                  typeof c.pid == "number" && c.pid > 0 ? c.pid : process.pid;
                Kv(d, void 0, g);
              }
              setTimeout(() => process.exit(0), m ? 100 : 600);
              return;
            }
            (await fetch(`http://127.0.0.1:${c.port}/api/internal/shutdown`, {
              method: "POST",
              signal: AbortSignal.timeout(400),
            }).catch(() => {}),
              await new Promise((d) => setTimeout(d, 250)));
          }
        }
      }
    } catch {}
  let n = (c) =>
      new Promise((l, u) => {
        let d = ae.listen(c, "127.0.0.1", () => l(d));
        d.once("error", (f) => u(f));
      }),
    i;
  try {
    i = await n(Wv);
  } catch (c) {
    if (isDesktopMode && c?.code === "EADDRINUSE") i = await n(0);
    else throw c;
  }
  let r = i.address(),
    a = typeof r == "object" && r ? r.port : Wv,
    o = `http://127.0.0.1:${a}`,
    s = () => {
      if (isDesktopMode)
        try {
          ne.default.existsSync(e) &&
            JSON.parse(ne.default.readFileSync(e, "utf8"))?.pid ===
              process.pid &&
            ne.default.unlinkSync(e);
        } catch {}
    };
  if (isDesktopMode) {
    try {
      (ne.default.mkdirSync(t, { recursive: !0 }),
        ne.default.writeFileSync(
          e,
          JSON.stringify({ port: a, pid: process.pid, buildId: Et }),
        ));
    } catch {}
    (Yv(),
      process.platform === "win32" &&
        process.stdout.isTTY &&
        process.stdout.write("\x1B]0;YouTube Music \u2014 BitChord\x07"),
      process.on("SIGINT", () => {
        (runShutdownHooks(), kt(ue, !0), s(), process.exit(0));
      }),
      process.on("SIGTERM", () => {
        (runShutdownHooks(), kt(ue, !0), s(), process.exit(0));
      }),
      process.on("exit", () => {
        runShutdownHooks();
        s();
      }),
      process.env.YTM_NATIVE_HOST === "1" &&
        process.stdout.write(`YTM_SERVER_READY=${o}
`),
      console.log(""),
      console.log("  ================================================"),
      console.log(`   YouTube Music \u2014 BitChord v${Et}`),
      console.log(`   Actif sur ${o}`),
      console.log(
        "   Fermez la fen\xEAtre de l\u2019application pour quitter.",
      ),
      console.log("  ================================================"),
      console.log(""),
      Kv(o, () => {
        (runShutdownHooks(),
          kt(ue, !0),
          s(),
          i.close(() => process.exit(0)),
          setTimeout(() => process.exit(0), 400));
      }));
  } else {
    process.on("SIGINT", () => {
      runShutdownHooks();
      process.exit(0);
    });
    process.on("SIGTERM", () => {
      runShutdownHooks();
      process.exit(0);
    });
    console.log(`Serveur YouTube Music BitChord actif sur ${o}`);
  }
}
function sk(t) {
  let e = t instanceof Error ? t.stack || t.message : String(t);
  if ((console.error("\xC9chec du d\xE9marrage du serveur :", t), !!isDesktopMode)) {
    try {
      let n = Tt();
      (ne.default.mkdirSync(n, { recursive: !0 }),
        ne.default.appendFileSync(
          te.default.join(n, "app.log"),
          `[${new Date().toISOString()}] ${e}
`,
          "utf8",
        ));
    } catch {}
    if (process.platform === "win32" && process.env.NO_LAUNCH !== "1") {
      let n = te.default.win32.join(
          process.env.SystemRoot || "C:\\Windows",
          "System32",
          "WindowsPowerShell",
          "v1.0",
          "powershell.exe",
        ),
        i = (t instanceof Error ? t.message : String(t)).slice(0, 500),
        a = Buffer.from(
          "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show($env:YTM_ERR_MSG, 'YouTube Music \u2014 BitChord', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null",
          "utf16le",
        ).toString("base64");
      try {
        (0, it.spawn)(
          n,
          [
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-STA",
            "-EncodedCommand",
            a,
          ],
          {
            env: {
              ...process.env,
              YTM_ERR_MSG: `Impossible de d\xE9marrer l\u2019application :

${i}`,
            },
            detached: !0,
            windowsHide: !0,
            stdio: "ignore",
          },
        ).unref();
      } catch {}
    } else if (process.platform === "darwin" && process.env.NO_LAUNCH !== "1") {
      let i = (t instanceof Error ? t.message : String(t)).slice(0, 500);
      try {
        (0, it.spawn)(
          "osascript",
          [
            "-e",
            "on run argv",
            "-e",
            'display alert "YouTube Music \u2014 BitChord" message (item 1 of argv) as critical',
            "-e",
            "end run",
            "--",
            `Impossible de d\xE9marrer l\u2019application : ${i}`,
          ],
          { detached: !0, stdio: "ignore" },
        ).unref();
      } catch {}
    }
  }
}
// Server lifecycle is started explicitly by server/index.js
