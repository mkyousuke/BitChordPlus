import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, Disc3, Hash, Music2, Sparkles, Tag, User, X } from "lucide-react";
import { artProxy, formatArtists, pickThumb, useApp } from "../core/app-context.js";

const creditsCache = new Map();

export function TrackCreditsModal({ track, onClose }) {
  const { openTarget, go } = useApp();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const trackTitle = String(track?.title || "");
  const trackArtist = formatArtists(track?.artists) || "";
  const trackAlbum = String(track?.album?.name || "");
  const trackKey = track
    ? `${track.id || ""}|${trackTitle}|${trackArtist}|${trackAlbum}`
    : "";

  const [loading, setLoading] = useState(() =>
    Boolean(trackKey && !creditsCache.has(trackKey)),
  );
  const [credits, setCredits] = useState(() =>
    trackKey ? creditsCache.get(trackKey) || null : null,
  );

  useEffect(() => {
    if (!track) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onCloseRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [Boolean(track)]);

  useEffect(() => {
    if (!trackKey) return undefined;
    const cached = creditsCache.get(trackKey);
    if (cached) {
      setCredits(cached);
      setLoading(false);
      return undefined;
    }

    const ac = new AbortController();
    setLoading(true);
    setCredits(null);

    const qs = new URLSearchParams({
      title: trackTitle,
      artist: trackArtist,
      album: trackAlbum,
    });
    fetch(`/api/track-credits?${qs.toString()}`, { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (ac.signal.aborted) return;
        const resolved = data || null;
        if (resolved) {
          creditsCache.set(trackKey, resolved);
          if (creditsCache.size > 120) {
            creditsCache.delete(creditsCache.keys().next().value);
          }
        }
        setCredits(resolved);
        setLoading(false);
      })
      .catch(() => {
        if (!ac.signal.aborted) setLoading(false);
      });

    return () => ac.abort();
  }, [trackKey, trackTitle, trackArtist, trackAlbum]);

  if (!track) return null;

  const art = artProxy(pickThumb(track.thumbs, 300));
  const fallbackArtists = Array.isArray(track.artists)
    ? track.artists.map((a) => a?.name).filter(Boolean)
    : [];
  const performers = credits?.artists?.length ? credits.artists : fallbackArtists;
  const composers = Array.isArray(credits?.composers) ? credits.composers : [];
  const genres = Array.isArray(credits?.genres) ? credits.genres : [];

  const openArtistByName = (name) => {
    if (!name) return;
    const matched = Array.isArray(track.artists)
      ? track.artists.find((a) => a?.id && String(a.name || "").toLowerCase() === name.toLowerCase())
      : null;
    onCloseRef.current?.();
    if (matched?.id) {
      openTarget?.({ kind: "artist", id: matched.id });
    } else {
      go?.({ page: "search", query: name });
    }
  };

  return createPortal(
    <div
      className="modal-backdrop credits-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Crédits du titre"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCloseRef.current?.();
      }}
    >
      <div className="modal-card credits-modal-card">
        {art && (
          <div
            className="credits-modal-glow"
            style={{ backgroundImage: `url("${art}")` }}
            aria-hidden="true"
          />
        )}
        <div className="credits-modal-head">
          <div className="credits-modal-track">
            {art ? (
              <img
                src={art}
                alt=""
                className="credits-modal-art"
                draggable={false}
              />
            ) : (
              <div className="credits-modal-art credits-modal-art-fallback">
                <Music2 size={24} />
              </div>
            )}
            <div className="credits-modal-title-wrap">
              <div className="credits-modal-eyebrow">CRÉDITS DU TITRE</div>
              <div className="credits-modal-title" title={trackTitle}>{trackTitle}</div>
              <div className="credits-modal-sub" title={trackArtist}>{trackArtist}</div>
            </div>
          </div>
          <button
            type="button"
            className="icon-circle-btn credits-modal-close"
            onClick={() => onCloseRef.current?.()}
            aria-label="Fermer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="credits-modal-body">
          {loading ? (
            <div className="credits-skeleton" aria-busy="true" aria-label="Chargement des crédits">
              <div className="credits-skeleton-chips">
                <span className="credits-skeleton-chip" />
                <span className="credits-skeleton-chip is-wide" />
              </div>
              <div className="credits-meta-grid">
                <div className="credits-meta-item">
                  <span className="credits-skeleton-line is-short" />
                  <span className="credits-skeleton-line" />
                </div>
                <div className="credits-meta-item">
                  <span className="credits-skeleton-line is-short" />
                  <span className="credits-skeleton-line" />
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="credits-section">
                <div className="credits-section-title">
                  <User size={13} /> Interprètes
                </div>
                <div className="credits-chips">
                  {performers.length > 0 ? (
                    performers.map((name) => (
                      <button
                        key={name}
                        type="button"
                        className="credits-chip is-clickable"
                        onClick={() => openArtistByName(name)}
                      >
                        {name}
                      </button>
                    ))
                  ) : (
                    <span className="credits-empty">Non renseigné</span>
                  )}
                </div>
              </div>

              {composers.length > 0 && (
                <div className="credits-section">
                  <div className="credits-section-title">
                    <Sparkles size={13} /> Composition & écriture
                  </div>
                  <div className="credits-chips">
                    {composers.map((name) => (
                      <span key={name} className="credits-chip">
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(credits?.album || trackAlbum || credits?.formattedReleaseDate || credits?.label || genres.length > 0 || credits?.isrc) && (
                <div className="credits-meta-grid">
                  {(credits?.album || trackAlbum) && (
                    <div className="credits-meta-item">
                      <span className="credits-meta-label">
                        <Disc3 size={12} /> Album
                      </span>
                      <span className="credits-meta-value">
                        {credits?.album || trackAlbum}
                      </span>
                    </div>
                  )}
                  {credits?.formattedReleaseDate && (
                    <div className="credits-meta-item">
                      <span className="credits-meta-label">
                        <Calendar size={12} /> Date de sortie
                      </span>
                      <span className="credits-meta-value">{credits.formattedReleaseDate}</span>
                    </div>
                  )}
                  {credits?.label && (
                    <div className="credits-meta-item">
                      <span className="credits-meta-label">
                        <Tag size={12} /> Label
                      </span>
                      <span className="credits-meta-value">{credits.label}</span>
                    </div>
                  )}
                  {genres.length > 0 && (
                    <div className="credits-meta-item">
                      <span className="credits-meta-label">
                        <Music2 size={12} /> Genres
                      </span>
                      <span className="credits-meta-value">{genres.join(", ")}</span>
                    </div>
                  )}
                  {credits?.isrc && (
                    <div className="credits-meta-item">
                      <span className="credits-meta-label">
                        <Hash size={12} /> ISRC
                      </span>
                      <span className="credits-meta-value">{credits.isrc}</span>
                    </div>
                  )}
                </div>
              )}

              {(credits?.copyright || credits?.source) && (
                <div className="credits-footer">
                  {credits?.copyright && (
                    <div className="credits-copyright">{credits.copyright}</div>
                  )}
                  {credits?.source && (
                    <div className="credits-source">Source · {credits.source}</div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
