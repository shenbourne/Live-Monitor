<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

type ChannelId =
  | 'wecom'
  | 'wecom_app'
  | 'feishu'
  | 'dingtalk'
  | 'telegram'
  | 'kook'
  | 'webhook'
  | 'smtp'

interface ChannelMeta {
  id: ChannelId
  name: string
  color: string
  cardType: string
  textType: string
  summary: string
  features: string[]
  webhookTemplate?: string
  webhookDefault?: string
}

const SAMPLE = {
  heading: '主播开播',
  streamer: '星夜观测台',
  platform: '哔哩哔哩',
  title: '深空摄影后期交流 · 今晚整理猎户座星云素材',
  category: '知识 · 科技',
  time: '2026-12-24 20:15:00',
  shortTime: '20:15',
  roomUrl: 'https://live.bilibili.com/21452505',
}

const eventRows: [string, string][] = [
  ['主播', SAMPLE.streamer],
  ['平台', SAMPLE.platform],
  ['标题', SAMPLE.title],
  ['分区', SAMPLE.category],
  ['时间', SAMPLE.time],
]

const messageLines = [
  SAMPLE.heading,
  SAMPLE.streamer,
  SAMPLE.platform,
  SAMPLE.title,
  SAMPLE.category,
  SAMPLE.roomUrl,
]

const CHANNELS: ChannelMeta[] = [
  {
    id: 'wecom',
    name: '企业微信群机器人',
    color: '#07c160',
    cardType: 'msgtype: "news"',
    textType: 'msgtype: "markdown"',
    summary:
      '主播事件发送企业微信单图文 news 卡片（整卡点击跳转直播间，无按钮），无链接事件或切纯文本时改为 markdown。',
    features: ['整卡跳转 news 图文', '封面 URL 白名单校验', '无链接事件自动切 markdown'],
  },
  {
    id: 'wecom_app',
    name: '企业微信应用消息',
    color: '#2563eb',
    cardType: 'msgtype: "news"',
    textType: 'msgtype: "text"',
    summary:
      '通过自建应用向成员或微信插件发送 news 图文卡片（无封面时自动降级为 textcard），支持可信 IP 代理与 Token 隔离缓存。',
    features: ['news 图文卡片', '可信 IP 代理前缀保留', 'Token 过期自动刷新重试'],
  },
  {
    id: 'feishu',
    name: '飞书群机器人',
    color: '#00b96b',
    cardType: 'msg_type: "interactive"',
    textType: 'msg_type: "post"',
    summary:
      '发送飞书宽屏 interactive 主题卡片（按事件切换绿/灰/蓝/红顶栏，不含封面图）配主按钮；纯文本模式发送 post 富文本。',
    features: ['按事件变色顶栏', 'div + markdown + action 结构', '支持 HMAC-SHA256 加签'],
  },
  {
    id: 'dingtalk',
    name: '钉钉群机器人',
    color: '#007fff',
    cardType: 'msgtype: "actionCard"',
    textType: 'msgtype: "markdown"',
    summary:
      '发送钉钉原生 actionCard（顶部封面图 + 三级标题 + 无序列表 + 底部单按钮通栏），无链接事件或纯文本模式切 markdown。',
    features: ['封面 + 无序列表 + 底部通栏', 'HMAC-SHA256 时间戳签名', '无链接自动切 markdown'],
  },
  {
    id: 'telegram',
    name: 'Telegram Bot',
    color: '#229ed9',
    cardType: 'sendPhoto + HTML + inline_keyboard',
    textType: 'sendMessage 纯文本',
    summary:
      '开启封面时由后端下载并经 sendPhoto 上传图片配 HTML Caption 与底部外链按钮，拉图失败自动降级 sendMessage HTML。',
    features: ['后端安全拉图 sendPhoto', '独立 inline_keyboard 外链按钮', '支持自定义反代 API Base URL'],
  },
  {
    id: 'kook',
    name: 'KOOK 机器人',
    color: '#5865f2',
    cardType: 'type: 10 CardMessage',
    textType: 'type: 9 KMarkdown',
    summary:
      '发送左侧主题色条的 KOOK CardMessage（header → kmarkdown → 封面图 → 按钮），封面上传失败时逐级降级至无图卡片或 type=9。',
    features: ['左侧色条 + 图在文字下方', '上传/外链/无图/文本四级降级', '错误脱敏与 1-20 位数字频道校验'],
  },
  {
    id: 'webhook',
    name: '通用 Webhook',
    color: '#4f46e5',
    cardType: '默认完整事件 JSON',
    textType: '自定义 json_template',
    summary:
      '留空模板直接 POST 完整 NotificationEvent JSON；填写模板时引号内自动 JSON 转义、引号外保留原始类型。',
    features: ['支持 GET/POST/PUT/PATCH/DELETE', '自定义请求头 JSON', '引号内转义 / 引号外保类型'],
    webhookDefault: `{
  "event_type": "stream_online",
  "platform": "bilibili",
  "occurred_at": "2026-12-24T20:15:00+08:00",
  "streamer_id": 1,
  "streamer_name": "星夜观测台",
  "alias": null,
  "room_id": "21452505",
  "room_url": "https://live.bilibili.com/21452505",
  "title": "深空摄影后期交流 · 今晚整理猎户座星云素材",
  "category": "知识 · 科技",
  "cover_url": "https://i0.hdslb.com/bfs/live/cover-sample.jpg",
  "duration_seconds": null,
  "alert_scope": null,
  "error_code": null,
  "error_message": null
}`,
    webhookTemplate: `{
  "event": "{{event_type}}",
  "streamer": "{{streamer_name}}",
  "title": "{{title}}",
  "url": "{{room_url}}",
  "duration": {{duration_seconds}}
}`,
  },
  {
    id: 'smtp',
    name: 'SMTP 邮件',
    color: '#e11d48',
    cardType: 'HTML 卡片 + CID 内嵌封面',
    textType: 'text/plain 纯文本',
    summary:
      '按 smtp.py 模板渲染绿顶栏 HTML 邮件卡片，封面以 cid:stream-cover 内嵌防外链拦截，并同时附带 text/plain 兜底版本。',
    features: ['cid:stream-cover 内嵌封面', '同步附带 text/plain 兜底', '支持 STARTTLS / SSL / 无加密'],
  },
]

const SCROLL_SEQUENCE: ChannelId[] = ['wecom_app', 'telegram', 'kook']

const trackRef = ref<HTMLElement | null>(null)
const selectedId = ref<ChannelId>('wecom_app')
const scrollStepIndex = ref(0)
const direction = ref<1 | -1>(1)
const stepProgress = ref(0)
const entryProgress = ref(1)
const mode = ref<'card' | 'text'>('card')

let lastScrollStep = 0
let rafId = 0

function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return 1 - Math.pow(1 - c, 3)
}

function channelOrder(id: ChannelId): number {
  return CHANNELS.findIndex((c) => c.id === id)
}

const headEntryStyle = computed(() => {
  const t = entryProgress.value
  return {
    opacity: `${0.18 + t * 0.82}`,
    transform: `translate3d(0, ${((1 - t) * 24).toFixed(1)}px, 0)`,
  }
})

const shellEntryStyle = computed(() => {
  const t = entryProgress.value
  return {
    opacity: `${0.15 + t * 0.85}`,
    transform: `translate3d(0, ${((1 - t) * 34).toFixed(1)}px, 0) scale(${(0.96 + t * 0.04).toFixed(4)})`,
  }
})

const swapTransitionName = computed(() => (direction.value >= 0 ? 'nc-swap-down' : 'nc-swap-up'))

function scrollOrderOf(id: ChannelId): number {
  return SCROLL_SEQUENCE.indexOf(id)
}

function syncFromScroll() {
  rafId = 0
  const el = trackRef.value
  if (!el || window.innerWidth <= 980) {
    entryProgress.value = 1
    return
  }
  const rect = el.getBoundingClientRect()
  const vh = Math.max(1, window.innerHeight)

  const enterRaw = (vh * 0.88 - rect.top) / (vh * 0.7)
  entryProgress.value = easeOutCubic(enterRaw)

  const scrollable = Math.max(1, el.offsetHeight - vh)
  const raw = Math.min(1, Math.max(0, -rect.top / scrollable))
  const scaled = raw * SCROLL_SEQUENCE.length
  const idx = Math.min(SCROLL_SEQUENCE.length - 1, Math.floor(scaled))
  scrollStepIndex.value = idx
  stepProgress.value = idx === SCROLL_SEQUENCE.length - 1 ? Math.min(1, scaled - idx) : scaled - idx

  if (idx !== lastScrollStep) {
    direction.value = idx > lastScrollStep ? 1 : -1
    lastScrollStep = idx
    selectedId.value = SCROLL_SEQUENCE[idx]
  }
}

function onScroll() {
  if (!rafId) {
    rafId = window.requestAnimationFrame(syncFromScroll)
  }
}

function selectChannel(id: ChannelId) {
  if (id !== selectedId.value) {
    direction.value = channelOrder(id) >= channelOrder(selectedId.value) ? 1 : -1
  }
  selectedId.value = id
  const seqIdx = scrollOrderOf(id)
  if (seqIdx === -1) return
  lastScrollStep = seqIdx
  scrollStepIndex.value = seqIdx
  stepProgress.value = 0.5
  const el = trackRef.value
  if (!el || window.innerWidth <= 980) return
  const top = el.getBoundingClientRect().top + window.scrollY
  const scrollable = Math.max(1, el.offsetHeight - window.innerHeight)
  const targetRatio = (seqIdx + 0.35) / SCROLL_SEQUENCE.length
  window.scrollTo({
    top: top + scrollable * Math.min(0.98, targetRatio),
    behavior: 'smooth',
  })
}

onMounted(() => {
  syncFromScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  if (rafId) window.cancelAnimationFrame(rafId)
})

const current = computed(() => CHANNELS.find((c) => c.id === selectedId.value) ?? CHANNELS[0])

const activePayloadLabel = computed(() =>
  mode.value === 'card' ? current.value.cardType : current.value.textType
)
</script>

<template>
  <div ref="trackRef" class="nc-track">
    <div class="nc-pin">
      <div class="lm-wrap nc-layout">
        <div class="nc-head" :style="headEntryStyle">
          <h2 class="lm-title">八类通知渠道，<br />各端原生卡片样式</h2>
          <p class="lm-sub">
            向下滚动依次浏览企业微信应用消息、Telegram Bot 与 KOOK 机器人，其余渠道随时点击切换预览。
          </p>
        </div>

        <div class="nc-shell" :style="shellEntryStyle">
          <div class="nc-grid-picker" role="tablist" aria-label="选择通知渠道">
            <button
              v-for="ch in CHANNELS"
              :key="ch.id"
              type="button"
              role="tab"
              :aria-selected="selectedId === ch.id"
              class="nc-tile"
              :class="{
                'is-active': selectedId === ch.id,
                'is-scroll-featured': scrollOrderOf(ch.id) !== -1,
              }"
              :style="{ '--ch-color': ch.color }"
              @click="selectChannel(ch.id)"
            >
              <span class="nc-tile-card">
                <span v-if="scrollOrderOf(ch.id) !== -1" class="nc-tile-order" aria-hidden="true">
                  0{{ scrollOrderOf(ch.id) + 1 }}
                </span>
                <svg class="nc-tile-svg" width="28" height="28" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <template v-if="ch.id === 'wecom'">
                    <path d="M6.3 3.2c-2.3 0-4.1 1.6-4.1 3.6 0 1 .4 1.8 1.2 2.4l-.4 1.6 1.8-.8c.5.1.9.2 1.5.2 2.3 0 4.1-1.6 4.1-3.6S8.6 3.2 6.3 3.2Z" />
                    <path d="M9.8 6.4c2.2 0 4 1.5 4 3.4 0 .9-.4 1.7-1.1 2.3l.4 1.5-1.7-.8c-.5.2-1 .2-1.6.2-2.2 0-4-1.5-4-3.3" />
                  </template>
                  <template v-else-if="ch.id === 'wecom_app'">
                    <rect x="2.3" y="2.8" width="11.4" height="10.4" rx="2.1" />
                    <path d="M4.9 6h6.2M4.9 8.6h3.8" />
                    <circle cx="11.1" cy="10.2" r="1.15" fill="currentColor" stroke="none" />
                  </template>
                  <template v-else-if="ch.id === 'feishu'">
                    <path d="M13.2 2.9c-3-.5-6 .6-7.8 2.9-1.3 1.6-1.7 3.6-1.3 5.7 2-.2 3.9-1.1 5.3-2.9 1.3-1.6 2.5-3.7 3.8-5.7Z" />
                    <path d="M3.7 12.2 9.8 6.1M6.5 9.2h3.4M8 7.7V5.1" />
                  </template>
                  <template v-else-if="ch.id === 'dingtalk'">
                    <path d="M9.4 1.9 3.8 8.6h3.8l-.9 5.5 5.9-7.5H8.4l1-4.7Z" />
                  </template>
                  <template v-else-if="ch.id === 'telegram'">
                    <path d="M13.8 2.5 2.2 7l4.1 1.4 1.4 4.2 2.1-2.8 2.8 2 1.2-9.3Z" />
                    <path d="m6.3 8.4 7.5-5.9" />
                  </template>
                  <template v-else-if="ch.id === 'kook'">
                    <path d="M3.2 9.3V8a4.8 4.8 0 0 1 9.6 0v1.3" />
                    <rect x="2.1" y="8.8" width="2.9" height="4.2" rx="1.2" />
                    <rect x="11" y="8.8" width="2.9" height="4.2" rx="1.2" />
                    <path d="M11.2 12.4c-.8.8-1.9 1.1-3.2 1.1" />
                  </template>
                  <template v-else-if="ch.id === 'webhook'">
                    <circle cx="4" cy="4" r="1.7" />
                    <circle cx="12" cy="4" r="1.7" />
                    <circle cx="8" cy="12" r="1.7" />
                    <path d="M5.7 4h4.6M4.4 5.7c0 2.4.9 4.5 3.6 5.1M11.6 5.7c0 2.4-.9 4.5-3.6 5.1" />
                  </template>
                  <template v-else>
                    <rect x="2.2" y="3.4" width="11.6" height="9.2" rx="1.6" />
                    <path d="m2.9 4.6 5.1 4 5.1-4" />
                  </template>
                </svg>
                <span
                  v-if="selectedId === ch.id && scrollOrderOf(ch.id) !== -1"
                  class="nc-tile-progress"
                  aria-hidden="true"
                >
                  <i :style="{ transform: `scaleX(${Math.max(0.14, stepProgress)})` }"></i>
                </span>
              </span>
              <span class="nc-tile-label">{{ ch.name }}</span>
            </button>
          </div>

          <div class="lm-notify-stage">
            <div class="lm-notify-toolbar">
              <Transition name="nc-meta" mode="out-in">
                <div :key="`${current.id}-${mode}`" class="lnc-title">
                  <strong>{{ current.name }}</strong>
                  <span class="lnc-payload-tag">{{ activePayloadLabel }}</span>
                </div>
              </Transition>

              <div class="lm-seg" role="group" aria-label="切换消息样式">
                <button
                  type="button"
                  :class="{ 'is-active': mode === 'card' }"
                  @click="mode = 'card'"
                >
                  {{ current.id === 'webhook' ? '默认完整事件' : '卡片 / 富媒体' }}
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': mode === 'text' }"
                  @click="mode = 'text'"
                >
                  {{ current.id === 'webhook' ? '自定义模板' : '纯文本模式' }}
                </button>
              </div>
            </div>

            <div class="lm-notify-body">
              <Transition :name="swapTransitionName" mode="out-in">
                <div :key="`${current.id}-${mode}`" class="nc-stage-inner">
                  <div class="nc-viewport-box">
        <!-- 1. WeCom Group Bot (wecom.py) -->
        <div v-if="current.id === 'wecom'" class="nc-canvas nc-canvas-wecom">
          <div class="nc-chat-row">
            <div class="nc-avatar nc-avatar-wecom">企</div>
            <div class="nc-chat-col">
              <div class="nc-sender">直播监控机器人 · <span>{{ SAMPLE.shortTime }}</span></div>

              <!-- msgtype: "news" -->
              <div v-if="mode === 'card'" class="nc-wecom-news">
                <div class="nc-cover-wrap">
                  <svg class="nc-cover-svg" viewBox="0 0 640 360" role="img" aria-label="直播间封面示例">
                    <defs>
                      <linearGradient id="sky-w" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#0a1026" />
                        <stop offset="52%" stop-color="#1b2149" />
                        <stop offset="100%" stop-color="#121833" />
                      </linearGradient>
                      <radialGradient id="neb-w1" cx="62%" cy="38%" r="42%">
                        <stop offset="0%" stop-color="#a855f7" stop-opacity="0.58" />
                        <stop offset="48%" stop-color="#38bdf8" stop-opacity="0.24" />
                        <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
                      </radialGradient>
                      <radialGradient id="neb-w2" cx="30%" cy="46%" r="36%">
                        <stop offset="0%" stop-color="#f472b6" stop-opacity="0.34" />
                        <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
                      </radialGradient>
                    </defs>
                    <rect width="640" height="360" fill="url(#sky-w)" />
                    <rect width="640" height="360" fill="url(#neb-w1)" />
                    <rect width="640" height="360" fill="url(#neb-w2)" />
                    <g fill="#f8fafc">
                      <circle cx="92" cy="64" r="1.6" opacity=".85" /><circle cx="148" cy="112" r="1.2" opacity=".6" />
                      <circle cx="212" cy="54" r="2" opacity=".9" /><circle cx="284" cy="96" r="1.4" opacity=".7" />
                      <circle cx="340" cy="48" r="1.8" opacity=".85" /><circle cx="412" cy="128" r="2.2" opacity=".95" />
                      <circle cx="468" cy="76" r="1.5" opacity=".75" /><circle cx="536" cy="108" r="1.9" opacity=".9" />
                      <circle cx="578" cy="58" r="1.2" opacity=".65" /><circle cx="164" cy="176" r="1.3" opacity=".55" />
                      <circle cx="388" cy="168" r="1.4" opacity=".8" /><circle cx="496" cy="162" r="1.1" opacity=".6" />
                    </g>
                    <path d="M0 290 Q115 245 230 278 T470 258 T640 282 L640 360 L0 360 Z" fill="#090d1c" />
                    <path d="M0 318 Q180 282 340 308 T640 296 L640 360 L0 360 Z" fill="#050812" />
                    <g stroke="#94a3b8" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9">
                      <path d="M478 292 L498 242 L518 292" />
                      <path d="M498 242 L498 288" />
                      <path d="M454 240 L542 204" stroke="#cbd5e1" stroke-width="11" />
                      <circle cx="542" cy="204" r="6" fill="#38bdf8" stroke="none" opacity=".85" />
                    </g>
                  </svg>
                </div>
                <div class="nc-wecom-news-body">
                  <div class="nc-wecom-news-title">{{ SAMPLE.heading }}｜{{ SAMPLE.streamer }}</div>
                  <div class="nc-wecom-news-desc">
                    <div v-for="[k, v] in eventRows" :key="k">**{{ k }}**：{{ v }}</div>
                  </div>
                </div>
              </div>

              <!-- msgtype: "markdown" -->
              <div v-else class="nc-wecom-bubble">
                <div class="nc-wecom-md-head">{{ SAMPLE.heading }}</div>
                <div class="nc-wecom-md-line">{{ SAMPLE.streamer }}</div>
                <div class="nc-wecom-md-line">{{ SAMPLE.platform }}</div>
                <div class="nc-wecom-md-line">{{ SAMPLE.title }}</div>
                <div class="nc-wecom-md-line">{{ SAMPLE.category }}</div>
                <div class="nc-wecom-md-link">{{ SAMPLE.roomUrl }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 2. WeCom Self-Built App (wecom_app.py) -->
        <div v-else-if="current.id === 'wecom_app'" class="nc-canvas nc-canvas-wecom">
          <div class="nc-chat-row">
            <div class="nc-avatar nc-avatar-wecom-app">播</div>
            <div class="nc-chat-col">
              <div class="nc-sender">直播监控 · 自建应用 · <span>{{ SAMPLE.shortTime }}</span></div>

              <!-- msgtype: "news" -->
              <div v-if="mode === 'card'" class="nc-wecom-news">
                <div class="nc-cover-wrap">
                  <svg class="nc-cover-svg" viewBox="0 0 640 360" role="img" aria-label="直播间封面示例">
                    <defs>
                      <linearGradient id="sky-wa" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#0a1026" />
                        <stop offset="52%" stop-color="#1b2149" />
                        <stop offset="100%" stop-color="#121833" />
                      </linearGradient>
                      <radialGradient id="neb-wa" cx="62%" cy="38%" r="42%">
                        <stop offset="0%" stop-color="#a855f7" stop-opacity="0.58" />
                        <stop offset="48%" stop-color="#38bdf8" stop-opacity="0.24" />
                        <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
                      </radialGradient>
                    </defs>
                    <rect width="640" height="360" fill="url(#sky-wa)" />
                    <rect width="640" height="360" fill="url(#neb-wa)" />
                    <g fill="#f8fafc">
                      <circle cx="92" cy="64" r="1.6" opacity=".85" /><circle cx="212" cy="54" r="2" opacity=".9" />
                      <circle cx="340" cy="48" r="1.8" opacity=".85" /><circle cx="412" cy="128" r="2.2" opacity=".95" />
                      <circle cx="536" cy="108" r="1.9" opacity=".9" /><circle cx="388" cy="168" r="1.4" opacity=".8" />
                    </g>
                    <path d="M0 290 Q115 245 230 278 T470 258 T640 282 L640 360 L0 360 Z" fill="#090d1c" />
                    <g stroke="#94a3b8" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9">
                      <path d="M478 292 L498 242 L518 292" /><path d="M454 240 L542 204" stroke="#cbd5e1" stroke-width="11" />
                    </g>
                  </svg>
                </div>
                <div class="nc-wecom-news-body">
                  <div class="nc-wecom-news-title">{{ SAMPLE.heading }}｜{{ SAMPLE.streamer }}</div>
                  <div class="nc-wecom-news-desc">
                    <div v-for="[k, v] in eventRows" :key="k">{{ k }}：{{ v }}</div>
                  </div>
                </div>
              </div>

              <!-- msgtype: "text" -->
              <div v-else class="nc-wecom-bubble">
                <div v-for="(line, i) in messageLines" :key="i" :class="i === messageLines.length - 1 ? 'nc-wecom-md-link' : 'nc-wecom-md-line'">
                  {{ line }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. Feishu Group Bot (feishu.py) -->
        <div v-else-if="current.id === 'feishu'" class="nc-canvas nc-canvas-feishu">
          <div class="nc-chat-row">
            <div class="nc-avatar nc-avatar-feishu">飞</div>
            <div class="nc-chat-col">
              <div class="nc-sender">
                Live Monitor
                <span class="nc-feishu-bot-tag">机器人</span>
                <span>{{ SAMPLE.shortTime }}</span>
              </div>

              <!-- msg_type: "interactive" (header.template: "green", NO cover image) -->
              <div v-if="mode === 'card'" class="nc-feishu-card">
                <div class="nc-feishu-header">{{ SAMPLE.heading }}</div>
                <div class="nc-feishu-body">
                  <div class="nc-feishu-plain">
                    <div v-for="[k, v] in eventRows.slice(0, 3)" :key="k">**{{ k }}**：{{ v }}</div>
                  </div>
                  <div class="nc-feishu-md">
                    <div v-for="[k, v] in eventRows.slice(3)" :key="k">
                      <strong>{{ k }}</strong>：{{ v }}
                    </div>
                  </div>
                  <div class="nc-feishu-actions">
                    <span class="nc-feishu-btn">进入直播间</span>
                  </div>
                </div>
              </div>

              <!-- msg_type: "post" -->
              <div v-else class="nc-feishu-post">
                <div class="nc-feishu-post-title">{{ SAMPLE.heading }}</div>
                <div>{{ SAMPLE.streamer }}</div>
                <div>{{ SAMPLE.platform }}</div>
                <div>{{ SAMPLE.title }}</div>
                <div>{{ SAMPLE.category }}</div>
                <div class="nc-feishu-post-link">进入直播间</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 4. DingTalk Group Bot (dingtalk.py) -->
        <div v-else-if="current.id === 'dingtalk'" class="nc-canvas nc-canvas-dingtalk">
          <div class="nc-chat-row">
            <div class="nc-avatar nc-avatar-dingtalk">钉</div>
            <div class="nc-chat-col">
              <div class="nc-sender">
                Live Monitor
                <span class="nc-ding-bot-tag">机器人</span>
                <span>{{ SAMPLE.shortTime }}</span>
              </div>

              <!-- msgtype: "actionCard" -->
              <div v-if="mode === 'card'" class="nc-ding-card">
                <div class="nc-ding-content">
                  <div class="nc-cover-wrap nc-ding-cover">
                    <svg class="nc-cover-svg" viewBox="0 0 640 360" role="img" aria-label="直播间封面示例">
                      <defs>
                        <linearGradient id="sky-dt" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stop-color="#0a1026" />
                          <stop offset="52%" stop-color="#1b2149" />
                          <stop offset="100%" stop-color="#121833" />
                        </linearGradient>
                        <radialGradient id="neb-dt" cx="62%" cy="38%" r="42%">
                          <stop offset="0%" stop-color="#a855f7" stop-opacity="0.58" />
                          <stop offset="48%" stop-color="#38bdf8" stop-opacity="0.24" />
                          <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
                        </radialGradient>
                      </defs>
                      <rect width="640" height="360" fill="url(#sky-dt)" />
                      <rect width="640" height="360" fill="url(#neb-dt)" />
                      <g fill="#f8fafc">
                        <circle cx="92" cy="64" r="1.6" opacity=".85" /><circle cx="212" cy="54" r="2" opacity=".9" />
                        <circle cx="340" cy="48" r="1.8" opacity=".85" /><circle cx="412" cy="128" r="2.2" opacity=".95" />
                        <circle cx="536" cy="108" r="1.9" opacity=".9" /><circle cx="388" cy="168" r="1.4" opacity=".8" />
                      </g>
                      <path d="M0 290 Q115 245 230 278 T470 258 T640 282 L640 360 L0 360 Z" fill="#090d1c" />
                      <g stroke="#94a3b8" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9">
                        <path d="M478 292 L498 242 L518 292" /><path d="M454 240 L542 204" stroke="#cbd5e1" stroke-width="11" />
                      </g>
                    </svg>
                  </div>
                  <h4 class="nc-ding-h3">{{ SAMPLE.heading }}</h4>
                  <ul class="nc-ding-ul">
                    <li v-for="[k, v] in eventRows" :key="k"><strong>{{ k }}</strong>：{{ v }}</li>
                  </ul>
                  <div class="nc-ding-inline-link">进入直播间</div>
                </div>
                <div class="nc-ding-single-btn">
                  <span>进入直播间</span>
                  <span class="nc-chevron">›</span>
                </div>
              </div>

              <!-- msgtype: "markdown" -->
              <div v-else class="nc-ding-md">
                <h4 class="nc-ding-h3">{{ SAMPLE.heading }}</h4>
                <p>{{ SAMPLE.streamer }}</p>
                <p>{{ SAMPLE.platform }}</p>
                <p>{{ SAMPLE.title }}</p>
                <p>{{ SAMPLE.category }}</p>
                <p class="nc-ding-inline-link">{{ SAMPLE.roomUrl }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- 5. Telegram Bot (telegram.py) -->
        <div v-else-if="current.id === 'telegram'" class="nc-canvas nc-canvas-tg">
          <div class="nc-tg-stack">
            <!-- sendPhoto + HTML + inline_keyboard -->
            <template v-if="mode === 'card'">
              <div class="nc-tg-bubble nc-tg-bubble-photo">
                <div class="nc-cover-wrap nc-tg-cover">
                  <svg class="nc-cover-svg" viewBox="0 0 640 360" role="img" aria-label="直播间封面示例">
                    <defs>
                      <linearGradient id="sky-tg" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#0a1026" />
                        <stop offset="52%" stop-color="#1b2149" />
                        <stop offset="100%" stop-color="#121833" />
                      </linearGradient>
                      <radialGradient id="neb-tg" cx="62%" cy="38%" r="42%">
                        <stop offset="0%" stop-color="#a855f7" stop-opacity="0.58" />
                        <stop offset="48%" stop-color="#38bdf8" stop-opacity="0.24" />
                        <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
                      </radialGradient>
                    </defs>
                    <rect width="640" height="360" fill="url(#sky-tg)" />
                    <rect width="640" height="360" fill="url(#neb-tg)" />
                    <g fill="#f8fafc">
                      <circle cx="92" cy="64" r="1.6" opacity=".85" /><circle cx="212" cy="54" r="2" opacity=".9" />
                      <circle cx="340" cy="48" r="1.8" opacity=".85" /><circle cx="412" cy="128" r="2.2" opacity=".95" />
                      <circle cx="536" cy="108" r="1.9" opacity=".9" /><circle cx="388" cy="168" r="1.4" opacity=".8" />
                    </g>
                    <path d="M0 290 Q115 245 230 278 T470 258 T640 282 L640 360 L0 360 Z" fill="#090d1c" />
                    <g stroke="#94a3b8" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9">
                      <path d="M478 292 L498 242 L518 292" /><path d="M454 240 L542 204" stroke="#cbd5e1" stroke-width="11" />
                    </g>
                  </svg>
                </div>
                <div class="nc-tg-caption">
                  <div class="nc-tg-heading"><strong>{{ SAMPLE.heading }}</strong></div>
                  <div v-for="[k, v] in eventRows" :key="k">
                    <strong>{{ k }}</strong>：{{ v }}
                  </div>
                  <span class="nc-tg-time">{{ SAMPLE.shortTime }}</span>
                </div>
              </div>
              <div class="nc-tg-kb-btn">
                <span>进入直播间</span>
                <span class="nc-tg-ext" aria-hidden="true">↗</span>
              </div>
            </template>

            <!-- sendMessage plain text -->
            <div v-else class="nc-tg-bubble nc-tg-bubble-text">
              <div v-for="(line, i) in messageLines" :key="i" :class="{ 'nc-tg-link': i === messageLines.length - 1 }">
                {{ line }}
              </div>
              <span class="nc-tg-time">{{ SAMPLE.shortTime }}</span>
            </div>
          </div>
        </div>

        <!-- 6. KOOK Bot (kook.py) -->
        <div v-else-if="current.id === 'kook'" class="nc-canvas nc-canvas-kook">
          <div class="nc-kook-msg">
            <div class="nc-avatar nc-avatar-kook">K</div>
            <div class="nc-kook-col">
              <div class="nc-kook-head">
                <span class="nc-kook-name">Live Monitor</span>
                <span class="nc-kook-bot">BOT</span>
                <span class="nc-kook-ts">今天 {{ SAMPLE.shortTime }}</span>
              </div>

              <!-- type: 10 CardMessage (left success bar, header -> section -> image -> button) -->
              <div v-if="mode === 'card'" class="nc-kook-card">
                <div class="nc-kook-card-header">{{ SAMPLE.heading }}</div>
                <div class="nc-kook-card-section">
                  <div v-for="[k, v] in eventRows" :key="k">
                    <strong>{{ k }}</strong>：{{ v }}
                  </div>
                </div>
                <div class="nc-cover-wrap nc-kook-cover">
                  <svg class="nc-cover-svg" viewBox="0 0 640 360" role="img" aria-label="直播间封面示例">
                    <defs>
                      <linearGradient id="sky-kk" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#0a1026" />
                        <stop offset="52%" stop-color="#1b2149" />
                        <stop offset="100%" stop-color="#121833" />
                      </linearGradient>
                      <radialGradient id="neb-kk" cx="62%" cy="38%" r="42%">
                        <stop offset="0%" stop-color="#a855f7" stop-opacity="0.58" />
                        <stop offset="48%" stop-color="#38bdf8" stop-opacity="0.24" />
                        <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
                      </radialGradient>
                    </defs>
                    <rect width="640" height="360" fill="url(#sky-kk)" />
                    <rect width="640" height="360" fill="url(#neb-kk)" />
                    <g fill="#f8fafc">
                      <circle cx="92" cy="64" r="1.6" opacity=".85" /><circle cx="212" cy="54" r="2" opacity=".9" />
                      <circle cx="340" cy="48" r="1.8" opacity=".85" /><circle cx="412" cy="128" r="2.2" opacity=".95" />
                      <circle cx="536" cy="108" r="1.9" opacity=".9" /><circle cx="388" cy="168" r="1.4" opacity=".8" />
                    </g>
                    <path d="M0 290 Q115 245 230 278 T470 258 T640 282 L640 360 L0 360 Z" fill="#090d1c" />
                    <g stroke="#94a3b8" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9">
                      <path d="M478 292 L498 242 L518 292" /><path d="M454 240 L542 204" stroke="#cbd5e1" stroke-width="11" />
                    </g>
                  </svg>
                </div>
                <div class="nc-kook-actions">
                  <span class="nc-kook-btn">进入直播间</span>
                </div>
              </div>

              <!-- type: 9 KMarkdown -->
              <div v-else class="nc-kook-plain">
                <div v-for="(line, i) in messageLines" :key="i" :class="{ 'nc-kook-link': i === messageLines.length - 1 }">
                  {{ line }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 7. Generic Webhook (webhook.py) -->
        <div v-else-if="current.id === 'webhook'" class="lm-code-box nc-webhook-box">
          <div class="lm-code-head">
            <span>{{ mode === 'card' ? '默认完整 NotificationEvent JSON' : '自定义 json_template 模板示例' }}</span>
            <span>POST · application/json</span>
          </div>
          <pre><code>{{ mode === 'card' ? current.webhookDefault : current.webhookTemplate }}</code></pre>
        </div>

        <!-- 8. SMTP Email (smtp.py _html_card 1:1 literal rendering) -->
        <div v-else class="nc-smtp-wrap">
          <div class="nc-smtp-meta">
            <span><strong>Subject:</strong> {{ SAMPLE.heading }}</span>
            <span>{{ mode === 'card' ? 'multipart/related · HTML + cid:stream-cover' : 'text/plain; charset=utf-8' }}</span>
          </div>

          <div v-if="mode === 'card'" class="nc-smtp-viewport">
            <div class="nc-smtp-card">
              <div class="nc-smtp-banner">
                <span class="nc-smtp-pill">{{ SAMPLE.heading }}</span>
                <div class="nc-smtp-streamer">{{ SAMPLE.streamer }}</div>
              </div>
              <div class="nc-smtp-body">
                <div class="nc-cover-wrap nc-smtp-cover">
                  <svg class="nc-cover-svg" viewBox="0 0 640 360" role="img" aria-label="cid:stream-cover 直播封面示例">
                    <defs>
                      <linearGradient id="sky-em" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#0a1026" />
                        <stop offset="52%" stop-color="#1b2149" />
                        <stop offset="100%" stop-color="#121833" />
                      </linearGradient>
                      <radialGradient id="neb-em" cx="62%" cy="38%" r="42%">
                        <stop offset="0%" stop-color="#a855f7" stop-opacity="0.58" />
                        <stop offset="48%" stop-color="#38bdf8" stop-opacity="0.24" />
                        <stop offset="100%" stop-color="#0f172a" stop-opacity="0" />
                      </radialGradient>
                    </defs>
                    <rect width="640" height="360" fill="url(#sky-em)" />
                    <rect width="640" height="360" fill="url(#neb-em)" />
                    <g fill="#f8fafc">
                      <circle cx="92" cy="64" r="1.6" opacity=".85" /><circle cx="212" cy="54" r="2" opacity=".9" />
                      <circle cx="340" cy="48" r="1.8" opacity=".85" /><circle cx="412" cy="128" r="2.2" opacity=".95" />
                      <circle cx="536" cy="108" r="1.9" opacity=".9" /><circle cx="388" cy="168" r="1.4" opacity=".8" />
                    </g>
                    <path d="M0 290 Q115 245 230 278 T470 258 T640 282 L640 360 L0 360 Z" fill="#090d1c" />
                    <g stroke="#94a3b8" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9">
                      <path d="M478 292 L498 242 L518 292" /><path d="M454 240 L542 204" stroke="#cbd5e1" stroke-width="11" />
                    </g>
                  </svg>
                </div>
                <table class="nc-smtp-table">
                  <tbody>
                    <tr v-for="[k, v] in eventRows" :key="k">
                      <th>{{ k }}</th>
                      <td>{{ v }}</td>
                    </tr>
                  </tbody>
                </table>
                <div class="nc-smtp-cta-wrap">
                  <span class="nc-smtp-cta">进入直播间</span>
                </div>
              </div>
            </div>
          </div>

          <pre v-else class="nc-smtp-plain"><code>{{ messageLines.join('\n') }}</code></pre>
        </div>
                  </div>

        <p class="lnc-summary">{{ current.summary }}</p>
                </div>
              </Transition>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Scroll-pinned notification showcase track */
.nc-track {
  position: relative;
  height: 290vh;
}

.nc-pin {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  align-items: flex-start;
  padding: clamp(72px, 9.5vh, 108px) 0 68px;
}

.nc-layout {
  display: grid;
  gap: clamp(16px, 2.4vh, 26px);
}

.nc-head {
  max-width: 720px;
  will-change: transform, opacity;
}

.nc-shell {
  display: grid;
  grid-template-columns: minmax(0, 328px) minmax(0, 1fr);
  gap: clamp(20px, 3vw, 34px);
  align-items: start;
  will-change: transform, opacity;
}

/* 2 x 4 Big Card + Bottom Label Picker */
.nc-grid-picker {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 12px;
}

.nc-tile {
  border: 0;
  padding: 0;
  background: transparent;
  display: grid;
  gap: 7px;
  justify-items: center;
  text-align: center;
  color: var(--lm-ink-sub);
  transition: color 0.2s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.nc-tile:hover {
  color: var(--lm-ink);
  transform: translateY(-2px);
}

.nc-tile.is-active {
  color: var(--lm-ink);
}

.nc-tile-card {
  position: relative;
  width: 100%;
  height: 76px;
  border-radius: 20px;
  background: var(--lm-card);
  display: grid;
  place-items: center;
  color: var(--ch-color);
  overflow: hidden;
  box-shadow: 0 4px 14px -10px rgba(15, 23, 42, 0.14);
  transition:
    background-color 0.25s ease,
    box-shadow 0.25s ease,
    transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.nc-tile:hover .nc-tile-card {
  background: color-mix(in srgb, var(--ch-color) 10%, var(--lm-card));
}

.nc-tile.is-active .nc-tile-card {
  background: color-mix(in srgb, var(--ch-color) 16%, var(--lm-card));
  box-shadow:
    0 0 0 2px color-mix(in srgb, var(--ch-color) 62%, transparent),
    0 14px 28px -14px color-mix(in srgb, var(--ch-color) 42%, transparent);
}

.nc-tile-svg {
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.nc-tile.is-active .nc-tile-svg {
  transform: scale(1.08);
}

.nc-tile-order {
  position: absolute;
  top: 7px;
  right: 9px;
  font-family: var(--lm-mono);
  font-size: 10px;
  font-weight: 700;
  color: var(--lm-ink-sub);
  opacity: 0.6;
}

.nc-tile.is-active .nc-tile-order {
  color: var(--ch-color);
  opacity: 1;
}

.nc-tile-progress {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 7px;
  height: 3px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ch-color) 20%, transparent);
  overflow: hidden;
}

.nc-tile-progress i {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--ch-color);
  transform-origin: left center;
  transition: transform 0.12s linear;
}

.nc-tile-label {
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

.nc-tile.is-active .nc-tile-label {
  font-weight: 700;
  color: var(--lm-ink);
}

.nc-stage-inner {
  display: grid;
  gap: 14px;
}

/* Uniform fixed height frame so all 8 channels share identical outer height */
.nc-viewport-box {
  height: 368px;
  display: flex;
  flex-direction: column;
}

.nc-viewport-box > .nc-canvas,
.nc-viewport-box > .nc-smtp-wrap,
.nc-viewport-box > .nc-webhook-box {
  flex: 1;
  height: 100%;
  min-height: 0;
}

.nc-webhook-box {
  display: flex;
  flex-direction: column;
}

.nc-webhook-box pre {
  flex: 1;
  margin: 0;
  padding: 12px 16px;
  font-size: 11.5px;
  line-height: 1.45;
  overflow: auto;
}

.nc-swap-down-enter-active,
.nc-swap-down-leave-active,
.nc-swap-up-enter-active,
.nc-swap-up-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}

.nc-swap-down-enter-from {
  opacity: 0;
  transform: translate3d(0, 18px, 0) scale(0.985);
}

.nc-swap-down-leave-to {
  opacity: 0;
  transform: translate3d(0, -14px, 0) scale(0.985);
}

.nc-swap-up-enter-from {
  opacity: 0;
  transform: translate3d(0, -18px, 0) scale(0.985);
}

.nc-swap-up-leave-to {
  opacity: 0;
  transform: translate3d(0, 14px, 0) scale(0.985);
}

.nc-meta-enter-active,
.nc-meta-leave-active {
  transition: opacity 0.18s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.nc-meta-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.nc-meta-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

@media (max-width: 980px) {
  .nc-track {
    height: auto;
  }

  .nc-pin {
    position: static;
    height: auto;
    padding: 0;
  }

  .nc-shell {
    grid-template-columns: minmax(0, 1fr);
  }

  .nc-grid-picker {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .nc-tile-card {
    height: 68px;
  }

  .nc-tile-progress {
    display: none;
  }

  .nc-viewport-box {
    height: auto;
  }
}

@media (max-width: 560px) {
  .nc-grid-picker {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.lnc-title {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.lnc-title strong {
  font-size: 15px;
  color: var(--lm-ink);
}

.lnc-payload-tag {
  font-family: var(--lm-mono);
  font-size: 11.5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--lm-card);
  color: var(--lm-ink-sub);
}

/* Shared native client canvas */
.nc-canvas {
  border-radius: 16px;
  padding: 16px 18px;
  display: flex;
  align-items: center;
  overflow: hidden;
}

.nc-chat-row {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.nc-chat-col {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 5px;
}

.nc-avatar {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-size: 12.5px;
  font-weight: 700;
  color: #ffffff;
  flex-shrink: 0;
}

.nc-sender {
  font-size: 11.5px;
  color: #64748b;
  display: flex;
  align-items: center;
  gap: 6px;
}

.nc-sender span {
  font-size: 10.5px;
  opacity: 0.78;
}

.nc-cover-wrap {
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #0b1024;
}

.nc-cover-svg {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.nc-chevron {
  font-size: 16px;
  line-height: 1;
  color: #9ca3af;
}

/* ==================== 1 & 2. WeCom / WeCom App ==================== */
.nc-canvas-wecom {
  background: #ededed;
}

.nc-avatar-wecom {
  background: #2f80ed;
}

.nc-avatar-wecom-app {
  background: #1d4ed8;
}

.nc-wecom-news {
  max-width: 296px;
  background: #ffffff;
  border: 1px solid #e2e2e2;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}

.nc-wecom-news-body {
  padding: 9px 12px 10px;
  display: grid;
  gap: 4px;
}

.nc-wecom-news-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #191919;
  line-height: 1.35;
}

.nc-wecom-news-desc {
  font-size: 11.5px;
  line-height: 1.48;
  color: #777777;
  display: grid;
  gap: 1px;
  word-break: break-word;
}

.nc-wecom-bubble {
  max-width: 380px;
  background: #ffffff;
  border: 1px solid #e5e5e5;
  border-radius: 6px;
  padding: 10px 13px;
  font-size: 13px;
  line-height: 1.58;
  color: #191919;
  display: grid;
  gap: 2px;
  word-break: break-word;
}

.nc-wecom-md-head {
  font-weight: 700;
}

.nc-wecom-md-link {
  color: #2f6fdb;
  word-break: break-all;
}

/* ==================== 3. Feishu ==================== */
.nc-canvas-feishu {
  background: #f5f6f7;
}

.nc-avatar-feishu {
  background: #00b96b;
  border-radius: 50%;
}

.nc-feishu-bot-tag {
  font-size: 10.5px !important;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 4px;
  background: #e1eaff;
  color: #245bdb;
  opacity: 1 !important;
}

.nc-feishu-card {
  max-width: 440px;
  background: #ffffff;
  border: 1px solid #dee0e3;
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 2px 6px rgba(31, 35, 41, 0.05);
}

.nc-feishu-header {
  padding: 12px 16px;
  background: #2ea121;
  color: #ffffff;
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.35;
}

.nc-feishu-body {
  padding: 13px 16px 15px;
  display: grid;
  gap: 10px;
  font-size: 13.5px;
  line-height: 1.6;
  color: #1f2329;
}

.nc-feishu-plain,
.nc-feishu-md {
  display: grid;
  gap: 3px;
  word-break: break-word;
}

.nc-feishu-actions {
  padding-top: 2px;
}

.nc-feishu-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 14px;
  border-radius: 6px;
  background: #3370ff;
  color: #ffffff;
  font-size: 13px;
  font-weight: 500;
}

.nc-feishu-post {
  max-width: 420px;
  background: #ffffff;
  border: 1px solid #dee0e3;
  border-radius: 10px;
  padding: 12px 14px;
  font-size: 13.5px;
  line-height: 1.6;
  color: #1f2329;
  display: grid;
  gap: 3px;
}

.nc-feishu-post-title {
  font-weight: 700;
  margin-bottom: 2px;
}

.nc-feishu-post-link {
  color: #3370ff;
  font-weight: 500;
}

/* ==================== 4. DingTalk ==================== */
.nc-canvas-dingtalk {
  background: #f2f4f7;
}

.nc-avatar-dingtalk {
  background: #007fff;
  border-radius: 50%;
}

.nc-ding-bot-tag {
  font-size: 10.5px !important;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 4px;
  background: #e6f2ff;
  color: #007fff;
  opacity: 1 !important;
}

.nc-ding-card {
  max-width: 340px;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
}

.nc-ding-content {
  padding: 10px 13px 9px;
  display: grid;
  gap: 5px;
}

.nc-ding-cover {
  border-radius: 6px;
  aspect-ratio: auto;
  height: 112px;
}

.nc-ding-h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #171a1d;
}

.nc-ding-ul {
  margin: 0;
  padding-left: 16px;
  font-size: 11.5px;
  line-height: 1.46;
  color: #2b3036;
  display: grid;
  gap: 1px;
}

.nc-ding-inline-link {
  font-size: 12px;
  color: #007fff;
  word-break: break-all;
}

.nc-ding-single-btn {
  padding: 8px 13px;
  border-top: 1px solid #ebedf0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 500;
  color: #007fff;
}

.nc-ding-md {
  max-width: 390px;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 12px 15px;
  font-size: 13.5px;
  line-height: 1.6;
  color: #171a1d;
  display: grid;
  gap: 7px;
}

.nc-ding-md p {
  margin: 0;
}

/* ==================== 5. Telegram ==================== */
.nc-canvas-tg {
  background:
    radial-gradient(circle at 18% 20%, rgba(120, 179, 146, 0.24), transparent 52%),
    radial-gradient(circle at 82% 80%, rgba(102, 163, 210, 0.24), transparent 52%),
    #dbe7e4;
}

.nc-tg-stack {
  width: 100%;
  max-width: 318px;
  display: grid;
  gap: 4px;
}

.nc-tg-bubble {
  background: #ffffff;
  color: #111827;
  border-radius: 12px 12px 12px 4px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.1);
  overflow: hidden;
  font-size: 12px;
  line-height: 1.46;
}

.nc-tg-cover {
  aspect-ratio: auto;
  height: 136px;
}

.nc-tg-caption {
  padding: 8px 11px 6px;
  display: grid;
  gap: 1px;
  word-break: break-word;
}

.nc-tg-heading {
  margin-bottom: 1px;
}

.nc-tg-bubble-text {
  padding: 10px 12px 8px;
  display: grid;
  gap: 2px;
  word-break: break-word;
  font-size: 13px;
}

.nc-tg-link {
  color: #168acd;
  word-break: break-all;
}

.nc-tg-time {
  justify-self: end;
  font-size: 10.5px;
  color: #708499;
  margin-top: 1px;
}

.nc-tg-kb-btn {
  position: relative;
  height: 32px;
  border-radius: 9px;
  background: rgba(31, 41, 55, 0.48);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(6px);
}

.nc-tg-ext {
  position: absolute;
  top: 4px;
  right: 8px;
  font-size: 10.5px;
  opacity: 0.85;
}

/* ==================== 6. KOOK ==================== */
.nc-canvas-kook {
  background: #313338;
  border-color: #232428;
}

.nc-kook-msg {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.nc-avatar-kook {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #4f46e5;
}

.nc-kook-col {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 5px;
}

.nc-kook-head {
  display: flex;
  align-items: center;
  gap: 6px;
  line-height: 1.2;
}

.nc-kook-name {
  font-size: 13.5px;
  font-weight: 600;
  color: #f2f3f5;
}

.nc-kook-bot {
  font-size: 9.5px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  background: #5865f2;
  color: #ffffff;
}

.nc-kook-ts {
  font-size: 11px;
  color: #949ba4;
}

.nc-kook-card {
  max-width: 390px;
  background: #2b2d31;
  border: 1px solid #3f4147;
  border-left: 4px solid #22c55e;
  border-radius: 6px;
  padding: 10px 13px 11px;
  display: grid;
  gap: 7px;
}

.nc-kook-card-header {
  font-size: 14px;
  font-weight: 700;
  color: #f2f3f5;
}

.nc-kook-card-section {
  font-size: 11.5px;
  line-height: 1.48;
  color: #dbdee1;
  display: grid;
  gap: 1px;
  word-break: break-word;
}

.nc-kook-card-section strong {
  color: #ffffff;
}

.nc-kook-cover {
  border-radius: 6px;
  aspect-ratio: auto;
  height: 114px;
}

.nc-kook-actions {
  padding-top: 1px;
}

.nc-kook-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 5px 14px;
  border-radius: 4px;
  background: #1f9cf0;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
}

.nc-kook-plain {
  font-size: 13.5px;
  line-height: 1.6;
  color: #dbdee1;
  display: grid;
  gap: 2px;
  word-break: break-word;
}

.nc-kook-link {
  color: #00a8fc;
  word-break: break-all;
}

/* ==================== 8. SMTP (smtp.py _html_card 1:1) ==================== */
.nc-smtp-wrap {
  border-radius: 16px;
  overflow: hidden;
  background: var(--lm-block);
  display: flex;
  flex-direction: column;
}

.nc-smtp-meta {
  padding: 8px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--lm-ink-sub);
  flex-shrink: 0;
}

.nc-smtp-meta strong {
  color: var(--lm-ink);
}

.nc-smtp-viewport {
  flex: 1;
  padding: 11px 14px;
  background: #f1f5f9;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.nc-smtp-card {
  width: 100%;
  max-width: 450px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
  font-family: Arial, 'Microsoft YaHei', sans-serif;
}

.nc-smtp-banner {
  padding: 9px 14px;
  background: #16a34a;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nc-smtp-pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
  font-size: 10.5px;
  font-weight: 700;
}

.nc-smtp-streamer {
  font-size: 15px;
  line-height: 1.25;
  font-weight: 700;
}

.nc-smtp-body {
  padding: 10px 14px 11px;
}

.nc-smtp-cover {
  border-radius: 8px;
  margin-bottom: 8px;
  aspect-ratio: auto;
  height: 82px;
}

.nc-smtp-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
}

.nc-smtp-table th {
  width: 56px;
  padding: 4px 8px;
  text-align: left;
  background: #f8fafc;
  color: #475569;
  font-weight: 600;
  border-bottom: 1px solid #e2e8f0;
  white-space: nowrap;
}

.nc-smtp-table td {
  padding: 4px 8px;
  color: #0f172a;
  border-bottom: 1px solid #e2e8f0;
  word-break: break-word;
}

.nc-smtp-cta-wrap {
  margin-top: 8px;
}

.nc-smtp-cta {
  display: inline-block;
  padding: 5px 12px;
  border-radius: 6px;
  background: #2563eb;
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 600;
}

.nc-smtp-plain {
  flex: 1;
  margin: 0;
  padding: 16px;
  font-family: var(--lm-mono);
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--lm-ink);
  white-space: pre-wrap;
  word-break: break-word;
}

/* Dark mode harmony for native light-first canvases */
:global(.dark) .nc-canvas-wecom,
:global(.dark) .nc-canvas-feishu,
:global(.dark) .nc-canvas-dingtalk {
  background: #1c1f26;
  border-color: rgba(255, 255, 255, 0.08);
}

:global(.dark) .nc-sender {
  color: #94a3b8;
}

:global(.dark) .nc-canvas-tg {
  background:
    radial-gradient(circle at 20% 20%, rgba(56, 189, 248, 0.14), transparent 55%),
    #0e1621;
  border-color: rgba(255, 255, 255, 0.08);
}

:global(.dark) .nc-tg-bubble {
  background: #182533;
  color: #f1f5f9;
}

:global(.dark) .nc-tg-time {
  color: #7c93aa;
}

:global(.dark) .nc-tg-kb-btn {
  background: rgba(43, 62, 84, 0.85);
}

/* Summary */
.lnc-summary {
  margin: 0;
  min-height: 44px;
  font-size: 13.5px;
  color: var(--lm-ink-sub);
  line-height: 1.6;
}

@media (max-width: 640px) {
  .nc-canvas {
    padding: 12px;
  }

  .nc-smtp-viewport {
    padding: 10px;
  }
}
</style>
