/**
 * AURELIA · 界面控制器
 * ------------------------------------------------------------------
 * 负责所有 DOM / 屏幕 / 面板 / 弹层与加载仪式，不直接改游戏规则：
 *   · 启动：月亮表盘、藤蔓进度、提示轮播、进入按钮
 *   · 菜单：棋室卡片、最佳记录、昵称
 *   · 对局：HUD、花朵账本、目标藤蔓、连击绶带
 *   · 面板：玩法 / 设置 / 暂停 / 结算 / 分享 / 确认
 *   · 转场：花瓣幕布、Toast、教练气泡
 * 所有按钮只通过 onAction(type, payload) 通知 main.js，界面本身不推进棋局。
 */

import { paintBoard } from "../art/board.js";
import { tileAtlas } from "../art/tiles.js";
import { TIERS, tierForValue } from "../../config/game.config.js";
import { LEVELS } from "../../config/levels.js";
import { cleanName } from "../core/share.js";

const MODAL_IDS = [
  "modal-howto", "modal-settings", "modal-pause",
  "modal-results", "modal-tutorial", "modal-share", "modal-confirm"
];

const TIP_KEYS = ["splash_tip_1", "splash_tip_2", "splash_tip_3", "splash_tip_4"];

const PETAL_PATH = "M150 36c10 16 16 29 16 42a16 16 0 1 1-32 0c0-13 6-26 16-42Z";

function $(id) {
  return document.getElementById(id);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function nextFrame() {
  return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

function fmt(n, lang) {
  const v = Number(n) || 0;
  try {
    return v.toLocaleString(lang === "zh" ? "zh-CN" : "en-US");
  } catch (e) {
    return String(v);
  }
}

function pct(part, whole) {
  if (!whole) return 0;
  return Math.max(0, Math.min(1, Number(part) / Number(whole)));
}

export class GameUI {
  constructor({ i18n, save, audio, onAction } = {}) {
    this.i18n = i18n;
    this.save = save;
    this.audio = audio;
    this.onAction = typeof onAction === "function" ? onAction : () => {};
    this.screen = "splash";
    this.currentLevel = LEVELS[1];
    this.selectedSize = LEVELS[1].size;
    this.lastState = null;
    this.lastPause = null;
    this.modalOpen = null;
    this._modalClose = {};
    this._lastFocus = null;
    this._transitioning = false;
    this._tipTimer = 0;
    this._tipIndex = 0;
    this._booted = false;
    this._toastTimer = 0;
    this._comboTimer = 0;
    this._confirmResolve = null;
    this._settingsReturn = null;
    this._nameTimer = 0;
    this._built = false;
  }

  t(key, vars) {
    return this.i18n ? this.i18n.t(key, vars) : key;
  }

  lang() {
    return this.i18n && this.i18n.lang === "zh" ? "zh" : "en";
  }

  /* ------------------------------ 初始化 ------------------------------ */

  init() {
    if (this._built) return this;
    this._built = true;
    this.dom = {
      screens: {
        splash: $("screen-splash"),
        menu: $("screen-menu"),
        game: $("screen-game")
      },
      veil: $("screen-veil"),
      veilPetals: $("veil-petals"),
      modalRoot: $("modal-root"),
      modalScrim: $("modal-scrim"),
      toastRoot: $("toast-root"),
      live: $("a11y-live"),
      coach: $("coach-bubble"),
      boot: {
        dial: $("moon-dial"),
        petals: $("dial-petals"),
        ring: $("dial-progress"),
        pct: $("boot-pct"),
        step: $("boot-step"),
        fill: $("boot-fill"),
        gem: $("boot-gem"),
        tip: $("boot-tip"),
        enter: $("splash-enter")
      },
      menu: {
        greeting: $("menu-greeting"),
        best: $("menu-best"),
        bestTile: $("menu-best-tile"),
        name: $("menu-name"),
        nameMsg: $("menu-name-msg"),
        chambers: $("chamber-list"),
        chamberTip: $("chamber-tip"),
        play: $("btn-play")
      },
      hud: {
        score: $("hud-score"),
        best: $("hud-best"),
        goal: $("hud-goal"),
        goalPct: $("hud-goal-pct"),
        moves: $("hud-moves"),
        merges: $("hud-merges")
      },
      ledger: {
        score: $("ledger-score"),
        best: $("ledger-best"),
        ring: $("goal-ring"),
        ringArc: $("goal-ring-arc"),
        ringPct: $("goal-ring-pct"),
        ringTarget: $("goal-ring-target"),
        bloomName: $("ledger-bloom-name"),
        bloomRow: $("bloom-row"),
        bloomGoal: $("ledger-bloom-goal"),
        next: $("ledger-next"),
        vineFill: $("goal-vine-fill"),
        vineBloom: $("goal-vine-bloom"),
        echoLeft: $("ledger-echo-left"),
        echoCount: $("ledger-echo-count"),
        undoBtn: $("ledger-undo"),
        hintBtn: $("ledger-hint"),
        hintState: $("ledger-hint-state"),
        hintDot: $("ledger-hint-dot"),
        moves: $("ledger-moves"),
        merges: $("ledger-merges"),
        undoBadge: $("undo-badge"),
        undoLabel: $("undo-label"),
        undoBtn2: $("btn-undo"),
        hintBtn2: $("btn-hint")
      },
      game: {
        kicker: $("game-chamber-kicker"),
        name: $("game-chamber-name"),
        combo: $("combo-banner")
      }
    };

    this._injectPanelCorners();
    this._buildVeilPetals();
    this._buildDialPetals();
    this._buildChambers();
    this._bindStatic();
    this._bindModal();
    this._bindSettings();
    this._bindCoach();
    this._bindKeyboard();
    this._bindSoundFeedback();

    this.i18n.apply(document);
    this.refreshMenu();
    this._syncSoundButton();
    this._startTips();
    return this;
  }

  _injectPanelCorners() {
    document.querySelectorAll(".panel").forEach((panel) => {
      if (panel.querySelector(".panel__corners")) return;
      const wrap = document.createElement("div");
      wrap.className = "panel__corners";
      wrap.setAttribute("aria-hidden", "true");
      wrap.innerHTML = "<i></i><i></i><i></i><i></i>";
      panel.appendChild(wrap);
    });
  }

  _buildVeilPetals() {
    const host = this.dom.veilPetals;
    if (!host || host.childElementCount) return;
    for (let i = 0; i < 7; i++) {
      const petal = document.createElement("i");
      petal.style.setProperty("--r", (i / 7) * 360 + "deg");
      petal.style.setProperty("--d", i * 36 + "ms");
      host.appendChild(petal);
    }
  }

  _buildDialPetals() {
    const host = this.dom.boot.petals;
    if (!host) return;
    host.innerHTML = "";
    for (let i = 0; i < 12; i++) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", PETAL_PATH);
      path.setAttribute("transform", "rotate(" + i * 30 + " 150 150)");
      path.setAttribute("fill", "rgba(232,196,118,.14)");
      path.setAttribute("stroke", "rgba(255,230,166,.18)");
      path.setAttribute("stroke-width", ".6");
      host.appendChild(path);
    }
  }

  _buildChambers() {
    const host = this.dom.menu.chambers;
    if (!host) return;
    host.innerHTML = "";
    this._chamberCards = new Map();
    LEVELS.forEach((level) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chamber-card";
      btn.setAttribute("data-size", String(level.size));
      btn.innerHTML =
        '<span class="chamber-card__thumb"><canvas width="116" height="116"></canvas></span>' +
        '<span class="chamber-card__body">' +
        '<span class="chamber-card__name"><span data-role="name"></span><span class="chamber-card__tag" data-role="tag"></span></span>' +
        '<span class="chamber-card__sub" data-role="sub"></span>' +
        '<span class="chamber-card__best" data-role="best"></span>' +
        "</span>" +
        '<span class="chamber-card__meta">' +
        '<span class="chamber-card__target"><span data-role="target"></span><small data-role="goal"></small></span>' +
        '<span class="chamber-card__best" data-role="score"></span>' +
        "</span>" +
        '<span class="chamber-card__check"><svg><use href="#i-check"/></svg></span>';
      btn.addEventListener("click", () => {
        this.selectChamber(level.size);
        this.audio.playSfx("select");
      });
      host.appendChild(btn);
      this._chamberCards.set(level.size, btn);
      this._paintChamberThumb(btn.querySelector("canvas"), level);
    });
  }

  _paintChamberThumb(canvas, level) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    ctx.clearRect(0, 0, W, W);
    let painted;
    try {
      painted = paintBoard(level.size, W);
    } catch (e) {
      painted = null;
    }
    if (!painted) return;
    ctx.drawImage(painted.canvas, 0, 0, W, W);
    const layout = painted.layout;
    const values = [
      [2, 0, 0, 4],
      [0, level.size >= 4 ? level.target / 8 : 8, 0, 0],
      [level.size >= 5 ? 16 : 0, 0, level.target, 0],
      [0, 0, 0, level.size >= 6 ? 2048 : 8]
    ];
    ctx.save();
    ctx.globalAlpha = 0.9;
    const size = Math.max(8, layout.tileDraw * 0.82);
    for (let r = 0; r < Math.min(level.size, 4); r++) {
      for (let c = 0; c < Math.min(level.size, 4); c++) {
        const v = values[r] && values[r][c];
        if (!v) continue;
        const p = layout.cellCenter(r, c);
        try {
          tileAtlas.draw(ctx, v, p.x, p.y, size, {});
        } catch (e) { /* thumbnails are decorative only */ }
      }
    }
    ctx.restore();
  }

  /* ------------------------------ 启动仪式 ------------------------------ */

  _startTips() {
    if (this._tipTimer) return;
    this._tipTimer = setInterval(() => {
      if (this._booted && this.screen !== "splash") return;
      this._tipIndex = (this._tipIndex + 1) % TIP_KEYS.length;
      const el = this.dom.boot.tip;
      if (!el) return;
      el.style.opacity = "0";
      setTimeout(() => {
        el.textContent = this.t(TIP_KEYS[this._tipIndex]);
        el.style.opacity = "1";
      }, 240);
    }, 3800);
  }

  setBoot(progress, stepText) {
    const b = this.dom.boot;
    if (!b) return;
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    if (b.dial) b.dial.style.setProperty("--progress", p.toFixed(3));
    if (b.pct) b.pct.textContent = String(Math.round(p * 100));
    if (b.ring) b.ring.setAttribute("stroke-dashoffset", String((666 * (1 - p)).toFixed(1)));
    if (b.fill) b.fill.style.width = (p * 100).toFixed(1) + "%";
    if (b.gem) b.gem.style.left = (p * 100).toFixed(1) + "%";
    if (stepText && b.step) b.step.textContent = stepText;
    if (b.petals) {
      const petals = b.petals.querySelectorAll("path");
      petals.forEach((path, i) => {
        const lit = p >= (i + 1) / petals.length - 0.001;
        path.setAttribute("fill", lit ? "rgba(255,230,166,.78)" : "rgba(232,196,118,.14)");
        path.setAttribute("stroke", lit ? "rgba(255,248,214,.7)" : "rgba(255,230,166,.18)");
        path.style.filter = lit ? "drop-shadow(0 0 6px rgba(255,230,166,.55))" : "none";
      });
    }
    if (b.tip && !b.tip.textContent) b.tip.textContent = this.t(TIP_KEYS[0]);
  }

  bootComplete() {
    if (!this.dom.boot) return;
    this._booted = true;
    this.setBoot(1, this.t("splash_ready"));
    const splash = this.dom.screens.splash;
    if (splash) splash.classList.add("is-booted");
    if (this.dom.boot.enter) this.dom.boot.enter.hidden = false;
    if (this.audio) this.audio.playSfx("boot", { volume: 0.5 });
  }

  /* ------------------------------ 屏幕 ------------------------------ */

  async setScreen(name, { veil = true } = {}) {
    if (!this.dom.screens[name] || this.screen === name) return;
    const target = this.dom.screens[name];
    const old = this.dom.screens[this.screen];
    const doSwap = () => {
      if (old) {
        old.classList.remove("is-active");
        old.classList.add("is-leaving");
        setTimeout(() => old.classList.remove("is-leaving"), 760);
      }
      target.classList.add("is-active");
      this.screen = name;
      this.hideCoach();
      if (name === "menu") this.refreshMenu();
      try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    };
    if (!veil || this._transitioning) {
      doSwap();
      return;
    }
    this._transitioning = true;
    await this._veilCover();
    doSwap();
    await nextFrame();
    await sleep(90);
    await this._veilReveal();
    this._transitioning = false;
  }

  async _veilCover() {
    const veil = this.dom.veil;
    if (!veil) return;
    veil.classList.add("is-active");
    veil.classList.add("is-covering");
    veil.classList.remove("is-revealing");
    void veil.offsetWidth;
    await sleep(680);
  }

  async _veilReveal() {
    const veil = this.dom.veil;
    if (!veil) return;
    veil.classList.remove("is-covering");
    veil.classList.add("is-revealing");
    await sleep(620);
    veil.classList.remove("is-active", "is-revealing");
  }

  /* ------------------------------ 菜单 ------------------------------ */

  refreshMenu() {
    if (!this.dom || !this.dom.menu) return;
    const s = this.save ? this.save.state : null;
    let best = 0;
    let tile = 0;
    LEVELS.forEach((level) => {
      if (!this.save) return;
      best = Math.max(best, this.save.bestFor(level.size));
      tile = Math.max(tile, this.save.bestTileFor(level.size));
    });
    const m = this.dom.menu;
    if (m.best) m.best.textContent = fmt(best, this.lang());
    if (m.bestTile) {
      m.bestTile.textContent = tile
        ? this.t("tier_" + tierForValue(tile).value)
        : this.t("tier_never");
    }
    if (m.greeting) {
      const name = s && s.name ? s.name : "";
      m.greeting.textContent = name
        ? this.t("menu_greeting", { name })
        : this.t("menu_greeting_guest");
    }
    if (m.name && document.activeElement !== m.name) {
      m.name.value = (s && s.name) || "";
    }
    this._refreshChamberCards();
    this.selectChamber(this.selectedSize, { notify: false });
  }

  _refreshChamberCards() {
    if (!this._chamberCards) return;
    this._chamberCards.forEach((card, size) => {
      const level = LEVELS.find((l) => l.size === size);
      const set = (role, text) => {
        const el = card.querySelector('[data-role="' + role + '"]');
        if (el) el.textContent = text;
      };
      set("name", this.t(level.nameKey));
      set("tag", this.t(level.tagKey));
      set("sub", this.t(level.subKey));
      set("target", fmt(level.target, this.lang()));
      set("goal", this.t("chamber_goal"));
      set("best", this.save ? this.t("chamber_best") + " · " + fmt(this.save.bestFor(size), this.lang()) : "");
      const scoreEl = card.querySelector('[data-role="score"]');
      if (scoreEl) {
        const chamberBest = this.save ? this.save.bestFor(size) : 0;
        scoreEl.innerHTML = "";
        const b = document.createElement("b");
        b.textContent = fmt(chamberBest, this.lang());
        scoreEl.appendChild(b);
      }
    });
  }

  selectChamber(size, { notify = true } = {}) {
    const level = LEVELS.find((l) => l.size === Number(size)) || LEVELS[1];
    this.selectedSize = level.size;
    if (this._chamberCards) {
      this._chamberCards.forEach((card, s) => card.classList.toggle("is-selected", s === level.size));
    }
    const tip = this.dom.menu.chamberTip;
    if (tip) {
      const p = tip.querySelector("p");
      if (p) p.textContent = this.t(level.tipKey);
    }
    if (notify) this.onAction("selectLevel", { size: level.size, level });
  }

  setLevel(level) {
    this.currentLevel = level;
    const g = this.dom.game;
    if (g.kicker) g.kicker.textContent = this.t(level.nameKey).toUpperCase();
    if (g.name) g.name.textContent = this.t(level.nameKey);
    if (this.dom.ledger.ringTarget) this.dom.ledger.ringTarget.textContent = fmt(level.target, this.lang());
    if (this.dom.hud.goal) this.dom.hud.goal.textContent = fmt(level.target, this.lang());
    if (this.dom.ledger.hintBtn) {
      const on = !this.save || this.save.state.settings.hints !== false;
      this.setHints(on, { persist: false, notify: false });
    }
  }

  /* ------------------------------ 对局信息 ------------------------------ */

  update(state, ctx = {}) {
    if (!state || !this.dom) return;
    this.lastState = state;
    const level = ctx.level || this.currentLevel;
    const best = ctx.best != null ? ctx.best : (this.save ? this.save.bestFor(level.size) : 0);
    const highest = Number(state.highest) || 0;
    const target = Number(state.target || level.target);
    const gp = pct(highest, target);
    const tier = tierForValue(highest || 2);
    const reached = highest >= target;

    const h = this.dom.hud;
    if (h.score) h.score.textContent = fmt(state.score, this.lang());
    if (h.best) h.best.textContent = fmt(best, this.lang());
    if (h.goal) h.goal.textContent = fmt(target, this.lang());
    if (h.goalPct) h.goalPct.textContent = Math.round(gp * 100) + "%";
    if (h.moves) h.moves.textContent = fmt(state.moves, this.lang());
    if (h.merges) h.merges.textContent = fmt(state.mergeCount, this.lang());

    const l = this.dom.ledger;
    if (l.score) l.score.textContent = fmt(state.score, this.lang());
    if (l.best) l.best.textContent = fmt(best, this.lang());
    if (l.ring) l.ring.style.setProperty("--p", gp.toFixed(3));
    if (l.ringArc) l.ringArc.setAttribute("stroke-dashoffset", String((314 * (1 - gp)).toFixed(1)));
    if (l.ringPct) l.ringPct.textContent = Math.round(gp * 100) + "%";
    if (l.ringTarget) l.ringTarget.textContent = fmt(target, this.lang());
    if (l.bloomName) l.bloomName.textContent = this.t("tier_" + tier.value);
    if (l.moves) l.moves.textContent = fmt(state.moves, this.lang());
    if (l.merges) l.merges.textContent = fmt(state.mergeCount, this.lang());

    if (l.bloomRow) {
      const maxTier = TIERS.find((t) => t.value >= target) || TIERS[TIERS.length - 1];
      if (l.bloomRow.childElementCount === 0) {
        TIERS.forEach((t) => {
          if (t.value > maxTier.value) return;
          const dot = document.createElement("span");
          dot.className = "bloom-dot";
          dot.title = this.t("tier_" + t.value);
          dot.style.setProperty("--dot-glow", t.glow);
          l.bloomRow.appendChild(dot);
        });
      }
      Array.from(l.bloomRow.children).forEach((dot, i) => {
        const value = TIERS[i] ? TIERS[i].value : 0;
        dot.classList.toggle("is-lit", highest >= value);
        dot.classList.toggle("is-current", tier.value === value);
        dot.style.background = highest >= value
          ? "linear-gradient(135deg, #fffbe1, " + (TIERS[i] ? TIERS[i].gem : "#e8c476") + " 55%, " + (TIERS[i] ? TIERS[i].rim : "#8d6727") + ")"
          : "";
      });
    }
    if (l.bloomGoal) {
      l.bloomGoal.textContent = reached
        ? this.t("game_goal_reached")
        : this.t("game_goal_remaining", { value: fmt(target, this.lang()) });
    }
    if (l.next) {
      const nextTier = TIERS.find((t) => t.value > highest) || null;
      l.next.textContent = reached
        ? this.t("game_goal_reached")
        : nextTier
          ? this.t("game_ledger_next") + " · " + fmt(nextTier.value, this.lang())
          : this.t("game_ledger_next");
    }
    if (l.vineFill) l.vineFill.style.width = (Math.log(Math.max(2, highest)) / Math.log(Math.max(4, target)) * 100).toFixed(1) + "%";
    if (l.vineBloom) l.vineBloom.style.left = (Math.log(Math.max(2, highest)) / Math.log(Math.max(4, target)) * 100).toFixed(1) + "%";

    this.setUndo(state.undoLeft, state.canUndo);
    this._syncCombo(state);
  }

  setUndo(left, canUndo) {
    const n = Math.max(0, Number(left) || 0);
    const l = this.dom.ledger;
    const text = n > 0
      ? this.t("game_ledger_echo_left", { n })
      : this.t("game_ledger_echo_empty");
    const shortText = n > 0 ? this.t("hud_undo_left", { n }) : this.t("game_ledger_echo_empty");
    if (l.echoLeft) l.echoLeft.textContent = text;
    if (l.echoCount) l.echoCount.textContent = String(n);
    if (l.undoBadge) l.undoBadge.textContent = String(n);
    if (l.undoLabel) l.undoLabel.textContent = shortText;
    const disabled = n <= 0 || !canUndo;
    if (l.undoBtn) l.undoBtn.disabled = disabled;
    if (l.undoBtn2) l.undoBtn2.disabled = disabled;
  }

  setHints(on, { persist = true, notify = true } = {}) {
    const enabled = !!on;
    const l = this.dom.ledger;
    if (l.hintState) {
      l.hintState.textContent = enabled
        ? this.t("game_ledger_hint_on")
        : this.t("game_ledger_hint_off");
    }
    if (l.hintDot) l.hintDot.classList.toggle("is-off", !enabled);
    const toggle = $("set-hints");
    if (toggle) {
      toggle.setAttribute("aria-checked", enabled ? "true" : "false");
      toggle.classList.toggle("is-on", enabled);
    }
    if (persist && this.save) this.save.setSettings({ hints: enabled });
    if (notify) this.onAction("hintsChanged", { on: enabled });
  }

  setHintBusy() {
    const l = this.dom.ledger;
    if (l.hintState) l.hintState.textContent = this.t("common_loading");
    setTimeout(() => {
      if (!this.lastState) return;
      const on = this.save ? this.save.state.settings.hints !== false : true;
      this.setHints(on, { persist: false, notify: false });
    }, 1500);
  }

  _syncCombo(state) {
    const banner = this.dom.game.combo;
    if (!banner) return;
    if (!state || !state.mergeCount) {
      banner.classList.remove("is-show");
      return;
    }
    const n = Number(state.combo) || 0;
    if (n >= 2) {
      banner.textContent = this.t("hud_combo", { n });
      banner.classList.add("is-show");
      clearTimeout(this._comboTimer);
      this._comboTimer = setTimeout(() => banner.classList.remove("is-show"), 1300);
    }
  }

  combo(n) {
    const banner = this.dom.game.combo;
    if (!banner || !n) return;
    const key = n >= 4 ? "toast_combo_big" : n >= 3 ? "toast_combo_mid" : "toast_combo_small";
    banner.textContent = this.t("hud_combo", { n: n }) + " · " + this.t(key);
    banner.classList.add("is-show");
    clearTimeout(this._comboTimer);
    this._comboTimer = setTimeout(() => banner.classList.remove("is-show"), 1400);
  }

  showCoach(titleKey, bodyKey, vars) {
    const c = this.dom.coach;
    if (!c) return;
    $("coach-title").textContent = this.t(titleKey);
    $("coach-body").textContent = this.t(bodyKey, vars);
    c.hidden = false;
  }

  hideCoach() {
    if (this.dom && this.dom.coach) this.dom.coach.hidden = true;
  }

  /* ------------------------------ 弹层 ------------------------------ */

  openModal(id, { onClose = null } = {}) {
    if (!MODAL_IDS.includes(id) || !this.dom.modalRoot) return;
    this._lastFocus = document.activeElement;
    MODAL_IDS.forEach((mid) => {
      const el = $(mid);
      if (el) el.hidden = mid !== id;
    });
    this.dom.modalRoot.hidden = false;
    this.modalOpen = id;
    this._modalClose[id] = onClose;
    document.body.classList.add("has-modal");
    this.hideCoach();
    setTimeout(() => {
      const modal = $(id);
      if (!modal) return;
      const focusables = modal.querySelectorAll("button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
      const target = focusables[0];
      if (target) target.focus({ preventScroll: true });
    }, 60);
  }

  closeModal({ silent = false } = {}) {
    if (!this.modalOpen) return;
    const id = this.modalOpen;
    const cb = this._modalClose[id];
    this.modalOpen = null;
    this._modalClose[id] = null;
    MODAL_IDS.forEach((mid) => {
      const el = $(mid);
      if (el) el.hidden = true;
    });
    if (this.dom.modalRoot) this.dom.modalRoot.hidden = true;
    document.body.classList.remove("has-modal");
    if (this._lastFocus && this._lastFocus.focus) {
      try { this._lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    this._lastFocus = null;
    if (!silent && typeof cb === "function") cb();
  }

  openHowto({ from } = {}) {
    this.audio.playSfx("ui_open");
    this.openModal("modal-howto", {
      onClose: () => {
        if (from === "pause") this.openPause(this.lastPause);
        else if (from === "game") this.onAction("modalClosed", { id: "howto" });
      }
    });
  }

  openSettings({ from } = {}) {
    this.audio.playSfx("ui_open");
    this._syncSettings();
    this.openModal("modal-settings", {
      onClose: () => {
        this.onAction("settingsClosed", { from });
        if (from === "pause") this.openPause(this.lastPause);
      }
    });
  }

  openPause(state, { onClose = null } = {}) {
    this.lastPause = state || this.lastState;
    const sc = $("pause-score");
    if (sc) sc.textContent = fmt((state && state.score) || 0, this.lang());
    const ch = $("pause-chamber");
    if (ch) {
      const lv = this.currentLevel;
      ch.textContent = this.t(lv.nameKey) + " · " + lv.size + " × " + lv.size;
    }
    this.audio.playSfx("pause");
    this.openModal("modal-pause", { onClose });
  }

  openResults(summary, { onClose = null, silent = false } = {}) {
    const s = summary || {};
    const won = !!s.won;
    const chamber = this.t(this.currentLevel.nameKey);
    const tileName = this.t("tier_" + tierForValue(s.highestValue || 2).value);
    const kicker = $("results-kicker");
    const title = $("results-title");
    const sub = $("results-sub");
    const body = $("results-body");
    if (kicker) kicker.textContent = this.t("results_kicker");
    if (title) title.textContent = won ? this.t("result_win_title") : this.t("result_over_title");
    if (sub) sub.textContent = won
      ? this.t("result_win_sub", { tile: tileName, chamber })
      : this.t("result_over_sub", { chamber });
    if (body) body.textContent = won ? this.t("result_win_body") : this.t("result_over_body");
    const setText = (id, text) => {
      const el = $(id);
      if (el) el.textContent = text;
    };
    setText("result-score", fmt(s.score, this.lang()));
    setText("result-best", fmt(s.best, this.lang()));
    setText("result-highest", tileName);
    setText("result-moves", fmt(s.moves, this.lang()));
    setText("result-goal", fmt(s.target || this.currentLevel.target, this.lang()));
    const nb = $("result-new-best");
    if (nb) nb.hidden = !s.newBest;
    const note = $("results-goal-note");
    if (note) {
      const target = s.target || this.currentLevel.target;
      note.textContent = won
        ? this.t("result_goal_met")
        : this.t("result_goal_close", { value: fmt(target, this.lang()) });
    }
    const primary = $("result-primary");
    if (primary) {
      primary.hidden = !won;
      primary.textContent = this.t("result_keep");
      primary.dataset.resultAction = "keep";
    }
    const undo = $("result-undo");
    if (undo) undo.hidden = !(s.undoLeft > 0);
    const hint = $("results-hint");
    if (hint) hint.hidden = !won;
    this.drawResultBloom($("result-bloom-canvas"), s.highestValue || 2, won);
    if (!silent) this.audio.playSfx(won ? "win" : "lose");
    this.openModal("modal-results", { onClose });
  }

  drawResultBloom(canvas, value, won) {
    if (!canvas) return;
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext("2d");
    const tier = tierForValue(value);
    ctx.clearRect(0, 0, W, H);
    const halo = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.5);
    halo.addColorStop(0, won ? "rgba(255,240,180,.3)" : "rgba(150,180,170,.16)");
    halo.addColorStop(0.55, "rgba(120,200,170,.08)");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    /* 月桂花环 */
    ctx.save();
    ctx.translate(W / 2, H / 2);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = W * (0.39 + (i % 2) * 0.025);
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 ? "rgba(232,196,118,.34)" : "rgba(120,210,175,.22)";
      ctx.beginPath();
      ctx.ellipse(r, 0, W * 0.045, W * 0.014, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    try {
      tileAtlas.draw(ctx, value, W / 2, H / 2, W * 0.7, { scale: 1 });
    } catch (e) { /* ignore */ }
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const rim = ctx.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.5);
    rim.addColorStop(0, "rgba(0,0,0,0)");
    rim.addColorStop(0.8, tier.glow);
    rim.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  confirm({ title, body, okLabel, returnTo = null } = {}) {
    const tEl = $("confirm-title");
    const bEl = $("confirm-body");
    const ok = $("confirm-ok");
    if (tEl) tEl.textContent = title || this.t("settings_reset");
    if (bEl) bEl.textContent = body || this.t("settings_reset_confirm");
    if (ok) ok.textContent = okLabel || this.t("settings_reset_btn");
    this.openModal("modal-confirm");
    return new Promise((resolve) => {
      this._confirmResolve = (value) => {
        this._confirmResolve = null;
        this.closeModal({ silent: true });
        if (!value && returnTo === "pause") this.openPause(this.lastPause);
        resolve(value);
      };
      const okBtn = $("confirm-ok");
      const cancelBtn = $("confirm-cancel");
      if (okBtn) okBtn.onclick = () => this._resolveConfirm(true);
      if (cancelBtn) cancelBtn.onclick = () => this._resolveConfirm(false);
    });
  }

  _resolveConfirm(value) {
    if (this._confirmResolve) this._confirmResolve(value);
  }

  /* ------------------------------ 设置 ------------------------------ */

  _syncSettings() {
    if (!this.save) return;
    const s = this.save.state.settings;
    const music = $("set-music");
    const sfx = $("set-sfx");
    if (music) music.value = String(Math.round((s.music != null ? s.music : 0.55) * 100));
    if (sfx) sfx.value = String(Math.round((s.sfx != null ? s.sfx : 0.8) * 100));
    this._setOutput("set-music-out", music ? music.value : 55);
    this._setOutput("set-sfx-out", sfx ? sfx.value : 80);
    const quality = s.quality || "auto";
    document.querySelectorAll("#set-quality [data-quality]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-quality") === quality);
    });
    const motion = $("set-motion");
    if (motion) {
      motion.setAttribute("aria-checked", s.motion === false ? "false" : "true");
      motion.classList.toggle("is-on", s.motion !== false);
    }
    const hints = $("set-hints");
    if (hints) {
      hints.setAttribute("aria-checked", s.hints === false ? "false" : "true");
      hints.classList.toggle("is-on", s.hints !== false);
    }
  }

  _setOutput(id, value) {
    const el = $(id);
    if (el) el.textContent = String(value);
  }

  _bindSettings() {
    const music = $("set-music");
    if (music) {
      music.addEventListener("input", () => {
        const v = Number(music.value) / 100;
        this._setOutput("set-music-out", music.value);
        if (this.save) this.save.setSettings({ music: v });
        if (this.audio) this.audio.setVolumes({ music: v });
        this.onAction("settingsChanged", { music: v });
      });
    }
    const sfx = $("set-sfx");
    if (sfx) {
      sfx.addEventListener("input", () => {
        const v = Number(sfx.value) / 100;
        this._setOutput("set-sfx-out", sfx.value);
        if (this.save) this.save.setSettings({ sfx: v });
        if (this.audio) this.audio.setVolumes({ sfx: v });
        this.onAction("settingsChanged", { sfx: v });
      });
    }
    document.querySelectorAll("#set-quality [data-quality]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-quality");
        document.querySelectorAll("#set-quality [data-quality]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
        if (this.save) this.save.setSettings({ quality: q });
        this.onAction("qualityChanged", { quality: q });
      });
    });
    const motion = $("set-motion");
    if (motion) {
      motion.addEventListener("click", () => {
        const on = motion.getAttribute("aria-checked") !== "true";
        motion.setAttribute("aria-checked", on ? "true" : "false");
        motion.classList.toggle("is-on", on);
        if (this.save) this.save.setSettings({ motion: on });
        this.onAction("motionChanged", { on });
      });
    }
    const hints = $("set-hints");
    if (hints) {
      hints.addEventListener("click", () => {
        const on = hints.getAttribute("aria-checked") !== "true";
        this.setHints(on);
      });
    }
    const replay = $("btn-replay-tutorial");
    if (replay) {
      replay.addEventListener("click", () => {
        this.closeModal();
        this.onAction("replayTutorial");
      });
    }
    const reset = $("btn-reset-records");
    if (reset) {
      reset.addEventListener("click", async () => {
        const ok = await this.confirm({
          title: this.t("settings_reset"),
          body: this.t("settings_reset_confirm"),
          okLabel: this.t("settings_reset_btn"),
          returnTo: "settings"
        });
        if (!ok) {
          this.openSettings({ from: this._settingsReturn });
          return;
        }
        if (this.save) this.save.reset();
        this.onAction("recordsReset");
        this.refreshMenu();
        this.toast(this.t("settings_reset_done"));
        this.openSettings({ from: this._settingsReturn });
      });
    }
  }

  /* ------------------------------ 静态按钮 ------------------------------ */

  _bindStatic() {
    const on = (id, fn) => {
      const el = $(id);
      if (el) el.addEventListener("click", fn);
    };
    const act = (type, detail) => () => this.onAction(type, detail);

    on("btn-enter-garden", act("enterGarden"));
    on("btn-play", act("startGame"));
    on("btn-howto", () => this.openHowto({ from: "menu" }));
    on("btn-menu-howto2", () => this.openHowto({ from: "menu" }));
    on("btn-menu-settings", () => this.openSettings({ from: "menu" }));
    on("btn-menu-settings2", () => this.openSettings({ from: "menu" }));
    on("btn-menu-share", act("shareMenu"));
    on("btn-menu-share2", act("shareMenu"));
    on("btn-menu-sound", act("toggleSound"));
    on("btn-game-sound", act("toggleSound"));
    on("btn-game-menu", act("home"));
    on("btn-game-settings", () => this.openSettings({ from: "game" }));
    on("btn-pause", act("pause"));
    on("btn-resume", act("resume"));
    on("btn-pause-new", act("newGameFromPause"));
    on("btn-pause-home", act("homeFromPause"));
    on("btn-pause-howto", () => this.openHowto({ from: "pause" }));
    on("btn-pause-settings", () => this.openSettings({ from: "pause" }));
    on("btn-game-howto", () => this.openHowto({ from: "game" }));
    on("btn-game-share", act("shareGame"));
    on("btn-undo", act("undo"));
    on("ledger-undo", act("undo"));
    on("btn-hint", act("hint"));
    on("ledger-hint", act("hint"));
    on("result-primary", () => {
      const action = $("result-primary").dataset.resultAction === "keep" ? "keepTending" : "newGameFromResults";
      this.onAction(action);
    });
    on("result-share", act("shareGame"));
    on("result-undo", act("undoFromResults"));
    on("result-new", act("newGameFromResults"));
    on("result-home", act("homeFromResults"));
    on("btn-share-copy", act("shareCopy"));
    on("btn-share-download", act("shareDownload"));
    on("btn-share-native", act("shareNative"));

    document.querySelectorAll("[data-dir]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.onAction("move", { dir: btn.getAttribute("data-dir") });
      });
    });

    const board = $("game-canvas");
    if (board) {
      board.addEventListener("pointerdown", (e) => {
        this._pointer = { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now() };
      });
      board.addEventListener("pointerup", (e) => {
        const p = this._pointer;
        this._pointer = null;
        if (!p) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        const dt = performance.now() - p.t;
        if (dt > 900) return;
        if (Math.abs(dx) < 22 && Math.abs(dy) < 22) {
          this.onAction("boardTap");
          return;
        }
        const dir = Math.abs(dx) > Math.abs(dy)
          ? (dx > 0 ? "right" : "left")
          : (dy > 0 ? "down" : "up");
        this.onAction("move", { dir });
      });
      board.addEventListener("pointercancel", () => { this._pointer = null; });
    }

    const name = $("menu-name");
    if (name) {
      const commit = () => {
        const raw = name.value;
        if (!/^[\p{L}\p{N} .'_·-]*$/u.test(raw)) {
          this._nameMsg(this.t("field_name_error"), true);
          return;
        }
        const cleaned = cleanName(raw);
        name.value = cleaned;
        if (this.save) this.save.setName(cleaned);
        this.onAction("playerName", { name: cleaned });
        this._nameMsg(cleaned ? this.t("field_name_saved") : "", false);
        this.refreshMenu();
      };
      name.addEventListener("change", commit);
      name.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
          name.blur();
        }
      });
      name.addEventListener("input", () => {
        clearTimeout(this._nameTimer);
        this._nameMsg("", false);
        this._nameTimer = setTimeout(commit, 700);
      });
    }
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => this.closeModal());
    });
  }

  _nameMsg(text, error) {
    const el = this.dom.menu.nameMsg;
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("is-error", !!error);
  }

  _bindModal() {
    const scrim = this.dom.modalScrim;
    if (scrim) {
      scrim.addEventListener("click", () => {
        if (this.modalOpen === "modal-confirm") this._resolveConfirm(false);
        else if (this.modalOpen !== "modal-results") this.closeModal();
      });
    }
  }

  _bindCoach() {
    const next = $("coach-next");
    if (next) {
      next.addEventListener("click", () => {
        this.hideCoach();
        this.onAction("coachDone");
      });
    }
    const skip = $("coach-skip");
    if (skip) {
      skip.addEventListener("click", () => {
        this.hideCoach();
        this.onAction("coachSkip");
      });
    }
  }

  _bindKeyboard() {
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (this.modalOpen) {
          e.preventDefault();
          if (this.modalOpen === "modal-confirm") this._resolveConfirm(false);
          else if (this.modalOpen === "modal-tutorial") this.onAction("tutorialEscape");
          else if (this.modalOpen !== "modal-results") this.closeModal();
        }
        return;
      }
      if (e.key === "Tab" && this.modalOpen) {
        const modal = $(this.modalOpen);
        if (!modal) return;
        const items = Array.from(modal.querySelectorAll("button:not([disabled]), [href], input, [tabindex]:not([tabindex='-1'])"))
          .filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }

  _bindSoundFeedback() {
    if (!this.audio) return;
    document.addEventListener("pointerover", (e) => {
      const btn = e.target.closest && e.target.closest("button");
      if (!btn || btn.disabled) return;
      if (btn !== this._lastHover) {
        this._lastHover = btn;
        this.audio.playSfx("ui_hover");
      }
    });
    document.addEventListener("pointerout", (e) => {
      if (e.target === this._lastHover) this._lastHover = null;
    });
    document.addEventListener("click", (e) => {
      const btn = e.target.closest && e.target.closest("button");
      if (!btn || btn.disabled) return;
      if (btn.classList.contains("platform-btn")) return;
      this.audio.playSfx("ui_click");
    });
  }

  /* ------------------------------ 声音状态 ------------------------------ */

  setMuted(muted) {
    this._muted = !!muted;
    this._syncSoundButton();
  }

  _syncSoundButton() {
    const muted = this._muted != null
      ? this._muted
      : !(this.save && this.save.state.settings.sfx > 0);
    document.body.classList.toggle("is-muted", muted);
    ["btn-menu-sound", "btn-game-sound"].forEach((id) => {
      const el = $(id);
      if (el) el.setAttribute("aria-label", muted ? this.t("aria_sound_off") : this.t("aria_sound_on"));
    });
  }

  /* ------------------------------ Toast / 对讲 ------------------------------ */

  toast(text, ms = 2800) {
    if (!text || !this.dom.toastRoot) return;
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = text;
    this.dom.toastRoot.appendChild(node);
    while (this.dom.toastRoot.childElementCount > 3) {
      this.dom.toastRoot.firstElementChild.remove();
    }
    setTimeout(() => {
      node.classList.add("is-out");
      setTimeout(() => node.remove(), 420);
    }, ms);
    if (this.dom.live) this.dom.live.textContent = text;
  }

  announce(text) {
    if (this.dom.live) this.dom.live.textContent = text || "";
  }

  /* ------------------------------ 通用 ------------------------------ */

  format(n) {
    return fmt(n, this.lang());
  }

  getHintLevel() {
    return this.selectedSize;
  }

  refreshI18n() {
    this.i18n.apply(document);
    this._refreshChamberCards();
    this.refreshMenu();
    if (this.currentLevel) this.setLevel(this.currentLevel);
    if (this.lastState) this.update(this.lastState);
    this.setMuted(this._muted);
  }

  stopTimers() {
    clearInterval(this._tipTimer);
    this._tipTimer = 0;
    clearTimeout(this._comboTimer);
  }
}

export default GameUI;
