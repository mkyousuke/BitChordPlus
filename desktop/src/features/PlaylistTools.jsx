import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownUp, Check, ChevronDown, CopyCheck, Download, FileUp, LoaderCircle, Sparkles, Upload, X } from "lucide-react";
import { useApp } from "../core/app-context.js";
import { notifyLibraryCatalogMutated } from "./FirebaseLibrarySync.js";

export function sortAndFilterPlaylistTracks(tracks, sortBy, dedupe) {
  if (!Array.isArray(tracks)) return [];
  let out = [...tracks];

  if (dedupe) {
    const seen = new Set();
    out = out.filter((tr) => {
      const key = `${(tr.title || "").toLowerCase().trim()}::${((tr.artists || [])[0]?.name || "").toLowerCase().trim()}`;
      if (seen.has(key) || seen.has(tr.id)) return false;
      seen.add(key);
      if (tr.id) seen.add(tr.id);
      return true;
    });
  }

  if (sortBy === "title") {
    out.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "fr"));
  } else if (sortBy === "artist") {
    out.sort((a, b) =>
      String(a.artists?.[0]?.name || "").localeCompare(String(b.artists?.[0]?.name || ""), "fr"),
    );
  } else if (sortBy === "duration_asc") {
    out.sort((a, b) => (a.duration || 0) - (b.duration || 0));
  } else if (sortBy === "duration_desc") {
    out.sort((a, b) => (b.duration || 0) - (a.duration || 0));
  }

  return out;
}

const PLAYLIST_SORT_OPTIONS = [
  { id: "default", label: "Ordre d’origine" },
  { id: "title", label: "Titre (A–Z)" },
  { id: "artist", label: "Artiste (A–Z)" },
  { id: "duration_asc", label: "Durée (croissante)" },
  { id: "duration_desc", label: "Durée (décroissante)" },
];

export function PlaylistToolbar({
  tracks,
  sortBy,
  setSortBy,
  dedupe,
  setDedupe,
}) {
  const [sortOpen, setSortOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!sortOpen) return;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setSortOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setSortOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [sortOpen]);

  if (!tracks || tracks.length === 0) return null;

  const activeOpt = PLAYLIST_SORT_OPTIONS.find((o) => o.id === sortBy) || PLAYLIST_SORT_OPTIONS[0];
  const rect = btnRef.current?.getBoundingClientRect();

  return (
    <div className="pro-playlist-toolbar">
      <button
        ref={btnRef}
        type="button"
        className={`pro-pl-sort-trigger${sortOpen || sortBy !== "default" ? " active" : ""}`}
        aria-label="Trier les pistes"
        aria-expanded={sortOpen}
        onClick={() => setSortOpen((v) => !v)}
      >
        <ArrowDownUp size={14} />
        <span>{activeOpt.label}</span>
        <ChevronDown size={13} />
      </button>

      <button
        type="button"
        className={`pro-pl-dedupe-btn${dedupe ? " active" : ""}`}
        onClick={() => setDedupe((v) => !v)}
        title="Masquer les doublons éventuels"
      >
        <CopyCheck size={14} />
        <span>Sans doublons</span>
      </button>

      {sortOpen &&
        createPortal(
          <div
            ref={menuRef}
            className="ctx-menu ctx-menu--mobile-glass"
            role="menu"
            style={{
              position: "fixed",
              left: Math.max(10, Math.min((window.innerWidth || 1280) - 230, (rect?.right ?? 260) - 216)),
              top: (rect?.bottom ?? 180) + 6,
              width: 218,
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="ctx-section-caption">Trier par</div>
            {PLAYLIST_SORT_OPTIONS.map((opt) => {
              const isAct = opt.id === sortBy;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className="ctx-item"
                  style={{
                    justifyContent: "space-between",
                    color: isAct ? "var(--accent)" : undefined,
                    fontWeight: isAct ? 600 : 500,
                  }}
                  onClick={() => {
                    setSortBy(opt.id);
                    setSortOpen(false);
                  }}
                >
                  <span>{opt.label}</span>
                  {isAct && <Check size={14} />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}

function parseM3uText(text) {
  const lines = String(text || "").split(/\r?\n/);
  const items = [];
  let pendingInfo = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF:")) {
      const comma = line.indexOf(",");
      pendingInfo = comma >= 0 ? line.slice(comma + 1).trim() : "";
      continue;
    }
    if (line.startsWith("#")) continue;

    if (pendingInfo) {
      const sep = pendingInfo.includes(" - ") ? " - " : null;
      if (sep) {
        const [artist, ...rest] = pendingInfo.split(sep);
        items.push({ artist: artist.trim(), title: rest.join(sep).trim() });
      } else {
        items.push({ title: pendingInfo, artist: "" });
      }
      pendingInfo = "";
    } else if (!line.startsWith("http")) {
      const clean = line.replace(/\.[a-z0-9]{2,5}$/i, "");
      items.push({ title: clean, artist: "" });
    }
  }
  return items;
}

export function ImportPlaylistModal() {
  const {
    importOpen,
    setImportOpen,
    createLocalPlaylist,
    accountProfile,
    refreshLibrary,
    openTarget,
    showToast,
    apiFetch,
  } = useApp();

  const [tab, setTab] = useState("spotify");
  const [spotifyUrl, setSpotifyUrl] = useState("");
  const [syncToYtm, setSyncToYtm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const fileRef = useRef(null);

  if (!importOpen) return null;

  const finalizePlaylist = async (title, matched) => {
    if (!matched || matched.length === 0) {
      showToast("Aucun titre correspondant trouvé sur YouTube Music");
      return;
    }

    if (syncToYtm && accountProfile?.signedIn) {
      try {
        const json = await apiFetch("/api/ytm/playlists/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            description: "Importée via BitChord+",
            privacyStatus: "PRIVATE",
            videoIds: matched.map((t) => t.id),
          }),
        });
        if (json?.playlistId) {
          notifyLibraryCatalogMutated();
          showToast(`Playlist « ${title} » créée sur YouTube Music (${matched.length} titres)`);
          refreshLibrary?.().catch(() => {});
          setImportOpen(false);
          openTarget?.({ kind: "playlist", id: json.playlistId });
          return;
        }
      } catch {}
    }

    const created = createLocalPlaylist(title, "Importée dans BitChord+", matched);
    showToast(`Playlist locale « ${title} » créée (${matched.length} titres)`);
    setImportOpen(false);
    if (created?.id) openTarget?.({ kind: "playlist", id: created.id });
  };

  const handleSpotifySubmit = async (e) => {
    e.preventDefault();
    if (!spotifyUrl.trim() || busy) return;
    setBusy(true);
    setReport(null);
    try {
      const res = await fetch("/api/import/spotify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: spotifyUrl.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Import Spotify impossible");
      setReport(json);
      if (json.matched?.length > 0 && (!json.unmatched || json.unmatched.length === 0)) {
        await finalizePlaylist(json.title, json.matched);
      }
    } catch (err) {
      showToast(err?.message || "Erreur lors de l'import Spotify");
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const baseName = file.name.replace(/\.[^.]+$/, "");
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      setReport(null);
      try {
        const raw = String(reader.result || "");
        if (file.name.toLowerCase().endsWith(".json")) {
          const parsed = JSON.parse(raw);
          const tracks = Array.isArray(parsed) ? parsed : parsed?.tracks || [];
          const title = parsed?.title || baseName;
          if (tracks.length > 0 && tracks[0]?.id) {
            await finalizePlaylist(title, tracks);
            return;
          }
        }
        const items = parseM3uText(raw);
        if (items.length === 0) throw new Error("Aucun titre détecté dans ce fichier");
        const res = await fetch("/api/import/resolve-tracks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Impossible de résoudre la playlist");
        setReport({ title: baseName, ...json });
        if (json.matched?.length > 0 && (!json.unmatched || json.unmatched.length === 0)) {
          await finalizePlaylist(baseName, json.matched);
        }
      } catch (err) {
        showToast(err?.message || "Import fichier échoué");
      } finally {
        setBusy(false);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="modal-backdrop" onClick={() => !busy && setImportOpen(false)}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
            <Sparkles size={17} style={{ color: "var(--accent)" }} />
            Importer une playlist
          </h3>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={() => !busy && setImportOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div className="chip-row" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`chip${tab === "spotify" ? " active" : ""}`}
            onClick={() => setTab("spotify")}
          >
            Playlist Spotify (URL)
          </button>
          <button
            type="button"
            className={`chip${tab === "file" ? " active" : ""}`}
            onClick={() => setTab("file")}
          >
            Fichier M3U / JSON
          </button>
        </div>

        {accountProfile?.signedIn && (
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              color: "var(--text-dim)",
              marginBottom: 14,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={syncToYtm}
              onChange={(e) => setSyncToYtm(e.target.checked)}
              style={{ accentColor: "var(--accent)" }}
            />
            Synchroniser directement dans mon compte YouTube Music
          </label>
        )}

        {tab === "spotify" ? (
          <form onSubmit={handleSpotifySubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input
              type="url"
              placeholder="https://open.spotify.com/playlist/..."
              value={spotifyUrl}
              onChange={(e) => setSpotifyUrl(e.target.value)}
              autoFocus
              style={{
                height: 40,
                padding: "0 14px",
                borderRadius: 10,
                background: "rgba(var(--glass-rgb), 0.08)",
                border: "1px solid rgba(var(--glass-rgb), 0.14)",
                outline: "none",
                fontSize: 13.5,
              }}
            />
            <div style={{ fontSize: 12, color: "var(--text-faint)" }}>
              Fonctionne avec les playlists publiques Spotify (jusqu’à 60 titres par import).
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              <button type="submit" className="pill primary" disabled={busy || !spotifyUrl.trim()}>
                {busy ? (
                  <>
                    <LoaderCircle size={15} style={{ animation: "bcSpin 1s linear infinite" }} />
                    Correspondance…
                  </>
                ) : (
                  <>
                    <Upload size={15} />
                    Importer depuis Spotify
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <button
              type="button"
              className="pill primary"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {busy ? (
                <>
                  <LoaderCircle size={15} style={{ animation: "bcSpin 1s linear infinite" }} />
                  Analyse en cours…
                </>
              ) : (
                <>
                  <FileUp size={15} />
                  Choisir un fichier .m3u / .m3u8 / .json
                </>
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".m3u,.m3u8,.json,.txt"
              style={{ display: "none" }}
              onChange={handleFileUpload}
            />
          </div>
        )}

        {report && (
          <div
            style={{
              marginTop: 14,
              padding: 12,
              borderRadius: 10,
              background: "rgba(var(--glass-rgb), 0.06)",
              fontSize: 13,
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 4 }}>
              {report.title} : {report.matched?.length || 0} titres trouvés
              {report.unmatched?.length > 0 ? `, ${report.unmatched.length} non trouvés` : ""}
            </div>
            {report.matched?.length > 0 && (
              <button
                type="button"
                className="pill primary"
                style={{ marginTop: 8, height: 32, padding: "0 14px", fontSize: 12.5 }}
                onClick={() => finalizePlaylist(report.title, report.matched)}
              >
                Enregistrer les {report.matched.length} titres
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
