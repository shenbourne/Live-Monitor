export const platforms = {
  bilibili: '哔哩哔哩', huya: '虎牙', douyu: '斗鱼', douyin: '抖音',
} as const
export const platformShort = {
  bilibili: 'B站', huya: '虎牙', douyu: '斗鱼', douyin: '抖音',
} as const
export type Platform = keyof typeof platforms
export type InputMode = 'auto' | 'room_id' | 'uid' | 'douyin_id'

export interface StreamerInput {
  raw_input: string
  platform: Platform | null
  input_mode: InputMode
}

export const channelTypes = {
  wecom: '企业微信', wecom_app: '企业微信应用消息', feishu: '飞书', dingtalk: '钉钉',
  telegram: 'Telegram', kook: 'KOOK', webhook: '通用 Webhook', smtp: 'SMTP 邮件',
} as const
export type ChannelType = keyof typeof channelTypes
export type MessageStyle = 'card' | 'text'

export const eventNames = {
  stream_online: '开播', stream_offline: '下播', title_changed: '标题变更', monitor_alert: '监控异常', test: '测试',
} as const
export type EventType = keyof typeof eventNames
export type Health = 'healthy' | 'degraded' | 'auth_required' | 'rate_limited'

export interface Target {
  platform: Platform
  room_id: string
  room_url: string
  nickname: string | null
}

export interface Streamer extends Target {
  id: number
  alias: string | null
  group_name: string | null
  enabled: boolean
  notify_enabled: boolean
  channel_ids: number[]
  live_status: 'live' | 'offline' | 'unknown'
  health_status: Health
  last_error: string | null
  checked_at: string | null
  title: string | null
  category: string | null
  cover_url: string | null
  avatar_url: string | null
  viewer_count: number | null
  live_started_at: string | null
  last_ended_at: string | null
  cover_proxy_url?: string | null
  avatar_proxy_url?: string | null
}

export interface PlatformStatus {
  total: number
  live: number
  health_status: Health
  last_error: string | null
  backoff_until: string | null
}

export interface Summary {
  total: number
  live: number
  alerts: number
  last_poll_at: string | null
  live_streamers?: Streamer[]
  platforms: Record<Platform, PlatformStatus>
}

export function isLiveCheckRestricted(streamer: Streamer, platform?: PlatformStatus) {
  return streamer.live_status === 'live' && (
    streamer.health_status === 'auth_required' || streamer.health_status === 'rate_limited'
    || platform?.health_status === 'auth_required' || platform?.health_status === 'rate_limited'
    || Boolean(platform?.backoff_until)
  )
}

export interface Channel {
  id: number
  name: string
  type: ChannelType
  enabled: boolean
  events: EventType[]
  config: ChannelConfig
}

export interface ChannelConfig {
  message_style?: MessageStyle
  [key: string]: unknown
}

export interface Delivery {
  id: number
  channel_id?: number | null
  channel_name: string
  streamer_id?: number | null
  streamer_name: string | null
  event_type: EventType
  status: 'success' | 'failed'
  duration_ms: number
  error_message: string | null
  attempt: number
  created_at: string
}

export interface Session {
  id: number
  streamer_id: number
  platform: Platform
  room_id: string
  streamer_name: string | null
  title: string | null
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
}

export interface PlatformSettings {
  poll_interval?: number
  max_backoff: number
  cookie: string | null
  user_agent: string | null
}

export interface Settings {
  poll_interval: number
  request_timeout: number
  online_confirmations: number
  offline_confirmations: number
  startup_silent_first_poll: boolean
  notify_on_initial_live: boolean
  notify_title_changed: boolean
  platforms: Record<Platform, PlatformSettings>
  password_enabled: boolean
  password_managed_by_env: boolean
  api_token_configured: boolean
}

export interface AuthState {
  authenticated: boolean
  password_enabled: boolean
  password_managed_by_env: boolean
}

export function showDate(value: string | null) {
  return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—'
}

export function showTimeShort(value: string | null) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function showEndedTime(value: string | null) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (
    d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate()
  ) {
    return `${hh}:${mm}`
  }
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const da = String(d.getDate()).padStart(2, '0')
  return `${mo}-${da} ${hh}:${mm}`
}

export function showTimeFull(value: string | null) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  if (
    d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate()
  ) {
    return `${hh}:${mm}:${ss}`
  }
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const da = String(d.getDate()).padStart(2, '0')
  return `${mo}-${da} ${hh}:${mm}`
}

export function showDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  if (minutes === 0) return `${seconds} 秒`
  if (minutes < 60) return `${minutes} 分钟`
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟`
}
