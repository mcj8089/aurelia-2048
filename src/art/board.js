/**
 * AURELIA · 棋盘绘制
 * ------------------------------------------------------------------
 * 棋盘被画成一件真正的温室收藏品：
 *   黑檀底座 → 月长石镶嵌 → 金色藤蔓浮雕 → 天鹅绒凹槽 → 内嵌格位
 * 全部一次性预渲染（设备像素分辨率），运行期只有 drawImage。
 *
 * computeBoardLayout() 是格子坐标的唯一权威，渲染层与棋盘绘制共用。
 */

import {
  TAU, rgba, lighten, darken, makeCanvas, rngFrom, hashStr,
  roundRect, drawLeaf, drawPetal, drawGem, drawSparkle, glow,
  goldGradient, drawFiligreeCorner, drawLaurelArc, drawSpacedText,
  drawGrain, drawContourTexture, drawSheen, scallopPath, SERIF, mixHex
} from "./brush.js";

const SHADOW_MARGIN = 0.012;

export function computeBoardLayout(size, W) {
  const n = Math.max(3, Math.min(6, Number(size) || 4));
  const scale = W / 800;
  const outer = W * SHADOW_MARGIN;
  const body = W - outer * 2;
  const frame = W * (n >= 6 ? 0.043 : 0.048);
  const wellInset = W * (n >= 6 ? 0.083 : 0.093);
  const pad = W * (n >= 6 ? 0.014 : 0.019);
  const gap = W * (n >= 6 ? 0.010 : n === 5 ? 0.0115 : 0.0135);
  const cellStart = wellInset + pad;
  const cellArea = W - cellStart * 2;
  const cell = (cellArea - gap * (n - 1)) / n;
  const wellSize = W - wellInset * 2;
  return {
    n, W, scale, outer, body, frame, wellInset, wellSize, pad, gap, cell, cellStart, cellArea,
    tileDraw: cell * 1.065,
    cellCenter(row, col) {
      return {
        x: cellStart + cell * (col + 0.5) + gap * col,
        y: cellStart + cell * (row + 0.5) + gap * row
      };
    },
    cellRect(row, col) {
      return {
        x: cellStart + (cell + gap) * col,
        y: cellStart + (cell + gap) * row,
        w: cell,
        h: cell
      };
    }
  };
}

/* ----------------------------- 局部纹饰 ----------------------------- */

function rosette(ctx, x, y, r, opts = {}) {
  const o = opts;
  const petals = o.petals || 8;
  const gold = o.gold || "#e8c476";
  /* 背面藤环 */
  drawLaurelArc(ctx, x, y, r * 1.22, r * 1.22, 0, TAU, 10, rgba(gold, 0.4), 1, 0.5);
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU + 0.2;
    drawPetal(ctx, {
      x: x + Math.cos(a) * r * 0.44,
      y: y + Math.sin(a) * r * 0.44,
      len: r * 0.82,
      wid: r * 0.42,
      rot: a + Math.PI / 2,
      base: rgba(darken(gold, 0.42), 0.9),
      mid: rgba(gold, 0.85),
      tip: rgba(lighten(gold, 0.5), 0.92),
      rim: "rgba(44,28,7,0.55)",
      vein: "rgba(255,245,200,0.25)",
      alpha: o.alpha == null ? 1 : o.alpha
    });
  }
  const inner = r * 0.32;
  const g = ctx.createRadialGradient(x - inner * 0.3, y - inner * 0.4, 0, x, y, inner);
  g.addColorStop(0, "#fff4c8");
  g.addColorStop(0.55, gold);
  g.addColorStop(1, darken(gold, 0.45));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, inner, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,24,4,0.55)";
  ctx.lineWidth = Math.max(0.5, r * 0.03);
  ctx.stroke();
  drawGem(ctx, x, y, inner * 0.72, inner * 0.8, o.gem || "#8fe0b6", { sparkle: false, glow: false });
  if (r > 14) drawSparkle(ctx, x + inner * 0.4, y - inner * 0.5, r * 0.09, "#fff8d8", 0.7, 0.4);
}

/** 沿一条二次曲线布置叶片，形成浮雕藤蔓 */
function vine(ctx, x0, y0, cx, cy, x1, y1, leaves, color, alpha = 0.7) {
  ctx.save();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineCap = "round";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();
  for (let i = 0; i < leaves; i++) {
    const t = (i + 0.55) / (leaves + 0.4);
    const mt = 1 - t;
    const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
    const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
    const dx = 2 * mt * (cx - x0) + 2 * t * (x1 - cx);
    const dy = 2 * mt * (cy - y0) + 2 * t * (y1 - cy);
    const ang = Math.atan2(dy, dx);
    const side = i % 2 ? 1 : -1;
    const len = 5 + (i % 3) * 2.5;
    drawLeaf(ctx, {
      x: px, y: py, len, wid: len * 0.46,
      rot: ang + side * 0.95 + Math.PI / 2,
      color, alpha: alpha * 0.9, vein: false
    });
  }
  ctx.restore();
}

function cellSlot(ctx, layout, row, col, rng) {
  const n = layout.n;
  const r = layout.cellRect(row, col);
  const inset = layout.gap * 0.36;
  const x = r.x + inset;
  const y = r.y + inset;
  const w = r.w - inset * 2;
  const h = r.h - inset * 2;
  const rad = w * 0.14;
  const tint = mixHex("#082018", "#0a2a1e", rng() * 0.8);

  /* 凹槽投影（左上暗、右下微光） */
  ctx.save();
  roundRect(ctx, x, y, w, h, rad);
  ctx.fillStyle = "rgba(2,9,6,0.55)";
  ctx.fill();
  ctx.restore();

  roundRect(ctx, x + w * 0.007, y + h * 0.009, w * 0.986, h * 0.982, rad);
  const g = ctx.createLinearGradient(x, y, x + w * 0.6, y + h);
  g.addColorStop(0, darken(tint, 0.22));
  g.addColorStop(0.5, tint);
  g.addColorStop(1, lighten(tint, 0.1));
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  roundRect(ctx, x, y, w, h, rad);
  ctx.clip();
  /* 顶部内阴影 + 底部反光 */
  let lg = ctx.createLinearGradient(0, y, 0, y + h);
  lg.addColorStop(0, "rgba(0,0,0,0.42)");
  lg.addColorStop(0.28, "rgba(0,0,0,0.08)");
  lg.addColorStop(0.82, "rgba(120,210,170,0.035)");
  lg.addColorStop(1, "rgba(160,230,190,0.08)");
  ctx.fillStyle = lg;
  ctx.fillRect(x, y, w, h);
  /* 天鹅绒纹理：极细短绒 */
  const fibers = layout.n >= 6 ? 32 : 48;
  for (let i = 0; i < fibers; i++) {
    const px = x + rng() * w;
    const py = y + rng() * h;
    const l = 1 + rng() * 3;
    ctx.strokeStyle = rng() > 0.45 ? "rgba(150,230,190,0.05)" : "rgba(0,0,0,0.09)";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + (rng() - 0.5) * 2, py + l);
    ctx.stroke();
  }
  /* 刻在绒面上的小花印 */
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.globalAlpha = 0.075;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i / 5) * TAU);
    ctx.beginPath();
    ctx.ellipse(0, -w * 0.075, w * 0.037, w * 0.07, 0, 0, TAU);
    ctx.strokeStyle = "#a9e7c9";
    ctx.lineWidth = Math.max(0.5, w * 0.007);
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.022, 0, TAU);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  /* 金线描边 + 四角钉 */
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, rad);
  ctx.strokeStyle = "rgba(232,196,118,0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();
  const dot = Math.max(0.7, w * 0.008);
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.arc(x + w * 0.08 + dx * w * 0.84, y + h * 0.08 + dy * h * 0.84, dot, 0, TAU);
    ctx.fillStyle = "rgba(232,196,118,0.28)";
    ctx.fill();
  }
}

/* ----------------------------- 主绘制 ----------------------------- */

export function paintBoard(size, W) {
  const layout = computeBoardLayout(size, W);
  const { canvas, ctx } = makeCanvas(W, W);
  const n = layout.n;
  const o = layout.outer;
  const bodyR = W * 0.036;
  const rng = rngFrom(hashStr("aurelia-board-" + n) ^ 0x9e3779b9);

  /* 1. 外部投影 */
  ctx.save();
  ctx.shadowColor = "rgba(1,7,5,0.72)";
  ctx.shadowBlur = W * 0.045;
  ctx.shadowOffsetY = W * 0.018;
  roundRect(ctx, o, o, W - o * 2, W - o * 2, bodyR);
  ctx.fillStyle = "#05100b";
  ctx.fill();
  ctx.restore();

  /* 2. 底座：黑檀 + 墨绿漆面 */
  roundRect(ctx, o, o, W - o * 2, W - o * 2, bodyR);
  const wood = ctx.createLinearGradient(o, o, o + W * 0.6, o + W);
  wood.addColorStop(0, "#173b2c");
  wood.addColorStop(0.32, "#0c261c");
  wood.addColorStop(0.68, "#081c15");
  wood.addColorStop(1, "#020c08");
  ctx.fillStyle = wood;
  ctx.fill();

  ctx.save();
  roundRect(ctx, o, o, W - o * 2, W - o * 2, bodyR);
  ctx.clip();
  drawContourTexture(ctx, o, o, W, W, rng, 44, "rgba(180,220,190,0.035)");
  drawContourTexture(ctx, o, o, W, W, rng, 22, "rgba(0,0,0,0.14)");
  drawGrain(ctx, o, o, W, W, 280, rng, "rgba(190,235,205,0.04)", "rgba(0,0,0,0.09)");
  /* 顶部月光照在漆面上 */
  const topLight = ctx.createRadialGradient(W * 0.44, W * 0.06, 0, W * 0.44, W * 0.06, W * 0.8);
  topLight.addColorStop(0, "rgba(148,220,186,0.16)");
  topLight.addColorStop(0.55, "rgba(148,220,186,0.03)");
  topLight.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = topLight;
  ctx.fillRect(o, o, W, W);
  ctx.restore();

  /* 3. 外层金边（粗细两层 + 高光） */
  const gold = goldGradient(ctx, o, o, o + W * 0.72, o + W, 1);
  roundRect(ctx, o + W * 0.003, o + W * 0.003, W - o * 2 - W * 0.006, W - o * 2 - W * 0.006, bodyR * 0.98);
  ctx.strokeStyle = gold;
  ctx.lineWidth = W * 0.011;
  ctx.stroke();
  roundRect(ctx, o + W * 0.012, o + W * 0.012, W - o * 2 - W * 0.024, W - o * 2 - W * 0.024, bodyR * 0.94);
  ctx.strokeStyle = "rgba(20,12,3,0.6)";
  ctx.lineWidth = W * 0.0035;
  ctx.stroke();
  roundRect(ctx, o + W * 0.017, o + W * 0.017, W - o * 2 - W * 0.034, W - o * 2 - W * 0.034, bodyR * 0.9);
  ctx.strokeStyle = "rgba(255,238,186,0.2)";
  ctx.lineWidth = W * 0.0018;
  ctx.stroke();

  /* 4. 边框藤蔓浮雕 */
  const f = layout.frame + o;
  const inset = W * 0.028;
  const gx0 = o + inset;
  const gx1 = W - o - inset;
  vine(ctx, gx0, o + W * 0.036, W * 0.3, o + W * 0.012, W * 0.5 - W * 0.03, o + W * 0.034, 8, "#7d9c67", 0.32);
  vine(ctx, gx1, o + W * 0.036, W * 0.7, o + W * 0.012, W * 0.5 + W * 0.03, o + W * 0.034, 8, "#7d9c67", 0.32);
  vine(ctx, gx0, W - o - W * 0.036, W * 0.32, W - o - W * 0.014, W * 0.5 - W * 0.04, W - o - W * 0.03, 7, "#6d8d5b", 0.26);
  vine(ctx, gx1, W - o - W * 0.036, W * 0.7, W - o - W * 0.014, W * 0.5 + W * 0.04, W - o - W * 0.03, 7, "#6d8d5b", 0.26);
  vine(ctx, o + W * 0.03, gx0, o + W * 0.01, W * 0.36, o + W * 0.028, W * 0.5 - W * 0.03, 6, "#69875a", 0.24);
  vine(ctx, o + W * 0.03, gx1, o + W * 0.01, W * 0.64, o + W * 0.028, W * 0.5 + W * 0.03, 6, "#69875a", 0.24);
  vine(ctx, W - o - W * 0.03, gx0, W - o - W * 0.01, W * 0.36, W - o - W * 0.028, W * 0.5 - W * 0.03, 6, "#69875a", 0.24);
  vine(ctx, W - o - W * 0.03, gx1, W - o - W * 0.01, W * 0.64, W - o - W * 0.028, W * 0.5 + W * 0.03, 6, "#69875a", 0.24);

  /* 5. 四角玫瑰花结 */
  const rr = W * 0.062;
  for (const [x, y] of [
    [o + W * 0.062, o + W * 0.062],
    [W - o - W * 0.062, o + W * 0.062],
    [o + W * 0.062, W - o - W * 0.062],
    [W - o - W * 0.062, W - o - W * 0.062]
  ]) {
    rosette(ctx, x, y, rr, { petals: 8, gem: "#86d9ad", alpha: 0.96 });
  }

  /* 6. 顶冠与底部铭文 */
  const crestY = o + W * 0.043;
  scallopPath(ctx, W / 2, crestY, W * 0.052, W * 0.033, 14, 0.16);
  const crest = ctx.createLinearGradient(W / 2 - W * 0.05, crestY, W / 2 + W * 0.05, crestY + W * 0.04);
  crest.addColorStop(0, "#f6e2ac");
  crest.addColorStop(0.5, "#c79f55");
  crest.addColorStop(1, "#6f4e1c");
  ctx.fillStyle = crest;
  ctx.fill();
  ctx.strokeStyle = "rgba(35,20,4,0.66)";
  ctx.lineWidth = Math.max(0.8, W * 0.0022);
  ctx.stroke();
  drawGem(ctx, W / 2, crestY + W * 0.002, W * 0.009, W * 0.011, "#b9ffe0", { setting: "rgba(30,18,4,0.5)", sparkle: false });
  for (const dir of [-1, 1]) {
    drawLeaf(ctx, {
      x: W / 2 + dir * W * 0.06, y: crestY + W * 0.012,
      len: W * 0.026, wid: W * 0.010,
      rot: dir > 0 ? -0.75 : Math.PI + 0.75,
      color: "#91a96e", alpha: 0.65, vein: false
    });
  }
  drawSpacedText(ctx, "AURELIA · GARDEN OF GEMS", W / 2, W - o - W * 0.042, W * 0.0034, {
    size: W * 0.0145,
    weight: 600,
    color: "#d8bd83",
    alpha: 0.62
  });

  /* 7. 井口金框 */
  const well = layout.wellInset;
  const wellRad = W * 0.03;
  /* 外沿暗压 */
  roundRect(ctx, well - W * 0.009, well - W * 0.009, layout.wellSize + W * 0.018, layout.wellSize + W * 0.018, wellRad * 1.15);
  ctx.strokeStyle = "rgba(6,4,1,0.72)";
  ctx.lineWidth = W * 0.009;
  ctx.stroke();
  roundRect(ctx, well, well, layout.wellSize, layout.wellSize, wellRad);
  const rimGold = goldGradient(ctx, well, well, W - well, W - well, 1);
  ctx.strokeStyle = rimGold;
  ctx.lineWidth = W * 0.0085;
  ctx.stroke();
  roundRect(ctx, well + W * 0.0065, well + W * 0.0065, layout.wellSize - W * 0.013, layout.wellSize - W * 0.013, wellRad * 0.94);
  ctx.strokeStyle = "rgba(255,242,198,0.32)";
  ctx.lineWidth = W * 0.0018;
  ctx.stroke();

  /* 8. 井内天鹅绒 */
  ctx.save();
  roundRect(ctx, well, well, layout.wellSize, layout.wellSize, wellRad);
  ctx.clip();
  const wellG = ctx.createRadialGradient(W * 0.48, W * 0.32, 0, W * 0.5, W * 0.5, W * 0.62);
  wellG.addColorStop(0, "#0d3325");
  wellG.addColorStop(0.52, "#092419");
  wellG.addColorStop(1, "#04120c");
  ctx.fillStyle = wellG;
  ctx.fillRect(well, well, layout.wellSize, layout.wellSize);
  drawGrain(ctx, well, well, layout.wellSize, layout.wellSize, 220, rng, "rgba(160,230,195,0.045)", "rgba(0,0,0,0.12)");
  /* 绒面斜向光泽 */
  const sheen = ctx.createLinearGradient(well, well, W - well, W - well);
  sheen.addColorStop(0, "rgba(180,240,210,0.06)");
  sheen.addColorStop(0.35, "rgba(180,240,210,0.012)");
  sheen.addColorStop(0.6, "rgba(0,0,0,0.06)");
  sheen.addColorStop(1, "rgba(0,0,0,0.18)");
  ctx.fillStyle = sheen;
  ctx.fillRect(well, well, layout.wellSize, layout.wellSize);
  /* 四角内藤 */
  for (const [x, y, sx, sy] of [
    [well + W * 0.02, well + W * 0.02, 1, 1],
    [W - well - W * 0.02, well + W * 0.02, -1, 1],
    [well + W * 0.02, W - well - W * 0.02, 1, -1],
    [W - well - W * 0.02, W - well - W * 0.02, -1, -1]
  ]) {
    drawFiligreeCorner(ctx, x, y, W * 0.075, sx < 0, sy < 0, "#c8a45c", 0.22, 0.8);
  }
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) cellSlot(ctx, layout, r, c, rng);
  }
  /* 井内暗角 */
  const vig = ctx.createRadialGradient(W / 2, W / 2, layout.wellSize * 0.25, W / 2, W / 2, layout.wellSize * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(0.75, "rgba(0,0,0,0.12)");
  vig.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = vig;
  ctx.fillRect(well, well, layout.wellSize, layout.wellSize);
  ctx.restore();

  /* 9. 整块玻璃罩光 + 边角星芒 */
  ctx.save();
  roundRect(ctx, o + W * 0.006, o + W * 0.006, W - (o + W * 0.006) * 2, W - (o + W * 0.006) * 2, bodyR * 0.95);
  ctx.clip();
  ctx.globalCompositeOperation = "screen";
  const glass = ctx.createLinearGradient(o, o, o + W * 0.7, o + W * 0.8);
  glass.addColorStop(0, "rgba(255,255,255,0.07)");
  glass.addColorStop(0.18, "rgba(255,255,255,0.015)");
  glass.addColorStop(0.5, "rgba(255,255,255,0)");
  glass.addColorStop(1, "rgba(255,255,255,0.025)");
  ctx.fillStyle = glass;
  ctx.fillRect(o, o, W, W);
  ctx.restore();
  drawSparkle(ctx, o + W * 0.09, o + W * 0.1, W * 0.008, "#fff4ca", 0.6, 0.2);
  drawSparkle(ctx, W - o - W * 0.11, W - o - W * 0.12, W * 0.006, "#fff4ca", 0.45, 0.7);

  return { canvas, layout };
}

export default paintBoard;
