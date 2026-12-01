import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  Check,
  Copy,
  Download,
  Languages,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { artProxy, formatArtists, pickThumb, useApp } from "../core/app-context.js";
import { VISUALIZER_MODES } from "./AudioVisualizer.jsx";

const LANG_OPTIONS = [
  { code: "fr", label: "Français" },
  { code: "en", label: "Anglais" },
  { code: "es", label: "Espagnol" },
  { code: "de", label: "Allemand" },
  { code: "it", label: "Italien" },
  { code: "pt", label: "Portugais" },
];

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function LyricCardModal({ open, onClose, track, lines, accentColor, showToast }) {
  const [selected, setSelected] = useState([]);
  const canvasRef = useRef(null);

  const nonEmpty = (lines || []).filter((l) => l.text && l.text.trim());

  useEffect(() => {
    if (open && nonEmpty.length > 0 && selected.length === 0) {
      setSelected(nonEmpty.slice(0, Math.min(3, nonEmpty.length)).map((_, i) => i));
    }
    if (!open) setSelected([]);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 960;
    const h = 580;
    let cancelled = false;

    const draw = (coverImg) => {
      if (cancelled) return;
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#120d18");
      grad.addColorStop(0.55, accentColor || "#ff0033");
      grad.addColorStop(1, "#0b090e");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = "rgba(10, 8, 14, 0.56)";
      ctx.fillRect(0, 0, w, h);

      // Card container
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(44, 44, w - 88, h - 88, 28);
      ctx.fill();
      ctx.stroke();

      // Header: cover + title + artist
      if (coverImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(82, 82, 86, 86, 14);
        ctx.clip();
        ctx.drawImage(coverImg, 82, 82, 86, 86);
        ctx.restore();
      }

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 26px 'Inter', system-ui, sans-serif";
      ctx.fillText((track?.title || "").slice(0, 42), 188, 118);

      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.font = "600 19px 'Inter', system-ui, sans-serif";
      const artists = formatArtists(track?.artists);
      ctx.fillText(artists.slice(0, 48), 188, 150);

      // Lyrics quote lines
      const chosen = selected
        .slice()
        .sort((a, b) => a - b)
        .map((idx) => nonEmpty[idx]?.text)
        .filter(Boolean);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 32px 'Inter', system-ui, sans-serif";
      let y = 240;
      for (const rawLine of chosen) {
        const wrapped = wrapCanvasText(ctx, rawLine, w - 180);
        for (const wl of wrapped) {
          if (y > 460) break;
          ctx.fillText(wl, 84, y);
          y += 44;
        }
        y += 10;
      }

      // Watermark
      ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
      ctx.font = "600 15px 'Inter', system-ui, sans-serif";
      ctx.fillText("YouTube Music — BitChord Pro", 84, h - 76);
    };

    draw(null);
    const thumb = track ? artProxy(pickThumb(track.thumbs, 544)) : "";
    if (thumb) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => draw(img);
      img.src = thumb;
    }

    return () => {
      cancelled = true;
    };
  }, [open, selected, track, accentColor]);

  if (!open || typeof document === "undefined") return null;

  const toggleIdx = (idx) => {
    setSelected((prev) => {
      if (prev.includes(idx)) return prev.filter((x) => x !== idx);
      if (prev.length >= 4) return [...prev.slice(1), idx];
      return [...prev, idx];
    });
  };

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${(track?.title || "paroles").replace(/[\\/:*?"<>|]/g, "_")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("Carte paroles téléchargée");
  };

  const copyPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
      downloadPng();
      return;
    }
    try {
      const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
      if (blob) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        showToast("Carte copiée dans le presse-papiers");
      }
    } catch {
      downloadPng();
    }
  };

  return createPortal(
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 290 }}>
      <div className="modal-card pro-eq-modal bc-scroll" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h3 style={{ fontSize: 18, fontWeight: 800 }}>Créer une Carte Paroles (PNG)</h3>
          <button type="button" className="icon-circle-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          width={960}
          height={580}
          style={{ width: "100%", borderRadius: 14, border: "1px solid rgba(var(--glass-rgb), 0.14)" }}
        />

        <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginTop: 12, marginBottom: 6 }}>
          Sélectionnez jusqu’à 4 lignes ({selected.length}/4) :
        </div>
        <div
          className="bc-scroll"
          style={{
            maxHeight: 170,
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            padding: 6,
            borderRadius: 10,
            background: "rgba(var(--glass-rgb), 0.04)",
          }}
        >
          {nonEmpty.map((l, idx) => {
            const active = selected.includes(idx);
            return (
              <button
                key={`${idx}-${l.start}`}
                type="button"
                className="ctx-item"
                style={{
                  background: active ? "rgba(255, 0, 51, 0.16)" : undefined,
                  border: active ? "1px solid var(--accent)" : "1px solid transparent",
                  fontWeight: active ? 600 : 400,
                }}
                onClick={() => toggleIdx(idx)}
              >
                {l.text}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
          <button type="button" className="pill" onClick={copyPng}>
            <Copy size={15} />
            Copier
          </button>
          <button type="button" className="pill primary" onClick={downloadPng}>
            <Download size={15} />
            Télécharger PNG
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function LyricsEnhancements({ source }) {
  const {
    currentTrack,
    settings,
    updateSettings,
    accentColor,
    visualizerMode,
    cycleVisualizerMode,
    lyricsAssist,
    setLyricsAssist,
    showToast,
  } = useApp();

  const [loading, setLoading] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ bottom: 64, right: 24, maxHeight: 340 });
  const trackIdRef = useRef(currentTrack?.id || "");
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    trackIdRef.current = currentTrack?.id || "";
    setCardOpen(false);
    setMenuOpen(false);
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!menuOpen) return;
    const updateAnchor = () => {
      const btn = btnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      setMenuPos({
        bottom: Math.max(12, window.innerHeight - rect.top + 8),
        right: Math.max(12, window.innerWidth - rect.right),
        maxHeight: Math.max(180, rect.top - 16),
      });
    };
    updateAnchor();
    const onDown = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        btnRef.current &&
        !btnRef.current.contains(e.target)
      ) {
        setMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updateAnchor);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updateAnchor);
    };
  }, [menuOpen]);

  const lines = source?.lines || [];
  const hasLines = lines.length > 0;
  const visLabel =
    VISUALIZER_MODES.find((m) => m.id === visualizerMode)?.label || "Visu";

  const requestTranslation = async (targetLang, nextShowTrans, nextShowRom) => {
    if (!currentTrack || !hasLines) return;
    const reqTrackId = currentTrack.id;
    setLoading(true);
    try {
      const texts = lines.map((l) => l.text || "");
      const res = await fetch("/api/lyrics/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: reqTrackId,
          lines: texts,
          targetLang,
          mode: "both",
        }),
      });
      const json = await res.json();
      if (trackIdRef.current !== reqTrackId) return;
      if (!res.ok) throw new Error(json?.error || "Erreur de traduction");
      setLyricsAssist({
        videoId: reqTrackId,
        targetLang,
        showTranslation: nextShowTrans,
        showRomanization: nextShowRom,
        translations: json.translations || [],
        romanizations: json.romanizations || [],
      });
    } catch (err) {
      if (trackIdRef.current === reqTrackId) {
        showToast(err?.message || "Impossible de traduire les paroles");
      }
    } finally {
      if (trackIdRef.current === reqTrackId) {
        setLoading(false);
      }
    }
  };

  const toggleTranslate = () => {
    if (!hasLines) return;
    const sameTrack = lyricsAssist?.videoId === currentTrack?.id;
    const nextShow = !(sameTrack && lyricsAssist.showTranslation);
    if (!nextShow) {
      setLyricsAssist((prev) => ({ ...prev, showTranslation: false }));
      return;
    }
    if (sameTrack && lyricsAssist.translations?.length === lines.length) {
      setLyricsAssist((prev) => ({ ...prev, showTranslation: true }));
    } else {
      requestTranslation(
        lyricsAssist?.targetLang || "fr",
        true,
        Boolean(sameTrack && lyricsAssist?.showRomanization),
      );
    }
  };

  const toggleRomanize = () => {
    if (!hasLines) return;
    const sameTrack = lyricsAssist?.videoId === currentTrack?.id;
    const nextShow = !(sameTrack && lyricsAssist.showRomanization);
    if (!nextShow) {
      setLyricsAssist((prev) => ({ ...prev, showRomanization: false }));
      return;
    }
    if (sameTrack && lyricsAssist.romanizations?.length === lines.length) {
      setLyricsAssist((prev) => ({ ...prev, showRomanization: true }));
    } else {
      requestTranslation(
        lyricsAssist?.targetLang || "fr",
        Boolean(sameTrack && lyricsAssist?.showTranslation),
        true,
      );
    }
  };

  const sameTrack = lyricsAssist?.videoId === currentTrack?.id;
  const transActive = sameTrack && lyricsAssist?.showTranslation;
  const romActive = sameTrack && lyricsAssist?.showRomanization;
  const offsetMs = settings.lyricsOffsetMs || 0;
  const isEnhanced = menuOpen || offsetMs !== 0;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`np-corner-btn${isEnhanced ? " active" : ""}`}
        title="Outils paroles"
        aria-label="Outils paroles"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((v) => !v)}
      >
        <SlidersHorizontal size={16} />
      </button>

      {menuOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            className="ctx-menu pro-lyrics-menu-portal"
            style={{
              position: "fixed",
              bottom: `${menuPos.bottom}px`,
              right: `${menuPos.right}px`,
              maxHeight: `${menuPos.maxHeight}px`,
              overflowY: "auto",
              width: 248,
              zIndex: 280,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {hasLines && (
              <>
                <div className="pro-lyrics-menu-heading">Paroles</div>

                <button
                  type="button"
                  className="ctx-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setCardOpen(true);
                  }}
                >
                  <Share2 size={15} />
                  Carte Paroles (PNG)
                </button>

                <div className="ctx-sep" />
              </>
            )}

            <div className="pro-lyrics-menu-row">
              <span>Décalage</span>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <button
                  type="button"
                  className="icon-circle-btn"
                  title="Synchro -100 ms"
                  onClick={() =>
                    updateSettings({ lyricsOffsetMs: Math.max(-2000, offsetMs - 100) })
                  }
                >
                  <Minus size={13} />
                </button>
                <span
                  style={{
                    minWidth: 48,
                    textAlign: "center",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {offsetMs > 0 ? `+${offsetMs}` : offsetMs} ms
                </span>
                <button
                  type="button"
                  className="icon-circle-btn"
                  title="Synchro +100 ms"
                  onClick={() =>
                    updateSettings({ lyricsOffsetMs: Math.min(2000, offsetMs + 100) })
                  }
                >
                  <Plus size={13} />
                </button>
                {offsetMs !== 0 && (
                  <button
                    type="button"
                    className="icon-circle-btn"
                    title="Réinitialiser synchro"
                    onClick={() => updateSettings({ lyricsOffsetMs: 0 })}
                  >
                    <RotateCcw size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      <LyricCardModal
        open={cardOpen}
        onClose={() => setCardOpen(false)}
        track={currentTrack}
        lines={lines}
        accentColor={accentColor}
        showToast={showToast}
      />
    </>
  );
}
