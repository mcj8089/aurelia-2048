/**
 * AURELIA · 动画教学
 * ------------------------------------------------------------------
 * 四课连续的动态演示，画布全部由画好的棋盘与宝石砖组成，不用任何
 * 几何占位图：
 *   1. 滑动整座花园       2. 双生宝石融合
 *   3. 培育胜利之花       4. 回响与最后的空床
 *
 * 结束（或跳过）后回调 main，由 main 决定是否把高亮叠到真实棋盘上。
 */

import { paintBoard } from "../art/board.js";
import { tileAtlas } from "../art/tiles.js";
import { tierForValue } from "../../config/game.config.js";
import {
  TAU, rgba, clamp, lerp, easeInOutCubic, easeOutCubic,
  drawPetal, drawLeaf, glow, drawSparkle, drawLaurelArc, roundRect
} from "../art/brush.js";

const STEPS = [
  {
    titleKey: "tutorial_1_title",
    bodyKey: "tutorial_1_body",
    hintKey: "tutorial_key_hint",
    icon: "i-arrow",
    hand: true
  },
  {
    titleKey: "tutorial_2_title",
    bodyKey: "tutorial_2_body",
    hintKey: "tutorial_merge_hint",
    icon: "i-gem",
    hand: false
  },
  {
    titleKey: "tutorial_3_title",
    bodyKey: "tutorial_3_body",
    hintKey: "tutorial_goal_hint",
    icon: "i-trophy",
    hand: false
  },
  {
    titleKey: "tutorial_4_title",
    bodyKey: "tutorial_4_body",
    hintKey: "tutorial_echo_hint",
    icon: "i-undo",
    hand: false
  }
];

const LOGICAL = 420;
const DEMO_SIZE = 4;

function $(id) {
  return document.getElementById(id);
}

function fmt(n, lang) {
  try {
    return Number(n || 0).toLocaleString(lang === "zh" ? "zh-CN" : "en-US");
  } catch (e) {
    return String(n || 0);
  }
}

export class Tutorial {
  constructor({ i18n, audio, save, ui, onDone } = {}) {
    this.i18n = i18n;
    this.audio = audio;
    this.save = save;
    this.ui = ui;
    this.onDone = typeof onDone === "function" ? onDone : () => {};
    this.level = null;
    this.step = 0;
    this.open = false;
    this.motion = true;
    this._raf = 0;
    this._startedAt = 0;
    this._board = null;
    this._layout = null;
    this._built = false;
    this._closing = false;
  }

  t(key, vars) {
    return this.i18n ? this.i18n.t(key, vars) : key;
  }

  lang() {
    return this.i18n && this.i18n.lang === "zh" ? "zh" : "en";
  }

  init() {
    if (this._built) return this;
    this._built = true;
    const canvas = $("tutorial-demo-canvas");
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext("2d") : null;
    this.dom = {
      modal: $("modal-tutorial"),
      hand: $("tutorial-hand"),
      title: $("tutorial-step-title"),
      body: $("tutorial-step-body"),
      hint: $("tutorial-hint"),
      hintText: $("tutorial-hint") ? $("tutorial-hint").querySelector("span") : null,
      hintUse: $("tutorial-hint") ? $("tutorial-hint").querySelector("use") : null,
      petals: $("tutorial-progress") ? Array.from($("tutorial-progress").querySelectorAll(".tutorial-progress__petal")) : [],
      count: $("tutorial-count"),
      next: $("tutorial-next"),
      skip: $("tutorial-skip"),
      tap: $("tutorial-tap")
    };

    if (this.dom.next) this.dom.next.addEventListener("click", () => this.next());
    if (this.dom.skip) this.dom.skip.addEventListener("click", () => this.skip());
    if (this.dom.modal) {
      this.dom.modal.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button, a, input, [data-close]")) return;
        this.next();
      });
    }
    return this;
  }

  setLevel(level) {
    this.level = level || this.level;
    return this;
  }

  setMotion(on) {
    this.motion = on !== false;
  }

  _paintBoard() {
    if (!this.canvas) return;
    const dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
    const px = Math.round(LOGICAL * dpr);
    if (this.canvas.width !== px || this.canvas.height !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
    }
    this._dpr = dpr;
    if (!this._board) {
      const painted = paintBoard(DEMO_SIZE, Math.round(LOGICAL * dpr));
      this._board = painted.canvas;
      this._layout = painted.layout;
      this._layoutLogical = {
        n: DEMO_SIZE,
        cell: this._layout.cell / dpr,
        cellCenter: (row, col) => {
          const p = this._layout.cellCenter(row, col);
          return { x: p.x / dpr, y: p.y / dpr };
        },
        tileDraw: this._layout.tileDraw / dpr
      };
    }
  }

  openAt(level) {
    this.init();
    this._paintBoard();
    if (level) this.level = level;
    this.open = true;
    this._closing = false;
    this.step = 0;
    this._startedAt = performance.now();
    this._applyStep();
    if (this.audio) this.audio.playSfx("ui_open");
    this.ui.openModal("modal-tutorial", {
      onClose: () => {
        if (this.open) {
          this._teardown();
          this._complete({ skipped: true, viaClose: true });
        }
      }
    });
    this._startLoop();
    return this;
  }

  replay(level) {
    if (this.open) this.close({ silent: true });
    return this.openAt(level);
  }

  next() {
    if (!this.open) return;
    if (this.step >= STEPS.length - 1) {
      this.close({ skipped: false });
      return;
    }
    this.step += 1;
    this._startedAt = performance.now();
    this._applyStep();
    if (this.audio) this.audio.playSfx("tutorial_step");
  }

  prev() {
    if (!this.open || this.step <= 0) return;
    this.step -= 1;
    this._startedAt = performance.now();
    this._applyStep();
  }

  skip() {
    if (!this.open) return;
    this.close({ skipped: true });
  }

  close({ skipped = false, silent = false } = {}) {
    if (!this.open) return;
    const wasOpen = this.open;
    this._teardown();
    if (silent) this.ui.closeModal({ silent: true });
    else this.ui.closeModal();
    if (wasOpen) this._complete({ skipped });
  }

  _teardown() {
    this.open = false;
    cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  _complete(info) {
    if (this._closing) return;
    this._closing = true;
    if (this.save && this.save.markTutorialSeen) this.save.markTutorialSeen(true);
    if (this.audio) this.audio.playSfx(info && info.skipped ? "ui_back" : "select");
    this.onDone(Object.assign({ skipped: false }, info || {}));
  }

  _applyStep() {
    const step = STEPS[this.step];
    if (!step) return;
    const d = this.dom;
    if (d.title) d.title.textContent = this.t(step.titleKey);
    if (d.body) d.body.textContent = this.t(step.bodyKey);
    if (d.hintText) d.hintText.textContent = this.t(step.hintKey, { value: this.level ? fmt(this.level.target, this.lang()) : "2048" });
    if (d.hintUse) d.hintUse.setAttribute("href", "#" + step.icon);
    if (d.count) d.count.textContent = this.t("tutorial_progress", { n: this.step + 1, total: STEPS.length });
    d.petals.forEach((petal, i) => {
      petal.classList.toggle("is-active", i === this.step);
      petal.classList.toggle("is-done", i < this.step);
    });
    if (d.next) {
      const last = this.step === STEPS.length - 1;
      d.next.textContent = this.t(last ? "tutorial_begin" : "tutorial_next");
      d.next.setAttribute("data-i18n", last ? "tutorial_begin" : "tutorial_next");
    }
    if (d.hand) d.hand.classList.toggle("is-swipe", !!step.hand && this.motion);
  }

  _startLoop() {
    cancelAnimationFrame(this._raf);
    const tick = (now) => {
      if (!this.open) return;
      this._raf = requestAnimationFrame(tick);
      this._draw(now);
    };
    this._raf = requestAnimationFrame(tick);
  }

  /* ------------------------------ 演示画面 ------------------------------ */

  _draw(now) {
    const ctx = this.ctx;
    if (!ctx || !this._board) return;
    const dpr = this._dpr || 1;
    const t = (now - this._startedAt) / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this._board, 0, 0, LOGICAL, LOGICAL);

    this._moonVeil(ctx, t);
    if (this.step === 0) this._drawSlide(ctx, t);
    else if (this.step === 1) this._drawMerge(ctx, t);
    else if (this.step === 2) this._drawGoal(ctx, t);
    else this._drawEcho(ctx, t);
    this._dust(ctx, t);
  }

  _pos(row, col) {
    return this._layoutLogical.cellCenter(row, col);
  }

  _cell() {
    return this._layoutLogical.cell;
  }

  _tile(ctx, value, x, y, opts = {}) {
    const size = this._layoutLogical.tileDraw * (opts.sizeMult || 1);
    tileAtlas.draw(ctx, value, x, y, size, opts);
  }

  _moonVeil(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, LOGICAL, LOGICAL);
    g.addColorStop(0, "rgba(160,240,210,0.045)");
    g.addColorStop(0.5, "rgba(255,240,200,0.02)");
    g.addColorStop(1, "rgba(20,80,60,0.05)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LOGICAL, LOGICAL);
    /* 月光扫过 */
    const sweep = ((t * 0.08) % 1.8) - 0.4;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const band = ctx.createLinearGradient(LOGICAL * sweep, 0, LOGICAL * (sweep + 0.45), LOGICAL * 0.5);
    band.addColorStop(0, "rgba(255,250,220,0)");
    band.addColorStop(0.5, "rgba(255,250,220,0.05)");
    band.addColorStop(1, "rgba(255,250,220,0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, LOGICAL, LOGICAL);
    ctx.restore();
  }

  _dust(ctx, t) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + t * 0.12;
      const r = LOGICAL * (0.34 + (i % 3) * 0.06);
      const x = LOGICAL / 2 + Math.cos(a) * r;
      const y = LOGICAL / 2 + Math.sin(a * 0.8) * r * 0.7;
      drawSparkle(ctx, x, y, LOGICAL * (0.004 + (i % 2) * 0.002), "#fff6cc", 0.25 + 0.2 * Math.sin(t * 1.4 + i), a);
    }
  }

  _highlight(ctx, row, col, alpha = 1, color = "#ffe6a6") {
    const p = this._pos(row, col);
    const cell = this._cell();
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 320);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const g = ctx.createRadialGradient(p.x, p.y, cell * 0.1, p.x, p.y, cell * 0.62);
    g.addColorStop(0, rgba(color, 0.14 * alpha));
    g.addColorStop(0.65, rgba(color, 0.07 * alpha));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * 0.62, 0, TAU);
    ctx.fill();
    ctx.restore();
    drawLaurelArc(ctx, p.x, p.y, cell * 0.5, cell * 0.5, 0, TAU, 8, rgba(color, (0.4 + pulse * 0.28) * alpha), 1, 0.42);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      drawPetal(ctx, {
        x: p.x + Math.cos(a) * cell * 0.46,
        y: p.y + Math.sin(a) * cell * 0.46,
        len: cell * 0.075,
        wid: cell * 0.042,
        rot: a + Math.PI / 2,
        color, alpha: (0.4 + pulse * 0.25) * alpha,
        rim: "rgba(70,44,8,0.25)"
      });
    }
  }

  _trail(ctx, x, y, angle, alpha) {
    const cell = this._cell();
    for (let i = 0; i < 3; i++) {
      const back = cell * (0.16 + i * 0.14);
      drawPetal(ctx, {
        x: x + Math.cos(angle) * back,
        y: y + Math.sin(angle) * back + (i - 1) * cell * 0.12,
        len: cell * (0.06 - i * 0.012),
        wid: cell * (0.032 - i * 0.006),
        rot: angle + 0.8,
        color: "#d9f5e4",
        alpha: alpha * (0.3 - i * 0.07),
        rim: "rgba(20,50,36,0.2)"
      });
    }
  }

  /* 第 1 课：整座花园滑向一侧，再回到原位 */
  _drawSlide(ctx, t) {
    const period = 3.6;
    const p = (t % period) / period;
    const go = clamp((p - 0.16) / 0.26, 0, 1);
    const back = clamp((p - 0.54) / 0.26, 0, 1);
    const shift = easeInOutCubic(go) * (1 - easeInOutCubic(back));
    const tiles = [
      { v: 2, row: 0, col: 0 },
      { v: 4, row: 1, col: 3 },
      { v: 2, row: 2, col: 1 },
      { v: 8, row: 3, col: 2 }
    ];
    for (const tile of tiles) {
      const start = this._pos(tile.row, tile.col);
      const end = this._pos(tile.row, 0);
      const x = lerp(start.x, end.x, shift);
      const y = start.y;
      if (shift > 0.02) this._trail(ctx, x, y, Math.PI, Math.min(1, shift * 2));
      this._tile(ctx, tile.v, x, y);
    }
    /* 目标床位的柔和光印 */
    const glowA = Math.sin(clamp(go, 0, 1) * Math.PI) * 0.6 + 0.2;
    for (const row of [0, 1, 2, 3]) this._highlight(ctx, row, 0, glowA * 0.35, "#bff6df");
    /* 方向花环 */
    const ax = LOGICAL * 0.075;
    const ay = LOGICAL / 2;
    drawLaurelArc(ctx, ax, ay, this._cell() * 0.32, this._cell() * 0.32, -1.2, 1.2, 5, rgba("#ffe6a6", 0.55), 1, 0.4);
  }

  /* 第 2 课：双生宝石融合 */
  _drawMerge(ctx, t) {
    const period = 3.8;
    const p = (t % period) / period;
    const approach = easeInOutCubic(clamp((p - 0.16) / 0.24, 0, 1));
    const merged = p > 0.4;
    const pop = merged ? clamp((p - 0.4) / 0.18, 0, 1) : 0;
    const fade = p > 0.9 ? 1 - clamp((p - 0.9) / 0.1, 0, 1) : 1;
    const a = this._pos(1, 0);
    const bStart = this._pos(1, 1);
    const b = { x: lerp(bStart.x, a.x, approach), y: a.y };

    /* 周边静物，证明只有一对在动 */
    this._tile(ctx, 32, this._pos(2, 0).x, this._pos(2, 0).y, { alpha: 0.9 * fade });
    this._tile(ctx, 8, this._pos(2, 2).x, this._pos(2, 2).y, { alpha: 0.9 * fade });
    this._tile(ctx, 64, this._pos(0, 2).x, this._pos(0, 2).y, { alpha: 0.9 * fade });

    if (!merged) {
      this._highlight(ctx, 1, 0, 0.55 * fade, "#ffe6a6");
      this._highlight(ctx, 1, 1, 0.55 * fade, "#ffe6a6");
      this._tile(ctx, 128, a.x, a.y, { alpha: fade });
      this._tile(ctx, 128, b.x, b.y, { alpha: fade, scale: 1 - approach * 0.05 });
      if (approach > 0.02) this._trail(ctx, b.x, b.y, Math.PI, approach * fade);
    } else {
      const bloom = Math.sin(clamp(pop, 0, 1) * Math.PI);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      glow(ctx, a.x, a.y, this._cell() * (0.5 + bloom * 0.5), "#fff0b8", 0.22 + bloom * 0.4 * fade);
      ctx.restore();
      drawLaurelArc(ctx, a.x, a.y, this._cell() * 0.54, this._cell() * 0.54, 0, TAU, 10, rgba("#ffe6a6", 0.5 * fade), 1, 0.45);
      this._tile(ctx, 256, a.x, a.y, { scale: 1 + bloom * 0.12, flash: bloom * 0.8 * fade, alpha: fade });
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * TAU + pop * 2;
        const r = this._cell() * (0.26 + pop * 0.42);
        drawSparkle(ctx, a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r, this._cell() * 0.022 * (1 - pop * 0.5), "#fff6cc", bloom * fade, ang);
      }
    }
  }

  /* 第 3 课：胜利之花 */
  _drawGoal(ctx, t) {
    const target = Number(this.level && this.level.target) || 2048;
    const half = Math.max(2, Math.floor(target / 2));
    const period = 4.2;
    const p = (t % period) / period;
    const approach = easeInOutCubic(clamp((p - 0.12) / 0.24, 0, 1));
    const merged = p > 0.36;
    const bloom = merged ? clamp((p - 0.36) / 0.4, 0, 1) : 0;
    const a = this._pos(1, 0);
    const bStart = this._pos(1, 1);
    const b = { x: lerp(bStart.x, a.x, approach), y: a.y };
    const fade = p > 0.94 ? 1 - clamp((p - 0.94) / 0.06, 0, 1) : 1;

    this._tile(ctx, 64, this._pos(2, 3).x, this._pos(2, 3).y, { alpha: 0.8 * fade });
    this._tile(ctx, 128, this._pos(2, 2).x, this._pos(2, 2).y, { alpha: 0.8 * fade });
    this._tile(ctx, 16, this._pos(3, 0).x, this._pos(3, 0).y, { alpha: 0.8 * fade });
    this._tile(ctx, half, a.x, a.y, { alpha: merged ? fade * 0.35 : fade });
    if (!merged) {
      this._tile(ctx, half, b.x, b.y, { alpha: fade, scale: 1 - approach * 0.04 });
      this._highlight(ctx, 1, 0, 0.4 * fade, "#ffe6a6");
      if (approach > 0.02) this._trail(ctx, b.x, b.y, Math.PI, approach * fade);
    } else {
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      glow(ctx, a.x, a.y, this._cell() * (0.7 + pulse * 0.25), "#fff1b4", 0.3 + bloom * 0.3);
      ctx.restore();
      drawLaurelArc(ctx, a.x, a.y, this._cell() * 0.56, this._cell() * 0.56, 0, TAU, 12, rgba("#ffe6a6", 0.55 * fade), 1, 0.5);
      this._tile(ctx, target, a.x, a.y, { scale: 1 + bloom * 0.1, flash: 0.4 + pulse * 0.3, alpha: fade });
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * TAU + t * 0.35;
        const r = this._cell() * (0.65 + Math.sin(t * 1.7 + i) * 0.06);
        drawPetal(ctx, {
          x: a.x + Math.cos(ang) * r,
          y: a.y + Math.sin(ang) * r,
          len: this._cell() * 0.075,
          wid: this._cell() * 0.03,
          rot: ang + Math.PI / 2,
          color: tierForValue(target).gem,
          alpha: (0.3 + pulse * 0.3) * fade,
          rim: "rgba(60,40,6,0.22)"
        });
      }
    }
    /* 底部藤蔓进度：从 2 到目标，逐阶点亮 */
    const bottom = LOGICAL * 0.935;
    const startX = LOGICAL * 0.16;
    const span = LOGICAL * 0.68;
    drawLaurelArc(ctx, LOGICAL / 2, bottom, span / 2, span / 9, Math.PI, TAU, 10, rgba("#e8c476", 0.32), 1, 0.34);
    const stages = 6;
    for (let i = 0; i < stages; i++) {
      const x = startX + (span * i) / (stages - 1);
      const lit = i / (stages - 1) <= bloom;
      drawPetal(ctx, {
        x, y: bottom,
        len: LOGICAL * 0.014, wid: LOGICAL * 0.01,
        rot: 0,
        color: lit ? "#ffe6a6" : "#5d7a6c",
        alpha: lit ? 0.85 : 0.4,
        rim: "rgba(20,40,30,0.5)"
      });
    }
  }

  /* 第 4 课：满盘、回响与最后一张空床 */
  _drawEcho(ctx, t) {
    const period = 4.6;
    const p = (t % period) / period;
    const rewind = p > 0.56 && p < 0.9;
    const merged = p > 0.34 && !rewind;
    const fade = p > 0.94 ? 1 - clamp((p - 0.94) / 0.06, 0, 1) : 1;
    const grid = [
      [2, 4, 8, 16],
      [32, 64, 128, 256],
      [512, 1024, 0, 4],
      [8, 16, 32, 64]
    ];
    for (let r = 0; r < DEMO_SIZE; r++) {
      for (let c = 0; c < DEMO_SIZE; c++) {
        const v = grid[r][c];
        if (!v) continue;
        if (r === 2 && c === 3 && merged) continue;
        const pos = this._pos(r, c);
        this._tile(ctx, v, pos.x, pos.y, { alpha: 0.92 * fade });
      }
    }
    const a = this._pos(2, 2);
    const b = this._pos(2, 3);
    if (!merged) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
      this._highlight(ctx, 2, 2, (0.55 + pulse * 0.3) * fade, "#ffe6a6");
      this._highlight(ctx, 2, 3, (0.55 + pulse * 0.3) * fade, "#ffe6a6");
      this._tile(ctx, 2, a.x, a.y, { alpha: fade });
      const shift = rewind ? easeOutCubic(clamp((p - 0.56) / 0.12, 0, 1)) : 0;
      this._tile(ctx, 2, lerp(a.x, b.x, shift), b.y, { alpha: fade });
    } else {
      const pop = clamp((p - 0.34) / 0.12, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      glow(ctx, a.x, a.y, this._cell() * 0.6, "#fff0b8", 0.34 * fade);
      ctx.restore();
      this._tile(ctx, 4, a.x, a.y, { scale: 1 + Math.sin(pop * Math.PI) * 0.12, flash: 0.6 * fade, alpha: fade });
    }
    if (rewind) {
      const k = clamp((p - 0.56) / 0.3, 0, 1);
      const r = this._cell() * (0.55 + k * 0.85);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      drawLaurelArc(ctx, a.x + this._cell() * 0.5, a.y, r, r, 0, TAU, 14, rgba("#bff6ff", (1 - k) * 0.7), 1, 0.5);
      ctx.restore();
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * TAU - k * 3;
        drawPetal(ctx, {
          x: a.x + this._cell() * 0.5 + Math.cos(ang) * r,
          y: a.y + Math.sin(ang) * r,
          len: this._cell() * 0.06,
          wid: this._cell() * 0.028,
          rot: ang + Math.PI / 2,
          color: "#c9f4e9",
          alpha: (1 - k) * 0.55,
          rim: "rgba(30,60,50,0.3)"
        });
      }
    }
  }
}

export default Tutorial;
