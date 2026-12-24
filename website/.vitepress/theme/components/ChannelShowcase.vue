<script setup lang="ts">
import { computed, ref } from 'vue'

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
  short: string
  color: string
  cardType: string
  textType: string
  summary: string
  features: string[]
  plainText: string
  webhookTemplate?: string
  webhookDefault?: string
}

const CHANNELS: ChannelMeta[] = [
  {
    id: 'wecom',
    name: '企业微信群机器人',
    short: '企微',
    color: '#07c160',
    cardType: 'msgtype: "news" 图文卡片',
    textType: 'msgtype: "markdown"',
    summary: '主播事件默认发送 news 图文卡片（含受信任封面与跳转链接），无链接事件自动切 markdown。',
    features: ['封面 URL 白名单校验', '单事件跨渠道共享缓存', '支持切回纯文本'],
    plainText: `**主播开播**
星夜观测台
哔哩哔哩
深空摄影后期交流 · 今晚整理猎户座星云素材
知识 · 科技
https://live.bilibili.com/21452505`,
  },
  {
    id: 'wecom_app',
    name: '企业微信应用消息',
    short: '应用',
    color: '#2563eb',
    cardType: 'news 图文 / textcard',
    textType: 'msgtype: "text"',
    summary: '通过自建应用直推成员或微信插件，支持直连与固定出口可信 IP 代理，access_token 多维隔离缓存。',
    features: ['有封面发 news / 无封面发 textcard', '可信 IP 代理前缀保留', 'Token 过期自动刷新重试'],
    plainText: `主播开播
星夜观测台
哔哩哔哩
深空摄影后期交流 · 今晚整理猎户座星云素材
知识 · 科技
https://live.bilibili.com/21452505`,
  },
  {
    id: 'feishu',
    name: '飞书群机器人',
    short: '飞书',
    color: '#00b96b',
    cardType: 'interactive 主题卡片',
    textType: 'msg_type: "post"',
    summary: '按事件类型切换卡片顶栏主题色（开播绿、下播灰、标题蓝、异常红），支持 HMAC-SHA256 加签密钥。',
    features: ['宽屏主题卡片 + 跳转按钮', '支持加签密钥校验', '支持切回 post 富文本'],
    plainText: `【主播开播】
星夜观测台
哔哩哔哩
深空摄影后期交流 · 今晚整理猎户座星云素材
进入直播间 → https://live.bilibili.com/21452505`,
  },
  {
    id: 'dingtalk',
    name: '钉钉群机器人',
    short: '钉钉',
    color: '#007fff',
    cardType: 'actionCard 封面卡片',
    textType: 'msgtype: "markdown"',
    summary: '默认发送带封面图与「进入直播间」按钮的 actionCard，支持加签密钥；无链接事件自动切 markdown。',
    features: ['actionCard 封面与单按钮', 'HMAC-SHA256 时间戳签名', '支持切回 markdown'],
    plainText: `### 主播开播

星夜观测台

哔哩哔哩

深空摄影后期交流 · 今晚整理猎户座星云素材

https://live.bilibili.com/21452505`,
  },
  {
    id: 'telegram',
    name: 'Telegram Bot',
    short: 'TG',
    color: '#229ed9',
    cardType: 'HTML + sendPhoto + 按钮',
    textType: 'sendMessage 纯文本',
    summary: 'HTML 富文本配 inline_keyboard 跳转按钮；开启封面时后端安全拉图并上传 sendPhoto，失败自动降级文本卡片。',
    features: ['后端拉图上传 sendPhoto', '自定义 API Base URL 反代', '拉图失败自动降级 sendMessage'],
    plainText: `主播开播
星夜观测台
哔哩哔哩
深空摄影后期交流 · 今晚整理猎户座星云素材
知识 · 科技
https://live.bilibili.com/21452505`,
  },
  {
    id: 'kook',
    name: 'KOOK 机器人',
    short: 'KOOK',
    color: '#67c23a',
    cardType: 'type: 10 CardMessage',
    textType: 'type: 9 KMarkdown',
    summary: 'Bot 前缀自动规范化，校验 1–20 位纯数字频道 ID；发送 CardMessage，按上传封面 → 直链封面 → 无图卡片 → KMarkdown 四级降级。',
    features: ['CardMessage 四级降级', '错误响应自动脱敏', 'Bot 前缀自动规范化'],
    plainText: `主播开播
星夜观测台
哔哩哔哩
深空摄影后期交流 · 今晚整理猎户座星云素材
知识 · 科技
https://live.bilibili.com/21452505`,
  },
  {
    id: 'webhook',
    name: '通用 Webhook',
    short: 'HTTP',
    color: '#4f46e5',
    cardType: '自定义 JSON 模板',
    textType: '默认完整事件 JSON',
    summary: '支持自定义 HTTP 方法、请求头 JSON 与模板变量；引号内自动 JSON 转义，引号外保留原始类型，留空发送完整事件。',
    features: ['支持 GET/POST/PUT/PATCH/DELETE', '引号内自动转义 / 引号外保留类型', '自定义请求头 JSON'],
    plainText: '',
    webhookTemplate: `{
  "event": "{{event_type}}",
  "streamer": "{{streamer_name}}",
  "title": "{{title}}",
  "url": "{{room_url}}",
  "duration": {{duration_seconds}}
}`,
    webhookDefault: `{
  "event_type": "stream_online",
  "platform": "bilibili",
  "occurred_at": "2026-12-24T20:15:00+08:00",
  "streamer_id": 1,
  "streamer_name": "星夜观测台",
  "room_id": "21452505",
  "room_url": "https://live.bilibili.com/21452505",
  "title": "深空摄影后期交流 · 今晚整理猎户座星云素材",
  "category": "知识 · 科技",
  "duration_seconds": null
}`,
  },
  {
    id: 'smtp',
    name: 'SMTP 邮件',
    short: 'SMTP',
    color: '#e11d48',
    cardType: 'HTML 卡片 + CID 内嵌封面',
    textType: '纯文本邮件',
    summary: '支持 STARTTLS / SSL / 无加密，默认发送带 CID 内嵌封面的 HTML 卡片邮件，并附带纯文本 multipart 兜底。',
    features: ['CID 内嵌封面免外链拦截', '附带纯文本兜底版本', '多收件人逗号分隔'],
    plainText: `Subject: 主播开播

主播开播
星夜观测台
哔哩哔哩
深空摄影后期交流 · 今晚整理猎户座星云素材
知识 · 科技
https://live.bilibili.com/21452505`,
  },
]

const selectedId = ref<ChannelId>('wecom')
const mode = ref<'card' | 'text'>('card')

const current = computed(() => CHANNELS.find((c) => c.id === selectedId.value) ?? CHANNELS[0])

const eventRows = [
  ['主播', '星夜观测台'],
  ['平台', '哔哩哔哩'],
  ['标题', '深空摄影后期交流 · 今晚整理猎户座星云素材'],
  ['分区', '知识 · 科技'],
  ['时间', '2026-12-24 20:15:00'],
]
</script>

<template>
  <div class="lm-notify-shell">
    <div class="lm-channel-picker" role="tablist" aria-label="选择通知渠道">
      <button
        v-for="ch in CHANNELS"
        :key="ch.id"
        type="button"
        role="tab"
        :aria-selected="selectedId === ch.id"
        class="lm-ch-btn"
        :class="{ 'is-active': selectedId === ch.id }"
        @click="selectedId = ch.id"
      >
        <span class="lm-ch-badge" :style="{ background: ch.color }">{{ ch.short }}</span>
        <span>{{ ch.name }}</span>
      </button>
    </div>

    <div class="lm-notify-stage">
      <div class="lm-notify-toolbar">
        <div class="lnc-title">
          <strong>{{ current.name }}</strong>
          <span class="lnc-payload-tag">
            {{ mode === 'card' ? current.cardType : current.textType }}
          </span>
        </div>

        <div class="lm-seg" role="group" aria-label="切换消息样式">
          <button
            type="button"
            :class="{ 'is-active': mode === 'card' }"
            @click="mode = 'card'"
          >
            {{ current.id === 'webhook' ? 'JSON 模板' : '卡片 / 富媒体' }}
          </button>
          <button
            type="button"
            :class="{ 'is-active': mode === 'text' }"
            @click="mode = 'text'"
          >
            {{ current.id === 'webhook' ? '完整事件对象' : '纯文本模式' }}
          </button>
        </div>
      </div>

      <div class="lm-notify-body">
        <!-- Webhook JSON preview -->
        <div v-if="current.id === 'webhook'" class="lm-code-box">
          <div class="lm-code-head">
            <span>{{ mode === 'card' ? 'json_template 渲染示例' : '默认完整 NotificationEvent JSON' }}</span>
            <span>POST · application/json</span>
          </div>
          <pre><code>{{ mode === 'card' ? current.webhookTemplate : current.webhookDefault }}</code></pre>
        </div>

        <!-- Card / Rich media preview -->
        <div v-else-if="mode === 'card'" class="lnc-card-preview" :style="{ '--ch-color': current.color }">
          <div class="lnc-card-header">
            <span class="lnc-status-pill">主播开播</span>
            <span class="lnc-card-channel">{{ current.name }}</span>
          </div>

          <div v-if="current.id !== 'feishu'" class="lnc-cover-mock">
            <div class="lnc-cover-badge">LIVE · 16:9 封面缓存</div>
            <div class="lnc-cover-title">星夜观测台 · 深空摄影后期交流</div>
          </div>

          <dl class="lnc-kv">
            <template v-for="[k, v] in eventRows" :key="k">
              <dt>{{ k }}</dt>
              <dd>{{ v }}</dd>
            </template>
          </dl>

          <div class="lnc-card-cta">
            <span class="lnc-cta-btn">进入直播间 ↗</span>
            <span class="lnc-cta-hint">失败自动降级无图卡片</span>
          </div>
        </div>

        <!-- Plain text preview -->
        <div v-else class="lnc-plain-box">
          <div class="lnc-plain-head">{{ current.textType }}</div>
          <pre><code>{{ current.plainText }}</code></pre>
        </div>

        <p class="lnc-summary">{{ current.summary }}</p>

        <div class="lnc-tags">
          <span v-for="feat in current.features" :key="feat" class="lnc-tag">{{ feat }}</span>
          <span class="lnc-tag">投递日志支持四维组合筛选</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lnc-title {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.lnc-title strong {
  font-size: 14.5px;
  color: var(--lm-text-strong);
}

.lnc-payload-tag {
  font-family: var(--lm-mono);
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--lm-surface);
  border: 1px solid var(--lm-border);
  color: var(--lm-text-muted);
}

.lnc-card-preview {
  border-radius: 14px;
  border: 1px solid var(--lm-border);
  background: var(--lm-surface-soft);
  overflow: hidden;
  border-top: 3px solid var(--ch-color);
}

.lnc-card-header {
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px solid var(--lm-border);
  background: var(--lm-surface);
}

.lnc-status-pill {
  font-size: 12px;
  font-weight: 700;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--lm-live-soft);
  color: var(--lm-live);
}

.lnc-card-channel {
  font-size: 12px;
  color: var(--lm-text-muted);
}

.lnc-cover-mock {
  margin: 14px 16px 0;
  padding: 18px 16px;
  border-radius: 11px;
  background: linear-gradient(135deg, #1e293b 0%, #312e81 60%, #0f172a 100%);
  color: #f8fafc;
  display: grid;
  gap: 6px;
}

.lnc-cover-badge {
  font-family: var(--lm-mono);
  font-size: 10.5px;
  color: #34d399;
  font-weight: 700;
}

.lnc-cover-title {
  font-size: 14px;
  font-weight: 700;
}

.lnc-kv {
  margin: 0;
  padding: 14px 16px;
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  gap: 6px 10px;
  font-size: 13px;
}

.lnc-kv dt {
  color: var(--lm-text-muted);
  font-weight: 600;
}

.lnc-kv dd {
  margin: 0;
  color: var(--lm-text-strong);
}

.lnc-card-cta {
  padding: 12px 16px;
  border-top: 1px solid var(--lm-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.lnc-cta-btn {
  display: inline-flex;
  align-items: center;
  padding: 6px 14px;
  border-radius: 8px;
  background: var(--ch-color);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
}

.lnc-cta-hint {
  font-size: 11.5px;
  color: var(--lm-text-muted);
}

.lnc-plain-box {
  border-radius: 13px;
  border: 1px solid var(--lm-border);
  background: var(--lm-surface-soft);
  overflow: hidden;
}

.lnc-plain-head {
  padding: 9px 14px;
  border-bottom: 1px solid var(--lm-border);
  font-family: var(--lm-mono);
  font-size: 11.5px;
  color: var(--lm-text-muted);
}

.lnc-plain-box pre {
  margin: 0;
  padding: 14px;
  font-family: var(--lm-mono);
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--lm-text-strong);
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.lnc-summary {
  margin: 0;
  font-size: 13.5px;
  color: var(--lm-text);
  line-height: 1.65;
}

.lnc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.lnc-tag {
  font-size: 12px;
  font-weight: 500;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--lm-surface-soft);
  border: 1px solid var(--lm-border);
  color: var(--lm-text-muted);
}
</style>
