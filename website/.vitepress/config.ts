import { defineConfig } from 'vitepress'
import { RELEASE } from './data/release'

const BASE = '/Live-Monitor/'

export default defineConfig({
  base: BASE,
  lang: 'zh-CN',
  title: 'Live Monitor',
  titleTemplate: ':title · Live Monitor',
  description:
    '面向自建部署的多平台直播状态看板，集中跟踪哔哩哔哩、虎牙、斗鱼与抖音主播的开播动态、历史记录和八类消息推送。',
  cleanUrls: false,
  lastUpdated: false,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${BASE}favicon.svg` }],
    ['link', { rel: 'apple-touch-icon', href: `${BASE}icon.png` }],
    ['meta', { name: 'theme-color', content: '#4f46e5' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'Live Monitor' }],
    ['meta', { property: 'og:title', content: 'Live Monitor · 多平台自建直播状态看板' }],
    [
      'meta',
      {
        property: 'og:description',
        content:
          '自建多平台直播监控看板，覆盖哔哩哔哩、虎牙、斗鱼与抖音，支持甘特图、日历热力图、八类卡片通知、Docker / fnOS 部署、微信小程序与浏览器扩展。',
      },
    ],
    ['meta', { property: 'og:url', content: RELEASE.links.docsBase }],
    ['meta', { property: 'og:image', content: `${RELEASE.links.docsBase}preview.png` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:image', content: `${RELEASE.links.docsBase}preview.png` }],
  ],
  themeConfig: {
    logo: { src: '/favicon.svg', alt: 'Live Monitor' },
    siteTitle: 'Live Monitor',
    nav: [
      { text: '指南', link: '/guide/', activeMatch: '^/guide/' },
      { text: '部署', link: '/deploy/docker', activeMatch: '^/deploy/' },
      { text: '通知渠道', link: '/notifications/', activeMatch: '^/notifications/' },
      { text: '生态与 API', link: '/ecosystem/miniprogram', activeMatch: '^/ecosystem/' },
      { text: '常见问题', link: '/faq' },
      { text: 'GitHub', link: RELEASE.links.github },
    ],
    sidebar: [
      {
        text: '使用指南',
        items: [
          { text: '项目简介', link: '/guide/' },
          { text: '看板、甘特图与防风控', link: '/guide/usage' },
          { text: '数据备份与配置迁移', link: '/guide/backup' },
        ],
      },
      {
        text: '部署与构建',
        items: [
          { text: 'Docker Compose 部署', link: '/deploy/docker' },
          { text: '飞牛 fnOS 部署', link: '/deploy/fnos' },
          { text: '源码构建与打包', link: '/deploy/source' },
        ],
      },
      {
        text: '通知渠道',
        items: [
          { text: '通知能力总览与封面缓存', link: '/notifications/' },
          { text: '企业微信应用消息', link: '/notifications/wecom-app' },
          { text: '其他七类通知渠道配置', link: '/notifications/channels' },
        ],
      },
      {
        text: '生态与接口',
        items: [
          { text: '微信小程序', link: '/ecosystem/miniprogram' },
          { text: 'Chrome / Edge Cookie 扩展', link: '/ecosystem/extension' },
          { text: '只读 REST API', link: '/ecosystem/api' },
        ],
      },
      {
        text: '故障排查',
        items: [{ text: '常见问题 FAQ', link: '/faq' }],
      },
    ],
    socialLinks: [{ icon: 'github', link: RELEASE.links.github }],
    outline: {
      level: [2, 3],
      label: '本页目录',
    },
    docFooter: {
      prev: '上一页',
      next: '下一页',
    },
    darkModeSwitchLabel: '外观主题',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    sidebarMenuLabel: '文档导航',
    returnToTopLabel: '返回顶部',
    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索文档',
            buttonAriaLabel: '搜索文档',
          },
          modal: {
            displayDetails: '显示详细列表',
            resetButtonTitle: '清除查询条件',
            backButtonTitle: '关闭搜索',
            noResultsText: '没有找到相关内容',
            footer: {
              selectText: '选择',
              selectKeyAriaLabel: '回车确认',
              navigateText: '切换',
              navigateUpKeyAriaLabel: '向上箭头',
              navigateDownKeyAriaLabel: '向下箭头',
              closeText: '关闭',
              closeKeyAriaLabel: 'Esc 关闭',
            },
          },
        },
      },
    },
    footer: {
      message: `Live Monitor v${RELEASE.version} · 自建多平台直播状态看板`,
      copyright: `开源维护 · <a href="${RELEASE.links.home}" target="_blank" rel="noreferrer">返回 app.shenb.net</a>`,
    },
  },
})
