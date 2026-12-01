"use strict";

const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const crypto = require("node:crypto");

const DEFAULT_CLIENT_ID = "1521756469433991299";
const DEFAULT_FALLBACK_IMAGE =
  "https://raw.githubusercontent.com/kushagrasinghx/BitChord/main/app/src/main/ic_launcher-playstore.png";

const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;

function getDiscordIpcPaths(platform = process.platform, env = process.env) {
  const paths = [];
  if (platform === "win32") {
    for (let i = 0; i < 10; i += 1) {
      paths.push(`\\\\.\\pipe\\discord-ipc-${i}`);
    }
    return paths;
  }

  const dirs = [];
  for (const raw of [env?.XDG_RUNTIME_DIR, env?.TMPDIR, env?.TMP, env?.TEMP, "/tmp"]) {
    const cleaned = String(raw || "").trim().replace(/\/+$/, "");
    if (cleaned && !dirs.includes(cleaned)) dirs.push(cleaned);
  }

  for (const dir of dirs) {
    for (let i = 0; i < 10; i += 1) {
      const direct = path.posix.join(dir, `discord-ipc-${i}`);
      if (!paths.includes(direct)) paths.push(direct);
      const flatpak = path.posix.join(dir, "app", "com.discordapp.Discord", `discord-ipc-${i}`);
      if (!paths.includes(flatpak)) paths.push(flatpak);
    }
  }
  return paths;
}

function encodeIpcFrame(op, payload) {
  const jsonBuf = Buffer.from(JSON.stringify(payload), "utf8");
  const header = Buffer.alloc(8);
  header.writeInt32LE(op, 0);
  header.writeInt32LE(jsonBuf.length, 4);
  return Buffer.concat([header, jsonBuf]);
}

function createDiscordRpcService(core, store) {
  const { app, onShutdownRegister } = core;

  let config = store.getSection("discord", {
    enabled: true,
    clientId: DEFAULT_CLIENT_ID,
    showTimestamps: true,
    showCover: true,
  });

  let socket = null;
  let handshakeDone = false;
  let connecting = false;
  let lastError = null;
  let lastConnectAttempt = 0;
  let lastActivityPayload = null;
  let rxBuffer = Buffer.alloc(0);

  function closeSocket() {
    handshakeDone = false;
    connecting = false;
    rxBuffer = Buffer.alloc(0);
    if (socket) {
      try {
        socket.removeAllListeners();
        socket.destroy();
      } catch {}
      socket = null;
    }
  }

  function sendFrame(op, payload) {
    if (!socket || socket.destroyed || !socket.writable) return false;
    try {
      socket.write(encodeIpcFrame(op, payload));
      return true;
    } catch {
      closeSocket();
      return false;
    }
  }

  function tryConnectPipe(idx = 0, candidates = null) {
    const list = candidates || getDiscordIpcPaths();
    return new Promise((resolve) => {
      if (idx >= list.length) {
        return resolve(null);
      }
      const ipcPath = list[idx];
      if (process.platform !== "win32" && !fs.existsSync(ipcPath)) {
        tryConnectPipe(idx + 1, list).then(resolve);
        return;
      }
      const sock = net.createConnection(ipcPath);
      const timer = setTimeout(() => {
        sock.destroy();
        tryConnectPipe(idx + 1, list).then(resolve);
      }, 450);

      sock.once("connect", () => {
        clearTimeout(timer);
        resolve(sock);
      });
      sock.once("error", () => {
        clearTimeout(timer);
        sock.destroy();
        tryConnectPipe(idx + 1, list).then(resolve);
      });
    });
  }

  async function ensureConnected() {
    if (!config.enabled) return false;
    if (socket && handshakeDone && !socket.destroyed) return true;
    if (connecting) return false;
    if (Date.now() - lastConnectAttempt < 12000) return false;

    connecting = true;
    lastConnectAttempt = Date.now();
    try {
      const sock = await tryConnectPipe(0);
      if (!sock) {
        lastError = "Discord non détecté";
        connecting = false;
        return false;
      }

      socket = sock;
      handshakeDone = false;
      rxBuffer = Buffer.alloc(0);

      sock.on("data", (chunk) => {
        rxBuffer = Buffer.concat([rxBuffer, chunk]);
        while (rxBuffer.length >= 8) {
          const op = rxBuffer.readInt32LE(0);
          const len = rxBuffer.readInt32LE(4);
          if (len < 0 || len > 1024 * 1024) {
            closeSocket();
            return;
          }
          if (rxBuffer.length < 8 + len) return;
          const bodyStr = rxBuffer.subarray(8, 8 + len).toString("utf8");
          rxBuffer = rxBuffer.subarray(8 + len);
          try {
            const msg = JSON.parse(bodyStr);
            if (op === OP_CLOSE) {
              lastError = msg?.message || "Connexion fermée par Discord";
              closeSocket();
              return;
            }
            if (msg?.evt === "READY") {
              handshakeDone = true;
              lastError = null;
              if (lastActivityPayload) {
                sendActivityRaw(lastActivityPayload);
              }
            } else if (msg?.evt === "ERROR") {
              lastError = msg?.data?.message || "Erreur Discord RPC";
            }
          } catch {}
        }
      });

      sock.on("error", (err) => {
        lastError = err?.message || "Erreur pipe Discord";
        closeSocket();
      });
      sock.on("close", () => {
        closeSocket();
      });

      const clientId = String(config.clientId || DEFAULT_CLIENT_ID).trim() || DEFAULT_CLIENT_ID;
      sendFrame(OP_HANDSHAKE, { v: 1, client_id: clientId });
      connecting = false;
      return true;
    } catch (err) {
      lastError = err?.message || "Impossible de contacter Discord";
      connecting = false;
      return false;
    }
  }

  function buildActivity(info) {
    if (!info || !info.track || !info.playing) return null;
    const track = info.track;
    const title = String(track.title || "YouTube Music").slice(0, 128);
    const artists = Array.isArray(track.artists)
      ? track.artists.map((a) => a.name).filter(Boolean).join(", ")
      : "";
    const state = (artists || track.album?.name || "YouTube Music — BitChord").slice(0, 128);

    const activity = {
      type: 2, // Listening
      details: title.length >= 2 ? title : `${title} `,
      state: state.length >= 2 ? state : "YouTube Music",
      instance: false,
    };

    if (config.showTimestamps && Number.isFinite(info.durationSec) && info.durationSec > 0) {
      const nowSec = Math.floor(Date.now() / 1000);
      const pos = Math.max(0, Math.floor(Number(info.positionSec || 0)));
      const dur = Math.max(1, Math.floor(info.durationSec));
      const start = nowSec - pos;
      activity.timestamps = {
        start,
        end: start + dur,
      };
    }

    if (config.showCover) {
      const thumbs = Array.isArray(track.thumbs) ? track.thumbs : [];
      const rawUrl = thumbs[thumbs.length - 1]?.url || "";
      const safeImg =
        rawUrl && /^https:\/\//i.test(rawUrl) ? rawUrl : DEFAULT_FALLBACK_IMAGE;
      activity.assets = {
        large_image: safeImg,
        large_text: String(track.album?.name || "YouTube Music — BitChord").slice(0, 128),
      };
    }

    if (track.id && /^[A-Za-z0-9_-]{6,20}$/.test(track.id)) {
      activity.buttons = [
        {
          label: "Écouter sur YouTube Music",
          url: `https://music.youtube.com/watch?v=${track.id}`,
        },
      ];
    }

    return activity;
  }

  function sendActivityRaw(activity) {
    if (!socket || !handshakeDone) return false;
    return sendFrame(OP_FRAME, {
      cmd: "SET_ACTIVITY",
      args: {
        pid: process.pid,
        activity: activity || undefined,
      },
      nonce: crypto.randomUUID(),
    });
  }

  async function updatePresence(info) {
    if (!config.enabled) return;
    const activity = buildActivity(info);
    lastActivityPayload = activity;
    const connected = await ensureConnected();
    if (connected && handshakeDone) {
      sendActivityRaw(activity);
    }
  }

  function clearPresence() {
    lastActivityPayload = null;
    if (socket && handshakeDone) {
      sendActivityRaw(null);
    }
  }

  onShutdownRegister(() => {
    clearPresence();
    closeSocket();
  });

  app.get("/api/rpc/status", (_req, res) => {
    res.json({
      enabled: !!config.enabled,
      connected: !!(socket && handshakeDone && !socket.destroyed),
      clientId: config.clientId || DEFAULT_CLIENT_ID,
      showTimestamps: config.showTimestamps !== false,
      showCover: config.showCover !== false,
      error: config.enabled ? lastError : null,
    });
  });

  app.post("/api/rpc/config", async (req, res) => {
    const patch = {};
    if (typeof req.body?.enabled === "boolean") patch.enabled = req.body.enabled;
    if (typeof req.body?.showTimestamps === "boolean")
      patch.showTimestamps = req.body.showTimestamps;
    if (typeof req.body?.showCover === "boolean") patch.showCover = req.body.showCover;
    if (typeof req.body?.clientId === "string") {
      const cleaned = req.body.clientId.trim();
      patch.clientId = cleaned || DEFAULT_CLIENT_ID;
    }

    const clientChanged =
      patch.clientId && patch.clientId !== config.clientId;
    config = store.updateSection("discord", patch);

    if (!config.enabled) {
      clearPresence();
      closeSocket();
      lastError = null;
    } else if (clientChanged) {
      closeSocket();
      lastConnectAttempt = 0;
      await ensureConnected();
    } else {
      lastConnectAttempt = 0;
      await ensureConnected();
    }

    res.json({
      enabled: !!config.enabled,
      connected: !!(socket && handshakeDone && !socket.destroyed),
      clientId: config.clientId || DEFAULT_CLIENT_ID,
      showTimestamps: config.showTimestamps !== false,
      showCover: config.showCover !== false,
      error: config.enabled ? lastError : null,
    });
  });

  app.post("/api/rpc/update", async (req, res) => {
    await updatePresence(req.body || {});
    res.json({
      ok: true,
      connected: !!(socket && handshakeDone && !socket.destroyed),
    });
  });

  app.post("/api/rpc/clear", (_req, res) => {
    clearPresence();
    res.json({ ok: true });
  });

  return { updatePresence, clearPresence };
}

module.exports = { createDiscordRpcService, getDiscordIpcPaths };
