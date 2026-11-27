/**
 * AURELIA · 入口与总编排
 * ------------------------------------------------------------------
 * 这一层只做「接线」：
 *   i18n / 存档 / 音频 / SDK / 域名锁 / 广告桥 / UI / 引擎 / 渲染 / 分享
 * 每一块都独立可替换。所有玩法规则在 game/engine.js，所有绘制在 art/。
 *
 * 屏幕顺序：splash → menu → game
 * 首次进入花园会播放四课动画教学；设置里可随时重播。
 */

import { I18n } from "./core/i18n.js";
import { LOCALES } from "../config/locales.js";
import { SaveStore } from "./core/save.js";
import { AudioEngine } from "./core/audio.js";
import { AssetPack, hydrateImageElements, assetUrl } from "./core/assets.js";
import { DomainGuard } from "./core/domain.js";
import { AdsBridge } from "./core/ads.js";
import { ShareCore } from "./core/share.js";
import { Game2048 } from "./game/engine.js";
import { BoardRenderer } from "./art/renderer.js";
import { AmbientLayer, paintConservatory } from "./art/backdrop.js";
import { tileAtlas } from "./art/tiles.js";
import { GameUI } from "./ui/ui.js";
import { Tutorial } from "./ui/tutorial.js";
import { ShareUI } from "./ui/share.js";
import { DOMAIN_CONFIG } from "../config/domains.config.js";
import { ADS_CONFIG } from "../config/ads.config.js";
import { GAME_CONFIG, TIERS, tierForValue } from "../config/game.config.js";
import { LEVELS, DEFAULT_LEVEL_INDEX, levelBySize, levelById } from "../config/levels.js";

const $ = (id) => document.getElementById(id);

const MIN_BOOT_MS = 2350;
const QUALITY_HINTS = { desktop: "high", mobile: "low" };

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function resolveQuality(setting) {
  if (setting === "low" || setting === "high") return setting;
  try {
    const ua = navigator.userAgent || "";
    const mobile = /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(ua)
      || (navigator.maxTouchPoints > 1 && window.innerWidth < 900);
    const dpr = window.devicePixelRatio || 1;
    const memory = navigator.deviceMemory || 4;
    const cores = navigator.hardwareConcurrency || 4;
    if (mobile && (dpr >= 3 || memory <= 3 || cores <= 4)) return QUALITY_HINTS.mobile;
    return QUALITY_HINTS.desktop;
  } catch (e) {
    return "high";
  }
}

function setMeta(attr, key, content) {
  if (!content) return;
  let el = document.head.querySelector("meta[" + attr + "='" + key + "']");
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

class AureliaApp {
  constructor() {
    this.i18n = null;
    this.save = null;
    this.audio = null;
    this.assets = null;
    this.sdk = null;
    this.ads = null;
    this.domain = null;
    this.ui = null;
    this.share = null;
    this.shareUI = null;
    this.tutorial = null;
    this.renderer = null;
    this.ambient = null;
    this.engine = null;
    this.level = LEVELS[DEFAULT_LEVEL_INDEX];
    this.selectedSize = this.level.size;

    this.quality = "high";
    this.motion = true;
    this.muted = false;
    this.paused = false;
    this.adPlaying = false;
    this.idleMs = 0;
    this.hint = null;
    this.hintUntil = 0;
    this.tutorialOverlay = null;
    this.pendingResult = null;
    this.lastSummary = null;
    this.runRecorded = false;
    this.victoryShown = false;
    this.coach = { active: false, moveShown: false, mergeShown: false, goalShown: false };
    this.tutorialReturn = "game";
    this._tutorialResumePause = false;
    this._hintTimer = 0;
    this._coachTimer = 0;
    this._resultTimer = 0;
    this._starting = false;
    this._entering = false;
    this._booted = false;
    this._raf = 0;
    this._lastFrame = 0;
    this._resizeTimer = 0;
    this._unlocked = false;
    this.autoStart = false;
  }

  /* ================================ 启动 ================================ */

  async boot() {
    this.i18n = new I18n(LOCALES);
    this.i18n.init();
    this.i18n.apply(document);
    this.applyMeta();

    hydrateImageElements();

    this.save = new SaveStore();
    this.save.load();

    this.audio = new AudioEngine();
    const settings = this.save.state.settings;
    this.quality = resolveQuality(settings.quality);
    this.motion = settings.motion !== false;
    this.audio.setVolumes({ master: 0.9, music: settings.music, sfx: settings.sfx });

    this.initSDK();
    this.save.bindSDK(this.sdk);

    this.ui = new GameUI({
      i18n: this.i18n,
      save: this.save,
      audio: this.audio,
      onAction: (type, payload) => this.onAction(type, payload)
    });
    this.ui.init();
    this.ui.setMuted(false);

    this.applyRoute();

    this.assets = new AssetPack();
    this.domain = new DomainGuard(DOMAIN_CONFIG, this.i18n);
    this.share = new ShareCore({
      i18n: this.i18n,
      save: this.save,
      audio: this.audio,
      track: (name, payload) => this.track(name, payload),
      onToast: (text) => this.ui.toast(text)
    });
    this.shareUI = new ShareUI({
      i18n: this.i18n,
      save: this.save,
      audio: this.audio,
      share: this.share,
      assets: this.assets,
      ui: this.ui,
      renderer: null,
      track: (name, payload) => this.track(name, payload)
    });
    this.shareUI.init();

    this.tutorial = new Tutorial({
      i18n: this.i18n,
      audio: this.audio,
      save: this.save,
      ui: this.ui,
      onDone: (info) => this.onTutorialDone(info)
    });
    this.tutorial.init();
    this.tutorial.setMotion(this.motion);

    this.ads = new AdsBridge(ADS_CONFIG, this.i18n);
    this.ads.init({
      onOverlayShow: (text) => this.onAdOverlay(true, text),
      onOverlayHide: () => this.onAdOverlay(false),
      onStart: () => {
        this.adPlaying = true;
        this.audio.setAdMuted(true);
      },
      onEnd: () => {
        this.adPlaying = false;
        this.audio.setAdMuted(false);
      }
    });

    this.bindDomainButton();
    this.bindInput();
    this.bindLifecycle();

    this.ui.setBoot(0.02, this.bootStep(0));
    this.ui.selectChamber(this.level.size, { notify: false });

    const started = performance.now();
    let assetsLoaded = 0;
    let audioLoaded = 0;
    const assetTask = this.assets
      .load((p) => {
        assetsLoaded = clamp01(p);
        this.setBootProgress(0.04 + assetsLoaded * 0.42);
      })
      .then(() => this.applyGameBackdrop());
    const audioTask = this.audio.loadAll((p) => {
      audioLoaded = clamp01(p);
      this.setBootProgress(0.05 + Math.max(assetsLoaded * 0.4, 0.02) + audioLoaded * 0.34);
    });

    await Promise.all([assetTask, audioTask]);
    this.setBootProgress(0.8);

    this.renderer = new BoardRenderer($("game-canvas"), {
      size: this.level.size,
      quality: this.quality,
      motion: this.motion
    });
    this.ambient = new AmbientLayer($("garden-canvas"), {
      quality: this.quality,
      motion: this.motion
    });
    this.ambient.stop();
    this.shareUI.renderer = this.renderer;
    this.applyQualityClass();
    this.setBootProgress(0.88);
    await this.warmTiles();

    const elapsed = performance.now() - started;
    if (elapsed < MIN_BOOT_MS) await wait(MIN_BOOT_MS - elapsed);

    this.ui.bootComplete();
    this.setBootProgress(1);
    this._booted = true;
    window.__AURELIA_READY__ = true;
    this.installAPI();
    this.startLoop();
    this.track("load", { app: GAME_CONFIG.appId, ver: GAME_CONFIG.version, lang: this.i18n.lang });

    this.domain.guard({
      onLock: ({ host, delay }) => this.showDomainLock(host, delay),
      onTick: (seconds) => this.tickDomainLock(seconds)
    });

    if (!this.domain.locked && this.autoStart) {
      await this.enterGarden();
      await this.startGame(this.level);
    }
    return this;
  }

  bootStep(index) {
    const pack = this.i18n.t("splash_loading_steps");
    if (Array.isArray(pack)) return pack[Math.min(index, pack.length - 1)];
    return this.i18n.t("splash_loading");
  }

  setBootProgress(p) {
    const value = clamp01(p);
    const step = value < 0.48 ? 0 : value < 0.94 ? 1 : 2;
    this.ui.setBoot(value, this.bootStep(step));
  }

  async warmTiles() {
    const values = TIERS.map((t) => t.value);
    for (let i = 0; i < values.length; i++) {
      try {
        tileAtlas.get(values[i]);
      } catch (e) {
        /* 一颗坏掉的宝石不该挡住整座花园 */
      }
      this.setBootProgress(0.88 + ((i + 1) / values.length) * 0.06);
      if (i % 4 === 3) await new Promise((r) => requestAnimationFrame(r));
    }
  }

  initSDK() {
    const sdk = typeof window !== "undefined" ? window.GameSDK : null;
    if (!sdk || typeof sdk.init !== "function") return;
    try {
      sdk.init({
        appId: GAME_CONFIG.appId,
        appName: GAME_CONFIG.brand + " · " + GAME_CONFIG.subtitle,
        version: GAME_CONFIG.version,
        domain: Object.assign({}, DOMAIN_CONFIG),
        ads: Object.assign({}, ADS_CONFIG),
        protect: {
          enabled: false,
          devtoolsAction: "off",
          devtoolsTrap: false,
          disableContextMenu: false,
          disableDevtoolsShortcuts: false,
          integrity: false,
          heartbeatMs: 0
        },
        tracking: {
          enabled: true,
          debug: false,
          storageKey: "aurelia_sdk_events"
        },
        save: {
          enabled: true,
          key: "aurelia2048.save.v1",
          guard: { score: 99999999, stars: 16384, count: 9999999 }
        }
      });
      this.sdk = sdk;
    } catch (e) {
      console.warn("[SDK] init skipped", e);
      this.sdk = null;
    }
  }

  applyMeta() {
    const title = this.i18n.t("meta_title");
    document.title = title;
    const description = this.i18n.t("meta_description");
    const alt = this.i18n.t("meta_og_alt");
    setMeta("name", "description", description);
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", description);
    setMeta("property", "og:image:alt", alt);
    setMeta("property", "og:locale", this.i18n.lang === "zh" ? "zh_CN" : "en_US");
    setMeta("name", "twitter:title", title);
    setMeta("name", "twitter:description", description);
    setMeta("name", "twitter:image:alt", alt);
    document.documentElement.setAttribute("data-lang", this.i18n.lang);
  }

  applyRoute() {
    let level = null;
    try {
      const q = new URLSearchParams(location.search);
      const id = q.get("mode") || q.get("level");
      const size = Number(q.get("size"));
      if (id) level = levelById(id);
      else if (Number.isFinite(size) && LEVELS.some((l) => l.size === size)) level = levelBySize(size);
      const auto = (q.get("autostart") || q.get("play") || "").toLowerCase();
      this.autoStart = auto === "1" || auto === "true" || auto === "yes";
    } catch (e) {
      /* file:// 等环境没有 search 也不影响 */
    }
    if (level) this.level = level;
    this.selectedSize = this.level.size;
    this.ui.selectChamber(this.level.size, { notify: false });
  }

  applyGameBackdrop() {
    const layer = document.querySelector(".art-layer--game");
    if (!layer) return;
    const art = this.assets.get("gardenHall");
    if (art) {
      layer.src = art.src;
      return;
    }
    const direct = assetUrl("assets/images/garden-hall.jpg");
    layer.src = direct;
    layer.addEventListener("error", () => {
      if (layer.dataset.fallback === "1") return;
      layer.dataset.fallback = "1";
      try {
        const c = document.createElement("canvas");
        c.width = 1600;
        c.height = 1000;
        paintConservatory(c.getContext("2d"), c.width, c.height);
        layer.src = c.toDataURL("image/jpeg", 0.9);
      } catch (e) {
        /* 连兜底画布都失败时仍有深色底色与粒子层 */
      }
    }, { once: true });
  }

  /* ================================ 屏幕流转 ================================ */

  async enterGarden() {
    if (this._entering || this.domain && this.domain.locked) return;
    if (this.ui.screen !== "splash" && this.ui.screen !== "menu") return;
    this._entering = true;
    try {
      await this.audio.unlock();
      this._unlocked = true;
      this.audio.playBgm("menu_theme");
      await this.ui.setScreen("menu");
      this.ui.refreshMenu();
      this.track("enter");
    } finally {
      this._entering = false;
    }
  }

  async startGame(levelOrSize) {
    if (this._starting) return;
    if (this.domain && this.domain.locked) return;
    let level = null;
    if (typeof levelOrSize === "number") level = levelBySize(levelOrSize);
    else if (levelOrSize && levelOrSize.size) level = levelOrSize;
    if (!level) level = levelBySize(this.ui.selectedSize) || this.level;
    this._starting = true;
    try {
      await this.audio.unlock();
      this._unlocked = true;
      if (this.ui.modalOpen) this.ui.closeModal({ silent: true });
      this.paused = false;
      this.audio.resume();

      const fromMenu = this.ui.screen !== "game";
      this.level = level;
      this.selectedSize = level.size;
      this.ui.setLevel(level);
      this.createRun(level);
      /* 必须在切屏 await 之前同步棋盘尺寸：切屏期间 screen 已是 game，
         渲染循环会用新引擎配旧布局而越界。 */
      if (this.renderer) this.renderer.setSize(level.size);

      if (fromMenu) await this.ui.setScreen("game");
      else this.renderer && this.renderer.resetEffects();

      this.ambient && this.ambient.start();
      this.renderer && this.renderer.setMotion(this.motion);
      this.renderer && this.renderer.setQuality(this.quality);
      requestAnimationFrame(() => {
        if (this.renderer) {
          this.renderer.resize();
          this.renderer.playEntrance();
        }
        if (this.ambient) this.ambient.resize();
      });

      this.audio.playBgm("garden_theme");
      if (this.ads) this.ads.resetRun();
      document.body.classList.add("is-in-game");
      this.track("start", { mode: level.id, size: level.size });
      this.ui.setHints(this.save.state.settings.hints !== false, { persist: false, notify: false });

      if (!this.save.state.seenTutorial) {
        setTimeout(() => {
          if (this.ui.screen === "game" && this.engine && !this.ui.modalOpen) {
            this.openTutorial("first-run");
          }
        }, 420);
      } else if (this.coach.active) {
        setTimeout(() => this.showCoachMove(), 800);
      }
    } finally {
      this._starting = false;
    }
  }

  createRun(level) {
    this.clearHint();
    this.hideCoach(true);
    clearTimeout(this._resultTimer);
    this.pendingResult = null;
    this.lastSummary = null;
    this.runRecorded = false;
    this.victoryShown = false;
    this.idleMs = 0;

    const firstRun = !this.save.state.seenTutorial || this.save.state.plays === 0;
    this.coach = { active: firstRun, moveShown: false, mergeShown: false, goalShown: false };

    const engine = new Game2048({
      size: level.size,
      level,
      target: level.target,
      name: this.save.state.name
    });
    this.engine = engine;
    this.wireEngine(engine);
    this.ui.setLevel(level);
    this.ui.update(engine.getState(), {
      level,
      best: this.save.bestFor(level.size)
    });
    this.ui.setUndo(engine.undoLeft, false);
  }

  wireEngine(engine) {
    engine.on("state", (state) => {
      this.ui.update(state, { level: this.level, best: this.save.bestFor(this.level.size) });
    });

    engine.on("slide", ({ dir, combo }) => {
      this.clearHint();
      this.idleMs = 0;
      this.audio.slide(dir);
      if (combo >= 2) this.ui.combo(combo);
      this.coachAfterMove();
    });

    engine.on("merge", ({ value, combo }) => {
      this.audio.merge(value, combo || 0);
    });

    engine.on("spawn", () => {
      this.audio.playSfx("gem_spawn", { volume: 0.14 });
    });

    engine.on("invalid", () => {
      this.audio.playSfx("ui_error");
      this.ui.toast(this.i18n.t("toast_no_move"));
    });

    engine.on("win", ({ value }) => {
      this.pendingResult = { kind: "win" };
      const tile = this.i18n.t("tier_" + tierForValue(value).value);
      this.audio.playSfx("goal");
      this.ui.toast(this.i18n.t("toast_goal", { tile }), 3400);
      this.track("win_pending", { value: value, score: engine.score, mode: this.level.id });
    });

    engine.on("over", () => {
      this.pendingResult = { kind: "over" };
    });

    engine.on("animEnd", () => {
      this.idleMs = 0;
      if (!this.pendingResult) return;
      const kind = this.pendingResult.kind;
      clearTimeout(this._resultTimer);
      this._resultTimer = setTimeout(() => {
        if (!this.pendingResult || this.pendingResult.kind !== kind) return;
        this.showResult(kind);
      }, 360);
    });

    engine.on("undo", ({ left }) => {
      clearTimeout(this._resultTimer);
      this.clearHint();
      this.tutorialOverlay = null;
      this.audio.playSfx("undo");
      this.renderer && this.renderer.burstUndo();
      this.ui.toast(this.i18n.t("toast_undo", { n: left }));
      this.pendingResult = null;
      this.victoryShown = false;
      this.idleMs = 0;
    });

    engine.on("undo-blocked", ({ reason }) => {
      this.audio.playSfx("ui_error");
      this.ui.toast(this.i18n.t(reason === "empty" ? "toast_undo_empty" : "toast_undo_none"));
    });

    engine.on("blocked", () => {
      if (engine.winPending) this.ui.toast(this.i18n.t("toast_already_won"));
    });
  }

  showResult(kind) {
    if (!this.engine || this.ui.screen !== "game") return;
    if (this.ui.modalOpen) return;
    if (this.engine.resultShown) return;
    this.clearHint();
    this.hideCoach(true);

    const summary = this.engine.summary(kind);
    const displayWon = kind === "win" && !this.victoryShown;
    if (kind === "over") summary.won = false;

    if (!this.runRecorded) {
      const rec = this.save.recordRun({
        size: this.level.size,
        score: summary.score,
        highestValue: summary.highestValue,
        moves: summary.moves,
        merges: summary.merges,
        won: summary.won
      });
      this.runRecorded = true;
      summary.best = rec.best;
      summary.newBest = rec.newBest;
      this.ui.refreshMenu();
    } else {
      summary.best = this.save.bestFor(this.level.size);
      summary.newBest = false;
    }

    this.engine.resultShown = true;
    this.engine.resultKind = kind;
    if (displayWon) {
      this.victoryShown = true;
      this.renderer && this.renderer.burstWin();
      if (this.ads) this.ads.onLevelCleared();
    }
    this.lastSummary = summary;
    this.audio.playBgm("results_theme", { volume: 0.8 });
    this.ui.openResults(summary, { onClose: null });
    this.track(summary.won || displayWon ? "win" : "fail", {
      score: summary.score,
      best: summary.best,
      highest: summary.highestValue,
      moves: summary.moves,
      mode: this.level.id,
      newBest: !!summary.newBest
    });
  }

  async goHome({ record = true, interstitial = false } = {}) {
    if (this.ui.modalOpen) this.ui.closeModal({ silent: true });
    clearTimeout(this._resultTimer);
    if (record) this.recordCurrentRun();
    if (interstitial) await this.maybeInterstitial();
    this.paused = false;
    this.audio.resume();
    this.clearHint();
    this.hideCoach(true);
    this.ambient && this.ambient.stop();
    this.engine = null;
    this.pendingResult = null;
    this.idleMs = 0;
    document.body.classList.remove("is-in-game");
    this.audio.playBgm("menu_theme");
    await this.ui.setScreen("menu");
    this.ui.refreshMenu();
    this.track("home");
  }

  recordCurrentRun() {
    if (!this.engine || this.runRecorded) return;
    if (this.engine.moves <= 0) return;
    const summary = this.engine.summary(this.engine.reachedTarget ? "win" : "over");
    this.save.recordRun({
      size: this.level.size,
      score: summary.score,
      highestValue: summary.highestValue,
      moves: summary.moves,
      merges: summary.merges,
      won: summary.won
    });
    this.runRecorded = true;
    this.ui.refreshMenu();
  }

  async maybeInterstitial() {
    if (!this.ads || !this.ads.ready) return;
    try {
      await this.ads.interstitial("afterGameOver", {
        score: this.lastSummary ? this.lastSummary.score : 0,
        mode: this.level.id
      });
    } catch (e) {
      /* 广告失败不阻塞游戏 */
    }
  }

  /* ================================ 暂停与面板 ================================ */

  openPause() {
    if (!this.engine || this.ui.screen !== "game") return;
    if (this.ui.modalOpen || (this.tutorial && this.tutorial.open)) return;
    this.paused = true;
    this.clearHint();
    this.hideCoach(true);
    this.audio.playBgm("garden_theme", { volume: 0.35, fadeMs: 420 });
    this.ui.openPause(this.engine.getState(), { onClose: () => this.closePause() });
    this.track("pause");
  }

  closePause() {
    this.paused = false;
    this.audio.resume();
    this.audio.playBgm("garden_theme");
    this.audio.playSfx("resume");
    this.idleMs = 0;
  }

  openSettingsPanel() {
    if (this.ui.screen !== "game") return;
    this.clearHint();
  }

  onAdOverlay(show, text) {
    const overlay = $("ad-overlay");
    if (!overlay) return;
    if (show) {
      const kicker = overlay.querySelector(".kicker");
      if (kicker) kicker.textContent = text || this.i18n.t("ad_playing");
      overlay.hidden = false;
    } else {
      overlay.hidden = true;
    }
  }

  /* ================================ 提示与教练 ================================ */

  hintsEnabled() {
    return !this.save || this.save.state.settings.hints !== false;
  }

  showHint(auto) {
    if (!this.engine || this.ui.screen !== "game") return false;
    if (!this.engine.canAcceptInput()) return false;
    if (this.ui.modalOpen || (this.tutorial && this.tutorial.open) || this.adPlaying) return false;
    if (this.tutorialOverlay) return false;
    const coachEl = this.ui.dom && this.ui.dom.coach;
    if (coachEl && !coachEl.hidden) return false;
    const found = this.engine.findHint();
    if (!found) {
      if (!auto) this.ui.toast(this.i18n.t("toast_hint_none"));
      return false;
    }
    this.hint = { cells: found.cells, dir: found.dir };
    this.hintUntil = performance.now() + 9000;
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.clearHint(), 9000);
    this.audio.playSfx("hint", { volume: 0.4 });
    if (!auto) this.ui.setHintBusy();
    this.ui.toast(this.i18n.t("toast_hint", { dir: this.i18n.t("dir_" + found.dir) }), 3000);
    this.ui.announce(this.i18n.t("game_hint_swipe", { dir: this.i18n.t("dir_" + found.dir) }));
    return true;
  }

  clearHint() {
    clearTimeout(this._hintTimer);
    this._hintTimer = 0;
    this.hint = null;
    this.hintUntil = 0;
  }

  showCoachMove() {
    if (!this.engine || !this.coach.active || this.ui.modalOpen) return;
    if (this.ui.screen !== "game") return;
    this.ui.showCoach("coach_move_title", "coach_move_body");
    this.coach.moveShown = true;
  }

  showCoachMerge() {
    if (!this.engine || !this.coach.active || this.coach.mergeShown) return;
    this.coach.mergeShown = true;
    const found = this.engine.findHint();
    const pair = found && found.readyPair;
    if (pair) this.tutorialOverlay = { cells: [pair.a, pair.b] };
    this.ui.showCoach("coach_merge_title", "coach_merge_body");
    this.scheduleCoachHide(9000);
  }

  showCoachGoal() {
    if (!this.engine || !this.coach.active || this.coach.goalShown) return;
    this.coach.goalShown = true;
    const tiles = this.engine.gridTiles();
    let best = null;
    for (const row of tiles) {
      for (const tile of row) {
        if (tile && (!best || tile.value > best.value)) best = tile;
      }
    }
    if (best) this.tutorialOverlay = { cells: [{ row: best.row, col: best.col }] };
    this.ui.showCoach("coach_goal_title", "coach_goal_body", { value: this.ui.format(this.level.target) });
    this.scheduleCoachHide(9000);
  }

  scheduleCoachHide(ms) {
    clearTimeout(this._coachTimer);
    this._coachTimer = setTimeout(() => this.hideCoach(false), ms);
  }

  coachAfterMove() {
    if (!this.coach.active) return;
    const coachEl = this.ui.dom && this.ui.dom.coach;
    if (coachEl && !coachEl.hidden) {
      this.ui.hideCoach();
      this.tutorialOverlay = null;
    }
    clearTimeout(this._coachTimer);
    if (!this.coach.mergeShown && this.engine.moves >= 2 && this.engine.mergeCount === 0) {
      setTimeout(() => this.showCoachMerge(), 520);
    } else if (!this.coach.goalShown && this.engine.mergeCount > 0) {
      setTimeout(() => this.showCoachGoal(), 520);
    }
  }

  hideCoach(clear) {
    clearTimeout(this._coachTimer);
    this._coachTimer = 0;
    if (this.ui) this.ui.hideCoach();
    if (clear !== false) this.tutorialOverlay = null;
  }

  /* ================================ 教学 ================================ */

  openTutorial(mode) {
    if (!this.tutorial) return;
    const level = this.level || levelBySize(this.ui.selectedSize);
    this._tutorialResumePause = this.ui.screen === "game" && this.paused;
    this.tutorialReturn = mode === "first-run" ? "game" : this.ui.screen;
    this.tutorial.setLevel(level);
    this.tutorial.setMotion(this.motion);
    this.clearHint();
    this.hideCoach(true);
    if (mode === "first-run") this.tutorial.openAt(level);
    else this.tutorial.replay(level);
    this.track("tutorial", { mode: mode || "replay", size: level.size });
  }

  onTutorialDone() {
    if (this.tutorialReturn === "game" && this.engine) {
      if (this._tutorialResumePause) {
        this.openPause();
      } else {
        this.paused = false;
        this.audio.resume();
        this.idleMs = 0;
        if (this.coach.active) setTimeout(() => this.showCoachMove(), 620);
      }
    }
    this._tutorialResumePause = false;
    this.ui.refreshMenu();
  }

  /* ================================ 分享 ================================ */

  openShare(from) {
    if (!this.shareUI || this.shareUI.open) return;
    let mode = from;
    if (!mode) mode = this.ui.screen === "game" ? "game" : "menu";
    if (mode === "results" && this.ui.modalOpen !== "modal-results") mode = "game";

    let context = null;
    let snapshot = null;
    let returnResults = false;

    if (mode === "results" && this.lastSummary) {
      const s = this.lastSummary;
      context = {
        size: this.level.size,
        score: s.score,
        moves: s.moves,
        highestValue: s.highestValue,
        target: s.target,
        won: !!s.won
      };
      snapshot = this.renderer ? this.renderer.snapshotCanvas(900) : null;
      returnResults = true;
    } else if (this.engine && this.ui.screen === "game") {
      const state = this.engine.getState();
      context = {
        size: this.level.size,
        score: state.score,
        moves: state.moves,
        highestValue: state.highest,
        target: state.target,
        won: !!state.reachedTarget
      };
      snapshot = this.renderer ? this.renderer.snapshotCanvas(900) : null;
    } else {
      const best = this.save.bestFor(this.selectedSize);
      context = {
        size: this.selectedSize,
        score: best,
        moves: 0,
        highestValue: this.save.bestTileFor(this.selectedSize),
        target: levelBySize(this.selectedSize).target,
        won: this.save.winsFor(this.selectedSize) > 0
      };
    }

    this.shareUI.setSnapshot(snapshot);
    this.shareUI.openPanel({
      context,
      from: mode,
      onClose: () => {
        if (returnResults && this.lastSummary) {
          this.ui.openResults(this.lastSummary, { onClose: null, silent: true });
        }
      }
    });
  }

  shareCardAction(kind) {
    if (!this.shareUI || !this.shareUI.open) return;
    if (kind === "copy" && this.shareUI.copyLink) this.shareUI.copyLink();
    else if (kind === "download" && this.shareUI.saveCard) this.shareUI.saveCard();
    else if (kind === "native" && this.shareUI.nativeShare) this.shareUI.nativeShare();
  }

  /* ================================ 动作路由 ================================ */

  onAction(type, payload) {
    const p = payload || {};
    switch (type) {
      case "enterGarden":
        this.enterGarden();
        break;
      case "startGame":
        this.startGame();
        break;
      case "selectLevel":
        if (p.level) this.level = p.level;
        this.selectedSize = Number(p.size) || this.level.size;
        this.ui.selectChamber(this.selectedSize, { notify: false });
        break;
      case "playerName":
        if (this.share) this.share.setName(p.name || "");
        break;
      case "shareMenu":
        this.openShare("menu");
        break;
      case "shareGame":
        this.openShare(this.ui.modalOpen === "modal-results" ? "results" : "game");
        break;
      case "shareCopy":
        this.shareCardAction("copy");
        break;
      case "shareDownload":
        this.shareCardAction("download");
        break;
      case "shareNative":
        this.shareCardAction("native");
        break;
      case "toggleSound":
        this.toggleSound();
        break;
      case "home":
        this.openPause();
        break;
      case "pause":
        this.openPause();
        break;
      case "resume":
        if (this.ui.modalOpen === "modal-pause") this.ui.closeModal();
        break;
      case "newGameFromPause":
        if (this.ui.modalOpen) this.ui.closeModal({ silent: true });
        this.paused = false;
        this.audio.resume();
        this.startGame(this.level);
        break;
      case "homeFromPause":
        this.paused = false;
        this.audio.resume();
        this.goHome({ record: true });
        break;
      case "undo":
        this.doUndo(false);
        break;
      case "undoFromResults":
        this.doUndo(true);
        break;
      case "hint":
        if (this.engine && !this.engine.canAcceptInput()) {
          if (this.engine.winPending) this.ui.toast(this.i18n.t("toast_already_won"));
          return;
        }
        this.showHint(false);
        break;
      case "keepTending":
        this.keepTending();
        break;
      case "newGameFromResults":
        this.ui.closeModal({ silent: true });
        this.maybeInterstitial().finally(() => this.startGame(this.level));
        break;
      case "homeFromResults":
        this.goHome({ record: false, interstitial: true });
        break;
      case "move":
        this.doMove(p.dir);
        break;
      case "boardTap":
        this.onBoardTap();
        break;
      case "coachDone":
        this.hideCoach(true);
        break;
      case "coachSkip":
        this.coach.active = false;
        this.hideCoach(true);
        break;
      case "replayTutorial":
        this.openTutorial("replay");
        break;
      case "recordsReset":
        this.ui.refreshMenu();
        if (this.engine) {
          this.ui.update(this.engine.getState(), {
            level: this.level,
            best: this.save.bestFor(this.level.size)
          });
        }
        this.track("records_reset");
        break;
      case "qualityChanged":
        this.setQuality(p.quality);
        break;
      case "motionChanged":
        this.setMotion(p.on);
        break;
      case "hintsChanged":
        if (!p.on) this.clearHint();
        this.idleMs = 0;
        break;
      case "settingsChanged":
        this.idleMs = 0;
        break;
      case "settingsClosed":
        if (p.from === "game" && !this.paused) this.idleMs = 0;
        break;
      case "modalClosed":
        this.idleMs = 0;
        break;
      case "tutorialEscape":
        if (this.tutorial) this.tutorial.skip();
        break;
      default:
        break;
    }
  }

  doMove(dir) {
    if (!this.engine || this.ui.screen !== "game") return;
    if (this.ui.modalOpen || (this.tutorial && this.tutorial.open) || this.adPlaying || this.paused) return;
    if (!["left", "right", "up", "down"].includes(dir)) return;
    if (!this.engine.canAcceptInput()) {
      if (this.engine.winPending) this.ui.toast(this.i18n.t("toast_already_won"));
      return;
    }
    this.clearHint();
    this.idleMs = 0;
    this.engine.move(dir);
  }

  doUndo(fromResults) {
    if (!this.engine) return;
    if (!fromResults && (this.ui.modalOpen || this.paused || this.adPlaying)) return;
    clearTimeout(this._resultTimer);
    if (this.engine.anim) this.engine.finishAnimation();
    clearTimeout(this._resultTimer);
    this.clearHint();
    this.hideCoach(true);
    const ok = this.engine.undo();
    if (!ok) return;
    this.pendingResult = null;
    this.victoryShown = false;
    if (fromResults && this.ui.modalOpen === "modal-results") {
      this.ui.closeModal({ silent: true });
      this.audio.playBgm("garden_theme");
      this.ui.update(this.engine.getState(), {
        level: this.level,
        best: this.save.bestFor(this.level.size)
      });
    }
    this.track("undo", { left: this.engine.undoLeft, mode: this.level.id });
  }

  keepTending() {
    if (!this.engine) return;
    if (this.engine.winPending) this.engine.acknowledgeWin();
    this.engine.resultShown = false;
    this.engine.resultKind = null;
    this.pendingResult = null;
    this.victoryShown = true;
    this.ui.closeModal({ silent: true });
    this.audio.playBgm("garden_theme");
    this.ui.update(this.engine.getState(), {
      level: this.level,
      best: this.save.bestFor(this.level.size)
    });
    this.idleMs = 0;
    this.track("keep_tending", { score: this.engine.score, mode: this.level.id });
  }

  onBoardTap() {
    const coachEl = this.ui.dom && this.ui.dom.coach;
    if (coachEl && !coachEl.hidden) {
      this.hideCoach(true);
      return;
    }
    if (this.hint) {
      this.clearHint();
      return;
    }
    if (!this.engine || !this.engine.canAcceptInput()) return;
    if (this.ui.modalOpen || (this.tutorial && this.tutorial.open)) return;
    this.ui.showCoach("coach_move_title", "coach_move_body");
    setTimeout(() => {
      const el = this.ui.dom && this.ui.dom.coach;
      if (el && !el.hidden) this.ui.hideCoach();
    }, 2200);
  }

  toggleSound() {
    this.muted = !this.muted;
    const settings = this.save.state.settings;
    this.audio.setVolumes({
      master: this.muted ? 0.0001 : 0.9,
      music: settings.music,
      sfx: settings.sfx
    });
    this.ui.setMuted(this.muted);
    if (!this.muted) this.audio.playSfx("ui_open");
    this.ui.toast(this.i18n.t(this.muted ? "toast_music_off" : "toast_music_on"));
    this.track("sound_toggle", { muted: this.muted });
  }

  setQuality(value) {
    this.quality = resolveQuality(value);
    if (this.renderer) this.renderer.setQuality(this.quality);
    if (this.ambient) this.ambient.setQuality(this.quality);
    this.applyQualityClass();
    this.track("quality", { value: value, resolved: this.quality });
  }

  applyQualityClass() {
    document.body.classList.toggle("is-low-quality", this.quality === "low");
  }

  setMotion(on) {
    this.motion = on !== false;
    if (this.renderer) this.renderer.setMotion(this.motion);
    if (this.ambient) this.ambient.setMotion(this.motion);
    if (this.tutorial) this.tutorial.setMotion(this.motion);
  }

  /* ================================ 输入 ================================ */

  bindInput() {
    const keyMap = {
      ArrowUp: "up", ArrowRight: "right", ArrowDown: "down", ArrowLeft: "left",
      KeyW: "up", KeyD: "right", KeyS: "down", KeyA: "left",
      w: "up", d: "right", s: "down", a: "left"
    };

    window.addEventListener("keydown", (e) => {
      const target = e.target;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (typing) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (this.ui.screen === "splash") {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.enterGarden();
        }
        return;
      }

      if (this.ui.screen === "menu") {
        if (e.key === "Enter") {
          e.preventDefault();
          this.startGame();
        }
        return;
      }

      if (this.ui.modalOpen || (this.tutorial && this.tutorial.open)) return;
      if (this.adPlaying) return;

      let dir = keyMap[e.key] || keyMap[e.code] || keyMap[String(e.key || "").toLowerCase()];
      if (!dir) return;
      e.preventDefault();
      if (e.repeat) return;
      this.doMove(dir);
    }, { passive: false });

    document.addEventListener("pointerdown", () => {
      if (!this._unlocked) {
        this._unlocked = true;
        this.audio.unlock();
      }
    }, { once: true });

    window.addEventListener("resize", () => {
      clearTimeout(this._resizeTimer);
      this._resizeTimer = setTimeout(() => {
        if (this.renderer) this.renderer.resize();
        if (this.ambient) this.ambient.resize();
      }, 140);
    });
  }

  bindDomainButton() {
    const btn = $("btn-domain-go");
    if (btn) btn.addEventListener("click", () => this.domain && this.domain.goNow());
  }

  bindLifecycle() {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (this.ui.screen === "game" && this.engine && !this.ui.modalOpen
          && !(this.tutorial && this.tutorial.open) && this.engine.status === "playing") {
          this.openPause();
        }
        this.audio.suspend();
      } else if (!this.paused) {
        this.audio.resume();
      }
    });
    window.addEventListener("pagehide", () => {
      if (this.save) this.save.save();
      this.audio && this.audio.suspend();
    });
    window.addEventListener("error", (e) => {
      if (!this._booted && e && e.error) console.error("[AURELIA]", e.error);
    });
  }

  /* ================================ 域名锁 ================================ */

  showDomainLock(host, delay) {
    const overlay = $("domain-overlay");
    if (!overlay) return;
    overlay.hidden = false;
    const hostLine = $("domain-host-line");
    if (hostLine) hostLine.textContent = this.i18n.t("domain_host", { host: host || "unknown" });
    const count = $("domain-count");
    if (count) count.textContent = String(Math.max(1, Math.ceil(delay / 1000)));
    const body = $("domain-body");
    if (body) body.textContent = this.i18n.t("domain_body", { n: Math.max(1, Math.ceil(delay / 1000)) });
    this.track("domain_locked", { host: host });
  }

  tickDomainLock(seconds) {
    const n = Math.max(0, Number(seconds) || 0);
    const count = $("domain-count");
    if (count) count.textContent = String(n);
    const body = $("domain-body");
    if (body) body.textContent = this.i18n.t("domain_body", { n });
  }

  /* ================================ 主循环 ================================ */

  startLoop() {
    if (this._raf) return;
    this._lastFrame = performance.now();
    const tick = (now) => {
      this._raf = requestAnimationFrame(tick);
      const dt = Math.min(64, Math.max(0, now - this._lastFrame));
      this._lastFrame = now;
      this.frame(dt);
    };
    this._raf = requestAnimationFrame(tick);
  }

  isFrozen() {
    if (this.paused || this.adPlaying) return true;
    if (this.ui.modalOpen) return true;
    if (this.tutorial && this.tutorial.open) return true;
    if (typeof document !== "undefined" && document.hidden) return true;
    return false;
  }

  renderOptions() {
    return {
      hint: this.hint,
      tutorial: this.tutorialOverlay,
      showHintArrow: !!this.hint
    };
  }

  frame(dt) {
    if (!this.engine || !this.renderer || this.ui.screen !== "game") return;
    const frozen = this.isFrozen();
    if (!frozen) this.engine.update(dt);
    this.renderer.render(this.engine.snapshotFrame(), dt, this.renderOptions());

    if (frozen || !this.engine.canAcceptInput() || !this.hintsEnabled()) {
      this.idleMs = 0;
      return;
    }
    if (this.hint || this.tutorialOverlay) return;
    const coachEl = this.ui.dom && this.ui.dom.coach;
    if (coachEl && !coachEl.hidden) return;
    this.idleMs += dt;
    if (this.idleMs >= GAME_CONFIG.board.hintAfterMs) {
      this.idleMs = -GAME_CONFIG.board.hintAfterMs;
      this.showHint(true);
    }
  }

  /* ================================ 跟踪 / 调试 ================================ */

  track(name, payload) {
    if (!this.sdk || typeof this.sdk.track !== "function") return;
    try {
      this.sdk.track(name, payload || {});
    } catch (e) {
      /* 埋点失败不影响游戏 */
    }
  }

  installAPI() {
    const app = this;
    window.AURELIA = {
      get app() { return app; },
      get screen() { return app.ui ? app.ui.screen : ""; },
      get level() { return app.level; },
      get state() { return app.engine ? app.engine.getState() : null; },
      get frame() { return app.engine ? app.engine.snapshotFrame() : null; },
      enter() { return app.enterGarden(); },
      start(size) { return app.startGame(size); },
      move(dir) {
        app.doMove(dir);
        return app.engine ? app.engine.getState() : null;
      },
      advance(ms) {
        if (app.engine) app.engine.advance(ms);
        if (app.engine && app.renderer) {
          app.renderer.render(app.engine.snapshotFrame(), 16, app.renderOptions());
        }
        return app.engine ? app.engine.getState() : null;
      },
      finish() {
        if (app.engine) app.engine.finishAnimation();
        return app.engine ? app.engine.getState() : null;
      },
      hint(auto) { return app.showHint(!!auto); },
      getHint() { return app.hint; },
      setGrid(rows, score) {
        if (app.engine) app.engine.setGrid(rows || [], Number(score) || 0);
        return app.engine ? app.engine.getState() : null;
      },
      openShare(from) { app.openShare(from); },
      openTutorial() { app.openTutorial("replay"); },
      pause() { app.openPause(); },
      settings() {
        app.openSettingsPanel();
        app.ui.openSettings({ from: "game" });
      },
      showResults(kind) {
        if (app.engine) {
          app.engine.resultShown = false;
          app.showResult(kind || "over");
        }
      },
      keepTending() { app.keepTending(); },
      home() { return app.goHome({ record: false }); },
      renderer() { return app.renderer; },
      snapshot(type) { return app.renderer ? app.renderer.snapshot(type || "image/png") : ""; },
      ui() { return app.ui; },
      save() { return app.save; },
      audio() { return app.audio; },
      share() { return app.share; }
    };
    window.__AURELIA_READY__ = true;
    window.__AURELIA_VERSION__ = GAME_CONFIG.version;
  }
}

function showFatal(err) {
  console.error("[AURELIA] fatal", err);
  const overlay = document.getElementById("fatal-overlay");
  if (overlay) overlay.hidden = false;
}

function boot() {
  const app = new AureliaApp();
  window.__AURELIA_APP__ = app;
  app.boot().catch(showFatal);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}

export { AureliaApp };
export default AureliaApp;
