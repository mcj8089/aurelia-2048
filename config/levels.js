/**
 * AURELIA · 四座花园棋室
 * ------------------------------------------------------------------
 * 原作提供 3×3 / 4×4 / 5×5 / 6×6 四种盘面，胜利阈值分别为
 * 1024 / 2048 / 4096 / 8192。这里把四种盘面写成“棋室”数据，
 * 难度递增来自更大的盘面与更高阈值，不额外改动原作规则。
 *
 * 字段全部由 config / UI / 渲染器共享，改这里即可调整门槛与氛围。
 */

export const LEVELS = [
  {
    id: "dewdrop-nook",
    size: 3,
    target: 1024,
    nameKey: "chamber_3_name",
    subKey: "chamber_3_sub",
    tipKey: "chamber_3_tip",
    theme: "dawn",
    accent: "#a8e7c7",
    difficulty: 1,
    tagKey: "chamber_3_tag",
    seedLabelKey: "chamber_3_seal"
  },
  {
    id: "moonlit-atrium",
    size: 4,
    target: 2048,
    nameKey: "chamber_4_name",
    subKey: "chamber_4_sub",
    tipKey: "chamber_4_tip",
    theme: "moon",
    accent: "#ffe77f",
    difficulty: 2,
    tagKey: "chamber_4_tag",
    seedLabelKey: "chamber_4_seal"
  },
  {
    id: "crystal-gallery",
    size: 5,
    target: 4096,
    nameKey: "chamber_5_name",
    subKey: "chamber_5_sub",
    tipKey: "chamber_5_tip",
    theme: "crystal",
    accent: "#b8a2e6",
    difficulty: 3,
    tagKey: "chamber_5_tag",
    seedLabelKey: "chamber_5_seal"
  },
  {
    id: "grand-conservatory",
    size: 6,
    target: 8192,
    nameKey: "chamber_6_name",
    subKey: "chamber_6_sub",
    tipKey: "chamber_6_tip",
    theme: "grand",
    accent: "#e5c5ff",
    difficulty: 4,
    tagKey: "chamber_6_tag",
    seedLabelKey: "chamber_6_seal"
  }
];

export const DEFAULT_LEVEL_INDEX = 1;

export function levelBySize(size) {
  return LEVELS.find((l) => l.size === Number(size)) || LEVELS[DEFAULT_LEVEL_INDEX];
}

export function levelById(id) {
  return LEVELS.find((l) => l.id === String(id)) || LEVELS[DEFAULT_LEVEL_INDEX];
}

export default LEVELS;
