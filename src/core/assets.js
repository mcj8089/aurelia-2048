/**
 * 素材加载与 file:// 兼容层。
 * dist 单文件版会把图片 / 音频转换为 data URI 挂在 window 的两个映射表上，
 * 这样双击 HTML 也能绘制分享卡片并播放声音，不会被 CORS 拦截。
 */

import { GAME_CONFIG } from "../../config/game.config.js";

const IMAGE_BASE = "assets/images/";

const IMAGE_FILES = {
  keyart: "keyart.jpg",
  gardenHall: "garden-hall.jpg",
  qr: "qr-game.png",
  logo: "logo.svg",
  thumbnail: "thumbnail.png"
};

export function assetUrl(url) {
  const map = typeof window !== "undefined" ? window.__EMBEDDED_IMAGES__ : null;
  if (map && map[url]) return map[url];
  return url;
}

export function audioUrl(url) {
  const map = typeof window !== "undefined" ? window.__EMBEDDED_AUDIO__ : null;
  if (map && map[url]) return map[url];
  return url;
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (typeof Image === "undefined") {
      resolve(null);
      return;
    }
    const img = new Image();
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = assetUrl(src);
    setTimeout(() => finish(null), 12000);
  });
}

export class AssetPack {
  constructor() {
    this.images = new Map();
    this.progress = 0;
  }

  get(name) {
    return this.images.get(name) || null;
  }

  has(name) {
    return this.images.has(name);
  }

  async load(onProgress) {
    const entries = Object.entries(IMAGE_FILES);
    let done = 0;
    await Promise.all(entries.map(async ([key, file]) => {
      const img = await loadImage(IMAGE_BASE + file);
      if (img) this.images.set(key, img);
      done++;
      if (onProgress) onProgress(done / entries.length);
      return img;
    }));
    this.progress = 1;
    return this;
  }
}

/** 让 DOM 中带 data-asset 的图片走内嵌资源映射。 */
export function hydrateImageElements(root) {
  const scope = root || document;
  scope.querySelectorAll("img[data-asset]").forEach((img) => {
    const src = img.getAttribute("data-asset");
    if (!src) return;
    const resolved = assetUrl(src);
    if (img.getAttribute("src") !== resolved) img.src = resolved;
  });
}

export function imageBase() {
  return IMAGE_BASE;
}

export function imageFile(key) {
  return IMAGE_BASE + (IMAGE_FILES[key] || GAME_CONFIG.assets.images[key] || "");
}

export default AssetPack;
