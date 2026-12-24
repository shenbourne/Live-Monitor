import type { ChannelType } from '../types'

const WECOM_USER_ID = /^[A-Za-z0-9_.@-]+$/
const POSITIVE_ID = /^[1-9]\d*$/
const LOG_EVENT_TYPES = new Set(['stream_online', 'stream_offline', 'title_changed', 'monitor_alert', 'test'])
export const KOOK_CHANNEL_ID_ERROR = 'KOOK 频道 ID 必须为 1-20 位纯数字；请开启 KOOK 开发者模式，右键目标文字频道复制纯数字 ID'

export interface LogFilters {
  channelId: string
  eventType: string
  status: string
  streamerId: string
}

export interface WecomAppValidationOptions {
  enabled?: boolean
  secretConfigured?: boolean
}

export interface KookValidationOptions {
  enabled?: boolean
  apiBaseConfigured?: boolean
}

export function channelTypeForKey(
  current: ChannelType,
  key: string,
  choices: readonly ChannelType[],
): ChannelType | null {
  if (!choices.length) return null
  const found = choices.indexOf(current)
  const index = found >= 0 ? found : 0
  if (key === 'ArrowRight' || key === 'ArrowDown') return choices[(index + 1) % choices.length]
  if (key === 'ArrowLeft' || key === 'ArrowUp') return choices[(index - 1 + choices.length) % choices.length]
  if (key === 'Home') return choices[0]
  if (key === 'End') return choices[choices.length - 1]
  return null
}

export function channelTypeOptionDisabled(
  busy: boolean,
  editing: boolean,
  option: ChannelType,
  current: ChannelType,
): boolean {
  return busy || (editing && option !== current)
}

export function validAgentId(value: unknown): boolean {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0
  if (typeof value === 'string' && /^[0-9]+$/.test(value.trim())) {
    const parsed = Number(value.trim())
    return Number.isSafeInteger(parsed) && parsed > 0
  }
  return false
}

export function validWecomUserId(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed) return false
  if (trimmed === '@all') return true
  return trimmed.split('|').every(part => part !== '@all' && WECOM_USER_ID.test(part))
}

export function validApiBaseUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !value || /\s/.test(value) || value.includes('\\')) return false
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
    if (!url.hostname || url.username || url.password || url.hash) return false
    if (url.port && (!Number.isInteger(Number(url.port)) || Number(url.port) < 1 || Number(url.port) > 65535)) {
      return false
    }
    return true
  } catch {
    return false
  }
}

export function validKookChannelId(value: unknown): boolean {
  return typeof value === 'string' && /^[0-9]{1,20}$/.test(value.trim())
}

export function normalizeKookConfig(config: Record<string, unknown>): Record<string, unknown> {
  return {
    bot_token: typeof config.bot_token === 'string' ? config.bot_token.trim() : config.bot_token,
    channel_id: typeof config.channel_id === 'string' ? config.channel_id.trim() : config.channel_id,
    api_base_url: typeof config.api_base_url === 'string' ? config.api_base_url.trim() : '',
  }
}

export function kookConfigError(
  config: Record<string, unknown>,
  options: KookValidationOptions = {},
): string | null {
  const enabled = options.enabled ?? true
  const channelId = typeof config.channel_id === 'string' ? config.channel_id.trim() : ''
  if ((enabled || channelId) && !validKookChannelId(channelId)) return KOOK_CHANNEL_ID_ERROR
  if (options.apiBaseConfigured) return null
  const apiBase = typeof config.api_base_url === 'string' ? config.api_base_url.trim() : ''
  if (apiBase && !validApiBaseUrl(apiBase)) return 'KOOK API 地址必须为有效的 HTTP 或 HTTPS URL'
  if (apiBase && /\/message\/create\/?$/.test(new URL(apiBase).pathname)) {
    return 'KOOK API 地址请填写到 /api/v3，不要填写 /message/create'
  }
  return null
}

export function normalizeWecomAppConfig(config: Record<string, unknown>): Record<string, unknown> {
  const agent = typeof config.agent_id === 'string' && /^[0-9]+$/.test(config.agent_id.trim())
    ? Number(config.agent_id.trim())
    : config.agent_id
  return {
    corp_id: typeof config.corp_id === 'string' ? config.corp_id.trim() : config.corp_id,
    agent_id: agent,
    secret: typeof config.secret === 'string' ? config.secret : '',
    user_id: typeof config.user_id === 'string' ? config.user_id.trim() : config.user_id,
    api_base_url: typeof config.api_base_url === 'string' ? config.api_base_url.trim() : '',
  }
}

export function wecomAppError(
  config: Record<string, unknown>,
  options: WecomAppValidationOptions = {},
): string | null {
  const enabled = options.enabled ?? true
  const secretConfigured = options.secretConfigured ?? false
  const corpId = typeof config.corp_id === 'string' ? config.corp_id.trim() : ''
  const secret = typeof config.secret === 'string' ? config.secret : ''
  const userId = typeof config.user_id === 'string' ? config.user_id.trim() : ''
  const apiBase = typeof config.api_base_url === 'string' ? config.api_base_url.trim() : ''
  if (enabled && !corpId) return '请填写企业微信应用 CorpID'
  if (corpId && /[\s\x00-\x1f\x7f]/.test(corpId)) return '企业微信应用 CorpID 格式无效'
  if (
    (enabled || (config.agent_id !== null && config.agent_id !== undefined && config.agent_id !== ''))
    && !validAgentId(config.agent_id)
  ) {
    return '企业微信应用 AgentID 必须为正整数'
  }
  if (enabled && !secret.trim() && !secretConfigured) return '请填写企业微信应用 Secret'
  if (secret && !secret.trim()) return '企业微信应用 Secret 不能为空'
  if (/[\r\n\x00]/.test(secret)) return '企业微信应用 Secret 格式无效'
  if (enabled && !userId) return '请填写企业微信应用接收成员 UserID'
  if ((enabled || userId) && !validWecomUserId(userId)) {
    return '接收成员 UserID 需填写 @all 或使用 | 分隔的成员账号'
  }
  if (apiBase && !validApiBaseUrl(apiBase)) return '代理地址必须为有效的 HTTP 或 HTTPS URL'
  return null
}

export function hasLogFilters(filters: LogFilters): boolean {
  const eventType = filters.eventType.trim()
  const status = filters.status.trim()
  return POSITIVE_ID.test(filters.channelId.trim())
    || POSITIVE_ID.test(filters.streamerId.trim())
    || LOG_EVENT_TYPES.has(eventType)
    || status === 'success'
    || status === 'failed'
}

export function logFilterQuery(filters: LogFilters, limit: number, offset: number): string {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  const channelId = filters.channelId.trim()
  if (POSITIVE_ID.test(channelId)) params.set('channel_id', channelId)
  const streamerId = filters.streamerId.trim()
  if (POSITIVE_ID.test(streamerId)) params.set('streamer_id', streamerId)
  const eventType = filters.eventType.trim()
  if (LOG_EVENT_TYPES.has(eventType)) params.set('event_type', eventType)
  const status = filters.status.trim()
  if (status === 'success' || status === 'failed') params.set('status', status)
  return `/notification-logs?${params.toString()}`
}

export function parseLogTotal(header: string | null, fallback: number): number {
  if (header === null || !/^\d+$/.test(header.trim())) return fallback
  const parsed = Number(header.trim())
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback
}

export function logCountLabel(shown: number, total: number, filtered: boolean): string {
  if (filtered || shown !== total) return `显示 ${shown} / 共 ${total} 条`
  return `共 ${total} 条`
}
