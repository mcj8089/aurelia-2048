/**
 * AURELIA · 棋盘渲染器
 * ------------------------------------------------------------------
 * 只做三件事：
 *   1. 把预渲染的棋盘与宝石砖按动画轨迹画出来；
 *   2. 在棋盘上叠加呼吸式提示 / 引导高亮 / 方向绶带；
 *   3. 维护粒子层与可截图的画面副本。
 *
 * 不读取 DOM、不判断规则、不播放声音 —— 由 main.js 驱动。
 */

import { GAME_CONFIG, THEME, tierForValue } from "../../config/game.config.js";
import { tileAtlas } from "./tiles.js";
import { FxLayer } from "./fx.js";
import { computeBoardLayout, paintBoard } from "./board.js";
import {
  TAU, rgba, lighten, darken, clamp, lerp, easeOutCubic, easeOutBack,
  roundRect, drawPetal, drawLeaf, drawSparkle, glow, goldGradient
} from "./brush.js";

const DIR_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

export class BoardRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.config = opts.config || GAME_CONFIG;
    this.size = opts.size || 4;
    this.quality = opts.quality === "low" ? "low" : "high";
    this.motion = opts.motion !== false;
    this.atlas = opts.atlas || tileAtlas;
    this.fx = new FxLayer({ quality: this.quality });
    this.time = 0;
    this.px = 0;
    this.cssPx = 0;
    this.dpr = 1;
    this.layout = null;
    this.boardSprite = null;
    this._buildKey = "";
    this._lastAnim = null;
    this._fxFired = false;
    this.entranceT = 1;
    this.shake = 0;
    this.shakeMs = 0;
    this._sparkTimer = 0;
    this._resizeObserver = null;
    this._onWindowResize = () => this.resize();
    if (typeof window !== "undefined") window.addEventListener("resize", this._onWindowResize);
    this.resize();
  }

  setSize(size) {
    const n = Math.max(3, Math.min(6, Number(size) || 4));
    if (n === this.size) return;
    this.size = n;
    this._buildKey = "";
    this.resize();
  }

  setQuality(q) {
    const nq = q === "low" ? "low" : "high";
    if (nq === this.quality) return;
    this.quality = nq;
    this.fx.setQuality(nq);
    this._buildKey = "";
    this.resize();
  }

  setMotion(on) {
    this.motion = !!on;
  }

  /** 新一局的入场动画：宝石砖从中心轻轻浮现 */
  playEntrance() {
    this.entranceT = 0;
  }

  resize() {
    const canvas = this.canvas;
    if (!canvas) return;
    const host = canvas.parentElement;
    const rectHost = host && host.getBoundingClientRect ? host.getBoundingClientRect() : canvas.getBoundingClientRect();
    const css = Math.max(240, Math.round(Math.min(rectHost.width || 700, rectHost.height || 700) || 700));
    const cap = this.quality === "low" ? 1.5 : 2;
    const dpr = Math.max(1, Math.min(cap, (typeof window !== "undefined" && window.devicePixelRatio) || 1));
    const px = Math.max(240, Math.round(css * dpr));
    const key = this.size + ":" + px;
    if (key === this._buildKey) return;
    this.cssPx = css;
    this.dpr = dpr;
    this.px = px;
    canvas.width = px;
    canvas.height = px;
    canvas.style.width = css + "px";
    canvas.style.height = css + "px";
    const painted = paintBoard(this.size, px);
    this.boardSprite = painted.canvas;
    this.layout = painted.layout;
    this._buildKey = key;
  }

  /* ------------------------------ 对外特效 ------------------------------ */

  burstMerge(row, col, value) {
    if (!this.layout) return;
    const c = this.layout.cellCenter(row, col);
    const tier = tierForValue(value);
    this.fx.burstMerge(c.x, c.y, value, tier, this.layout.cell);
    if (value >= 512 && this.motion) {
      this.shake = Math.min(6, value >= 2048 ? 5 : 3.2) * (this.px / 720);
      this.shakeMs = 260;
    }
  }

  burstUndo() {
    if (!this.layout) return;
    const n = this.layout.n;
    const c = this.layout.cellCenter(Math.floor(n / 2), Math.floor(n / 2));
    this.fx.burstUndo(c.x, c.y, this.layout.cell * 1.4);
  }

  burstWin() {
    if (!this.layout) return;
    this.fx.burstWin(this.px, this.px, null);
  }

  resetEffects() {
    this.fx.clear();
    this.entranceT = 1;
    this._lastAnim = null;
    this._fxFired = false;
    this.shake = 0;
  }

  /* ------------------------------ 主循环 ------------------------------ */

  render(frame, dt, opts = {}) {
    if (!this.layout) return;
    const d = Math.min(50, Math.max(0, Number(dt) || 0));
    this.time += d / 1000;
    this.fx.update(d);
    this.resize();

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.px, this.px);

    /* 轻震屏：只在大额融合时出现 */
    let ox = 0;
    let oy = 0;
    if (this.shake > 0 && this.motion) {
      this.shakeMs -= d;
      if (this.shakeMs <= 0) {
        this.shake = 0;
      } else {
        const k = this.shake * (this.shakeMs / 260);
        ox = Math.sin(this.time * 47) * k;
        oy = Math.cos(this.time * 53) * k * 0.7;
      }
    }
    ctx.save();
    ctx.translate(ox, oy);

    ctx.drawImage(this.boardSprite, 0, 0);

    const anim = frame && frame.anim ? frame.anim : null;
    if (anim && anim !== this._lastAnim) {
      this._lastAnim = anim;
      this._fxFired = false;
      this.entranceT = 1;
    }
    if (!anim) this._lastAnim = null;

    const hint = opts.hint || null;
    const tutorial = opts.tutorial || null;
    const dim = !!opts.dim;

    /* 提示高亮画在棋子下方，不遮挡数字 */
    if (hint && hint.cells && hint.cells.length) this._drawCellHighlights(hint.cells, 0.55, false);
    if (tutorial && tutorial.cells && tutorial.cells.length) this._drawCellHighlights(tutorial.cells, 0.9, true);

    this._drawTiles(frame, anim, opts);

    /* 引导层画在棋子之上：细金环 + 呼吸光 */
    if (tutorial && tutorial.cells && tutorial.cells.length) {
      this._drawCellRings(tutorial.cells, true);
    } else if (hint && hint.cells && hint.cells.length) {
      this._drawCellRings(hint.cells, false);
    }
    if (tutorial && tutorial.dir) this._drawDirectionRibbon(tutorial.dir, true);
    else if (hint && hint.dir && opts.showHintArrow) this._drawDirectionRibbon(hint.dir, false);

    if (anim && anim.phase === "settle" && !this._fxFired) {
      this._fxFired = true;
      this._fireAnimationFx(anim);
    }
    this._idleLife(frame);

    this.fx.draw(ctx);

    /* 缓慢流动的玻璃罩光 */
    this._drawGlassSweep();

    if (dim) {
      ctx.fillStyle = "rgba(2,10,7,0.42)";
      roundRect(ctx, 0, 0, this.px, this.px, this.px * 0.036);
      ctx.fill();
    }
    ctx.restore();
  }

  _fireAnimationFx(anim) {
    if (!anim) return;
    for (const merge of anim.merges || []) {
      this.burstMerge(merge.row, merge.col, merge.value);
    }
    if (anim.spawned) {
      const c = this.layout.cellCenter(anim.spawned.row, anim.spawned.col);
      this.fx.burstSpawn(c.x, c.y, anim.spawned.value, tierForValue(anim.spawned.value), this.layout.cell);
    }
  }

  _tileScaleEntrance(row, col) {
    if (this.entranceT >= 1) return 1;
    const delay = (row + col) * 0.07;
    const t = clamp((this.entranceT - delay) / 0.62, 0, 1);
    return t <= 0 ? 0 : easeOutBack(t, 1.4);
  }

  _drawTiles(frame, anim, opts) {
    if (!frame || !frame.grid) return;
    const layout = this.layout;
    const ctx = this.ctx;
    const drawSize = layout.tileDraw;
    const n = layout.n;
    const motionOn = this.motion;
    this.entranceT = Math.min(1, this.entranceT + (motionOn ? 0.032 : 1));

    if (anim && anim.phase === "slide") {
      const p = motionOn ? easeOutCubic(anim.elapsed / Math.max(1, anim.slideMs)) : 1;
      for (const m of anim.motions || []) {
        const from = layout.cellCenter(m.from.row, m.from.col);
        const to = layout.cellCenter(m.to.row, m.to.col);
        const x = lerp(from.x, to.x, p);
        const y = lerp(from.y, to.y, p);
        const squash = 1 + Math.sin(p * Math.PI) * 0.025;
        const incoming = !!m.mergeInto;
        this.atlas.draw(ctx, m.value, x, y, drawSize, {
          scale: (incoming ? 1 - p * 0.055 : 1) * squash,
          alpha: 1
        });
      }
      return;
    }

    /* settle / 静止：以最终网格为准 */
    const settle = anim && anim.phase === "settle" ? clamp(anim.elapsed / Math.max(1, anim.settleMs), 0, 1) : 1;
    const mergeMap = new Map();
    if (anim && anim.phase === "settle") {
      for (const m of anim.merges || []) mergeMap.set(m.row + "," + m.col, m);
    }
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const tile = frame.grid[r] && frame.grid[r][c];
        if (!tile) continue;
        const pos = layout.cellCenter(r, c);
        let scale = this._tileScaleEntrance(r, c);
        let alpha = this.entranceT >= 1 ? 1 : clamp(scale * 1.4, 0, 1);
        let flash = 0;
        if (anim && anim.phase === "settle") {
          const key = r + "," + c;
          if (mergeMap.has(key)) {
            const pop = Math.sin(Math.min(1, settle) * Math.PI);
            scale *= 1 + pop * 0.14;
            flash = pop * 0.9;
          }
          if (anim.spawned && tile.id === anim.spawned.id) {
            const t = clamp(settle, 0, 1);
            scale = 0.18 + easeOutBack(t, 1.6) * 0.82;
            alpha = Math.min(1, t * 2.2);
            flash = 0;
          }
        }
        const tier = tierForValue(tile.value);
        /* 高阶段位底光，增强层次 */
        if (tile.value >= 512) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          glow(ctx, pos.x, pos.y, drawSize * 0.42, tier.gem, 0.12);
          ctx.restore();
        }
        this.atlas.draw(ctx, tile.value, pos.x, pos.y, drawSize, { scale, alpha, flash });
      }
    }
  }

  /* ------------------------------ 高亮 / 箭头 ------------------------------ */

  _drawCellHighlights(cells, intensity, tutorial) {
    const ctx = this.ctx;
    const layout = this.layout;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * (tutorial ? 3.1 : 2.2));
    const cell = layout.cell;
    for (const cellPos of cells) {
      const pos = layout.cellCenter(cellPos.row, cellPos.col);
      const r = cell * 0.54;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const g = ctx.createRadialGradient(pos.x, pos.y, r * 0.2, pos.x, pos.y, r * 1.35);
      g.addColorStop(0, rgba("#ffe6a6", 0.06 + pulse * 0.11 * intensity));
      g.addColorStop(0.7, rgba("#e8c476", 0.05 * intensity));
      g.addColorStop(1, rgba("#e8c476", 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 1.35, 0, TAU);
      ctx.fill();
      ctx.restore();
      /* 四角的小花瓣 */
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        drawPetal(ctx, {
          x: pos.x + Math.cos(a) * cell * 0.5,
          y: pos.y + Math.sin(a) * cell * 0.5,
          len: cell * 0.09, wid: cell * 0.05,
          rot: a + Math.PI / 2,
          color: "#ffe6a6", alpha: 0.55 + pulse * 0.3,
          rim: "rgba(80,50,10,0.3)"
        });
      }
    }
  }

  _drawCellRings(cells, tutorial) {
    const ctx = this.ctx;
    const layout = this.layout;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * (tutorial ? 3.1 : 2.2));
    for (const c of cells) {
      const pos = layout.cellCenter(c.row, c.col);
      const half = layout.cell * 0.5 - layout.gap * 0.18;
      const rr = half * (tutorial ? 1.02 + pulse * 0.05 : 0.99 + pulse * 0.02);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.strokeStyle = rgba("#ffe6a6", 0.32 + pulse * 0.45);
      ctx.lineWidth = Math.max(1.2, layout.cell * 0.018);
      ctx.shadowColor = "rgba(255,220,140,0.6)";
      ctx.shadowBlur = layout.cell * (0.14 + pulse * 0.14);
      roundRect(ctx, -rr, -rr, rr * 2, rr * 2, half * 0.28);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba("#fff6d4", 0.18 + pulse * 0.2);
      ctx.lineWidth = Math.max(0.6, layout.cell * 0.006);
      roundRect(ctx, -rr, -rr, rr * 2, rr * 2, half * 0.28);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawDirectionRibbon(dir, strong) {
    const ctx = this.ctx;
    const layout = this.layout;
    const W = this.px;
    const band = (layout.wellInset + layout.frame) * 0.5;
    const anchors = {
      left: { x: band, y: W / 2 },
      right: { x: W - band, y: W / 2 },
      up: { x: W / 2, y: band },
      down: { x: W / 2, y: W - band }
    };
    const a = anchors[dir];
    if (!a) return;
    const bob = Math.sin(this.time * 3.4) * W * 0.006;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.1);
    const len = W * (strong ? 0.085 : 0.07);
    const rot = DIR_ANGLE[dir] || 0;
    ctx.save();
    ctx.translate(a.x + Math.cos(rot) * bob, a.y + Math.sin(rot) * bob);
    ctx.rotate(rot);
    ctx.globalAlpha = 0.75 + pulse * 0.25;
    /* 月白外光 */
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    glow(ctx, len * 0.25, 0, len * 0.8, "#ffe6a6", 0.25 + pulse * 0.12);
    ctx.restore();
    /* 卷草箭身 */
    const g = ctx.createLinearGradient(-len * 0.55, 0, len * 0.55, 0);
    g.addColorStop(0, "rgba(120,86,30,0.9)");
    g.addColorStop(0.35, "#e8c476");
    g.addColorStop(0.7, "#fff0b8");
    g.addColorStop(1, "#c49a4e");
    ctx.fillStyle = g;
    ctx.strokeStyle = "rgba(46,28,6,0.65)";
    ctx.lineWidth = Math.max(1, W * 0.0015);
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, -len * 0.05);
    ctx.bezierCurveTo(-len * 0.16, -len * 0.22, len * 0.1, -len * 0.16, len * 0.34, -len * 0.14);
    ctx.lineTo(len * 0.2, -len * 0.31);
    ctx.lineTo(len * 0.6, 0);
    ctx.lineTo(len * 0.2, len * 0.31);
    ctx.lineTo(len * 0.34, len * 0.14);
    ctx.bezierCurveTo(len * 0.1, len * 0.16, -len * 0.16, len * 0.22, -len * 0.5, len * 0.05);
    ctx.quadraticCurveTo(-len * 0.62, 0, -len * 0.5, -len * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    /* 尾部叶片 */
    drawLeaf(ctx, {
      x: -len * 0.5, y: 0, len: len * 0.34, wid: len * 0.12,
      rot: -Math.PI / 2 - 0.9, color: "#d9b878", alpha: 0.9, vein: false
    });
    drawLeaf(ctx, {
      x: -len * 0.5, y: 0, len: len * 0.3, wid: len * 0.1,
      rot: Math.PI / 2 + 0.9, color: "#b08c4a", alpha: 0.8, vein: false
    });
    /* 中心高光 */
    ctx.beginPath();
    ctx.ellipse(len * 0.1, -len * 0.05, len * 0.3, len * 0.03, -0.06, 0, TAU);
    ctx.fillStyle = "rgba(255,250,220,0.35)";
    ctx.fill();
    ctx.restore();
  }

  /* ------------------------------ 氛围细节 ------------------------------ */

  _idleLife(frame) {
    this._sparkTimer += 1;
    if (this._sparkTimer < (this.quality === "low" ? 260 : 150)) return;
    this._sparkTimer = 0;
    if (!frame || !frame.grid || !this.layout) return;
    const n = this.layout.n;
    const candidates = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const t = frame.grid[r][c];
        if (t && t.value >= 128) candidates.push(t);
      }
    }
    if (!candidates.length) return;
    const t = candidates[Math.floor(Math.random() * candidates.length)];
    const pos = this.layout.cellCenter(t.row, t.col);
    const tier = tierForValue(t.value);
    this.fx.spawn("spark", pos.x + (Math.random() - 0.5) * this.layout.cell * 0.4, pos.y + (Math.random() - 0.5) * this.layout.cell * 0.4, {
      size: this.layout.cell * (0.02 + Math.random() * 0.02),
      colors: [tier.gem, "#fff4ca"], ms: 1500, vy: -0.02
    });
  }

  _drawGlassSweep() {
    const W = this.px;
    const ctx = this.ctx;
    const travel = (this.time * 0.045) % 1.6 - 0.3;
    const x = W * travel;
    ctx.save();
    roundRect(ctx, W * 0.012, W * 0.012, W * 0.976, W * 0.976, W * 0.036);
    ctx.clip();
    ctx.globalCompositeOperation = "screen";
    const g = ctx.createLinearGradient(x - W * 0.18, 0, x + W * 0.18, W * 0.22);
    g.addColorStop(0, "rgba(255,250,225,0)");
    g.addColorStop(0.48, "rgba(255,250,225,0.035)");
    g.addColorStop(0.52, "rgba(255,250,225,0.05)");
    g.addColorStop(1, "rgba(255,250,225,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - W * 0.18, 0);
    ctx.lineTo(x + W * 0.18, 0);
    ctx.lineTo(x + W * 0.5, W);
    ctx.lineTo(x + W * 0.14, W);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ------------------------------ 截图 ------------------------------ */

  snapshotCanvas(target = 900) {
    if (!this.canvas || !this.px) return null;
    const out = document.createElement("canvas");
    out.width = target;
    out.height = target;
    const c = out.getContext("2d");
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(this.canvas, 0, 0, this.px, this.px, 0, 0, target, target);
    return out;
  }

  snapshot(type = "image/jpeg", quality = 0.86) {
    if (!this.canvas) return "";
    try {
      if (type === "image/jpeg") {
        const c = this.snapshotCanvas(1000);
        return c ? c.toDataURL(type, quality) : "";
      }
      return this.canvas.toDataURL(type, quality);
    } catch (e) {
      return "";
    }
  }

  destroy() {
    if (typeof window !== "undefined") window.removeEventListener("resize", this._onWindowResize);
  }
}

export { THEME };
export default BoardRenderer;
