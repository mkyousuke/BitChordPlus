import { useRef } from "react";
import { Download, Palette, RotateCcw, Upload } from "lucide-react";
import { useApp } from "../core/app-context.js";

const ACCENT_SWATCHES = [
  "#ff0033",
  "#fa233b",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#e2e8f0",
];

export const DEFAULT_CUSTOM_THEME = {
  autoCoverAccent: true,
  customAccent: "#ff0033",
  glassMult: 1,
  cardRadius: 10,
  blurMult: 1,
};

export function ThemeStudio() {
  const { customTheme, setCustomTheme, showToast } = useApp();
  const fileRef = useRef(null);

  const patchTheme = (patch) => {
    setCustomTheme((prev) => ({ ...DEFAULT_CUSTOM_THEME, ...prev, ...patch }));
  };

  const exportTheme = () => {
    const blob = new Blob([JSON.stringify(customTheme, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bitchord-theme.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Thème exporté en JSON");
  };

  const importTheme = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        patchTheme({
          autoCoverAccent: Boolean(parsed.autoCoverAccent ?? true),
          customAccent: typeof parsed.customAccent === "string" ? parsed.customAccent : "#ff0033",
          glassMult: Math.max(0.4, Math.min(1.8, Number(parsed.glassMult || 1))),
          cardRadius: Math.max(2, Math.min(24, Number(parsed.cardRadius ?? 10))),
          blurMult: Math.max(0.4, Math.min(2, Number(parsed.blurMult || 1))),
        });
        showToast("Thème personnalisé importé");
      } catch {
        showToast("Fichier thème JSON invalide");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="settings-group">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          marginBottom: 6,
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
          <Palette size={17} style={{ color: "var(--accent)" }} />
          Studio Thème & Couleurs
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" className="chip" onClick={exportTheme}>
            <Download size={13} style={{ marginRight: 4 }} />
            Exporter
          </button>
          <button type="button" className="chip" onClick={() => fileRef.current?.click()}>
            <Upload size={13} style={{ marginRight: 4 }} />
            Importer
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => {
              setCustomTheme({ ...DEFAULT_CUSTOM_THEME });
              showToast("Studio Thème réinitialisé");
            }}
          >
            <RotateCcw size={13} style={{ marginRight: 4 }} />
            Défaut
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={importTheme}
          />
        </div>
      </div>

      <div className="settings-row">
        <div>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>Couleur dynamique de la pochette</div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>
            Extraire automatiquement la couleur d’accent depuis la pochette du titre en cours
          </div>
        </div>
        <button
          type="button"
          className={`chip${customTheme.autoCoverAccent ? " active" : ""}`}
          onClick={() => patchTheme({ autoCoverAccent: !customTheme.autoCoverAccent })}
        >
          {customTheme.autoCoverAccent ? "Automatique" : "Couleur fixe"}
        </button>
      </div>

      <div className="settings-row">
        <div>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>Couleur d’accent personnalisée</div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>
            Utilisée immédiatement lorsque l’extraction automatique est désactivée
          </div>
        </div>
        <div className="pro-swatch-row">
          {ACCENT_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`pro-swatch-dot${customTheme.customAccent === hex && !customTheme.autoCoverAccent ? " active" : ""}`}
              style={{ background: hex }}
              aria-label={`Couleur ${hex}`}
              onClick={() => patchTheme({ customAccent: hex, autoCoverAccent: false })}
            />
          ))}
          <input
            type="color"
            value={customTheme.customAccent || "#ff0033"}
            onChange={(e) => patchTheme({ customAccent: e.target.value, autoCoverAccent: false })}
            style={{ width: 28, height: 28, border: "none", background: "transparent", cursor: "pointer" }}
            title="Choisir une couleur personnalisée"
          />
        </div>
      </div>

      <div className="settings-row">
        <div>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>
            Opacité du verre ({Math.round(customTheme.glassMult * 100)} %)
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>
            Ajuste la transparence des surfaces dépolies et des cartes
          </div>
        </div>
        <input
          type="range"
          min={0.5}
          max={1.7}
          step={0.05}
          value={customTheme.glassMult}
          onChange={(e) => patchTheme({ glassMult: Number(e.target.value) })}
          style={{ width: 150, accentColor: "var(--accent)", cursor: "pointer" }}
        />
      </div>

      <div className="settings-row">
        <div>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>
            Arrondi des cartes ({customTheme.cardRadius} px)
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)" }}>
            Personnalise la courbure des pochettes et tuiles d’interface
          </div>
        </div>
        <input
          type="range"
          min={2}
          max={22}
          step={1}
          value={customTheme.cardRadius}
          onChange={(e) => patchTheme({ cardRadius: Number(e.target.value) })}
          style={{ width: 150, accentColor: "var(--accent)", cursor: "pointer" }}
        />
      </div>
    </div>
  );
}
