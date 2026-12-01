"use strict";

const crypto = require("node:crypto");

const DEFAULT_API_KEY = "f66d99b311f6d58e14be93a8a6cd8893";
const DEFAULT_API_SECRET = "403541d654c21a4fcd515c9b3eb474d9";
const LASTFM_ENDPOINT = "https://ws.audioscrobbler.com/2.0/";

function signParams(params, secret) {
  const keys = Object.keys(params)
    .filter((k) => k !== "format" && k !== "callback" && params[k] !== undefined && params[k] !== null)
    .sort();
  let str = "";
  for (const k of keys) {
    str += k + String(params[k]);
  }
  str += secret;
  return crypto.createHash("md5").update(str, "utf8").digest("hex");
}

async function callLastfm(params, apiSecret, method = "POST") {
  const signed = {
    ...params,
    api_sig: signParams(params, apiSecret),
    format: "json",
  };
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(signed)) {
    if (v !== undefined && v !== null) body.set(k, String(v));
  }

  let res;
  if (method === "GET") {
    res = await fetch(`${LASTFM_ENDPOINT}?${body.toString()}`, {
      signal: AbortSignal.timeout(8000),
    });
  } else {
    res = await fetch(LASTFM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(8000),
    });
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    throw new Error(json.message || `Erreur Last.fm (${json.error || res.status})`);
  }
  return json;
}

function createLastfmService(core, store) {
  const { app } = core;

  let config = store.getSection("lastfm", {
    enabled: false,
    username: "",
    sessionKey: "",
    apiKey: DEFAULT_API_KEY,
    apiSecret: DEFAULT_API_SECRET,
    scrobblePercent: 50,
  });

  function publicStatus() {
    return {
      enabled: !!config.enabled && !!config.sessionKey,
      connected: !!config.sessionKey,
      username: config.username || "",
      scrobblePercent: Number(config.scrobblePercent || 50),
      hasCustomKey:
        Boolean(config.apiKey && config.apiKey !== DEFAULT_API_KEY),
    };
  }

  app.get("/api/lastfm/status", (_req, res) => {
    res.json(publicStatus());
  });

  app.post("/api/lastfm/auth-token", async (req, res) => {
    try {
      const apiKey = String(req.body?.apiKey || config.apiKey || DEFAULT_API_KEY).trim();
      const apiSecret = String(req.body?.apiSecret || config.apiSecret || DEFAULT_API_SECRET).trim();
      const data = await callLastfm(
        { method: "auth.getToken", api_key: apiKey },
        apiSecret,
        "GET",
      );
      const token = data?.token;
      if (!token) throw new Error("Jeton Last.fm introuvable");
      res.json({
        token,
        authUrl: `https://www.last.fm/api/auth/?api_key=${encodeURIComponent(apiKey)}&token=${encodeURIComponent(token)}`,
      });
    } catch (err) {
      res.status(400).json({ error: err?.message || "Impossible d'obtenir un jeton Last.fm" });
    }
  });

  app.post("/api/lastfm/connect", async (req, res) => {
    try {
      const apiKey = String(req.body?.apiKey || config.apiKey || DEFAULT_API_KEY).trim();
      const apiSecret = String(req.body?.apiSecret || config.apiSecret || DEFAULT_API_SECRET).trim();
      const token = String(req.body?.token || "").trim();
      const username = String(req.body?.username || "").trim();
      const password = String(req.body?.password || "");
      const directSessionKey = String(req.body?.sessionKey || "").trim();

      let session = null;
      if (directSessionKey) {
        session = { key: directSessionKey, name: username || "Utilisateur Last.fm" };
      } else if (token) {
        const data = await callLastfm(
          { method: "auth.getSession", api_key: apiKey, token },
          apiSecret,
          "GET",
        );
        session = data?.session;
      } else if (username && password) {
        const data = await callLastfm(
          {
            method: "auth.getMobileSession",
            api_key: apiKey,
            username,
            password,
          },
          apiSecret,
          "POST",
        );
        session = data?.session;
      } else if (typeof req.body?.enabled === "boolean" || req.body?.scrobblePercent !== undefined) {
        config = store.updateSection("lastfm", {
          ...(typeof req.body?.enabled === "boolean" ? { enabled: req.body.enabled } : {}),
          ...(req.body?.scrobblePercent !== undefined
            ? { scrobblePercent: Math.max(20, Math.min(90, Number(req.body.scrobblePercent) || 50)) }
            : {}),
        });
        return res.json(publicStatus());
      } else {
        throw new Error("Identifiants ou jeton Last.fm manquants");
      }

      if (!session?.key) {
        throw new Error("Autorisation Last.fm non confirmée");
      }

      config = store.updateSection("lastfm", {
        enabled: true,
        username: session.name || username || "Last.fm",
        sessionKey: session.key,
        apiKey,
        apiSecret,
      });

      res.json(publicStatus());
    } catch (err) {
      res.status(400).json({ error: err?.message || "Connexion Last.fm échouée" });
    }
  });

  app.post("/api/lastfm/disconnect", (_req, res) => {
    config = store.updateSection("lastfm", {
      enabled: false,
      username: "",
      sessionKey: "",
    });
    res.json(publicStatus());
  });

  app.post("/api/lastfm/now-playing", async (req, res) => {
    if (!config.enabled || !config.sessionKey) {
      return res.json({ ok: false, skipped: true });
    }
    try {
      const track = req.body?.track;
      const artist = Array.isArray(track?.artists)
        ? track.artists.map((a) => a.name).filter(Boolean).join(", ")
        : String(req.body?.artist || "");
      const title = String(track?.title || req.body?.title || "").trim();
      if (!artist || !title) return res.json({ ok: false, skipped: true });

      const params = {
        method: "track.updateNowPlaying",
        api_key: config.apiKey || DEFAULT_API_KEY,
        sk: config.sessionKey,
        artist,
        track: title,
      };
      if (track?.album?.name) params.album = track.album.name;
      if (track?.duration > 0) params.duration = Math.round(track.duration);

      await callLastfm(params, config.apiSecret || DEFAULT_API_SECRET, "POST");
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({ error: err?.message || "Erreur Last.fm now-playing" });
    }
  });

  app.post("/api/lastfm/scrobble", async (req, res) => {
    if (!config.enabled || !config.sessionKey) {
      return res.json({ ok: false, skipped: true });
    }
    try {
      const track = req.body?.track;
      const artist = Array.isArray(track?.artists)
        ? track.artists.map((a) => a.name).filter(Boolean).join(", ")
        : String(req.body?.artist || "");
      const title = String(track?.title || req.body?.title || "").trim();
      const timestamp = Number(req.body?.timestamp || Math.floor(Date.now() / 1000));
      if (!artist || !title) return res.json({ ok: false, skipped: true });

      const params = {
        method: "track.scrobble",
        api_key: config.apiKey || DEFAULT_API_KEY,
        sk: config.sessionKey,
        artist,
        track: title,
        timestamp,
      };
      if (track?.album?.name) params.album = track.album.name;
      if (track?.duration > 0) params.duration = Math.round(track.duration);

      await callLastfm(params, config.apiSecret || DEFAULT_API_SECRET, "POST");
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({ error: err?.message || "Erreur Last.fm scrobble" });
    }
  });
}

module.exports = { createLastfmService };
