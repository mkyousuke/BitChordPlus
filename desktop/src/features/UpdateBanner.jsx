import { useEffect, useState } from "react";
import { Download, ExternalLink, Sparkles, X } from "lucide-react";
import { useI18n } from "../core/i18n.js";

export const DESKTOP_VERSION = "4.0.15";
export const GITHUB_REPO = "mkyousuke/BitChordPlus";
const FORK_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=15`;
const UPSTREAM_LATEST_API = "https://api.github.com/repos/kushagrasinghx/BitChord/releases/latest";

function parseVersion(raw) {
  const cleaned = String(raw || "")
    .trim()
    .replace(/^desktop-v?/i, "")
    .replace(/^pc-v?/i, "")
    .replace(/^v/i, "")
    .replace(/-beta.*$/i, "")
    .replace(/-alpha.*$/i, "");
  const parts = cleaned.split(".").map((n) => Number.parseInt(n, 10) || 0);
  return parts;
}

function isNewerVersion(candidate, current) {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

function isMacOs() {
  if (typeof navigator === "undefined") return false;
  const plat = String(navigator.platform || "").toLowerCase();
  const ua = String(navigator.userAgent || "").toLowerCase();
  return plat.includes("mac") || ua.includes("macintosh");
}

function pickDesktopAsset(assets, fallbackUrl) {
  const list = Array.isArray(assets) ? assets : [];
  const mac = isMacOs();
  if (mac) {
    const zip = list.find(
      (a) =>
        a?.browser_download_url &&
        /\.zip$/i.test(a.name || "") &&
        /mac|darwin|arm64|apple/i.test(a.name || ""),
    );
    if (zip) return zip.browser_download_url;
  } else {
    const exe = list.find(
      (a) => a?.browser_download_url && /\.exe$/i.test(a.name || ""),
    );
    if (exe) return exe.browser_download_url;
  }
  return fallbackUrl;
}

export function UpdateBanner() {
  const { t } = useI18n();
  const [forkUpdate, setForkUpdate] = useState(null);
  const [upstreamNote, setUpstreamNote] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(FORK_RELEASES_API, {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (res.ok && !cancelled) {
          const releases = await res.json().catch(() => null);
          if (Array.isArray(releases)) {
            const mac = isMacOs();
            const candidate = releases.find((r) => {
              if (!r || r.draft) return false;
              const assets = Array.isArray(r.assets) ? r.assets : [];
              const hasDesktopAsset = assets.some((a) =>
                mac
                  ? /mac|darwin|arm64/i.test(a?.name || "") && /\.zip$/i.test(a?.name || "")
                  : /\.exe$/i.test(a?.name || ""),
              );
              const major = parseVersion(r.tag_name)[0] || 0;
              return hasDesktopAsset || major >= 4;
            });
            if (candidate && isNewerVersion(candidate.tag_name, DESKTOP_VERSION)) {
              setForkUpdate({
                version: String(candidate.tag_name || "").replace(/^desktop-v?|^v/i, ""),
                downloadUrl: pickDesktopAsset(candidate.assets, candidate.html_url),
                releaseUrl: candidate.html_url,
              });
            }
          }
        }
      } catch {}

      try {
        const upRes = await fetch(UPSTREAM_LATEST_API, {
          headers: { Accept: "application/vnd.github+json" },
        });
        if (upRes.ok && !cancelled) {
          const up = await upRes.json().catch(() => null);
          if (up?.tag_name && up?.html_url) {
            setUpstreamNote({
              version: String(up.tag_name).replace(/^v/i, ""),
              url: up.html_url,
            });
          }
        }
      } catch {}
    }, 3000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  if (dismissed || !forkUpdate) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 14,
        right: 16,
        zIndex: 280,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 12px 8px 14px",
        borderRadius: 999,
        background: "rgba(18, 16, 24, 0.88)",
        border: "1px solid rgba(255, 255, 255, 0.16)",
        backdropFilter: "blur(18px) saturate(1.3)",
        WebkitBackdropFilter: "blur(18px) saturate(1.3)",
        boxShadow: "0 14px 36px rgba(0, 0, 0, 0.45)",
        color: "#ffffff",
        fontSize: 12.5,
      }}
      role="status"
    >
      <Sparkles size={14} style={{ color: "var(--accent, #ff0033)", flexShrink: 0 }} />
      <span style={{ fontWeight: 600 }}>
        {t("upd_available").replace("{v}", forkUpdate.version)}
      </span>
      <a
        href={forkUpdate.downloadUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="pill primary"
        style={{ padding: "4px 10px", fontSize: 12, textDecoration: "none" }}
      >
        <Download size={12} />
        {t("upd_download")}
      </a>
      {upstreamNote && (
        <a
          href={upstreamNote.url}
          target="_blank"
          rel="noopener noreferrer"
          title={t("upd_upstream").replace("{v}", upstreamNote.version)}
          style={{ color: "rgba(255,255,255,0.68)", display: "inline-flex" }}
        >
          <ExternalLink size={12} />
        </a>
      )}
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={t("upd_close")}
        style={{
          background: "none",
          border: "none",
          color: "rgba(255,255,255,0.65)",
          cursor: "pointer",
          display: "inline-flex",
          padding: 2,
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}
