/**
 * AURELIA · 分享面板与分享卡
 * ------------------------------------------------------------------
 * 分享卡为 1200×630 的完整绘制：真实棋盘截图、园丁之名、分数、
 * 最稀有花朵、AURELIA 标志、pipygames.com 与二维码。
 *
 * 九个平台：
 *   Facebook / X / Reddit / WhatsApp / Telegram / LinkedIn → 官方 intent；
 *   YouTube / TikTok / Instagram → 打开上传页 + 保存卡片 + 复制链接；
 *   移动端另提供系统分享（Web Share API，带图片文件）。
 */

import { SHARE_PLATFORMS, cleanName } from "../core/share.js";
import { GAME_CONFIG, tierForValue } from "../../config/game.config.js";
import {
  TAU, SERIF, SANS, rgba, clamp,
  roundRect, drawPetal, drawLeaf, drawGem, drawSparkle, glow,
  goldGradient, drawFiligreeCorner, drawLaurelArc, drawSheen, drawGrain, rngFrom
} from "../art/brush.js";

const CARD_W = 1200;
const CARD_H = 630;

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

function esc(s) {
  return String(s == null ? "" : s);
}

export class ShareUI {
  constructor({ i18n, save, audio, share, assets, ui, renderer, track } = {}) {
    this.i18n = i18n;
    this.save = save;
    this.audio = audio;
    this.share = share;
    this.assets = assets;
    this.ui = ui;
    this.renderer = renderer;
    this.track = typeof track === "function" ? track : () => {};
    this.canvas = null;
    this.ctx = null;
    this.open = false;
    this.from = "menu";
    this._blob = null;
    this._blobAt = 0;
    this._redrawTimer = 0;
    this._pasteTimer = 0;
    this._built = false;
    this._snapshot = null;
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
    this.canvas = $("share-card-canvas");
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.dom = {
      modal: $("modal-share"),
      name: $("share-name"),
      nameMsg: $("share-name-msg"),
      grid: $("platform-grid"),
      pasteHint: $("share-paste-hint"),
      qr: $("modal-share") ? $("modal-share").querySelector(".share-qr img") : null
    };
    this._buildPlatforms();
    this._bindName();
    return this;
  }

  _buildPlatforms() {
    const grid = this.dom.grid;
    if (!grid) return;
    grid.innerHTML = "";
    for (const p of SHARE_PLATFORMS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "platform-btn";
      btn.style.setProperty("--tint", p.tint);
      btn.setAttribute("data-platform", p.id);
      btn.setAttribute("aria-label", p.label);
      const icon = document.createElement("span");
      icon.className = "platform-btn__icon";
      icon.innerHTML = '<svg><use href="#i-' + p.id + '"/></svg>';
      const label = document.createElement("span");
      label.className = "platform-btn__label";
      label.textContent = p.label;
      btn.appendChild(icon);
      btn.appendChild(label);
      if (p.needsCard) {
        const badge = document.createElement("span");
        badge.className = "platform-btn__badge";
        badge.innerHTML = '<svg style="width:9px;height:9px;display:block"><use href="#i-download"/></svg>';
        badge.setAttribute("aria-hidden", "true");
        btn.appendChild(badge);
      }
      btn.addEventListener("click", () => this.shareTo(p.id));
      grid.appendChild(btn);
    }
  }

  _bindName() {
    const input = this.dom.name;
    if (!input) return;
    const commit = (notify) => {
      const raw = input.value;
      if (!/^[\p{L}\p{N} .'_·-]*$/u.test(raw)) {
        this._nameMsg(this.t("field_name_error"), true);
        return;
      }
      const cleaned = cleanName(raw);
      input.value = cleaned;
      if (this.share) this.share.setName(cleaned);
      else if (this.save) this.save.setName(cleaned);
      if (notify) this._nameMsg(cleaned ? this.t("field_name_saved") : "", false);
      this.scheduleCard();
    };
    input.addEventListener("input", () => {
      this._nameMsg("", false);
      clearTimeout(this._redrawTimer);
      this._redrawTimer = setTimeout(() => commit(false), 180);
    });
    input.addEventListener("change", () => commit(true));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit(true);
        input.blur();
      }
    });
  }

  _nameMsg(text, error) {
    const el = this.dom.nameMsg;
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("is-error", !!error);
  }

  setContext(ctx) {
    if (!this.share) return;
    this.share.setContext(ctx || {});
    if (this.open) this.scheduleCard();
  }

  setSnapshot(canvas) {
    this._snapshot = canvas || null;
    if (this.open) this.scheduleCard();
  }

  /* ------------------------------ 打开 / 关闭 ------------------------------ */

  openPanel({ context, from = "menu", onClose = null } = {}) {
    this.init();
    if (context && this.share) this.share.setContext(context);
    this.from = from;
    this.open = true;
    const name = this.save ? this.save.state.name : "";
    if (this.share) this.share.setName(name);
    if (this.dom.name) this.dom.name.value = name;
    this._nameMsg("", false);
    this._hidePasteHint();
    this._refreshQr();
    this.drawCard();
    if (this.ui) {
      this.ui.openModal("modal-share", {
        onClose: () => {
          this.open = false;
          this.track("share_close", { from });
          if (typeof onClose === "function") onClose();
        }
      });
    }
    if (this.audio) this.audio.playSfx("share_pop");
    this.track("share_open", { from, mode: this.share ? this.share.context.size : 0 });
    return this;
  }

  close() {
    this.open = false;
    if (this.ui) this.ui.closeModal();
  }

  refreshI18n() {
    if (this.open) this.drawCard();
  }

  _refreshQr() {
    const img = this.dom.qr;
    if (!img) return;
    const src = img.getAttribute("data-asset") || "assets/images/qr-game.png";
    if (window.__EMBEDDED_IMAGES__ && window.__EMBEDDED_IMAGES__[src]) img.src = window.__EMBEDDED_IMAGES__[src];
  }

  scheduleCard() {
    clearTimeout(this._redrawTimer);
    this._redrawTimer = setTimeout(() => this.drawCard(), 120);
  }

  /* ------------------------------ 分享动作 ------------------------------ */

  _shareUrl(platform) {
    if (!this.share) return "https://pipygames.com/games/aurelia-2048/";
    return this.share.shareUrl(platform || null);
  }

  _count(platform, ok, extra) {
    if (this.share) {
      this.share.trackShare(platform, ok, extra);
      this.share.countShare();
    }
    this.track("share_action", Object.assign({ platform, ok: !!ok }, extra || {}));
  }

  async copyLink(platform) {
    const url = this._shareUrl(platform);
    const text = this.share ? this.share.caption() + "\n" + url : url;
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        ta.remove();
      } catch (e) {
        ok = false;
      }
    }
    if (ok) {
      if (this.audio) this.audio.playSfx("copy");
      if (this.ui) this.ui.toast(this.t("share_copied"));
      this._count(platform || "copy", true);
    } else if (this.ui) {
      this.ui.toast(this.t("share_copy_fail"));
      this._count(platform || "copy", false);
    }
    return ok;
  }

  async saveCard() {
    this.drawCard();
    const blob = await this._cardBlob();
    if (!blob) {
      if (this.ui) this.ui.toast(this.t("share_blocked"));
      this._count("download", false);
      return false;
    }
    const score = this.share ? this.share.summary().score : 0;
    const name = "aurelia-" + (score || "garden") + ".png";
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      if (this.audio) this.audio.playSfx("copy");
      if (this.ui) this.ui.toast(this.t("share_saved"));
      this._count("download", true);
      return true;
    } catch (e) {
      if (this.ui) this.ui.toast(this.t("share_blocked"));
      this._count("download", false);
      return false;
    }
  }

  async nativeShare() {
    const summary = this.share ? this.share.summary() : { score: 0 };
    const title = this.t("share_title");
    const text = this.share ? this.share.caption() : "";
    const url = this._shareUrl("native");
    if (navigator.share) {
      try {
        const payload = { title, text, url };
        const blob = await this._cardBlob();
        if (blob && typeof File !== "undefined" && navigator.canShare) {
          const file = new File([blob], "aurelia-share.png", { type: "image/png" });
          if (navigator.canShare({ files: [file] })) payload.files = [file];
        }
        await navigator.share(payload);
        this._count("native", true, { score: summary.score });
        return true;
      } catch (e) {
        if (e && e.name === "AbortError") {
          this._count("native", false, { reason: "abort" });
          return false;
        }
        /* 继续走复制兜底 */
      }
    }
    await this.copyLink("native");
    if (this.ui) this.ui.toast(this.t("share_blocked"));
    this._count("native", false, { reason: "unsupported" });
    return false;
  }

  async shareTo(platformId) {
    const platform = SHARE_PLATFORMS.find((p) => p.id === platformId);
    if (!platform) return;
    const url = this._shareUrl(platformId);
    const caption = this.share ? this.share.caption() : "";
    clearTimeout(this._pasteTimer);

    if (platform.intent) {
      const intent = platform.intent(url, caption);
      const win = window.open(intent, "_blank", "noopener,noreferrer");
      this._count(platformId, !!win);
      if (this.audio) this.audio.playSfx("share_pop");
      return;
    }

    /* 无网页发布 intent 的平台：先开上传页（保留用户手势），再保存图 + 复制链接 */
    if (platform.appUrl) {
      try {
        window.open(platform.appUrl, "_blank", "noopener,noreferrer");
      } catch (e) { /* 被拦截时仍给出卡片 */ }
      await this.saveCard();
      await this.copyLink(platformId);
      this._showPasteHint(platform.label);
      this._count(platformId, true, { needsCard: true });
    }
  }

  _showPasteHint(label) {
    const el = this.dom.pasteHint;
    if (!el) return;
    el.textContent = this.t("share_paste_hint", { platform: label });
    el.classList.add("is-show");
    clearTimeout(this._pasteTimer);
    this._pasteTimer = setTimeout(() => el.classList.remove("is-show"), 9000);
  }

  _hidePasteHint() {
    const el = this.dom.pasteHint;
    if (el) el.classList.remove("is-show");
  }

  _cardBlob() {
    if (!this.canvas) return Promise.resolve(null);
    if (this._blob && performance.now() - this._blobAt < 1500) return Promise.resolve(this._blob);
    return new Promise((resolve) => {
      try {
        this.canvas.toBlob((blob) => {
          this._blob = blob;
          this._blobAt = performance.now();
          resolve(blob);
        }, "image/png");
      } catch (e) {
        resolve(null);
      }
    });
  }

  /* ------------------------------ 卡片绘制 ------------------------------ */

  drawCard() {
    if (!this.canvas) return;
    this.canvas.width = CARD_W;
    this.canvas.height = CARD_H;
    const ctx = this.ctx;
    if (!ctx) return;
    this._blob = null;
    const summary = this.share ? this.share.summary() : { score: 0, best: 0, highestValue: 2, tileName: "", target: 2048 };
    const name = this.share ? this.share.getName() : this.t("share_anon");
    const displayScore = summary.score > 0 ? summary.score : summary.best || 0;
    const scoreLabel = summary.score > 0 ? "share_card_score" : "share_card_best";

    ctx.clearRect(0, 0, CARD_W, CARD_H);
    this._background(ctx);
    this._frame(ctx);
    this._boardPane(ctx, summary);
    this._textColumn(ctx, summary, name, displayScore, scoreLabel);
    this._qrPane(ctx);
    this._flourishes(ctx);
    this._footer(ctx, summary, name);
  }

  _background(ctx) {
    const base = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
    base.addColorStop(0, "#0d2c22");
    base.addColorStop(0.42, "#071d16");
    base.addColorStop(0.75, "#0a231a");
    base.addColorStop(1, "#04120d");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    const art = this.assets && this.assets.get ? this.assets.get("keyart") : null;
    if (art) {
      const scale = Math.max(CARD_W / art.width, CARD_H / art.height);
      const w = art.width * scale;
      const h = art.height * scale;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.drawImage(art, (CARD_W - w) / 2, (CARD_H - h) / 2, w, h);
      ctx.restore();
      const veil = ctx.createLinearGradient(0, 0, CARD_W, 0);
      veil.addColorStop(0, "rgba(3,14,10,0.34)");
      veil.addColorStop(0.45, "rgba(4,17,12,0.7)");
      veil.addColorStop(1, "rgba(3,12,9,0.9)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, CARD_W, CARD_H);
    }

    /* 月光从左上洒下 */
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const moon = ctx.createRadialGradient(CARD_W * 0.26, CARD_H * 0.1, 10, CARD_W * 0.26, CARD_H * 0.1, CARD_W * 0.5);
    moon.addColorStop(0, "rgba(255,246,210,0.18)");
    moon.addColorStop(0.35, "rgba(190,240,215,0.08)");
    moon.addColorStop(1, "rgba(20,80,60,0)");
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.restore();

    /* 暗角与玻璃颗粒 */
    const vig = ctx.createRadialGradient(CARD_W / 2, CARD_H / 2, CARD_H * 0.25, CARD_W / 2, CARD_H / 2, CARD_W * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    drawGrain(ctx, 0, 0, CARD_W, CARD_H, 420, rngFrom("aurelia-card-grain"), "rgba(255,255,255,.03)", "rgba(0,0,0,.05)");
  }

  _frame(ctx) {
    const gold = goldGradient(ctx, 0, 0, CARD_W, CARD_H, 1);
    ctx.save();
    roundRect(ctx, 17, 17, CARD_W - 34, CARD_H - 34, 24);
    ctx.lineWidth = 2;
    ctx.strokeStyle = gold;
    ctx.globalAlpha = 0.72;
    ctx.stroke();
    ctx.globalAlpha = 0.42;
    roundRect(ctx, 25, 25, CARD_W - 50, CARD_H - 50, 19);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = "rgba(255,230,166,0.55)";
    ctx.stroke();
    ctx.restore();

    drawFiligreeCorner(ctx, 28, 28, 170, false, false, "#e8c476", 0.6, 0.9);
    drawFiligreeCorner(ctx, CARD_W - 28, 28, 170, true, false, "#e8c476", 0.6, 0.9);
    drawFiligreeCorner(ctx, 28, CARD_H - 28, 170, false, true, "#e8c476", 0.5, 0.9);
    drawFiligreeCorner(ctx, CARD_W - 28, CARD_H - 28, 170, true, true, "#e8c476", 0.5, 0.9);

    /* 四枚角珠 */
    for (const [x, y] of [[54, 54], [CARD_W - 54, 54], [54, CARD_H - 54], [CARD_W - 54, CARD_H - 54]]) {
      drawGem(ctx, x, y, 7, 7, "#ffd98a", { setting: "rgba(30,20,4,.8)", sparkle: true, glow: true, glowColor: "rgba(255,220,140,.3)" });
    }
  }

  _boardPane(ctx, summary) {
    const px = 48;
    const py = 58;
    const size = 520;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 18;
    roundRect(ctx, px, py, size, size, 22);
    ctx.fillStyle = "rgba(3,12,9,0.72)";
    ctx.fill();
    ctx.restore();

    const panel = ctx.createLinearGradient(px, py, px + size, py + size);
    panel.addColorStop(0, "rgba(28,72,55,0.5)");
    panel.addColorStop(0.5, "rgba(7,24,18,0.7)");
    panel.addColorStop(1, "rgba(3,13,10,0.85)");
    roundRect(ctx, px, py, size, size, 22);
    ctx.fillStyle = panel;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(232,196,118,0.6)";
    ctx.stroke();
    roundRect(ctx, px + 6, py + 6, size - 12, size - 12, 17);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "rgba(255,230,166,0.18)";
    ctx.stroke();

    /* 内框与截图 */
    const bx = px + 20;
    const by = py + 20;
    const bw = size - 40;
    ctx.save();
    roundRect(ctx, bx, by, bw, bw, 12);
    ctx.clip();
    let drawn = false;
    const snap = this._snapshot || (this.renderer && this.renderer.snapshotCanvas ? this.renderer.snapshotCanvas(660) : null);
    if (snap) {
      ctx.drawImage(snap, bx, by, bw, bw);
      drawn = true;
    }
    if (!drawn) {
      const art = this.assets && this.assets.get ? this.assets.get("keyart") : null;
      if (art) {
        const s = Math.max(bw / art.width, bw / art.height);
        ctx.drawImage(art, bx + (bw - art.width * s) / 2, by + (bw - art.height * s) / 2, art.width * s, art.height * s);
      } else {
        const g = ctx.createLinearGradient(bx, by, bx + bw, by + bw);
        g.addColorStop(0, "#123b2c");
        g.addColorStop(1, "#06170f");
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, bw, bw);
        drawLaurelArc(ctx, bx + bw / 2, by + bw / 2, bw * 0.4, bw * 0.4, 0, TAU, 24, "rgba(232,196,118,.4)", 1, 0.5);
      }
    }
    drawSheen(ctx, bx, by, bw, bw, 12, 0.08);
    ctx.restore();

    roundRect(ctx, bx, by, bw, bw, 12);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,230,166,0.22)";
    ctx.stroke();

    /* 角落宝石饰钉 */
    for (const [x, y] of [[px + 12, py + 12], [px + size - 12, py + 12], [px + 12, py + size - 12], [px + size - 12, py + size - 12]]) {
      drawGem(ctx, x, y, 4.2, 4.6, "#ffe1a0", { setting: "rgba(24,16,3,.8)", sparkle: false, glow: false });
    }

    /* 花房名与尺寸 */
    const levelName = summary.chamberName || this.t("menu_title");
    this._spaced(ctx, levelName.toUpperCase(), px + size / 2, py + size + 24, 3.2, {
      size: 12, color: "rgba(232,196,118,0.75)", weight: 600, font: SANS, align: "center"
    });
    this._spaced(ctx, "·  " + (summary.target ? fmt(summary.target, this.lang()) : "2048") + "  ·", px + size / 2, py + size + 44, 3.5, {
      size: 10, color: "rgba(196,215,204,0.38)", weight: 500, font: SANS, align: "center"
    });
  }

  _textColumn(ctx, summary, name, displayScore, scoreLabel) {
    const x = 612;
    const logo = this.assets && this.assets.get ? this.assets.get("logo") : null;
    if (logo) {
      try {
        ctx.save();
        ctx.shadowColor = "rgba(255,230,166,0.28)";
        ctx.shadowBlur = 18;
        ctx.drawImage(logo, x, 58, 52, 52);
        ctx.restore();
      } catch (e) { /* logo 缺失时用文字品牌 */ }
    } else {
      drawGem(ctx, x + 26, 84, 16, 18, "#a8e7c7", { setting: "rgba(20,40,30,.7)", sparkle: true, glow: true });
    }

    this._spaced(ctx, "AURELIA", x + 68, 82, 6, {
      size: 40, color: "#f6ecd2", weight: 400, font: SERIF, align: "left", shadow: "rgba(0,0,0,.5)"
    });
    this._spaced(ctx, "GARDEN OF GEMS", x + 70, 106, 4.6, {
      size: 11, color: "rgba(232,196,118,0.7)", weight: 600, font: SANS, align: "left"
    });

    /* 分隔藤线 */
    ctx.save();
    ctx.strokeStyle = "rgba(232,196,118,0.34)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, 134);
    ctx.bezierCurveTo(x + 120, 130, CARD_W - 130, 138, CARD_W - 62, 134);
    ctx.stroke();
    ctx.restore();
    drawPetal(ctx, { x: x + 4, y: 134, len: 7, wid: 4, rot: 0.4, color: "#e8c476", alpha: 0.7, rim: "rgba(60,40,8,.4)" });
    drawLeaf(ctx, { x: x + 30, y: 134, len: 14, wid: 6, rot: -0.5, color: "#8fbf9d", alpha: 0.5, vein: false });
    drawLeaf(ctx, { x: x + 54, y: 134, len: 12, wid: 5, rot: 0.55, color: "#8fbf9d", alpha: 0.4, vein: false });

    /* 分数 */
    this._spaced(ctx, this.t(scoreLabel), x, 172, 3.4, {
      size: 12, color: "rgba(196,215,204,0.55)", weight: 600, font: SANS, align: "left"
    });
    this._text(ctx, fmt(displayScore, this.lang()), x, 230, {
      size: 66, color: "#ffe6a6", weight: 400, font: SERIF, align: "left", shadow: "rgba(0,0,0,.55)"
    });
    this._spaced(ctx, this.t("share_card_best") + "  " + fmt(summary.best || 0, this.lang()), x, 258, 2.2, {
      size: 10.5, color: "rgba(232,196,118,0.55)", weight: 500, font: SANS, align: "left"
    });

    /* 最稀有花朵 */
    const tier = tierForValue(summary.highestValue || 2);
    const tileName = this.t("tier_" + tier.value);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.4)";
    ctx.shadowBlur = 16;
    // 小型宝石花砖由调用方 atlas 负责；这里以绽放花纹替代（不依赖 atlas）
    drawLaurelArc(ctx, x + 38, 322, 34, 34, 0, TAU, 10, "rgba(232,196,118,0.36)", 1, 0.42);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.3;
      drawPetal(ctx, {
        x: x + 38 + Math.cos(a) * 15,
        y: 322 + Math.sin(a) * 15,
        len: 23, wid: 11, rot: a + Math.PI / 2,
        color: tier.petals[i % tier.petals.length], alpha: 0.95,
        rim: rgba(tier.rim, 0.5)
      });
    }
    drawGem(ctx, x + 38, 322, 9, 10, tier.gem, { setting: "rgba(40,26,6,.65)", sparkle: true, glow: true });
    ctx.restore();

    this._spaced(ctx, this.t("share_card_tier"), x + 82, 302, 2.6, {
      size: 10, color: "rgba(196,215,204,0.5)", weight: 600, font: SANS, align: "left"
    });
    this._text(ctx, tileName, x + 82, 334, {
      size: 25, color: "#f4ead2", weight: 400, font: SERIF, align: "left", shadow: "rgba(0,0,0,.45)"
    });
    this._spaced(ctx, this.t("share_card_goal") + "  " + fmt(summary.target || 2048, this.lang()), x + 82, 356, 2.2, {
      size: 10, color: "rgba(232,196,118,0.58)", weight: 500, font: SANS, align: "left"
    });

    /* 邀请 */
    if (this.share) {
      const invite = this.share.shortInvite();
      const lines = this._wrap(ctx, invite, 408, "italic 400 18px " + SERIF);
      lines.slice(0, 2).forEach((line, i) => {
        this._text(ctx, line, x, 404 + i * 26, {
          size: 18, color: i === 0 ? "rgba(244,234,210,0.9)" : "rgba(196,215,204,0.72)",
          weight: 400, font: SERIF, align: "left", italic: true
        });
      });
    }
    if (name && name !== this.t("share_anon")) {
      this._spaced(ctx, "— " + name.toUpperCase(), x, 458, 2.8, {
        size: 10, color: "rgba(232,196,118,0.6)", weight: 600, font: SANS, align: "left"
      });
    }

    /* CTA */
    this._spaced(ctx, this.t("share_cta"), x, 512, 2.4, {
      size: 13, color: "#ffe6a6", weight: 600, font: SANS, align: "left"
    });
    ctx.save();
    ctx.strokeStyle = "rgba(232,196,118,0.28)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, 524);
    ctx.lineTo(x + 330, 524);
    ctx.stroke();
    ctx.restore();
  }

  _qrPane(ctx) {
    const qx = CARD_W - 148;
    const qy = 404;
    const size = 112;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.5)";
    ctx.shadowBlur = 24;
    roundRect(ctx, qx, qy, size, size, 10);
    ctx.fillStyle = "rgba(244,234,210,0.96)";
    ctx.fill();
    ctx.restore();
    roundRect(ctx, qx, qy, size, size, 10);
    ctx.strokeStyle = "rgba(232,196,118,0.75)";
    ctx.lineWidth = 1.3;
    ctx.stroke();
    roundRect(ctx, qx + 4, qy + 4, size - 8, size - 8, 7);
    ctx.strokeStyle = "rgba(70,54,20,0.3)";
    ctx.lineWidth = 0.7;
    ctx.stroke();

    const qr = this.assets && this.assets.get ? this.assets.get("qr") : null;
    if (qr) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qr, qx + 9, qy + 9, size - 18, size - 18);
      ctx.restore();
    } else {
      /* 资源缺失时的月桂花章，仍然比空白好看 */
      drawLaurelArc(ctx, qx + size / 2, qy + size / 2, size * 0.3, size * 0.3, 0, TAU, 16, "rgba(60,90,70,.7)", 1, 0.5);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        drawPetal(ctx, {
          x: qx + size / 2 + Math.cos(a) * size * 0.17,
          y: qy + size / 2 + Math.sin(a) * size * 0.17,
          len: size * 0.15, wid: size * 0.07, rot: a + Math.PI / 2,
          color: "#2f5a45", alpha: 0.7, rim: "rgba(20,40,30,.4)"
        });
      }
      drawGem(ctx, qx + size / 2, qy + size / 2, 9, 10, "#3f7a5c", { setting: "rgba(244,234,210,.8)", sparkle: false, glow: false });
    }

    const labelX = qx + size / 2;
    const labelY = qy + size + 8;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.5)";
    ctx.shadowBlur = 14;
    roundRect(ctx, qx - 3, labelY, size + 6, 40, 7);
    ctx.fillStyle = "rgba(3,14,10,0.72)";
    ctx.fill();
    ctx.restore();
    roundRect(ctx, qx - 3, labelY, size + 6, 40, 7);
    ctx.strokeStyle = "rgba(232,196,118,0.26)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    this._spaced(ctx, this.t("share_qr_label"), labelX, labelY + 17, 1.4, {
      size: 9, color: "rgba(210,226,216,0.88)", weight: 600, font: SANS, align: "center"
    });
    this._spaced(ctx, "pipygames.com", labelX, labelY + 31, 1.2, {
      size: 9, color: "rgba(244,214,144,0.95)", weight: 600, font: SANS, align: "center"
    });
  }

  _flourishes(ctx) {
    /* 右侧垂藤 */
    ctx.save();
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < 9; i++) {
      const y = 150 + i * 42;
      drawLeaf(ctx, {
        x: CARD_W - 44 + Math.sin(i * 1.2) * 10,
        y,
        len: 40 - i * 2.5,
        wid: 16 - i * 0.8,
        rot: 1.2 + (i % 2 ? 0.8 : -0.6),
        color: i % 3 === 0 ? "#a8e7c7" : "#4f8a6e",
        alpha: 0.35 + (i % 3) * 0.08,
        vein: false
      });
    }
    ctx.restore();

    /* 中央散落花瓣与萤光 */
    const petals = [
      [590, 92, 7, 0.4], [1140, 292, 6, -0.7], [598, 560, 5, 1.2],
      [964, 120, 5, 0.9], [560, 320, 4, -1.4], [1128, 600, 6, 0.2]
    ];
    for (const [x, y, s, r] of petals) {
      drawPetal(ctx, {
        x, y, len: s * 2.4, wid: s * 1.2, rot: r,
        color: "#c9f4e9", alpha: 0.45, rim: "rgba(30,60,50,.3)"
      });
    }
    for (let i = 0; i < 14; i++) {
      const x = 70 + ((i * 97) % 1060);
      const y = 48 + ((i * 173) % 520);
      drawSparkle(ctx, x, y, 2 + (i % 3), "#fff6cc", 0.22 + (i % 4) * 0.08, i);
    }
  }

  _footer(ctx, summary, name) {
    this._spaced(ctx, "AURELIA · GARDEN OF GEMS · 2048", 612, CARD_H - 38, 2.4, {
      size: 9.5, color: "rgba(196,215,204,0.35)", weight: 500, font: SANS, align: "left"
    });
    if (name) {
      this._spaced(ctx, "@" + name.toUpperCase(), CARD_W - 62, CARD_H - 38, 1.8, {
        size: 9.5, color: "rgba(232,196,118,0.5)", weight: 600, font: SANS, align: "right"
      });
    }
  }

  /* ------------------------------ 绘制工具 ------------------------------ */

  _font(size, weight, font, italic) {
    return (italic ? "italic " : "") + (weight || 400) + " " + size + "px " + (font || SERIF);
  }

  _text(ctx, str, x, y, o = {}) {
    ctx.save();
    ctx.font = this._font(o.size || 16, o.weight || 400, o.font || SERIF, o.italic);
    ctx.textAlign = o.align || "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = o.color || "#f4ead2";
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.shadow) {
      ctx.shadowColor = o.shadow;
      ctx.shadowBlur = (o.size || 16) * 0.32;
      ctx.shadowOffsetY = (o.size || 16) * 0.08;
    }
    ctx.fillText(esc(str), x, y);
    ctx.restore();
  }

  _spaced(ctx, str, x, y, spacing, o = {}) {
    ctx.save();
    ctx.font = this._font(o.size || 12, o.weight || 600, o.font || SANS, o.italic);
    ctx.textAlign = o.align || "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = o.color || "#f4ead2";
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.shadow) {
      ctx.shadowColor = o.shadow;
      ctx.shadowBlur = (o.size || 12) * 0.3;
    }
    const s = String(str == null ? "" : str);
    if (typeof ctx.letterSpacing === "string") {
      ctx.letterSpacing = spacing + "px";
      ctx.fillText(s, x, y);
      ctx.letterSpacing = "0px";
    } else {
      const chars = Array.from(s);
      const widths = chars.map((ch) => ctx.measureText(ch).width);
      const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
      let cx = ctx.textAlign === "center" ? x - total / 2 : ctx.textAlign === "right" ? x - total : x;
      for (let i = 0; i < chars.length; i++) {
        ctx.textAlign = "left";
        ctx.fillText(chars[i], cx, y);
        cx += widths[i] + spacing;
      }
    }
    ctx.restore();
  }

  _wrap(ctx, text, maxWidth, font) {
    ctx.save();
    ctx.font = font;
    const words = String(text || "").split(" ");
    const lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    ctx.restore();
    return lines;
  }
}

export default ShareUI;
