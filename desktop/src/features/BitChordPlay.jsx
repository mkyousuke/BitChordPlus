import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Pause,
  Play,
  QrCode,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useApp, formatArtists, pickThumb } from "../core/app-context.js";
import { loadYtmConnectConfig } from "./YTMConnect.jsx";

const PUBLIC_WEB_BASE = "https://mkyousuke.github.io/BitChordPlus/play/";
const MAX_MEMBERS = 20;
const INACTIVITY_MS = 60 * 60 * 1000;
const HOST_IDLE_SESSION_MS = 2 * 60 * 60 * 1000;
const HEARTBEAT_MS = 10 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function toArray(val) {
  if (Array.isArray(val)) return val.filter((x) => x !== null && x !== undefined);
  if (val && typeof val === "object") {
    return Object.keys(val)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => val[k])
      .filter((x) => x !== null && x !== undefined);
  }
  return [];
}

function toB64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generateSessionCode() {
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  let out = "";
  for (let i = 0; i < 8; i += 1) {
    out += CODE_ALPHABET[arr[i] % CODE_ALPHABET.length];
  }
  return out;
}

function getPlayDeviceId() {
  try {
    const existing = localStorage.getItem("bcp_win_play_gid");
    if (existing) return existing;
    const id = `pc_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem("bcp_win_play_gid", id);
    return id;
  } catch {
    return `pc_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getSavedPlayNickname() {
  try {
    return (
      localStorage.getItem("bcp_play_name") ||
      loadYtmConnectConfig().deviceName ||
      "PC BitChord+"
    );
  } catch {
    return "PC BitChord+";
  }
}

function savePlayNickname(name) {
  try {
    if (name && name.trim()) localStorage.setItem("bcp_play_name", name.trim().slice(0, 28));
  } catch {}
}

// Byte-for-byte compatible with Android (Kotlin) and Web (`docs/play/index.html`)
export async function encryptFirebaseUrlForPlay(firebaseUrl, rawCode) {
  const cleanUrl = String(firebaseUrl || "").trim().replace(/\/+$/, "");
  const code = String(rawCode || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!cleanUrl || !code) return "";
  const randSalt = crypto.getRandomValues(new Uint8Array(8));
  const prefix = new TextEncoder().encode("BCP1");
  const fullSalt = new Uint8Array(prefix.length + randSalt.length);
  fullSalt.set(prefix, 0);
  fullSalt.set(randSalt, prefix.length);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(code),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: fullSalt, iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, tagLength: 128 },
    aesKey,
    new TextEncoder().encode(cleanUrl),
  );
  const encrypted = new Uint8Array(encryptedBuf);
  const combined = new Uint8Array(randSalt.length + iv.length + encrypted.length);
  combined.set(randSalt, 0);
  combined.set(iv, randSalt.length);
  combined.set(encrypted, randSalt.length + iv.length);
  return toB64Url(combined);
}

class BitChordPlayEngine {
  constructor() {
    this.state = {
      active: false,
      busy: false,
      role: "NONE", // NONE | HOST | GUEST
      code: "",
      firebaseUrl: "",
      shareUrl: "",
      qrDataUrl: "",
      hostName: "",
      members: [],
      nowPlaying: null,
      queue: [],
      error: "",
      modalOpen: false,
    };
    this.listeners = new Set();
    this.bridge = null;
    this.es = null;
    this.pollTimer = 0;
    this.maintTimer = 0;
    this.publishTimer = 0;
    this.pendingSnap = null;
    this.handledCmds = new Set();
    this.handledSearches = new Set();
    this.addedByMap = new Map();
    this.lastActivityAt = Date.now();
    this.deviceId = getPlayDeviceId();
    this.rawMembersObj = {};
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const snap = { ...this.state };
    for (const fn of this.listeners) fn(snap);
  }

  update(patch) {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  setModalOpen(open) {
    this.update({ modalOpen: Boolean(open), error: "" });
  }

  setBridge(bridge) {
    this.bridge = bridge;
  }

  get isHost() {
    return this.state.active && this.state.role === "HOST";
  }

  get isGuest() {
    return this.state.active && this.state.role === "GUEST";
  }

  async buildShareUrlAndQr(code, fbUrl) {
    const cfg = loadYtmConnectConfig();
    const include = cfg.includeFirebaseUrlInPlayQr !== false;
    let url = PUBLIC_WEB_BASE;
    if (include && fbUrl && code) {
      const token = await encryptFirebaseUrlForPlay(fbUrl, code);
      if (token) url = `${PUBLIC_WEB_BASE}#k=${token}`;
    }
    let qrDataUrl = "";
    try {
      qrDataUrl = await QRCode.toDataURL(url, {
        width: 440,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#000000", light: "#ffffff" },
      });
    } catch {}
    return { shareUrl: url, qrDataUrl };
  }

  async refreshShareUrl() {
    if (!this.isHost) return;
    const { shareUrl, qrDataUrl } = await this.buildShareUrlAndQr(
      this.state.code,
      this.state.firebaseUrl,
    );
    this.update({ shareUrl, qrDataUrl });
  }

  async startHosting(rawName) {
    const cfg = loadYtmConnectConfig();
    const fbUrl = String(cfg.firebaseUrl || "").trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(fbUrl)) {
      this.update({ error: "Configurez d’abord l’URL Firebase dans Paramètres → BitChord+ Connect." });
      return false;
    }
    if (this.isGuest) await this.leaveSession();
    if (this.isHost) {
      this.update({ modalOpen: true });
      return true;
    }

    const hostName = String(rawName || getSavedPlayNickname()).trim().slice(0, 28) || "Hôte PC";
    savePlayNickname(hostName);
    const code = generateSessionCode();
    this.update({ busy: true, error: "" });

    try {
      const { shareUrl, qrDataUrl } = await this.buildShareUrlAndQr(code, fbUrl);
      const snap = this.bridge?.getSnapshot?.() || { nowPlaying: null, queue: [] };
      const now = Date.now();
      this.lastActivityAt = now;
      this.handledCmds.clear();
      this.handledSearches.clear();
      this.addedByMap.clear();

      const hostMember = {
        id: this.deviceId,
        name: hostName,
        isHost: true,
        via: "desktop",
        joinedAt: now,
        lastActiveAt: now,
      };
      this.rawMembersObj = { [this.deviceId]: hostMember };
      const initialRoot = {
        active: true,
        hostId: this.deviceId,
        hostName,
        createdAt: now,
        maxMembers: MAX_MEMBERS,
        nowPlaying: snap.nowPlaying,
        queue: (snap.queue || []).slice(0, 25),
        members: this.rawMembersObj,
      };

      const res = await fetch(`${fbUrl}/play/${encodeURIComponent(code)}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(initialRoot),
      });
      if (!res.ok) {
        this.update({
          busy: false,
          error: "Impossible de démarrer BitChord+ Play (vérifiez les règles Firebase /play).",
        });
        return false;
      }

      this.update({
        active: true,
        busy: false,
        role: "HOST",
        code,
        firebaseUrl: fbUrl,
        shareUrl,
        qrDataUrl,
        hostName,
        members: [hostMember],
        nowPlaying: snap.nowPlaying,
        queue: (snap.queue || []).slice(0, 25),
        error: "",
      });

      this.openSse(fbUrl, code, true);
      this.startLoops(true);
      this.bridge?.onToast?.(`BitChord+ Play lancé (${code})`);
      return true;
    } catch {
      this.update({ busy: false, error: "Erreur réseau lors du démarrage." });
      return false;
    }
  }

  async verifySessionCode(rawCode, manualDb = "") {
    const code = String(rawCode || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 6) throw new Error("Entrez le code à 8 caractères.");
    const cfg = loadYtmConnectConfig();
    const fbUrl = String(manualDb || cfg.firebaseUrl || "").trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(fbUrl)) throw new Error("URL Firebase requise.");
    const r = await fetch(`${fbUrl}/play/${encodeURIComponent(code)}.json`);
    if (!r.ok) throw new Error("Accès Firebase refusé — vérifiez les règles /play.");
    const snap = await r.json();
    if (!snap || snap.active !== true) throw new Error("Session introuvable ou terminée.");
    const mCount = snap.members ? Object.keys(snap.members).length : 0;
    if (mCount >= MAX_MEMBERS && !snap.members?.[this.deviceId]) {
      throw new Error(`Session complète (${MAX_MEMBERS} participants max).`);
    }
    return { code, fbUrl, snap };
  }

  async joinAsGuest({ code, fbUrl, snap, nickname }) {
    const cleanName = String(nickname || getSavedPlayNickname()).trim().slice(0, 28) || "Invité PC";
    savePlayNickname(cleanName);
    this.update({ busy: true, error: "" });
    try {
      const now = Date.now();
      this.lastActivityAt = now;
      const me = {
        id: this.deviceId,
        name: cleanName,
        isHost: false,
        via: "desktop",
        joinedAt: now,
        lastActiveAt: now,
      };
      const putRes = await fetch(
        `${fbUrl}/play/${encodeURIComponent(code)}/members/${encodeURIComponent(this.deviceId)}.json`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(me),
        },
      );
      if (!putRes.ok) {
        this.update({ busy: false, error: "Impossible de rejoindre la session." });
        return false;
      }

      const membersObj = { ...(snap?.members || {}), [this.deviceId]: me };
      this.rawMembersObj = membersObj;
      const membersList = Object.values(membersObj)
        .filter((m) => m && m.name)
        .sort((a, b) => (b.isHost ? 1 : 0) - (a.isHost ? 1 : 0));

      this.bridge?.pauseLocal?.();
      this.update({
        active: true,
        busy: false,
        role: "GUEST",
        code,
        firebaseUrl: fbUrl,
        shareUrl: "",
        qrDataUrl: "",
        hostName: snap?.hostName || "l’hôte",
        members: membersList,
        nowPlaying: snap?.nowPlaying || null,
        queue: toArray(snap?.queue),
        error: "",
      });
      this.openSse(fbUrl, code, false);
      this.startLoops(false);
      this.bridge?.onToast?.(`Connecté à BitChord+ Play (${snap?.hostName || code})`);
      return true;
    } catch {
      this.update({ busy: false, error: "Connexion impossible." });
      return false;
    }
  }

  async stopSession() {
    if (!this.state.active) return;
    if (this.isGuest) {
      await this.leaveSession();
      return;
    }
    const { firebaseUrl, code } = this.state;
    this.cleanupSession();
    if (firebaseUrl && code) {
      try {
        await fetch(`${firebaseUrl}/play/${encodeURIComponent(code)}.json`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: false }),
        });
        setTimeout(() => {
          fetch(`${firebaseUrl}/play/${encodeURIComponent(code)}.json`, {
            method: "DELETE",
            keepalive: true,
          }).catch(() => {});
        }, 350);
      } catch {}
    }
  }

  async leaveSession() {
    const { active, role, firebaseUrl, code } = this.state;
    this.cleanupSession();
    if (active && role === "GUEST" && firebaseUrl && code) {
      fetch(
        `${firebaseUrl}/play/${encodeURIComponent(code)}/members/${encodeURIComponent(this.deviceId)}.json`,
        { method: "DELETE", keepalive: true },
      ).catch(() => {});
    }
  }

  cleanupSession() {
    if (this.es) {
      try { this.es.close(); } catch {}
      this.es = null;
    }
    window.clearInterval(this.pollTimer);
    window.clearInterval(this.maintTimer);
    window.clearTimeout(this.publishTimer);
    this.pollTimer = 0;
    this.maintTimer = 0;
    this.publishTimer = 0;
    this.pendingSnap = null;
    this.rawMembersObj = {};
    this.update({
      active: false,
      busy: false,
      role: "NONE",
      code: "",
      shareUrl: "",
      qrDataUrl: "",
      hostName: "",
      members: [],
      nowPlaying: null,
      queue: [],
      error: "",
    });
  }

  kickMember(memberId) {
    if (!this.isHost || !memberId || memberId === this.deviceId) return;
    const { firebaseUrl, code } = this.state;
    fetch(
      `${firebaseUrl}/play/${encodeURIComponent(code)}/members/${encodeURIComponent(memberId)}.json`,
      { method: "DELETE" },
    ).catch(() => {});
  }

  publishHostPlayback(nowPlaying, queue) {
    if (!this.isHost) return;
    const np = nowPlaying
      ? {
          ...nowPlaying,
          addedBy: nowPlaying.addedBy || this.addedByMap.get(nowPlaying.videoId) || this.state.hostName,
        }
      : null;
    const q = (Array.isArray(queue) ? queue : []).slice(0, 25).map((tr) => ({
      ...tr,
      addedBy: tr.addedBy || this.addedByMap.get(tr.videoId) || this.state.hostName,
    }));
    this.pendingSnap = { nowPlaying: np, queue: q };
    this.update({ nowPlaying: np, queue: q });

    window.clearTimeout(this.publishTimer);
    this.publishTimer = window.setTimeout(() => {
      const snap = this.pendingSnap;
      if (!snap || !this.isHost) return;
      this.pendingSnap = null;
      fetch(`${this.state.firebaseUrl}/play/${encodeURIComponent(this.state.code)}.json`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(snap),
      }).catch(() => {});
    }, 350);
  }

  sendTrackCommand(type, track) {
    if (!this.isGuest || !track?.id) return;
    this.lastActivityAt = Date.now();
    const cid = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
      type,
      videoId: track.id,
      title: track.title || "Titre",
      artist: formatArtists(track.artists, "YouTube Music"),
      thumbnailUrl: pickThumb(track.thumbs, 300) || `https://i.ytimg.com/vi/${encodeURIComponent(track.id)}/hqdefault.jpg`,
      by: getSavedPlayNickname(),
      gid: this.deviceId,
      at: this.lastActivityAt,
    };
    fetch(`${this.state.firebaseUrl}/play/${encodeURIComponent(this.state.code)}/cmd/${cid}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }

  sendControl(type) {
    if (!this.isGuest) return;
    this.lastActivityAt = Date.now();
    const cid = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    fetch(`${this.state.firebaseUrl}/play/${encodeURIComponent(this.state.code)}/cmd/${cid}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        by: getSavedPlayNickname(),
        gid: this.deviceId,
        at: this.lastActivityAt,
      }),
    }).catch(() => {});
  }

  openSse(fbUrl, code, isHost) {
    if (this.es) {
      try { this.es.close(); } catch {}
    }
    const url = `${fbUrl}/play/${encodeURIComponent(code)}.json`;
    const es = new EventSource(url);
    this.es = es;

    const handle = (evType, ev) => {
      try {
        const msg = JSON.parse(ev.data || "null");
        if (!msg || typeof msg !== "object") return;
        const path = String(msg.path || "/");
        const data = msg.data;

        if (path === "/") {
          if (data === null || (typeof data === "object" && data.active === false)) {
            if (!isHost) {
              this.bridge?.onToast?.("Session BitChord+ Play terminée par l’hôte");
              this.cleanupSession();
            }
            return;
          }
          if (typeof data === "object") {
            if (evType === "put") {
              this.rawMembersObj = data.members && typeof data.members === "object" ? data.members : {};
              const members = Object.values(this.rawMembersObj).filter((m) => m && m.name).sort((a, b) => (b.isHost ? 1 : 0) - (a.isHost ? 1 : 0));
              this.update({
                hostName: data.hostName || this.state.hostName,
                members,
                ...(isHost ? {} : { nowPlaying: data.nowPlaying || null, queue: toArray(data.queue) }),
              });
            } else {
              const patch = {};
              if (data.hostName) patch.hostName = data.hostName;
              if (data.members && typeof data.members === "object") {
                this.rawMembersObj = { ...this.rawMembersObj, ...data.members };
                patch.members = Object.values(this.rawMembersObj).filter((m) => m && m.name).sort((a, b) => (b.isHost ? 1 : 0) - (a.isHost ? 1 : 0));
              }
              if (!isHost && data.nowPlaying !== undefined) patch.nowPlaying = data.nowPlaying;
              if (!isHost && data.queue !== undefined) patch.queue = toArray(data.queue);
              if (Object.keys(patch).length) this.update(patch);
            }
            if (isHost && data.cmd) Object.entries(data.cmd).forEach(([k, v]) => this.processCmd(k, v));
            if (isHost && data.searchReq) Object.entries(data.searchReq).forEach(([k, v]) => this.processSearch(k, v));
          }
          return;
        }

        if (path === "/active" && data === false && !isHost) {
          this.bridge?.onToast?.("Session BitChord+ Play terminée par l’hôte");
          this.cleanupSession();
        } else if (path === "/nowPlaying" && !isHost) {
          this.update({ nowPlaying: data && typeof data === "object" ? data : null });
        } else if (path === "/queue" && !isHost) {
          this.update({ queue: toArray(data) });
        } else if (path === "/members") {
          this.rawMembersObj = data && typeof data === "object" ? data : {};
          this.update({
            members: Object.values(this.rawMembersObj).filter((m) => m && m.name).sort((a, b) => (b.isHost ? 1 : 0) - (a.isHost ? 1 : 0)),
          });
        } else if (path.startsWith("/members/")) {
          const mid = decodeURIComponent(path.slice("/members/".length).split("/")[0]);
          if (data === null) delete this.rawMembersObj[mid];
          else if (typeof data === "object") this.rawMembersObj[mid] = data;
          this.update({
            members: Object.values(this.rawMembersObj).filter((m) => m && m.name).sort((a, b) => (b.isHost ? 1 : 0) - (a.isHost ? 1 : 0)),
          });
        } else if (isHost && path === "/cmd" && data && typeof data === "object") {
          Object.entries(data).forEach(([k, v]) => this.processCmd(k, v));
        } else if (isHost && path.startsWith("/cmd/") && data && typeof data === "object") {
          this.processCmd(decodeURIComponent(path.slice("/cmd/".length)), data);
        } else if (isHost && path === "/searchReq" && data && typeof data === "object") {
          Object.entries(data).forEach(([k, v]) => this.processSearch(k, v));
        } else if (isHost && path.startsWith("/searchReq/") && data && typeof data === "object") {
          this.processSearch(decodeURIComponent(path.slice("/searchReq/".length)), data);
        }
      } catch {}
    };

    es.addEventListener("put", (ev) => handle("put", ev));
    es.addEventListener("patch", (ev) => handle("patch", ev));
  }

  startLoops(isHost) {
    window.clearInterval(this.pollTimer);
    window.clearInterval(this.maintTimer);

    if (isHost) {
      this.pollTimer = window.setInterval(async () => {
        if (!this.isHost) return;
        const base = `${this.state.firebaseUrl}/play/${encodeURIComponent(this.state.code)}`;
        try {
          const [rSearch, rCmd] = await Promise.all([
            fetch(`${base}/searchReq.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
            fetch(`${base}/cmd.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          ]);
          if (rSearch && typeof rSearch === "object") {
            Object.entries(rSearch).forEach(([k, v]) => this.processSearch(k, v));
          }
          if (rCmd && typeof rCmd === "object") {
            Object.entries(rCmd).forEach(([k, v]) => this.processCmd(k, v));
          }
        } catch {}
      }, 2200);

      this.maintTimer = window.setInterval(() => {
        if (!this.isHost) return;
        const now = Date.now();
        for (const m of this.state.members) {
          if (!m.isHost && now - Number(m.lastActiveAt || 0) >= INACTIVITY_MS) {
            this.kickMember(m.id);
          }
        }
        if (now - this.lastActivityAt >= HOST_IDLE_SESSION_MS && this.state.members.filter((m) => !m.isHost).length === 0) {
          this.stopSession();
        }
      }, 5 * 60 * 1000);
    } else {
      this.maintTimer = window.setInterval(() => {
        if (!this.isGuest) return;
        const now = Date.now();
        if (now - this.lastActivityAt >= INACTIVITY_MS) {
          this.bridge?.onToast?.("Déconnecté de BitChord+ Play après 1 h d’inactivité");
          this.leaveSession();
          return;
        }
        fetch(
          `${this.state.firebaseUrl}/play/${encodeURIComponent(this.state.code)}/members/${encodeURIComponent(this.deviceId)}.json`,
          { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lastActiveAt: now }) },
        ).catch(() => {});
      }, HEARTBEAT_MS);
    }
  }

  processCmd(cmdId, obj) {
    if (!cmdId || !obj || this.handledCmds.has(cmdId)) return;
    this.handledCmds.add(cmdId);
    if (this.handledCmds.size > 200) this.handledCmds.delete(this.handledCmds.values().next().value);
    if (!this.isHost) return;

    this.lastActivityAt = Date.now();
    const by = String(obj.by || "Invité");
    if (obj.gid) {
      this.update({
        members: this.state.members.map((m) => (m.id === obj.gid ? { ...m, lastActiveAt: this.lastActivityAt } : m)),
      });
    }

    const tr = obj.videoId
      ? {
          id: obj.videoId,
          title: obj.title || "Titre",
          artists: [{ name: obj.artist || "YouTube Music", id: null }],
          thumbs: [{ url: obj.thumbnailUrl || `https://i.ytimg.com/vi/${encodeURIComponent(obj.videoId)}/hqdefault.jpg`, width: 544, height: 544 }],
          duration: 0,
        }
      : null;

    if (tr) this.addedByMap.set(tr.id, by);

    const b = this.bridge;
    if (b) {
      if (obj.type === "play_now" && tr) b.playNow(tr);
      else if (obj.type === "play_next" && tr) b.playNext(tr);
      else if (obj.type === "enqueue" && tr) b.enqueue(tr);
      else if (obj.type === "toggle_play") b.togglePlay();
      else if (obj.type === "next") b.next();
      else if (obj.type === "prev") b.prev();
    }

    if (tr) {
      const verb = obj.type === "play_now" ? "lance" : obj.type === "play_next" ? "met ensuite" : "ajoute";
      b?.onToast?.(`${by} ${verb} : ${tr.title}`);
    }

    fetch(`${this.state.firebaseUrl}/play/${encodeURIComponent(this.state.code)}/cmd/${encodeURIComponent(cmdId)}.json`, {
      method: "DELETE",
    }).catch(() => {});
  }

  async processSearch(reqId, obj) {
    if (!reqId || !obj || this.handledSearches.has(reqId)) return;
    this.handledSearches.add(reqId);
    if (this.handledSearches.size > 150) this.handledSearches.delete(this.handledSearches.values().next().value);
    const q = String(obj.q || "").trim();
    if (!q || !this.isHost) return;
    this.lastActivityAt = Date.now();

    let items = [];
    try {
      const data = await this.bridge?.searchYtm?.(q);
      const tracks = Array.isArray(data?.tracks) ? data.tracks : [];
      items = tracks.slice(0, 12).map((t) => ({
        videoId: t.id,
        title: t.title || "Titre",
        artist: formatArtists(t.artists, "YouTube Music"),
        thumbnailUrl: pickThumb(t.thumbs, 300) || `https://i.ytimg.com/vi/${encodeURIComponent(t.id)}/hqdefault.jpg`,
      }));
    } catch {}

    const base = `${this.state.firebaseUrl}/play/${encodeURIComponent(this.state.code)}`;
    await fetch(`${base}/searchRes/${encodeURIComponent(reqId)}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, at: Date.now() }),
    }).catch(() => {});
    fetch(`${base}/searchReq/${encodeURIComponent(reqId)}.json`, { method: "DELETE" }).catch(() => {});
    setTimeout(() => {
      fetch(`${base}/searchRes/${encodeURIComponent(reqId)}.json`, { method: "DELETE" }).catch(() => {});
    }, 45000);
  }
}

export const bitChordPlayEngine = new BitChordPlayEngine();

export function useBitChordPlay() {
  const [snap, setSnap] = useState(() => ({ ...bitChordPlayEngine.state }));
  useEffect(() => bitChordPlayEngine.subscribe(setSnap), []);
  return snap;
}

/** Exact two-person SF Symbol matching mobile `SfIcons.Groups` / Listen Together icon */
export function ListenTogetherIcon({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M9 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Zm7.5-.75a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.25 18.75c0-2.9 2.95-5 6.75-5s6.75 2.1 6.75 5v.5c0 .41-.34.75-.75.75H3a.75.75 0 0 1-.75-.75v-.5Zm14.2 1.25h4.8a.75.75 0 0 0 .75-.75v-.4c0-2.22-2.06-3.95-4.9-4.1-.4 0-.79.04-1.15.11.77.97 1.2 2.2 1.2 3.59v.8c0 .27-.07.52-.2.75Z" />
    </svg>
  );
}

export function BitChordPlayHeaderButton() {
  const play = useBitChordPlay();
  return (
    <button
      type="button"
      className={`titlebar-icon-btn${play.active || play.modalOpen ? " active" : ""}`}
      title="BitChord+ Play (Écouter ensemble)"
      aria-label="BitChord+ Play"
      onClick={() => bitChordPlayEngine.setModalOpen(true)}
      style={{ position: "relative" }}
    >
      <ListenTogetherIcon size={17} />
      {play.active && (
        <span
          style={{
            position: "absolute",
            top: 4,
            right: 4,
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: "#1ed760",
            boxShadow: "0 0 6px rgba(30,215,96,0.9)",
          }}
        />
      )}
    </button>
  );
}

export function BitChordPlayBanner() {
  const play = useBitChordPlay();
  if (!play.active) return null;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => bitChordPlayEngine.setModalOpen(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") bitChordPlayEngine.setModalOpen(true);
      }}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        margin: "8px 18px 0",
        padding: "10px 14px",
        borderRadius: 14,
        background: "rgba(255,255,255,0.05)",
        border: "1px solid rgba(30,215,96,0.42)",
        cursor: "pointer",
      }}
    >
      <span style={{ color: "#1ed760", display: "flex" }}>
        <Users size={17} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>
          {play.role === "HOST"
            ? `BitChord+ Play · Code ${play.code}`
            : `BitChord+ Play · Session de ${play.hostName || "l’hôte"}`}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>
          {play.members.length} participant{play.members.length > 1 ? "s" : ""} ·{" "}
          {play.role === "HOST" ? "Lecture sur cet ordinateur" : "Vos ajouts jouent chez l’hôte"}
        </div>
      </div>
      <button
        type="button"
        className="pill"
        style={{ padding: "5px 12px", fontSize: 12, color: "#ff6b81" }}
        onClick={(e) => {
          e.stopPropagation();
          bitChordPlayEngine.stopSession();
        }}
      >
        {play.role === "HOST" ? "Arrêter" : "Quitter"}
      </button>
    </div>
  );
}

export function BitChordPlayBridgeSync() {
  const app = useApp();
  const appRef = useRef(app);
  appRef.current = app;
  const play = useBitChordPlay();

  useEffect(() => {
    bitChordPlayEngine.setBridge({
      getSnapshot: () => {
        const ctx = appRef.current;
        const t = ctx.localCurrentTrack !== undefined ? ctx.localCurrentTrack : ctx.currentTrack;
        const pb = ctx.localPlayback !== undefined ? ctx.localPlayback : ctx.playback;
        const q = ctx.localQueue !== undefined ? ctx.localQueue : ctx.queue;
        const idx = ctx.localQueueIndex !== undefined ? ctx.localQueueIndex : ctx.queueIndex;
        const np = t
          ? {
              videoId: t.id,
              title: t.title || "Titre",
              artist: formatArtists(t.artists, "YouTube Music"),
              thumbnailUrl: pickThumb(t.thumbs, 544) || "",
              isPlaying: Boolean(pb?.playing),
              addedBy: "",
            }
          : null;
        const upcoming = Array.isArray(q) && idx >= 0
          ? q.slice(idx + 1, idx + 26).map((item) => ({
              videoId: item.id,
              title: item.title || "Titre",
              artist: formatArtists(item.artists, "YouTube Music"),
              thumbnailUrl: pickThumb(item.thumbs, 300) || "",
              addedBy: "",
            }))
          : [];
        return { nowPlaying: np, queue: upcoming };
      },
      playNow: (track) => {
        const ctx = appRef.current;
        const q = ctx.localQueue !== undefined ? ctx.localQueue : ctx.queue;
        const idx = ctx.localQueueIndex !== undefined ? ctx.localQueueIndex : ctx.queueIndex;
        if (!Array.isArray(q) || q.length === 0 || idx < 0) {
          ctx.playTracks?.([track], 0, { forceLocal: true });
        } else {
          const nextQ = [...q];
          nextQ.splice(idx + 1, 0, track);
          ctx.playTracks?.(nextQ, idx + 1, { forceLocal: true });
        }
      },
      playNext: (track) => appRef.current.enqueueNext?.(track),
      enqueue: (track) => appRef.current.enqueue?.(track),
      togglePlay: () => appRef.current.togglePlay?.(),
      next: () => appRef.current.nextTrack?.(),
      prev: () => appRef.current.prevTrack?.(),
      pauseLocal: () => {
        const ctx = appRef.current;
        const pb = ctx.localPlayback !== undefined ? ctx.localPlayback : ctx.playback;
        if (pb?.playing) ctx.togglePlay?.();
      },
      searchYtm: (q) => appRef.current.apiFetch?.(`/api/search?q=${encodeURIComponent(q)}`),
      onToast: (msg) => appRef.current.showToast?.(msg),
    });
  }, []);

  const curTrack = app.localCurrentTrack !== undefined ? app.localCurrentTrack : app.currentTrack;
  const curPlay = app.localPlayback !== undefined ? app.localPlayback : app.playback;
  const curQ = app.localQueue !== undefined ? app.localQueue : app.queue;
  const curIdx = app.localQueueIndex !== undefined ? app.localQueueIndex : app.queueIndex;

  useEffect(() => {
    if (!play.active || play.role !== "HOST") return;
    const np = curTrack
      ? {
          videoId: curTrack.id,
          title: curTrack.title || "Titre",
          artist: formatArtists(curTrack.artists, "YouTube Music"),
          thumbnailUrl: pickThumb(curTrack.thumbs, 544) || "",
          isPlaying: Boolean(curPlay?.playing),
          addedBy: "",
        }
      : null;
    const upcoming = Array.isArray(curQ) && curIdx >= 0
      ? curQ.slice(curIdx + 1, curIdx + 26).map((item) => ({
          videoId: item.id,
          title: item.title || "Titre",
          artist: formatArtists(item.artists, "YouTube Music"),
          thumbnailUrl: pickThumb(item.thumbs, 300) || "",
          addedBy: "",
        }))
      : [];
    bitChordPlayEngine.publishHostPlayback(np, upcoming);
  }, [play.active, play.role, curTrack?.id, curPlay?.playing, curQ, curIdx]);

  useEffect(() => {
    const onUnload = () => {
      if (bitChordPlayEngine.state.active) bitChordPlayEngine.stopSession();
    };
    const onCfg = () => bitChordPlayEngine.refreshShareUrl();
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("ytm:connect-config-changed", onCfg);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("ytm:connect-config-changed", onCfg);
    };
  }, []);

  return null;
}

export function BitChordPlayModal() {
  const play = useBitChordPlay();
  const { showToast } = useApp();
  const [nickname, setNickname] = useState(() => getSavedPlayNickname());
  const [joinStep, setJoinStep] = useState(1);
  const [joinCode, setJoinCode] = useState("");
  const [manualDb, setManualDb] = useState(() => loadYtmConnectConfig().firebaseUrl || "");
  const [verifiedData, setVerifiedData] = useState(null);
  const [localErr, setLocalErr] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!play.modalOpen) return null;

  const hasConfiguredDb = Boolean(loadYtmConnectConfig().firebaseUrl);

  const handleVerify = async () => {
    setLocalErr("");
    setVerifying(true);
    try {
      const res = await bitChordPlayEngine.verifySessionCode(joinCode, manualDb);
      setVerifiedData(res);
      setJoinStep(2);
    } catch (e) {
      setLocalErr(e?.message || "Code invalide.");
    } finally {
      setVerifying(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="BitChord+ Play"
      onClick={() => bitChordPlayEngine.setModalOpen(false)}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        background: "rgba(0,0,0,0.72)",
        backdropFilter: "blur(14px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(480px, 100%)",
          maxHeight: "86vh",
          overflowY: "auto",
          borderRadius: 22,
          background: "#121215",
          border: "1px solid rgba(255,255,255,0.12)",
          padding: 22,
          color: "#fff",
          display: "flex",
          flexDirection: "column",
          gap: 16,
          boxShadow: "0 24px 70px rgba(0,0,0,0.75)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ListenTogetherIcon size={20} />
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>BitChord+ Play</h2>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={() => bitChordPlayEngine.setModalOpen(false)}
            aria-label="Fermer"
          >
            <X size={16} />
          </button>
        </div>

        {!play.active ? (
          <>
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-dim)", lineHeight: 1.45 }}>
              Mode SharePlay sans compte : lancez une session pour afficher un QR code à vos amis ou rejoignez celle d’un hôte.
            </p>

            {joinStep === 1 ? (
              <>
                <button
                  type="button"
                  className="pill"
                  disabled={play.busy}
                  onClick={() => bitChordPlayEngine.startHosting(nickname)}
                  style={{
                    width: "100%",
                    justifyContent: "center",
                    padding: "12px 16px",
                    background: "#ffffff",
                    color: "#000000",
                    fontWeight: 700,
                  }}
                >
                  <QrCode size={16} />
                  Démarrer BitChord+ Play (Hôte)
                </button>

                <div style={{ height: 1, background: "rgba(255,255,255,0.08)" }} />

                <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                  Rejoindre une session (Étape 1 / 2 · Code)
                </div>
                <input
                  className="pro-input"
                  value={joinCode}
                  placeholder="Code à 8 caractères (ex: K7M3P9QX)"
                  maxLength={12}
                  onChange={(e) => {
                    setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
                    setLocalErr("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleVerify();
                  }}
                  style={{ textTransform: "uppercase", letterSpacing: "0.14em", fontWeight: 700, textAlign: "center" }}
                />
                {!hasConfiguredDb && (
                  <input
                    className="pro-input"
                    value={manualDb}
                    placeholder="https://votre-projet-default-rtdb.firebaseio.com"
                    onChange={(e) => setManualDb(e.target.value)}
                  />
                )}
                <button
                  type="button"
                  className="pill"
                  disabled={joinCode.length < 6 || verifying}
                  onClick={handleVerify}
                  style={{ justifyContent: "center", background: "#1ed760", color: "#000", fontWeight: 700 }}
                >
                  {verifying ? "Vérification…" : "Vérifier le code"}
                </button>
              </>
            ) : (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: "#1ed760" }}>
                  Étape 2 / 2 · Session de {verifiedData?.snap?.hostName || "l’hôte"} ({verifiedData?.code})
                </div>
                <input
                  className="pro-input"
                  value={nickname}
                  placeholder="Votre prénom ou pseudo"
                  maxLength={28}
                  onChange={(e) => setNickname(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && verifiedData) {
                      bitChordPlayEngine.joinAsGuest({ ...verifiedData, nickname });
                    }
                  }}
                />
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="pill" onClick={() => setJoinStep(1)}>
                    Retour
                  </button>
                  <button
                    type="button"
                    className="pill"
                    style={{ flex: 1, justifyContent: "center", background: "#1ed760", color: "#000", fontWeight: 700 }}
                    onClick={() => verifiedData && bitChordPlayEngine.joinAsGuest({ ...verifiedData, nickname })}
                  >
                    Rejoindre la session
                  </button>
                </div>
              </>
            )}

            {(localErr || play.error) && (
              <div style={{ fontSize: 12.5, color: "#ff6b81" }}>{localErr || play.error}</div>
            )}
          </>
        ) : play.role === "HOST" ? (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 800 }}>Play de {play.hostName}</div>
                <div style={{ fontSize: 12, color: "var(--text-dim)" }}>
                  Code : <strong style={{ color: "#1ed760", letterSpacing: "0.08em" }}>{play.code}</strong> · Auto-déconnexion 1 h d’inactivité
                </div>
              </div>
              <button
                type="button"
                className="pill"
                style={{ background: "rgba(255,69,58,0.16)", color: "#ff6961", border: "1px solid rgba(255,69,58,0.3)" }}
                onClick={() => bitChordPlayEngine.stopSession()}
              >
                <Square size={13} />
                Arrêter
              </button>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: 14,
                borderRadius: 16,
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>Scannez pour rejoindre</div>
                <div style={{ fontSize: 12, color: "var(--text-dim)", lineHeight: 1.4 }}>
                  Le site demandera ce code à 8 caractères puis le pseudo avant d’ouvrir l’accès.
                </div>
                <button
                  type="button"
                  className="pill"
                  onClick={() => {
                    navigator.clipboard?.writeText(play.shareUrl).catch(() => {});
                    setCopied(true);
                    showToast?.("Lien BitChord+ Play copié");
                    setTimeout(() => setCopied(false), 1600);
                  }}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  Copier le lien
                </button>
              </div>
              {play.qrDataUrl && (
                <img
                  src={play.qrDataUrl}
                  alt="QR BitChord+ Play"
                  style={{ width: 142, height: 142, borderRadius: 12, background: "#fff", flexShrink: 0 }}
                />
              )}
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                Participants ({play.members.length}/{MAX_MEMBERS})
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 150, overflowY: "auto" }}>
                {play.members.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "7px 11px",
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.04)",
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ color: m.isHost ? "#1ed760" : "#fff", fontWeight: m.isHost ? 700 : 500 }}>
                      {m.name} {m.isHost ? "(Hôte)" : `· ${m.via || "web"}`}
                    </span>
                    {!m.isHost && (
                      <button
                        type="button"
                        className="icon-circle-btn"
                        style={{ width: 24, height: 24 }}
                        title="Exclure"
                        onClick={() => bitChordPlayEngine.kickMember(m.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {play.queue.length > 0 && (
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                  À suivre ({play.queue.length})
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 150, overflowY: "auto" }}>
                  {play.queue.map((tr, i) => (
                    <div
                      key={`${tr.videoId}-${i}`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "6px 8px",
                        borderRadius: 10,
                        background: "rgba(255,255,255,0.03)",
                      }}
                    >
                      <img src={tr.thumbnailUrl} alt="" style={{ width: 34, height: 34, borderRadius: 6, objectFit: "cover" }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {tr.title}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-dim)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {tr.addedBy ? `${tr.artist} · par ${tr.addedBy}` : tr.artist}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 800 }}>Connecté chez {play.hostName}</div>
                <div style={{ fontSize: 12, color: "#1ed760" }}>
                  Code {play.code} · {play.members.length} participant{play.members.length > 1 ? "s" : ""}
                </div>
              </div>
              <button
                type="button"
                className="pill"
                style={{ background: "rgba(255,69,58,0.16)", color: "#ff6961" }}
                onClick={() => bitChordPlayEngine.leaveSession()}
              >
                Quitter
              </button>
            </div>

            {play.nowPlaying?.title && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: 12,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.05)",
                }}
              >
                <img src={play.nowPlaying.thumbnailUrl} alt="" style={{ width: 48, height: 48, borderRadius: 8, objectFit: "cover" }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {play.nowPlaying.title}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-dim)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {play.nowPlaying.artist}
                  </div>
                </div>
                <button type="button" className="icon-circle-btn" onClick={() => bitChordPlayEngine.sendControl("prev")}>
                  <SkipBack size={15} />
                </button>
                <button type="button" className="icon-circle-btn" onClick={() => bitChordPlayEngine.sendControl("toggle_play")}>
                  {play.nowPlaying.isPlaying ? <Pause size={15} /> : <Play size={15} />}
                </button>
                <button type="button" className="icon-circle-btn" onClick={() => bitChordPlayEngine.sendControl("next")}>
                  <SkipForward size={15} />
                </button>
              </div>
            )}

            <div style={{ fontSize: 12, color: "var(--text-dim)", textAlign: "center" }}>
              Parcourez BitChord+ normalement : chaque musique lancée ou ajoutée joue chez l’hôte.
            </div>

            {play.queue.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 160, overflowY: "auto" }}>
                {play.queue.map((tr, i) => (
                  <div
                    key={`${tr.videoId}-${i}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "6px 8px",
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.03)",
                    }}
                  >
                    <img src={tr.thumbnailUrl} alt="" style={{ width: 34, height: 34, borderRadius: 6, objectFit: "cover" }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{tr.title}</div>
                      <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                        {tr.addedBy ? `${tr.artist} · par ${tr.addedBy}` : tr.artist}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
