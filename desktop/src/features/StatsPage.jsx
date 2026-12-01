import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Disc3, Download, Flame, Headphones, Laptop, Mic2, Play, RefreshCw, Smartphone, Sparkles, Trash2, Upload, X } from "lucide-react";
import { artProxy, formatArtists, pickThumb, useApp } from "../core/app-context.js";

const REPLAY_PERIODS = [
  { id: "week", label: "Semaine" },
  { id: "month", label: "Mois" },
  { id: "year", label: "Année" },
  { id: "all", label: "À vie" },
];

const replayArtistAvatarCache = new Map();

function formatDurationHours(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")}`;
  return `${m} min`;
}

function formatTotalMinutes(sec) {
  const mins = Math.max(0, Math.round((sec || 0) / 60));
  return `${mins} min`;
}

function ReplayHeroCard({
  eyebrow,
  value,
  subValue,
  categoryLabel,
  footer,
  artwork,
  accentColor = "#fa243c",
  onClick,
  children,
}) {
  const bgUrl = artwork ? artProxy(artwork) : "";
  return (
    <div
      className={`pro-replay-card${onClick ? " is-clickable" : ""}`}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      style={{ "--replay-tint": accentColor }}
    >
      {bgUrl ? (
        <div
          className="pro-replay-card-bg"
          style={{ backgroundImage: `url("${bgUrl}")` }}
          aria-hidden="true"
        />
      ) : (
        <div className="pro-replay-card-bg is-fallback" aria-hidden="true" />
      )}
      <div className="pro-replay-card-scrim" aria-hidden="true" />
      <div className="pro-replay-card-inner">
        <div className="pro-replay-card-top">
          <span className="pro-replay-eyebrow">{eyebrow}</span>
          {children}
        </div>
        <div className="pro-replay-card-bottom">
          <div className="pro-replay-value" title={typeof value === "string" ? value : undefined}>
            {value}
          </div>
          {subValue ? <div className="pro-replay-subvalue">{subValue}</div> : null}
          <div className="pro-replay-meta-row">
            <span className="pro-replay-cat">{categoryLabel}</span>
            {footer ? <span className="pro-replay-footer">{footer}</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function StatsPage() {
  const { playTracks, openTarget, showToast, accentColor, settings } = useApp();
  const [period, setPeriod] = useState("week");
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [artistAvatars, setArtistAvatars] = useState({});
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [devicesData, setDevicesData] = useState(null);
  const [devicesBusy, setDevicesBusy] = useState(false);
  const importInputRef = useRef(null);
  const useAppleAvatar = settings?.appleArtistBranding !== false;

  const fetchDevices = useCallback(async (forceSync = false) => {
    setDevicesBusy(true);
    try {
      const qs = forceSync ? "?sync=1" : "";
      const r = await fetch(`/api/stats/devices${qs}`);
      if (r.ok) setDevicesData(await r.json());
    } catch {} finally {
      setDevicesBusy(false);
    }
  }, []);

  const fetchStats = useCallback(
    async (targetPeriod = period, forceSync = false) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ period: targetPeriod });
        if (forceSync) qs.set("sync", "1");
        const r = await fetch(`/api/stats/summary?${qs.toString()}`);
        setStats(await r.json());
      } catch {
        showToast("Impossible de charger Replay");
      } finally {
        setLoading(false);
      }
    },
    [period, showToast],
  );

  const initialMountRef = useRef(true);
  useEffect(() => {
    const syncFirst = initialMountRef.current;
    initialMountRef.current = false;
    fetchStats(period, syncFirst);
  }, [period, fetchStats]);

  // Resolve real artist profile photos (Apple Music or YTM according to user preference)
  useEffect(() => {
    const list = Array.isArray(stats?.topArtists) ? stats.topArtists.slice(0, 8) : [];
    if (list.length === 0) return;
    let cancelled = false;
    const mode = useAppleAvatar ? "am" : "ytm";

    const resolveOne = async (art) => {
      const name = String(art?.name || "").trim();
      if (!name) return;
      const cacheKey = `${mode}:${name.toLowerCase()}`;
      if (replayArtistAvatarCache.has(cacheKey)) {
        const cached = replayArtistAvatarCache.get(cacheKey);
        if (!cancelled && cached) {
          setArtistAvatars((prev) => (prev[name] === cached ? prev : { ...prev, [name]: cached }));
        }
        return;
      }
      let url = "";
      if (useAppleAvatar) {
        try {
          const r = await fetch(`/api/apple-artist?name=${encodeURIComponent(name)}`);
          const d = r.ok ? await r.json() : null;
          if (d?.found && d?.avatarUrl) url = d.avatarUrl;
        } catch {}
      }
      if (!url && art.id) {
        try {
          const r = await fetch(`/api/artist/${encodeURIComponent(art.id)}`);
          const d = r.ok ? await r.json() : null;
          const ytmThumb = pickThumb(d?.thumbs || d?.banner, 360);
          if (ytmThumb) url = ytmThumb;
        } catch {}
      }
      if (!url && !useAppleAvatar) {
        try {
          const r = await fetch(`/api/apple-artist?name=${encodeURIComponent(name)}`);
          const d = r.ok ? await r.json() : null;
          if (d?.found && d?.avatarUrl) url = d.avatarUrl;
        } catch {}
      }
      replayArtistAvatarCache.set(cacheKey, url || "");
      if (!cancelled && url) {
        setArtistAvatars((prev) => ({ ...prev, [name]: url }));
      }
    };

    Promise.all(list.map(resolveOne)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [stats?.topArtists, useAppleAvatar]);

  const exportJson = async () => {
    try {
      const r = await fetch(`/api/stats/export?period=${encodeURIComponent(period)}`);
      if (!r.ok) throw new Error("Export serveur indisponible");
      const data = await r.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const day = new Date().toISOString().slice(0, 10);
      a.download = `bitchord-backup-desktop-${day}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Sauvegarde JSON exportée (compatible mobile)");
    } catch {
      if (!stats) return;
      const fallback = {
        app: "bitchord",
        version: 1,
        versionName: "4.0.8-desktop",
        exportedAt: new Date().toISOString(),
        settings: {},
        listening: [],
        desktopSummary: stats,
      };
      const blob = new Blob([JSON.stringify(fallback, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bitchord-replay-${period}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const r = await fetch("/api/stats/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: parsed, mode: "merge" }),
      });
      const res = await r.json();
      if (!r.ok) throw new Error(res?.error || "Import refusé");
      showToast(`Sauvegarde JSON importée (${res.months} mois)`);
      fetchStats(period, false);
    } catch (err) {
      showToast(err?.message || "Impossible d’importer ce fichier JSON");
    }
  };

  const resetStats = async () => {
    await fetch("/api/stats", { method: "DELETE" });
    showToast("Statistiques réinitialisées");
    fetchStats(period, false);
  };

  const cleanupDuplicateDevices = async () => {
    setDevicesBusy(true);
    try {
      const r = await fetch("/api/stats/devices/cleanup", { method: "POST" });
      const res = await r.json();
      if (!r.ok) throw new Error(res?.error || "Nettoyage impossible");
      const n = Array.isArray(res.removed) ? res.removed.length : 0;
      showToast(n > 0 ? `${n} appareil(s) fantôme(s) nettoyé(s)` : "Aucun doublon détecté");
      await Promise.all([fetchDevices(false), fetchStats(period, false)]);
    } catch (err) {
      showToast(err?.message || "Erreur nettoyage");
    } finally {
      setDevicesBusy(false);
    }
  };

  const removeSyncDevice = async (device) => {
    setDevicesBusy(true);
    try {
      const r = await fetch(`/api/stats/devices/${encodeURIComponent(device.deviceId)}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Suppression impossible");
      showToast(`Appareil « ${device.name} » retiré de Replay`);
      await Promise.all([fetchDevices(false), fetchStats(period, false)]);
    } catch (err) {
      showToast(err?.message || "Erreur suppression");
    } finally {
      setDevicesBusy(false);
    }
  };

  if (loading && !stats) {
    return (
      <div className="page-enter" style={{ paddingTop: 24, color: "var(--text-dim)" }}>
        Chargement de votre Replay BitChord+…
      </div>
    );
  }

  const maxHour = Math.max(1, ...(stats?.hours || [1]));
  const maxDay = Math.max(1, ...(stats?.last14Days || []).map((d) => d.seconds));
  const topTracks = stats?.topTracks || [];
  const topArtists = stats?.topArtists || [];
  const topAlbums = stats?.topAlbums || [];

  const topSong = topTracks[0] || null;
  const topSongArt = topSong ? pickThumb(topSong.thumbs, 400) : "";
  const topArtist = topArtists[0] || null;
  const topArtistArt = (topArtist?.name && artistAvatars[topArtist.name]) || "";
  const topAlbum = topAlbums[0] || null;
  const topAlbumArt = topAlbum?.artwork || topSongArt || "";
  const displayedTracks = showAllTracks ? topTracks : topTracks.slice(0, 8);

  return (
    <div className="page-enter pro-replay-page">
      <div className="pro-replay-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 className="page-title" style={{ marginBottom: 0 }}>Replay</h1>
            {stats?.periodLabel && (
              <span className="pro-replay-period-badge">{stats.periodLabel}</span>
            )}
          </div>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-dim)" }}>
            Vos temps forts musicaux sur PC et mobile, synchronisés en temps réel.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {(stats?.syncedDevices > 0 || stats?.referenceSource === "mobile_import") && (
            <button
              type="button"
              onClick={() => {
                setDevicesOpen(true);
                fetchDevices(true);
              }}
              title="Voir et gérer les appareils Replay synchronisés"
              style={{
                fontSize: 12,
                color: "#1ed760",
                fontWeight: 600,
                padding: "5px 11px",
                borderRadius: 999,
                background: "rgba(30, 215, 96, 0.12)",
                border: "1px solid rgba(30, 215, 96, 0.28)",
                cursor: "pointer",
              }}
            >
              {stats?.referenceSource === "mobile"
                ? `Référence mobile : ${stats.mobileDeviceName || "Android"} · Appareils`
                : stats?.referenceSource === "mobile_import"
                  ? "Référence mobile (import JSON)"
                  : `Appareils synchronisés (${stats.syncedDevices})`}
            </button>
          )}
          <button
            type="button"
            className="pill"
            onClick={() => {
              setDevicesOpen(true);
              fetchDevices(true);
            }}
            title="Gestionnaire des appareils Replay synchronisés"
          >
            <Smartphone size={15} />
            Appareils
          </button>
          <button type="button" className="pill" onClick={() => fetchStats(period, true)}>
            <RefreshCw size={15} className={loading ? "spin" : ""} />
            Actualiser
          </button>
          <button type="button" className="pill" onClick={exportJson}>
            <Download size={15} />
            Exporter
          </button>
          <button type="button" className="pill" onClick={() => importInputRef.current?.click()}>
            <Upload size={15} />
            Importer JSON
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={handleImportFile}
          />
          <button type="button" className="pill" onClick={resetStats}>
            <Trash2 size={15} />
            Réinitialiser
          </button>
        </div>
      </div>

      {/* Period selector mirroring mobile Replay */}
      <div className="pro-replay-periods" role="tablist" aria-label="Période Replay">
        {REPLAY_PERIODS.map((p) => {
          const active = period === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`pro-replay-period-btn${active ? " active" : ""}`}
              onClick={() => setPeriod(p.id)}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* 4 Mobile Replay Glass Hero Cards */}
      <div className="pro-replay-cards-grid">
        <ReplayHeroCard
          eyebrow="VOTRE EXPÉRIENCE D’ÉCOUTE"
          value={
            (stats?.totalSeconds || 0) >= 3600
              ? formatDurationHours(stats?.totalSeconds)
              : formatTotalMinutes(stats?.totalSeconds)
          }
          subValue={`${stats?.totalPlays || 0} lectures · ${stats?.uniqueTracks || 0} titres`}
          categoryLabel="TEMPS D’ÉCOUTE"
          footer={stats?.periodLabel || ""}
          artwork={topSongArt}
          accentColor={accentColor}
        >
          <div className="pro-replay-icon-badge">
            <Headphones size={18} />
          </div>
        </ReplayHeroCard>

        <ReplayHeroCard
          eyebrow="TITRE N° 1"
          value={topSong ? topSong.title : "Aucune lecture"}
          subValue={
            topSong
              ? `${formatArtists(topSong.artists)} · ${topSong.plays}× (${formatDurationHours(topSong.seconds)})`
              : "Écoutez un titre pour débloquer cette carte"
          }
          categoryLabel="TOP CHANSON"
          footer={topSong ? "Cliquer pour lire" : ""}
          artwork={topSongArt}
          accentColor={accentColor}
          onClick={topSong ? () => playTracks(topTracks, 0) : undefined}
        >
          {topSongArt ? (
            <img src={artProxy(topSongArt)} alt="" className="pro-replay-cover-mini" />
          ) : (
            <div className="pro-replay-icon-badge">
              <Sparkles size={18} />
            </div>
          )}
        </ReplayHeroCard>

        <ReplayHeroCard
          eyebrow="ARTISTE N° 1"
          value={topArtist ? topArtist.name : "Aucun artiste"}
          subValue={
            topArtist
              ? `${topArtist.plays} écoutes · ${formatDurationHours(topArtist.seconds)}`
              : "En attente de données"
          }
          categoryLabel="TOP ARTISTE"
          footer={topArtist?.id ? "Voir le profil" : ""}
          artwork={topArtistArt}
          accentColor={accentColor}
          onClick={topArtist?.id ? () => openTarget({ kind: "artist", id: topArtist.id }) : undefined}
        >
          {topArtistArt ? (
            <img src={artProxy(topArtistArt)} alt="" className="pro-replay-cover-mini is-round" />
          ) : (
            <div className="pro-replay-icon-badge">
              <Mic2 size={18} />
            </div>
          )}
        </ReplayHeroCard>

        <ReplayHeroCard
          eyebrow="ALBUM N° 1"
          value={topAlbum ? topAlbum.title : "Aucun album"}
          subValue={
            topAlbum
              ? `${topAlbum.artist ? `${topAlbum.artist} · ` : ""}${topAlbum.plays}× (${formatDurationHours(topAlbum.seconds)})`
              : "En attente de données"
          }
          categoryLabel="TOP ALBUM"
          footer={topAlbum?.albumId ? "Ouvrir l’album" : ""}
          artwork={topAlbumArt}
          accentColor={accentColor}
          onClick={topAlbum?.albumId ? () => openTarget({ kind: "album", id: topAlbum.albumId }) : undefined}
        >
          {topAlbumArt ? (
            <img src={artProxy(topAlbumArt)} alt="" className="pro-replay-cover-mini" />
          ) : (
            <div className="pro-replay-icon-badge">
              <Disc3 size={18} />
            </div>
          )}
        </ReplayHeroCard>
      </div>

      {/* Ranked Charts mirroring Mobile Replay */}
      <div className="pro-replay-rankings-grid">
        <div className="pro-chart-card pro-replay-rank-card">
          <div className="pro-replay-rank-header">
            <div style={{ fontSize: 16, fontWeight: 700 }}>Top Titres</div>
            {topTracks.length > 8 && (
              <button
                type="button"
                className="pill"
                style={{ fontSize: 11.5, padding: "4px 10px" }}
                onClick={() => setShowAllTracks((v) => !v)}
              >
                {showAllTracks ? "Réduire" : `Tout voir (${topTracks.length})`}
              </button>
            )}
          </div>
          {displayedTracks.length === 0 ? (
            <div style={{ color: "var(--text-faint)", fontSize: 13.5 }}>
              Écoutez quelques morceaux pour voir apparaître votre Top Titres.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {displayedTracks.map((tr, idx) => (
                <button
                  key={tr.id}
                  type="button"
                  className="ctx-item pro-replay-row"
                  onClick={() => playTracks(topTracks, idx)}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span className={`pro-replay-rank-num${idx < 3 ? " is-top" : ""}`}>{idx + 1}</span>
                    <img
                      src={artProxy(pickThumb(tr.thumbs, 120))}
                      alt=""
                      style={{ width: 38, height: 38, borderRadius: 8, objectFit: "cover", flexShrink: 0 }}
                    />
                    <span style={{ minWidth: 0, textAlign: "left" }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {tr.title}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-dim)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {formatArtists(tr.artists)}
                      </div>
                    </span>
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-dim)", flexShrink: 0 }}>
                    {tr.plays}× · {formatDurationHours(tr.seconds)}
                    <Play size={13} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pro-chart-card pro-replay-rank-card">
          <div className="pro-replay-rank-header">
            <div style={{ fontSize: 16, fontWeight: 700 }}>Top Artistes</div>
          </div>
          {topArtists.length === 0 ? (
            <div style={{ color: "var(--text-faint)", fontSize: 13.5 }}>
              Aucun artiste enregistré pour cette période.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {topArtists.slice(0, 8).map((art, idx) => {
                const resolvedAvatar = artistAvatars[art.name] || "";
                return (
                <button
                  key={`${art.name}-${idx}`}
                  type="button"
                  className="ctx-item pro-replay-row"
                  onClick={() => art.id && openTarget({ kind: "artist", id: art.id })}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span className={`pro-replay-rank-num${idx < 3 ? " is-top" : ""}`}>{idx + 1}</span>
                    {resolvedAvatar ? (
                      <img
                        src={artProxy(resolvedAvatar)}
                        alt={art.name}
                        draggable={false}
                        style={{ width: 36, height: 36, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
                      />
                    ) : (
                      <span className="pro-replay-artist-avatar">
                        {String(art.name || "?").slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span style={{ fontWeight: 600, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {art.name}
                    </span>
                  </span>
                  <span style={{ fontSize: 12, color: "var(--text-dim)", flexShrink: 0 }}>
                    {art.plays} écoutes · {formatDurationHours(art.seconds)}
                  </span>
                </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="pro-chart-card pro-replay-rank-card">
          <div className="pro-replay-rank-header">
            <div style={{ fontSize: 16, fontWeight: 700 }}>Top Albums</div>
          </div>
          {topAlbums.length === 0 ? (
            <div style={{ color: "var(--text-faint)", fontSize: 13.5 }}>
              Aucun album enregistré pour cette période.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {topAlbums.slice(0, 8).map((alb, idx) => (
                <button
                  key={`${alb.title}-${idx}`}
                  type="button"
                  className="ctx-item pro-replay-row"
                  onClick={() => alb.albumId && openTarget({ kind: "album", id: alb.albumId })}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span className={`pro-replay-rank-num${idx < 3 ? " is-top" : ""}`}>{idx + 1}</span>
                    {alb.artwork ? (
                      <img
                        src={artProxy(alb.artwork)}
                        alt=""
                        style={{ width: 38, height: 38, borderRadius: 8, objectFit: "cover", flexShrink: 0 }}
                      />
                    ) : (
                      <span className="pro-replay-artist-avatar" style={{ borderRadius: 8 }}>
                        <Disc3 size={16} />
                      </span>
                    )}
                    <span style={{ minWidth: 0, textAlign: "left" }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {alb.title}
                      </div>
                      {alb.artist && (
                        <div style={{ fontSize: 12, color: "var(--text-dim)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {alb.artist}
                        </div>
                      )}
                    </span>
                  </span>
                  <span style={{ fontSize: 12, color: "var(--text-dim)", flexShrink: 0 }}>
                    {alb.plays}× · {formatDurationHours(alb.seconds)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Habits & Detailed Activity */}
      <h2 style={{ fontSize: 17, fontWeight: 750, margin: "24px 0 12px" }}>Habitudes d’écoute</h2>
      <div className="pro-kpi-grid" style={{ marginTop: 0 }}>
        <div className="pro-kpi-card">
          <div className="pro-kpi-label">Titres écoutés</div>
          <div className="pro-kpi-value">{stats?.totalPlays || 0}</div>
        </div>
        <div className="pro-kpi-card">
          <div className="pro-kpi-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Flame size={13} style={{ color: "#fb923c" }} />
            Série actuelle
          </div>
          <div className="pro-kpi-value">
            {stats?.currentStreak || 0} j{" "}
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-dim)" }}>
              (record {stats?.bestStreak || 0} j)
            </span>
          </div>
        </div>
        <div className="pro-kpi-card">
          <div className="pro-kpi-label">Artistes découverts</div>
          <div className="pro-kpi-value">{stats?.uniqueArtists || 0}</div>
        </div>
        <div className="pro-kpi-card">
          <div className="pro-kpi-label">Albums écoutés</div>
          <div className="pro-kpi-value">{stats?.uniqueAlbums || 0}</div>
        </div>
      </div>

      <div className="pro-charts-grid">
        <div className="pro-chart-card">
          <div style={{ fontSize: 15, fontWeight: 700 }}>Activité sur les 14 derniers jours</div>
          <div className="pro-bar-chart">
            {(stats?.last14Days || []).map((d) => {
              const pct = Math.round((d.seconds / maxDay) * 100);
              return (
                <div
                  key={d.date}
                  className="pro-bar-col"
                  title={`${d.date} : ${formatDurationHours(d.seconds)} (${d.plays} écoutes)`}
                >
                  <div
                    className="pro-bar-fill"
                    style={{ height: `${Math.max(3, pct)}%`, opacity: d.seconds > 0 ? 0.9 : 0.18 }}
                  />
                  <span className="pro-bar-lbl">{d.date.slice(8)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pro-chart-card">
          <div style={{ fontSize: 15, fontWeight: 700 }}>Heures d’écoute préférées (0h–23h)</div>
          <div className="pro-bar-chart">
            {(stats?.hours || []).map((sec, hr) => {
              const pct = Math.round((sec / maxHour) * 100);
              return (
                <div
                  key={hr}
                  className="pro-bar-col"
                  title={`${hr}h : ${formatDurationHours(sec)}`}
                >
                  <div
                    className="pro-bar-fill"
                    style={{ height: `${Math.max(3, pct)}%`, opacity: sec > 0 ? 0.9 : 0.18 }}
                  />
                  <span className="pro-bar-lbl">{hr % 4 === 0 ? `${hr}h` : ""}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {devicesOpen && typeof document !== "undefined" &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setDevicesOpen(false)} style={{ zIndex: 290 }}>
            <div
              className="modal-card pro-eq-modal bc-scroll"
              role="dialog"
              aria-modal="true"
              aria-label="Appareils Replay synchronisés"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: 560 }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Appareils Replay synchronisés</h3>
                  <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginTop: 2 }}>
                    Salle {devicesData?.roomCode || "Non configurée"} · Un seul profil par machine pour garder les mêmes stats entre PC et mobile.
                  </div>
                </div>
                <button type="button" className="icon-circle-btn" onClick={() => setDevicesOpen(false)} aria-label="Fermer">
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                <button type="button" className="pill" disabled={devicesBusy} onClick={() => fetchDevices(true)}>
                  <RefreshCw size={14} className={devicesBusy ? "spin" : ""} />
                  Actualiser
                </button>
                <button
                  type="button"
                  className="pill primary"
                  disabled={devicesBusy}
                  onClick={cleanupDuplicateDevices}
                >
                  <Sparkles size={14} />
                  Nettoyer les doublons fantômes{devicesData?.duplicateCount ? ` (${devicesData.duplicateCount})` : ""}
                </button>
              </div>

              {!devicesData ? (
                <div style={{ padding: "18px 0", color: "var(--text-dim)", fontSize: 13.5 }}>
                  Chargement des appareils…
                </div>
              ) : devicesData.devices.length === 0 ? (
                <div style={{ padding: "18px 0", color: "var(--text-dim)", fontSize: 13.5 }}>
                  Aucun appareil détecté.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {devicesData.devices.map((dev) => {
                    const isDup = dev.status === "restored_subset" || dev.status === "local_machine_clone" || dev.status === "ignored";
                    return (
                      <div
                        key={dev.deviceId}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          padding: "10px 12px",
                          borderRadius: 12,
                          background: dev.isLocal
                            ? "rgba(30, 215, 96, 0.08)"
                            : isDup
                              ? "rgba(255, 92, 110, 0.08)"
                              : "rgba(var(--glass-rgb), 0.06)",
                          border: dev.isLocal
                            ? "1px solid rgba(30, 215, 96, 0.28)"
                            : isDup
                              ? "1px solid rgba(255, 92, 110, 0.28)"
                              : "1px solid rgba(var(--glass-rgb), 0.1)",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                          {dev.isMobile ? <Smartphone size={18} /> : <Laptop size={18} />}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontWeight: 700, fontSize: 13.5 }}>
                              <span>{dev.name}</span>
                              {dev.isLocal && <span className="profile-badge">Cet ordinateur</span>}
                              {dev.isMobile && !isDup && <span className="profile-badge" style={{ color: "#1ed760" }}>Mobile</span>}
                              {isDup && <span className="profile-badge" style={{ color: "#ff5c6e" }}>Doublon exclu</span>}
                            </div>
                            <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>
                              {dev.totalSeconds >= 3600 ? formatDurationHours(dev.totalSeconds) : formatTotalMinutes(dev.totalSeconds)} · {dev.totalPlays} lectures · ID <code style={{ fontSize: 11 }}>{dev.deviceId}</code>
                            </div>
                          </div>
                        </div>

                        {!dev.isLocal && (
                          <button
                            type="button"
                            className="pill"
                            disabled={devicesBusy}
                            onClick={() => removeSyncDevice(dev)}
                            title="Retirer cet appareil de la synchro Replay (PC & Mobile)"
                            style={{ color: "#ff5c6e", padding: "5px 10px", fontSize: 12, flexShrink: 0 }}
                          >
                            <Trash2 size={13} />
                            Supprimer
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
