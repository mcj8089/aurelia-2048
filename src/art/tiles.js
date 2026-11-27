/**
 * AURELIA · 宝石花砖图集
 * ------------------------------------------------------------------
 * 每一阶数字都是一枚「宝石浮雕 + 花卉纹章」的瓷砖：
 *   底色石材 → 内嵌金线 → 花瓣冠冕 → 中央柔光 → 镌刻数字 → 玻璃罩光
 *
 * 全部在离屏画布预渲染一次（336px），运行期只做 drawImage + 变换。
 * 花色按 TIERS.family 分派，2 与 8192 的差别不只颜色，而是花的构造。
 */

import { TIERS, ETERNAL_TIER, tierForValue, tierIndexForValue } from "../../config/game.config.js";
import {
  TAU, SERIF, rgba, lighten, darken, mixHex, makeCanvas, rngFrom, hashStr,
  drawPetal, drawLeaf, drawGem, drawSparkle, glow,
  goldGradient, drawFiligreeCorner, drawSheen, drawGrain, drawContourTexture,
  drawEngravedText
} from "./brush.js";

export const TILE_SPRITE = 336;
const FACE_RATIO = 0.878;

/* 每种花的花瓣骨架 —— 数字只在中央留白，不遮挡读值 */
const FLORA = {
  snowdrop:  { petals: 6,  ring2: 0, len: 0.30, wid: 0.135, droop: 0.22, notch: 0.06 },
  fern:      { petals: 8,  ring2: 0, len: 0.27, wid: 0.105, droop: 0.05, notch: 0.0 },
  rose:      { petals: 9,  ring2: 7, len: 0.34, wid: 0.17,  droop: 0.1,  notch: 0.08 },
  iris:      { petals: 6,  ring2: 3, len: 0.36, wid: 0.125, droop: 0.3,  notch: 0.0 },
  peony:     { petals: 10, ring2: 7, len: 0.33, wid: 0.185, droop: 0.08, notch: 0.16 },
  poppy:     { petals: 5,  ring2: 0, len: 0.38, wid: 0.22,  droop: 0.02, notch: 0.2 },
  orchid:    { petals: 5,  ring2: 5, len: 0.35, wid: 0.13,  droop: 0.25, notch: 0.0 },
  lotus:     { petals: 8,  ring2: 6, len: 0.35, wid: 0.13,  droop: 0.02, notch: 0.0 },
  lily:      { petals: 6,  ring2: 0, len: 0.38, wid: 0.135, droop: 0.3,  notch: 0.0 },
  camellia:  { petals: 7,  ring2: 5, len: 0.32, wid: 0.175, droop: 0.06, notch: 0.1 },
  sunpeony:  { petals: 11, ring2: 8, len: 0.35, wid: 0.18,  droop: 0.04, notch: 0.16 },
  wisteria:  { petals: 7,  ring2: 0, len: 0.29, wid: 0.12,  droop: 0.2,  notch: 0.05 },
  starflower:{ petals: 8,  ring2: 0, len: 0.37, wid: 0.115, droop: 0.0,  notch: 0.0 }
};

/** 圆角多边形：逐顶点二次曲线收角，避免任何生硬的直角 */
function roundedPolygonPath(ctx, pts, r) {
  const n = pts.length;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const d1 = Math.hypot(prev.x - cur.x, prev.y - cur.y) || 1;
    const d2 = Math.hypot(next.x - cur.x, next.y - cur.y) || 1;
    const d = Math.min(r, d1 * 0.42, d2 * 0.42);
    const ax = cur.x + ((prev.x - cur.x) / d1) * d;
    const ay = cur.y + ((prev.y - cur.y) / d1) * d;
    const bx = cur.x + ((next.x - cur.x) / d2) * d;
    const by = cur.y + ((next.y - cur.y) / d2) * d;
    if (i === 0) ctx.moveTo(ax, ay);
    else ctx.lineTo(ax, ay);
    ctx.quadraticCurveTo(cur.x, cur.y, bx, by);
  }
  ctx.closePath();
}

/**
 * 星切石板的轮廓：四角倒切 + 四边中点微微外凸，
 * 读起来像一颗打磨过的宝石，而不是一枚圆角方块。
 */
function slabPath(ctx, x, y, w, h, cut, bulge, r) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const pts = [
    { x: x + cut, y },
    { x: cx, y: y - bulge },
    { x: x + w - cut, y },
    { x: x + w, y: y + cut },
    { x: x + w + bulge, y: cy },
    { x: x + w, y: y + h - cut },
    { x: x + w - cut, y: y + h },
    { x: cx, y: y + h + bulge },
    { x: x + cut, y: y + h },
    { x, y: y + h - cut },
    { x: x - bulge, y: cy },
    { x, y: y + cut }
  ];
  roundedPolygonPath(ctx, pts, r);
}

/** 金属边框上的小花钿：六瓣金花 + 中心宝石 */
function drawRosette(ctx, x, y, r, tier) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU - Math.PI / 2;
    drawPetal(ctx, {
      x: Math.cos(a) * r * 0.34, y: Math.sin(a) * r * 0.34,
      len: r * 1.02, wid: r * 0.56,
      rot: a + Math.PI / 2,
      base: rgba(darken(tier.flourish, 0.42), 0.96),
      mid: rgba(tier.flourish, 0.97),
      tip: "rgba(255,247,214,0.97)",
      color: tier.flourish, alpha: 0.94
    });
  }
  drawGem(ctx, 0, 0, r * 0.4, r * 0.44, tier.gem, {
    setting: "rgba(32,20,4,0.85)", sparkle: r > 8, glow: false
  });
  ctx.restore();
}

/**
 * 中央宝石徽章：深色抛光玻璃 + 双层金托，
 * 用暗底衬托浅金数字，兼顾可读性与珠宝质感。
 */
function drawCameoPlate(ctx, cx, cy, face, tier, digits) {
  const w = face * (digits <= 1 ? 0.40 : digits === 2 ? 0.50 : digits === 3 ? 0.60 : digits === 4 ? 0.67 : 0.73);
  const h = face * (digits <= 1 ? 0.315 : digits === 2 ? 0.33 : 0.345);
  const rx = w / 2;
  const ry = h / 2;

  /* 徽章外的金桂环：叶尖朝外，衬出椭圆托座 */
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const lx = cx + Math.cos(a) * rx * 1.2;
    const ly = cy + Math.sin(a) * ry * 1.32;
    drawLeaf(ctx, {
      x: lx, y: ly,
      len: face * (i % 2 ? 0.055 : 0.046),
      wid: face * 0.017,
      rot: a + Math.PI / 2,
      color: tier.flourish, alpha: i % 2 ? 0.62 : 0.46, vein: false,
      rim: "rgba(255,244,206,0.35)", rimWidth: 0.7
    });
  }
  ctx.save();
  ctx.fillStyle = rgba(lighten(tier.flourish, 0.35), 0.75);
  for (let i = 0; i < 18; i++) {
    const a = ((i + 0.5) / 18) * TAU;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rx * 1.29, cy + Math.sin(a) * ry * 1.44, face * 0.0055, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.shadowColor = "rgba(1,8,5,0.55)";
  ctx.shadowBlur = face * 0.03;
  ctx.shadowOffsetY = face * 0.012;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.09, ry * 1.12, 0, 0, TAU);
  ctx.fillStyle = rgba(darken(tier.rim, 0.74), 0.96);
  ctx.fill();
  ctx.restore();

  const glass = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.38, 0, cx, cy, Math.max(rx, ry) * 1.18);
  glass.addColorStop(0, rgba(darken(tier.gem, 0.26), 0.99));
  glass.addColorStop(0.38, rgba(darken(tier.rim, 0.52), 0.99));
  glass.addColorStop(0.78, rgba(darken(tier.rim, 0.66), 1));
  glass.addColorStop(1, rgba(darken(tier.rim, 0.8), 1));
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.fillStyle = glass;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.clip();
  const sheen = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx * 0.5, cy + ry);
  sheen.addColorStop(0, "rgba(255,255,255,0.3)");
  sheen.addColorStop(0.36, "rgba(255,255,255,0.07)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  const core = ctx.createRadialGradient(cx, cy - ry * 0.12, 0, cx, cy, Math.max(rx, ry));
  core.addColorStop(0, rgba(tier.core, 0.2));
  core.addColorStop(0.55, rgba(tier.core, 0.05));
  core.addColorStop(1, rgba(tier.core, 0));
  ctx.fillStyle = core;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  ctx.fillStyle = "rgba(255,251,232,0.5)";
  for (const [sx, sy, sr] of [[-0.52, -0.42, 0.035], [0.44, -0.5, 0.024], [0.6, 0.34, 0.02], [-0.4, 0.46, 0.022]]) {
    ctx.beginPath();
    ctx.arc(cx + sx * rx, cy + sy * ry, face * sr, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  const gold = goldGradient(ctx, cx - rx, cy - ry, cx + rx, cy + ry, 1);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.09, ry * 1.12, 0, 0, TAU);
  ctx.lineWidth = Math.max(2, face * 0.0115);
  ctx.strokeStyle = gold;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.035, ry * 1.06, 0, 0, TAU);
  ctx.lineWidth = Math.max(0.7, face * 0.0032);
  ctx.strokeStyle = "rgba(255,246,212,0.5)";
  ctx.stroke();
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const px = cx + Math.cos(a) * rx * 1.09;
    const py = cy + Math.sin(a) * ry * 1.12;
    ctx.beginPath();
    ctx.arc(px, py, face * 0.0085, 0, TAU);
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.strokeStyle = "rgba(26,16,4,0.6)";
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
  return { w, h };
}

function drawFrond(ctx, cx, cy, len, rot, color, alpha = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = rgba(lighten(color, 0.2), 0.75);
  ctx.lineWidth = Math.max(0.6, len * 0.018);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.18, -len * 0.5, len * 0.38, -len);
  ctx.stroke();
  const pairs = 6;
  for (let i = 0; i < pairs; i++) {
    const t = (i + 0.8) / (pairs + 0.6);
    const px = len * 0.38 * t * t * 1.35;
    const py = -len * t;
    const l = len * (0.26 - t * 0.13);
    drawLeaf(ctx, {
      x: px, y: py, len: l, wid: l * 0.46, rot: 0.55 - t * 0.24,
      color, alpha: 0.9, vein: false
    });
    drawLeaf(ctx, {
      x: px, y: py, len: l * 0.92, wid: l * 0.42, rot: -0.55 + t * 0.24,
      color: darken(color, 0.08), alpha: 0.8, vein: false
    });
  }
  ctx.restore();
}

function drawHangingCluster(ctx, x, y, len, color, rng, alpha = 0.85) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const beads = 7;
  for (let i = 0; i < beads; i++) {
    const t = i / beads;
    const py = y + len * t;
    const px = x + Math.sin(t * 7) * len * 0.05;
    const r = len * (0.075 - t * 0.035);
    const g = ctx.createRadialGradient(px - r * 0.3, py - r * 0.3, r * 0.1, px, py, r);
    g.addColorStop(0, lighten(color, 0.4));
    g.addColorStop(0.7, color);
    g.addColorStop(1, darken(color, 0.25));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.15, r, 0.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** 织锦暗纹：细密的花叶浮雕，避免大面积色块显得平 */
function drawDamask(ctx, cx, cy, half, tier, rng) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = 0.5;
  const dark = rgba(darken(tier.face, 0.36), 0.16);
  const light = rgba(lighten(tier.face, 0.3), 0.13);
  for (let gy = -2; gy <= 2; gy++) {
    for (let gx = -2; gx <= 2; gx++) {
      const x = gx * half * 0.56 + (gy % 2 ? half * 0.28 : 0);
      const y = gy * half * 0.56;
      if (Math.hypot(x, y) > half * 0.96) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((gx + gy) * 0.5);
      /* 四瓣暗花 */
      ctx.fillStyle = (gx + gy) % 2 ? dark : light;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i / 4) * TAU);
        ctx.beginPath();
        ctx.ellipse(0, -half * 0.052, half * 0.032, half * 0.056, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(0.5, half * 0.004);
      ctx.beginPath();
      ctx.arc(0, 0, half * 0.026, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** 花冠：两圈高对比花瓣 + 花族专属结构 + 顶部花冠宝石 */
function drawWreath(ctx, cx, cy, half, tier, rng, index) {
  const fam = FLORA[tier.family] || FLORA.camellia;
  const [p0, p1, p2] = tier.petals;
  const R0 = half * 0.5;
  const gold = rgba(tier.flourish, 0.72);

  if (tier.celestial) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-half * 0.022, -R0 * 0.65);
      ctx.quadraticCurveTo(half * 0.034, -half * 0.66, 0, -half * 0.86);
      ctx.quadraticCurveTo(-half * 0.034, -half * 0.66, half * 0.022, -R0 * 0.65);
      ctx.closePath();
      ctx.fillStyle = tier.gem;
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /* 内圈：较亮的小瓣，垫在外圈之下 */
  const innerCount = fam.ring2 || Math.round(fam.petals * 0.7);
  for (let i = 0; i < innerCount; i++) {
    const a = (i / innerCount) * TAU + 0.28;
    drawPetal(ctx, {
      x: cx + Math.cos(a) * R0 * 0.82,
      y: cy + Math.sin(a) * R0 * 0.82,
      len: half * fam.len * 0.62,
      wid: half * fam.wid * 0.6,
      rot: a + Math.PI / 2 + fam.droop * 0.2,
      base: rgba(darken(p1, 0.1), 0.9),
      mid: rgba(p1, 0.95),
      tip: rgba(lighten(p2, 0.25), 0.95),
      color: p1,
      rim: rgba(darken(tier.rim, 0.24), 0.55),
      vein: rgba(lighten(p2, 0.4), 0.4),
      alpha: 0.9,
      notch: fam.notch
    });
  }

  /* 外圈：加长花瓣，尖端探向砖缘，形成明显的花卉轮廓 */
  for (let i = 0; i < fam.petals; i++) {
    const a = (i / fam.petals) * TAU + (index % 2 ? 0.14 : -0.08);
    const wob = 0.94 + rng() * 0.12;
    const px = cx + Math.cos(a) * R0;
    const py = cy + Math.sin(a) * R0;
    drawPetal(ctx, {
      x: px, y: py,
      len: half * fam.len * 1.12 * wob,
      wid: half * fam.wid * 1.18 * wob,
      rot: a + Math.PI / 2 + (rng() - 0.5) * fam.droop,
      base: rgba(darken(p1, 0.2), 0.95),
      mid: rgba(p1, 0.96),
      tip: rgba(lighten(p2, 0.34), 0.97),
      color: p1,
      rim: rgba(gold, 0.8),
      vein: rgba(lighten(p1, 0.6), 0.4),
      alpha: 0.96,
      notch: fam.notch,
      curl: fam.droop > 0.18 ? 0.18 : 0.04
    });
  }

  /* 花族专属结构 */
  if (tier.family === "iris" || tier.family === "orchid") {
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 3 + 0.12;
      drawPetal(ctx, {
        x: cx + Math.cos(a) * R0 * 0.6, y: cy + Math.sin(a) * R0 * 0.6,
        len: half * 0.3, wid: half * 0.1,
        rot: a + Math.PI / 2, base: rgba(p2, 0.9), color: p2,
        tip: rgba(lighten(p2, 0.35), 0.95), rim: gold, alpha: 0.8
      });
    }
  }
  if (tier.family === "fern") {
    for (const [fx, fy, fr, fl] of [
      [cx - half * 0.7, cy - half * 0.54, -0.42, half * 0.56],
      [cx + half * 0.7, cy - half * 0.54, 0.42, half * 0.56],
      [cx - half * 0.7, cy + half * 0.58, Math.PI + 0.36, half * 0.48],
      [cx + half * 0.7, cy + half * 0.58, Math.PI - 0.36, half * 0.48]
    ]) {
      drawFrond(ctx, fx, fy, fl, fr, p1, 0.85);
    }
  }
  if (tier.family === "wisteria") {
    drawHangingCluster(ctx, cx - half * 0.66, cy - half * 0.54, half * 0.5, p2, rng, 0.82);
    drawHangingCluster(ctx, cx + half * 0.66, cy - half * 0.54, half * 0.42, p1, rng, 0.78);
  }
  if (tier.family === "starflower") {
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, -half * 0.32);
      ctx.lineTo(half * 0.026, -half * 0.66);
      ctx.lineTo(0, -half * 0.8);
      ctx.lineTo(-half * 0.026, -half * 0.66);
      ctx.closePath();
      ctx.fillStyle = rgba(tier.gem, 0.42);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  if (tier.family === "snowdrop" || tier.family === "lily") {
    for (const [lx, ly, lr] of [
      [cx - half * 0.74, cy + half * 0.36, -0.8],
      [cx + half * 0.74, cy + half * 0.36, Math.PI + 0.8]
    ]) {
      drawLeaf(ctx, {
        x: lx, y: ly, len: half * 0.4, wid: half * 0.125, rot: lr,
        color: darken(p1, 0.18), alpha: 0.7, vein: false, rim: rgba(gold, 0.4)
      });
    }
  }

  /* 顶部花冠：五瓣小花托着一颗宝石 */
  const crestY = cy - half * 0.72;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU - Math.PI / 2;
    drawPetal(ctx, {
      x: cx + Math.cos(a) * half * 0.05, y: crestY + Math.sin(a) * half * 0.05,
      len: half * 0.13, wid: half * 0.07,
      rot: a + Math.PI / 2,
      base: rgba(darken(p1, 0.24), 0.92),
      mid: rgba(p1, 0.95), tip: rgba(lighten(p2, 0.35), 0.98),
      color: p1, rim: gold, vein: rgba(lighten(p1, 0.5), 0.4), alpha: 0.95
    });
  }
  drawGem(ctx, cx, crestY, half * 0.07, half * 0.08, tier.gem, {
    glow: tier.value >= 32,
    setting: "rgba(48,32,8,0.72)",
    sparkle: true
  });

  /* 底部双叶与珠饰 */
  drawLeaf(ctx, {
    x: cx - half * 0.06, y: cy + half * 0.82, len: half * 0.17, wid: half * 0.07,
    rot: -0.55, color: rgba(tier.flourish, 0.8), alpha: 0.7, vein: false
  });
  drawLeaf(ctx, {
    x: cx + half * 0.06, y: cy + half * 0.82, len: half * 0.17, wid: half * 0.07,
    rot: Math.PI + 0.55, color: rgba(tier.flourish, 0.8), alpha: 0.7, vein: false
  });
  ctx.save();
  ctx.fillStyle = gold;
  for (const dir of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.arc(cx + dir * half * 0.032, cy + half * 0.9, half * (dir === 0 ? 0.012 : 0.008), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** 角落的小藤枝，让方形边缘不空 */
function drawCornerSprig(ctx, cx, cy, half, tier, rng) {
  const gold = rgba(tier.flourish, 0.55);
  const corners = [
    [cx - half * 0.83, cy - half * 0.83, 1, 1],
    [cx + half * 0.83, cy - half * 0.83, -1, 1],
    [cx - half * 0.83, cy + half * 0.83, 1, -1],
    [cx + half * 0.83, cy + half * 0.83, -1, -1]
  ];
  for (const [x, y, sx, sy] of corners) {
    drawFiligreeCorner(ctx, x, y, half * 0.46, sx < 0, sy < 0, gold, 0.6, 0.75);
  }
  /* 上沿垂下的两串小叶 */
  for (const dir of [-1, 1]) {
    const x = cx + dir * half * 0.36;
    for (let i = 0; i < 3; i++) {
      drawLeaf(ctx, {
        x: x + dir * i * half * 0.035,
        y: cy - half * 0.88,
        len: half * (0.17 - i * 0.03),
        wid: half * 0.055,
        rot: Math.PI + dir * (0.35 + i * 0.15),
        color: rgba(tier.flourish, 0.52), alpha: 0.5, vein: false
      });
    }
  }
}

function buildTierSprite(tier, index) {
  const S = TILE_SPRITE;
  const { canvas, ctx } = makeCanvas(S, S);
  const cx = S / 2;
  const cy = S / 2;
  const face = S * FACE_RATIO;
  const half = face / 2;
  const x0 = cx - half;
  const y0 = cy - half;
  const cut = face * 0.155;
  const bulge = face * 0.013;
  const round = face * 0.027;
  const inset = face * 0.043;
  const fw = face - inset * 2;
  const fx0 = x0 + inset;
  const fy0 = y0 + inset;
  const rng = rngFrom(hashStr(tier.key) ^ (index * 2654435761));

  /* 落影：烘焙进图集，运行期不再使用 shadowBlur */
  ctx.save();
  ctx.shadowColor = "rgba(1,8,6,0.66)";
  ctx.shadowBlur = S * 0.034;
  ctx.shadowOffsetY = S * 0.02;
  slabPath(ctx, x0, y0, face, face, cut, bulge, round);
  ctx.fillStyle = "#07130d";
  ctx.fill();
  ctx.restore();

  /* 金属外框：四角偏亮、对角压暗，形成打薄的金边 */
  slabPath(ctx, x0, y0, face, face, cut, bulge, round);
  const band = ctx.createLinearGradient(x0, y0, x0 + face, y0 + face);
  band.addColorStop(0, lighten(tier.flourish, 0.66));
  band.addColorStop(0.14, lighten(tier.flourish, 0.26));
  band.addColorStop(0.4, darken(tier.rim, 0.1));
  band.addColorStop(0.62, darken(tier.rim, 0.34));
  band.addColorStop(0.84, lighten(tier.flourish, 0.12));
  band.addColorStop(1, darken(tier.rim, 0.56));
  ctx.fillStyle = band;
  ctx.fill();

  /* 内嵌面板：整块宝石石面 */
  slabPath(ctx, fx0, fy0, fw, fw, cut * 0.82, bulge * 0.7, round * 0.8);
  const baseG = ctx.createLinearGradient(fx0, fy0, fx0 + fw, fy0 + fw);
  baseG.addColorStop(0, lighten(tier.face, 0.12));
  baseG.addColorStop(0.3, lighten(tier.face, 0.01));
  baseG.addColorStop(0.66, darken(tier.face, 0.14));
  baseG.addColorStop(1, darken(tier.face, 0.3));
  ctx.fillStyle = baseG;
  ctx.fill();

  ctx.save();
  slabPath(ctx, fx0, fy0, fw, fw, cut * 0.82, bulge * 0.7, round * 0.8);
  ctx.clip();

  /* 顶部月光 + 底部压暗 + 四周暗角 */
  let lg = ctx.createRadialGradient(cx - half * 0.36, cy - half * 0.44, 0, cx - half * 0.36, cy - half * 0.44, face * 0.78);
  lg.addColorStop(0, rgba(tier.core, 0.5));
  lg.addColorStop(0.48, rgba(tier.core, 0.1));
  lg.addColorStop(1, rgba(tier.core, 0));
  ctx.fillStyle = lg;
  ctx.fillRect(fx0, fy0, fw, fw);
  lg = ctx.createLinearGradient(0, cy + half * 0.02, 0, fy0 + fw);
  lg.addColorStop(0, "rgba(8,20,14,0)");
  lg.addColorStop(1, "rgba(4,14,9,0.4)");
  ctx.fillStyle = lg;
  ctx.fillRect(fx0, fy0, fw, fw);
  lg = ctx.createRadialGradient(cx, cy, face * 0.28, cx, cy, face * 0.67);
  lg.addColorStop(0, "rgba(0,0,0,0)");
  lg.addColorStop(0.72, rgba(darken(tier.rim, 0.2), 0.12));
  lg.addColorStop(1, rgba(darken(tier.rim, 0.45), 0.4));
  ctx.fillStyle = lg;
  ctx.fillRect(fx0, fy0, fw, fw);

  /* 花冠背光：压暗徽章四周，让花瓣从石面浮出来 */
  const halo = ctx.createRadialGradient(cx, cy, face * 0.1, cx, cy, face * 0.47);
  halo.addColorStop(0, rgba(darken(tier.rim, 0.2), 0.24));
  halo.addColorStop(0.5, rgba(darken(tier.rim, 0.38), 0.15));
  halo.addColorStop(1, rgba(darken(tier.rim, 0.5), 0));
  ctx.fillStyle = halo;
  ctx.fillRect(fx0, fy0, fw, fw);

  /* 织锦暗纹 + 石材纹理 */
  drawDamask(ctx, cx, cy, fw * 0.47, tier, rng);
  drawContourTexture(ctx, fx0, fy0, fw, fw, rng, 26, rgba(darken(tier.face, 0.34), 0.09));
  drawGrain(ctx, fx0, fy0, fw, fw, 70, rng, rgba(lighten(tier.face, 0.5), 0.08), rgba(6,18,12, 0.07));

  /* 内嵌双金线：沿星切轮廓收边 */
  ctx.save();
  slabPath(ctx, fx0 + fw * 0.03, fy0 + fw * 0.03, fw * 0.94, fw * 0.94, cut * 0.72, bulge * 0.58, round * 0.7);
  ctx.strokeStyle = rgba(tier.flourish, 0.7);
  ctx.lineWidth = Math.max(0.8, face * 0.005);
  ctx.stroke();
  slabPath(ctx, fx0 + fw * 0.043, fy0 + fw * 0.043, fw * 0.914, fw * 0.914, cut * 0.68, bulge * 0.54, round * 0.66);
  ctx.strokeStyle = "rgba(255,242,200,0.26)";
  ctx.lineWidth = Math.max(0.5, face * 0.0024);
  ctx.stroke();
  ctx.restore();

  /* 花冠与角饰 */
  drawWreath(ctx, cx, cy, half, tier, rng, index);
  drawCornerSprig(ctx, cx, cy, half, tier, rng);

  /* 中央宝石徽章：深底托浅金数字 */
  const digits = String(tier.value).length;
  const numY = cy + face * 0.004;
  const cameo = drawCameoPlate(ctx, cx, numY, face, tier, digits);

  /* 数字：自动缩放到徽章安全宽度 */
  let fs = face * (digits <= 1 ? 0.34 : digits === 2 ? 0.31 : digits === 3 ? 0.265 : digits === 4 ? 0.225 : 0.195);
  fs = Math.min(fs, cameo.h * 0.76);
  ctx.font = "700 " + fs + "px " + SERIF;
  const maxW = cameo.w * 0.78;
  const tw = ctx.measureText(String(tier.value)).width;
  if (tw > maxW) fs *= maxW / tw;
  drawEngravedText(ctx, tier.value, cx, numY, {
    size: fs,
    weight: 700,
    ink: mixHex("#fff8e4", tier.core, 0.18),
    highlight: "rgba(255,255,255,0.34)",
    shadow: "rgba(2,8,5,0.82)",
    stroke: "rgba(4,12,8,0.72)",
    strokeWidth: Math.max(1.3, fs * 0.055),
    glow: tier.celestial ? rgba(tier.gem, 0.65) : null
  });

  /* 徽章两侧的金珠 */
  ctx.save();
  ctx.fillStyle = rgba(tier.flourish, 0.92);
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + dir * cameo.w * 0.43, numY + cameo.h * 0.18, face * 0.0065, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  /* 高阶段位：随机星芒与微光尘 */
  if (tier.celestial) {
    for (let i = 0; i < 8; i++) {
      const a = rng() * TAU;
      const rr = half * (0.5 + rng() * 0.42);
      drawSparkle(ctx, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, face * (0.009 + rng() * 0.013), "#fffbe0", 0.5 + rng() * 0.4, rng() * TAU);
    }
  }

  /* 玻璃罩光 */
  drawSheen(ctx, fx0, fy0, fw, fw, face * 0.16, 0.12);
  ctx.restore();

  /* 外框：暗色压边 → 金色倒角 → 内阴影线 */
  slabPath(ctx, x0, y0, face, face, cut, bulge, round);
  ctx.lineWidth = Math.max(2, face * 0.017);
  ctx.strokeStyle = rgba(darken(tier.rim, 0.68), 0.97);
  ctx.stroke();
  slabPath(ctx, x0 + face * 0.013, y0 + face * 0.013, face * 0.974, face * 0.974, cut * 0.94, bulge * 0.9, round * 0.95);
  const rimG = ctx.createLinearGradient(x0, y0, x0 + face * 0.6, y0 + face);
  rimG.addColorStop(0, "rgba(255,246,208,0.95)");
  rimG.addColorStop(0.28, rgba(lighten(tier.gem, 0.34), 0.8));
  rimG.addColorStop(0.58, rgba(tier.flourish, 0.8));
  rimG.addColorStop(1, "rgba(96,67,24,0.9)");
  ctx.strokeStyle = rimG;
  ctx.lineWidth = Math.max(1, face * 0.0078);
  ctx.stroke();
  slabPath(ctx, x0 + face * 0.031, y0 + face * 0.031, face * 0.938, face * 0.938, cut * 0.86, bulge * 0.8, round * 0.88);
  ctx.strokeStyle = "rgba(28,17,4,0.52)";
  ctx.lineWidth = Math.max(0.7, face * 0.003);
  ctx.stroke();

  /* 四角金花钿：压在边框与面板的交接处 */
  const ros = face * 0.03;
  const cornerIn = cut * 0.52;
  drawRosette(ctx, x0 + cornerIn, y0 + cornerIn, ros, tier);
  drawRosette(ctx, x0 + face - cornerIn, y0 + cornerIn, ros, tier);
  drawRosette(ctx, x0 + cornerIn, y0 + face - cornerIn, ros, tier);
  drawRosette(ctx, x0 + face - cornerIn, y0 + face - cornerIn, ros, tier);

  /* 四边中点的金扣：呼应星切轮廓的尖角 */
  for (const [px, py] of [
    [cx, y0 + face * 0.017],
    [cx, y0 + face - face * 0.017],
    [x0 + face * 0.017, cy],
    [x0 + face - face * 0.017, cy]
  ]) {
    drawGem(ctx, px, py, face * 0.0125, face * 0.0145, tier.gem, {
      setting: "rgba(38,24,6,0.8)", sparkle: face > 260, glow: false
    });
  }

  return canvas;
}

/* 永恒阶位：超过 8192 后使用冷月石版本 */
function eternalTier() {
  return ETERNAL_TIER;
}

export class TileAtlas {
  constructor() {
    this.cache = new Map();
  }

  keyFor(value) {
    const n = Number(value) || 0;
    if (n > 8192) return "eternal";
    return String(tierForValue(n).value);
  }

  get(value) {
    const key = this.keyFor(value);
    if (this.cache.has(key)) return this.cache.get(key);
    const tier = key === "eternal" ? eternalTier() : tierForValue(value);
    const index = key === "eternal" ? TIERS.length : tierIndexForValue(value);
    const sprite = buildTierSprite(tier, Math.max(0, index));
    this.cache.set(key, sprite);
    return sprite;
  }

  /** 预热全部阶位，避免首次合成时卡一帧 */
  warm(all = false) {
    for (const t of TIERS) this.get(t.value);
    if (all) this.get(16384);
  }

  /**
   * 绘制一枚宝石砖。size 是视觉边长（含阴影留白）。
   * opts: alpha, scale, rot(弧度), flash(0~1)
   */
  draw(ctx, value, cx, cy, size, opts = {}) {
    const sprite = this.get(value);
    const s = size * (opts.scale == null ? 1 : opts.scale);
    ctx.save();
    ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    ctx.translate(cx, cy);
    if (opts.rot) ctx.rotate(opts.rot);
    ctx.drawImage(sprite, -s / 2, -s / 2, s, s);
    if (opts.flash > 0) {
      const tier = tierForValue(value);
      ctx.globalCompositeOperation = "screen";
      glow(ctx, 0, 0, s * 0.42, tier.gem, 0.42 * opts.flash);
    }
    ctx.restore();
  }
}

export const tileAtlas = new TileAtlas();
export { buildTierSprite };
