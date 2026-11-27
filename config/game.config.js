/**
 * AURELIA · GARDEN OF GEMS · 核心参数配置
 * ------------------------------------------------------------------
 * 玩法数值严格沿用原作：
 *   · 3×3 胜利值 1024 / 4×4 胜利值 2048 / 5×5 胜利值 4096 / 6×6 胜利值 8192
 *   · 开局生成 2 枚数字，2 与 4 各 50%（原作 random > 0.5 ? 4 : 2）
 *   · 合并得分 = 新方块数字；无空格且四邻无同值即结束
 *
 * 动画、棋盘尺寸、输入阈值、提示节奏、画质降配在这里统一配置。
 */

export const GAME_CONFIG = {
  appId: "aurelia-2048",
  brand: "AURELIA",
  subtitle: "GARDEN OF GEMS",
  edition: "2048",
  version: "1.0.0",

  board: {
    initialTiles: 2,
    spawnValues: [2, 4],
    spawnWeights: [0.5, 0.5],
    undoPerRun: 3,
    undoSnapshots: 3,
    hintAfterMs: 9000,
    hintCooldownMs: 1200,
    swipeThreshold: 22,
    totalGoalTiers: [1024, 2048, 4096, 8192]
  },

  animation: {
    slideMs: 155,
    mergePopMs: 240,
    spawnPopMs: 230,
    settleMs: 140,
    hintFadeMs: 420,
    resultDelayMs: 520,
    maxCatchUpMs: 120
  },

  view: {
    boardMax: 720,
    boardMin: 272,
    boardPaddingRatio: 0.058,
    cellGapRatio: 0.042,
    cornerRadiusRatio: 0.12,
    dprCapHigh: 2,
    dprCapLow: 1.5
  },

  quality: {
    default: "auto",
    highParticles: 88,
    lowParticles: 34,
    ambientHigh: 30,
    ambientLow: 12,
    shine: true,
    grain: true
  },

  input: {
    desktopKeys: [
      "ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft",
      "KeyW", "KeyD", "KeyS", "KeyA"
    ],
    preventScroll: true,
    requireFocusForKeyboard: false
  },

  share: {
    ref: "share",
    hashtags: "#Aurelia2048 #PuzzleGame #PipyGames",
    cardWidth: 1200,
    cardHeight: 630,
    defaultName: ""
  },

  assets: {
    images: {
      keyart: "keyart.jpg",
      qr: "qr-game.png",
      logo: "logo.svg",
      thumbnail: "thumbnail.png",
      ogCover: "og-cover.jpg"
    }
  }
};

/**
 * 宝石阶位表：颜色、光效与花卉纹章都由 tile 绘制器读取。
 * value 与 2048 数值一一对应；超过 8192 使用 eternal 配色。
 */
export const TIERS = [
  {
    value: 2, key: "dewdrop", family: "snowdrop",
    face: "#cfe7d8", rim: "#7ca98d", core: "#eef9e9", ink: "#1d4634",
    petals: ["#f7fff3", "#cfe9d7", "#9fcbb5"], gem: "#a8e7c7",
    glow: "rgba(190,255,222,0.36)", flourish: "#87b79a"
  },
  {
    value: 4, key: "fernstone", family: "fern",
    face: "#b7dcaf", rim: "#638b5c", core: "#e9f4cf", ink: "#244124",
    petals: ["#eef7cf", "#a9d294", "#729d67"], gem: "#c5e88a",
    glow: "rgba(203,248,160,0.34)", flourish: "#7fa15f"
  },
  {
    value: 8, key: "amber-rose", family: "rose",
    face: "#efc79a", rim: "#ac7d42", core: "#ffe9c4", ink: "#4b2d12",
    petals: ["#ffe8bd", "#f3b779", "#cd8348"], gem: "#ffd586",
    glow: "rgba(255,209,134,0.44)", flourish: "#c99a59"
  },
  {
    value: 16, key: "citrine-iris", family: "iris",
    face: "#e7c578", rim: "#a67f2a", core: "#fff0bc", ink: "#4a3607",
    petals: ["#fff2bd", "#e9c15e", "#b3842a"], gem: "#ffe27d",
    glow: "rgba(255,225,123,0.46)", flourish: "#bd9441"
  },
  {
    value: 32, key: "coral-peony", family: "peony",
    face: "#efaa91", rim: "#ae5d47", core: "#ffddcd", ink: "#52241a",
    petals: ["#ffd9c9", "#ef9e86", "#c56a55"], gem: "#ffb59b",
    glow: "rgba(255,171,142,0.46)", flourish: "#ce7e68"
  },
  {
    value: 64, key: "garnet-poppy", family: "poppy",
    face: "#d98277", rim: "#893b33", core: "#ffd2c5", ink: "#4a1713",
    petals: ["#f8bfb2", "#d9766b", "#993f37"], gem: "#ff9d8e",
    glow: "rgba(255,129,110,0.48)", flourish: "#b65d52"
  },
  {
    value: 128, key: "amethyst-orchid", family: "orchid",
    face: "#bda2dc", rim: "#70508e", core: "#eee1ff", ink: "#352149",
    petals: ["#e9dcff", "#bea0e3", "#8563ad"], gem: "#d8b9ff",
    glow: "rgba(201,162,255,0.47)", flourish: "#9775bd"
  },
  {
    value: 256, key: "sapphire-lotus", family: "lotus",
    face: "#96b8df", rim: "#4b6d9b", core: "#ddeeff", ink: "#1d3452",
    petals: ["#e1efff", "#99bce5", "#5e83b3"], gem: "#8cc7ff",
    glow: "rgba(129,190,255,0.48)", flourish: "#7094c2"
  },
  {
    value: 512, key: "emerald-lily", family: "lily",
    face: "#84c6a7", rim: "#3b7a5f", core: "#dbffec", ink: "#123a29",
    petals: ["#dcffea", "#8fcbae", "#4e9374"], gem: "#79f0bd",
    glow: "rgba(100,244,183,0.5)", flourish: "#5da284"
  },
  {
    value: 1024, key: "moonstone-camellia", family: "camellia",
    face: "#c6dfe7", rim: "#668b98", core: "#f6ffff", ink: "#233c45",
    petals: ["#ffffff", "#c7e7ee", "#8bb7c5"], gem: "#bff6ff",
    glow: "rgba(172,241,255,0.52)", flourish: "#82aab6"
  },
  {
    value: 2048, key: "sunstone-peony", family: "sunpeony",
    face: "#eacb83", rim: "#a97d29", core: "#fff8d8", ink: "#4a3406",
    petals: ["#fff7c8", "#edcf79", "#bb8b2d"], gem: "#ffe77f",
    glow: "rgba(255,231,117,0.6)", flourish: "#d1a94d"
  },
  {
    value: 4096, key: "prism-wisteria", family: "wisteria",
    face: "#b9a6e8", rim: "#6e55aa", core: "#f3e9ff", ink: "#31204e",
    petals: ["#f0e3ff", "#b8a2e6", "#7c64bd"], gem: "#e5c5ff",
    glow: "rgba(222,183,255,0.62)", flourish: "#9b7dd0"
  },
  {
    value: 8192, key: "celestial-bloom", family: "starflower",
    face: "#f2e0a8", rim: "#a98937", core: "#fffbe4", ink: "#4e3908",
    petals: ["#fffbe1", "#f2dda1", "#c4a44d"], gem: "#fff4a3",
    glow: "rgba(255,247,176,0.72)", flourish: "#e0bf67", celestial: true
  }
];

export const ETERNAL_TIER = {
  value: 16384, key: "eternal-bloom", family: "starflower",
  face: "#e9eddb", rim: "#96ab8a", core: "#ffffff", ink: "#28372a",
  petals: ["#ffffff", "#e5f2dd", "#a6c3a0"], gem: "#eaffd5",
  glow: "rgba(224,255,215,0.78)", flourish: "#b9d3ae", celestial: true
};

export const THEME = {
  colors: {
    ink: "#06130f",
    emerald: "#0c2a22",
    jade: "#1e5b46",
    jadeLight: "#3e8b6d",
    gold: "#e8c476",
    goldBright: "#ffe6a6",
    goldDeep: "#8d6727",
    ivory: "#f4ead2",
    mist: "#a8c3b6",
    rose: "#e7a0a6",
    danger: "#c86b5f",
    moon: "#c9f4e9"
  },
  typography: {
    display: '"Bookman Old Style", "Baskerville Old Face", "Palatino Linotype", "Noto Serif SC", Georgia, serif',
    body: '"Segoe UI", "Nunito Sans", "Noto Sans SC", "Helvetica Neue", sans-serif'
  },
  defaults: {
    quality: "auto",
    music: 0.55,
    sfx: 0.8,
    motion: true
  }
};

export function tierForValue(value) {
  const n = Number(value) || 0;
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (n >= TIERS[i].value) return TIERS[i];
  }
  return TIERS[0];
}

export function tierIndexForValue(value) {
  const tier = tierForValue(value);
  return TIERS.findIndex((t) => t.value === tier.value);
}

export function tierLabelKey(value) {
  const tier = tierForValue(value);
  return "tier_" + tier.value;
}

export default GAME_CONFIG;
