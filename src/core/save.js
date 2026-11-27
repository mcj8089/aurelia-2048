/**
 * AURELIA · 本地存档
 * ------------------------------------------------------------------
 * localStorage 保存：园丁之名、四座花房各自的最高分/最稀有花朵/胜利次数、
 * 设置、教学与分享计数。所有字段读入时都夹取范围，手改存档不会产生
 * 天文数字或坏类型。游戏不上传任何内容。
 */

import { LEVELS } from "../../config/levels.js";

const KEY = "aurelia2048.save.v1";
const NAME_MAX = 20;
const SCORE_MAX = 99999999;
const TIER_MAX = 1 << 30;
const PLAYS_MAX = 9999999;

export const DEFAULT_SETTINGS = {
  music: 0.55,
  sfx: 0.8,
  quality: "auto",
  motion: true,
  hints: true
};

const QUALITIES = new Set(["auto", "high", "low"]);

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function num(v, min, max, def) {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
}

function int(v, min, max, def) {
  return Math.round(num(v, min, max, def));
}

function cleanText(v, max) {
  return String(v == null ? "" : v)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function emptyChambers() {
  const out = {};
  for (const level of LEVELS) {
    out[level.id] = { best: 0, bestTile: 0, wins: 0, plays: 0 };
  }
  return out;
}

const DEFAULT_STATE = {
  v: 1,
  name: "",
  chambers: emptyChambers(),
  highestEver: 0,
  totalMerges: 0,
  totalMoves: 0,
  totalWins: 0,
  plays: 0,
  shareCount: 0,
  seenTutorial: false,
  seenHowto: false,
  settings: Object.assign({}, DEFAULT_SETTINGS)
};

export class SaveStore {
  constructor() {
    this.state = clone(DEFAULT_STATE);
    this.sdk = null;
  }

  bindSDK(sdk) {
    this.sdk = sdk || null;
  }

  load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (e) {
      raw = null;
    }
    let data = null;
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch (e) {
        data = null;
      }
    }
    if (!data || typeof data !== "object") data = {};

    const s = this.state;
    s.v = 1;
    s.name = cleanText(data.name, NAME_MAX);
    s.highestEver = int(data.highestEver, 0, TIER_MAX, 0);
    s.totalMerges = int(data.totalMerges, 0, PLAYS_MAX, 0);
    s.totalMoves = int(data.totalMoves, 0, PLAYS_MAX, 0);
    s.totalWins = int(data.totalWins, 0, PLAYS_MAX, 0);
    s.plays = int(data.plays, 0, PLAYS_MAX, 0);
    s.shareCount = int(data.shareCount, 0, PLAYS_MAX, 0);
    s.seenTutorial = !!data.seenTutorial;
    s.seenHowto = !!data.seenHowto;

    s.chambers = emptyChambers();
    const chambers = data.chambers && typeof data.chambers === "object" ? data.chambers : {};
    for (const level of LEVELS) {
      const c = chambers[level.id] && typeof chambers[level.id] === "object" ? chambers[level.id] : {};
      s.chambers[level.id].best = int(c.best, 0, SCORE_MAX, 0);
      s.chambers[level.id].bestTile = int(c.bestTile, 0, TIER_MAX, 0);
      s.chambers[level.id].wins = int(c.wins, 0, PLAYS_MAX, 0);
      s.chambers[level.id].plays = int(c.plays, 0, PLAYS_MAX, 0);
    }

    /* 兼容早期只有 4×4 记录的存档。 */
    if (data.classicBest && s.chambers["moonlit-atrium"]) {
      s.chambers["moonlit-atrium"].best = Math.max(
        s.chambers["moonlit-atrium"].best, int(data.classicBest, 0, SCORE_MAX, 0)
      );
    }

    if (data.settings && typeof data.settings === "object") {
      const d = data.settings;
      s.settings.music = num(d.music != null ? d.music : d.bgm, 0, 1, DEFAULT_SETTINGS.music);
      s.settings.sfx = num(d.sfx, 0, 1, DEFAULT_SETTINGS.sfx);
      s.settings.quality = QUALITIES.has(d.quality) ? d.quality : DEFAULT_SETTINGS.quality;
      s.settings.motion = d.motion !== false;
      s.settings.hints = d.hints !== false;
    }

    this._reportTamper(data);
    return this.state;
  }

  _reportTamper(data) {
    if (!this.sdk || !this.sdk.track) return;
    const suspicious =
      Number(data.highestEver) > TIER_MAX ||
      Number(data.totalMerges) > PLAYS_MAX ||
      Number(data.shareCount) > PLAYS_MAX;
    if (suspicious) {
      try {
        this.sdk.track("tamper", { source: "local-save" });
      } catch (e) {
        /* 埋点失败不影响游戏 */
      }
    }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
      return true;
    } catch (e) {
      return false;
    }
  }

  setSettings(patch) {
    const p = patch || {};
    if (p.music != null) this.state.settings.music = num(p.music, 0, 1, this.state.settings.music);
    if (p.sfx != null) this.state.settings.sfx = num(p.sfx, 0, 1, this.state.settings.sfx);
    if (p.quality != null && QUALITIES.has(p.quality)) this.state.settings.quality = p.quality;
    if (p.motion != null) this.state.settings.motion = !!p.motion;
    if (p.hints != null) this.state.settings.hints = !!p.hints;
    this.save();
    return this.state.settings;
  }

  setName(raw) {
    this.state.name = cleanText(raw, NAME_MAX);
    this.save();
    return this.state.name;
  }

  markTutorialSeen(value) {
    this.state.seenTutorial = value !== false;
    this.save();
  }

  markHowtoSeen() {
    this.state.seenHowto = true;
    this.save();
  }

  chamber(id) {
    return this.state.chambers[id] || { best: 0, bestTile: 0, wins: 0, plays: 0 };
  }

  bestFor(sizeOrId) {
    const level = this._level(sizeOrId);
    return level ? this.chamber(level.id).best : 0;
  }

  bestTileFor(sizeOrId) {
    const level = this._level(sizeOrId);
    return level ? this.chamber(level.id).bestTile : 0;
  }

  winsFor(sizeOrId) {
    const level = this._level(sizeOrId);
    return level ? this.chamber(level.id).wins : 0;
  }

  _level(sizeOrId) {
    if (typeof sizeOrId === "string") return LEVELS.find((l) => l.id === sizeOrId) || null;
    return LEVELS.find((l) => l.size === Number(sizeOrId)) || null;
  }

  /**
   * 一局结束记录。返回是否刷新纪录、是否收录新花朵。
   * 一局可能“达成目标后继续”，因此 won 与 score 独立保存。
   */
  recordRun(run) {
    const r = run || {};
    const level = this._level(r.size != null ? r.size : r.levelId);
    if (!level) return { newBest: false, newTier: false };
    const c = this.state.chambers[level.id];
    const score = int(r.score, 0, SCORE_MAX, 0);
    const highest = int(r.highestValue, 0, TIER_MAX, 0);
    const moves = int(r.moves, 0, PLAYS_MAX, 0);
    const mergeCount = int(r.merges, 0, PLAYS_MAX, 0);

    const newBest = score > c.best;
    if (newBest) c.best = score;
    const newTier = highest > c.bestTile;
    if (newTier) c.bestTile = highest;
    if (r.won) {
      c.wins += 1;
      this.state.totalWins += 1;
    }
    c.plays += 1;
    this.state.plays += 1;
    this.state.totalMoves = int(this.state.totalMoves + moves, 0, PLAYS_MAX, 0);
    this.state.totalMerges = int(this.state.totalMerges + mergeCount, 0, PLAYS_MAX, 0);
    this.state.highestEver = Math.max(this.state.highestEver, highest);
    this.save();
    return { newBest, newTier, best: c.best, bestTile: c.bestTile };
  }

  countShare() {
    this.state.shareCount = int(this.state.shareCount + 1, 0, PLAYS_MAX, 0);
    this.save();
    return this.state.shareCount;
  }

  reset() {
    const name = this.state.name;
    const settings = clone(this.state.settings);
    this.state = clone(DEFAULT_STATE);
    this.state.settings = settings;
    this.state.name = name;
    this.save();
  }
}

export default SaveStore;
