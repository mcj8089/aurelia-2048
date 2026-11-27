/**
 * AURELIA · 粒子与光效
 * ------------------------------------------------------------------
 * 全部特效都有「生成 → 持续 → 消散」的完整生命周期：
 *   融合：花瓣爆裂 + 金屑 + 冲击环 + 得分浮字
 *   生成：柔光晕 + 上升光尘
 *   胜利：棋盘金雨 + 花瓣旋流
 *   回响：反向聚拢的月白微粒
 * 粒子数量按画质裁剪，绘制开销恒定。
 */

import { TAU, rgba, lighten, darken, drawPetal, drawSparkle, glow, SERIF, SANS, clamp, rngFrom } from "./brush.js";

const MAX_HIGH = 120;
const MAX_LOW = 48;

function rand(a, b) {
  return a + Math.random() * (b - a);
}
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)] || "#fff";
}

export class FxLayer {
  constructor(opts = {}) {
    this.quality = opts.quality === "low" ? "low" : "high";
    this.items = [];
    this.flash = 0;
    this.flashColor = "#ffe9b0";
    this.grainSeed = 1;
  }

  setQuality(q) {
    this.quality = q === "low" ? "low" : "high";
    const max = this.max;
    if (this.items.length > max) this.items.splice(0, this.items.length - max);
  }

  get max() {
    return this.quality === "low" ? MAX_LOW : MAX_HIGH;
  }

  clear() {
    this.items.length = 0;
    this.flash = 0;
  }

  add(p) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push(p);
  }

  spawn(type, x, y, opts = {}) {
    const o = opts;
    const colors = o.colors || ["#ffe6a6", "#d8b25f", "#fff7d6"];
    if (type === "ring") {
      this.add({
        type, x, y, life: 0, max: o.ms || 520,
        r0: o.r0 || 10, r1: o.r1 || 80, width: o.width || 2.2,
        color: o.color || "#ffe6a6", alpha: o.alpha == null ? 0.8 : o.alpha
      });
      return;
    }
    if (type === "text") {
      this.add({
        type, x, y, life: 0, max: o.ms || 900,
        text: o.text || "+2", size: o.size || 26,
        color: o.color || "#ffe6a6", drift: o.drift == null ? -46 : o.drift
      });
      return;
    }
    if (type === "petal") {
      this.add({
        type, x, y,
        vx: o.vx == null ? rand(-0.14, 0.14) : o.vx,
        vy: o.vy == null ? rand(-0.2, -0.04) : o.vy,
        g: o.g == null ? 0.00018 : o.g,
        life: 0, max: o.ms || rand(700, 1150),
        size: o.size || rand(5, 11),
        rot: rand(0, TAU), vr: rand(-0.004, 0.004),
        color: o.color || pick(colors),
        rim: o.rim || null,
        alpha: o.alpha == null ? 0.95 : o.alpha
      });
      return;
    }
    if (type === "spark") {
      this.add({
        type, x, y,
        vx: o.vx == null ? rand(-0.2, 0.2) : o.vx,
        vy: o.vy == null ? rand(-0.26, 0.02) : o.vy,
        g: o.g == null ? 0.00024 : o.g,
        life: 0, max: o.ms || rand(520, 980),
        size: o.size || rand(2.2, 5),
        rot: rand(0, TAU), vr: rand(-0.006, 0.006),
        color: o.color || pick(colors)
      });
      return;
    }
    if (type === "mote") {
      this.add({
        type, x, y,
        vx: o.vx == null ? rand(-0.05, 0.05) : o.vx,
        vy: o.vy == null ? rand(-0.08, -0.015) : o.vy,
        life: 0, max: o.ms || rand(700, 1400),
        size: o.size || rand(1.5, 4.5),
        color: o.color || pick(colors)
      });
      return;
    }
    if (type === "flash") {
      this.flash = Math.max(this.flash, o.strength == null ? 0.4 : o.strength);
      this.flashColor = o.color || "#ffe9b0";
      return;
    }
    if (type === "shard") {
      this.add({
        type, x, y,
        vx: rand(-0.24, 0.24), vy: rand(-0.3, -0.05), g: 0.0003,
        life: 0, max: rand(520, 900),
        size: o.size || rand(3, 7), rot: rand(0, TAU), vr: rand(-0.01, 0.01),
        color: o.color || pick(colors)
      });
    }
  }

  /** 两枚宝石融合的爆发 */
  burstMerge(x, y, value, tier, cell) {
    const big = value >= 256;
    const huge = value >= 2048;
    const colors = [tier.petals[0], tier.petals[1], tier.petals[2], tier.gem, "#fff4c8"];
    const petals = (big ? 12 : 8) + (huge ? 8 : 0);
    for (let i = 0; i < petals; i++) {
      const a = rand(0, TAU);
      const sp = rand(0.04, big ? 0.3 : 0.2);
      this.spawn("petal", x + rand(-cell * 0.12, cell * 0.12), y + rand(-cell * 0.12, cell * 0.12), {
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(0.02, 0.1),
        size: rand(cell * 0.05, cell * 0.12),
        colors, ms: rand(650, huge ? 1350 : 1050)
      });
    }
    const sparks = big ? 14 : 8;
    for (let i = 0; i < sparks; i++) {
      const a = rand(0, TAU);
      const sp = rand(0.04, big ? 0.34 : 0.22);
      this.spawn("spark", x, y, {
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.06,
        size: rand(cell * 0.015, cell * 0.05), colors
      });
    }
    for (let i = 0; i < (big ? 5 : 2); i++) {
      this.spawn("shard", x + rand(-cell * 0.18, cell * 0.18), y + rand(-cell * 0.18, cell * 0.18), {
        size: rand(cell * 0.03, cell * 0.07), colors
      });
    }
    this.spawn("ring", x, y, {
      r0: cell * 0.16, r1: cell * (huge ? 1.5 : big ? 1.1 : 0.8),
      ms: huge ? 820 : 560, width: huge ? 3.4 : 2.2,
      color: lighten(tier.gem, 0.35), alpha: 0.82
    });
    if (big) {
      this.spawn("ring", x, y, {
        r0: cell * 0.1, r1: cell * (huge ? 2.1 : 1.55),
        ms: huge ? 1100 : 760, width: 1.2,
        color: "#fff3c4", alpha: 0.5
      });
    }
    this.spawn("text", x, y - cell * 0.28, {
      text: "+" + value, size: Math.max(16, cell * (huge ? 0.34 : 0.26)),
      color: huge ? "#fff6ca" : lighten(tier.gem, 0.55),
      drift: -cell * 0.55, ms: 1050
    });
    if (huge) this.spawn("flash", x, y, { strength: 0.32, color: lighten(tier.gem, 0.4) });
  }

  /** 新宝石浮现 */
  burstSpawn(x, y, value, tier, cell) {
    const colors = [tier.gem, tier.petals[0], "#fff6d0"];
    this.spawn("ring", x, y, {
      r0: cell * 0.12, r1: cell * 0.62, ms: 560,
      width: 1.6, color: lighten(tier.gem, 0.4), alpha: 0.55
    });
    for (let i = 0; i < 6; i++) {
      this.spawn("mote", x + rand(-cell * 0.2, cell * 0.2), y + rand(-cell * 0.2, cell * 0.2), {
        vy: rand(-0.1, -0.02), size: rand(cell * 0.012, cell * 0.03), colors
      });
    }
    if (value >= 4) {
      this.spawn("spark", x + rand(-cell * 0.2, cell * 0.2), y + rand(-cell * 0.2, cell * 0.2), {
        size: cell * 0.035, colors: ["#fff6d0", tier.gem]
      });
    }
  }

  /** 回响（撤销） */
  burstUndo(x, y, cell) {
    this.spawn("ring", x, y, {
      r0: cell * 0.9, r1: cell * 0.14, ms: 620, width: 2.4,
      color: "#bfe8ff", alpha: 0.7
    });
    for (let i = 0; i < 12; i++) {
      const a = rand(0, TAU);
      const rr = cell * rand(0.5, 1.1);
      this.spawn("mote", x + Math.cos(a) * rr, y + Math.sin(a) * rr, {
        vx: -Math.cos(a) * 0.07, vy: -Math.sin(a) * 0.07,
        size: rand(cell * 0.015, cell * 0.04),
        colors: ["#d8f3ff", "#9bd6c2", "#fff6d8"],
        ms: rand(520, 820)
      });
    }
  }

  /** 胜利：整盘金雨和花瓣旋流 */
  burstWin(w, h, tiers) {
    const colors = ["#ffe6a6", "#fff7d6", "#d8b25f", "#9be6bd", "#f1a7b8"];
    for (let i = 0; i < (this.quality === "low" ? 26 : 64); i++) {
      this.spawn("petal", rand(w * 0.12, w * 0.88), rand(-h * 0.1, h * 0.35), {
        vx: rand(-0.07, 0.07), vy: rand(0.03, 0.14), g: 0.00034,
        size: rand(4, 11), colors, ms: rand(1600, 3200), alpha: 0.9
      });
    }
    for (let i = 0; i < (this.quality === "low" ? 12 : 30); i++) {
      this.spawn("spark", rand(w * 0.2, w * 0.8), rand(h * 0.2, h * 0.7), {
        vx: rand(-0.06, 0.06), vy: rand(-0.1, 0.02),
        size: rand(2, 5.5), colors, ms: rand(900, 1800)
      });
    }
    this.spawn("flash", w / 2, h / 2, { strength: 0.5, color: "#ffe9b0" });
  }

  update(dt) {
    const d = clamp(Number(dt) || 16, 0, 50);
    this.flash = Math.max(0, this.flash - d * 0.0014);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life += d;
      if (p.life >= p.max) {
        this.items.splice(i, 1);
        continue;
      }
      if (p.type === "petal" || p.type === "spark" || p.type === "mote" || p.type === "shard") {
        p.vy += (p.g || 0) * d;
        p.x += p.vx * d;
        p.y += p.vy * d;
        if (p.vr) p.rot += p.vr * d;
      }
    }
  }

  draw(ctx) {
    for (const p of this.items) {
      const t = p.life / p.max;
      const fade = p.type === "ring" ? 1 - t : Math.min(1, (1 - t) * 2.4);
      const alpha = (p.alpha == null ? 1 : p.alpha) * fade;
      if (alpha <= 0.01) continue;
      if (p.type === "ring") {
        const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - t, 2.2));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width * (1 - t * 0.55);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, r), 0, TAU);
        ctx.stroke();
        ctx.restore();
      } else if (p.type === "petal") {
        drawPetal(ctx, {
          x: p.x, y: p.y, len: p.size * 1.5, wid: p.size * 0.9,
          rot: p.rot, color: p.color, base: rgba(darken(p.color, 0.16), alpha),
          mid: rgba(p.color, alpha), tip: rgba(lighten(p.color, 0.35), alpha),
          rim: rgba(darken(p.color, 0.3), alpha * 0.5), alpha
        });
      } else if (p.type === "spark") {
        drawSparkle(ctx, p.x, p.y, p.size, p.color, alpha, p.rot);
      } else if (p.type === "mote") {
        glow(ctx, p.x, p.y, p.size * 2.4, p.color, alpha * 0.55);
      } else if (p.type === "shard") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha * 0.9;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.4, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.4, 0);
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.restore();
      } else if (p.type === "text") {
        const rise = p.drift * t;
        ctx.save();
        ctx.globalAlpha = Math.min(1, alpha * 1.5);
        ctx.font = "700 " + p.size + "px " + SERIF;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = p.size * 0.13;
        ctx.strokeStyle = "rgba(4,14,9,0.55)";
        ctx.strokeText(p.text, p.x, p.y + rise);
        ctx.fillStyle = p.color;
        ctx.shadowColor = "rgba(255,230,160,0.55)";
        ctx.shadowBlur = p.size * 0.5;
        ctx.fillText(p.text, p.x, p.y + rise);
        ctx.restore();
      }
    }
    if (this.flash > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = this.flash;
      const g = ctx.createRadialGradient(ctx.canvas.width / 2, ctx.canvas.height / 2, 0, ctx.canvas.width / 2, ctx.canvas.height / 2, ctx.canvas.width * 0.7);
      g.addColorStop(0, p(this.flashColor, 0.8));
      g.addColorStop(0.6, p(this.flashColor, 0.18));
      g.addColorStop(1, p(this.flashColor, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
  }
}

function p(color, alpha) {
  return rgba(color, alpha);
}

export default FxLayer;
