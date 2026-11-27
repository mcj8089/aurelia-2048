/**
 * AURELIA · 主视觉绘制
 * ------------------------------------------------------------------
 * 在 paintConservatory() 的温室底景上，叠加一层「近景宝石花」：
 * 多层贝塞尔花瓣 + 切面反光 + 金丝花蕊 + 高光露珠，形成有景深的
 * 夜景主视觉。构建脚本用它导出 assets/images/keyart.jpg 与
 * garden-hall.jpg；运行时若图片缺失，也会用同一函数兜底。
 *
 * variant: "keyart" 菜单 / 开屏     "game" 对局背景（更暗、更虚）
 */

import {
  TAU, rgba, lighten, darken, makeCanvas, rngFrom, hashStr, glow,
  drawLeaf, drawGem, drawSparkle, drawPetal, goldGradient, clamp, lerp,
  drawGrain
} from "./brush.js";
import { paintConservatory } from "./backdrop.js";

/* ----------------------------- 花瓣 ----------------------------- */

function petalShape(ctx, len, wid, curl) {
  const w = wid / 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(w * 0.74, -len * 0.1, w * 0.98, -len * 0.46, w * 0.66 + curl * 0.4, -len * 0.82);
  ctx.bezierCurveTo(w * 0.4, -len * 1.0, curl * 0.35, -len * 0.99, curl * 0.5, -len * 0.95);
  ctx.bezierCurveTo(curl * 0.65, -len * 0.99, -w * 0.4, -len * 1.0, -w * 0.66 + curl * 0.4, -len * 0.82);
  ctx.bezierCurveTo(-w * 0.98, -len * 0.46, -w * 0.74, -len * 0.1, 0, 0);
  ctx.closePath();
}

function gemPetal(ctx, opts) {
  const o = opts;
  const { cx, cy, angle, len, wid, colors, alpha = 1, curl = 0 } = o;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  petalShape(ctx, len, wid, curl);
  ctx.shadowColor = "rgba(1,9,6,0.34)";
  ctx.shadowBlur = len * 0.09;
  ctx.shadowOffsetY = len * 0.015;
  const g = ctx.createLinearGradient(0, 0, curl * 0.35, -len);
  g.addColorStop(0, rgba(darken(colors[1], 0.24), 0.98));
  g.addColorStop(0.24, rgba(colors[1], 0.98));
  g.addColorStop(0.58, rgba(colors[1], 0.97));
  g.addColorStop(0.82, rgba(colors[0], 0.97));
  g.addColorStop(0.96, rgba(colors[2], 0.99));
  g.addColorStop(1, rgba(lighten(colors[2], 0.16), 1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.save();
  petalShape(ctx, len, wid, curl);
  ctx.clip();
  /* 柔和的晶石内光：不画硬三角，改用宽幅折射带 */
  for (let i = 0; i < 3; i++) {
    const side = i % 2 ? 1 : -1;
    const fg = ctx.createLinearGradient(-wid * 0.4, -len * 0.2, wid * 0.4, -len * 0.85);
    fg.addColorStop(0, "rgba(255,255,244,0)");
    fg.addColorStop(0.45, rgba(lighten(colors[0], 0.2), 0.06 + i * 0.025));
    fg.addColorStop(1, "rgba(4,20,13,0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(side * wid * 0.05, -len * 0.02);
    ctx.quadraticCurveTo(side * wid * 0.6, -len * 0.4, side * wid * 0.24, -len * 0.92);
    ctx.quadraticCurveTo(0, -len * 0.6, side * wid * 0.05, -len * 0.02);
    ctx.fill();
  }
  /* 基部阴影与顶缘高光，让花瓣有杯状体积 */
  const cup = ctx.createRadialGradient(0, -len * 0.12, 0, 0, -len * 0.35, len * 0.65);
  cup.addColorStop(0, "rgba(1,10,7,0.36)");
  cup.addColorStop(0.4, "rgba(1,10,7,0.08)");
  cup.addColorStop(1, "rgba(255,255,240,0)");
  ctx.fillStyle = cup;
  ctx.fillRect(-wid, -len, wid * 2, len);
  const gloss = ctx.createLinearGradient(-wid * 0.4, -len * 0.5, wid * 0.3, -len * 0.88);
  gloss.addColorStop(0, "rgba(255,255,246,0)");
  gloss.addColorStop(0.55, "rgba(255,255,246,0.16)");
  gloss.addColorStop(1, "rgba(255,255,246,0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(-wid, -len, wid * 2, len);
  /* 细脉 */
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * wid * 0.03, -len * 0.04);
    ctx.quadraticCurveTo(i * wid * 0.15 + curl * 0.2, -len * 0.5, i * wid * 0.17 + curl * 0.7, -len * 0.86);
    ctx.strokeStyle = rgba(lighten(colors[0], 0.35), i === 0 ? 0.22 : 0.08);
    ctx.lineWidth = Math.max(0.6, len * (i === 0 ? 0.011 : 0.006));
    ctx.stroke();
  }
  /* 露珠 */
  ctx.fillStyle = "rgba(240,255,246,0.5)";
  ctx.beginPath();
  ctx.ellipse(wid * 0.18, -len * 0.56, len * 0.014, len * 0.024, 0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
  /* 轮廓：上缘受月光，下缘落暗 */
  petalShape(ctx, len, wid, curl);
  const rim = ctx.createLinearGradient(-wid * 0.5, 0, wid * 0.5, -len);
  rim.addColorStop(0, "rgba(255,255,238,0)");
  rim.addColorStop(0.5, rgba(lighten(colors[2], 0.35), 0.3));
  rim.addColorStop(1, "rgba(255,255,238,0)");
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(1.1, len * 0.008);
  ctx.stroke();
  ctx.restore();
}

function goldStamen(ctx, cx, cy, angle, len, rng) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.22, -len * 0.5, len * 0.06, -len);
  ctx.strokeStyle = "rgba(214,176,96,0.8)";
  ctx.lineWidth = Math.max(0.9, len * 0.028);
  ctx.stroke();
  const gx = len * 0.06;
  const gy = -len;
  glow(ctx, gx, gy, len * 0.34, "#ffe9a8", 0.55);
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath();
  ctx.arc(gx, gy, Math.max(1.4, len * 0.065), 0, TAU);
  ctx.fill();
  ctx.restore();
}

function painterlyBloom(ctx, opts) {
  const o = opts;
  const rng = rngFrom(hashStr("bloom-" + (o.seed || 0)));
  const { cx, cy, r } = o;
  const colors = o.colors || ["#e9fff6", "#7fd2ae", "#fbfffa"];
  const tilt = o.tilt || 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  /* 花背的暗层：让花体从背景里浮出来 */
  glow(ctx, 0, r * 0.08, r * 2.2, colors[1], 0.18);
  ctx.fillStyle = "rgba(3,16,11,0.16)";
  ctx.beginPath();
  ctx.ellipse(0, r * 0.2, r * 0.92, r * 0.82, 0.1, 0, TAU);
  ctx.fill();

  /* 多层花瓣：外圈翻卷、内圈收拢 */
  const rings = [
    { n: 11, len: r * 1.04, wid: r * 0.6, base: 0.0, a: 0.96 },
    { n: 10, len: r * 0.86, wid: r * 0.52, base: 0.18, a: 0.97 },
    { n: 8, len: r * 0.66, wid: r * 0.4, base: 0.38, a: 0.98 },
    { n: 6, len: r * 0.46, wid: r * 0.29, base: 0.6, a: 0.98 },
    { n: 5, len: r * 0.31, wid: r * 0.21, base: 0.8, a: 0.99 }
  ];
  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * TAU + ring.base + (rng() - 0.5) * 0.1;
      const len = ring.len * (0.9 + rng() * 0.2);
      const wid = ring.wid * (0.88 + rng() * 0.24);
      const deep = ri > 1;
      gemPetal(ctx, {
        cx: 0, cy: 0, angle: a, len, wid, curl: (rng() - 0.5) * len * 0.14,
        colors: deep
          ? [lighten(colors[0], 0.12), lighten(colors[1], 0.1), colors[2]]
          : colors,
        alpha: ring.a,
        seed: Math.floor(rng() * 6)
      });
    }
  }
  /* 金蕊 */
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU + 0.14;
    goldStamen(ctx, 0, 0, a, r * (0.18 + rng() * 0.055), rng);
  }
  /* 花心宝石 */
  drawGem(ctx, 0, 0, r * 0.14, r * 0.15, colors[0], { glow: true, setting: "rgba(66,44,12,0.5)", sparkle: r > 60 });
  /* 飘落的高光尘 */
  for (let i = 0; i < 10; i++) {
    const a = rng() * TAU;
    const rr = r * (0.3 + rng() * 0.8);
    drawSparkle(ctx, Math.cos(a) * rr, Math.sin(a) * rr, 0.8 + rng() * 1.8, "#fff3cf", 0.18 + rng() * 0.3, rng() * TAU);
  }
  ctx.restore();
}

/* ----------------------------- 叶丛 ----------------------------- */

function leafCluster(ctx, cx, cy, scale, rng, tones) {
  ctx.save();
  ctx.translate(cx, cy);
  const n = 15;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (rng() - 0.5) * 0.24 - Math.PI / 2;
    const len = scale * (0.55 + rng() * 0.7);
    const wid = len * (0.36 + rng() * 0.16);
    const x = Math.cos(a) * scale * 0.22;
    const y = Math.sin(a) * scale * 0.18;
    drawLeaf(ctx, {
      x, y, len, wid,
      rot: a + Math.PI / 2 + (rng() - 0.5) * 0.2,
      color: tones[i % tones.length],
      base: darken(tones[i % tones.length], 0.45),
      tip: lighten(tones[i % tones.length], 0.28),
      alpha: 0.9,
      rim: "rgba(190,240,210,0.12)",
      rimWidth: 1,
      vein: "rgba(220,250,230,0.28)",
      bend: (rng() - 0.5) * 0.6
    });
  }
  ctx.restore();
}

/* ----------------------------- 构图 ----------------------------- */

function paintForeground(ctx, W, H, variant, rng) {
  const game = variant === "game";
  const base = Math.min(W, H);
  if (game) {
    /* 对局背景：叶簇压在画角，花朵大半探出画外，像近景取景而非贴纸 */
    leafCluster(ctx, W * 0.01, H * 1.0, base * 0.3, rng, ["#1b4430", "#2b6044", "#387553", "#204a33"]);
    leafCluster(ctx, W * 1.0, H * 0.98, base * 0.26, rng, ["#1c4632", "#2d6146", "#3a7856", "#214d36"]);
    leafCluster(ctx, W * 0.02, H * 0.04, base * 0.2, rng, ["#143826", "#245039", "#2f6747", "#193f2c"]);
    painterlyBloom(ctx, {
      cx: -W * 0.012, cy: H * 0.8, r: base * 0.135, seed: 4, tilt: -0.2,
      colors: ["#ffe9ad", "#caa04a", "#fff7d4"]
    });
    painterlyBloom(ctx, {
      cx: W * 1.012, cy: H * 0.79, r: base * 0.115, seed: 7, tilt: 0.3,
      colors: ["#e4d2ff", "#a38ad6", "#f8f0ff"]
    });
    painterlyBloom(ctx, {
      cx: W * 0.99, cy: H * 0.16, r: base * 0.07, seed: 13, tilt: -0.2,
      colors: ["#ffd6df", "#d98fa3", "#fff4f6"]
    });
    painterlyBloom(ctx, {
      cx: W * 0.035, cy: -H * 0.04, r: base * 0.075, seed: 11, tilt: 0.1,
      colors: ["#ccfff0", "#6cc4a4", "#f0fffa"]
    });
    return;
  }

  /* 主视觉：花朵与叶簇集中在右侧与下方，左侧给标题留呼吸 */
  leafCluster(ctx, W * 0.72, H * 1.02, base * 0.34, rng, ["#123424", "#1d4a31", "#2a5f3f", "#173d29"]);
  leafCluster(ctx, W * 0.98, H * 0.72, base * 0.28, rng, ["#173c2a", "#24533a", "#2f6747", "#1a422f"]);

  painterlyBloom(ctx, {
    cx: W * 0.66, cy: H * 0.46, r: base * 0.19, seed: 21, tilt: -0.28,
    colors: ["#e7fff5", "#75c9a7", "#fafffb"]
  });
  painterlyBloom(ctx, {
    cx: W * 0.86, cy: H * 0.72, r: base * 0.155, seed: 33, tilt: 0.2,
    colors: ["#ffe6b0", "#d3a34b", "#fff8da"]
  });
  painterlyBloom(ctx, {
    cx: W * 0.53, cy: H * 0.83, r: base * 0.1, seed: 45, tilt: 0.12,
    colors: ["#e6d7ff", "#a185d6", "#faf5ff"]
  });
  painterlyBloom(ctx, {
    cx: W * 0.93, cy: H * 0.33, r: base * 0.075, seed: 57, tilt: -0.15,
    colors: ["#ffd7e0", "#dd93a6", "#fff5f7"]
  });
  /* 右下角花苞 */
  for (const [x, y, rr, rot] of [[0.79, 0.93, 0.035, -0.5], [0.61, 0.97, 0.028, 0.4]]) {
    ctx.save();
    ctx.translate(W * x, H * y);
    ctx.rotate(rot);
    for (let i = 0; i < 5; i++) {
      drawPetal(ctx, {
        x: 0, y: base * rr * 0.25, len: base * rr, wid: base * rr * 0.5,
        rot: (i / 5) * TAU + 0.4,
        color: "#9fd9bf", base: "#1d4a34", mid: "#5aa887", tip: "#e8fff5",
        alpha: 0.92, rim: "rgba(220,255,240,0.18)", vein: "rgba(240,255,248,0.2)"
      });
    }
    ctx.restore();
  }
}

function bokeh(ctx, W, H, rng, count, game) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < count; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const r = (game ? 10 : 16) + rng() * (game ? 40 : 90);
    const col = ["#b9ffdf", "#ffe6a8", "#d8c5ff", "#ffd3df"][Math.floor(rng() * 4)];
    glow(ctx, x, y, r, col, 0.02 + rng() * 0.045);
    ctx.strokeStyle = rgba(col, 0.035 + rng() * 0.04);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function lightShafts(ctx, W, H, rng) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 5; i++) {
    const x0 = W * (0.62 + rng() * 0.24);
    const w = W * (0.02 + rng() * 0.04);
    const drift = W * (0.1 + rng() * 0.2);
    const g = ctx.createLinearGradient(x0, -H * 0.1, x0 - drift, H);
    g.addColorStop(0, "rgba(216,255,240,0.10)");
    g.addColorStop(0.55, "rgba(190,242,225,0.035)");
    g.addColorStop(1, "rgba(190,242,225,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, -H * 0.1);
    ctx.lineTo(x0 + w, -H * 0.1);
    ctx.lineTo(x0 + w * 0.4 - drift, H);
    ctx.lineTo(x0 - w * 0.6 - drift, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function goldFrame(ctx, W, H, game) {
  const a = game ? 0.08 : 0.18;
  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = rgba("#e8c476", a);
  for (const inset of [0.028, 0.038]) {
    ctx.beginPath();
    ctx.moveTo(W * inset, H * 0.06);
    ctx.lineTo(W * inset, H * 0.94);
    ctx.moveTo(W * (1 - inset), H * 0.06);
    ctx.lineTo(W * (1 - inset), H * 0.94);
    ctx.stroke();
  }
  for (const [x, y, flip] of [[0.028, 0.06, 1], [0.972, 0.06, -1]]) {
    ctx.strokeStyle = rgba("#e8c476", a * 1.4);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(W * x, H * y + H * 0.05);
    ctx.bezierCurveTo(W * x + W * 0.02 * flip, H * y + H * 0.02, W * x + W * 0.035 * flip, H * y, W * x + W * 0.06 * flip, H * y);
    ctx.stroke();
    drawSparkle(ctx, W * x, H * y, 2.2, "#ffe8af", a * 2);
  }
  ctx.restore();
}

export function paintKeyart(ctx, W, H, options = {}) {
  const o = options || {};
  const variant = o.variant === "game" ? "game" : "keyart";
  const rng = rngFrom(hashStr("aurelia-keyart-" + variant) ^ (o.seed || 0));

  /* 底景：先画温室，再整体虚化，制造镜头景深 */
  const { canvas: bgCanvas, ctx: bg } = makeCanvas(Math.round(W * 0.75), Math.round(H * 0.75));
  paintConservatory(bg, bgCanvas.width, bgCanvas.height, { seed: variant === "game" ? 3 : 7 });
  ctx.save();
  try {
    ctx.filter = "blur(" + (variant === "game" ? 8 : 3) + "px) saturate(" + (variant === "game" ? 1.04 : 0.96) + ") brightness(" + (variant === "game" ? 1.22 : 1.14) + ")";
  } catch (e) { /* 老浏览器忽略滤镜 */ }
  ctx.globalAlpha = 1;
  ctx.drawImage(bgCanvas, -W * 0.02, -H * 0.02, W * 1.04, H * 1.04);
  ctx.restore();

  /* 调色：主视觉更偏月光青，对局背景保留可辨识的温室结构 */
  const wash = ctx.createLinearGradient(0, 0, W, H);
  if (variant === "game") {
    wash.addColorStop(0, "rgba(2,10,7,0.24)");
    wash.addColorStop(0.5, "rgba(2,12,8,0.12)");
    wash.addColorStop(1, "rgba(1,8,5,0.3)");
  } else {
    wash.addColorStop(0, "rgba(2,9,6,0.26)");
    wash.addColorStop(0.42, "rgba(2,10,7,0.06)");
    wash.addColorStop(1, "rgba(1,8,5,0.2)");
  }
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);

  bokeh(ctx, W, H, rng, variant === "game" ? 26 : 46, variant === "game");
  lightShafts(ctx, W, H, rng);
  paintForeground(ctx, W, H, variant, rng);
  goldFrame(ctx, W, H, variant === "game");

  /* 左侧标题区的暗化：主视觉专用 */
  if (variant === "keyart") {
    const shade = ctx.createLinearGradient(0, 0, W * 0.62, 0);
    shade.addColorStop(0, "rgba(1,8,5,0.56)");
    shade.addColorStop(0.55, "rgba(1,8,5,0.2)");
    shade.addColorStop(1, "rgba(1,8,5,0)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W * 0.62, H);
  }

  /* 暗角、颜色统合与颗粒 */
  const vign = ctx.createRadialGradient(W * 0.52, H * 0.46, Math.min(W, H) * 0.2, W * 0.52, H * 0.5, Math.max(W, H) * 0.75);
  vign.addColorStop(0, "rgba(0,0,0,0)");
  vign.addColorStop(0.6, "rgba(1,8,5,0.1)");
  vign.addColorStop(1, variant === "game" ? "rgba(0,4,2,0.5)" : "rgba(0,4,2,0.56)");
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, W, H);
  drawGrain(ctx, 0, 0, W, H, Math.round((W * H) / 720), rng, "rgba(255,244,214,0.045)", "rgba(0,0,0,0.06)");
}

export default paintKeyart;
