/**
 * AURELIA · 广告位配置（预留但默认全关）
 * ------------------------------------------------------------------
 * 当前没有广告账号：enabled:false。SDK 与 AdsBridge 会自动降级为
 * “不发广告、不阻塞”，所有奖励逻辑直接通过，不影响单机体验。
 *
 * 接入时只需改：
 *   1) enabled → true
 *   2) provider → poki | crazygames | custom
 *   3) 各 placement 的 id / sdk
 *
 * 本作预留：
 *   rewardedEcho   激励视频：结算时补 1 次「花园回响」撤销机会
 *   doubleBloom    激励视频：结算分数 ×2（仅作用于记录展示，不改合并规则）
 *   afterGameOver  插屏：每 3 局结束一次
 *   menuBanner     横幅：主菜单预留 320×100
 */

export const ADS_CONFIG = {
  enabled: false,
  provider: "mock",
  testMode: true,
  debug: true,

  global: {
    pauseGameDuringAd: true,
    muteAudioDuringAd: true,
    fillTimeoutMs: 9000,
    simulateMs: 1300
  },

  placements: {
    rewardedEcho: {
      format: "rewarded", id: "", enabled: true,
      maxPerRun: 1, cooldownMs: 0
    },
    doubleBloom: {
      format: "rewarded", id: "", enabled: true,
      maxPerRun: 1, cooldownMs: 0, multiplier: 2
    },
    afterGameOver: {
      format: "interstitial", id: "", enabled: true,
      everyNPlays: 3, cooldownMs: 120000
    },
    menuBanner: {
      format: "banner", id: "", enabled: true,
      slot: "menu-bottom", width: 320, height: 100
    }
  },

  providerConfig: {
    poki: {
      sdkUrl: "https://game-cdn.poki.com/scripts/v2/poki-sdk.js",
      gameId: ""
    },
    crazygames: {
      sdkUrl: "https://sdk.crazygames.com/crazygames-sdk-v3.js"
    },
    custom: {
      scriptUrl: "",
      adapterGlobal: "GameAdAdapter"
    }
  },

  mockTextKey: "ad_playing"
};

export default ADS_CONFIG;
