import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Moon } from "lucide-react";
import { audioEngine } from "../core/audio-pro.js";
import { formatTime, useApp } from "../core/app-context.js";

const PRESET_DURATIONS = [15, 30, 45, 60];
const MENU_WIDTH = 248;

export function SleepTimerMenu() {
  const { showToast } = useApp();
  const [open, setOpen] = useState(false);
  const [customMin, setCustomMin] = useState("20");
  const [timerState, setTimerState] = useState(() => audioEngine.getSleepTimerState());
  const [pos, setPos] = useState({ left: 16, bottom: 86 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const unsub = audioEngine.subscribePro((snap) => {
      setTimerState(snap.sleepTimer);
    });
    const id = setInterval(() => {
      setTimerState(audioEngine.getSleepTimerState());
    }, 1000);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, []);

  const updatePosition = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.max(
      12,
      Math.min(
        window.innerWidth - MENU_WIDTH - 12,
        rect.left + rect.width / 2 - MENU_WIDTH / 2,
      ),
    );
    const bottom = Math.max(12, window.innerHeight - rect.top + 10);
    setPos({ left, bottom });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const isActive = timerState.mode !== "off";

  const choose = (mode, minutes = 0) => {
    audioEngine.setSleepTimer({ mode, minutes });
    setOpen(false);
    if (mode === "off") showToast("Minuteur de sommeil désactivé");
    else if (mode === "end_of_track") showToast("Arrêt programmé à la fin du titre");
    else showToast(`Minuteur de sommeil réglé sur ${minutes} min`);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`bar-btn${isActive ? " active pro-badge-timer" : ""}`}
        title="Minuteur de sommeil"
        aria-label="Minuteur de sommeil"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
      >
        <Moon size={15} />
        {timerState.mode === "minutes" && <span>{formatTime(timerState.remainingSec)}</span>}
        {timerState.mode === "end_of_track" && <span>Fin</span>}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="pro-popover pro-popover-portal"
            role="menu"
            style={{
              position: "fixed",
              left: pos.left,
              bottom: pos.bottom,
              right: "auto",
              width: MENU_WIDTH,
              zIndex: 240,
            }}
          >
            <div className="pro-popover-title">Minuteur de sommeil</div>
            <button
              type="button"
              className="ctx-item"
              style={{ color: timerState.mode === "off" ? "var(--accent)" : undefined }}
              onClick={() => choose("off")}
            >
              Désactivé
            </button>
            <button
              type="button"
              className="ctx-item"
              style={{ color: timerState.mode === "end_of_track" ? "var(--accent)" : undefined }}
              onClick={() => choose("end_of_track")}
            >
              À la fin du titre actuel
            </button>
            {PRESET_DURATIONS.map((mins) => (
              <button
                key={mins}
                type="button"
                className="ctx-item"
                style={{
                  color:
                    timerState.mode === "minutes" && timerState.minutes === mins
                      ? "var(--accent)"
                      : undefined,
                }}
                onClick={() => choose("minutes", mins)}
              >
                Dans {mins} minutes
              </button>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = Math.max(1, Math.min(480, Number(customMin) || 20));
                choose("minutes", val);
              }}
              style={{
                display: "flex",
                gap: 6,
                marginTop: 8,
                paddingTop: 8,
                borderTop: "1px solid rgba(var(--glass-rgb), 0.1)",
              }}
            >
              <input
                type="number"
                min={1}
                max={480}
                value={customMin}
                onChange={(e) => setCustomMin(e.target.value)}
                aria-label="Durée personnalisée en minutes"
                style={{
                  width: 72,
                  height: 30,
                  padding: "0 8px",
                  borderRadius: 8,
                  color: "var(--text)",
                  background: "rgba(var(--glass-rgb), 0.08)",
                  border: "1px solid rgba(var(--glass-rgb), 0.14)",
                  fontSize: 12.5,
                }}
              />
              <button type="submit" className="pill primary" style={{ height: 30, padding: "0 12px", fontSize: 12 }}>
                Démarrer (min)
              </button>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
