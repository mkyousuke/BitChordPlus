import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { audioEngine, EQ_FREQUENCIES, EQ_PRESETS } from "../core/audio-pro.js";
import { useApp } from "../core/app-context.js";

function freqLabel(hz) {
  return hz >= 1000 ? `${hz / 1000}k` : String(hz);
}

function EqVerticalSlider({
  value,
  min = -12,
  max = 12,
  step = 0.5,
  label,
  disabled = false,
  onChange,
}) {
  const trackRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const clampSnap = (raw) => {
    const clamped = Math.max(min, Math.min(max, raw));
    const snapped = Math.round(clamped / step) * step;
    return Number(snapped.toFixed(2));
  };

  const updateFromClientY = (clientY) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    onChange(clampSnap(min + ratio * (max - min)));
  };

  const ratio = Math.max(0, Math.min(1, (value - min) / Math.max(1e-6, max - min)));
  const zeroRatio = Math.max(0, Math.min(1, (0 - min) / Math.max(1e-6, max - min)));
  const bottomPct = Math.min(ratio, zeroRatio) * 100;
  const fillHeightPct = Math.abs(ratio - zeroRatio) * 100;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-orientation="vertical"
      className={`eq-vslider${dragging ? " is-dragging" : ""}${disabled ? " is-disabled" : ""}`}
      title={`${label} : ${value > 0 ? `+${value}` : value} dB (double-clic pour 0 dB)`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        updateFromClientY(e.clientY);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        updateFromClientY(e.clientY);
      }}
      onPointerUp={(e) => {
        if (!dragging) return;
        setDragging(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {}
      }}
      onPointerCancel={() => setDragging(false)}
      onDoubleClick={() => onChange(0)}
      onWheel={(e) => {
        e.preventDefault();
        onChange(clampSnap(value + (e.deltaY < 0 ? step : -step)));
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowRight") {
          e.preventDefault();
          onChange(clampSnap(value + step));
        } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
          e.preventDefault();
          onChange(clampSnap(value - step));
        } else if (e.key === "Home") {
          e.preventDefault();
          onChange(min);
        } else if (e.key === "End") {
          e.preventDefault();
          onChange(max);
        }
      }}
    >
      <div className="eq-vslider-track">
        <div className="eq-vslider-zero" style={{ bottom: `${(zeroRatio * 100).toFixed(1)}%` }} />
        <div
          className="eq-vslider-fill"
          style={{
            bottom: `${bottomPct.toFixed(2)}%`,
            height: `${fillHeightPct.toFixed(2)}%`,
          }}
        />
        <div className="eq-vslider-thumb" style={{ bottom: `${(ratio * 100).toFixed(2)}%` }} />
      </div>
    </div>
  );
}

export function EqualizerModal() {
  const { eqOpen, setEqOpen, playback, showToast } = useApp();
  const [pro, setPro] = useState(() => audioEngine.getProSnapshot());
  const [devices, setDevices] = useState([]);

  useEffect(() => {
    return audioEngine.subscribePro(setPro);
  }, []);

  useEffect(() => {
    if (!eqOpen) return;
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        const outputs = list.filter((d) => d.kind === "audiooutput");
        setDevices(outputs);
      })
      .catch(() => setDevices([]));
  }, [eqOpen]);

  const svgPath = useMemo(() => {
    const w = 680;
    const h = 76;
    const padX = 24;
    const usableW = w - padX * 2;
    const pts = pro.eqGains.map((db, idx) => {
      const val = pro.eqEnabled ? db : 0;
      const x = padX + (idx / (EQ_FREQUENCIES.length - 1)) * usableW;
      const y = h / 2 - (val / 12) * (h * 0.38);
      return [x, y];
    });
    if (pts.length === 0) return "";
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i += 1) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const cx = ((prev[0] + cur[0]) / 2).toFixed(1);
      d += ` Q ${prev[0].toFixed(1)} ${prev[1].toFixed(1)}, ${cx} ${((prev[1] + cur[1]) / 2).toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    d += ` T ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
    return d;
  }, [pro.eqGains, pro.eqEnabled]);

  if (!eqOpen) return null;

  const isIframe = playback?.backend === "iframe";

  const applyPreset = (key) => {
    const preset = EQ_PRESETS[key];
    if (!preset) return;
    audioEngine.updateProSettings({
      eqEnabled: true,
      eqPreset: key,
      eqGains: [...preset.gains],
    });
  };

  const setBandGain = (idx, db) => {
    const next = [...pro.eqGains];
    next[idx] = Math.max(-12, Math.min(12, Number(db)));
    audioEngine.updateProSettings({
      eqEnabled: true,
      eqPreset: "custom",
      eqGains: next,
    });
  };

  const applySpeedPreset = (label, rate, preservePitch, reverb) => {
    audioEngine.updateProSettings({
      playbackRate: rate,
      preservesPitch: preservePitch,
      reverbWet: reverb,
    });
    showToast(`Mode « ${label} » appliqué`);
  };

  return (
    <div className="modal-backdrop" onClick={() => setEqOpen(false)}>
      <div className="modal-card pro-eq-modal bc-scroll" onClick={(e) => e.stopPropagation()}>
        <div className="eq-header">
          <div className="eq-title-group">
            <h3 className="eq-title">Égaliseur</h3>
            {pro.streamMeta?.codec && (
              <span className="profile-badge">
                {pro.streamMeta.offline ? "Hors-ligne · " : ""}
                {pro.streamMeta.codec}
                {pro.streamMeta.bitrate ? ` · ${Math.round(pro.streamMeta.bitrate / 1000)} kbps` : ""}
              </span>
            )}
          </div>
          <div className="eq-header-actions">
            <button
              type="button"
              className={`eq-toggle-pill${pro.eqEnabled ? " is-active" : ""}`}
              onClick={() => audioEngine.updateProSettings({ eqEnabled: !pro.eqEnabled })}
            >
              {pro.eqEnabled ? "Activé" : "Désactivé"}
            </button>
            <button
              type="button"
              className="icon-circle-btn"
              title="Réinitialiser l'égaliseur"
              onClick={() => {
                audioEngine.updateProSettings({
                  eqEnabled: true,
                  eqPreset: "flat",
                  eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                  preampDb: 0,
                  bassBoostDb: 0,
                  reverbWet: 0,
                  playbackRate: 1,
                  preservesPitch: true,
                });
                showToast("Paramètres audio réinitialisés");
              }}
            >
              <RotateCcw size={14} />
            </button>
            <button
              type="button"
              className="icon-circle-btn"
              aria-label="Fermer"
              onClick={() => setEqOpen(false)}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {isIframe && (
          <div
            style={{
              marginBottom: 10,
              padding: "8px 12px",
              borderRadius: 10,
              background: "rgba(255, 255, 255, 0.05)",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              fontSize: 12.5,
              color: "rgba(255, 255, 255, 0.72)",
            }}
          >
            Cette piste est lue via le lecteur YouTube de repli : le DSP s’applique uniquement aux flux audio directs.
          </div>
        )}

        <div className="eq-presets-bar">
          {Object.entries(EQ_PRESETS).map(([key, item]) => (
            <button
              key={key}
              type="button"
              className={`eq-preset-btn${pro.eqPreset === key ? " active" : ""}`}
              onClick={() => applyPreset(key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="eq-curve-box">
          <svg viewBox="0 0 680 76" width="100%" height="100%" preserveAspectRatio="none">
            <defs>
              <linearGradient id="eqAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.0)" />
              </linearGradient>
            </defs>
            <line x1="0" y1="16" x2="680" y2="16" stroke="rgba(255,255,255,0.06)" />
            <line x1="0" y1="38" x2="680" y2="38" stroke="rgba(255,255,255,0.14)" strokeDasharray="3 4" />
            <line x1="0" y1="60" x2="680" y2="60" stroke="rgba(255,255,255,0.06)" />
            <path d={`${svgPath} L 656 76 L 24 76 Z`} fill="url(#eqAreaGrad)" />
            <path
              d={svgPath}
              fill="none"
              stroke="rgba(255,255,255,0.9)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <div className="eq-sliders-grid" style={{ opacity: pro.eqEnabled ? 1 : 0.45 }}>
          {EQ_FREQUENCIES.map((freq, idx) => (
            <div key={freq} className="eq-band-col">
              <span className="eq-band-db">
                {pro.eqGains[idx] > 0 ? `+${pro.eqGains[idx]}` : pro.eqGains[idx]}
              </span>
              <div className="eq-slider-wrap">
                <EqVerticalSlider
                  value={pro.eqGains[idx]}
                  min={-12}
                  max={12}
                  step={0.5}
                  disabled={!pro.eqEnabled}
                  label={`${freqLabel(freq)} Hz`}
                  onChange={(nextDb) => setBandGain(idx, nextDb)}
                />
              </div>
              <span className="eq-band-freq">{freqLabel(freq)}</span>
            </div>
          ))}
        </div>

        <div className="pro-dsp-grid">
          <div className="pro-subcard">
            <div className="pro-subcard-head">
              <span>Dynamique &amp; Fondu</span>
            </div>

            <label className="eq-control-label">
              <div className="eq-control-top">
                <span>Préampli</span>
                <span className="eq-control-val">
                  {pro.preampDb > 0 ? `+${pro.preampDb}` : pro.preampDb} dB
                </span>
              </div>
              <input
                type="range"
                className="pro-h-range"
                min={-12}
                max={12}
                step={0.5}
                value={pro.preampDb}
                onChange={(e) =>
                  audioEngine.updateProSettings({ preampDb: Number(e.target.value) })
                }
              />
            </label>

            <label className="eq-control-label">
              <div className="eq-control-top">
                <span>Renforcement des basses (90 Hz)</span>
                <span className="eq-control-val">+{pro.bassBoostDb} dB</span>
              </div>
              <input
                type="range"
                className="pro-h-range"
                min={0}
                max={12}
                step={0.5}
                value={pro.bassBoostDb}
                onChange={(e) =>
                  audioEngine.updateProSettings({ bassBoostDb: Number(e.target.value) })
                }
              />
            </label>

            <label className="eq-control-label">
              <div className="eq-control-top">
                <span>Fondu enchaîné</span>
                <span className="eq-control-val">
                  {pro.crossfadeSec > 0 ? `${pro.crossfadeSec} s` : "Désactivé"}
                </span>
              </div>
              <input
                type="range"
                className="pro-h-range"
                min={0}
                max={12}
                step={1}
                value={pro.crossfadeSec}
                onChange={(e) =>
                  audioEngine.updateProSettings({ crossfadeSec: Number(e.target.value) })
                }
              />
            </label>

            <div className="eq-switch-row">
              <span>AutoMix</span>
              <button
                type="button"
                className={`eq-toggle-pill${pro.automix ? " is-active" : ""}`}
                onClick={() => audioEngine.updateProSettings({ automix: !pro.automix })}
              >
                {pro.automix ? "Activé" : "Désactivé"}
              </button>
            </div>
          </div>

          <div className="pro-subcard">
            <div className="pro-subcard-head">
              <span>Lecture &amp; Sortie</span>
            </div>

            <label className="eq-control-label">
              <div className="eq-control-top">
                <span>Vitesse de lecture</span>
                <span className="eq-control-val">{pro.playbackRate.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                className="pro-h-range"
                min={0.5}
                max={2}
                step={0.05}
                value={pro.playbackRate}
                onChange={(e) =>
                  audioEngine.updateProSettings({ playbackRate: Number(e.target.value) })
                }
              />
            </label>

            <label className="eq-control-label">
              <div className="eq-control-top">
                <span>Réverbération</span>
                <span className="eq-control-val">{Math.round(pro.reverbWet * 100)} %</span>
              </div>
              <input
                type="range"
                className="pro-h-range"
                min={0}
                max={1}
                step={0.05}
                value={pro.reverbWet}
                onChange={(e) =>
                  audioEngine.updateProSettings({ reverbWet: Number(e.target.value) })
                }
              />
            </label>

            <div className="eq-switch-row">
              <span>Conserver la tonalité</span>
              <button
                type="button"
                className={`eq-toggle-pill${pro.preservesPitch ? " is-active" : ""}`}
                onClick={() =>
                  audioEngine.updateProSettings({ preservesPitch: !pro.preservesPitch })
                }
              >
                {pro.preservesPitch ? "Activé" : "Désactivé"}
              </button>
            </div>

            <div className="eq-presets-bar" style={{ marginBottom: 2 }}>
              <button
                type="button"
                className={`eq-preset-btn${pro.playbackRate === 1 && pro.reverbWet === 0 ? " active" : ""}`}
                style={{ padding: "5px 9px", fontSize: 12 }}
                onClick={() => applySpeedPreset("Normal", 1, true, 0)}
              >
                Normal
              </button>
              <button
                type="button"
                className={`eq-preset-btn${Math.abs(pro.playbackRate - 0.85) < 0.01 && pro.reverbWet > 0 ? " active" : ""}`}
                style={{ padding: "5px 9px", fontSize: 12 }}
                onClick={() => applySpeedPreset("Slowed + Reverb", 0.85, false, 0.35)}
              >
                Slowed + Reverb
              </button>
              <button
                type="button"
                className={`eq-preset-btn${Math.abs(pro.playbackRate - 1.25) < 0.01 && pro.reverbWet === 0 ? " active" : ""}`}
                style={{ padding: "5px 9px", fontSize: 12 }}
                onClick={() => applySpeedPreset("Nightcore", 1.25, false, 0)}
              >
                Nightcore
              </button>
            </div>

            <label className="eq-control-label" style={{ marginTop: 2 }}>
              <span>Périphérique de sortie</span>
              <select
                className="pro-select"
                style={{ width: "100%", marginTop: 4 }}
                value={pro.outputDeviceId || "default"}
                onChange={(e) =>
                  audioEngine.updateProSettings({ outputDeviceId: e.target.value })
                }
              >
                <option value="default">Sortie système par défaut</option>
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Sortie audio (${d.deviceId.slice(0, 8)})`}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
