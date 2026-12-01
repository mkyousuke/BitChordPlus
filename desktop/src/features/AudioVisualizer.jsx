import { useEffect, useRef } from "react";
import { audioEngine } from "../core/audio-pro.js";

export const VISUALIZER_MODES = [
  { id: "off", label: "Désactivé" },
  { id: "bars", label: "Barres" },
  { id: "wave", label: "Onde" },
  { id: "ring", label: "Anneau" },
];

export function AudioVisualizer({
  mode = "bars",
  accentColor = "#ff0033",
  playing = false,
  width = 340,
  height = 68,
  className = "",
}) {
  const canvasRef = useRef(null);
  const freqBufRef = useRef(new Uint8Array(256));
  const timeBufRef = useRef(new Uint8Array(512));

  useEffect(() => {
    if (mode === "off") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let phase = 0;

    const draw = () => {
      raf = 0;
      if (typeof document !== "undefined" && document.hidden) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || width;
      const h = canvas.clientHeight || height;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const freq = freqBufRef.current;
      const time = timeBufRef.current;
      const hasFreq = audioEngine.getFrequencyData(freq);
      const hasTime = audioEngine.getTimeDomainData(time);

      phase += playing ? 0.06 : 0.01;

      if (mode === "bars") {
        const bars = 36;
        const gap = 3;
        const barW = Math.max(2, (w - gap * (bars - 1)) / bars);
        for (let i = 0; i < bars; i += 1) {
          let v = 0;
          if (hasFreq) {
            const bin = Math.min(freq.length - 1, Math.floor(Math.pow(i / bars, 1.35) * 90));
            v = freq[bin] / 255;
          } else if (playing) {
            v = 0.2 + 0.35 * Math.abs(Math.sin(phase + i * 0.42));
          } else {
            v = 0.06;
          }
          const bh = Math.max(3, v * (h - 10));
          const x = i * (barW + gap);
          const y = h - bh - 4;
          ctx.fillStyle = accentColor;
          ctx.globalAlpha = 0.35 + v * 0.65;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, bh, Math.min(4, barW / 2));
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (mode === "wave") {
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = accentColor;
        ctx.shadowBlur = 10;
        ctx.shadowColor = accentColor;
        ctx.beginPath();
        const slices = 72;
        for (let i = 0; i <= slices; i += 1) {
          const x = (i / slices) * w;
          let amp = 0;
          if (hasTime) {
            const idx = Math.floor((i / slices) * (time.length - 1));
            amp = (time[idx] - 128) / 128;
          } else if (playing) {
            amp = 0.3 * Math.sin(phase * 1.4 + i * 0.25) * Math.sin((i / slices) * Math.PI);
          }
          const y = h / 2 + amp * (h * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else if (mode === "ring") {
        const cx = w / 2;
        const cy = h / 2;
        const baseR = Math.min(w, h) * 0.37;
        const spokes = 64;
        ctx.strokeStyle = accentColor;
        ctx.lineCap = "round";
        ctx.lineWidth = 2.4;
        for (let i = 0; i < spokes; i += 1) {
          const ang = (i / spokes) * Math.PI * 2 - Math.PI / 2;
          let v = 0;
          if (hasFreq) {
            const bin = (i * 2) % 96;
            v = freq[bin] / 255;
          } else if (playing) {
            v = 0.2 + 0.3 * Math.abs(Math.sin(phase + i * 0.3));
          }
          const len = 4 + v * (Math.min(w, h) * 0.11);
          const x1 = cx + Math.cos(ang) * baseR;
          const y1 = cy + Math.sin(ang) * baseR;
          const x2 = cx + Math.cos(ang) * (baseR + len);
          const y2 = cy + Math.sin(ang) * (baseR + len);
          ctx.globalAlpha = 0.35 + v * 0.65;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (mode === "ambient") {
        const lvl = audioEngine.getAudioLevel();
        const grad = ctx.createRadialGradient(
          w / 2,
          h / 2,
          4,
          w / 2,
          h / 2,
          Math.max(w, h) * (0.35 + lvl * 0.35),
        );
        grad.addColorStop(0, accentColor);
        grad.addColorStop(1, "transparent");
        ctx.globalAlpha = playing ? 0.28 + lvl * 0.52 : 0.12;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }

      if (playing && !(typeof document !== "undefined" && document.hidden)) {
        raf = requestAnimationFrame(draw);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && playing && !raf) {
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    draw();
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [mode, accentColor, playing, width, height]);

  if (mode === "off") return null;
  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ width: "100%", height: mode === "ring" ? "100%" : height, display: "block" }}
    />
  );
}

function resolveCanvasColor(canvas, rawColor, fallback = "#ff0033") {
  const col = String(rawColor || "").trim();
  if (!col || col === "currentColor") {
    return typeof getComputedStyle === "function"
      ? getComputedStyle(canvas).color || fallback
      : fallback;
  }
  const varMatch = col.match(/^var\(\s*(--[^,\s)]+)/);
  if (varMatch && typeof getComputedStyle === "function") {
    const resolved = getComputedStyle(canvas).getPropertyValue(varMatch[1]).trim();
    if (resolved) return resolved;
  }
  return col;
}

export function MiniSpectrum({ playing = false, accentColor = "#ff0033" }) {
  const canvasRef = useRef(null);
  const freqBufRef = useRef(new Uint8Array(256));
  const smoothBarsRef = useRef([0.16, 0.16, 0.16, 0.16]);
  const prevRawRef = useRef([0, 0, 0, 0]);
  const rollingPeakRef = useRef(0.32);
  const accentRef = useRef(accentColor);
  accentRef.current = accentColor;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const bands = [
      [1, 4],     // Sub / Kick (~47-187 Hz)
      [5, 14],    // Bass / Low-mid (~234-656 Hz)
      [15, 48],   // Vocals / Snare (~703-2250 Hz)
      [49, 140],  // Highs / Hi-hat (~2300-6500 Hz)
    ];

    const draw = () => {
      raf = 0;
      if (typeof document !== "undefined" && document.hidden) return;
      const w = 24;
      const h = 16;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const freq = freqBufRef.current;
      const hasFreq = playing && audioEngine.getFrequencyData(freq);
      const nowSec = performance.now() / 1000;
      const smooth = smoothBarsRef.current;
      const prevRaw = prevRawRef.current;
      const fillCol = playing
        ? resolveCanvasColor(canvas, accentRef.current, "#ff0033")
        : "rgba(255, 255, 255, 0.55)";

      const bandVals = [0, 0, 0, 0];
      let maxBandRaw = 0;
      if (hasFreq) {
        for (let i = 0; i < 4; i += 1) {
          const [startBin, endBin] = bands[i];
          let sum = 0;
          let peak = 0;
          let count = 0;
          for (let b = startBin; b <= endBin && b < freq.length; b += 1) {
            const val = freq[b] / 255;
            sum += val;
            if (val > peak) peak = val;
            count += 1;
          }
          const avg = count > 0 ? sum / count : 0;
          // Blend average and band peak with spectral tilt compensation for higher bands
          const bandWeight = i === 0 ? 0.92 : i === 1 ? 1.05 : i === 2 ? 1.24 : 1.52;
          const combined = Math.max(0, (avg * 0.65 + peak * 0.35) * bandWeight - 0.025);
          bandVals[i] = combined;
          if (combined > maxBandRaw) maxBandRaw = combined;
        }
        // Slow-decaying auto-gain so quiet and loud tracks both move in rhythm without clipping
        rollingPeakRef.current = Math.max(
          0.22,
          maxBandRaw > rollingPeakRef.current
            ? rollingPeakRef.current + (maxBandRaw - rollingPeakRef.current) * 0.35
            : rollingPeakRef.current * 0.992,
        );
      }

      for (let i = 0; i < 4; i += 1) {
        let target = 0.16;
        if (!playing) {
          target = 0.16;
        } else if (hasFreq) {
          const raw = bandVals[i];
          const transient = Math.max(0, raw - prevRaw[i]) * 1.4;
          prevRaw[i] = raw;
          if (raw < 0.02 && transient < 0.015) {
            // Musical silence / beat break: drop cleanly to minimal height instead of faking motion
            target = 0.16;
          } else {
            const norm = Math.min(1, (raw + transient * 0.45) / rollingPeakRef.current);
            target = Math.max(0.16, Math.min(1, 0.16 + Math.pow(norm, 0.85) * 0.84));
          }
        } else {
          // Only used for remote Connect playback mirror or rare iframe fallback where FFT isn't available
          target = 0.24 + 0.52 * Math.abs(Math.sin(nowSec * 4.4 + i * 1.15));
        }
        const rate = target > smooth[i] ? 0.68 : 0.22;
        smooth[i] += (target - smooth[i]) * rate;
        const bh = Math.max(2.5, smooth[i] * h);
        const x = i * 5 + 2;
        const y = h - bh;
        ctx.fillStyle = fillCol;
        ctx.globalAlpha = playing ? 0.96 : 0.65;
        if (typeof ctx.roundRect === "function") {
          ctx.beginPath();
          ctx.roundRect(x, y, 3, bh, 1.5);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, 3, bh);
        }
      }
      ctx.globalAlpha = 1;
      if (playing && !(typeof document !== "undefined" && document.hidden)) {
        raf = requestAnimationFrame(draw);
      }
    };

    const onVisibility = () => {
      if (!document.hidden && playing && !raf) {
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    draw();
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [playing]);

  return (
    <canvas
      ref={canvasRef}
      width={24}
      height={16}
      aria-hidden="true"
      style={{ width: 24, height: 16, flexShrink: 0, display: "block" }}
    />
  );
}
