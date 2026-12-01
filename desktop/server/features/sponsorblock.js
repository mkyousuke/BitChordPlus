"use strict";

const VALID_ID = /^[A-Za-z0-9_-]{6,20}$/;
const ALLOWED_CATS = new Set([
  "music_offtopic",
  "intro",
  "outro",
  "sponsor",
  "selfpromo",
  "interaction",
]);
const CACHE_TTL = 60 * 60 * 1000;

function createSponsorBlockService(core) {
  const { app } = core;
  const cache = new Map();

  app.get("/api/sponsorblock/:videoId", async (req, res) => {
    const videoId = String(req.params.videoId || "").trim();
    if (!VALID_ID.test(videoId)) {
      return res.json({ segments: [] });
    }

    const rawCats = String(req.query.categories || "music_offtopic,intro,outro,sponsor,selfpromo")
      .split(",")
      .map((c) => c.trim())
      .filter((c) => ALLOWED_CATS.has(c));
    const cats = rawCats.length > 0 ? rawCats : ["music_offtopic", "intro", "outro"];
    const key = `${videoId}:${cats.sort().join(",")}`;

    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json({ segments: cached.segments });
    }

    try {
      const qs = new URLSearchParams({
        videoID: videoId,
        categories: JSON.stringify(cats),
      });
      const r = await fetch(`https://sponsor.ajay.app/api/skipSegments?${qs.toString()}`, {
        headers: { "User-Agent": "YTMusicBitChord/3.0" },
        signal: AbortSignal.timeout(4000),
      });

      let segments = [];
      if (r.ok) {
        const list = await r.json().catch(() => []);
        if (Array.isArray(list)) {
          segments = list
            .filter(
              (item) =>
                Array.isArray(item?.segment) &&
                item.segment.length >= 2 &&
                Number(item.segment[1]) > Number(item.segment[0]) + 1,
            )
            .map((item) => ({
              uuid: item.UUID || "",
              category: item.category || "music_offtopic",
              start: Number(item.segment[0]),
              end: Number(item.segment[1]),
            }))
            .sort((a, b) => a.start - b.start);
        }
      }

      if (cache.size > 150) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      cache.set(key, { segments, expiresAt: Date.now() + CACHE_TTL });
      res.json({ segments });
    } catch {
      res.json({ segments: [] });
    }
  });
}

module.exports = { createSponsorBlockService };
