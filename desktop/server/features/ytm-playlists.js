"use strict";

function cleanPlaylistId(id) {
  return String(id || "").trim().replace(/^VL/, "");
}

function createYtmPlaylistsService(core) {
  const { app, getAuthContext, innertubeMusic } = core;

  app.post("/api/ytm/playlists/create", async (req, res) => {
    try {
      const auth = getAuthContext(req);
      if (!auth?.cookie) {
        return res.status(401).json({ error: "Connexion Google requise pour créer une playlist YouTube Music" });
      }
      const title = String(req.body?.title || "").trim();
      if (!title) {
        return res.status(400).json({ error: "Le titre de la playlist est requis" });
      }
      const description = String(req.body?.description || "").trim();
      const privacy = ["PUBLIC", "UNLISTED", "PRIVATE"].includes(req.body?.privacyStatus)
        ? req.body.privacyStatus
        : "PRIVATE";
      const videoIds = Array.isArray(req.body?.videoIds)
        ? req.body.videoIds.map((id) => String(id || "").trim()).filter(Boolean)
        : [];

      const data = await innertubeMusic(
        "playlist/create",
        {
          title,
          description,
          privacyStatus: privacy,
          ...(videoIds.length > 0 ? { videoIds } : {}),
        },
        auth,
      );

      const playlistId = data?.playlistId || data?.id || null;
      if (!playlistId) {
        return res.status(502).json({ error: "YouTube Music n'a pas renvoyé d'identifiant de playlist" });
      }
      res.json({ ok: true, playlistId, title });
    } catch (err) {
      res.status(err?.status || 502).json({
        error: err?.message || "Impossible de créer la playlist sur YouTube Music",
      });
    }
  });

  app.post("/api/ytm/playlists/add", async (req, res) => {
    try {
      const auth = getAuthContext(req);
      if (!auth?.cookie) {
        return res.status(401).json({ error: "Connexion Google requise" });
      }
      const playlistId = cleanPlaylistId(req.body?.playlistId);
      const videoIds = Array.isArray(req.body?.videoIds)
        ? req.body.videoIds.map((id) => String(id || "").trim()).filter(Boolean)
        : [];
      if (!playlistId || videoIds.length === 0) {
        return res.status(400).json({ error: "Playlist ou pistes manquantes" });
      }

      const actions = videoIds.map((vid) => ({
        action: "ACTION_ADD_VIDEO",
        addedVideoId: vid,
      }));
      const data = await innertubeMusic(
        "browse/edit_playlist",
        { playlistId, actions },
        auth,
      );

      res.json({
        ok: data?.status === "STATUS_SUCCEEDED" || Boolean(data?.playlistEditResults),
        added: videoIds.length,
        playlistId,
      });
    } catch (err) {
      res.status(err?.status || 502).json({
        error: err?.message || "Impossible d'ajouter les titres à la playlist YouTube Music",
      });
    }
  });

  app.post("/api/ytm/playlists/remove", async (req, res) => {
    try {
      const auth = getAuthContext(req);
      if (!auth?.cookie) {
        return res.status(401).json({ error: "Connexion Google requise" });
      }
      const playlistId = cleanPlaylistId(req.body?.playlistId);
      const videoId = String(req.body?.videoId || "").trim();
      const setVideoId = String(req.body?.setVideoId || "").trim();
      if (!playlistId || !videoId) {
        return res.status(400).json({ error: "Paramètres manquants" });
      }

      const action = {
        action: "ACTION_REMOVE_VIDEO",
        removedVideoId: videoId,
      };
      if (setVideoId) action.setVideoId = setVideoId;

      const data = await innertubeMusic(
        "browse/edit_playlist",
        { playlistId, actions: [action] },
        auth,
      );
      res.json({
        ok: data?.status === "STATUS_SUCCEEDED" || Boolean(data?.playlistEditResults),
      });
    } catch (err) {
      res.status(err?.status || 502).json({
        error: err?.message || "Impossible de retirer le titre de la playlist",
      });
    }
  });

  app.post("/api/ytm/playlists/delete", async (req, res) => {
    try {
      const auth = getAuthContext(req);
      if (!auth?.cookie) {
        return res.status(401).json({ error: "Connexion Google requise" });
      }
      const playlistId = cleanPlaylistId(req.body?.playlistId);
      if (!playlistId) {
        return res.status(400).json({ error: "Identifiant de playlist manquant" });
      }
      await innertubeMusic("playlist/delete", { playlistId }, auth);
      res.json({ ok: true, playlistId });
    } catch (err) {
      res.status(err?.status || 502).json({
        error: err?.message || "Impossible de supprimer la playlist sur YouTube Music",
      });
    }
  });
}

module.exports = { createYtmPlaylistsService };
