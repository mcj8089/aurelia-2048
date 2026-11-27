/**
 * AURELIA · 域名锁配置
 * ------------------------------------------------------------------
 * 允许 localhost / 127.0.0.1 / ::1 与 pipygames.com（含子域）运行。
 * 其他域名：页面照常加载完成 → 展示 3 秒倒计时提示 → 自动跳转
 * https://pipygames.com。
 *
 * file:// 放行是为了交付「双击 dist/index.html」离线游玩；
 * 部署到第三方站点时 file:// 不会出现，域名锁仍严格生效。
 */

export const DOMAIN_CONFIG = {
  enabled: true,

  allowedHosts: [
    "localhost",
    "127.0.0.1",
    "::1",
    "pipygames.com",
    "www.pipygames.com",
    "*.pipygames.com"
  ],

  redirectUrl: "https://pipygames.com",
  redirectDelayMs: 3000,
  allowFileProtocol: true,
  allowIframe: true,
  debug: true
};

/** 分享落地页：路径与 portal 上的游戏 slug 保持一致。 */
export const SHARE_BASE_URL = "https://pipygames.com/games/aurelia-2048/";

export default DOMAIN_CONFIG;
