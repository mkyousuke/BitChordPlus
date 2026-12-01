import { useState } from "react";
import { Cloud, ExternalLink, Globe, Laptop, Layers, Sparkles, TrendingUp, X } from "lucide-react";
import { FIREBASE_README_URL, SUPPORTED_LANGS, useI18n } from "../core/i18n.js";
import { loadYtmConnectConfig, saveYtmConnectConfig } from "./YTMConnect.jsx";

const ONBOARDING_DONE_KEY = "ytm_bc_v1_onboarding_done";
const USER_NAME_KEY = "ytm_bc_v1_user_name";

export function OnboardingModal() {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(ONBOARDING_DONE_KEY) !== "1";
    } catch {
      return false;
    }
  });
  const [step, setStep] = useState(0);
  const { lang, setLang, t } = useI18n();
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(USER_NAME_KEY) || loadYtmConnectConfig().deviceName || "";
    } catch {
      return "";
    }
  });

  if (!open) return null;

  const persistNameAndNext = (e) => {
    e?.preventDefault();
    const clean = String(name || "").trim();
    if (clean) {
      try {
        localStorage.setItem(USER_NAME_KEY, clean);
      } catch {}
      const cfg = loadYtmConnectConfig();
      const saved = saveYtmConnectConfig({ ...cfg, deviceName: clean });
      try {
        window.dispatchEvent(new CustomEvent("ytm:connect-config-changed", { detail: saved }));
      } catch {}
    }
    setStep(1);
  };

  const finishOnboarding = () => {
    try {
      localStorage.setItem(ONBOARDING_DONE_KEY, "1");
    } catch {}
    setOpen(false);
  };

  const features = [
    { icon: Laptop, title: t("ob_f1_title"), desc: t("ob_f1_desc") },
    { icon: TrendingUp, title: t("ob_f2_title"), desc: t("ob_f2_desc") },
    { icon: Layers, title: t("ob_f3_title"), desc: t("ob_f3_desc") },
    { icon: Sparkles, title: t("ob_f4_title"), desc: t("ob_f4_desc") },
  ];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        background: "radial-gradient(circle at 20% 20%, rgba(255,30,60,0.22), rgba(8,8,12,0.9) 62%)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 560,
          maxHeight: "90vh",
          overflowY: "auto",
          borderRadius: 22,
          padding: "26px 26px 22px",
          background: "linear-gradient(160deg, rgba(28,28,34,0.92), rgba(14,14,18,0.96))",
          border: "1px solid rgba(255,255,255,0.14)",
          boxShadow: "0 30px 90px rgba(0,0,0,0.65)",
          color: "#fff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
          <span
            className="profile-badge"
            style={{
              background: "rgba(255,45,85,0.18)",
              color: "#ff7891",
              border: "1px solid rgba(255,45,85,0.35)",
            }}
          >
            {t("ob_badge")}
          </span>
          <button
            type="button"
            onClick={finishOnboarding}
            aria-label="Fermer"
            style={{
              border: "none",
              background: "rgba(255,255,255,0.08)",
              color: "rgba(255,255,255,0.72)",
              width: 32,
              height: 32,
              borderRadius: 999,
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <X size={16} />
          </button>
        </div>

        {step === 0 ? (
          <form onSubmit={persistNameAndNext}>
            <h2 style={{ fontSize: 26, fontWeight: 800, margin: "0 0 6px", letterSpacing: "-0.02em" }}>
              {t("ob_title_step1")}
            </h2>
            <p style={{ fontSize: 13.5, color: "rgba(255,255,255,0.7)", margin: "0 0 18px", lineHeight: 1.45 }}>
              {t("ob_subtitle_step1")}
            </p>

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.75)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <Globe size={14} />
                {t("ob_lang_label")}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                {SUPPORTED_LANGS.map((item) => {
                  const active = item.code === lang;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLang(item.code)}
                      className={active ? "pill primary" : "pill"}
                      style={{ justifyContent: "center", width: "100%" }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <label
                htmlFor="ytm-onboarding-name"
                style={{ display: "block", fontSize: 12, fontWeight: 700, color: "rgba(255,255,255,0.75)", marginBottom: 6 }}
              >
                {t("ob_name_label")}
              </label>
              <input
                id="ytm-onboarding-name"
                type="text"
                className="pro-input"
                value={name}
                maxLength={40}
                placeholder={t("ob_name_placeholder")}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>

            <button type="submit" className="pill primary" style={{ width: "100%", justifyContent: "center", height: 42, fontSize: 14 }}>
              {t("ob_next")}
            </button>
          </form>
        ) : (
          <div>
            <h2 style={{ fontSize: 25, fontWeight: 800, margin: "0 0 6px", letterSpacing: "-0.02em" }}>
              {t("ob_title_step2")}
            </h2>
            <p style={{ fontSize: 13.5, color: "rgba(255,255,255,0.7)", margin: "0 0 14px", lineHeight: 1.45 }}>
              {t("ob_subtitle_step2")}
            </p>

            <div style={{ display: "grid", gap: 9, marginBottom: 14 }}>
              {features.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 11,
                      padding: "10px 12px",
                      borderRadius: 13,
                      background: "rgba(255,255,255,0.05)",
                      border: "1px solid rgba(255,255,255,0.09)",
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 9,
                        background: "rgba(255,45,85,0.16)",
                        color: "#ff6b86",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 2 }}>{feat.title}</div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.68)", lineHeight: 1.4 }}>{feat.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                padding: "12px 14px",
                borderRadius: 14,
                background: "rgba(255,179,64,0.1)",
                border: "1px solid rgba(255,179,64,0.3)",
                marginBottom: 18,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: "#ffd27d", marginBottom: 4 }}>
                <Cloud size={15} />
                {t("ob_firebase_title")}
              </div>
              <div style={{ fontSize: 12.2, color: "rgba(255,255,255,0.82)", lineHeight: 1.45, marginBottom: 8 }}>
                {t("ob_firebase_body")}
              </div>
              <a
                href={FIREBASE_README_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="pill"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  textDecoration: "none",
                  background: "rgba(255,255,255,0.1)",
                  color: "#fff",
                  fontSize: 12.5,
                }}
              >
                <ExternalLink size={13} />
                {t("ob_firebase_cta")}
              </a>
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="pill"
                onClick={() => setStep(0)}
                style={{ justifyContent: "center", minWidth: 110 }}
              >
                {t("ob_back")}
              </button>
              <button
                type="button"
                className="pill primary"
                onClick={finishOnboarding}
                style={{ flex: 1, justifyContent: "center", height: 42, fontSize: 14 }}
              >
                {t("ob_finish")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
