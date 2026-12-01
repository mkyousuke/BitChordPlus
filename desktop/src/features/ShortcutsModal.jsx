import { useEffect, useState } from "react";
import { Keyboard, RotateCcw, X } from "lucide-react";
import { useApp } from "../core/app-context.js";

const SHORTCUTS_KEY = "ytm_bc_v1_shortcuts";
export const IS_MAC =
  typeof navigator !== "undefined" &&
  /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent || "");

const MAC_RESERVED_META_KEYS = new Set(["q", "w", "h", "m", ","]);

export function formatComboForDisplay(combo) {
  const str = String(combo || "");
  if (!IS_MAC) return str;
  const parts = str.split("+").map((part) => {
    if (part === "Ctrl") return "⌘";
    if (part === "Shift") return "⇧";
    if (part === "Alt") return "⌥";
    if (part === "ArrowLeft") return "←";
    if (part === "ArrowRight") return "→";
    if (part === "ArrowUp") return "↑";
    if (part === "ArrowDown") return "↓";
    if (part === "Space") return "Espace";
    return part;
  });
  return parts.join("");
}

export const DEFAULT_SHORTCUTS = {
  togglePlay: { label: "Lecture / Pause", combo: "Space" },
  seekBack: { label: "Reculer de 5 s", combo: "ArrowLeft" },
  seekForward: { label: "Avancer de 5 s", combo: "ArrowRight" },
  seekBackFar: { label: "Reculer de 15 s", combo: "Shift+ArrowLeft" },
  seekForwardFar: { label: "Avancer de 15 s", combo: "Shift+ArrowRight" },
  prevTrack: { label: "Piste précédente", combo: "Ctrl+ArrowLeft" },
  nextTrack: { label: "Piste suivante", combo: "Ctrl+ArrowRight" },
  volUp: { label: "Volume +5 %", combo: "ArrowUp" },
  volDown: { label: "Volume -5 %", combo: "ArrowDown" },
  mute: { label: "Couper / Rétablir le son", combo: "M" },
  lyrics: { label: "Ouvrir / Basculer Paroles", combo: "L" },
  queue: { label: "File d’attente", combo: "Q" },
  equalizer: { label: "Égaliseur & Audio Pro", combo: "E" },
  visualizer: { label: "Changer le visualiseur", combo: "V" },
  pip: { label: "Mini-lecteur flottant (PiP)", combo: "P" },
  shuffle: { label: "Lecture aléatoire", combo: "S" },
  repeat: { label: "Mode répétition", combo: "R" },
  quickSearch: { label: "Recherche rapide", combo: "Ctrl+K" },
  shortcutsHelp: { label: "Aide raccourcis clavier", combo: "Ctrl+/" },
};

export function loadShortcuts() {
  try {
    const raw = localStorage.getItem(SHORTCUTS_KEY);
    if (!raw) return { ...DEFAULT_SHORTCUTS };
    const parsed = JSON.parse(raw);
    const merged = {};
    for (const [k, def] of Object.entries(DEFAULT_SHORTCUTS)) {
      merged[k] = {
        label: def.label,
        combo: typeof parsed?.[k]?.combo === "string" ? parsed[k].combo : def.combo,
      };
    }
    return merged;
  } catch {
    return { ...DEFAULT_SHORTCUTS };
  }
}

export function saveShortcuts(map) {
  try {
    localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(map));
  } catch {}
}

export function formatEventToCombo(e) {
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.shiftKey) parts.push("Shift");
  if (e.altKey) parts.push("Alt");

  let key = e.key;
  if (e.code === "Space" || key === " ") key = "Space";
  else if (key.length === 1) key = key.toUpperCase();

  if (["Control", "Shift", "Alt", "Meta"].includes(key)) return null;
  parts.push(key);
  return parts.join("+");
}

export function matchesShortcut(e, combo) {
  if (!combo) return false;
  const parts = combo.split("+");
  const needCtrl = parts.includes("Ctrl");
  const needShift = parts.includes("Shift");
  const needAlt = parts.includes("Alt");
  const targetKey = parts[parts.length - 1];

  if (IS_MAC && e.metaKey && !needCtrl && MAC_RESERVED_META_KEYS.has(String(e.key || "").toLowerCase())) {
    return false;
  }

  const hasCtrl = Boolean(e.ctrlKey || e.metaKey);
  if (hasCtrl !== needCtrl) return false;
  if (Boolean(e.shiftKey) !== needShift) return false;
  if (Boolean(e.altKey) !== needAlt) return false;

  if (targetKey === "Space") return e.code === "Space";
  if (targetKey.length === 1) return e.key.toUpperCase() === targetKey.toUpperCase();
  return e.key === targetKey;
}

export function ShortcutsModal() {
  const { shortcutsOpen, setShortcutsOpen, shortcuts, setShortcuts, showToast } = useApp();
  const [recordingId, setRecordingId] = useState(null);

  useEffect(() => {
    if (!shortcutsOpen || !recordingId) return;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingId(null);
        return;
      }
      const combo = formatEventToCombo(e);
      if (!combo) return;
      setShortcuts((prev) => {
        const next = {
          ...prev,
          [recordingId]: { ...prev[recordingId], combo },
        };
        saveShortcuts(next);
        return next;
      });
      setRecordingId(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [shortcutsOpen, recordingId, setShortcuts]);

  if (!shortcutsOpen) return null;

  return (
    <div className="modal-backdrop" onClick={() => setShortcutsOpen(false)}>
      <div className="modal-card bc-scroll" style={{ maxHeight: "84vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
            <Keyboard size={18} style={{ color: "var(--accent)" }} />
            Raccourcis clavier
          </h3>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="icon-circle-btn"
              title="Réinitialiser les raccourcis"
              onClick={() => {
                setShortcuts({ ...DEFAULT_SHORTCUTS });
                saveShortcuts(DEFAULT_SHORTCUTS);
                showToast("Raccourcis par défaut restaurés");
              }}
            >
              <RotateCcw size={14} />
            </button>
            <button
              type="button"
              className="icon-circle-btn"
              onClick={() => setShortcutsOpen(false)}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 10 }}>
          Cliquez sur un raccourci pour le réassigner (1–9 permet aussi de sauter de 10 % à 90 % du titre).
        </div>

        <div>
          {Object.entries(shortcuts || DEFAULT_SHORTCUTS).map(([id, item]) => (
            <div key={id} className="pro-shortcut-row">
              <span style={{ fontSize: 13.5, fontWeight: 500 }}>{item.label}</span>
              <button
                type="button"
                className={`pro-kbd${recordingId === id ? " recording" : ""}`}
                onClick={() => setRecordingId(id)}
              >
                {recordingId === id ? "Appuyez sur une touche…" : formatComboForDisplay(item.combo)}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
