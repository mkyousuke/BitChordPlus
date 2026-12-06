import { artProxy, formatArtists } from "./app-context.js";

const PRO_STORAGE_KEY = "ytm_bc_v1_audio_pro";
const VOLUME_STORAGE_KEY = "ytm_bc_v1_volume";

function loadSavedVolumeState() {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (!raw) return { volume: 0.72, muted: false, preMuteVolume: 0.72 };
    const parsed = JSON.parse(raw);
    const v = Number(parsed?.volume);
    const pmv = Number(parsed?.preMuteVolume);
    return {
      volume: Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.72,
      muted: Boolean(parsed?.muted),
      preMuteVolume: Number.isFinite(pmv) && pmv > 0 ? Math.max(0.05, Math.min(1, pmv)) : 0.72,
    };
  } catch {
    return { volume: 0.72, muted: false, preMuteVolume: 0.72 };
  }
}

function saveVolumeState(volume, muted, preMuteVolume) {
  try {
    localStorage.setItem(
      VOLUME_STORAGE_KEY,
      JSON.stringify({
        volume: Math.max(0, Math.min(1, Number(volume) || 0)),
        muted: Boolean(muted),
        preMuteVolume: Math.max(0.05, Math.min(1, Number(preMuteVolume) || 0.72)),
      }),
    );
  } catch {}
}

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const EQ_PRESETS = {
  flat: { label: "Neutre", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass: { label: "Basses profondes", gains: [6, 5, 4, 2, 0, -1, 0, 1, 2, 2] },
  rock: { label: "Rock", gains: [4, 3, 1, -1, -2, 0, 2, 3, 4, 4] },
  pop: { label: "Pop", gains: [-1, 1, 3, 4, 3, 0, -1, 1, 2, 3] },
  jazz: { label: "Jazz", gains: [3, 2, 1, 2, -1, -1, 0, 2, 3, 3] },
  classical: { label: "Classique", gains: [3, 2, 1, 0, -1, 0, 1, 2, 3, 4] },
  vocal: { label: "Voix claires", gains: [-2, -2, 0, 2, 4, 5, 4, 2, 0, -1] },
  electronic: { label: "Électro", gains: [5, 4, 2, 0, -2, 1, 2, 3, 4, 5] },
  "late-night": { label: "Nuit calme", gains: [2, 1, 0, 1, 2, 1, 0, -2, -3, -4] },
  custom: { label: "Personnalisé", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
};

const DEFAULT_AUDIO_PRO_SETTINGS = {
  eqEnabled: true,
  eqPreset: "flat",
  eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  preampDb: 0,
  bassBoostDb: 0,
  reverbWet: 0,
  crossfadeSec: 0,
  automix: false,
  playbackRate: 1,
  preservesPitch: true,
  outputDeviceId: "default",
};

function loadAudioProSettings() {
  try {
    const raw = localStorage.getItem(PRO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PRO_SETTINGS };
    const parsed = JSON.parse(raw);
    const gains = Array.isArray(parsed.eqGains) && parsed.eqGains.length === 10
      ? parsed.eqGains.map((v) => Math.max(-12, Math.min(12, Number(v) || 0)))
      : [...DEFAULT_AUDIO_PRO_SETTINGS.eqGains];
    return {
      ...DEFAULT_AUDIO_PRO_SETTINGS,
      ...parsed,
      eqGains: gains,
    };
  } catch {
    return { ...DEFAULT_AUDIO_PRO_SETTINGS };
  }
}

function saveAudioProSettings(settings) {
  try {
    localStorage.setItem(PRO_STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

function getStoredYtmAuthHeaders() {
  const headers = {};
  try {
    const raw = localStorage.getItem("ytm_bc_v1_settings");
    if (!raw) return headers;
    const parsed = JSON.parse(raw);
    const cookie = String(parsed?.ytmCookie || "").trim();
    if (cookie) {
      headers["x-ytm-cookie"] = cookie;
      const pageId = String(parsed?.ytmPageId || "").trim();
      const authUser = String(parsed?.ytmAuthUser || "").trim();
      if (pageId) headers["x-ytm-page-id"] = pageId;
      if (authUser) headers["x-ytm-authuser"] = authUser;
    }
  } catch {}
  return headers;
}

function buildSyntheticImpulse(ctx, seconds = 1.6, decay = 2.6) {
  const rate = ctx.sampleRate || 48000;
  const length = Math.max(1, Math.floor(rate * seconds));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env * 0.6;
    }
  }
  return buffer;
}

export class AudioProEngine {
  constructor() {
    this.decks = [new Audio(), new Audio()];
    for (const d of this.decks) {
      d.crossOrigin = "anonymous";
      d.preload = "auto";
    }
    this.activeDeck = 0;

    this.audioCtx = null;
    this.deckSources = [null, null];
    this.deckGains = [null, null];
    this.preampGain = null;
    this.eqFilters = [];
    this.bassBoostFilter = null;
    this.dryGain = null;
    this.wetGain = null;
    this.convolver = null;
    this.masterGain = null;
    this.preMasterGain = null;
    this.analyser = null;
    this.freqBuf = null;
    this.timeBuf = null;
    this.mediaConnected = false;

    this.ytHost = null;
    this.ytPlayer = null;
    this.ytReady = false;
    this.pendingYtId = null;

    this.backend = "direct";
    this.streamMeta = null;
    this.activeLoadToken = 0;
    this.listeners = new Set();
    this.proListeners = new Set();

    this.playing = false;
    this.buffering = false;
    this.lastKnownPos = 0;
    this.lastSyncPerf = performance.now();
    this.duration = 0;
    const savedVol = loadSavedVolumeState();
    this.volume = savedVol.volume;
    this.muted = savedVol.muted;
    this.preMuteVolume = savedVol.preMuteVolume;
    this.normalize = true;
    this.loudnessDb = null;
    this.currentTrack = null;

    this.onEndedCb = null;
    this.onCrossfadeNextCb = null;
    this.onSponsorSkipCb = null;

    this.pro = loadAudioProSettings();

    // Crossfade state
    this.crossfading = false;
    this.crossfadePending = false;
    this.crossfadeStartPerf = 0;
    this.crossfadeDurationMs = 0;
    this.crossfadeOutDeck = -1;
    this.crossfadeTriggeredToken = -1;

    // SponsorBlock state
    this.skipSegments = [];
    this.skippedSegmentKeys = new Set();
    this.lastSponsorCheckMs = 0;

    // Sleep timer state
    this.sleepTimer = { mode: "off", endsAt: 0, minutes: 0 };
    this.sleepFadeMult = 1;

    this.rafPoll = 0;
    this.lastEmitTime = 0;
    this.expectedDuration = 0;
    this.forcedEndedToken = -1;

    this.bindDeckEvents(0);
    this.bindDeckEvents(1);
    this.applyPlaybackRateToDecks();

    const stepBg = () => {
      if (!this.playing && !this.crossfading && this.sleepTimer.mode === "off") {
        return;
      }
      const now = performance.now();

      if (this.playing && this.backend === "iframe" && this.ytPlayer && this.ytReady) {
        try {
          const cur = Number(this.ytPlayer.getCurrentTime?.() || 0);
          const dur = Number(this.ytPlayer.getDuration?.() || 0);
          if (Number.isFinite(cur)) {
            this.lastKnownPos = cur;
            this.lastSyncPerf = now;
          }
          if (Number.isFinite(dur) && dur > 0) this.duration = dur;
        } catch {}
      }

      if (this.crossfading) {
        this.stepCrossfade(now);
      }

      if (this.playing) {
        this.checkSponsorBlock(now);
        this.checkCrossfadeTrigger();
        this.checkForcedTrackEnd();
      }

      if (this.sleepTimer.mode !== "off") {
        this.stepSleepTimer();
      }

      if (this.playing && now - this.lastEmitTime >= 200) {
        if (!(typeof document !== "undefined" && document.hidden)) {
          this.emit(false);
        }
        this.lastEmitTime = now;
      }
    };
    this.bgTimer = setInterval(stepBg, 200);
  }

  startCrossfadeRaf() {
    if (this.rafPoll || !this.crossfading) return;
    const step = () => {
      this.rafPoll = 0;
      if (!this.crossfading) return;
      this.stepCrossfade(performance.now());
      if (this.crossfading) {
        this.rafPoll = requestAnimationFrame(step);
      }
    };
    this.rafPoll = requestAnimationFrame(step);
  }

  resolveSafeDuration(rawDuration) {
    const raw = Number(rawDuration);
    const expected = Number(this.expectedDuration || 0);
    if (expected > 5) {
      if (!Number.isFinite(raw) || raw <= 0) return expected;
      // Reject corrupted/doubled AVFoundation duration estimates on fragmented MP4
      if (raw > expected * 1.18 + 5) return expected;
      return raw;
    }
    return Number.isFinite(raw) && raw > 0 ? raw : this.duration || 0;
  }

  handleDirectTrackEnded(deckIdx) {
    if (this.activeDeck === deckIdx && this.backend === "direct") {
      if (this.forcedEndedToken === this.activeLoadToken) return;
      this.forcedEndedToken = this.activeLoadToken;
      this.playing = false;
      this.buffering = false;
      this.emit(true);
      if (this.crossfadePending) {
        this.crossfadePending = false;
        return;
      }
      if (this.sleepTimer.mode === "end_of_track") {
        this.clearSleepTimer();
        return;
      }
      this.onEndedCb?.();
    } else if (this.crossfading && this.crossfadeOutDeck === deckIdx) {
      this.finishCrossfade();
    }
  }

  checkForcedTrackEnd() {
    if (!this.playing || this.backend !== "direct") return;
    const expected = Number(this.expectedDuration || 0);
    if (expected <= 5) return;
    const audioEl = this.audio;
    if (!audioEl) return;
    const raw = Number(audioEl.duration);
    if (!Number.isFinite(raw) || raw <= expected * 1.18 + 5) return;
    const cur = Number(audioEl.currentTime || 0);
    if (cur >= expected - 0.18) {
      try {
        audioEl.pause();
      } catch {}
      this.handleDirectTrackEnded(this.activeDeck);
    }
  }

  get audio() {
    return this.decks[this.activeDeck];
  }

  bindDeckEvents(deckIdx) {
    const audioEl = this.decks[deckIdx];

    audioEl.addEventListener("play", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct") {
        this.applyPlaybackRateToDecks();
        this.applyDsp();
        this.playing = true;
        this.lastSyncPerf = performance.now();
        this.emit(true);
      }
    });

    audioEl.addEventListener("pause", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct") {
        this.lastKnownPos = audioEl.currentTime || this.lastKnownPos;
        this.lastSyncPerf = performance.now();
        this.playing = false;
        this.emit(true);
      }
    });

    audioEl.addEventListener("waiting", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct") {
        this.buffering = true;
        this.scheduleStallRecovery(deckIdx);
        this.emit(true);
      }
    });

    audioEl.addEventListener("stalled", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct" && this.playing) {
        this.scheduleStallRecovery(deckIdx);
      }
    });

    audioEl.addEventListener("playing", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct") {
        this.clearStallRecovery();
        this.buffering = false;
        this.playing = true;
        this.applyPlaybackRateToDecks();
        this.applyDsp();
        this.lastKnownPos = audioEl.currentTime || 0;
        this.lastSyncPerf = performance.now();
        this.emit(true);
      }
    });

    audioEl.addEventListener("canplay", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct") {
        this.applyPlaybackRateToDecks();
        this.applyDsp();
      }
    });

    audioEl.addEventListener("loadedmetadata", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct") {
        this.duration = this.resolveSafeDuration(audioEl.duration);
        this.applyPlaybackRateToDecks();
        this.applyDsp();
        this.emit(true);
      }
    });

    audioEl.addEventListener("timeupdate", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct") {
        this.clearStallRecovery();
        this.lastKnownPos = audioEl.currentTime || 0;
        this.lastSyncPerf = performance.now();
        this.duration = this.resolveSafeDuration(audioEl.duration);
        this.checkForcedTrackEnd();
      }
    });

    audioEl.addEventListener("ended", () => {
      this.handleDirectTrackEnded(deckIdx);
    });

    audioEl.addEventListener("error", () => {
      if (this.activeDeck === deckIdx && this.backend === "direct" && this.currentTrack) {
        this.cancelCrossfade();
        this.switchToIframe(this.currentTrack, Math.floor(this.lastKnownPos));
      }
    });
  }

  ensureWebAudio() {
    if (this.mediaConnected) {
      if (this.audioCtx?.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.audioCtx = new AudioCtx();
      this.audioCtx.addEventListener("statechange", () => {
        if (this.playing && (this.audioCtx?.state === "suspended" || this.audioCtx?.state === "interrupted")) {
          this.audioCtx.resume().catch(() => {});
        }
      });

      this.preampGain = this.audioCtx.createGain();

      // 10-band Peaking Equalizer
      let prevNode = this.preampGain;
      this.eqFilters = EQ_FREQUENCIES.map((freq) => {
        const filter = this.audioCtx.createBiquadFilter();
        filter.type = "peaking";
        filter.frequency.value = freq;
        filter.Q.value = 1.4;
        filter.gain.value = 0;
        prevNode.connect(filter);
        prevNode = filter;
        return filter;
      });

      this.bassBoostFilter = this.audioCtx.createBiquadFilter();
      this.bassBoostFilter.type = "lowshelf";
      this.bassBoostFilter.frequency.value = 90;
      this.bassBoostFilter.gain.value = 0;
      prevNode.connect(this.bassBoostFilter);

      // Dry / Wet Reverb branch
      this.dryGain = this.audioCtx.createGain();
      this.wetGain = this.audioCtx.createGain();
      this.convolver = this.audioCtx.createConvolver();
      this.convolver.buffer = buildSyntheticImpulse(this.audioCtx, 1.7, 2.7);

      this.preMasterGain = this.audioCtx.createGain();
      this.preMasterGain.gain.value = 1;
      this.masterGain = this.audioCtx.createGain();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.52;

      this.freqBuf = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeBuf = new Uint8Array(this.analyser.fftSize);

      this.bassBoostFilter.connect(this.dryGain);
      this.dryGain.connect(this.preMasterGain);

      this.bassBoostFilter.connect(this.convolver);
      this.convolver.connect(this.wetGain);
      this.wetGain.connect(this.preMasterGain);

      this.preMasterGain.connect(this.analyser);
      this.preMasterGain.connect(this.masterGain);
      this.masterGain.connect(this.audioCtx.destination);

      // Connect both HTMLAudio decks once
      for (let idx = 0; idx < 2; idx += 1) {
        const src = this.audioCtx.createMediaElementSource(this.decks[idx]);
        const gain = this.audioCtx.createGain();
        gain.gain.value = idx === this.activeDeck ? 1 : 0;
        src.connect(gain);
        gain.connect(this.preampGain);
        this.deckSources[idx] = src;
        this.deckGains[idx] = gain;
      }

      this.mediaConnected = true;
      this.applyDsp();
      this.applyGain();
      if (this.pro.outputDeviceId && this.pro.outputDeviceId !== "default") {
        this.applyOutputDevice(this.pro.outputDeviceId);
      }
    } catch {}
  }

  applyDsp() {
    if (!this.mediaConnected || !this.audioCtx) return;
    const eqOn = !!this.pro.eqEnabled;
    const preampDb = eqOn ? Number(this.pro.preampDb || 0) : 0;
    const bassDb = eqOn ? Number(this.pro.bassBoostDb || 0) : 0;
    const wet = Math.max(0, Math.min(1, Number(this.pro.reverbWet || 0)));

    if (this.preampGain) {
      this.preampGain.gain.value = Math.pow(10, preampDb / 20);
    }
    for (let i = 0; i < this.eqFilters.length; i += 1) {
      this.eqFilters[i].gain.value = eqOn ? Number(this.pro.eqGains[i] || 0) : 0;
    }
    if (this.bassBoostFilter) {
      this.bassBoostFilter.gain.value = bassDb;
    }
    if (this.dryGain && this.wetGain) {
      this.dryGain.gain.value = 1 - wet * 0.42;
      this.wetGain.gain.value = wet * 0.65;
    }
  }

  applyPlaybackRateToDecks() {
    const rate = Math.max(0.5, Math.min(2, Number(this.pro.playbackRate || 1)));
    const preserve = this.pro.preservesPitch !== false;
    for (const d of this.decks) {
      try {
        d.defaultPlaybackRate = rate;
        d.playbackRate = rate;
        if ("preservesPitch" in d) d.preservesPitch = preserve;
        if ("mozPreservesPitch" in d) d.mozPreservesPitch = preserve;
        if ("webkitPreservesPitch" in d) d.webkitPreservesPitch = preserve;
      } catch {}
    }
    if (this.ytPlayer && this.ytReady && typeof this.ytPlayer.setPlaybackRate === "function") {
      try {
        this.ytPlayer.setPlaybackRate(rate);
      } catch {}
    }
  }

  async applyOutputDevice(deviceId) {
    const id = deviceId || "default";
    try {
      if (this.audioCtx && typeof this.audioCtx.setSinkId === "function") {
        await this.audioCtx.setSinkId(id === "default" ? "" : id);
        return true;
      }
    } catch {}
    try {
      for (const d of this.decks) {
        if (typeof d.setSinkId === "function") {
          await d.setSinkId(id === "default" ? "" : id);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  applyGain() {
    const base = this.muted ? 0 : this.volume;
    let normMult = 1;
    if (this.normalize && this.loudnessDb !== null) {
      const diff = -14 - this.loudnessDb;
      normMult = Math.max(0.45, Math.min(1.4, Math.pow(10, diff / 20)));
    }
    const target = Math.min(1.4, base * normMult * this.sleepFadeMult);

    if (this.masterGain && this.mediaConnected) {
      this.decks[0].volume = 1;
      this.decks[1].volume = 1;
      this.masterGain.gain.value = target;
    } else if (this.crossfading) {
      this.stepCrossfade(performance.now());
    } else {
      const vol = Math.max(0, Math.min(1, base * this.sleepFadeMult));
      this.decks[0].volume = vol;
      this.decks[1].volume = vol;
    }

    if (this.ytPlayer && this.ytReady) {
      try {
        if (this.muted) this.ytPlayer.mute?.();
        else this.ytPlayer.unMute?.();
        this.ytPlayer.setVolume?.(Math.round(base * this.sleepFadeMult * 100));
      } catch {}
    }
  }

  setDeckGainImmediate(idx, val) {
    const g = this.deckGains[idx]?.gain;
    if (g && this.audioCtx) {
      const t = this.audioCtx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(val, t);
    } else if (g) {
      g.value = val;
    }
  }

  getEffectiveCrossfadeSec() {
    const manual = Number(this.pro.crossfadeSec || 0);
    if (manual > 0) return manual;
    return this.pro.automix ? 5 : 0;
  }

  checkCrossfadeTrigger() {
    if (this.crossfading || this.crossfadePending || this.backend !== "direct" || !this.playing) return;
    if (this.crossfadeTriggeredToken === this.activeLoadToken) return;
    const cfSec = this.getEffectiveCrossfadeSec();
    if (cfSec <= 0) return;

    const dur = this.duration || 0;
    const pos = this.getSmoothTimeSec();
    if (dur < cfSec + 4 || pos <= 1.5) return;

    const remaining = dur - pos;
    if (remaining <= cfSec && remaining > 0.25) {
      this.crossfadeTriggeredToken = this.activeLoadToken;
      this.crossfadePending = true;
      this.onCrossfadeNextCb?.();
    }
  }

  stepCrossfade(now) {
    if (!this.crossfading) return;
    const elapsed = Math.max(0, now - this.crossfadeStartPerf);
    const t = Math.max(0, Math.min(1, elapsed / Math.max(350, this.crossfadeDurationMs)));
    const inGain = Math.sin(t * (Math.PI / 2));
    const outGain = Math.cos(t * (Math.PI / 2));

    const inIdx = this.activeDeck;
    const outIdx = this.crossfadeOutDeck;

    if (this.mediaConnected && this.audioCtx && this.deckGains[inIdx] && this.deckGains[outIdx]) {
      const ctxTime = this.audioCtx.currentTime;
      this.deckGains[inIdx].gain.setTargetAtTime(inGain, ctxTime, 0.015);
      this.deckGains[outIdx].gain.setTargetAtTime(outGain, ctxTime, 0.015);
    } else {
      const baseVol = Math.max(0, Math.min(1, (this.muted ? 0 : this.volume) * this.sleepFadeMult));
      if (this.decks[inIdx]) this.decks[inIdx].volume = baseVol * inGain;
      if (outIdx >= 0 && outIdx !== inIdx && this.decks[outIdx]) {
        this.decks[outIdx].volume = baseVol * outGain;
      }
    }

    if (t >= 1) {
      this.finishCrossfade();
    }
  }

  finishCrossfade() {
    this.crossfadePending = false;
    if (!this.crossfading) {
      const other = this.activeDeck === 0 ? 1 : 0;
      this.setDeckGainImmediate(this.activeDeck, 1);
      this.setDeckGainImmediate(other, 0);
      return;
    }
    const outIdx = this.crossfadeOutDeck;
    this.crossfading = false;
    if (this.rafPoll) {
      cancelAnimationFrame(this.rafPoll);
      this.rafPoll = 0;
    }
    this.crossfadeOutDeck = -1;
    if (outIdx >= 0 && outIdx !== this.activeDeck) {
      const oldDeck = this.decks[outIdx];
      oldDeck.pause();
      oldDeck.removeAttribute("src");
      this.setDeckGainImmediate(outIdx, 0);
      if (!this.mediaConnected) oldDeck.volume = 0;
    }
    this.setDeckGainImmediate(this.activeDeck, 1);
    if (!this.mediaConnected) {
      const baseVol = Math.max(0, Math.min(1, (this.muted ? 0 : this.volume) * this.sleepFadeMult));
      this.decks[this.activeDeck].volume = baseVol;
    }
  }

  clearStallRecovery() {
    if (this._stallTimer) {
      window.clearTimeout(this._stallTimer);
      this._stallTimer = 0;
    }
    if (this._stallReloadTimer) {
      window.clearTimeout(this._stallReloadTimer);
      this._stallReloadTimer = 0;
    }
  }

  scheduleStallRecovery(deckIdx) {
    if (this._stallTimer || !this.playing || this.backend !== "direct") return;
    const el = this.decks[deckIdx];
    const frozenAt = Number(el?.currentTime || 0);
    this._stallTimer = window.setTimeout(() => {
      this._stallTimer = 0;
      if (!this.playing || this.backend !== "direct" || this.activeDeck !== deckIdx) return;
      const curEl = this.decks[deckIdx];
      if (!curEl || curEl.paused) return;
      if (Math.abs(Number(curEl.currentTime || 0) - frozenAt) < 0.05) {
        if (this.audioCtx?.state === "suspended" || this.audioCtx?.state === "interrupted") {
          this.audioCtx.resume().catch(() => {});
        }
        curEl.play().catch(() => {});
        this._stallReloadTimer = window.setTimeout(() => {
          this._stallReloadTimer = 0;
          if (!this.playing || this.backend !== "direct" || this.activeDeck !== deckIdx) return;
          if (Math.abs(Number(curEl.currentTime || 0) - frozenAt) < 0.05 && this.currentTrack) {
            const resumeAt = Math.floor(this.lastKnownPos || frozenAt);
            this.loadAndPlay(this.currentTrack, "direct").then(() => {
              if (resumeAt > 1) this.seekTo(resumeAt);
            }).catch(() => {});
          }
        }, 4500);
      }
    }, 3500);
  }

  cancelCrossfade() {
    this.clearStallRecovery();
    this.crossfadePending = false;
    if (!this.crossfading) {
      const other = this.activeDeck === 0 ? 1 : 0;
      this.setDeckGainImmediate(this.activeDeck, 1);
      this.setDeckGainImmediate(other, 0);
      return;
    }
    this.finishCrossfade();
  }

  checkSponsorBlock(now) {
    if (!this.skipSegments.length || this.backend !== "direct") return;
    if (now - this.lastSponsorCheckMs < 150) return;
    this.lastSponsorCheckMs = now;
    const pos = this.getSmoothTimeSec();
    for (const seg of this.skipSegments) {
      const key = seg.uuid || `${seg.start}-${seg.end}`;
      if (this.skippedSegmentKeys.has(key)) continue;
      if (pos >= seg.start && pos < seg.end - 0.5) {
        this.skippedSegmentKeys.add(key);
        this.seekTo(seg.end);
        this.onSponsorSkipCb?.(seg);
        break;
      }
    }
  }

  stepSleepTimer() {
    if (this.sleepTimer.mode !== "minutes") return;
    const remainingMs = this.sleepTimer.endsAt - Date.now();
    if (remainingMs <= 0) {
      this.clearSleepTimer();
      if (this.playing) this.togglePlay();
      return;
    }
    if (remainingMs <= 5000) {
      this.sleepFadeMult = Math.max(0.05, remainingMs / 5000);
      this.applyGain();
    }
  }

  ensureYtHost() {
    if (!this.ytHost) {
      const wrap = document.createElement("div");
      wrap.style.cssText =
        "position:fixed;width:1px;height:1px;left:-9999px;top:-9999px;opacity:0;pointer-events:none;overflow:hidden;";
      const inner = document.createElement("div");
      inner.id = "ytm-hidden-iframe-player";
      wrap.appendChild(inner);
      document.body.appendChild(wrap);
      this.ytHost = inner;
    }
    return this.ytHost;
  }

  switchToIframe(track, startAt = 0) {
    this.cancelCrossfade();
    this.expectedDuration = Number(track?.duration || 0);
    this.forcedEndedToken = -1;
    for (const d of this.decks) {
      d.pause();
      d.removeAttribute("src");
    }
    this.backend = "iframe";
    this.streamMeta = { offline: false, codec: "IFrame", bitrate: null };
    this.buffering = true;
    this.emit(true);

    let tries = 0;
    const boot = () => {
      if (this.backend !== "iframe") return;
      if (!window.YT?.Player) {
        tries += 1;
        if (tries > 45) {
          this.buffering = false;
          this.playing = false;
          this.emit(true);
          return;
        }
        setTimeout(boot, 150);
        return;
      }

      if (this.ytPlayer && this.ytReady) {
        this.ytPlayer.loadVideoById({ videoId: track.id, startSeconds: startAt });
        this.applyGain();
        return;
      }

      this.pendingYtId = track.id;
      if (this.ytPlayer) return;

      const host = this.ensureYtHost();
      this.ytPlayer = new window.YT.Player(host, {
        height: "1",
        width: "1",
        videoId: track.id,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (ev) => {
            this.ytReady = true;
            this.applyGain();
            if (this.pendingYtId && this.pendingYtId !== track.id) {
              ev.target.loadVideoById({ videoId: this.pendingYtId, startSeconds: startAt });
            } else {
              ev.target.playVideo();
            }
          },
          onStateChange: (ev) => {
            if (this.backend !== "iframe") return;
            const PS = window.YT?.PlayerState;
            if (!PS) return;
            if (ev.data === PS.PLAYING) {
              this.buffering = false;
              this.playing = true;
              this.lastKnownPos = Number(this.ytPlayer.getCurrentTime?.() || 0);
              this.lastSyncPerf = performance.now();
              const dur = Number(this.ytPlayer.getDuration?.() || 0);
              if (dur > 0) this.duration = dur;
              this.emit(true);
            } else if (ev.data === PS.PAUSED) {
              this.lastKnownPos = Number(this.ytPlayer.getCurrentTime?.() || this.lastKnownPos);
              this.lastSyncPerf = performance.now();
              this.playing = false;
              this.buffering = false;
              this.emit(true);
            } else if (ev.data === PS.BUFFERING) {
              this.buffering = true;
              this.emit(true);
            } else if (ev.data === PS.ENDED) {
              this.playing = false;
              this.buffering = false;
              this.emit(true);
              if (this.sleepTimer.mode === "end_of_track") {
                this.clearSleepTimer();
                return;
              }
              this.onEndedCb?.();
            }
          },
          onError: () => {
            if (this.backend === "iframe") {
              this.buffering = false;
              this.playing = false;
              this.emit(true);
            }
          },
        },
      });
    };
    boot();
  }

  setOnEnded(cb) {
    this.onEndedCb = cb;
  }

  setOnCrossfadeNext(cb) {
    this.onCrossfadeNextCb = cb;
  }

  setOnSponsorSkip(cb) {
    this.onSponsorSkipCb = cb;
  }

  setSkipSegments(segments) {
    this.skipSegments = Array.isArray(segments) ? segments : [];
    this.skippedSegmentKeys.clear();
  }

  setNormalize(val) {
    this.normalize = val;
    this.applyGain();
  }

  getProSettings() {
    return { ...this.pro };
  }

  updateProSettings(patch) {
    this.pro = {
      ...this.pro,
      ...patch,
    };
    saveAudioProSettings(this.pro);
    this.applyDsp();
    this.applyPlaybackRateToDecks();
    if (patch.outputDeviceId !== undefined) {
      this.applyOutputDevice(patch.outputDeviceId);
    }
    this.emitPro();
  }

  subscribePro(fn) {
    this.proListeners.add(fn);
    fn(this.getProSnapshot());
    return () => {
      this.proListeners.delete(fn);
    };
  }

  getProSnapshot() {
    return {
      ...this.pro,
      streamMeta: this.streamMeta,
      sleepTimer: this.getSleepTimerState(),
      crossfading: this.crossfading,
    };
  }

  emitPro() {
    const snap = this.getProSnapshot();
    for (const fn of this.proListeners) fn(snap);
  }

  setSleepTimer({ mode = "off", minutes = 30 } = {}) {
    this.sleepFadeMult = 1;
    if (mode === "off") {
      this.sleepTimer = { mode: "off", endsAt: 0, minutes: 0 };
    } else if (mode === "end_of_track") {
      this.sleepTimer = { mode: "end_of_track", endsAt: 0, minutes: 0 };
    } else {
      const mins = Math.max(1, Math.min(480, Number(minutes) || 30));
      this.sleepTimer = {
        mode: "minutes",
        endsAt: Date.now() + mins * 60 * 1000,
        minutes: mins,
      };
    }
    this.applyGain();
    this.emitPro();
  }

  clearSleepTimer() {
    this.setSleepTimer({ mode: "off" });
  }

  getSleepTimerState() {
    if (this.sleepTimer.mode === "minutes") {
      const remainingSec = Math.max(0, Math.ceil((this.sleepTimer.endsAt - Date.now()) / 1000));
      return { ...this.sleepTimer, remainingSec };
    }
    return { ...this.sleepTimer, remainingSec: 0 };
  }

  prefetchNext(videoIds) {
    const list = (Array.isArray(videoIds) ? videoIds : [videoIds])
      .map((v) => String(v || "").trim())
      .filter(Boolean)
      .slice(0, 3);
    if (list.length === 0) return;
    fetch("/api/prefetch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoIds: list }),
    }).catch(() => {});
  }

  subscribe(fn) {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners.delete(fn);
    };
  }

  getSnapshot() {
    return {
      playing: this.playing,
      buffering: this.buffering,
      position: this.getSmoothTimeSec(),
      duration: this.duration,
      volume: this.volume,
      muted: this.muted,
      backend: this.backend,
      streamMeta: this.streamMeta,
    };
  }

  getSmoothTimeSec() {
    if (!this.playing || this.buffering) return this.lastKnownPos;
    const elapsed = (performance.now() - this.lastSyncPerf) / 1000;
    const rate = this.backend === "direct" ? Number(this.pro.playbackRate || 1) : 1;
    const pos = this.lastKnownPos + Math.max(0, elapsed * rate);
    return this.duration > 0 ? Math.min(this.duration, pos) : pos;
  }

  getSmoothTimeMs() {
    return this.getSmoothTimeSec() * 1000;
  }

  getAudioLevel() {
    if (!this.playing) return 0;
    if (this.backend === "direct" && this.analyser && this.freqBuf) {
      this.analyser.getByteFrequencyData(this.freqBuf);
      let sum = 0;
      const limit = Math.min(28, this.freqBuf.length);
      for (let i = 1; i < limit; i += 1) sum += this.freqBuf[i];
      return Math.min(1, sum / (limit * 145));
    }
    const t = performance.now() / 1000;
    return 0.16 + 0.1 * Math.sin(t * 2.4) + 0.06 * Math.cos(t * 4.1);
  }

  hasLiveAnalyser() {
    return Boolean(
      this.playing &&
        this.backend === "direct" &&
        this.mediaConnected &&
        this.analyser &&
        this.freqBuf &&
        this.audioCtx &&
        this.audioCtx.state === "running",
    );
  }

  getFrequencyData(target) {
    if (!target) return false;
    if (this.playing && this.backend === "direct" && this.analyser && this.freqBuf) {
      if (this.audioCtx?.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
        return false;
      }
      if (this.audioCtx?.state !== "running") {
        return false;
      }
      this.analyser.getByteFrequencyData(this.freqBuf);
      const len = Math.min(target.length, this.freqBuf.length);
      for (let i = 0; i < len; i += 1) {
        target[i] = this.freqBuf[i];
      }
      return true;
    }
    return false;
  }

  getTimeDomainData(target) {
    if (!target) return false;
    if (this.playing && this.backend === "direct" && this.analyser && this.timeBuf) {
      this.analyser.getByteTimeDomainData(this.timeBuf);
      const len = Math.min(target.length, this.timeBuf.length);
      for (let i = 0; i < len; i += 1) target[i] = this.timeBuf[i];
      return true;
    }
    return false;
  }

  async loadAndPlay(track, backendPref = "auto", options = {}) {
    const token = ++this.activeLoadToken;
    const cfSec = this.getEffectiveCrossfadeSec();
    const wantsCrossfade =
      Boolean(options?.crossfade) &&
      this.backend === "direct" &&
      this.playing &&
      backendPref !== "iframe" &&
      cfSec > 0;

    this.skipSegments = [];
    this.skippedSegmentKeys.clear();
    this.currentTrack = track;
    this.currentMediaId = track?.id || null;
    this.updateMediaSession(track);

    if (wantsCrossfade) {
      // Finish any older crossfade ramp so current activeDeck stays playing cleanly during fetch
      if (this.crossfading) {
        this.finishCrossfade();
      }
      this.crossfadePending = true;
      this.ensureWebAudio();
    } else {
      this.crossfadePending = false;
      this.cancelCrossfade();
      this.playing = false;
      this.buffering = true;
      this.lastKnownPos = 0;
      this.lastSyncPerf = performance.now();
      this.expectedDuration = Number(track.duration || 0);
      this.forcedEndedToken = -1;
      this.duration = track.duration || 0;
      this.loudnessDb = null;
      this.streamMeta = null;
      this.emit(true);
    }

    if (backendPref === "iframe") {
      this.crossfadePending = false;
      this.switchToIframe(track, 0);
      return;
    }

    let info = null;
    try {
      const artistLabel = Array.isArray(track?.artists)
        ? track.artists.map((a) => a?.name).filter(Boolean).join(", ")
        : String(track?.artist || "");
      const qp = new URLSearchParams();
      if (track?.title) qp.set("title", String(track.title));
      if (artistLabel) qp.set("artist", artistLabel);
      if (Number(track?.duration) > 0) qp.set("duration", String(Math.round(Number(track.duration))));
      const qs = qp.toString();
      const playerUrl = `/api/player/${encodeURIComponent(track.id)}${qs ? `?${qs}` : ""}`;
      const res = await fetch(playerUrl, {
        headers: getStoredYtmAuthHeaders(),
      });
      if (token !== this.activeLoadToken) return;
      info = await res.json();
    } catch {
      if (token !== this.activeLoadToken) return;
    }

    if (token !== this.activeLoadToken) return;

    if (info?.playableDirect && info?.streamUrl) {
      if (this.ytPlayer && this.ytReady) {
        try {
          this.ytPlayer.stopVideo?.();
        } catch {}
      }

      this.ensureWebAudio();
      if (this.audioCtx?.state === "suspended") {
        await this.audioCtx.resume().catch(() => {});
        if (token !== this.activeLoadToken) return;
      }

      const oldDeckIdx = this.activeDeck;
      const oldDeck = this.decks[oldDeckIdx];
      const oldStillPlaying =
        wantsCrossfade &&
        this.backend === "direct" &&
        oldDeck &&
        !oldDeck.paused &&
        !oldDeck.ended &&
        Boolean(oldDeck.currentSrc || oldDeck.src);

      const targetDeckIdx = oldStillPlaying ? (oldDeckIdx === 0 ? 1 : 0) : oldDeckIdx;
      const targetAudio = this.decks[targetDeckIdx];

      if (!oldStillPlaying) {
        const other = targetDeckIdx === 0 ? 1 : 0;
        this.crossfadePending = false;
        this.cancelCrossfade();
        this.decks[other].pause();
        this.decks[other].removeAttribute("src");
        this.setDeckGainImmediate(targetDeckIdx, 1);
        this.setDeckGainImmediate(other, 0);
      } else {
        // Keep old deck at full gain and preload standby deck silently before starting ramp
        this.setDeckGainImmediate(targetDeckIdx, 0);
        this.setDeckGainImmediate(oldDeckIdx, 1);
        if (!this.mediaConnected) {
          targetAudio.volume = 0;
        }
      }

      this.applyPlaybackRateToDecks();
      targetAudio.src = info.streamUrl;
      const requestedStart = Number(options?.startSeconds || 0);
      targetAudio.currentTime = 0;
      targetAudio.load();
      if (requestedStart > 0.5) {
        const onMeta = () => {
          try {
            targetAudio.currentTime = requestedStart;
          } catch {}
        };
        targetAudio.addEventListener("loadedmetadata", onMeta, { once: true });
      }
      this.applyPlaybackRateToDecks();

      try {
        await targetAudio.play();
        this.applyPlaybackRateToDecks();
        this.applyDsp();
        if (token !== this.activeLoadToken) {
          if (oldStillPlaying) {
            targetAudio.pause();
            targetAudio.removeAttribute("src");
          }
          return;
        }

        this.backend = "direct";
        this.loudnessDb = info.loudnessDb ?? null;
        this.streamMeta = {
          offline: Boolean(info.offline),
          codec: info.codec || "Opus",
          bitrate: info.bitrate || null,
          clientUsed: info.clientUsed || null,
        };
        const oldSafeDur = this.duration > 0 ? this.duration : oldDeck?.duration;
        this.activeDeck = targetDeckIdx;
        this.expectedDuration =
          info.durationMs && info.durationMs > 0
            ? info.durationMs / 1000
            : Number(track.duration || 0);
        this.forcedEndedToken = -1;
        this.duration = this.resolveSafeDuration(targetAudio.duration);
        this.lastKnownPos = targetAudio.currentTime || 0;
        this.lastSyncPerf = performance.now();
        this.playing = true;
        this.buffering = false;

        if (oldStillPlaying && !oldDeck.paused && !oldDeck.ended) {
          const oldRem =
            Number.isFinite(oldSafeDur) && oldSafeDur > 0
              ? Math.max(0.4, oldSafeDur - (oldDeck.currentTime || 0))
              : cfSec;
          const rampSec = options?.manual
            ? Math.min(cfSec, 3.0, oldRem)
            : Math.min(cfSec, Math.max(0.8, oldRem));

          this.crossfadePending = false;
          this.crossfading = true;
          this.crossfadeOutDeck = oldDeckIdx;
          this.crossfadeStartPerf = performance.now();
          this.crossfadeDurationMs = Math.max(350, rampSec * 1000);
          this.applyGain();
          this.stepCrossfade(this.crossfadeStartPerf);
          this.startCrossfadeRaf();
        } else {
          this.crossfadePending = false;
          this.setDeckGainImmediate(targetDeckIdx, 1);
          this.setDeckGainImmediate(oldDeckIdx === targetDeckIdx ? (targetDeckIdx === 0 ? 1 : 0) : oldDeckIdx, 0);
          this.applyGain();
        }

        this.emit(true);
        this.emitPro();
      } catch (err) {
        if (token !== this.activeLoadToken) return;
        this.crossfadePending = false;
        if (err?.name === "NotAllowedError") {
          this.playing = false;
          this.buffering = false;
          this.emit(true);
        } else {
          this.switchToIframe(track, 0);
        }
      }
      return;
    }

    this.crossfadePending = false;
    this.switchToIframe(track, 0);
  }

  async switchActiveMediaId(targetMediaId, { preservePosition = true, expectedDurationSec = 0 } = {}) {
    const cleanId = String(targetMediaId || "").trim();
    if (!cleanId || !this.currentTrack) return false;
    if (this.currentMediaId === cleanId && this.backend === "direct" && this.audio?.src) {
      return true;
    }

    const resumePos = preservePosition ? this.getSmoothTimeSec() : 0;
    const wasPlaying = this.playing;
    const token = ++this.activeLoadToken;

    this.crossfadePending = false;
    this.cancelCrossfade();
    this.decks[0]?.pause();
    this.decks[1]?.pause();
    if (this.backend === "iframe") {
      try {
        this.ytPlayer?.pauseVideo?.();
      } catch {}
    }
    this.buffering = true;
    this.emit(true);

    let info = null;
    try {
      const res = await fetch(`/api/player/${encodeURIComponent(cleanId)}`);
      if (token !== this.activeLoadToken) return false;
      info = await res.json();
    } catch {
      if (token !== this.activeLoadToken) return false;
    }
    if (token !== this.activeLoadToken) return false;

    if (!info?.playableDirect || !info?.streamUrl) {
      if (wasPlaying) {
        this.decks[this.activeDeck]?.play().catch(() => {});
        this.playing = true;
      }
      this.buffering = false;
      this.emit(true);
      return false;
    }

    this.ensureWebAudio();
    if (this.audioCtx?.state === "suspended") {
      await this.audioCtx.resume().catch(() => {});
      if (token !== this.activeLoadToken) return false;
    }

    const deckIdx = this.activeDeck;
    const otherIdx = deckIdx === 0 ? 1 : 0;
    this.decks[otherIdx].pause();
    this.decks[otherIdx].removeAttribute("src");
    this.setDeckGainImmediate(deckIdx, 1);
    this.setDeckGainImmediate(otherIdx, 0);

    const targetAudio = this.decks[deckIdx];
    this.backend = "direct";
    this.audio = targetAudio;
    const nextDur =
      info.durationMs && info.durationMs > 0
        ? info.durationMs / 1000
        : Number(expectedDurationSec) || Number(this.currentTrack.duration || 0);
    const safeStart =
      nextDur > 3 && resumePos >= nextDur - 1.5 ? 0 : Math.max(0, resumePos);

    this.currentMediaId = cleanId;
    this.expectedDuration = nextDur;
    this.forcedEndedToken = -1;
    this.duration = nextDur || this.duration;
    this.loudnessDb = info.loudnessDb ?? null;
    this.streamMeta = {
      offline: Boolean(info.offline),
      codec: info.codec || "Opus",
      bitrate: info.bitrate || null,
      clientUsed: info.clientUsed || null,
    };

    this.applyPlaybackRateToDecks();

    const waitForEvent = (evName, timeoutMs) =>
      new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          targetAudio.removeEventListener(evName, finish);
          targetAudio.removeEventListener("error", finish);
          window.clearTimeout(timer);
          resolve();
        };
        targetAudio.addEventListener(evName, finish, { once: true });
        targetAudio.addEventListener("error", finish, { once: true });
        const timer = window.setTimeout(finish, timeoutMs);
      });

    targetAudio.src = info.streamUrl;
    targetAudio.load();
    await waitForEvent("loadedmetadata", 3500);
    if (token !== this.activeLoadToken) return false;

    if (safeStart > 0) {
      try {
        targetAudio.currentTime = safeStart;
      } catch {}
    }
    if (targetAudio.readyState < 3) {
      await waitForEvent("canplay", 2000);
      if (token !== this.activeLoadToken) return false;
      if (safeStart > 0 && Math.abs((targetAudio.currentTime || 0) - safeStart) > 0.25) {
        try {
          targetAudio.currentTime = safeStart;
        } catch {}
      }
    }

    this.lastKnownPos = Number.isFinite(targetAudio.currentTime) ? targetAudio.currentTime : safeStart;
    this.lastSyncPerf = performance.now();

    if (wasPlaying) {
      try {
        await targetAudio.play();
        if (token !== this.activeLoadToken) return false;
        this.playing = true;
      } catch {
        this.playing = false;
      }
    } else {
      this.playing = false;
    }

    this.buffering = false;
    this.emit(true);
    this.emitPro();
    return true;
  }

  cueTrack(track, startSec = 0) {
    if (!track?.id) return;
    this.activeLoadToken += 1;
    this.cancelCrossfade();
    this.crossfadePending = false;
    for (const d of this.decks) {
      try {
        d.pause();
        d.removeAttribute("src");
      } catch {}
    }
    this.backend = "direct";
    this.audio = this.decks[this.activeDeck];
    this.currentTrack = track;
    this.currentMediaId = track.id;
    const dur = Math.max(0, Number(track.duration || 0));
    const safePos = dur > 0 ? Math.min(dur, Math.max(0, Number(startSec) || 0)) : Math.max(0, Number(startSec) || 0);
    this.duration = dur;
    this.expectedDuration = dur;
    this.lastKnownPos = safePos;
    this.lastSyncPerf = performance.now();
    this.playing = false;
    this.buffering = false;
    this.updateMediaSession(track);
    this.emit(true);
    this.emitPro();
  }

  togglePlay() {
    if (!this.currentTrack) return;
    if (this.backend === "direct") {
      if (!this.audio?.getAttribute("src")) {
        this.loadAndPlay(this.currentTrack, "auto", { startSeconds: this.lastKnownPos });
        return;
      }
      if (this.audio.paused) {
        this.ensureWebAudio();
        this.audio.play().catch(() => {});
      } else {
        if (this.crossfading || this.crossfadePending) {
          this.cancelCrossfade();
        }
        this.audio.pause();
      }
    } else if (this.ytPlayer && this.ytReady) {
      if (this.playing) this.ytPlayer.pauseVideo?.();
      else this.ytPlayer.playVideo?.();
    }
  }

  seekTo(sec) {
    if (this.crossfading || this.crossfadePending) {
      this.cancelCrossfade();
    }
    const clamped = Math.max(0, this.duration > 0 ? Math.min(this.duration, sec) : sec);
    this.lastKnownPos = clamped;
    this.lastSyncPerf = performance.now();
    // Reset SponsorBlock skip memory for segments ahead of new position
    for (const seg of this.skipSegments) {
      if (seg.start > clamped + 1) {
        this.skippedSegmentKeys.delete(seg.uuid || `${seg.start}-${seg.end}`);
      }
    }
    if (this.backend === "direct") {
      this.audio.currentTime = clamped;
    } else if (this.ytPlayer && this.ytReady) {
      this.ytPlayer.seekTo?.(clamped, true);
    }
    this.emit(true);
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.volume > 0) {
      this.muted = false;
      this.preMuteVolume = this.volume;
    }
    saveVolumeState(this.volume, this.muted, this.preMuteVolume);
    this.applyGain();
    this.emit(true);
  }

  toggleMute() {
    if (this.muted || this.volume === 0) {
      this.muted = false;
      if (this.volume === 0) this.volume = this.preMuteVolume || 0.6;
    } else {
      this.preMuteVolume = this.volume;
      this.muted = true;
    }
    saveVolumeState(this.volume, this.muted, this.preMuteVolume);
    this.applyGain();
    this.emit(true);
  }

  updateMediaSession(track) {
    if (!("mediaSession" in navigator)) return;
    const raw = track.thumbs?.[track.thumbs.length - 1]?.url;
    const art = raw ? artProxy(raw) : "";
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: formatArtists(track.artists),
      album: track.album?.name || "YouTube Music",
      artwork: art ? [{ src: art, sizes: "544x544", type: "image/jpeg" }] : [],
    });
  }

  emit(force) {
    const snap = this.getSnapshot();
    if (force || this.playing) {
      for (const fn of this.listeners) fn(snap);
    }
  }

  destroy() {
    cancelAnimationFrame(this.rafPoll);
    if (this.bgTimer) clearInterval(this.bgTimer);
  }
}

export const audioEngine = new AudioProEngine();
export default audioEngine;
