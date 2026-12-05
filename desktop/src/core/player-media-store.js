import { useEffect, useState } from "react";

const motionCache = new Map();

let state = {
  trackId: "",
  coverMode: "auto", // "auto" | "static" | "canvas" | "motion"
  menu: null, // null | { x, y, anchorRect }
};

const listeners = new Set();

function emit() {
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {}
  }
}

export function getPlayerMediaState() {
  return state;
}

export function syncPlayerMediaTrack(trackId) {
  const clean = String(trackId || "");
  if (state.trackId === clean) return;
  state = {
    trackId: clean,
    coverMode: "auto",
    menu: state.menu ? { ...state.menu } : null,
  };
  emit();
}

export function setPlayerCoverMode(coverMode) {
  const allowed = new Set(["auto", "static", "canvas", "motion"]);
  const next = allowed.has(coverMode) ? coverMode : "auto";
  if (state.coverMode === next) return;
  state = { ...state, coverMode: next };
  emit();
}

export function openPlayerTrackMenu(opts = {}) {
  state = {
    ...state,
    menu: {
      x: typeof opts.x === "number" ? opts.x : 24,
      y: typeof opts.y === "number" ? opts.y : 24,
      anchorRect: opts.anchorRect || null,
    },
  };
  emit();
}

export function closePlayerTrackMenu() {
  if (!state.menu) return;
  state = { ...state, menu: null };
  emit();
}

export function getCachedMotionArtwork(key) {
  return motionCache.get(key);
}

export function hasCachedMotionArtwork(key) {
  return motionCache.has(key);
}

export function setCachedMotionArtwork(key, val) {
  motionCache.set(key, val);
  if (motionCache.size > 120) {
    const oldest = motionCache.keys().next().value;
    if (oldest) motionCache.delete(oldest);
  }
}

export function usePlayerMediaStore() {
  const [snap, setSnap] = useState(state);
  useEffect(() => {
    listeners.add(setSnap);
    setSnap(state);
    return () => {
      listeners.delete(setSnap);
    };
  }, []);
  return snap;
}
