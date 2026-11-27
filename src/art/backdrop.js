/**
 * AURELIA · 月夜温室背景
 * ------------------------------------------------------------------
 * 一张完全由代码绘制的「新艺术运动玻璃暖房」：
 *   月色 → 尖拱玻璃墙 → 垂落的紫藤 → 苔石地面 → 宝石喷泉 → 前景蕨影
 * 同一个 paintConservatory() 既用于菜单主视觉（导出 keyart.jpg），
 * 也用于游戏页背景；AmbientLayer 在其上叠加飘尘与花瓣。
 *
 * 画面遵循「左静右动」：左侧留给标题与操作，视觉重心在右上月光、
 * 中部喷泉与右侧花瓮，避免 UI 压在细节最密的地方。
 */

import {
  TAU, SERIF, SANS, rgba, lighten, darken, mixHex, makeCanvas, rngFrom, hashStr,
  roundRect, petalPath, drawPetal, drawLeaf, drawGem, drawSparkle, glow,
  goldGradient, drawFiligreeCorner, drawLaurelArc, drawSpacedText, drawGrain,
  drawContourTexture, scallopPath, clamp, lerp, drawSheen
} from "./brush.js";

/* 基础色板 —— 与 game.config.js THEME 同源 */
const INK = "#04110c";
const EMERALD = "#0a2a20";
const JADE = "#1f5b45";
const GOLD = "#e8c476";
const GOLD_HI = "#ffe6a6";
const MOON = "#d8f6ea";

/* ------------------------------- 元素 ------------------------------- */

function glassArchPath(ctx, x, y, w, h, point = 0.16) {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y - h * point * 0.12);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function paintMoon(ctx, x, y, r, rng) {
  /* 月晕：收紧，让月轮有清晰边缘 */
  glow(ctx, x, y, r * 4.6, "#bfe9dc", 0.12);
  glow(ctx, x, y, r * 2.2, "#e7fff4", 0.2);
  const halo = ctx.createRadialGradient(x, y, r * 0.94, x, y, r * 1.36);
  halo.addColorStop(0, "rgba(255,255,244,0.3)");
  halo.addColorStop(0.6, "rgba(206,246,232,0.08)");
  halo.addColorStop(1, "rgba(206,246,232,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.36, 0, TAU);
  ctx.fill();

  const disc = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  disc.addColorStop(0, "#fffdf0");
  disc.addColorStop(0.55, "#f4f2dc");
  disc.addColorStop(0.86, "#d8e8d5");
  disc.addColorStop(1, "#a8c7ba");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  /* 月海斑纹 */
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  for (let i = 0; i < 14; i++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng()) * r * 0.85;
    const cr = r * (0.04 + rng() * 0.13);
    ctx.fillStyle = "rgba(132,164,152," + (0.04 + rng() * 0.1) + ")";
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * rr, y + Math.sin(a) * rr, cr, cr * (0.6 + rng() * 0.6), a, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,240,0.5)";
  ctx.lineWidth = Math.max(1, r * 0.012);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.97, Math.PI * 1.08, Math.PI * 1.55);
  ctx.stroke();
}

function starField(ctx, W, H, rng, count) {
  for (let i = 0; i < count; i++) {
    const x = rng() * W;
    const y = rng() * H * 0.52;
    const r = rng() * 1.3 + 0.2;
    const a = 0.15 + rng() * 0.6;
    ctx.fillStyle = "rgba(220,255,250," + a + ")";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    if (r > 1.05) {
      ctx.strokeStyle = "rgba(220,255,250," + a * 0.4 + ")";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(x - r * 3, y);
      ctx.lineTo(x + r * 3, y);
      ctx.moveTo(x, y - r * 3);
      ctx.lineTo(x, y + r * 3);
      ctx.stroke();
    }
  }
}

function lattice(ctx, x, y, w, h, step, alpha) {
  ctx.save();
  glassArchPath(ctx, x, y, w, h);
  ctx.clip();
  ctx.beginPath();
  for (let d = -h; d < w + h; d += step) {
    ctx.moveTo(x + d, y + h);
    ctx.lineTo(x + d + h, y);
    ctx.moveTo(x + d, y);
    ctx.lineTo(x + d + h, y + h);
  }
  /* 铅条：暗芯 + 冷光棱线 */
  ctx.strokeStyle = "rgba(6,20,13," + (alpha * 0.9) + ")";
  ctx.lineWidth = Math.max(1.1, step * 0.075);
  ctx.stroke();
  ctx.strokeStyle = "rgba(185,232,204,0.2)";
  ctx.lineWidth = Math.max(0.5, step * 0.022);
  ctx.stroke();
  /* 菱形铅条交点的鎏金结点 */
  ctx.fillStyle = "rgba(240,208,132," + (alpha * 0.8) + ")";
  for (let gy = 0; gy < h; gy += step) {
    for (let gx = 0; gx < w + step; gx += step) {
      const px = x + ((gx + (gy / step % 2 ? step / 2 : 0)) % (w + step));
      const py = y + gy;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.55, step * 0.04), 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 彩绘玻璃里的层叠花冠：外九瓣、内六瓣、金蕊 */
function glassBloom(ctx, cx, cy, r, colors, rng) {
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.5);
  halo.addColorStop(0, rgba(colors[0], 0.34));
  halo.addColorStop(0.5, rgba(colors[1], 0.16));
  halo.addColorStop(1, rgba(colors[1], 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.5, 0, TAU);
  ctx.fill();
  /* 外九瓣 */
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.18;
    drawPetal(ctx, {
      x: cx + Math.cos(a) * r * 0.36,
      y: cy + Math.sin(a) * r * 0.36,
      len: r * 0.98, wid: r * 0.56, rot: a + Math.PI / 2,
      base: rgba(darken(colors[1], 0.25), 0.92),
      mid: rgba(colors[1], 0.88),
      tip: rgba(colors[0], 0.95),
      color: colors[1], alpha: 0.92,
      rim: "rgba(6,22,14,0.55)",
      vein: rgba(lighten(colors[0], 0.3), 0.35)
    });
  }
  /* 内六瓣 */
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU - 0.1;
    drawPetal(ctx, {
      x: cx + Math.cos(a) * r * 0.16,
      y: cy + Math.sin(a) * r * 0.16,
      len: r * 0.58, wid: r * 0.36, rot: a + Math.PI / 2,
      base: rgba(darken(colors[2], 0.18), 0.95),
      mid: rgba(colors[0], 0.92),
      tip: rgba(colors[2], 0.96),
      color: colors[0], alpha: 0.93,
      rim: "rgba(10,30,20,0.4)",
      vein: "rgba(255,255,240,0.28)"
    });
  }
  /* 金蕊 */
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    ctx.fillStyle = "rgba(255,232,160,0.85)";
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2, r * 0.035, 0, TAU);
    ctx.fill();
  }
  const core = ctx.createRadialGradient(cx - r * 0.05, cy - r * 0.05, 0, cx, cy, r * 0.2);
  core.addColorStop(0, "#fffbe8");
  core.addColorStop(0.6, "#f0d18a");
  core.addColorStop(1, "#8a6428");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.18, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(18,40,26,0.5)";
  ctx.lineWidth = Math.max(0.8, r * 0.04);
  ctx.stroke();
}

/** 窗内的彩绘玻璃藤蔓：让每扇窗都有独立的植物纹样 */
function stainedVine(ctx, x, y, w, h, warm, rng) {
  ctx.save();
  glassArchPath(ctx, x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = 0.82;
  const cx = x + w * (0.42 + rng() * 0.16);
  const sway = w * (0.1 + rng() * 0.08);
  const topY = y + h * (0.24 + rng() * 0.08);
  /* 主藤 */
  ctx.strokeStyle = "rgba(18,54,38,0.85)";
  ctx.lineWidth = Math.max(2, w * 0.022);
  ctx.beginPath();
  ctx.moveTo(cx, y + h * 1.02);
  ctx.bezierCurveTo(cx - sway, y + h * 0.8, cx + sway, y + h * 0.52, cx, topY);
  ctx.stroke();
  ctx.strokeStyle = "rgba(150,220,185,0.24)";
  ctx.lineWidth = Math.max(0.8, w * 0.007);
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.006, y + h * 1.02);
  ctx.bezierCurveTo(cx - sway - w * 0.006, y + h * 0.8, cx + sway - w * 0.006, y + h * 0.52, cx - w * 0.006, topY);
  ctx.stroke();

  /* 叶片 */
  const leafCols = warm > 0.3
    ? ["#6f7f3c", "#9aa451", "#4f6a34"]
    : ["#2f725c", "#4b9a7c", "#245c4a"];
  for (let i = 0; i < 10; i++) {
    const t = 0.12 + i * 0.083;
    const lx = cx + Math.sin(t * 7.2) * sway * (0.6 + t * 0.5) + (i % 2 ? -1 : 1) * w * 0.08;
    const ly = y + h * (1 - t);
    drawLeaf(ctx, {
      x: lx, y: ly, len: w * (0.11 + rng() * 0.05), wid: w * (0.042 + rng() * 0.02),
      rot: (i % 2 ? 0.8 : -0.8) + Math.sin(i) * 0.4,
      color: leafCols[i % 3], alpha: 0.7, vein: "rgba(210,245,220,0.3)", bend: 0.3
    });
  }
  /* 若隐若现的远枝 */
  ctx.strokeStyle = "rgba(40,90,66,0.4)";
  ctx.lineWidth = Math.max(1, w * 0.01);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx, y + h * (0.62 - i * 0.12));
    ctx.quadraticCurveTo(cx + (i % 2 ? 1 : -1) * w * 0.18, y + h * (0.52 - i * 0.12), cx + (i % 2 ? 1 : -1) * w * 0.3, y + h * (0.38 - i * 0.1));
    ctx.stroke();
  }

  /* 三朵主花与两枚花苞 */
  const bloomCols = warm > 0.3
    ? [
        ["#fff1c4", "#e2b461", "#fff9e2"],
        ["#ffd9c6", "#d98b68", "#fff0e6"],
        ["#f4e2a0", "#c19a45", "#fff8dc"]
      ]
    : [
        ["#e6fff4", "#8fd8b8", "#fbfffd"],
        ["#e2d6ff", "#a08ad4", "#f6f0ff"],
        ["#ffe9b5", "#d6ab58", "#fff8de"]
      ];
  const spots = [
    [0.5, 0.58, 1.08], [0.28, 0.44, 0.8], [0.72, 0.36, 0.86]
  ];
  spots.forEach(([ox, oy, sc], i) => {
    const bx = x + w * ox + (rng() - 0.5) * w * 0.06;
    const by = y + h * oy + (rng() - 0.5) * h * 0.03;
    const r = w * 0.12 * sc;
    glassBloom(ctx, bx, by, r, bloomCols[i], rng);
    ctx.strokeStyle = "rgba(8,26,17,0.55)";
    ctx.lineWidth = Math.max(1, w * 0.008);
    ctx.beginPath();
    ctx.arc(bx, by, r * 1.5, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(200,245,220,0.14)";
    ctx.lineWidth = Math.max(0.6, w * 0.004);
    ctx.beginPath();
    ctx.arc(bx, by, r * 1.56, 0, TAU);
    ctx.stroke();
  });
  for (const [ox, oy] of [[0.38, 0.72], [0.63, 0.68]]) {
    const bx = x + w * ox;
    const by = y + h * oy;
    drawLeaf(ctx, { x: bx, y: by, len: w * 0.06, wid: w * 0.025, rot: -0.4, color: leafCols[0], alpha: 0.7, vein: false });
    drawPetal(ctx, {
      x: bx, y: by - w * 0.02, len: w * 0.05, wid: w * 0.025, rot: -0.5,
      color: bloomCols[0][1], base: rgba(bloomCols[0][1], 0.8), mid: rgba(bloomCols[0][0], 0.9), tip: rgba(bloomCols[0][2], 0.9),
      alpha: 0.8, rim: "rgba(10,30,20,0.4)"
    });
  }
  /* 玻璃气泡 */
  for (let i = 0; i < 26; i++) {
    const bx = x + rng() * w;
    const by = y + rng() * h;
    ctx.fillStyle = "rgba(210,255,240," + (0.025 + rng() * 0.06) + ")";
    ctx.beginPath();
    ctx.arc(bx, by, 1 + rng() * w * 0.018, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function archWindow(ctx, x, y, w, h, opts, rng) {
  const o = opts || {};
  const warm = o.warm || 0;
  ctx.save();
  /* 半透明的夜色玻璃：月光与星空能透进室内 */
  glassArchPath(ctx, x, y, w, h);
  const sky = ctx.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, "rgba(9,44,40,0.52)");
  sky.addColorStop(0.42, "rgba(14,58,50,0.42)");
  sky.addColorStop(0.8, "rgba(9,38,31,0.56)");
  sky.addColorStop(1, "rgba(5,22,16,0.76)");
  ctx.fillStyle = sky;
  ctx.fill();
  ctx.clip();
  /* 窗外远景树影 */
  for (let i = 0; i < 9; i++) {
    const tx = x + rng() * w;
    const th = h * (0.4 + rng() * 0.38);
    const tw = w * (0.14 + rng() * 0.22);
    const g = ctx.createLinearGradient(tx, y + h - th, tx, y + h);
    g.addColorStop(0, "rgba(10,40,30,0.04)");
    g.addColorStop(1, "rgba(3,18,13,0.5)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(tx, y + h, tw, th, 0, Math.PI, TAU);
    ctx.fill();
  }
  /* 玻璃内部的纵向波纹 */
  for (let i = 0; i < 6; i++) {
    const bx = x + w * rng();
    const bw = w * (0.03 + rng() * 0.08);
    const bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    bg.addColorStop(0, "rgba(190,255,232,0)");
    bg.addColorStop(0.5, "rgba(190,255,232," + (0.012 + rng() * 0.024) + ")");
    bg.addColorStop(1, "rgba(190,255,232,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(bx, y, bw, h);
  }
  /* 暖窗光 */
  if (warm > 0) {
    const wg = ctx.createRadialGradient(x + w * 0.5, y + h * 0.62, 0, x + w * 0.5, y + h * 0.62, w * 0.8);
    wg.addColorStop(0, "rgba(255,214,140," + 0.24 * warm + ")");
    wg.addColorStop(0.55, "rgba(255,190,105," + 0.08 * warm + ")");
    wg.addColorStop(1, "rgba(255,180,90,0)");
    ctx.fillStyle = wg;
    ctx.fillRect(x, y, w, h);
  }
  /* 底部雾气 */
  const fog = ctx.createLinearGradient(0, y + h * 0.55, 0, y + h);
  fog.addColorStop(0, "rgba(6,22,16,0)");
  fog.addColorStop(1, "rgba(4,16,11,0.5)");
  ctx.fillStyle = fog;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  stainedVine(ctx, x, y, w, h, warm, rng);
  lattice(ctx, x, y, w, h, Math.max(11, w * 0.085), 0.62);

  /* 竖向铁窗棂与铸铁花结 */
  ctx.save();
  glassArchPath(ctx, x, y, w, h);
  ctx.clip();
  for (const bx of [0.335, 0.665]) {
    const vx = x + w * bx;
    const vg = ctx.createLinearGradient(vx - w * 0.012, 0, vx + w * 0.012, 0);
    vg.addColorStop(0, "rgba(5,16,10,0.65)");
    vg.addColorStop(0.35, "rgba(34,60,44,0.92)");
    vg.addColorStop(0.55, "rgba(126,156,124,0.55)");
    vg.addColorStop(1, "rgba(4,13,8,0.65)");
    ctx.fillStyle = vg;
    ctx.fillRect(vx - w * 0.012, y, w * 0.024, h);
    ctx.fillStyle = "rgba(232,196,118,0.24)";
    ctx.fillRect(vx + w * 0.004, y, w * 0.0026, h);
    for (let k = 0; k < 3; k++) {
      const ny = y + h * (0.4 + k * 0.17);
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * TAU;
        drawPetal(ctx, {
          x: vx, y: ny, len: w * 0.021, wid: w * 0.011, rot: a,
          color: "#a9853f", base: "#5a3f18", mid: "#a9853f", tip: "#e8c476",
          alpha: 0.7, rim: "rgba(10,16,8,0.4)"
        });
      }
      const cg = ctx.createRadialGradient(vx - 1, ny - 1, 0, vx, ny, w * 0.009);
      cg.addColorStop(0, "#fff2c4");
      cg.addColorStop(1, "#8a6428");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(vx, ny, w * 0.007, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  /* 玻璃反光 */
  ctx.save();
  glassArchPath(ctx, x, y, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = "screen";
  const sh = ctx.createLinearGradient(x, y, x + w, y + h);
  sh.addColorStop(0, "rgba(210,255,240,0.16)");
  sh.addColorStop(0.28, "rgba(210,255,240,0.03)");
  sh.addColorStop(0.58, "rgba(210,255,240,0)");
  sh.addColorStop(0.8, "rgba(210,255,240,0.09)");
  sh.addColorStop(1, "rgba(210,255,240,0)");
  ctx.fillStyle = sh;
  ctx.fillRect(x, y, w, h);
  for (const off of [0.16, 0.52]) {
    ctx.beginPath();
    ctx.moveTo(x + w * off, y + h);
    ctx.lineTo(x + w * (off + 0.17), y + h);
    ctx.lineTo(x + w * (off + 0.52), y);
    ctx.lineTo(x + w * (off + 0.35), y);
    ctx.closePath();
    ctx.fillStyle = "rgba(220,255,246,0.05)";
    ctx.fill();
  }
  ctx.restore();

  /* 石质窗套 */
  glassArchPath(ctx, x - w * 0.012, y - w * 0.012, w * 1.024, h + w * 0.024);
  const stone = ctx.createLinearGradient(x - w * 0.06, y, x + w * 0.06, y + h);
  stone.addColorStop(0, "#7e8f76");
  stone.addColorStop(0.22, "#52684f");
  stone.addColorStop(0.55, "#33493a");
  stone.addColorStop(0.82, "#1d3325");
  stone.addColorStop(1, "#0e1e15");
  ctx.strokeStyle = stone;
  ctx.lineWidth = Math.max(5, w * 0.062);
  ctx.stroke();
  ctx.strokeStyle = "rgba(8,20,13,0.75)";
  ctx.lineWidth = Math.max(1, w * 0.007);
  ctx.stroke();
  /* 石框外缘的冷光 */
  glassArchPath(ctx, x - w * 0.043, y - w * 0.043, w * 1.086, h + w * 0.03);
  ctx.strokeStyle = "rgba(190,220,190,0.13)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  /* 鎏金内框 */
  glassArchPath(ctx, x + w * 0.008, y + w * 0.008, w * 0.984, h - w * 0.01);
  ctx.strokeStyle = goldGradient(ctx, x, y, x + w, y + h, 0.8);
  ctx.lineWidth = Math.max(1.8, w * 0.018);
  ctx.stroke();
  /* 石框上的苔痕 */
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? x + w - w * 0.02 : x + w * 0.02;
    ctx.fillStyle = "rgba(96,142,90," + (0.1 + rng() * 0.14) + ")";
    ctx.beginPath();
    ctx.ellipse(side + (rng() - 0.5) * w * 0.02, y + h * (0.4 + rng() * 0.5), w * 0.014, w * 0.008, 0, 0, TAU);
    ctx.fill();
  }
  /* 拱心石：雕花石块 + 宝石 */
  const kx = x + w / 2;
  const ky = y + w * 0.018;
  ctx.beginPath();
  ctx.moveTo(kx - w * 0.05, ky - w * 0.012);
  ctx.quadraticCurveTo(kx - w * 0.062, ky + w * 0.06, kx - w * 0.03, ky + w * 0.09);
  ctx.lineTo(kx + w * 0.03, ky + w * 0.09);
  ctx.quadraticCurveTo(kx + w * 0.062, ky + w * 0.06, kx + w * 0.05, ky - w * 0.012);
  ctx.quadraticCurveTo(kx, ky - w * 0.045, kx - w * 0.05, ky - w * 0.012);
  ctx.closePath();
  const keyG = ctx.createLinearGradient(kx - w * 0.05, ky, kx + w * 0.05, ky);
  keyG.addColorStop(0, "#2a3f31");
  keyG.addColorStop(0.35, "#63795f");
  keyG.addColorStop(0.55, "#7e9477");
  keyG.addColorStop(0.8, "#425941");
  keyG.addColorStop(1, "#1a2c20");
  ctx.fillStyle = keyG;
  ctx.fill();
  drawLeaf(ctx, { x: kx - w * 0.014, y: ky + w * 0.05, len: w * 0.048, wid: w * 0.02, rot: -0.8, color: "#c9ab6c", alpha: 0.65, vein: false });
  drawLeaf(ctx, { x: kx + w * 0.014, y: ky + w * 0.05, len: w * 0.048, wid: w * 0.02, rot: 0.8 + Math.PI, color: "#a98b4f", alpha: 0.6, vein: false });
  drawGem(ctx, kx, ky + w * 0.038, w * 0.015, w * 0.018, "#a9f0cf", { sparkle: true, glow: false });

  /* 拱脚托座 */
  for (const dir of [-1, 1]) {
    const bx = dir < 0 ? x - w * 0.01 : x + w * 1.01;
    const by = y + h * 0.34;
    ctx.save();
    ctx.strokeStyle = "rgba(110,135,104,0.6)";
    ctx.lineWidth = Math.max(1.4, w * 0.012);
    ctx.beginPath();
    ctx.moveTo(bx, by - w * 0.06);
    ctx.bezierCurveTo(bx + dir * w * 0.035, by - w * 0.02, bx + dir * w * 0.05, by + w * 0.02, bx, by + w * 0.05);
    ctx.stroke();
    drawLeaf(ctx, { x: bx + dir * w * 0.026, y: by - w * 0.012, len: w * 0.055, wid: w * 0.022, rot: dir > 0 ? -0.7 : Math.PI + 0.7, color: "#7d9272", alpha: 0.5, vein: false });
    ctx.restore();
  }

  /* 攀爬在窗套上的常春藤 */
  ctx.save();
  ctx.strokeStyle = "rgba(52,96,60,0.7)";
  ctx.lineWidth = Math.max(1, w * 0.006);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.02, y + h * 0.9);
  ctx.bezierCurveTo(x - w * 0.04, y + h * 0.62, x + w * 0.1, y + h * 0.42, x + w * 0.05, y + h * 0.16);
  ctx.stroke();
  for (let i = 0; i < 11; i++) {
    const t = i / 11;
    const px = x + w * (0.03 + Math.sin(t * 4) * 0.055);
    const py = y + h * (0.9 - t * 0.74);
    drawLeaf(ctx, {
      x: px, y: py, len: w * (0.07 - t * 0.025), wid: w * 0.032,
      rot: (i % 2 ? 1.1 : -1.1), color: i % 2 ? "#2f5b3c" : "#3e6e48",
      alpha: 0.8, vein: false
    });
  }
  ctx.restore();
}

function wisteriaCluster(ctx, x, y, len, colors, rng, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  /* 藤 */
  ctx.strokeStyle = "rgba(60,92,58,0.65)";
  ctx.lineWidth = Math.max(1, len * 0.008);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + len * 0.05, y + len * 0.25, x - len * 0.08, y + len * 0.6, x + len * 0.02, y + len);
  ctx.stroke();
  const count = 14;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const px = x + Math.sin(i * 1.7) * len * 0.08 * (0.3 + t);
    const py = y + len * t * 0.94;
    const r = len * (0.052 - t * 0.024);
    const col = colors[i % colors.length];
    const g = ctx.createRadialGradient(px - r * 0.3, py - r * 0.3, 0, px, py, r);
    g.addColorStop(0, rgba(lighten(col, 0.4), 0.9));
    g.addColorStop(0.65, rgba(col, 0.85));
    g.addColorStop(1, rgba(darken(col, 0.2), 0.8));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.2, r, 0.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function lantern(ctx, x, y, len, scale = 1) {
  const s = scale;
  ctx.save();
  /* 吊链 */
  ctx.strokeStyle = "rgba(196,163,92,0.65)";
  ctx.lineWidth = Math.max(0.8, 1.2 * s);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + len);
  ctx.stroke();
  const ly = y + len;
  /* 光晕 */
  glow(ctx, x, ly + 18 * s, 60 * s, "#ffd98c", 0.2);
  /* 顶盖 */
  ctx.fillStyle = goldGradient(ctx, x - 14 * s, ly, x + 14 * s, ly + 22 * s, 1);
  ctx.beginPath();
  ctx.moveTo(x - 13 * s, ly);
  ctx.quadraticCurveTo(x, ly - 10 * s, x + 13 * s, ly);
  ctx.lineTo(x + 9 * s, ly + 5 * s);
  ctx.lineTo(x - 9 * s, ly + 5 * s);
  ctx.closePath();
  ctx.fill();
  /* 玻璃灯体 */
  const body = ctx.createLinearGradient(x, ly + 4 * s, x, ly + 34 * s);
  body.addColorStop(0, "rgba(255,240,190,0.9)");
  body.addColorStop(0.5, "rgba(255,203,118,0.75)");
  body.addColorStop(1, "rgba(186,116,48,0.55)");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x - 8 * s, ly + 5 * s);
  ctx.quadraticCurveTo(x - 13 * s, ly + 20 * s, x - 6 * s, ly + 32 * s);
  ctx.quadraticCurveTo(x, ly + 37 * s, x + 6 * s, ly + 32 * s);
  ctx.quadraticCurveTo(x + 13 * s, ly + 20 * s, x + 8 * s, ly + 5 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(88,54,18,0.7)";
  ctx.lineWidth = 1 * s;
  ctx.stroke();
  /* 灯芯 */
  glow(ctx, x, ly + 20 * s, 14 * s, "#fff2c0", 0.9);
  /* 底坠 */
  ctx.fillStyle = "rgba(210,175,102,0.9)";
  ctx.beginPath();
  ctx.arc(x, ly + 37 * s, 2.6 * s, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function fernPlanter(ctx, x, y, scale, rng, flip = false) {
  const s = scale;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  /* 盆影 */
  ctx.fillStyle = "rgba(1,8,5,0.4)";
  ctx.beginPath();
  ctx.ellipse(0, 4 * s, 64 * s, 12 * s, 0, 0, TAU);
  ctx.fill();
  /* 黄铜花瓮 */
  const urn = ctx.createLinearGradient(-38 * s, 0, 42 * s, 0);
  urn.addColorStop(0, "#4b3514");
  urn.addColorStop(0.25, "#9c7838");
  urn.addColorStop(0.45, "#e5c57f");
  urn.addColorStop(0.6, "#b4904a");
  urn.addColorStop(0.85, "#6b4c1e");
  urn.addColorStop(1, "#33240c");
  ctx.fillStyle = urn;
  ctx.beginPath();
  ctx.moveTo(-30 * s, 0);
  ctx.bezierCurveTo(-26 * s, -8 * s, -16 * s, -14 * s, -14 * s, -26 * s);
  ctx.lineTo(-18 * s, -44 * s);
  ctx.quadraticCurveTo(0, -52 * s, 18 * s, -44 * s);
  ctx.lineTo(14 * s, -26 * s);
  ctx.bezierCurveTo(16 * s, -14 * s, 26 * s, -8 * s, 30 * s, 0);
  ctx.closePath();
  ctx.fill();
  /* 瓮身浮雕叶片 */
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    drawLeaf(ctx, {
      x: Math.sin(a) * 16 * s, y: -12 * s, len: 16 * s, wid: 6 * s,
      rot: a * 0.6, color: "rgba(255,236,180,0.34)", alpha: 0.5, vein: false
    });
  }
  /* 瓮口 */
  ctx.fillStyle = "#2a1c0a";
  ctx.beginPath();
  ctx.ellipse(0, -44 * s, 19 * s, 5 * s, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = goldGradient(ctx, -18 * s, -48 * s, 18 * s, -40 * s, 0.8);
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.ellipse(0, -44 * s, 19 * s, 5 * s, 0, 0, TAU);
  ctx.stroke();
  /* 苔土 */
  ctx.fillStyle = "#15281a";
  ctx.beginPath();
  ctx.ellipse(0, -43.5 * s, 16 * s, 3.6 * s, 0, 0, TAU);
  ctx.fill();

  /* 蕨叶 */
  const fronds = 9;
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI / 2 + (i - (fronds - 1) / 2) * 0.34 + (rng() - 0.5) * 0.16;
    const len = (58 + rng() * 46) * s;
    const lean = Math.cos(a) * len * 0.4;
    const tipX = Math.sin(a) * len;
    const tipY = -44 * s - Math.cos(a) * len;
    ctx.strokeStyle = "rgba(70,116,74,0.9)";
    ctx.lineWidth = Math.max(0.8, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(0, -44 * s);
    ctx.bezierCurveTo(tipX * 0.2, -44 * s - len * 0.5, tipX * 0.8 + lean * 0.3, tipY + len * 0.15, tipX, tipY);
    ctx.stroke();
    const segs = 9;
    for (let j = 2; j < segs; j++) {
      const t = j / segs;
      const px = lerp(0, tipX, t) + Math.sin(t * 2.4) * lean * 0.12;
      const py = lerp(-44 * s, tipY, t);
      const ll = (16 - t * 8) * s;
      drawLeaf(ctx, {
        x: px, y: py, len: ll, wid: ll * 0.34,
        rot: a + 1.15, color: i % 2 ? "#3a7048" : "#2e5f3c",
        alpha: 0.9, vein: false
      });
      drawLeaf(ctx, {
        x: px, y: py, len: ll * 0.9, wid: ll * 0.3,
        rot: a - 1.15, color: i % 2 ? "#2b5535" : "#244b30",
        alpha: 0.85, vein: false
      });
    }
  }
  /* 几朵小花 */
  for (let i = 0; i < 4; i++) {
    const fx = (rng() - 0.5) * 54 * s;
    const fy = -54 * s - rng() * 40 * s;
    for (let p = 0; p < 5; p++) {
      drawPetal(ctx, {
        x: fx, y: fy, len: 5.5 * s, wid: 3.4 * s,
        rot: (p / 5) * TAU, color: "#e7c9a6",
        alpha: 0.8, rim: "rgba(90,50,30,0.3)"
      });
    }
    glow(ctx, fx, fy, 9 * s, "#ffe1a1", 0.35);
  }
  ctx.restore();
}

function jewelBlossom(ctx, x, y, r, colors, opts = {}) {
  const o = opts;
  const glowA = o.glow == null ? 0.4 : o.glow;
  if (glowA > 0) glow(ctx, x, y, r * 3.4, colors[0], glowA * 0.35);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.2;
    drawPetal(ctx, {
      x: x + Math.cos(a) * r * 0.36,
      y: y + Math.sin(a) * r * 0.36,
      len: r * 1.12, wid: r * 0.52,
      rot: a + Math.PI / 2,
      base: rgba(darken(colors[1], 0.12), 0.88),
      mid: rgba(colors[1], 0.9),
      tip: rgba(colors[2], 0.95),
      color: colors[1],
      rim: rgba(darken(colors[1], 0.4), 0.4),
      vein: rgba(lighten(colors[0], 0.4), 0.25)
    });
  }
  drawGem(ctx, x, y, r * 0.34, r * 0.38, colors[0], {
    glow: o.glow !== 0, setting: "rgba(60,40,12,0.4)", sparkle: r > 8
  });
}

function mossStone(ctx, x, y, w, h, rng, tone = 0) {
  /* 不规则苔石：多边形 + 苔边 + 斑纹 */
  const pts = [];
  const sides = 7;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU;
    const rx = w * (0.5 + (rng() - 0.5) * 0.1);
    const ry = h * (0.5 + (rng() - 0.5) * 0.1);
    pts.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]);
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[i - 1];
    ctx.quadraticCurveTo((prev[0] + p[0]) / 2 + (rng() - 0.5) * 6, (prev[1] + p[1]) / 2 + (rng() - 0.5) * 4, p[0], p[1]);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(x - w * 0.5, y - h * 0.5, x, y + h * 0.5);
  g.addColorStop(0, mixHex("#2f4536", "#3a5140", tone));
  g.addColorStop(0.6, mixHex("#263a2d", "#314737", tone));
  g.addColorStop(1, "#1a2c22");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(8,20,14,0.5)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.clip();
  drawGrain(ctx, x - w / 2, y - h / 2, w, h, 16, rng, "rgba(190,220,180,0.05)", "rgba(0,0,0,0.1)");
  /* 苔边 */
  for (let i = 0; i < 7; i++) {
    const a = rng() * TAU;
    const px = x + Math.cos(a) * w * 0.38;
    const py = y + Math.sin(a) * h * 0.38;
    ctx.fillStyle = "rgba(74,120,70," + (0.1 + rng() * 0.18) + ")";
    ctx.beginPath();
    ctx.ellipse(px, py, 5 + rng() * 8, 2.5 + rng() * 3.5, a, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** 尖拱顶上的彩色玫瑰窗：铅条玻璃 + 石质窗棂 */
function roseWindow(ctx, cx, cy, r, rng) {
  ctx.save();
  /* 石框 */
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.16, 0, TAU);
  const stone = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  stone.addColorStop(0, "#5c6f5b");
  stone.addColorStop(0.35, "#33493a");
  stone.addColorStop(0.7, "#243a2d");
  stone.addColorStop(1, "#101f17");
  ctx.fillStyle = stone;
  ctx.fill();
  ctx.strokeStyle = "rgba(8,18,12,0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.06, 0, TAU);
  ctx.strokeStyle = "rgba(232,196,118,0.42)";
  ctx.lineWidth = Math.max(1.2, r * 0.014);
  ctx.stroke();

  /* 玻璃底 */
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  const glass = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, 0, cx, cy, r);
  glass.addColorStop(0, "#24534a");
  glass.addColorStop(0.55, "#123329");
  glass.addColorStop(1, "#071611");
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.save();
  ctx.clip();
  glow(ctx, cx - r * 0.2, cy - r * 0.25, r * 1.3, "#bfead8", 0.2);

  /* 外圈 12 枚彩色玻璃花瓣 */
  const cols = [
    ["#2f6a54", "#173c2f"], ["#c8a35a", "#6b4f1d"], ["#487d6d", "#1c3d33"],
    ["#9d7c45", "#4d3714"], ["#3d7a63", "#16382b"], ["#d0b06a", "#6a4c1d"]
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const [c1, c2] = cols[i % cols.length];
    const g = ctx.createLinearGradient(0, -r * 0.25, 0, -r);
    g.addColorStop(0, rgba(lighten(c1, 0.25), 0.95));
    g.addColorStop(0.55, rgba(c1, 0.92));
    g.addColorStop(1, rgba(c2, 0.95));
    ctx.fillStyle = g;
    petalPath(ctx, r * 0.78, r * 0.42, 0.1, 0.12);
    ctx.translate(0, -r * 0.2);
    ctx.fill();
    ctx.strokeStyle = "rgba(7,18,13,0.85)";
    ctx.lineWidth = Math.max(1.2, r * 0.016);
    ctx.stroke();
    /* 玻璃内的小菱形 */
    ctx.strokeStyle = "rgba(220,255,240,0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.34);
    ctx.lineTo(r * 0.1, -r * 0.5);
    ctx.lineTo(0, -r * 0.66);
    ctx.lineTo(-r * 0.1, -r * 0.5);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  /* 内圈 8 瓣 */
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.5);
    g.addColorStop(0, "rgba(255,242,196,0.9)");
    g.addColorStop(0.6, "rgba(214,180,104,0.55)");
    g.addColorStop(1, "rgba(113,151,127,0.4)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const a0 = a - 0.26;
    const a1 = a + 0.26;
    ctx.lineTo(cx + Math.cos(a0) * r * 0.5, cy + Math.sin(a0) * r * 0.5);
    ctx.quadraticCurveTo(cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66, cx + Math.cos(a1) * r * 0.5, cy + Math.sin(a1) * r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(9,22,15,0.8)";
    ctx.lineWidth = Math.max(1, r * 0.012);
    ctx.stroke();
  }
  ctx.restore();

  /* 金色窗棂 */
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, TAU);
  ctx.strokeStyle = goldGradient(ctx, cx - r * 0.5, cy - r * 0.5, cx + r * 0.5, cy + r * 0.5, 0.7);
  ctx.lineWidth = Math.max(2, r * 0.028);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.strokeStyle = "rgba(196,160,86,0.55)";
    ctx.lineWidth = Math.max(1, r * 0.014);
    ctx.stroke();
  }
  /* 中心宝石花 */
  drawGem(ctx, cx, cy, r * 0.15, r * 0.16, "#a9f0cf", { glow: true, sparkle: true });
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.16, 0, TAU);
  ctx.strokeStyle = "rgba(255,240,200,0.16)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** 石栏杆：背景与地面的分界，增加纵深 */
function balustrade(ctx, x0, x1, y, h, rng) {
  const seg = h * 1.5;
  /* 底座 */
  ctx.fillStyle = "#243728";
  ctx.fillRect(x0, y + h * 0.72, x1 - x0, h * 0.4);
  const rail = ctx.createLinearGradient(0, y, 0, y + h * 0.34);
  rail.addColorStop(0, "#6b7f66");
  rail.addColorStop(0.4, "#42553f");
  rail.addColorStop(1, "#1d2d22");
  ctx.fillStyle = rail;
  ctx.fillRect(x0, y, x1 - x0, h * 0.3);
  ctx.fillStyle = "rgba(215,235,210,0.18)";
  ctx.fillRect(x0, y, x1 - x0, 1.4);
  /* 栏杆柱 */
  for (let x = x0 + seg * 0.35; x < x1; x += seg) {
    const g = ctx.createLinearGradient(x - seg * 0.12, 0, x + seg * 0.12, 0);
    g.addColorStop(0, "#1d2c21");
    g.addColorStop(0.4, "#51654d");
    g.addColorStop(0.55, "#6d8264");
    g.addColorStop(0.75, "#334631");
    g.addColorStop(1, "#152318");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - seg * 0.1, y + h * 0.3);
    ctx.bezierCurveTo(x - seg * 0.24, y + h * 0.44, x - seg * 0.18, y + h * 0.58, x - seg * 0.08, y + h * 0.72);
    ctx.lineTo(x + seg * 0.08, y + h * 0.72);
    ctx.bezierCurveTo(x + seg * 0.18, y + h * 0.58, x + seg * 0.24, y + h * 0.44, x + seg * 0.1, y + h * 0.3);
    ctx.closePath();
    ctx.fill();
    /* 苔痕 */
    ctx.fillStyle = "rgba(88,138,84," + (0.06 + rng() * 0.12) + ")";
    ctx.beginPath();
    ctx.ellipse(x - seg * 0.04, y + h * (0.46 + rng() * 0.16), seg * 0.06, h * 0.05, 0.4, 0, TAU);
    ctx.fill();
  }
  /* 顶部苔藓 */
  for (let i = 0; i < (x1 - x0) / 60; i++) {
    ctx.fillStyle = "rgba(92,140,86," + (0.12 + rng() * 0.18) + ")";
    ctx.beginPath();
    ctx.ellipse(x0 + rng() * (x1 - x0), y + h * (0.05 + rng() * 0.18), 8 + rng() * 14, 2 + rng() * 4, 0, 0, TAU);
    ctx.fill();
  }
}

/** 一丛茂密的观叶灌木：低对比的叶团 + 少量发光花 */
function shrub(ctx, cx, cy, w, h, tones, rng, count = 34, flowers = 3) {
  ctx.save();
  /* 底部阴影 */
  ctx.fillStyle = "rgba(2,10,6,0.42)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + h * 0.4, w * 0.54, h * 0.24, 0, 0, TAU);
  ctx.fill();
  /* 叶团暗部：让灌木有体积 */
  const mound = ctx.createRadialGradient(cx - w * 0.16, cy - h * 0.3, 0, cx, cy, w * 0.5);
  mound.addColorStop(0, "rgba(52,84,56,0.95)");
  mound.addColorStop(0.5, "rgba(30,56,38,0.95)");
  mound.addColorStop(1, "rgba(12,30,20,0.8)");
  ctx.fillStyle = mound;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.47, h * 0.42, 0, 0, TAU);
  ctx.fill();
  /* 枝条 */
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.42 + (rng() - 0.5) * 0.2;
    const len = h * (0.5 + rng() * 0.35);
    ctx.strokeStyle = "rgba(46,72,40,0.6)";
    ctx.lineWidth = Math.max(1, w * 0.006);
    ctx.beginPath();
    ctx.moveTo(cx, cy + h * 0.1);
    ctx.quadraticCurveTo(cx + Math.cos(a) * len * 0.2, cy + Math.sin(a) * len * 0.5, cx + Math.cos(a) * len * 0.7, cy + Math.sin(a) * len * 0.85);
    ctx.stroke();
  }
  /* 后层暗叶 */
  const back = Math.round(count * 0.45);
  for (let i = 0; i < back; i++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng());
    const px = cx + Math.cos(a) * rr * w * 0.45;
    const py = cy + Math.sin(a) * rr * h * 0.4;
    const len = h * (0.24 + rng() * 0.3);
    drawLeaf(ctx, {
      x: px, y: py, len,
      wid: len * (0.34 + rng() * 0.14),
      rot: rng() * TAU,
      color: tones[Math.floor(rng() * 2) + 1],
      alpha: 0.6 + rng() * 0.3,
      vein: false, bend: (rng() - 0.5) * 0.6
    });
  }
  /* 前层亮叶：偏向上方受光 */
  const front = count - back;
  for (let i = 0; i < front; i++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng());
    const px = cx + Math.cos(a) * rr * w * 0.42;
    const py = cy + Math.sin(a) * rr * h * 0.3 - h * 0.08;
    const len = h * (0.16 + rng() * 0.24);
    drawLeaf(ctx, {
      x: px, y: py, len,
      wid: len * (0.36 + rng() * 0.12),
      rot: rng() * TAU,
      color: tones[Math.floor(rng() * 3)],
      alpha: 0.7 + rng() * 0.28,
      vein: true, bend: (rng() - 0.5) * 0.7
    });
  }
  /* 顶部受光边缘 */
  for (let i = 0; i < 9; i++) {
    const px = cx + (rng() - 0.5) * w * 0.8;
    const py = cy - h * (0.18 + rng() * 0.22);
    drawLeaf(ctx, {
      x: px, y: py, len: h * (0.1 + rng() * 0.1), wid: h * 0.04,
      rot: -Math.PI / 2 + (rng() - 0.5) * 1.4,
      color: i % 2 ? "#6d9a68" : "#86b07a", alpha: 0.35 + rng() * 0.25,
      vein: false, bend: 0.2
    });
  }
  for (let i = 0; i < flowers; i++) {
    const px = cx + (rng() - 0.5) * w * 0.55;
    const py = cy - h * (0.12 + rng() * 0.26);
    jewelBlossom(ctx, px, py, h * (0.03 + rng() * 0.016), ["#d9f7e7", "#8fcfae", "#f2fff8"], { glow: 0.3 });
  }
  ctx.restore();
}

/** 墙上的黄铜壁灯：叶形背板 + 卷曲灯臂 + 玻璃罩 */
function wallSconce(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  /* 花形壁座 */
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    drawPetal(ctx, {
      x: Math.cos(a) * 3.4 * s, y: Math.sin(a) * 3.4 * s,
      len: 7.5 * s, wid: 3.6 * s, rot: a,
      color: i % 2 ? "#c9a45a" : "#e5c57f",
      base: "#6b4c1e", mid: "#c9a45a", tip: "#ffe9b0",
      alpha: 0.95, rim: "rgba(48,30,8,0.55)"
    });
  }
  const rose = ctx.createRadialGradient(-1.5 * s, -1.5 * s, 0, 0, 0, 4.6 * s);
  rose.addColorStop(0, "#fff2c4");
  rose.addColorStop(0.6, "#d9b268");
  rose.addColorStop(1, "#7a5620");
  ctx.fillStyle = rose;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6 * s, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,24,6,0.6)";
  ctx.lineWidth = 0.7 * s;
  ctx.stroke();
  /* 卷曲灯臂 */
  ctx.strokeStyle = "rgba(204,170,98,0.9)";
  ctx.lineWidth = Math.max(1.2, 2.2 * s);
  ctx.beginPath();
  ctx.moveTo(0, -2 * s);
  ctx.bezierCurveTo(8 * s, -6 * s, 20 * s, -6 * s, 27 * s, -18 * s);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, 1.2 * s);
  ctx.beginPath();
  ctx.arc(23 * s, -11 * s, 4.6 * s, -1.1, 2.7);
  ctx.stroke();
  drawLeaf(ctx, { x: 10 * s, y: -6 * s, len: 11 * s, wid: 4 * s, rot: 1.15, color: "#c8a45c", alpha: 0.8, vein: false });
  drawLeaf(ctx, { x: 16 * s, y: -8 * s, len: 9 * s, wid: 3.4 * s, rot: -0.7, color: "#a9853f", alpha: 0.7, vein: false });

  const lx = 27 * s;
  const ly = -17 * s;
  glow(ctx, lx, ly + 8 * s, 50 * s, "#ffd98c", 0.26);
  /* 顶盖 */
  ctx.fillStyle = goldGradient(ctx, lx - 6 * s, ly, lx + 6 * s, ly + 4 * s, 0.9);
  ctx.beginPath();
  ctx.ellipse(lx, ly + 2 * s, 6 * s, 2.4 * s, 0, 0, TAU);
  ctx.fill();
  /* 玻璃灯罩 */
  const g = ctx.createLinearGradient(lx - 8 * s, ly + 4 * s, lx + 8 * s, ly + 26 * s);
  g.addColorStop(0, "rgba(255,244,206,0.88)");
  g.addColorStop(0.55, "rgba(246,196,108,0.78)");
  g.addColorStop(1, "rgba(176,108,42,0.72)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(lx - 5 * s, ly + 3 * s);
  ctx.bezierCurveTo(lx - 8 * s, ly + 12 * s, lx - 6 * s, ly + 20 * s, lx, ly + 25 * s);
  ctx.bezierCurveTo(lx + 6 * s, ly + 20 * s, lx + 8 * s, ly + 12 * s, lx + 5 * s, ly + 3 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(90,55,18,0.6)";
  ctx.lineWidth = 0.9 * s;
  ctx.stroke();
  glow(ctx, lx, ly + 12 * s, 11 * s, "#fff4c8", 0.9);
  /* 底部坠珠 */
  ctx.fillStyle = "rgba(214,178,104,0.9)";
  ctx.beginPath();
  ctx.arc(lx, ly + 28 * s, 2.2 * s, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 左侧的温室长椅：石雕扶手 + 墨绿坐垫 */
function gardenBench(ctx, cx, cy, s, rng) {
  ctx.save();
  ctx.translate(cx, cy);
  /* 影子 */
  ctx.fillStyle = "rgba(1,8,5,0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 8 * s, 92 * s, 14 * s, 0, 0, TAU);
  ctx.fill();
  const stone = ctx.createLinearGradient(0, -10 * s, 0, 20 * s);
  stone.addColorStop(0, "#5c6d54");
  stone.addColorStop(0.5, "#374a39");
  stone.addColorStop(1, "#1a2a1f");
  /* 椅腿 */
  for (const dir of [-1, 1]) {
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.moveTo(dir * 62 * s, 4 * s);
    ctx.bezierCurveTo(dir * 58 * s, 14 * s, dir * 48 * s, 16 * s, dir * 44 * s, 6 * s);
    ctx.lineTo(dir * 50 * s, -2 * s);
    ctx.lineTo(dir * 66 * s, -2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(180,210,175,0.16)";
    ctx.stroke();
  }
  /* 坐垫 */
  ctx.fillStyle = "#14382a";
  ctx.beginPath();
  ctx.moveTo(-64 * s, -8 * s);
  ctx.quadraticCurveTo(0, -16 * s, 64 * s, -8 * s);
  ctx.lineTo(62 * s, 2 * s);
  ctx.quadraticCurveTo(0, -4 * s, -62 * s, 2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(232,196,118,0.5)";
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = "rgba(232,196,118,0.3)";
    ctx.beginPath();
    ctx.arc(i * 22 * s, -7 * s, 1.4 * s, 0, TAU);
    ctx.fill();
  }
  /* 靠背：弯曲藤椅背 */
  ctx.strokeStyle = "rgba(120,146,110,0.65)";
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.moveTo(-58 * s, -12 * s);
  ctx.bezierCurveTo(-70 * s, -42 * s, -48 * s, -70 * s, 0, -72 * s);
  ctx.bezierCurveTo(48 * s, -70 * s, 70 * s, -42 * s, 58 * s, -12 * s);
  ctx.stroke();
  for (let i = -4; i <= 4; i++) {
    const x = i * 12 * s;
    const lift = (1 - Math.abs(i) / 5) * 26 * s;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(x, -10 * s);
    ctx.quadraticCurveTo(x * 1.1, -40 * s, x * 0.9, -60 * s - lift * 0.2);
    ctx.stroke();
  }
  /* 雕花扶手 */
  for (const dir of [-1, 1]) {
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.ellipse(dir * 64 * s, -12 * s, 12 * s, 5 * s, 0, 0, TAU);
    ctx.fill();
    drawLeaf(ctx, {
      x: dir * 66 * s, y: -12 * s, len: 16 * s, wid: 6 * s,
      rot: dir > 0 ? -0.9 : Math.PI + 0.9, color: "#8aa27c", alpha: 0.6, vein: false
    });
  }
  /* 靠垫 */
  ctx.fillStyle = "#1a4433";
  ctx.beginPath();
  ctx.ellipse(-34 * s, -34 * s, 20 * s, 15 * s, -0.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(232,196,118,0.4)";
  ctx.lineWidth = 1 * s;
  ctx.stroke();
  /* 苔藓 */
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = "rgba(98,148,92," + (0.14 + rng() * 0.14) + ")";
    ctx.beginPath();
    ctx.ellipse((rng() - 0.5) * 110 * s, 2 + rng() * 6, 8 + rng() * 10, 2 + rng() * 3, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------- 主画面 ------------------------------- */

export function paintConservatory(ctx, W, H, options = {}) {
  const opts = options || {};
  const rng = rngFrom(hashStr("aurelia-conservatory-v1") ^ (opts.seed || 0));
  const horizon = H * 0.545;

  /* 1. 底色 */
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#04120d");
  bg.addColorStop(0.34, "#071d16");
  bg.addColorStop(0.62, "#061710");
  bg.addColorStop(1, "#020a07");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  /* 2. 远空与月 */
  const skyG = ctx.createLinearGradient(0, 0, 0, horizon);
  skyG.addColorStop(0, "#09302c");
  skyG.addColorStop(0.45, "#0a332c");
  skyG.addColorStop(0.8, "#0a261f");
  skyG.addColorStop(1, "#071a14");
  ctx.fillStyle = skyG;
  ctx.fillRect(0, 0, W, horizon);
  starField(ctx, W, H, rng, 130);
  const moonX = W * 0.725;
  const moonY = H * 0.19;
  const moonR = Math.min(W, H) * 0.052;
  paintMoon(ctx, moonX, moonY, moonR, rng);

  /* 3. 远处玻璃墙：五扇尖拱窗 */
  const wallTop = H * 0.08;
  const archH = H * 0.46;
  const archW = W * 0.145;
  const centers = [0.11, 0.315, 0.52, 0.725, 0.93];
  centers.forEach((c, i) => {
    const x = W * c - archW / 2;
    archWindow(ctx, x, wallTop + (i % 2) * H * 0.004, archW, archH, { warm: i === 0 || i === 3 ? 0.6 : 0.15 }, rng);
  });
  /* 月光透窗：第四扇窗后的满月（画在玻璃与铅格之间） */
  const mwx = W * 0.725 - archW / 2;
  const mwy = wallTop + H * 0.004;
  ctx.save();
  glassArchPath(ctx, mwx + archW * 0.03, mwy + archW * 0.03, archW * 0.94, archH - archW * 0.04);
  ctx.clip();
  paintMoon(ctx, moonX, moonY, moonR, rng);
  ctx.fillStyle = "rgba(10,46,38,0.2)";
  ctx.fillRect(mwx, mwy, archW, archH);
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 1.45, 0, TAU);
  ctx.clip();
  lattice(ctx, mwx, mwy, archW, archH, Math.max(11, archW * 0.085), 0.5);
  ctx.restore();
  /* 中央拱顶的玫瑰窗 */
  roseWindow(ctx, W * 0.52, H * 0.205, H * 0.072, rng);
  /* 细柱：四根落在拱间墙垛正中，两端为壁柱 */
  const colW = W * 0.018;
  const colEdges = [-0.006, 0.2035, 0.4085, 0.6135, 0.8185, 0.986];
  for (const edge of colEdges) {
    const x = W * edge;
    const colG = ctx.createLinearGradient(x, wallTop, x + colW, horizon);
    colG.addColorStop(0, "#2b4738");
    colG.addColorStop(0.35, "#4d6a52");
    colG.addColorStop(0.6, "#263e30");
    colG.addColorStop(1, "#13241b");
    ctx.fillStyle = colG;
    ctx.fillRect(x, wallTop - H * 0.02, colW, horizon - wallTop + H * 0.02);
    ctx.strokeStyle = "rgba(180,210,175,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 1, wallTop);
    ctx.lineTo(x + 1, horizon);
    ctx.stroke();
    /* 柱身凹槽 */
    for (let f = 1; f < 5; f++) {
      const fxp = x + (colW * f) / 5;
      ctx.strokeStyle = f % 2 ? "rgba(8,22,14,0.28)" : "rgba(190,220,185,0.09)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fxp, wallTop);
      ctx.lineTo(fxp, horizon);
      ctx.stroke();
    }
    /* 柱头金箍 */
    const capY = wallTop + H * 0.012;
    const capG = ctx.createLinearGradient(x - W * 0.003, 0, x + colW + W * 0.003, 0);
    capG.addColorStop(0, "rgba(122,92,44,0.7)");
    capG.addColorStop(0.45, "rgba(240,208,132,0.8)");
    capG.addColorStop(1, "rgba(96,70,30,0.6)");
    ctx.fillStyle = capG;
    ctx.beginPath();
    ctx.moveTo(x - W * 0.0025, capY + H * 0.008);
    ctx.lineTo(x + colW + W * 0.0025, capY + H * 0.008);
    ctx.lineTo(x + colW, capY);
    ctx.lineTo(x, capY);
    ctx.closePath();
    ctx.fill();
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      ctx.arc(x + colW * (0.25 + b * 0.25), capY + H * 0.011, Math.max(0.8, colW * 0.06), 0, TAU);
      ctx.fillStyle = "rgba(255,236,178,0.7)";
      ctx.fill();
    }
    /* 柱头叶饰 */
    drawLeaf(ctx, { x: x + colW / 2, y: wallTop + H * 0.02, len: W * 0.017, wid: W * 0.007, rot: Math.PI, color: "#6f8a69", alpha: 0.5, vein: false });
    drawLeaf(ctx, { x: x + colW / 2, y: wallTop + H * 0.02, len: W * 0.017, wid: W * 0.007, rot: 0, color: "#6f8a69", alpha: 0.5, vein: false });
  }
  /* 黄铜壁灯：两盏，向内探出 */
  const sconceS = W / 660;
  wallSconce(ctx, W * 0.2125, H * 0.315, sconceS);
  ctx.save();
  ctx.translate(W * 0.8275, H * 0.315);
  ctx.scale(-1, 1);
  wallSconce(ctx, 0, 0, sconceS);
  ctx.restore();
  /* 墙基横梁 */
  const beam = ctx.createLinearGradient(0, horizon - H * 0.035, 0, horizon + H * 0.01);
  beam.addColorStop(0, "#334f3b");
  beam.addColorStop(0.4, "#22392a");
  beam.addColorStop(1, "#0d1c14");
  ctx.fillStyle = beam;
  ctx.fillRect(0, horizon - H * 0.035, W, H * 0.045);
  ctx.strokeStyle = "rgba(232,196,118,0.12)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, horizon - H * 0.03);
  ctx.lineTo(W, horizon - H * 0.03);
  ctx.stroke();

  /* 4. 顶部肋拱与垂藤 */
  ctx.save();
  const ceil = ctx.createLinearGradient(0, 0, 0, H * 0.2);
  ceil.addColorStop(0, "#020a07");
  ceil.addColorStop(0.7, "rgba(3,12,8,0.72)");
  ceil.addColorStop(1, "rgba(3,12,8,0)");
  ctx.fillStyle = ceil;
  ctx.fillRect(0, 0, W, H * 0.2);
  ctx.strokeStyle = "rgba(120,150,120,0.16)";
  for (let i = 0; i < 7; i++) {
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(W * (i / 6), -H * 0.02);
    ctx.quadraticCurveTo(W * (i / 6), H * 0.14, W * 0.5, H * 0.34);
    ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < 6; i++) {
    wisteriaCluster(ctx, W * (0.06 + i * 0.18), H * 0.06, H * (0.1 + rng() * 0.14), ["#7d6aa8", "#9d87c8", "#c0a9e4"], rng, 0.65);
  }
  lantern(ctx, W * 0.055, H * 0.1, H * 0.14, 1.25);
  lantern(ctx, W * 0.945, H * 0.16, H * 0.2, 1.1);
  lantern(ctx, W * 0.845, H * 0.24, H * 0.14, 0.9);

  /* 5. 地面：苔石地坪 */
  const floor = ctx.createLinearGradient(0, horizon, 0, H);
  floor.addColorStop(0, "#1c3326");
  floor.addColorStop(0.3, "#162a20");
  floor.addColorStop(0.68, "#0e1e16");
  floor.addColorStop(1, "#050d09");
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, W, H - horizon);

  const medX = W * 0.5;
  const medY = H * 0.79;
  const medRX = W * 0.3;
  const medRY = H * 0.19;

  /* 透视石板：近大远小、错缝铺装 */
  const paveTop = horizon + H * 0.008;
  const paveRows = 8;
  for (let row = 0; row < paveRows; row++) {
    const t = row / (paveRows - 1);
    const y = paveTop + Math.pow(t, 1.4) * (H - paveTop) * 0.96;
    const rowH = (H - paveTop) * (0.046 + t * 0.082);
    const cols = 12 - row;
    const cw = W / cols;
    const offset = row % 2 ? cw * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const x = offset + c * cw + cw * 0.5 + (rng() - 0.5) * cw * 0.06;
      if (Math.hypot((x - medX) / (medRX * 0.99), (y + rowH * 0.5 - medY) / (medRY * 1.04)) < 0.97) continue;
      if (rng() > 0.93) continue;
      mossStone(ctx, x, y + rowH * 0.5, cw * (0.97 + rng() * 0.05), rowH * (0.9 + rng() * 0.1), rng, ((row + c * 3 + 24) % 3) * 0.5);
    }
  }

  /* 中央镶石地毯：深绿石灰岩 + 金线花瓣 */
  ctx.save();
  ctx.translate(medX, medY);
  ctx.scale(1, medRY / medRX);
  const carpet = ctx.createRadialGradient(0, 0, medRX * 0.08, 0, 0, medRX);
  carpet.addColorStop(0, "rgba(48,82,60,0.94)");
  carpet.addColorStop(0.55, "rgba(29,57,42,0.96)");
  carpet.addColorStop(0.88, "rgba(19,42,31,0.92)");
  carpet.addColorStop(1, "rgba(10,27,19,0.4)");
  ctx.fillStyle = carpet;
  ctx.beginPath();
  ctx.arc(0, 0, medRX * 0.97, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(8,22,16,0.45)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, medRX * 0.965, 0, TAU);
  ctx.stroke();
  /* 外缘双环 */
  ctx.strokeStyle = "rgba(232,196,118,0.32)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, medRX * 0.9, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = "rgba(8,22,16,0.5)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, medRX * 0.92, 0, TAU);
  ctx.stroke();

  /* 24 瓣放射镶石，深浅相间 */
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const warm = i % 2 === 0;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(0, -medRX * 0.3);
    const g = ctx.createLinearGradient(0, 0, 0, -medRX * 0.62);
    g.addColorStop(0, warm ? "rgba(172,198,146,0.62)" : "rgba(72,118,90,0.62)");
    g.addColorStop(0.55, warm ? "rgba(112,148,100,0.56)" : "rgba(46,86,64,0.58)");
    g.addColorStop(1, "rgba(16,42,27,0.5)");
    ctx.fillStyle = g;
    petalPath(ctx, medRX * 0.62, medRX * 0.22, 0.1, 0.06);
    ctx.fill();
    ctx.strokeStyle = "rgba(238,204,128,0.32)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = "rgba(8,24,16,0.32)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -medRX * 0.02);
    ctx.lineTo(0, -medRX * 0.58);
    ctx.stroke();
    ctx.restore();
  }
  /* 内圈 16 小瓣 */
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + Math.PI / 16;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(0, -medRX * 0.2);
    const g = ctx.createLinearGradient(0, 0, 0, -medRX * 0.3);
    g.addColorStop(0, "rgba(152,182,136,0.56)");
    g.addColorStop(0.6, "rgba(82,122,92,0.5)");
    g.addColorStop(1, "rgba(30,60,42,0.46)");
    ctx.fillStyle = g;
    petalPath(ctx, medRX * 0.28, medRX * 0.12, 0.08, 0.05);
    ctx.fill();
    ctx.strokeStyle = "rgba(232,196,118,0.26)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  /* 环钉与珠边 */
  ctx.fillStyle = "rgba(232,196,118,0.4)";
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * medRX * 0.945, Math.sin(a) * medRX * 0.945, medRX * 0.006, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * medRX * 0.985, Math.sin(a) * medRX * 0.985, medRX * 0.0035, 0, TAU);
    ctx.fill();
  }
  drawGem(ctx, 0, 0, medRX * 0.05, medRX * 0.055, "#9fe8c8", { glow: true, setting: "rgba(232,196,118,0.5)", sparkle: true });
  ctx.restore();

  /* 地面月光池 */
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const [px, py, rr, a] of [
    [0.2, 0.74, 0.22, 0.1], [0.8, 0.72, 0.2, 0.09], [0.5, 0.63, 0.26, 0.07],
    [0.33, 0.9, 0.18, 0.05], [0.68, 0.91, 0.18, 0.05]
  ]) {
    const g = ctx.createRadialGradient(W * px, H * py, 0, W * px, H * py, W * rr);
    g.addColorStop(0, "rgba(190,246,222," + a + ")");
    g.addColorStop(0.5, "rgba(120,200,170," + a * 0.35 + ")");
    g.addColorStop(1, "rgba(90,160,130,0)");
    ctx.fillStyle = g;
    ctx.fillRect(W * px - W * rr, H * py - W * rr, W * rr * 2, W * rr * 2);
  }
  ctx.restore();

  /* 金色藤蔓镶嵌 */
  for (const dir of [-1, 1]) {
    const baseX = medX + dir * W * 0.345;
    ctx.save();
    ctx.strokeStyle = "rgba(208,172,92,0.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(baseX, H * 0.98);
    ctx.bezierCurveTo(baseX + dir * W * 0.05, H * 0.9, baseX - dir * W * 0.02, H * 0.84, baseX + dir * W * 0.012, H * 0.75);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const t = 0.16 + i * 0.17;
      const x = baseX + dir * W * 0.02 * Math.sin(t * 7);
      const y = H * (0.95 - t * 0.17);
      drawLeaf(ctx, {
        x, y, len: W * 0.012, wid: W * 0.005,
        rot: dir > 0 ? -0.5 : Math.PI + 0.5, color: "#b9964e", alpha: 0.22, vein: false
      });
    }
    ctx.restore();
  }

  /* 墙脚灌木：把远景与地面接起来 */
  const hedgeTones = [
    ["#2b4a32", "#3a5f3e", "#1d3a28", "#4a7048"],
    ["#27452f", "#345a3a", "#1a3524", "#436845"],
    ["#2f5036", "#426a44", "#213d2a", "#557a50"]
  ];
  const hedges = [
    [0.035, 1.02], [0.115, 0.88], [0.195, 1.05], [0.275, 0.9], [0.355, 1.0],
    [0.435, 0.86], [0.5, 0.94], [0.565, 0.86],
    [0.645, 1.0], [0.725, 0.9], [0.805, 1.05], [0.885, 0.88], [0.965, 1.02]
  ];
  hedges.forEach(([cx, sc], i) => {
    shrub(ctx, W * cx, horizon - H * 0.012, W * 0.115 * sc, H * 0.135 * sc, hedgeTones[i % 3], rng, 30 + Math.floor(rng() * 10), 2);
  });

  /* 石栏杆：中段留出喷泉视线 */
  balustrade(ctx, -W * 0.01, W * 0.33, horizon + H * 0.02, H * 0.085, rng);
  balustrade(ctx, W * 0.67, W * 1.01, horizon + H * 0.02, H * 0.085, rng);
  for (const px of [W * 0.33, W * 0.67]) {
    const postG = ctx.createLinearGradient(px - W * 0.014, 0, px + W * 0.014, 0);
    postG.addColorStop(0, "#1a2a1e");
    postG.addColorStop(0.4, "#53684d");
    postG.addColorStop(0.58, "#79906c");
    postG.addColorStop(0.82, "#33482f");
    postG.addColorStop(1, "#132116");
    ctx.fillStyle = postG;
    ctx.fillRect(px - W * 0.009, horizon - H * 0.022, W * 0.018, H * 0.125);
    ctx.fillRect(px - W * 0.014, horizon + H * 0.092, W * 0.028, H * 0.014);
    /* 柱顶瓮形石饰 */
    ctx.beginPath();
    ctx.moveTo(px - W * 0.009, horizon - H * 0.022);
    ctx.bezierCurveTo(px - W * 0.017, horizon - H * 0.036, px - W * 0.012, horizon - H * 0.052, px - W * 0.005, horizon - H * 0.056);
    ctx.quadraticCurveTo(px, horizon - H * 0.064, px + W * 0.005, horizon - H * 0.056);
    ctx.bezierCurveTo(px + W * 0.012, horizon - H * 0.052, px + W * 0.017, horizon - H * 0.036, px + W * 0.009, horizon - H * 0.022);
    ctx.closePath();
    ctx.fill();
    drawLeaf(ctx, { x: px, y: horizon - H * 0.048, len: W * 0.012, wid: W * 0.005, rot: 0, color: "#7e9472", alpha: 0.55, vein: false });
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = "rgba(96,146,90," + (0.12 + rng() * 0.14) + ")";
      ctx.beginPath();
      ctx.ellipse(px + (rng() - 0.5) * W * 0.02, horizon + H * (0.02 + rng() * 0.05), W * (0.006 + rng() * 0.006), H * 0.004, 0, 0, TAU);
      ctx.fill();
    }
  }

  /* 6. 喷泉 */
  const fx = W * 0.5;
  const fy = H * 0.72;
  const fs = Math.min(W, H) / 1200;
  /* 池畔两级浅阶，只铺近侧，避免变成高台 */
  for (let i = 1; i >= 0; i--) {
    const rr = W * (0.225 + i * 0.022);
    const yy = fy + H * (0.086 + i * 0.017);
    const stepG = ctx.createLinearGradient(0, yy, 0, yy + rr * 0.2);
    stepG.addColorStop(0, i === 0 ? "#4a6049" : "#384d3a");
    stepG.addColorStop(0.5, i === 0 ? "#334b38" : "#273d2c");
    stepG.addColorStop(1, "#101f16");
    ctx.fillStyle = stepG;
    ctx.beginPath();
    ctx.ellipse(fx, yy, rr, rr * 0.2, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    /* 石沿金线与苔 */
    ctx.strokeStyle = "rgba(232,196,118,0.2)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(fx, yy, rr, rr * 0.2, 0, 0, Math.PI);
    ctx.stroke();
    for (let m = 0; m < 7; m++) {
      const a = rng() * Math.PI;
      ctx.fillStyle = "rgba(86,134,80," + (0.08 + rng() * 0.12) + ")";
      ctx.beginPath();
      ctx.ellipse(fx + Math.cos(a) * rr * (0.6 + rng() * 0.35), yy + Math.sin(a) * rr * 0.16, W * 0.008, H * 0.0025, a, 0, TAU);
      ctx.fill();
    }
  }
  /* 水面 */
  ctx.save();
  ctx.translate(fx, fy + H * 0.075);
  ctx.scale(1, 0.26);
  const pool = ctx.createRadialGradient(-W * 0.03, -W * 0.04, 0, 0, 0, W * 0.2);
  pool.addColorStop(0, "rgba(132,222,196,0.5)");
  pool.addColorStop(0.42, "rgba(52,126,105,0.44)");
  pool.addColorStop(0.8, "rgba(14,52,41,0.48)");
  pool.addColorStop(1, "rgba(6,22,17,0.24)");
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(0, 0, W * 0.2, 0, TAU);
  ctx.fill();
  /* 月与灯在水中的倒影 */
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 16; i++) {
    const yy = -W * 0.15 + i * W * 0.019;
    const ww = W * (0.026 + Math.abs(Math.sin(i * 1.7)) * 0.022);
    ctx.fillStyle = "rgba(214,255,240," + (0.035 + rng() * 0.05) + ")";
    ctx.beginPath();
    ctx.ellipse(W * 0.025 + Math.sin(i * 0.9) * W * 0.012, yy, ww, W * 0.005, 0, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = "rgba(255,214,140," + (0.03 + rng() * 0.04) + ")";
    ctx.beginPath();
    ctx.ellipse(-W * (0.1 + rng() * 0.04), -W * 0.12 + i * W * 0.035, W * 0.022, W * 0.004, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  /* 水面涟漪 */
  for (let i = 0; i < 7; i++) {
    ctx.strokeStyle = "rgba(200,255,235," + (0.06 + rng() * 0.1) + ")";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse((rng() - 0.5) * W * 0.16, (rng() - 0.5) * W * 0.16, W * (0.04 + rng() * 0.08), W * (0.012 + rng() * 0.02), 0, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(232,196,118,0.32)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, W * 0.2, 0, TAU);
  ctx.stroke();
  ctx.restore();
  /* 池边：石唇 + 金环 + 铆钉 */
  ctx.strokeStyle = "rgba(150,160,132,0.24)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(fx, fy + H * 0.075, W * 0.205, H * 0.055, 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = "rgba(232,196,118,0.3)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(fx, fy + H * 0.075, W * 0.213, H * 0.059, 0, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    const px = fx + Math.cos(a) * W * 0.209;
    const py = fy + H * 0.075 + Math.sin(a) * H * 0.057;
    const beadG = ctx.createRadialGradient(px - W * 0.0018, py - W * 0.0018, 0, px, py, W * 0.0042);
    beadG.addColorStop(0, "rgba(255,242,200,0.9)");
    beadG.addColorStop(1, "rgba(122,92,42,0.5)");
    ctx.fillStyle = beadG;
    ctx.beginPath();
    ctx.arc(px, py, W * 0.0038, 0, TAU);
    ctx.fill();
  }
  /* 底座 */
  const baseG = ctx.createLinearGradient(fx - W * 0.07, 0, fx + W * 0.07, 0);
  baseG.addColorStop(0, "#20352a");
  baseG.addColorStop(0.18, "#486050");
  baseG.addColorStop(0.4, "#78937b");
  baseG.addColorStop(0.55, "#5a7562");
  baseG.addColorStop(0.8, "#2c4637");
  baseG.addColorStop(1, "#14251c");
  ctx.fillStyle = baseG;
  ctx.beginPath();
  ctx.moveTo(fx - W * 0.07, fy + H * 0.08);
  ctx.bezierCurveTo(fx - W * 0.05, fy + H * 0.03, fx - W * 0.022, fy + H * 0.015, fx - W * 0.02, fy - H * 0.015);
  ctx.lineTo(fx + W * 0.02, fy - H * 0.015);
  ctx.bezierCurveTo(fx + W * 0.022, fy + H * 0.015, fx + W * 0.05, fy + H * 0.03, fx + W * 0.07, fy + H * 0.08);
  ctx.closePath();
  ctx.fill();
  /* 雕花 */
  for (let i = 0; i < 6; i++) {
    const a = -0.9 + i * 0.36;
    drawLeaf(ctx, {
      x: fx + Math.sin(a) * W * 0.03, y: fy + H * 0.025 + i * 2, len: H * 0.022, wid: W * 0.008,
      rot: a * 0.5, color: "rgba(190,220,190,0.25)", alpha: 0.6, vein: false
    });
  }
  /* 上层水盘 */
  const basinY = fy - H * 0.02;
  ctx.fillStyle = baseG;
  ctx.beginPath();
  ctx.ellipse(fx, basinY, W * 0.105, H * 0.026, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = goldGradient(ctx, fx - W * 0.1, basinY, fx + W * 0.1, basinY + H * 0.02, 0.7);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(fx, basinY, W * 0.105, H * 0.026, 0, Math.PI, TAU);
  ctx.stroke();
  const water = ctx.createRadialGradient(fx, basinY, 0, fx, basinY, W * 0.1);
  water.addColorStop(0, "rgba(180,255,230,0.5)");
  water.addColorStop(0.6, "rgba(70,160,130,0.28)");
  water.addColorStop(1, "rgba(20,60,48,0.12)");
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(fx, basinY, W * 0.1, H * 0.023, 0, 0, TAU);
  ctx.fill();
  /* 中心宝石莲花 */
  const lotusY = fy - H * 0.085;
  ctx.save();
  ctx.strokeStyle = "rgba(190,240,215,0.3)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(fx, lotusY);
  ctx.bezierCurveTo(fx - W * 0.02, lotusY + H * 0.02, fx - W * 0.03, fy - H * 0.03, fx, basinY);
  ctx.stroke();
  ctx.restore();
  jewelBlossom(ctx, fx, lotusY, Math.min(W, H) * 0.035, ["#b6ffe0", "#7fd5b4", "#e8fff0"], { glow: 1 });
  glow(ctx, fx, lotusY, Math.min(W, H) * 0.17, "#9cf0cd", 0.24);
  /* 水流：八道弧线汇入池面 */
  for (let i = 0; i < 8; i++) {
    const dir = i % 2 ? 1 : -1;
    const tier = Math.floor(i / 2);
    const spread = 0.5 + tier * 0.28;
    const alpha = 0.09 + (1 - tier / 4) * 0.11;
    ctx.strokeStyle = "rgba(196,255,236," + alpha + ")";
    ctx.lineWidth = 1.2 + (1 - tier / 4) * 1.8;
    ctx.beginPath();
    ctx.moveTo(fx + dir * W * 0.004, lotusY + H * 0.008);
    ctx.bezierCurveTo(
      fx + dir * W * 0.085 * spread, lotusY - H * 0.012,
      fx + dir * W * 0.118 * spread, fy + H * 0.02,
      fx + dir * W * 0.052 * spread, fy + H * 0.078
    );
    ctx.stroke();
    /* 弧线上的水珠 */
    for (let d = 0; d < 3; d++) {
      const t = 0.5 + d * 0.16;
      const t2 = t * t;
      const t3 = t2 * t;
      const mt = 1 - t;
      const px = mt * mt * mt * (fx + dir * W * 0.004)
        + 3 * mt * mt * t * (fx + dir * W * 0.085 * spread)
        + 3 * mt * t2 * (fx + dir * W * 0.118 * spread)
        + t3 * (fx + dir * W * 0.052 * spread);
      const py = mt * mt * mt * (lotusY + H * 0.008)
        + 3 * mt * mt * t * (lotusY - H * 0.012)
        + 3 * mt * t2 * (fy + H * 0.02)
        + t3 * (fy + H * 0.078);
      ctx.fillStyle = "rgba(226,255,246," + (0.2 + rng() * 0.3) + ")";
      ctx.beginPath();
      ctx.ellipse(px, py, W * 0.0018, W * 0.0026, 0, 0, TAU);
      ctx.fill();
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = rng() * TAU;
    const rr = Math.min(W, H) * (0.04 + rng() * 0.14);
    const px = fx + Math.cos(a) * rr;
    const py = fy + Math.sin(a) * rr * 0.35;
    drawSparkle(ctx, px, py, 1 + rng() * 2.4, "#d8ffe9", 0.2 + rng() * 0.4, rng() * TAU);
  }

  /* 池中睡莲 */
  for (const [ox, oy, sc, col] of [
    [-W * 0.13, fy + H * 0.055, 1.1, ["#f6e2a8", "#e7c476", "#fff6d4"]],
    [W * 0.12, fy + H * 0.085, 0.95, ["#d3b8ff", "#a88ade", "#efe4ff"]],
    [-W * 0.05, fy + H * 0.11, 0.8, ["#a8e7cb", "#6dc3a4", "#e0fff1"]],
    [W * 0.17, fy + H * 0.03, 0.7, ["#ffb4c2", "#e58fa2", "#ffe4e9"]]
  ]) {
    ctx.save();
    ctx.fillStyle = "rgba(40,90,64,0.6)";
    ctx.beginPath();
    ctx.ellipse(fx + ox, fy + oy + H * 0.012, W * 0.028 * sc, H * 0.006 * sc, 0.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(150,220,180,0.3)";
    ctx.lineWidth = 1;
    ctx.stroke();
    jewelBlossom(ctx, fx + ox, fy + oy, W * 0.0105 * sc, col, { glow: 0.4 });
    ctx.restore();
  }

  /* 7. 月下长椅、两侧花瓮与宝石花丛 */
  gardenBench(ctx, W * 0.165, H * 0.775, Math.min(W, H) / 650, rng);
  fernPlanter(ctx, W * 0.095, H * 0.9, Math.min(W, H) / 1000 * 2.3, rng, false);
  fernPlanter(ctx, W * 0.9, H * 0.91, Math.min(W, H) / 1000 * 2.0, rng, true);

  const clusters = [
    [W * 0.06, H * 0.66, ["#c8fbe8", "#69c9a5", "#eafff6"], 0.9],
    [W * 0.17, H * 0.72, ["#ffe6a6", "#d3a64d", "#fff8d8"], 0.75],
    [W * 0.93, H * 0.68, ["#f1d6ff", "#a888d6", "#fbf1ff"], 0.85],
    [W * 0.81, H * 0.635, ["#b6e4ff", "#6fa8ce", "#eaf9ff"], 0.7],
    [W * 0.71, H * 0.78, ["#ffd5de", "#df8fa2", "#fff0f3"], 0.8],
    [W * 0.32, H * 0.79, ["#d4ffcf", "#82bc7c", "#f0ffe8"], 0.65]
  ];
  for (const [cx, cy, col, sc] of clusters) {
    const stemH = H * 0.145 * sc;
    ctx.strokeStyle = "rgba(70,120,80,0.6)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy + stemH);
    ctx.bezierCurveTo(cx - W * 0.012, cy + stemH * 0.6, cx + W * 0.01, cy + stemH * 0.3, cx, cy);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      drawLeaf(ctx, {
        x: cx + (i - 1.5) * W * 0.008, y: cy + stemH * (0.32 + i * 0.16),
        len: W * 0.03 * sc, wid: W * 0.011 * sc,
        rot: (i % 2 ? 0.9 : -0.9), color: i % 2 ? "#2f5d3e" : "#3c7049", alpha: 0.85, vein: false
      });
    }
    jewelBlossom(ctx, cx, cy, W * 0.033 * sc, col, { glow: 0.7 });
    glow(ctx, cx, cy, W * 0.085 * sc, col[0], 0.14);
  }

  /* 8. 月光光束 */
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 4; i++) {
    const spread = W * (0.05 + i * 0.035);
    const x0 = moonX - spread * 0.3;
    const x1 = W * 0.12 - i * W * 0.06;
    const g = ctx.createLinearGradient(x0, moonY, x1, H * 0.92);
    const a = 0.05 - i * 0.008;
    g.addColorStop(0, "rgba(205,255,238," + a + ")");
    g.addColorStop(0.55, "rgba(205,255,238," + a * 0.4 + ")");
    g.addColorStop(1, "rgba(205,255,238,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, moonY);
    ctx.lineTo(x0 + W * 0.045, moonY + H * 0.02);
    ctx.lineTo(x1 + spread, H * 1.02);
    ctx.lineTo(x1 - spread * 0.4, H * 1.02);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  /* 9. 前景：垂藤与蕨影 */
  ctx.save();
  const frame = ctx.createLinearGradient(0, 0, 0, H * 0.3);
  frame.addColorStop(0, "rgba(1,7,5,0.86)");
  frame.addColorStop(1, "rgba(1,7,5,0)");
  ctx.fillStyle = frame;
  ctx.fillRect(0, 0, W, H * 0.3);
  ctx.restore();

  for (const [x, y, len, alpha, flip] of [
    [0, H * 0.09, H * 0.34, 0.9, false],
    [W * 0.075, H * 0.02, H * 0.3, 0.8, true],
    [W, H * 0.13, H * 0.3, 0.85, true],
    [W * 0.94, H * 0.04, H * 0.24, 0.75, false]
  ]) {
    wisteriaCluster(ctx, x, y, len, ["#5b4d7a", "#7d6aa8", "#a48ecb"], rng, alpha * 0.55);
  }
  /* 左右下角蕨影 */
  for (const [cx, cy, dir, sc] of [[-W * 0.01, H * 1.02, 1, 1.2], [W * 1.01, H * 1.04, -1, 1.05]]) {
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + dir * (0.28 + i * 0.16);
      const len = H * (0.36 + rng() * 0.2) * sc;
      const tipX = cx + Math.cos(a) * len * 0.6;
      const tipY = cy + Math.sin(a) * len;
      ctx.strokeStyle = "rgba(2,12,8,0.9)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(cx + Math.cos(a) * len * 0.2, cy - len * 0.3, tipX, tipY);
      ctx.stroke();
      for (let j = 3; j < 9; j++) {
        const t = j / 9;
        const px = cx + Math.cos(a) * len * 0.6 * t;
        const py = cy + Math.sin(a) * len * t;
        const ll = H * (0.06 - j * 0.004) * sc;
        ctx.fillStyle = "rgba(3,16,11,0.92)";
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + dir * ll * 0.5, py - ll * 0.2, px + dir * ll, py - ll * 0.55);
        ctx.quadraticCurveTo(px + dir * ll * 0.25, py - ll * 0.1, px, py);
        ctx.fill();
        /* 边缘微光 */
        ctx.strokeStyle = "rgba(130,190,150,0.11)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
  /* 前景花影 */
  jewelBlossom(ctx, W * 0.045, H * 0.93, W * 0.038, ["#f4d99a", "#c9a250", "#fff0c8"], { glow: 0.55 });
  jewelBlossom(ctx, W * 0.955, H * 0.9, W * 0.03, ["#c3b0f0", "#8d76c2", "#efe6ff"], { glow: 0.45 });

  /* 10. 浮尘 */
  for (let i = 0; i < 90; i++) {
    const x = rng() * W;
    const y = H * (0.18 + rng() * 0.76);
    const r = 0.6 + rng() * 2.2;
    const a = 0.08 + rng() * 0.35;
    glow(ctx, x, y, r * 3, "#ffe9b8", a * 0.5);
    ctx.fillStyle = "rgba(255,244,208," + a + ")";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  /* 飘落花瓣 */
  for (let i = 0; i < 24; i++) {
    const x = rng() * W;
    const y = H * (0.08 + rng() * 0.82);
    const sz = 3 + rng() * 6;
    const col = ["#d8c1ff", "#ffe6a6", "#bcebd6"][i % 3];
    drawPetal(ctx, {
      x, y, len: sz * 1.5, wid: sz, rot: rng() * TAU,
      color: col, base: rgba(darken(col, 0.2), 0.4), mid: rgba(col, 0.55),
      tip: rgba(lighten(col, 0.4), 0.45), alpha: 0.35 + rng() * 0.3
    });
  }

  /* 11. 暗角与调色 */
  const vign = ctx.createRadialGradient(W * 0.52, H * 0.46, Math.min(W, H) * 0.18, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
  vign.addColorStop(0, "rgba(0,0,0,0)");
  vign.addColorStop(0.55, "rgba(1,10,7,0.16)");
  vign.addColorStop(0.82, "rgba(1,8,5,0.48)");
  vign.addColorStop(1, "rgba(0,5,3,0.72)");
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, W, H);
  const leftShade = ctx.createLinearGradient(0, H * 0.15, W * 0.52, H * 0.6);
  leftShade.addColorStop(0, "rgba(1,9,6,0.42)");
  leftShade.addColorStop(0.6, "rgba(1,9,6,0.08)");
  leftShade.addColorStop(1, "rgba(1,9,6,0)");
  ctx.fillStyle = leftShade;
  ctx.fillRect(0, 0, W, H);
  drawGrain(ctx, 0, 0, W, H, 2400, rng, "rgba(255,245,215,0.03)", "rgba(0,0,0,0.045)");
}

/* ------------------------------- 环境层 ------------------------------- */

/**
 * 覆盖在背景与 UI 之间的氛围层：萤火、落叶、柔光。
 * 画布不接收指针事件；桌面 26 粒、移动 12 粒。
 */
export class AmbientLayer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.quality = opts.quality === "low" ? "low" : "high";
    this.motion = opts.motion !== false;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.items = [];
    this.time = 0;
    this.running = false;
    this._raf = 0;
    this.resize();
    this._seed();
  }

  get count() {
    return this.quality === "low" ? 12 : 26;
  }

  setQuality(q) {
    this.quality = q === "low" ? "low" : "high";
    this._seed();
  }

  setMotion(on) {
    this.motion = !!on;
  }

  resize() {
    const c = this.canvas;
    const rect = c && c.parentElement ? c.parentElement.getBoundingClientRect() : null;
    const w = Math.max(320, (rect && rect.width) || window.innerWidth || 1280);
    const h = Math.max(320, (rect && rect.height) || window.innerHeight || 800);
    const dpr = Math.max(1, Math.min(1.6, window.devicePixelRatio || 1));
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = w + "px";
    c.style.height = h + "px";
  }

  _seed() {
    this.items = [];
    const n = this.count;
    for (let i = 0; i < n; i++) {
      const kind = i % 5 === 0 ? "petal" : i % 3 === 0 ? "seed" : "fly";
      this.items.push({
        kind,
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        vx: (Math.random() - 0.5) * 0.014,
        vy: kind === "petal" ? 0.008 + Math.random() * 0.022 : -(0.004 + Math.random() * 0.012),
        size: kind === "fly" ? 1.2 + Math.random() * 2.2 : kind === "petal" ? 3 + Math.random() * 5 : 1 + Math.random() * 2,
        phase: Math.random() * TAU,
        speed: 0.001 + Math.random() * 0.0025,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 0.002,
        color: ["#ffe6a6", "#d8f3e2", "#cbb6ff", "#ffd9c0"][i % 4],
        alpha: 0.2 + Math.random() * 0.5
      });
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(50, now - last);
      last = now;
      this.update(dt);
      this.render();
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  update(dt) {
    if (!this.motion) return;
    this.time += dt;
    const d = Math.min(50, dt);
    for (const p of this.items) {
      p.phase += p.speed * d;
      p.x += (p.vx + Math.sin(p.phase) * 0.01) * d;
      p.y += p.vy * d;
      p.rot += p.vr * d;
      if (p.y < -20) p.y = this.h + 20;
      if (p.y > this.h + 20) p.y = -20;
      if (p.x < -20) p.x = this.w + 20;
      if (p.x > this.w + 20) p.x = -20;
    }
  }

  render() {
    const ctx = this.ctx;
    const { w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (const p of this.items) {
      const flick = 0.55 + 0.45 * Math.sin(p.phase * 2.2);
      if (p.kind === "fly") {
        glow(ctx, p.x, p.y, p.size * 7, p.color, p.alpha * 0.28 * flick);
        ctx.fillStyle = rgba(p.color, p.alpha * flick);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      } else if (p.kind === "petal") {
        drawPetal(ctx, {
          x: p.x, y: p.y, len: p.size * 1.6, wid: p.size,
          rot: p.rot, color: p.color,
          base: rgba(darken(p.color, 0.2), p.alpha * 0.6),
          mid: rgba(p.color, p.alpha * 0.8),
          tip: rgba(lighten(p.color, 0.4), p.alpha * 0.7),
          alpha: p.alpha * 0.8
        });
      } else {
        glow(ctx, p.x, p.y, p.size * 5, "#dfffe9", p.alpha * 0.16);
        ctx.fillStyle = rgba("#ecfff2", p.alpha * 0.6);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * 0.8, p.size * 1.7, p.rot, 0, TAU);
        ctx.fill();
      }
    }
  }
}

export default paintConservatory;
