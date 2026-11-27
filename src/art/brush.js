/**
 * AURELIA · 绘图笔刷库
 * ------------------------------------------------------------------
 * 所有美术均由 Canvas 2D 程序化绘制，不依赖外部贴图：
 *   · 宝石花瓣 / 藤叶 / 金丝卷草 / 浮雕文字 / 玻璃高光
 *   · 确定性随机（mulberry32），保证每次生成完全一致
 *
 * 坐标约定：调用方给出中心点与尺寸；笔刷只负责「画得足够精细」。
 */

export const TAU = Math.PI * 2;
export const SERIF =
  '"Bookman Old Style","Palatino Linotype","Baskerville Old Face",Palatino,Georgia,"Songti SC","Noto Serif SC",serif';
export const SANS =
  '"Segoe UI","Nunito Sans","Noto Sans SC","Helvetica Neue",Arial,sans-serif';

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
export function easeOutCubic(t) {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}
export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
export function easeOutBack(t, overshoot = 1.7) {
  const x = clamp(t, 0, 1) - 1;
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
}

/* ------------------------------- 颜色 ------------------------------- */

const HEX_RE = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i;

export function hexToRgb(hex) {
  const src = String(hex || "").trim();
  /* 允许传入 lighten()/darken()/mixHex() 产出的 rgb() 字符串，
     否则 rgba(rgb(...), a) 会被解析成黑色，整幅画的暗部会发死。 */
  if (src.startsWith("rgb")) {
    const m = src.match(/rgba?\(([^)]+)\)/i);
    if (m) {
      const parts = m[1].split(",").map((v) => parseFloat(v));
      return { r: parts[0] || 0, g: parts[1] || 0, b: parts[2] || 0 };
    }
  }
  const m = HEX_RE.exec(src);
  if (m) return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
  const short = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(String(hex || "").trim());
  if (short) {
    return {
      r: parseInt(short[1] + short[1], 16),
      g: parseInt(short[2] + short[2], 16),
      b: parseInt(short[3] + short[3], 16)
    };
  }
  return { r: 0, g: 0, b: 0 };
}

export function rgba(color, alpha) {
  const c = hexToRgb(color);
  return "rgba(" + c.r + "," + c.g + "," + c.b + "," + clamp(Number(alpha), 0, 1) + ")";
}

export function lighten(hex, amt) {
  const c = hexToRgb(hex);
  const k = clamp(amt, 0, 2);
  const f = (v) => Math.round(clamp(k <= 1 ? v + (255 - v) * k : v * (2 - k), 0, 255));
  return "rgb(" + f(c.r) + "," + f(c.g) + "," + f(c.b) + ")";
}

export function darken(hex, amt) {
  const c = hexToRgb(hex);
  const k = 1 - clamp(amt, 0, 1);
  return "rgb(" + Math.round(c.r * k) + "," + Math.round(c.g * k) + "," + Math.round(c.b * k) + ")";
}

export function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = clamp(t, 0, 1);
  return (
    "rgb(" +
    Math.round(lerp(ca.r, cb.r, k)) + "," +
    Math.round(lerp(ca.g, cb.g, k)) + "," +
    Math.round(lerp(ca.b, cb.b, k)) + ")"
  );
}

/* ------------------------------- 画布 / 随机 ------------------------------- */

export function makeCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return { canvas, ctx: canvas.getContext("2d") };
}

export function hashStr(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32：轻量、确定、跨浏览器一致 */
export function rngFrom(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- 路径 ------------------------------- */

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(Math.abs(r), Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 扇贝形（珠宝托座）路径：椭圆基底 + 边缘连续圆瓣 */
export function scallopPath(ctx, cx, cy, rx, ry, lobes = 16, depth = 0.08) {
  const step = TAU / lobes;
  ctx.beginPath();
  for (let i = 0; i < lobes; i++) {
    const a0 = i * step - Math.PI / 2;
    const a1 = a0 + step;
    const wobble = 1 + (i % 2 === 0 ? depth : -depth * 0.4);
    const x0 = cx + Math.cos(a0) * rx * wobble;
    const y0 = cy + Math.sin(a0) * ry * wobble;
    const x1 = cx + Math.cos(a1) * rx * wobble;
    const y1 = cy + Math.sin(a1) * ry * wobble;
    if (i === 0) ctx.moveTo(x0, y0);
    const mx = (x0 + x1) / 2 + Math.cos((a0 + a1) / 2) * rx * depth * 0.9;
    const my = (y0 + y1) / 2 + Math.sin((a0 + a1) / 2) * ry * depth * 0.9;
    ctx.quadraticCurveTo(mx, my, x1, y1);
  }
  ctx.closePath();
}

/** 花瓣：基点在手心，尖端朝 -y */
export function petalPath(ctx, len, wid, curl = 0, notch = 0) {
  const w = wid / 2;
  const tip = -len;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(w, tip * 0.18, w * (0.92 + curl), tip * 0.74, notch * w * 0.5, tip);
  if (notch) ctx.quadraticCurveTo(0, tip + len * 0.055, -notch * w * 0.5, tip);
  ctx.bezierCurveTo(-w * (0.92 - curl), tip * 0.74, -w, tip * 0.18, 0, 0);
  ctx.closePath();
}

/** 叶片：尖头椭圆，带中脉弯曲 */
export function leafPath(ctx, len, wid, bend = 0.28) {
  const w = wid / 2;
  const tipX = len * bend;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(w * 0.9, -len * 0.22, w * 0.75 + tipX * 0.4, -len * 0.72, tipX, -len);
  ctx.bezierCurveTo(-w * 0.75 + tipX * 0.4, -len * 0.72, -w * 0.9, -len * 0.22, 0, 0);
  ctx.closePath();
}

export function drawPetal(ctx, opts) {
  const o = opts;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.rot || 0);
  petalPath(ctx, o.len, o.wid, o.curl || 0, o.notch || 0);
  const g = ctx.createLinearGradient(0, 0, 0, -o.len);
  g.addColorStop(0, o.base || rgba(o.color || "#ffffff", 0.95));
  g.addColorStop(0.55, o.mid || o.color || "#ffffff");
  g.addColorStop(1, o.tip || lighten(o.color || "#ffffff", 0.24));
  ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
  ctx.fillStyle = o.gradient === false ? o.color : g;
  ctx.fill();
  if (o.rim) {
    ctx.lineWidth = o.rimWidth || Math.max(0.6, o.len * 0.018);
    ctx.strokeStyle = o.rim;
    ctx.stroke();
  }
  if (o.vein) {
    ctx.beginPath();
    ctx.moveTo(0, -o.len * 0.08);
    ctx.quadraticCurveTo(o.len * 0.035, -o.len * 0.5, (o.curl || 0) * o.len * 0.4, -o.len * 0.82);
    ctx.lineWidth = Math.max(0.5, o.len * 0.014);
    ctx.strokeStyle = o.vein;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLeaf(ctx, opts) {
  const o = opts;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.rot || 0);
  leafPath(ctx, o.len, o.wid, o.bend == null ? 0.28 : o.bend);
  const g = ctx.createLinearGradient(0, 0, 0, -o.len);
  g.addColorStop(0, o.base || darken(o.color || "#3c7a52", 0.18));
  g.addColorStop(0.65, o.color || "#3c7a52");
  g.addColorStop(1, o.tip || lighten(o.color || "#3c7a52", 0.24));
  ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
  ctx.fillStyle = g;
  ctx.fill();
  if (o.rim) {
    ctx.lineWidth = o.rimWidth || Math.max(0.5, o.len * 0.015);
    ctx.strokeStyle = o.rim;
    ctx.stroke();
  }
  if (o.vein !== false) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo((o.bend || 0) * o.len * 0.3, -o.len * 0.5, (o.bend || 0) * o.len, -o.len * 0.92);
    ctx.lineWidth = Math.max(0.5, o.len * 0.014);
    ctx.strokeStyle = o.vein || rgba(lighten(o.color || "#3c7a52", 0.4), 0.5);
    ctx.stroke();
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const px = (o.bend || 0) * o.len * t * 0.9;
      const py = -o.len * t;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + o.wid * 0.24, py - o.len * 0.06, px + o.wid * 0.36, py - o.len * 0.12);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------- 光 / 宝石 ------------------------------- */

export function glow(ctx, x, y, r, color, alpha = 0.5, stops) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(0.1, r));
  const c = hexToRgb(color);
  const a = alpha;
  if (stops) {
    for (const [t, al] of stops) g.addColorStop(t, "rgba(" + c.r + "," + c.g + "," + c.b + "," + al + ")");
  } else {
    g.addColorStop(0, "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")");
    g.addColorStop(0.45, "rgba(" + c.r + "," + c.g + "," + c.b + "," + a * 0.42 + ")");
    g.addColorStop(1, "rgba(" + c.r + "," + c.g + "," + c.b + ",0)");
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, r), 0, TAU);
  ctx.fill();
}

export function goldGradient(ctx, x0, y0, x1, y1, bright = 1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#6f4f1c");
  g.addColorStop(0.18, "#c39a4e");
  g.addColorStop(0.36, lighten("#ffe6a6", 0.1 * bright));
  g.addColorStop(0.55, "#e8c476");
  g.addColorStop(0.76, "#a67c33");
  g.addColorStop(1, "#5f4318");
  return g;
}

export function drawSparkle(ctx, x, y, r, color = "#fff6cc", alpha = 1, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.6);
  g.addColorStop(0, rgba(color, 0.9));
  g.addColorStop(0.35, rgba(color, 0.28));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba(color, 0.95);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 切面宝石：深色托座 + 放射体色 + 顶部刻面 + 星芒。
 * rx/ry 允许椭圆，用于镶嵌在边框或花心。
 */
export function drawGem(ctx, x, y, rx, ry, color, opts = {}) {
  const o = opts;
  const r = Math.min(rx, ry);
  ctx.save();
  ctx.translate(x, y);
  if (o.glow) glow(ctx, 0, 0, r * 2.7, color, 0.36);
  /* 托座 */
  ctx.beginPath();
  ctx.ellipse(0, r * 0.08, rx * 1.05, ry * 1.05, 0, 0, TAU);
  ctx.fillStyle = o.setting || "rgba(20,14,4,0.72)";
  ctx.fill();
  /* 宝石体 */
  const g = ctx.createRadialGradient(-rx * 0.28, -ry * 0.32, r * 0.06, 0, 0, Math.max(rx, ry) * 1.1);
  g.addColorStop(0, lighten(color, 0.55));
  g.addColorStop(0.28, lighten(color, 0.16));
  g.addColorStop(0.72, color);
  g.addColorStop(1, darken(color, 0.42));
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(0.6, r * 0.06);
  ctx.strokeStyle = rgba(darken(color, 0.5), 0.8);
  ctx.stroke();
  /* 刻面 */
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(-rx * 0.7, -ry * 0.12);
  ctx.lineTo(-rx * 0.18, -ry * 0.72);
  ctx.lineTo(rx * 0.42, -ry * 0.52);
  ctx.lineTo(rx * 0.68, ry * 0.06);
  ctx.lineTo(rx * 0.12, ry * 0.66);
  ctx.lineTo(-rx * 0.54, ry * 0.4);
  ctx.closePath();
  ctx.fillStyle = rgba("#ffffff", 0.14);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-rx * 0.18, -ry * 0.72);
  ctx.lineTo(rx * 0.42, -ry * 0.52);
  ctx.lineTo(rx * 0.68, ry * 0.06);
  ctx.lineTo(rx * 0.12, ry * 0.66);
  ctx.lineTo(rx * 0.06, -ry * 0.08);
  ctx.closePath();
  ctx.fillStyle = rgba("#ffffff", 0.08);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-rx * 0.54, ry * 0.4);
  ctx.lineTo(rx * 0.12, ry * 0.66);
  ctx.lineTo(rx * 0.06, -ry * 0.08);
  ctx.closePath();
  ctx.fillStyle = rgba("#02110c", 0.16);
  ctx.fill();
  /* 高光 */
  ctx.beginPath();
  ctx.ellipse(-rx * 0.3, -ry * 0.38, rx * 0.26, ry * 0.16, -0.5, 0, TAU);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fill();
  ctx.restore();
  if (o.sparkle !== false) {
    drawSparkle(ctx, rx * 0.32, -ry * 0.46, r * 0.34, "#fffbe6", 0.9, 0.3);
  }
  ctx.restore();
}

/* ------------------------------- 金丝卷草 ------------------------------- */

/** 一枚卷草角饰：几条贝塞尔藤线 + 叶片 + 圆珠，占据 size×size 的角 */
export function drawFiligreeCorner(ctx, x, y, size, flipX, flipY, color, alpha = 0.9, lw = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  const s = size;
  const w = Math.max(0.7, size * 0.022 * lw);
  /* 主藤 */
  ctx.beginPath();
  ctx.lineWidth = w * 1.5;
  ctx.moveTo(s * 0.03, s * 0.82);
  ctx.bezierCurveTo(s * 0.12, s * 0.35, s * 0.34, s * 0.12, s * 0.78, s * 0.06);
  ctx.stroke();
  /* 内卷 */
  ctx.beginPath();
  ctx.lineWidth = w;
  ctx.moveTo(s * 0.2, s * 0.56);
  ctx.bezierCurveTo(s * 0.5, s * 0.52, s * 0.55, s * 0.26, s * 0.36, s * 0.2);
  ctx.bezierCurveTo(s * 0.22, s * 0.16, s * 0.18, s * 0.3, s * 0.3, s * 0.34);
  ctx.stroke();
  /* 外卷 */
  ctx.beginPath();
  ctx.lineWidth = w * 0.8;
  ctx.moveTo(s * 0.64, s * 0.06);
  ctx.bezierCurveTo(s * 0.88, s * 0.12, s * 0.92, s * 0.34, s * 0.76, s * 0.4);
  ctx.bezierCurveTo(s * 0.66, s * 0.43, s * 0.62, s * 0.34, s * 0.7, s * 0.3);
  ctx.stroke();
  /* 叶片 */
  const leaf = (lx, ly, len, rot, a) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha * a;
    ctx.fillStyle = color;
    leafPath(ctx, len, len * 0.42, 0.2);
    ctx.fill();
    ctx.restore();
  };
  leaf(s * 0.3, s * 0.72, s * 0.16, -0.9, 0.75);
  leaf(s * 0.47, s * 0.14, s * 0.14, 0.6, 0.7);
  leaf(s * 0.12, s * 0.5, s * 0.12, -0.3, 0.55);
  /* 珠点 */
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  for (const [px, py, pr] of [
    [s * 0.06, s * 0.88, s * 0.026],
    [s * 0.52, s * 0.05, s * 0.022],
    [s * 0.86, s * 0.19, s * 0.018],
    [s * 0.02, s * 0.64, s * 0.016]
  ]) {
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0.5, pr), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** 月桂/藤叶弧：用于边框和中轴装饰 */
export function drawLaurelArc(ctx, cx, cy, rx, ry, a0, a1, leaves, color, alpha = 1, leafScale = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.6, rx * 0.012);
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const a = lerp(a0, a1, t);
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (let i = 0; i < leaves; i++) {
    const t = (i + 0.5) / leaves;
    const a = lerp(a0, a1, t);
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    const len = Math.min(rx, ry) * 0.15 * leafScale;
    const outward = a + Math.PI / 2 + (i % 2 ? 0.5 : -0.5);
    drawLeaf(ctx, {
      x, y, len, wid: len * 0.45, rot: outward + Math.PI / 2,
      color, vein: false, alpha: 0.8
    });
  }
  ctx.restore();
}

/* ------------------------------- 玻璃 / 质感 ------------------------------- */

export function drawSheen(ctx, x, y, w, h, r, alpha = 0.1) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.globalCompositeOperation = "screen";
  const g = ctx.createLinearGradient(x, y, x + w * 0.72, y + h);
  g.addColorStop(0, "rgba(255,255,255," + alpha * 1.5 + ")");
  g.addColorStop(0.28, "rgba(255,255,255," + alpha * 0.35 + ")");
  g.addColorStop(0.42, "rgba(255,255,255,0)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  /* 斜向玻璃条 */
  ctx.beginPath();
  ctx.moveTo(x - w * 0.1, y + h * 0.72);
  ctx.lineTo(x + w * 0.42, y - h * 0.1);
  ctx.lineTo(x + w * 0.54, y - h * 0.1);
  ctx.lineTo(x + w * 0.02, y + h * 0.82);
  ctx.closePath();
  ctx.fillStyle = "rgba(255,255,255," + alpha * 0.55 + ")";
  ctx.fill();
  ctx.restore();
}

export function drawGrain(ctx, x, y, w, h, count, rng, light = "rgba(255,255,255,0.05)", dark = "rgba(0,0,0,0.08)") {
  for (let i = 0; i < count; i++) {
    const px = x + rng() * w;
    const py = y + rng() * h;
    const r = 0.4 + rng() * 1.4;
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }
}

/** 细密年轮/水波纹理：若干极低对比的圆弧，让大面积色块不死板 */
export function drawContourTexture(ctx, x, y, w, h, rng, count, color = "rgba(255,255,255,0.035)") {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  for (let i = 0; i < count; i++) {
    const cx = x + rng() * w;
    const cy = y + rng() * h;
    const r = Math.min(w, h) * (0.08 + rng() * 0.26);
    ctx.lineWidth = 0.6 + rng() * 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, rng() * TAU, rng() * TAU + 0.6 + rng() * 1.4);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------- 浮雕文字 ------------------------------- */

/**
 * 中心对齐的浮雕文字。ink 为主色，highlight 在左上，
 * 底部叠一层暗影，读起来像刻在宝石上。
 */
export function drawEngravedText(ctx, text, cx, cy, opts = {}) {
  const o = opts;
  const size = o.size || 40;
  ctx.save();
  ctx.font = (o.weight || 700) + " " + size + "px " + (o.font || SERIF);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const str = String(text);
  const s = o.scale || 1;
  ctx.translate(cx, cy);
  if (s !== 1) ctx.scale(s, s);
  ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
  if (o.glow) {
    ctx.shadowColor = o.glow;
    ctx.shadowBlur = size * 0.36;
  }
  if (o.highlight) {
    ctx.fillStyle = o.highlight;
    ctx.fillText(str, -size * 0.035, -size * 0.055);
  }
  if (o.shadow) {
    ctx.shadowColor = "transparent";
    ctx.fillStyle = o.shadow;
    ctx.fillText(str, size * 0.035, size * 0.06);
  }
  if (o.stroke) {
    ctx.lineJoin = "round";
    ctx.lineWidth = o.strokeWidth || size * 0.05;
    ctx.strokeStyle = o.stroke;
    ctx.strokeText(str, 0, 0);
  }
  ctx.fillStyle = o.ink || "#ffffff";
  ctx.fillText(str, 0, 0);
  ctx.restore();
}

/** 字母间距均匀的文字（Canvas 无 letterSpacing 时的兼容实现） */
export function drawSpacedText(ctx, text, cx, cy, spacing, opts = {}) {
  const o = opts;
  const size = o.size || 12;
  ctx.save();
  ctx.font = (o.weight || 600) + " " + size + "px " + (o.font || SANS);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  const chars = Array.from(String(text));
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  let x = cx - total / 2;
  ctx.fillStyle = o.color || "#fff";
  ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x + widths[i] / 2, cy);
    x += widths[i] + spacing;
  }
  ctx.restore();
}

/** 适合数值的面板：金线 + 深底 + 内阴影 */
export function drawPlaque(ctx, x, y, w, h, r, opts = {}) {
  const o = opts;
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, o.top || "rgba(10,28,20,0.92)");
  g.addColorStop(1, o.bottom || "rgba(4,14,10,0.96)");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = o.borderWidth || 1.2;
  ctx.strokeStyle = o.border || "rgba(232,196,118,0.4)";
  ctx.stroke();
  if (o.inner !== false) {
    roundRect(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(1, r - 2));
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = o.innerColor || "rgba(255,230,166,0.12)";
    ctx.stroke();
  }
  ctx.restore();
}
