"use strict";

function extractSpotifyId(inputUrl) {
  const m = String(inputUrl || "").match(
    /open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track)\/([A-Za-z0-9]+)/i,
  );
  if (!m) return null;
  return { kind: m[1].toLowerCase(), id: m[2] };
}

function findTrackCandidatesInYtmSearch(json) {
  const items = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const el of node) walk(el);
      return;
    }
    if (node.musicResponsiveListItemRenderer) {
      items.push(node.musicResponsiveListItemRenderer);
    }
    for (const v of Object.values(node)) {
      if (v && typeof v === "object") walk(v);
    }
  };
  walk(json);
  return items;
}

function parseYtmRendererToTrack(renderer) {
  const videoId =
    renderer?.playlistItemData?.videoId ||
    renderer?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
      ?.playNavigationEndpoint?.watchEndpoint?.videoId;
  if (!videoId || typeof videoId !== "string") return null;

  const cols = Array.isArray(renderer?.flexColumns) ? renderer.flexColumns : [];
  const getRuns = (colIdx) =>
    cols[colIdx]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];

  const titleRuns = getRuns(0);
  const title = titleRuns.map((r) => r.text).join("").trim();
  if (!title) return null;

  const metaRuns = getRuns(1);
  const artists = [];
  let duration = 0;
  let album = null;

  for (const r of metaRuns) {
    const t = String(r?.text || "").trim();
    if (!t || t === "•" || t === "·" || t === ",") continue;
    const durMatch = t.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
    if (durMatch) {
      duration = durMatch[3]
        ? Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3])
        : Number(durMatch[1]) * 60 + Number(durMatch[2]);
      continue;
    }
    const browseId = r?.navigationEndpoint?.browseEndpoint?.browseId || "";
    if (browseId.startsWith("MPRE")) {
      album = { id: browseId, name: t };
    } else if (browseId.startsWith("UC") || artists.length === 0) {
      if (!/^(Titre|Chanson|Song|Vidéo|Video)$/i.test(t)) {
        artists.push({ name: t, id: browseId || undefined });
      }
    }
  }

  const thumbs =
    renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  return {
    id: videoId,
    title,
    artists: artists.length > 0 ? artists : [{ name: "Artiste inconnu" }],
    album,
    duration,
    thumbs: Array.isArray(thumbs) ? thumbs : [],
  };
}

async function resolveTracksOnYtm(items, innertubeMusic, auth) {
  const matched = [];
  const unmatched = [];
  const list = items.slice(0, 60); // cap at 60 per import batch for speed

  const concurrency = 4;
  let idx = 0;

  async function worker() {
    while (idx < list.length) {
      const current = list[idx++];
      const title = String(current?.title || "").trim();
      const artist = String(current?.artist || "").trim();
      if (!title) continue;
      const query = `${title} ${artist}`.trim();
      try {
        // EgWKAQIIAWoKEAoQCRADEAQQBQ%3D%3D = Songs filter on YTM
        const data = await innertubeMusic(
          "search",
          { query, params: "EgWKAQIIAWoKEAoQCRADEAQQBQ%3D%3D" },
          auth,
        );
        const renderers = findTrackCandidatesInYtmSearch(data);
        let foundTrack = null;
        for (const r of renderers) {
          const parsed = parseYtmRendererToTrack(r);
          if (parsed) {
            foundTrack = parsed;
            break;
          }
        }
        if (!foundTrack) {
          const fallbackData = await innertubeMusic("search", { query }, auth);
          for (const r of findTrackCandidatesInYtmSearch(fallbackData)) {
            const parsed = parseYtmRendererToTrack(r);
            if (parsed) {
              foundTrack = parsed;
              break;
            }
          }
        }
        if (foundTrack) matched.push(foundTrack);
        else unmatched.push({ title, artist });
      } catch {
        unmatched.push({ title, artist });
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { matched, unmatched };
}

function createImportExportService(core) {
  const { app, getAuthContext, innertubeMusic } = core;

  app.post("/api/import/spotify", async (req, res) => {
    try {
      const parsed = extractSpotifyId(req.body?.url);
      if (!parsed) {
        return res.status(400).json({
          error: "URL Spotify invalide. Exemple : https://open.spotify.com/playlist/...",
        });
      }

      const embedUrl = `https://open.spotify.com/embed/${parsed.kind}/${parsed.id}`;
      const htmlRes = await fetch(embedUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
          "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
        },
        signal: AbortSignal.timeout(12000),
      });
      if (!htmlRes.ok) {
        return res.status(502).json({
          error: `Impossible de lire la playlist Spotify (HTTP ${htmlRes.status})`,
        });
      }
      const html = await htmlRes.text();
      const nextMatch = html.match(
        /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/,
      );
      if (!nextMatch?.[1]) {
        return res.status(502).json({
          error: "Impossible d'extraire les titres de cette page Spotify (playlist privée ou format modifié)",
        });
      }

      const nextJson = JSON.parse(nextMatch[1]);
      const entity = nextJson?.props?.pageProps?.state?.data?.entity || {};
      const playlistTitle = String(entity.name || entity.title || "Playlist Spotify importée");
      const rawTracks = Array.isArray(entity.trackList) ? entity.trackList : [];
      if (rawTracks.length === 0) {
        return res.status(404).json({ error: "Aucun titre trouvé dans cette playlist Spotify" });
      }

      const candidates = rawTracks.map((t) => ({
        title: String(t.title || t.name || ""),
        artist: String(t.subtitle || "").replace(/,\s*/g, " "),
      }));

      const auth = getAuthContext(req);
      const { matched, unmatched } = await resolveTracksOnYtm(
        candidates,
        innertubeMusic,
        auth,
      );

      res.json({
        title: playlistTitle,
        totalSource: rawTracks.length,
        matched,
        unmatched,
      });
    } catch (err) {
      res.status(502).json({
        error: err?.message || "Échec de l'import Spotify",
      });
    }
  });

  app.post("/api/import/resolve-tracks", async (req, res) => {
    try {
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      if (items.length === 0) {
        return res.status(400).json({ error: "Liste de titres vide" });
      }
      const auth = getAuthContext(req);
      const { matched, unmatched } = await resolveTracksOnYtm(
        items,
        innertubeMusic,
        auth,
      );
      res.json({ matched, unmatched });
    } catch (err) {
      res.status(502).json({ error: err?.message || "Erreur lors de la résolution" });
    }
  });
}

module.exports = { createImportExportService };
