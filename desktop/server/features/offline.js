"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { patchFragmentedMp4Header } = require("./mp4-fmp4-fix.js");

const VALID_ID = /^[A-Za-z0-9_-]{6,20}$/;

function safeId(videoId) {
  const id = String(videoId || "").trim();
  return VALID_ID.test(id) ? id : null;
}

function getDownloadsDir(getAppDataDir) {
  return path.join(getAppDataDir(), "downloads");
}

function getManifestPath(getAppDataDir) {
  return path.join(getDownloadsDir(getAppDataDir), "manifest.json");
}

function readManifest(getAppDataDir) {
  const manifestPath = getManifestPath(getAppDataDir);
  try {
    if (!fs.existsSync(manifestPath)) return { items: {} };
    const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    return parsed && typeof parsed.items === "object" && parsed.items
      ? parsed
      : { items: {} };
  } catch {
    return { items: {} };
  }
}

function writeManifestAtomic(getAppDataDir, data) {
  const dir = getDownloadsDir(getAppDataDir);
  fs.mkdirSync(dir, { recursive: true });
  const target = getManifestPath(getAppDataDir);
  const tmp = `${target}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  try {
    fs.renameSync(tmp, target);
  } catch {
    fs.rmSync(tmp, { force: true });
    fs.writeFileSync(target, JSON.stringify(data, null, 2), "utf8");
  }
}

function extForMime(mime) {
  const m = String(mime || "").toLowerCase();
  if (m.includes("webm") || m.includes("opus")) return "webm";
  if (m.includes("ogg")) return "ogg";
  return "m4a";
}

function mimeForExt(ext) {
  if (ext === ".webm") return 'audio/webm; codecs="opus"';
  if (ext === ".ogg") return "audio/ogg";
  return 'audio/mp4; codecs="mp4a.40.2"';
}

const MAC_SAFARI_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15";

function pickDownloadUa(reqUa) {
  const ua = String(reqUa || "").trim();
  if (ua) return ua;
  return process.platform === "darwin" ? MAC_SAFARI_UA : "";
}

function createOfflineService(core) {
  const { app, getAppDataDir, proxyArtAllowlist } = core;
  const activeJobs = new Map();
  let streamEngineRef = null;

  function setStreamEngine(engine) {
    streamEngineRef = engine;
  }

  function getOfflineFile(videoId) {
    const id = safeId(videoId);
    if (!id) return null;
    const manifest = readManifest(getAppDataDir);
    const entry = manifest.items[id];
    if (!entry || !entry.fileName) return null;
    const filePath = path.join(getDownloadsDir(getAppDataDir), entry.fileName);
    try {
      const st = fs.statSync(filePath);
      if (!st.isFile() || st.size <= 0) return null;
      return {
        ...entry,
        filePath,
        sizeBytes: st.size,
        mime: entry.mime || mimeForExt(path.extname(filePath).toLowerCase()),
      };
    } catch {
      return null;
    }
  }

  function listItems() {
    const manifest = readManifest(getAppDataDir);
    const dir = getDownloadsDir(getAppDataDir);
    const items = [];
    let totalBytes = 0;
    let dirty = false;

    for (const [id, entry] of Object.entries(manifest.items)) {
      if (!entry || !entry.fileName) {
        delete manifest.items[id];
        dirty = true;
        continue;
      }
      const fp = path.join(dir, entry.fileName);
      try {
        const st = fs.statSync(fp);
        if (!st.isFile() || st.size <= 0) {
          delete manifest.items[id];
          dirty = true;
          continue;
        }
        totalBytes += st.size;
        items.push({
          ...entry,
          sizeBytes: st.size,
          hasLocalArt: !!(entry.artFileName && fs.existsSync(path.join(dir, entry.artFileName))),
        });
      } catch {
        delete manifest.items[id];
        dirty = true;
      }
    }

    if (dirty) {
      try {
        writeManifestAtomic(getAppDataDir, manifest);
      } catch {}
    }

    items.sort((a, b) => Number(b.downloadedAt || 0) - Number(a.downloadedAt || 0));
    return { items, totalBytes };
  }

  async function downloadTrack(track, userAgent = "") {
    const id = safeId(track?.id || track?.videoId);
    if (!id) throw new Error("Identifiant de piste invalide");

    const existing = getOfflineFile(id);
    if (existing) {
      activeJobs.set(id, {
        videoId: id,
        title: track.title || existing.title,
        status: "done",
        progress: 100,
        bytesLoaded: existing.sizeBytes,
        totalBytes: existing.sizeBytes,
      });
      return existing;
    }

    const currentJob = activeJobs.get(id);
    if (currentJob && (currentJob.status === "queued" || currentJob.status === "downloading")) {
      return currentJob;
    }

    const ua = pickDownloadUa(userAgent);
    const job = {
      videoId: id,
      title: String(track?.title || "Titre inconnu"),
      artists: Array.isArray(track?.artists) ? track.artists : [],
      status: "queued",
      progress: 0,
      bytesLoaded: 0,
      totalBytes: 0,
      error: null,
    };
    activeJobs.set(id, job);

    (async () => {
      try {
        if (!streamEngineRef) throw new Error("Moteur de flux non initialisé");
        job.status = "downloading";
        const resolved = await streamEngineRef.resolveDirectStream(id, ua, true);
        if (!resolved || !resolved.url) {
          throw new Error("Aucun flux audio direct disponible pour ce titre");
        }

        const dir = getDownloadsDir(getAppDataDir);
        fs.mkdirSync(dir, { recursive: true });
        const ext = extForMime(resolved.mime);
        const fileName = `${id}.${ext}`;
        const finalPath = path.join(dir, fileName);
        const tmpPath = `${finalPath}.part-${process.pid}`;

        const res = await fetch(resolved.url, {
          signal: AbortSignal.timeout(120000),
        });
        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status} lors du téléchargement audio`);
        }

        const total = Number(res.headers.get("content-length") || resolved.contentLength || 0);
        job.totalBytes = Number.isFinite(total) ? total : 0;

        const out = fs.createWriteStream(tmpPath);
        const reader = res.body.getReader();
        let loaded = 0;

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.length > 0) {
              loaded += value.length;
              job.bytesLoaded = loaded;
              if (job.totalBytes > 0) {
                job.progress = Math.min(99, Math.round((loaded / job.totalBytes) * 100));
              }
              if (!out.write(value)) {
                await new Promise((r) => out.once("drain", r));
              }
            }
          }
          await new Promise((r, rej) => {
            out.end(r);
            out.once("error", rej);
          });
        } catch (err) {
          try {
            out.destroy();
          } catch {}
          try {
            fs.rmSync(tmpPath, { force: true });
          } catch {}
          throw err;
        }

        if (ext === "m4a") {
          let patchFd = null;
          try {
            const probeSize = Math.min(8192, loaded);
            if (probeSize >= 24) {
              const probeBuf = Buffer.alloc(probeSize);
              patchFd = fs.openSync(tmpPath, "r+");
              const nRead = fs.readSync(patchFd, probeBuf, 0, probeSize, 0);
              const patched = patchFragmentedMp4Header(probeBuf.subarray(0, nRead));
              if (patched.patched && patched.headerBytes) {
                fs.writeSync(patchFd, patched.headerBytes, 0, patched.headerBytes.length, 0);
              }
            }
          } catch {
            // Stream overlay also repairs at playback time
          } finally {
            if (patchFd !== null) {
              try {
                fs.closeSync(patchFd);
              } catch {}
            }
          }
        }

        fs.renameSync(tmpPath, finalPath);

        // Save cover art locally if allowlisted
        let artFileName = null;
        const thumbs = Array.isArray(track?.thumbs) ? track.thumbs : [];
        const rawArtUrl = thumbs[thumbs.length - 1]?.url || "";
        const safeArtUrl = rawArtUrl ? proxyArtAllowlist(rawArtUrl) : null;
        if (safeArtUrl) {
          try {
            const artRes = await fetch(safeArtUrl.toString(), {
              headers: { "User-Agent": "Mozilla/5.0", Referer: "https://music.youtube.com/" },
              signal: AbortSignal.timeout(10000),
            });
            if (artRes.ok) {
              const buf = Buffer.from(await artRes.arrayBuffer());
              if (buf.length > 0) {
                artFileName = `${id}.jpg`;
                fs.writeFileSync(path.join(dir, artFileName), buf);
              }
            }
          } catch {}
        }

        const manifest = readManifest(getAppDataDir);
        manifest.items[id] = {
          id,
          title: String(track?.title || "Sans titre"),
          artists: Array.isArray(track?.artists) ? track.artists : [],
          album: track?.album || null,
          duration: Number(track?.duration || Math.round((resolved.durationMs || 0) / 1000) || 0),
          thumbs: Array.isArray(track?.thumbs) ? track.thumbs : [],
          fileName,
          artFileName,
          mime: resolved.mime,
          codec: resolved.codec || null,
          bitrate: resolved.bitrate || null,
          loudnessDb: typeof resolved.loudnessDb === "number" ? resolved.loudnessDb : null,
          sizeBytes: loaded,
          downloadedAt: Date.now(),
        };
        writeManifestAtomic(getAppDataDir, manifest);

        job.status = "done";
        job.progress = 100;
        job.bytesLoaded = loaded;
        job.totalBytes = loaded;
      } catch (err) {
        job.status = "error";
        job.error = err?.message || "Échec du téléchargement";
      }
    })();

    return job;
  }

  function removeTrack(videoId) {
    const id = safeId(videoId);
    if (!id) return false;
    const dir = getDownloadsDir(getAppDataDir);
    const manifest = readManifest(getAppDataDir);
    const entry = manifest.items[id];
    if (entry) {
      if (entry.fileName) {
        try {
          fs.rmSync(path.join(dir, entry.fileName), { force: true });
        } catch {}
      }
      if (entry.artFileName) {
        try {
          fs.rmSync(path.join(dir, entry.artFileName), { force: true });
        } catch {}
      }
      delete manifest.items[id];
      writeManifestAtomic(getAppDataDir, manifest);
    }
    activeJobs.delete(id);
    return true;
  }

  function clearAll() {
    const dir = getDownloadsDir(getAppDataDir);
    try {
      if (fs.existsSync(dir)) {
        for (const f of fs.readdirSync(dir)) {
          fs.rmSync(path.join(dir, f), { force: true, recursive: true });
        }
      }
    } catch {}
    activeJobs.clear();
    writeManifestAtomic(getAppDataDir, { items: {} });
  }

  // Register routes
  app.get("/api/offline/list", (_req, res) => {
    res.json(listItems());
  });

  app.get("/api/offline/status", (_req, res) => {
    res.json({ jobs: Array.from(activeJobs.values()) });
  });

  app.post("/api/offline/download", async (req, res) => {
    try {
      const track = req.body?.track;
      const result = await downloadTrack(track, req.header("user-agent") || "");
      res.json({ ok: true, job: result });
    } catch (err) {
      res.status(400).json({ error: err?.message || "Requête invalide" });
    }
  });

  app.get("/api/offline/art/:videoId", (req, res) => {
    const id = safeId(req.params.videoId);
    if (!id) return res.status(400).end();
    const manifest = readManifest(getAppDataDir);
    const entry = manifest.items[id];
    if (!entry?.artFileName) return res.status(404).end();
    const fp = path.join(getDownloadsDir(getAppDataDir), entry.artFileName);
    if (!fs.existsSync(fp)) return res.status(404).end();
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=86400");
    fs.createReadStream(fp).pipe(res);
  });

  app.delete("/api/offline/:videoId", (req, res) => {
    const ok = removeTrack(req.params.videoId);
    res.json({ ok });
  });

  app.delete("/api/offline", (_req, res) => {
    clearAll();
    res.json({ ok: true });
  });

  return {
    getOfflineFile,
    setStreamEngine,
    listItems,
  };
}

module.exports = { createOfflineService };
