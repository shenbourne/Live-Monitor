import type { ChannelType, Platform } from '../types'

export const DOCS_BASE = 'https://app.shenb.net/Live-Monitor'
export const DOCS_HOME = `${DOCS_BASE}/`
export const DOCS_USAGE = `${DOCS_BASE}/guide/usage.html`
export const DOCS_BACKUP = `${DOCS_BASE}/guide/backup.html`
export const DOCS_NOTIFICATIONS = `${DOCS_BASE}/notifications/`
export const DOCS_DOUYIN_COOKIE = `${DOCS_BASE}/guide/usage.html#抖音防风控与-cookie-维护`
export const DOCS_EXTENSION = `${DOCS_BASE}/ecosystem/extension.html`
export const DOCS_API = `${DOCS_BASE}/ecosystem/api.html`
export const DOCS_FAQ = `${DOCS_BASE}/faq.html`

export const channelDocUrls: Record<ChannelType, string> = {
  wecom: `${DOCS_BASE}/notifications/channels.html#_1-企业微信群机器人`,
  wecom_app: `${DOCS_BASE}/notifications/wecom-app.html`,
  feishu: `${DOCS_BASE}/notifications/channels.html#_2-飞书群机器人`,
  dingtalk: `${DOCS_BASE}/notifications/channels.html#_3-钉钉群机器人`,
  telegram: `${DOCS_BASE}/notifications/channels.html#_4-telegram-bot`,
  kook: `${DOCS_BASE}/notifications/channels.html#_5-kook-机器人`,
  webhook: `${DOCS_BASE}/notifications/channels.html#_6-通用-webhook`,
  smtp: `${DOCS_BASE}/notifications/channels.html#_7-smtp-邮件`,
}

export function channelDocUrl(type: ChannelType): string {
  return channelDocUrls[type] ?? DOCS_NOTIFICATIONS
}

export function platformAlertDocUrl(platform: Platform): string {
  return platform === 'douyin' ? DOCS_DOUYIN_COOKIE : DOCS_FAQ
}
