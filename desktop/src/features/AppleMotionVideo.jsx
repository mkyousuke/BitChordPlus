import { useEffect, useRef, useState } from "react";

const nativeHlsSupported = () =>
  typeof document !== "undefined" &&
  document.createElement("video").canPlayType("application/vnd.apple.mpegurl") !== "";

/**
 * Lightweight muted looping video player for Apple Music motion artwork and artist video banners.
 * - Dynamically imports `hls.js` only when needed.
 * - Automatically pauses when off-screen (IntersectionObserver) or when the window is hidden.
 * - Fades in smoothly over the underlying static artwork once playback starts.
 */
export function AppleMotionVideo({
  url,
  fallbackUrl = null,
  playing = true,
  className = "",
  style = undefined,
  onReady = null,
}) {
  const videoRef = useRef(null);
  const [activeUrl, setActiveUrl] = useState(url || "");
  const [ready, setReady] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(
    () => typeof document === "undefined" || document.visibilityState !== "hidden",
  );

  useEffect(() => {
    setActiveUrl(url || "");
    setReady(false);
  }, [url]);

  useEffect(() => {
    const onVis = () => setTabVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.05 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !activeUrl) return;
    let destroyed = false;
    let hls = null;

    const retry = () => {
      if (fallbackUrl && activeUrl !== fallbackUrl) {
        setActiveUrl(fallbackUrl);
      }
    };

    const isHls = /\.m3u8(?:\?|$)/i.test(activeUrl);
    if (!isHls) {
      el.src = activeUrl;
      el.addEventListener("error", retry, { once: true });
      return () => {
        destroyed = true;
        el.removeEventListener("error", retry);
        if (el.getAttribute("src")) {
          el.removeAttribute("src");
          el.load();
        }
      };
    }

    import("hls.js")
      .then(({ default: Hls }) => {
        if (destroyed) return;
        if (!Hls.isSupported()) {
          if (!nativeHlsSupported()) return;
          el.src = activeUrl;
          el.addEventListener("error", retry, { once: true });
          return;
        }
        hls = new Hls({
          capLevelToPlayerSize: true,
          maxBufferLength: 8,
          maxMaxBufferLength: 14,
          enableWorker: true,
        });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data?.fatal) retry();
        });
        hls.loadSource(activeUrl);
        hls.attachMedia(el);
      })
      .catch(() => retry());

    return () => {
      destroyed = true;
      if (hls) {
        try {
          hls.destroy();
        } catch {}
      }
      el.removeEventListener("error", retry);
      if (el.getAttribute("src")) {
        el.removeAttribute("src");
        el.load();
      }
    };
  }, [activeUrl, fallbackUrl]);

  const shouldPlay = Boolean(playing && inView && tabVisible && activeUrl);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (shouldPlay) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [shouldPlay, activeUrl]);

  if (!activeUrl) return null;

  return (
    <video
      ref={videoRef}
      className={`apple-motion-video${ready ? " is-ready" : ""}${className ? ` ${className}` : ""}`}
      style={style}
      muted
      loop
      playsInline
      autoPlay={shouldPlay}
      disablePictureInPicture
      draggable={false}
      aria-hidden="true"
      onPlaying={() => {
        setReady(true);
        if (onReady) onReady();
      }}
    />
  );
}
