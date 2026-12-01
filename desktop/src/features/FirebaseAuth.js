const STORAGE_KEY = "ytm_bc_v1_firebase_auth";

export function loadFirebaseAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { apiKey: "", email: "", idToken: "", refreshToken: "", expiresAt: 0 };
    const p = JSON.parse(raw);
    return {
      apiKey: String(p?.apiKey || "").trim(),
      email: String(p?.email || "").trim(),
      idToken: String(p?.idToken || "").trim(),
      refreshToken: String(p?.refreshToken || "").trim(),
      expiresAt: Number(p?.expiresAt || 0),
    };
  } catch {
    return { apiKey: "", email: "", idToken: "", refreshToken: "", expiresAt: 0 };
  }
}

function saveFirebaseAuth(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
  syncFirebaseAuthToServer(next);
  try {
    window.dispatchEvent(new CustomEvent("ytm:firebase-auth-changed", { detail: next }));
  } catch {}
}

export function syncFirebaseAuthToServer(auth = loadFirebaseAuth()) {
  try {
    fetch("/api/stats/firebase-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(auth),
    }).catch(() => {});
  } catch {}
}

function persistTokenResponse(apiKey, data, fallbackEmail = "") {
  const expiresInSec = Number(data.expiresIn || 3600);
  const next = {
    apiKey,
    email: data.email || data.displayName || fallbackEmail,
    idToken: data.idToken,
    refreshToken: data.refreshToken || "",
    expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1000,
  };
  saveFirebaseAuth(next);
  return next;
}

async function postIdentityToolkit(endpoint, apiKey, payload) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/${endpoint}?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error?.message || `Erreur Firebase Auth (HTTP ${res.status})`);
  }
  return data;
}

async function authenticate(endpoint, rawApiKey, rawEmail, password) {
  const apiKey = String(rawApiKey || "").trim();
  const email = String(rawEmail || "").trim();
  if (!apiKey || !email || !password) {
    throw new Error("Clé API Web Firebase, email et mot de passe requis");
  }
  const data = await postIdentityToolkit(endpoint, apiKey, { email, password, returnSecureToken: true });
  if (!data?.idToken) {
    throw new Error("Jeton Firebase manquant");
  }
  return persistTokenResponse(apiKey, data, email);
}

export function signInFirebase(apiKey, email, password) {
  return authenticate("accounts:signInWithPassword", apiKey, email, password);
}

export function signUpFirebase(apiKey, email, password) {
  return authenticate("accounts:signUp", apiKey, email, password);
}

export function signOutFirebase() {
  const cur = loadFirebaseAuth();
  const next = { apiKey: cur.apiKey, email: "", idToken: "", refreshToken: "", expiresAt: 0 };
  saveFirebaseAuth(next);
  return next;
}

let refreshPromise = null;

export async function getValidFirebaseIdToken() {
  const cur = loadFirebaseAuth();
  if (!cur.apiKey || (!cur.idToken && !cur.refreshToken)) return "";
  if (cur.idToken && Date.now() < cur.expiresAt - 120_000) {
    return cur.idToken;
  }
  if (!cur.refreshToken) return cur.idToken || "";
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(
        `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cur.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grant_type: "refresh_token",
            refresh_token: cur.refreshToken,
          }),
        },
      );
      if (!res.ok) return cur.idToken || "";
      const data = await res.json().catch(() => null);
      if (!data?.id_token) return cur.idToken || "";
      const expSec = Number(data.expires_in || 3600);
      const next = {
        ...cur,
        idToken: data.id_token,
        refreshToken: data.refresh_token || cur.refreshToken,
        expiresAt: Date.now() + Math.max(60, expSec - 60) * 1000,
      };
      saveFirebaseAuth(next);
      return next.idToken;
    } catch {
      return cur.idToken || "";
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function withFirebaseAuthUrl(url) {
  if (!url) return url;
  const token = await getValidFirebaseIdToken();
  if (!token) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}auth=${encodeURIComponent(token)}`;
}

export function withCachedFirebaseAuthUrl(url) {
  if (!url) return url;
  const cur = loadFirebaseAuth();
  if (!cur.idToken) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}auth=${encodeURIComponent(cur.idToken)}`;
}

// Push saved auth to backend once on startup
if (typeof window !== "undefined") {
  const saved = loadFirebaseAuth();
  if (saved.idToken || saved.refreshToken) {
    window.setTimeout(() => syncFirebaseAuthToServer(saved), 800);
  }
}
