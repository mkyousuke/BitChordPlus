import { useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Gamepad2,
  Radio,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useApp } from "../core/app-context.js";
import { notifySpotifyCanvasConfigChanged } from "./SpotifyCanvas.jsx";
import { ConnectSessionsSettings } from "./YTMConnect.jsx";

const SPONSOR_CATS = [
  { id: "music_offtopic", label: "Passages non musicaux" },
  { id: "intro", label: "Intro / Silence" },
  { id: "outro", label: "Outro / Crédits" },
  { id: "sponsor", label: "Sponsors" },
  { id: "selfpromo", label: "Auto-promo" },
];

export function IntegrationsPanel() {
  const { sponsorBlock, setSponsorBlock, showToast } = useApp();

  const [canvas, setCanvas] = useState({
    enabled: true,
    configured: false,
    connected: false,
    showInFullscreen: true,
    showInDrawer: true,
    lastError: null,
  });
  const [spDcDraft, setSpDcDraft] = useState("");
  const [showSpDc, setShowSpDc] = useState(false);
  const [canvasBusy, setCanvasBusy] = useState(false);

  const [rpc, setRpc] = useState({
    enabled: true,
    connected: false,
    clientId: "",
    showTimestamps: true,
    showCover: true,
    error: null,
  });
  const [clientIdDraft, setClientIdDraft] = useState("");
  const clientIdInitRef = useRef(false);

  const [lastfm, setLastfm] = useState({
    enabled: false,
    connected: false,
    username: "",
    scrobblePercent: 50,
  });
  const [lfmToken, setLfmToken] = useState("");
  const [lfmUser, setLfmUser] = useState("");
  const [lfmPass, setLfmPass] = useState("");
  const [lfmBusy, setLfmBusy] = useState(false);

  const loadStates = () => {
    fetch("/api/spotify-canvas/status")
      .then((r) => r.json())
      .then((d) => setCanvas(d))
      .catch(() => {});

    fetch("/api/rpc/status")
      .then((r) => r.json())
      .then((d) => {
        setRpc(d);
        if (!clientIdInitRef.current) {
          clientIdInitRef.current = true;
          setClientIdDraft(d.clientId || "");
        }
      })
      .catch(() => {});

    fetch("/api/lastfm/status")
      .then((r) => r.json())
      .then((d) => setLastfm(d))
      .catch(() => {});
  };

  useEffect(() => {
    loadStates();
    const id = setInterval(loadStates, 8000);
    return () => clearInterval(id);
  }, []);

  const updateCanvas = async (patch, msgOk = null) => {
    setCanvasBusy(true);
    try {
      const r = await fetch("/api/spotify-canvas/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json?.error || "Configuration Spotify Canvas invalide");
      setCanvas(json);
      notifySpotifyCanvasConfigChanged(json);
      if (patch.spDc || patch.clearCookie) {
        setSpDcDraft("");
      }
      if (json.lastError) {
        showToast(json.lastError);
      } else if (msgOk) {
        showToast(msgOk);
      }
    } catch (err) {
      showToast(err?.message || "Erreur Spotify Canvas");
    } finally {
      setCanvasBusy(false);
    }
  };

  const testCanvasConnection = async () => {
    setCanvasBusy(true);
    try {
      const r = await fetch("/api/spotify-canvas/test", { method: "POST" });
      const json = await r.json();
      setCanvas(json);
      notifySpotifyCanvasConfigChanged(json);
      if (!r.ok || json.lastError || !json.connected) {
        showToast(json?.error || json?.lastError || "Cookie sp_dc expiré ou invalide");
      } else {
        showToast("Connexion Spotify Canvas validée");
      }
    } catch {
      showToast("Impossible de joindre Spotify");
    } finally {
      setCanvasBusy(false);
    }
  };

  const updateRpc = async (patch) => {
    try {
      const r = await fetch("/api/rpc/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await r.json();
      setRpc(json);
    } catch {
      showToast("Erreur lors de la mise à jour Discord RPC");
    }
  };

  const startLastfmBrowserAuth = async () => {
    setLfmBusy(true);
    try {
      const r = await fetch("/api/lastfm/auth-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json?.error || "Erreur Last.fm");
      setLfmToken(json.token);
      window.open(json.authUrl, "_blank", "noopener");
      showToast("Autorisez l’application dans votre navigateur puis cliquez sur « Valider »");
    } catch (err) {
      showToast(err?.message || "Impossible de démarrer l’auth Last.fm");
    } finally {
      setLfmBusy(false);
    }
  };

  const finishLastfmToken = async () => {
    if (!lfmToken) return;
    setLfmBusy(true);
    try {
      const r = await fetch("/api/lastfm/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: lfmToken }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json?.error || "Autorisation non confirmée");
      setLastfm(json);
      setLfmToken("");
      showToast(`Last.fm connecté (${json.username})`);
    } catch (err) {
      showToast(err?.message || "Connexion Last.fm échouée");
    } finally {
      setLfmBusy(false);
    }
  };

  const connectLastfmPassword = async (e) => {
    e.preventDefault();
    if (!lfmUser.trim() || !lfmPass) return;
    setLfmBusy(true);
    try {
      const r = await fetch("/api/lastfm/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: lfmUser.trim(), password: lfmPass }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json?.error || "Identifiants invalides");
      setLastfm(json);
      setLfmPass("");
      showToast(`Last.fm connecté (${json.username})`);
    } catch (err) {
      showToast(err?.message || "Connexion Last.fm échouée");
    } finally {
      setLfmBusy(false);
    }
  };

  const disconnectLastfm = async () => {
    const r = await fetch("/api/lastfm/disconnect", { method: "POST" });
    setLastfm(await r.json());
    showToast("Last.fm déconnecté");
  };

  const toggleSponsorCategory = (catId) => {
    setSponsorBlock((prev) => {
      const exists = prev.categories.includes(catId);
      const nextCats = exists
        ? prev.categories.filter((c) => c !== catId)
        : [...prev.categories, catId];
      return { ...prev, categories: nextCats };
    });
  };

  const canvasPillClass = !canvas.enabled
    ? "off"
    : !canvas.configured
      ? "off"
      : canvas.lastError
        ? "warn"
        : canvas.connected
          ? "ok"
          : "warn";

  const canvasPillText = !canvas.enabled
    ? "Désactivé"
    : !canvas.configured
      ? "Cookie sp_dc requis"
      : canvas.lastError
        ? canvas.lastError
        : canvas.connected
          ? "Connecté à Spotify"
          : "Cookie enregistré";

  return (
    <>
      <ConnectSessionsSettings />
      <div className="settings-group">
      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
        Intégrations Desktop & Automatisation
      </div>

      {/* Spotify Canvas */}
      <div className="settings-row" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Film size={16} style={{ color: "var(--accent)" }} />
            <span style={{ fontSize: 14.5, fontWeight: 600 }}>Spotify Canvas (boucles vidéo)</span>
            <span className={`pro-status-pill ${canvasPillClass}`}>{canvasPillText}</span>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)", marginTop: 4 }}>
            Affiche automatiquement les vidéos bouclées Spotify Canvas à la place des pochettes statiques dans le lecteur plein écran et le panneau droit.
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!spDcDraft.trim() || canvasBusy) return;
              updateCanvas({ spDc: spDcDraft.trim(), enabled: true }, "Cookie sp_dc enregistré et validé");
            }}
            style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 10 }}
          >
            <div style={{ position: "relative", display: "inline-flex", alignItems: "center", flex: "1 1 240px", maxWidth: 380 }}>
              <input
                type={showSpDc ? "text" : "password"}
                placeholder={
                  canvas.configured
                    ? "Cookie sp_dc enregistré (coller un nouveau pour remplacer)"
                    : "Collez votre cookie sp_dc Spotify…"
                }
                value={spDcDraft}
                onChange={(e) => setSpDcDraft(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                style={{
                  height: 32,
                  width: "100%",
                  padding: "0 34px 0 12px",
                  borderRadius: 999,
                  color: "var(--text)",
                  background: "rgba(var(--glass-rgb), 0.08)",
                  border: "1px solid rgba(var(--glass-rgb), 0.14)",
                  fontSize: 12.5,
                }}
              />
              <button
                type="button"
                aria-label={showSpDc ? "Masquer le cookie" : "Afficher le cookie"}
                onClick={() => setShowSpDc((v) => !v)}
                style={{
                  position: "absolute",
                  right: 8,
                  color: "var(--text-faint)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 4,
                }}
              >
                {showSpDc ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>

            <button
              type="submit"
              className="pill primary"
              disabled={!spDcDraft.trim() || canvasBusy}
              style={{ height: 32, padding: "0 14px", fontSize: 12.5 }}
            >
              <Check size={14} />
              Enregistrer
            </button>

            {canvas.configured && (
              <>
                <button
                  type="button"
                  className="chip"
                  disabled={canvasBusy}
                  onClick={testCanvasConnection}
                >
                  Tester
                </button>
                <button
                  type="button"
                  className="chip"
                  disabled={canvasBusy}
                  title="Supprimer le cookie sp_dc"
                  onClick={() => updateCanvas({ clearCookie: true }, "Cookie sp_dc supprimé")}
                >
                  <Trash2 size={13} style={{ marginRight: 4 }} />
                  Retirer
                </button>
              </>
            )}
          </form>

          {canvas.enabled && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
              <button
                type="button"
                className={`chip${canvas.showInFullscreen ? " active" : ""}`}
                disabled={canvasBusy}
                onClick={() => updateCanvas({ showInFullscreen: !canvas.showInFullscreen })}
              >
                Afficher en plein écran
              </button>
              <button
                type="button"
                className={`chip${canvas.showInDrawer ? " active" : ""}`}
                disabled={canvasBusy}
                onClick={() => updateCanvas({ showInDrawer: !canvas.showInDrawer })}
              >
                Afficher dans la file d’attente droite
              </button>
            </div>
          )}

          <details style={{ marginTop: 8, fontSize: 12, color: "var(--text-faint)" }}>
            <summary style={{ cursor: "pointer", color: "var(--text-dim)", fontWeight: 600 }}>
              Comment obtenir votre cookie sp_dc ?
            </summary>
            <ol style={{ margin: "6px 0 0 18px", lineHeight: 1.55 }}>
              <li>Ouvrez <code>open.spotify.com</code> et connectez-vous à votre compte Spotify.</li>
              <li>Appuyez sur <code>F12</code> (ou <code>⌥⌘I</code> sur Mac) → onglet <strong>Application</strong> (Chrome/Edge) → <strong>Cookies</strong> → <code>https://open.spotify.com</code>.</li>
              <li>Copiez la valeur du cookie nommé <code>sp_dc</code> et collez-la ci-dessus.</li>
            </ol>
          </details>
        </div>
        <button
          type="button"
          className={`chip${canvas.enabled ? " active" : ""}`}
          disabled={canvasBusy}
          onClick={() => updateCanvas({ enabled: !canvas.enabled })}
        >
          {canvas.enabled ? "Activé" : "Désactivé"}
        </button>
      </div>

      {/* Discord RPC */}
      <div className="settings-row" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Gamepad2 size={16} style={{ color: "var(--accent)" }} />
            <span style={{ fontSize: 14.5, fontWeight: 600 }}>Discord Rich Presence</span>
            <span
              className={`pro-status-pill ${
                !rpc.enabled ? "off" : rpc.connected ? "ok" : "warn"
              }`}
            >
              {!rpc.enabled
                ? "Désactivé"
                : rpc.connected
                  ? "Connecté à Discord"
                  : rpc.error || "En attente de Discord"}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)", marginTop: 4 }}>
            Affiche « Écoute sur YouTube Music — BitChord » avec pochette et progression sur votre profil Discord.
          </div>
          {rpc.enabled && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
              <button
                type="button"
                className={`chip${rpc.showTimestamps ? " active" : ""}`}
                onClick={() => updateRpc({ showTimestamps: !rpc.showTimestamps })}
              >
                Barre de temps
              </button>
              <button
                type="button"
                className={`chip${rpc.showCover ? " active" : ""}`}
                onClick={() => updateRpc({ showCover: !rpc.showCover })}
              >
                Pochette album
              </button>
              <div style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                <input
                  type="text"
                  placeholder="Client ID Discord"
                  value={clientIdDraft}
                  onChange={(e) => setClientIdDraft(e.target.value)}
                  style={{
                    height: 30,
                    width: 170,
                    padding: "0 10px",
                    borderRadius: 999,
                    color: "var(--text)",
                    background: "rgba(var(--glass-rgb), 0.08)",
                    border: "1px solid rgba(var(--glass-rgb), 0.14)",
                    fontSize: 12,
                  }}
                />
                <button
                  type="button"
                  className="chip"
                  onClick={() => updateRpc({ clientId: clientIdDraft })}
                >
                  <Check size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          className={`chip${rpc.enabled ? " active" : ""}`}
          onClick={() => updateRpc({ enabled: !rpc.enabled })}
        >
          {rpc.enabled ? "Activé" : "Désactivé"}
        </button>
      </div>

      {/* Last.fm */}
      <div className="settings-row" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Radio size={16} style={{ color: "var(--accent)" }} />
            <span style={{ fontSize: 14.5, fontWeight: 600 }}>Last.fm Scrobbling</span>
            <span className={`pro-status-pill ${lastfm.connected ? "ok" : "off"}`}>
              {lastfm.connected ? `Connecté (${lastfm.username})` : "Non connecté"}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)", marginTop: 4 }}>
            Enregistre automatiquement chaque écoute sur votre profil Last.fm (à 50 % du morceau ou 4 min).
          </div>

          {!lastfm.connected ? (
            <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="pill primary"
                  disabled={lfmBusy}
                  style={{ height: 32, padding: "0 14px", fontSize: 12.5 }}
                  onClick={startLastfmBrowserAuth}
                >
                  <ExternalLink size={14} />
                  Autoriser via navigateur Last.fm
                </button>
                {lfmToken && (
                  <button
                    type="button"
                    className="pill"
                    disabled={lfmBusy}
                    style={{ height: 32, padding: "0 14px", fontSize: 12.5 }}
                    onClick={finishLastfmToken}
                  >
                    <Check size={14} />
                    Valider la connexion Last.fm
                  </button>
                )}
              </div>
              <form
                onSubmit={connectLastfmPassword}
                style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}
              >
                <input
                  type="text"
                  placeholder="Pseudo Last.fm"
                  value={lfmUser}
                  onChange={(e) => setLfmUser(e.target.value)}
                  style={{
                    height: 30,
                    width: 140,
                    padding: "0 10px",
                    borderRadius: 8,
                    color: "var(--text)",
                    background: "rgba(var(--glass-rgb), 0.08)",
                    border: "1px solid rgba(var(--glass-rgb), 0.14)",
                    fontSize: 12,
                  }}
                />
                <input
                  type="password"
                  placeholder="Mot de passe"
                  value={lfmPass}
                  onChange={(e) => setLfmPass(e.target.value)}
                  style={{
                    height: 30,
                    width: 140,
                    padding: "0 10px",
                    borderRadius: 8,
                    color: "var(--text)",
                    background: "rgba(var(--glass-rgb), 0.08)",
                    border: "1px solid rgba(var(--glass-rgb), 0.14)",
                    fontSize: 12,
                  }}
                />
                <button type="submit" className="chip" disabled={lfmBusy}>
                  Connexion directe
                </button>
              </form>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}>
              <button type="button" className="chip" onClick={disconnectLastfm}>
                Déconnecter
              </button>
            </div>
          )}
        </div>
      </div>

      {/* SponsorBlock */}
      <div className="settings-row" style={{ alignItems: "flex-start" }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={16} style={{ color: "var(--accent)" }} />
            <span style={{ fontSize: 14.5, fontWeight: 600 }}>SponsorBlock Musique</span>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text-faint)", marginTop: 4 }}>
            Saute automatiquement les passages non musicaux, intros de clips ou sponsors.
          </div>
          {sponsorBlock.enabled && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
              {SPONSOR_CATS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`chip${sponsorBlock.categories.includes(cat.id) ? " active" : ""}`}
                  onClick={() => toggleSponsorCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          className={`chip${sponsorBlock.enabled ? " active" : ""}`}
          onClick={() => setSponsorBlock((prev) => ({ ...prev, enabled: !prev.enabled }))}
        >
          {sponsorBlock.enabled ? "Activé" : "Désactivé"}
        </button>
      </div>
    </div>
    </>
  );
}
