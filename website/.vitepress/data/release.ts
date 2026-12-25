export interface ChangelogEntry {
  version: string
  date: string
  tag: string
  summary: string
  highlights: string[]
}

const VERSION = '1.5.1'
const TAG = `v${VERSION}`
const GITHUB_REPO = 'https://github.com/shenbourne/Live-Monitor'
const EXTENSION_ZIP_NAME = `live-monitor-extension-${TAG}.zip`

export const RELEASE = {
  version: VERSION,
  tag: TAG,
  date: '2026-12-26',
  extensionZipName: EXTENSION_ZIP_NAME,
  dockerImage: 'shenbourne/live-monitor',
  dockerTag: 'latest',
  dockerPinnedImage:
    `shenbourne/live-monitor:${VERSION}@sha256:7c8931c55e048c665a835036e3e29e4bcf1e531a4b5916f9f76b6cfac3e84079`,
  dockerDigest: 'sha256:7c8931c55e048c665a835036e3e29e4bcf1e531a4b5916f9f76b6cfac3e84079',
  fnos: {
    appName: 'live-monitor',
    displayName: '直播监控',
    hostPort: 8089,
    containerPort: 8080,
    volumeName: 'fnos-live-monitor-data',
    launchName: 'live-monitor.main',
    networkMode: 'bridge',
  },
  links: {
    home: 'https://app.shenb.net/',
    docsBase: 'https://app.shenb.net/Live-Monitor/',
    github: GITHUB_REPO,
    issues: `${GITHUB_REPO}/issues`,
    releases: `${GITHUB_REPO}/releases`,
    releasePage: `${GITHUB_REPO}/releases/tag/${TAG}`,
    extensionZip: `${GITHUB_REPO}/releases/download/${TAG}/${EXTENSION_ZIP_NAME}`,
    tags: `${GITHUB_REPO}/tags`,
    dockerHub: 'https://hub.docker.com/r/shenbourne/live-monitor',
    fnDepot: 'https://github.com/shenbourne/fnOS-Appstore',
  },
} as const

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.5.1',
    date: '2026-12-26',
    tag: 'v1.5.1',
    summary: 'Web 端内置场景化官网文档直链，修复扩展同步后全量检测超时误报',
    highlights: [
      'Web 看板顶栏、概览页、异常提醒、平台告警条、设置页及全部八类通知渠道编辑弹窗接入官网图文配置与排查直链。',
      '修复 Chrome / Edge Cookie 同步扩展在抖音等大批量直播间场景下，Cookie 已成功写入但后续全量检测超过 60 秒误报「同步失败」的问题。',
      '新增 v* 标签自动打包上传扩展独立压缩包（live-monitor-extension-vX.Y.Z.zip）至 GitHub Release 的工作流。',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-24',
    tag: 'v1.5.0',
    summary: '七类通知渠道默认升级为卡片或富媒体样式，fnOS 复用内置 bridge 网络',
    highlights: [
      '企业微信群机器人、企业微信应用消息、飞书、钉钉、Telegram、KOOK 与 SMTP 邮件默认启用卡片/富媒体样式，支持按渠道切回纯文本。',
      '通知封面复用图片代理白名单、公网 IP 校验、大小限制与瞬态重试规则，同一事件在多渠道间共享封面缓存，拉图失败自动降级无图卡片。',
      '修复 KOOK 错误脱敏、清空 api_base_url 恢复默认地址与 1–20 位纯数字 channel_id 校验；通知时间本地化、直播时长改为友好中文。',
      '飞牛 fnOS 包内 Compose 改为 network_mode: bridge 复用 Docker 内置网络，并锁定多架构镜像摘要。',
    ],
  },
  {
    version: '1.4.1',
    date: '2026-12-23',
    tag: 'v1.4.1',
    summary: 'fnOS 桌面入口修复为独立应用窗口，统一应用包名与开发者签名',
    highlights: [
      '修复飞牛 fnOS 桌面入口（live-monitor.main），默认以 iframe 独立应用窗口打开看板。',
      '发布包统一使用已注册应用身份 live-monitor 并通过 fnpack 开发者证书签名，持续兼容 fnos-live-monitor-data 命名卷。',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-23',
    tag: 'v1.4.0',
    summary: '新增 KOOK 机器人与企业微信应用消息，投递日志支持四维组合筛选',
    highlights: [
      '新增 KOOK 机器人与企业微信应用消息两类通知渠道，总计覆盖八类通知方式。',
      '通知渠道表单改用带图标的胶囊选择并在编辑时锁定类型，渠道列表支持一键启停开关。',
      '通知投递日志支持按渠道、事件类型、投递结果与主播四维组合筛选。',
    ],
  },
  {
    version: '1.3.3',
    date: '2026-12-21',
    tag: 'v1.3.3',
    summary: '单主播历史日历热力图与开播记录视图',
    highlights: [
      'Web 与微信小程序单主播历史页引入开播日历热力图，并默认展示全部范围的场次与时长统计。',
      '概览页正在直播卡片支持点击直达主播历史；甘特图突出每日午夜线并将当前时间线延伸至表头。',
    ],
  },
  {
    version: '1.3.1',
    date: '2026-12-21',
    tag: 'v1.3.1',
    summary: '甘特图 1 天 / 3 天 / 7 天密度切换与边界增量加载',
    highlights: [
      'Web 与微信小程序概览甘特图支持 1 天、3 天、7 天三种时间轴密度切换。',
      '时间轴向过去和未来滚动时按新暴露区间增量加载重叠场次并保持当前视口位置。',
    ],
  },
  {
    version: '1.2.2',
    date: '2026-12-20',
    tag: 'v1.2.2',
    summary: 'Chrome / Edge Cookie 同步扩展与 lmcfg:// 单行配置互通',
    highlights: [
      '支持 Chrome / Edge MV3 浏览器扩展跨源 Bearer 登录与四平台 Cookie 一键同步。',
      '微信小程序与浏览器扩展支持通过 lmcfg:// 单行紧凑串、JSON 或 KEY=VALUE 文本一键导入与导出连接配置。',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-18',
    tag: 'v1.2.0',
    summary: '微信小程序支持、Bearer 会话鉴权与签名图片代理',
    highlights: [
      '新增免构建微信小程序，支持 Bearer 会话鉴权、Cloudflare Access Service Token 与签名图片代理 /api/v1/proxy/image。',
      '完善飞牛 fnOS 命名卷 fnos-live-monitor-data 持久化与安装校验。',
    ],
  },
]
