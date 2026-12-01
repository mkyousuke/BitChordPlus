import { useEffect, useState } from "react";
import { HardDrive, Play, RefreshCw, Shuffle, Trash2 } from "lucide-react";
import { artProxy, formatArtists, formatTime, pickThumb, useApp } from "../core/app-context.js";

function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} o`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} Ko`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

export function DownloadsPage() {
  const { playTracks, refreshOfflineList, showToast } = useApp();
  const [items, setItems] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [totalBytes, setTotalBytes] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    try {
      const [listRes, statusRes] = await Promise.all([
        fetch("/api/offline/list").then((r) => r.json()),
        fetch("/api/offline/status").then((r) => r.json()),
      ]);
      setItems(Array.isArray(listRes?.items) ? listRes.items : []);
      setTotalBytes(Number(listRes?.totalBytes || 0));
      setJobs(
        (Array.isArray(statusRes?.jobs) ? statusRes.jobs : []).filter(
          (j) => j.status === "queued" || j.status === "downloading" || j.status === "error",
        ),
      );
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    const id = setInterval(loadAll, 2000);
    return () => clearInterval(id);
  }, []);

  const removeOne = async (id) => {
    await fetch(`/api/offline/${encodeURIComponent(id)}`, { method: "DELETE" });
    showToast("Titre supprimé du cache hors-ligne");
    await refreshOfflineList?.();
    loadAll();
  };

  const clearAll = async () => {
    await fetch("/api/offline", { method: "DELETE" });
    showToast("Cache hors-ligne vidé");
    await refreshOfflineList?.();
    loadAll();
  };

  return (
    <div className="page-enter">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <HardDrive size={24} style={{ color: "var(--accent)" }} />
            <h1 className="page-title">Musique hors-ligne</h1>
          </div>
          <div style={{ fontSize: 13.5, color: "var(--text-dim)", marginTop: 4 }}>
            {items.length} {items.length <= 1 ? "titre téléchargé" : "titres téléchargés"} ·{" "}
            {formatBytes(totalBytes)} utilisés sur le disque
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="pill primary"
            disabled={items.length === 0}
            onClick={() => playTracks(items, 0)}
          >
            <Play size={15} fill="currentColor" strokeWidth={0} />
            Tout lire
          </button>
          <button
            type="button"
            className="pill"
            disabled={items.length === 0}
            onClick={() => {
              const shuffled = [...items].sort(() => Math.random() - 0.5);
              playTracks(shuffled, 0);
            }}
          >
            <Shuffle size={15} />
            Aléatoire
          </button>
          <button type="button" className="pill" onClick={loadAll}>
            <RefreshCw size={15} />
            Actualiser
          </button>
          {items.length > 0 && (
            <button type="button" className="pill" onClick={clearAll}>
              <Trash2 size={15} />
              Vider
            </button>
          )}
        </div>
      </div>

      {jobs.length > 0 && (
        <div className="settings-group" style={{ marginTop: 18 }}>
          <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 8 }}>
            Téléchargements en cours / récents
          </div>
          {jobs.map((job) => (
            <div key={job.videoId} className="settings-row">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{job.title}</div>
                <div style={{ fontSize: 12, color: job.status === "error" ? "#f87171" : "var(--text-faint)" }}>
                  {job.status === "error"
                    ? job.error || "Erreur de téléchargement"
                    : job.status === "queued"
                      ? "En attente…"
                      : `Téléchargement… ${job.progress}%`}
                </div>
              </div>
              {job.status === "downloading" && (
                <div
                  style={{
                    width: 120,
                    height: 6,
                    borderRadius: 999,
                    background: "rgba(var(--glass-rgb), 0.14)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${job.progress}%`,
                      height: "100%",
                      background: "var(--accent)",
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: 22 }}>
        {loading && items.length === 0 ? (
          <div style={{ color: "var(--text-dim)" }}>Chargement…</div>
        ) : items.length === 0 ? (
          <div
            className="settings-group"
            style={{ textAlign: "center", padding: "36px 20px", color: "var(--text-dim)" }}
          >
            Aucun titre téléchargé hors-ligne pour le moment. Utilisez le bouton Télécharger sur un titre, une playlist ou un clic droit.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {items.map((item, idx) => {
              const cover = item.hasLocalArt
                ? `/api/offline/art/${encodeURIComponent(item.id)}`
                : artProxy(pickThumb(item.thumbs, 120));
              return (
                <div
                  key={item.id}
                  className="ctx-item"
                  style={{
                    height: 54,
                    justifyContent: "space-between",
                    padding: "0 10px",
                    borderRadius: 10,
                  }}
                  onClick={() => playTracks(items, idx)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                    <img
                      src={cover}
                      alt=""
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 7,
                        objectFit: "cover",
                        flexShrink: 0,
                        background: "rgba(var(--glass-rgb), 0.08)",
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 14,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {item.title}
                      </div>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: "var(--text-dim)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {formatArtists(item.artists)}
                        {item.codec ? ` · ${item.codec}` : ""} · {formatBytes(item.sizeBytes)}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span style={{ fontSize: 12.5, color: "var(--text-faint)", fontVariantNumeric: "tabular-nums" }}>
                      {formatTime(item.duration)}
                    </span>
                    <button
                      type="button"
                      className="icon-circle-btn"
                      title="Supprimer du hors-ligne"
                      onClick={() => removeOne(item.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
