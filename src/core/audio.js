/**
 * AURELIA · 音频引擎
 * ------------------------------------------------------------------
 * 所有 BGM 与 SFX 均由 tools/gen_audio.py 原创合成，没有任何外部采样。
 * 两种运行模式：
 *   WebAudio —— HTTP / https 下解码复用，支持声像、混响与精确排程；
 *   媒体元素 —— file:// 双击版或 WebAudio 不可用时，用 <audio> 直接播放。
 * 单文件 dist 通过 window.__EMBEDDED_AUDIO__ 把 WAV 变成 data URI，仍可发声。
 */

import { audioUrl } from "./assets.js";

export const SFX_NAMES = [
  "ui_click", "ui_hover", "ui_back", "ui_open", "ui_error",
  "gem_slide", "gem_spawn", "gem_merge", "gem_merge_big", "gem_epic",
  "undo", "hint", "new_best", "win", "lose", "goal",
  "tutorial_step", "share_pop", "copy", "select", "boot", "pause", "resume", "soft_tick"
];

export const BGM_NAMES = ["menu_theme", "garden_theme", "tension_theme", "results_theme"];

const AUDIO_BASE = "assets/audio/";
const IS_FILE = typeof location !== "undefined" && location.protocol === "file:";
const EL_POOL = 3;

const THROTTLE = {
  ui_hover: 80,
  gem_slide: 50,
  gem_spawn: 55,
  gem_merge: 45,
  gem_merge_big: 80,
  gem_epic: 120,
  soft_tick: 80,
  select: 40
};

function clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function makeImpulse(ctx, seconds = 1.15, decay = 4.4) {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const buf = ctx.createBuffer(2, length, rate);
  for (let c = 0; c < 2; c++) {
    const data = buf.getChannelData(c);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.42;
    }
    for (let k = 1; k <= 5; k++) {
      const idx = Math.floor(rate * 0.011 * k * (c === 0 ? 1 : 1.07));
      if (idx < length) data[idx] += 0.1 / k;
    }
  }
  return buf;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.volumes = { master: 0.9, music: 0.55, sfx: 0.8 };
    this.adMuted = false;
    this.elMode = IS_FILE;
    this.elPool = new Map();
    this.elBgmCache = new Map();
    this.elBgm = null;
    this.elBgmBase = 1;
    this.bgm = null;
    this.pendingBgm = "";
    this.loaded = false;
    this.loadPromise = null;
    this.lastPlay = new Map();
    this._initGraph();
    if (!this.ctx) this.elMode = true;
  }

  _initGraph() {
    const Ctor = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch (e) {
      this.ctx = null;
      return;
    }
    const ctx = this.ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volumes.master;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.volumes.music;
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.volumes.sfx;

    this.warmth = ctx.createBiquadFilter();
    this.warmth.type = "lowpass";
    this.warmth.frequency.value = 16800;
    this.warmth.Q.value = 0.25;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 22;
    this.compressor.ratio.value = 2.8;
    this.compressor.attack.value = 0.006;
    this.compressor.release.value = 0.24;

    this.musicGain.connect(this.warmth);
    this.sfxGain.connect(this.warmth);
    this.warmth.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    try {
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = makeImpulse(ctx);
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.16;
      this.reverbReturn = ctx.createGain();
      this.reverbReturn.gain.value = 0.3;
      this.sfxGain.connect(this.reverbSend);
      this.musicGain.connect(this.reverbSend);
      this.reverbSend.connect(this.convolver);
      this.convolver.connect(this.reverbReturn);
      this.reverbReturn.connect(this.warmth);
    } catch (e) {
      this.convolver = null;
    }
  }

  get ready() {
    return !!this.ctx || this.elMode;
  }

  now() {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  async unlock() {
    if (this.elMode) {
      if (this.pendingBgm) {
        const n = this.pendingBgm;
        this.pendingBgm = "";
        this.playBgm(n);
      } else if (this.elBgm && this.elBgm.paused) {
        const p = this.elBgm.play();
        if (p && p.catch) p.catch(() => {});
      }
      return true;
    }
    if (!this.ctx) return false;
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch (e) {
        return false;
      }
    }
    return this.ctx.state === "running";
  }

  async suspend() {
    if (this.elMode) {
      if (this.elBgm) this.elBgm.pause();
      return;
    }
    if (this.ctx && this.ctx.state === "running") {
      try { await this.ctx.suspend(); } catch (e) { /* ignore */ }
    }
  }

  async resume() {
    if (this.elMode) {
      if (this.elBgm && this.elBgm.paused && !this.adMuted) {
        const p = this.elBgm.play();
        if (p && p.catch) p.catch(() => {});
      }
      return;
    }
    if (this.ctx && this.ctx.state === "suspended") {
      try { await this.ctx.resume(); } catch (e) { /* ignore */ }
    }
  }

  setAdMuted(on) {
    this.adMuted = !!on;
    this._applyMaster();
  }

  setVolumes(v) {
    const p = v || {};
    if (p.master != null) this.volumes.master = clamp(p.master, 0, 1);
    const music = p.music != null ? p.music : p.bgm;
    if (music != null) this.volumes.music = clamp(music, 0, 1);
    if (p.sfx != null) this.volumes.sfx = clamp(p.sfx, 0, 1);
    if (this.elMode) {
      this._applyElVolumes();
      return;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    try {
      this.musicGain.gain.setTargetAtTime(this.volumes.music, t, 0.05);
      this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, t, 0.05);
    } catch (e) { /* ignore */ }
    this._applyMaster();
  }

  _applyMaster() {
    if (this.elMode) {
      this._applyElVolumes();
      return;
    }
    if (!this.ctx) return;
    const target = this.adMuted ? 0.0001 : Math.max(0.0001, this.volumes.master);
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    } catch (e) { /* ignore */ }
  }

  _level(bus, base) {
    const master = this.adMuted ? 0 : clamp(this.volumes.master, 0, 1);
    const level = clamp(this.volumes[bus], 0, 1);
    return clamp(master * level * clamp(base == null ? 1 : base, 0, 1), 0, 1);
  }

  _applyElVolumes() {
    if (this.elBgm) this.elBgm.volume = this._level("music", this.elBgmBase || 1);
    for (const pool of this.elPool.values()) {
      for (const el of pool) el.volume = this._level("sfx", el._aureliaBase || 0.8);
    }
  }

  _freeEl(name) {
    let pool = this.elPool.get(name);
    if (!pool) {
      pool = [];
      this.elPool.set(name, pool);
    }
    let el = pool.find((e) => e.paused || e.ended);
    if (!el && pool.length < EL_POOL) {
      el = new Audio(audioUrl(AUDIO_BASE + name + ".wav"));
      el.preload = "auto";
      pool.push(el);
    }
    return el || null;
  }

  _playSfxEl(name, o) {
    const throttle = o.throttleMs == null ? THROTTLE[name] : o.throttleMs;
    const now = performance.now();
    if (throttle) {
      const last = this.lastPlay.get(name) || 0;
      if (now - last < throttle) return null;
      this.lastPlay.set(name, now);
    }
    const el = this._freeEl(name);
    if (!el) return null;
    el._aureliaBase = o.volume == null ? 0.8 : clamp(o.volume, 0, 1);
    try {
      el.playbackRate = clamp(o.rate || 1, 0.5, 2);
      el.volume = this._level("sfx", el._aureliaBase);
      el.currentTime = 0;
    } catch (e) { /* metadata can still play */ }
    const p = el.play();
    if (p && p.catch) {
      p.catch(() => {
        const pool = this.elPool.get(name);
        if (!pool) return;
        const i = pool.indexOf(el);
        if (i >= 0) pool.splice(i, 1);
      });
    }
    return el;
  }

  _playBgmEl(name, o) {
    const volume = o.volume == null ? 1 : clamp(o.volume, 0, 1);
    if (this.elBgm && this.elBgm._aureliaName === name) {
      this.elBgmBase = volume;
      this.elBgm.volume = this._level("music", volume);
      return this.elBgm;
    }
    this._stopBgmEl();
    let el = this.elBgmCache.get(name);
    if (!el) {
      el = new Audio(audioUrl(AUDIO_BASE + name + ".wav"));
      el.loop = true;
      el.preload = "auto";
      el._aureliaName = name;
      this.elBgmCache.set(name, el);
    }
    this.elBgm = el;
    this.elBgmBase = volume;
    el.volume = 0;
    if (this.adMuted) return el;
    const p = el.play();
    if (p && p.catch) {
      p.catch(() => {
        if (this.elBgm === el) this.elBgm = null;
      });
    }
    const steps = Math.max(1, Math.round((o.fadeMs == null ? 900 : o.fadeMs) / 60));
    let i = 0;
    const timer = setInterval(() => {
      i++;
      if (this.elBgm !== el) {
        clearInterval(timer);
        return;
      }
      el.volume = this._level("music", volume * (i / steps));
      if (i >= steps) clearInterval(timer);
    }, 60);
    return el;
  }

  _stopBgmEl() {
    const el = this.elBgm;
    this.elBgm = null;
    if (el) {
      try { el.pause(); } catch (e) { /* ignore */ }
    }
  }

  async loadAll(onProgress) {
    if (this.elMode) {
      this.loaded = true;
      if (onProgress) onProgress(1);
      return Promise.resolve();
    }
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = this._loadAll(onProgress);
    return this.loadPromise;
  }

  async _loadAll(onProgress) {
    if (!this.ctx) return;
    const queue = [
      { name: "menu_theme", bgm: true },
      { name: "garden_theme", bgm: true },
      "ui_click", "gem_slide", "gem_merge", "gem_merge_big", "gem_epic",
      "undo", "hint", "new_best", "win", "lose", "gem_spawn", "ui_open",
      "tutorial_step", "share_pop", "copy", "goal", "select", "boot",
      "ui_back", "ui_hover", "ui_error", "pause", "resume", "soft_tick",
      { name: "tension_theme", bgm: true },
      { name: "results_theme", bgm: true }
    ];
    let done = 0;
    const total = queue.length;
    const loadOne = async (item) => {
      const name = typeof item === "string" ? item : item.name;
      const bgm = !!(item && item.bgm);
      try {
        const res = await fetch(audioUrl(AUDIO_BASE + name + ".wav"), { cache: "force-cache" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const arr = await res.arrayBuffer();
        const decoded = await this.ctx.decodeAudioData(arr);
        this.buffers.set(name, decoded);
        if (bgm && this.pendingBgm === name) {
          this.pendingBgm = "";
          this.playBgm(name);
        }
      } catch (e) {
        console.warn("[audio] missing", name);
      } finally {
        done++;
        if (onProgress) onProgress(done / total);
      }
    };
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) await loadOne(queue[cursor++]);
    };
    await Promise.all([worker(), worker(), worker()]);
    this.loaded = true;
  }

  playSfx(name, opts) {
    const o = opts || {};
    if (!name) return null;
    if (this.elMode) return this._playSfxEl(name, o);
    if (!this.ctx) return null;
    const buf = this.buffers.get(name);
    if (!buf) return null;
    const now = this.ctx.currentTime;
    const throttle = o.throttleMs == null ? THROTTLE[name] : o.throttleMs;
    if (throttle) {
      const last = this.lastPlay.get(name) || 0;
      if (now - last < throttle / 1000) return null;
      this.lastPlay.set(name, now);
    }
    const when = Math.max(now, Number(o.when) || now);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = clamp(o.rate || 1, 0.5, 2);
    const gain = this.ctx.createGain();
    gain.gain.value = o.volume == null ? 0.8 : clamp(o.volume, 0, 1);
    let node = src;
    if (o.pan != null && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = clamp(o.pan, -1, 1);
      src.connect(gain);
      gain.connect(p);
      node = p;
    } else {
      src.connect(gain);
    }
    node.connect(this.sfxGain);
    src.start(when);
    return src;
  }

  slide(dir) {
    const pan = dir === "left" ? -0.22 : dir === "right" ? 0.22 : 0;
    this.playSfx("gem_slide", { volume: 0.34, rate: 0.98 + Math.random() * 0.06, pan });
  }

  merge(value, chain = 0) {
    const big = Number(value) >= 256;
    const epic = Number(value) >= 1024;
    this.playSfx(epic ? "gem_epic" : big ? "gem_merge_big" : "gem_merge", {
      volume: epic ? 0.55 : big ? 0.46 : 0.4,
      rate: 0.94 + Math.min(0.4, Math.log2(Math.max(2, value)) * 0.018) + Math.min(0.05, chain * 0.015)
    });
    if (chain > 1) {
      this.playSfx("soft_tick", { volume: 0.24, rate: 1 + chain * 0.04, when: this.now() + 0.07 });
    }
  }

  playBgm(name, opts) {
    const o = opts || {};
    if (this.elMode) return this._playBgmEl(name, o);
    if (!this.ctx) return;
    const fade = o.fadeMs == null ? 1000 : o.fadeMs;
    const volume = o.volume == null ? 1 : clamp(o.volume, 0, 1);
    if (!this.buffers.has(name)) {
      this.pendingBgm = name;
      return;
    }
    if (this.bgm && this.bgm.name === name) {
      if (this.bgm.gain) {
        try {
          this.bgm.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.08);
        } catch (e) { /* ignore */ }
      }
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get(name);
    src.loop = true;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, volume), now + fade / 1000);
    src.connect(gain);
    gain.connect(this.musicGain);
    src.start(now + 0.03);
    const old = this.bgm;
    this.bgm = { src, gain, name };
    if (old) this._fadeOut(old, Math.min(800, fade));
  }

  _fadeOut(old, fadeMs) {
    if (!old || !old.gain || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setTargetAtTime(0.0001, t, Math.max(0.03, fadeMs / 3500));
      setTimeout(() => {
        try {
          old.src.stop();
          old.src.disconnect();
          old.gain.disconnect();
        } catch (e) { /* ignore */ }
      }, fadeMs + 300);
    } catch (e) { /* ignore */ }
  }

  stopBgm(fadeMs = 700) {
    this.pendingBgm = "";
    if (this.elMode) {
      this._stopBgmEl();
      return;
    }
    if (!this.bgm) return;
    const old = this.bgm;
    this.bgm = null;
    this._fadeOut(old, fadeMs);
  }
}

export default AudioEngine;
