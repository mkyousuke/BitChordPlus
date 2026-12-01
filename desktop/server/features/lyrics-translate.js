"use strict";

const MAX_CACHE = 120;
const SEP = "\n§§§\n";
const SPLIT_PATTERN = /\n?\s*§{2,3}\s*\n?/;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

function parseSingleApiResult(data, lines) {
  const detectedLang = typeof data?.[2] === "string" ? data[2] : "auto";
  let fullTranslated = "";
  let fullRomanized = "";

  if (Array.isArray(data?.[0])) {
    for (const seg of data[0]) {
      if (!Array.isArray(seg)) continue;
      if (typeof seg[0] === "string") fullTranslated += seg[0];
      if (typeof seg[3] === "string") fullRomanized += seg[3];
    }
  }

  const translatedArr = fullTranslated
    ? fullTranslated.split(SPLIT_PATTERN).map((s) => s.trim())
    : lines.map(() => "");
  const romanizedArr = fullRomanized
    ? fullRomanized.split(SPLIT_PATTERN).map((s) => s.trim())
    : lines.map(() => "");

  return {
    detectedLang,
    translations: lines.map((_, idx) => translatedArr[idx] || ""),
    romanizations: lines.map((_, idx) => romanizedArr[idx] || ""),
  };
}

function createLyricsTranslateService(core) {
  const { app } = core;
  const cache = new Map();

  function setCache(key, val) {
    if (cache.has(key)) cache.delete(key);
    cache.set(key, val);
    if (cache.size > MAX_CACHE) {
      const first = cache.keys().next().value;
      if (first) cache.delete(first);
    }
  }

  async function translateChunk(lines, targetLang) {
    const joined = lines.map((l) => String(l || "").replace(/\r?\n/g, " ")).join(SEP);
    const enc = encodeURIComponent(joined);
    const tl = encodeURIComponent(targetLang);

    // 1. Google Translate mobile/at endpoint (supports translation + romanization)
    // 2. Chrome Extension clients5 endpoint
    // 3. GTX endpoint fallback
    const singleUrls = [
      `https://translate.google.com/translate_a/single?client=at&dt=t&dt=rm&sl=auto&tl=${tl}&q=${enc}`,
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&dt=rm&q=${enc}`,
    ];

    for (const url of singleUrls) {
      try {
        const res = await fetch(url, {
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) continue;
        const data = await res.json();
        const parsed = parseSingleApiResult(data, lines);
        if (parsed.translations.some(Boolean) || parsed.romanizations.some(Boolean)) {
          return parsed;
        }
      } catch {}
    }

    // Fallback: clients5.google.com/translate_a/t
    try {
      const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${tl}&q=${enc}`;
      const res = await fetch(url, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        const first = Array.isArray(data) ? data[0] : null;
        const translatedText = Array.isArray(first) ? String(first[0] || "") : String(first || "");
        const detectedLang = Array.isArray(first) && typeof first[1] === "string" ? first[1] : "auto";
        if (translatedText) {
          const parts = translatedText.split(SPLIT_PATTERN).map((s) => s.trim());
          return {
            detectedLang,
            translations: lines.map((_, idx) => parts[idx] || ""),
            romanizations: lines.map(() => ""),
          };
        }
      }
    } catch {}

    // Final fallback: MyMemory public API
    try {
      const srcPair = targetLang === "en" ? "fr|en" : `en|${tl}`;
      const url = `https://api.mymemory.translated.net/get?q=${enc}&langpair=${srcPair}`;
      const res = await fetch(url, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        const txt = String(data?.responseData?.translatedText || "");
        if (txt) {
          const parts = txt.split(SPLIT_PATTERN).map((s) => s.trim());
          return {
            detectedLang: "auto",
            translations: lines.map((_, idx) => parts[idx] || ""),
            romanizations: lines.map(() => ""),
          };
        }
      }
    } catch {}

    throw new Error("Tous les fournisseurs de traduction sont temporairement indisponibles");
  }

  app.post("/api/lyrics/translate", async (req, res) => {
    try {
      const lines = Array.isArray(req.body?.lines)
        ? req.body.lines.map((l) => String(l || ""))
        : [];
      const targetLang =
        String(req.body?.targetLang || "fr")
          .trim()
          .toLowerCase()
          .replace(/[^a-z-]/g, "")
          .slice(0, 10) || "fr";
      const videoId = String(req.body?.videoId || "").trim();

      if (lines.length === 0) {
        return res.json({ translations: [], romanizations: [], detectedLang: "auto" });
      }

      const cacheKey = `${videoId}:${targetLang}:${lines.length}:${lines[0]?.slice(0, 24)}`;
      if (cache.has(cacheKey)) {
        const hit = cache.get(cacheKey);
        cache.delete(cacheKey);
        cache.set(cacheKey, hit);
        return res.json(hit);
      }

      const chunks = [];
      let cur = [];
      let curLen = 0;
      for (const line of lines) {
        const addLen = line.length + SEP.length;
        if (cur.length > 0 && (curLen + addLen > 2000 || cur.length >= 24)) {
          chunks.push(cur);
          cur = [];
          curLen = 0;
        }
        cur.push(line);
        curLen += addLen;
      }
      if (cur.length > 0) chunks.push(cur);

      const translations = [];
      const romanizations = [];
      let detectedLang = "auto";

      for (const chunk of chunks) {
        const part = await translateChunk(chunk, targetLang);
        if (detectedLang === "auto" && part.detectedLang) {
          detectedLang = part.detectedLang;
        }
        translations.push(...part.translations);
        romanizations.push(...part.romanizations);
      }

      const result = { translations, romanizations, detectedLang, targetLang };
      setCache(cacheKey, result);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err?.message || "Impossible de traduire les paroles",
      });
    }
  });
}

module.exports = { createLyricsTranslateService };
