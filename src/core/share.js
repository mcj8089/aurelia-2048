/**
 * 分享核心：链接、文案、昵称清洗、埋点都集中在 core，UI 只负责呈现。
 * 九个平台使用需求规定的官方 intent 地址；没有网页发布入口的平台
 * 由 UI 生成卡片并复制链接。
 */

import { SHARE_BASE_URL } from "../../config/domains.config.js";
import { GAME_CONFIG } from "../../config/game.config.js";
import { levelBySize } from "../../config/levels.js";
import { tierForValue } from "../../config/game.config.js";

export const SHARE_PLATFORMS = [
  {
    id: "facebook", label: "Facebook", tint: "#1877F2",
    intent: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`
  },
  {
    id: "x", label: "X", tint: "#0f1419",
    intent: (url, text) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
  },
  {
    id: "reddit", label: "Reddit", tint: "#FF4500",
    intent: (url, text) => `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(text)}`
  },
  {
    id: "whatsapp", label: "WhatsApp", tint: "#25D366",
    intent: (url, text) => `https://api.whatsapp.com/send?text=${encodeURIComponent(text + " " + url)}`
  },
  {
    id: "telegram", label: "Telegram", tint: "#229ED9",
    intent: (url, text) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
  },
  {
    id: "linkedin", label: "LinkedIn", tint: "#0A66C2",
    intent: (url) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`
  },
  {
    id: "youtube", label: "YouTube", tint: "#FF0033",
    appUrl: "https://www.youtube.com/upload", needsCard: true
  },
  {
    id: "tiktok", label: "TikTok", tint: "#161616",
    appUrl: "https://www.tiktok.com/upload", needsCard: true
  },
  {
    id: "instagram", label: "Instagram", tint: "#C13584",
    appUrl: "https://www.instagram.com/", needsCard: true
  }
];

export function cleanName(raw) {
  return String(raw == null ? "" : raw)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 20);
}

export function defaultShareContext(extra) {
  return Object.assign({
    size: 4,
    score: 0,
    moves: 0,
    highestValue: 0,
    target: 0,
    won: false
  }, extra || {});
}

export class ShareCore {
  constructor({ i18n, save, audio, track, onToast } = {}) {
    this.i18n = i18n;
    this.save = save;
    this.audio = audio;
    this.track = typeof track === "function" ? track : () => {};
    this.onToast = typeof onToast === "function" ? onToast : () => {};
    this.context = defaultShareContext();
    this.name = this.save && this.save.state && this.save.state.name ? this.save.state.name : "";
  }

  t(key, vars) {
    return this.i18n ? this.i18n.t(key, vars) : key;
  }

  setContext(ctx) {
    this.context = defaultShareContext(ctx);
    if (this.context.size) {
      const level = levelBySize(this.context.size);
      if (level) this.context.chamberName = this.t(level.nameKey);
    }
    return this.context;
  }

  setName(raw) {
    this.name = cleanName(raw);
    if (this.save && this.save.setName) this.save.setName(this.name);
    return this.name;
  }

  getName() {
    return this.name || this.t("share_anon");
  }

  get hasScore() {
    return Number(this.context.score) > 0;
  }

  get highestTier() {
    return tierForValue(this.context.highestValue);
  }

  tierName(value) {
    const tier = tierForValue(value);
    return this.t("tier_" + tier.value);
  }

  shareUrl(platform) {
    const base = String(SHARE_BASE_URL || "").replace(/[?#].*$/, "");
    const p = new URLSearchParams();
    p.set("ref", GAME_CONFIG.share.ref || "share");
    p.set("lang", this.i18n && this.i18n.lang === "zh" ? "zh" : "en");
    if (this.name) p.set("from", this.name);
    if (Number(this.context.score) > 0) p.set("score", String(Math.round(this.context.score)));
    if (this.context.size) p.set("mode", String(this.context.size));
    if (this.context.highestValue) p.set("tile", String(this.context.highestValue));
    const extra = platform ? { platform } : {};
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return base + (base.indexOf("?") >= 0 ? "&" : "?") + p.toString();
  }

  caption() {
    const name = this.getName();
    const tile = this.tierName(this.context.highestValue || 2);
    if (this.hasScore) {
      return this.t("share_caption_score", {
        name,
        score: Math.round(this.context.score).toLocaleString(this.i18n && this.i18n.lang === "zh" ? "zh-CN" : "en-US"),
        tile
      });
    }
    if (this.name) return this.t("share_caption_plain", { name });
    return this.t("share_caption");
  }

  shortInvite() {
    if (!this.name) return this.t("share_card_invite_guest");
    return this.t("share_card_invite", { name: this.name });
  }

  platform(id) {
    return SHARE_PLATFORMS.find((p) => p.id === id) || null;
  }

  trackShare(platform, ok, extra) {
    try {
      this.track("share", Object.assign({ platform, ok: !!ok }, extra || {}));
    } catch (e) {
      /* 埋点从不应打断分享 */
    }
  }

  countShare() {
    if (this.save && this.save.countShare) this.save.countShare();
  }

  /** 分享后的战绩摘要，供卡片与 UI 共用。 */
  summary() {
    return {
      score: Math.max(0, Math.round(Number(this.context.score) || 0)),
      best: this.save ? this.save.bestFor(this.context.size) : 0,
      highestValue: this.context.highestValue,
      tileName: this.tierName(this.context.highestValue || 2),
      target: this.context.target,
      chamberName: this.context.chamberName || "",
      won: !!this.context.won
    };
  }
}

export default ShareCore;
