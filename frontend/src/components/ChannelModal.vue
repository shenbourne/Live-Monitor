<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { channelTypes, eventNames, type Channel, type ChannelType, type EventType } from '../types'
import {
  channelTypeForKey,
  channelTypeOptionDisabled,
  kookConfigError,
  normalizeKookConfig,
  normalizeWecomAppConfig,
  wecomAppError,
} from '../utils/channels'
import { channelDocUrl } from '../utils/docs'
import VsIcon from './VsIcon.vue'

interface Field {
  key: string
  label: string
  kind?: 'secret' | 'number' | 'check' | 'json' | 'template'
  options?: string[]
  optionLabels?: Record<string, string>
  required?: boolean
  placeholder?: string
  hint?: string
  clearable?: boolean
  min?: number
  max?: number
}

const webhook: Field = { key: 'webhook_url', label: 'Webhook URL', kind: 'secret', required: true }
const secret: Field = { key: 'secret', label: '加签密钥', kind: 'secret' }
const fields: Record<ChannelType, Field[]> = {
  wecom: [webhook, { key: 'message_style', label: '消息样式', options: ['card', 'text'], optionLabels: { card: '卡片（推荐）', text: '纯文本' } }],
  wecom_app: [
    { key: 'corp_id', label: 'CorpID', required: true },
    { key: 'agent_id', label: 'AgentID', kind: 'number', required: true, min: 1 },
    { key: 'secret', label: '应用 Secret', kind: 'secret', required: true },
    { key: 'user_id', label: '接收成员 UserID', required: true, placeholder: '@all 或 userid1|userid2' },
    {
      key: 'api_base_url', label: '代理地址 / API Base URL', kind: 'secret', clearable: true,
      placeholder: '默认 https://qyapi.weixin.qq.com',
      hint: '清空“已配置”并保存可恢复官方地址，不影响其他已保存凭据。',
    },
    { key: 'message_style', label: '消息样式', options: ['card', 'text'], optionLabels: { card: '卡片（推荐）', text: '纯文本' } },
  ],
  feishu: [webhook, secret, { key: 'message_style', label: '消息样式', options: ['card', 'text'], optionLabels: { card: '卡片（推荐）', text: '纯文本' } }],
  dingtalk: [webhook, secret, { key: 'message_style', label: '消息样式', options: ['card', 'text'], optionLabels: { card: '卡片（推荐）', text: '纯文本' } }],
  telegram: [
    { key: 'bot_token', label: 'Bot Token', kind: 'secret', required: true },
    { key: 'chat_id', label: 'Chat ID', required: true },
    {
      key: 'api_base_url', label: '自定义 API Base URL', kind: 'secret', clearable: true,
      placeholder: '留空使用 Telegram 官方 API',
      hint: '清空“已配置”并保存可恢复官方地址，不影响其他已保存凭据。',
    },
    { key: 'include_cover', label: '优先发送直播封面', kind: 'check' },
    { key: 'link_preview', label: '显示链接预览', kind: 'check' },
    { key: 'message_style', label: '消息样式', options: ['card', 'text'], optionLabels: { card: '卡片（推荐）', text: '纯文本' } },
  ],
  kook: [
    { key: 'bot_token', label: 'Bot Token', kind: 'secret', required: true },
    {
      key: 'channel_id', label: '频道 ID', required: true, placeholder: '例如：1234567890123456789',
      hint: '开启 KOOK 开发者模式，右键目标文字频道复制纯数字 ID；不要填写频道链接或 (chn)...(chn) 提及。',
    },
    {
      key: 'api_base_url', label: '自定义 API Base URL', kind: 'secret', clearable: true,
      placeholder: '留空默认 https://www.kookapp.cn/api/v3，不要填写 /message/create',
      hint: '清空“已配置”并保存可恢复默认地址，不影响其他已保存凭据。',
    },
    { key: 'message_style', label: '消息样式', options: ['card', 'text'], optionLabels: { card: '卡片（推荐）', text: '纯文本' } },
  ],
  webhook: [
    webhook,
    { key: 'method', label: '请求方法', options: ['POST', 'GET', 'PUT', 'PATCH', 'DELETE'] },
    { key: 'headers', label: '请求头 JSON', kind: 'json' },
    { key: 'json_template', label: '自定义 JSON 模板', kind: 'template' },
  ],
  smtp: [
    { key: 'host', label: 'SMTP 主机', required: true },
    { key: 'port', label: '端口', kind: 'number', max: 65535 },
    { key: 'security', label: '加密方式', options: ['starttls', 'ssl', 'none'] },
    { key: 'username', label: '用户名' },
    { key: 'password', label: '密码', kind: 'secret' },
    { key: 'from_address', label: '发件地址', required: true },
    { key: 'recipients', label: '收件地址（逗号分隔）', required: true },
    { key: 'message_style', label: '消息样式', options: ['card', 'text'], optionLabels: { card: '卡片（推荐）', text: '纯文本' } },
  ],
}

const props = defineProps<{ channel?: Channel }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const dialog = ref<HTMLDialogElement>()
const editing = computed(() => Boolean(props.channel))
const type = ref<ChannelType>(props.channel?.type ?? 'wecom')
const name = ref(props.channel?.name ?? '')
const enabled = ref(props.channel?.enabled ?? true)
const events = ref<EventType[]>([...props.channel?.events ?? ['stream_online']])
const error = ref('')
const busy = ref(false)
const values = ref<Record<string, string | boolean | number>>({})
const eventOptions = (Object.keys(eventNames) as EventType[]).filter(event => event !== 'test')
const currentFields = computed(() => fields[type.value])
const channelTypeIcons = {
  wecom: 'wecom',
  wecom_app: 'wecom-app',
  feishu: 'feishu',
  dingtalk: 'dingtalk',
  telegram: 'telegram',
  kook: 'kook',
  webhook: 'webhook',
  smtp: 'smtp',
} as const
const channelChoices = (Object.keys(channelTypes) as ChannelType[]).map(value => ({
  value,
  label: channelTypes[value],
  icon: channelTypeIcons[value],
}))
const channelChoiceValues = channelChoices.map(option => option.value)

function reset() {
  values.value = {}
  for (const field of currentFields.value) {
    const existing = props.channel?.type === type.value ? props.channel.config[field.key] : undefined
    if (field.kind === 'check') values.value[field.key] = typeof existing === 'boolean' ? existing : field.key === 'link_preview'
    else if (field.options) values.value[field.key] = typeof existing === 'string' ? existing : field.options[0]
    else if (field.kind === 'number') values.value[field.key] = typeof existing === 'number' ? existing : ''
    else if (field.kind === 'secret' || field.kind === 'json' || field.kind === 'template') {
      values.value[field.key] = field.clearable && typeof existing === 'string' ? existing : ''
    }
    else values.value[field.key] = typeof existing === 'string' ? existing : ''
  }
}

function configuredValue(key: string) {
  if (props.channel?.type !== type.value) return false
  const value = props.channel.config[key]
  return typeof value === 'string' && value.startsWith('已配置')
}

function configured(field: Field) {
  return configuredValue(field.key)
}

function selectType(next: ChannelType) {
  if (busy.value || editing.value || type.value === next) return
  type.value = next
  reset()
}

function onTypeKeydown(event: KeyboardEvent) {
  if (busy.value || editing.value || !(event.target instanceof HTMLButtonElement)) return
  const next = channelTypeForKey(type.value, event.key, channelChoiceValues)
  if (!next) return
  event.preventDefault()
  selectType(next)
  const group = event.currentTarget as HTMLElement
  const button = Array.from(group.querySelectorAll<HTMLButtonElement>('[role="radio"]'))
    .find(option => option.dataset.value === next)
  button?.focus()
}

async function save() {
  error.value = ''
  let config: Record<string, unknown> = {}
  for (const field of currentFields.value) {
    const value = values.value[field.key]
    if (field.kind === 'json') {
      if (typeof value === 'string' && value.trim()) {
        try {
          const parsed: unknown = JSON.parse(value)
          if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('Object expected')
          config[field.key] = parsed
        } catch {
          error.value = '请求头必须使用 JSON 对象格式'
          return
        }
      }
    } else if (field.kind === 'number') {
      config[field.key] = value === '' ? null : Number(value)
    } else {
      config[field.key] = value
    }
  }
  if (type.value === 'wecom_app') {
    config = normalizeWecomAppConfig(config)
    const secretConfigured = configuredValue('secret')
    const problem = wecomAppError(config, { enabled: enabled.value, secretConfigured })
    if (problem) {
      error.value = problem
      return
    }
  }
  if (type.value === 'kook') {
    config = normalizeKookConfig(config)
    const problem = kookConfigError(config, {
      enabled: enabled.value,
      apiBaseConfigured: configuredValue('api_base_url') && config.api_base_url === props.channel?.config.api_base_url,
    })
    if (problem) {
      error.value = problem
      return
    }
  }
  busy.value = true
  try {
    const id = props.channel?.id
    await api(`/channels${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', {
      name: name.value.trim(),
      type: type.value,
      enabled: enabled.value,
      events: events.value,
      config,
    })
    emit('saved')
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    busy.value = false
  }
}

reset()
onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="vs-modal" aria-labelledby="channel-heading" @cancel.prevent="$emit('close')">
    <form class="modal-shell" @submit.prevent="save">
      <div class="modal-header">
        <h2 id="channel-heading">{{ channel ? '编辑通知渠道' : '添加通知渠道' }}</h2>
        <button type="button" class="icon-btn" aria-label="关闭" @click="$emit('close')">
          <VsIcon name="close" :size="14" />
        </button>
      </div>

      <div class="modal-body">
        <label class="field">
          <span>渠道名称</span>
          <input v-model="name" required maxlength="120" placeholder="例如：个人飞书群">
        </label>

        <div class="field">
          <div class="field-head-row">
            <span>渠道类型</span>
            <a
              :href="channelDocUrl(type)"
              target="_blank"
              rel="noopener noreferrer"
              class="doc-link"
            >
              <span>查看「{{ channelTypes[type] }}」配置教程</span>
              <VsIcon name="external" :size="12" />
            </a>
          </div>
          <div
            class="channel-type-picker"
            role="radiogroup"
            aria-label="渠道类型"
            :aria-readonly="editing ? 'true' : undefined"
            @keydown="onTypeKeydown"
          >
            <button
              v-for="option in channelChoices"
              :key="option.value"
              type="button"
              role="radio"
              class="channel-type-option"
              :class="{ active: type === option.value }"
              :aria-checked="type === option.value"
              :tabindex="type === option.value ? 0 : -1"
              :disabled="channelTypeOptionDisabled(busy, editing, option.value, type)"
              :data-value="option.value"
              @click="selectType(option.value)"
            >
              <VsIcon :name="option.icon" :size="13" class="channel-type-icon" />
              <span>{{ option.label }}</span>
            </button>
          </div>
        </div>

        <div class="form-grid">
          <template v-for="field in currentFields" :key="field.key">
            <label v-if="field.kind === 'check'" class="check-label">
              <input v-model="values[field.key]" type="checkbox">
              <span>{{ field.label }}</span>
            </label>
            <label v-else class="field" :class="{ wide: ['json', 'template'].includes(field.kind || '') }">
              <span>{{ field.label }}</span>
              <select v-if="field.options" v-model="values[field.key]">
                <option v-for="option in field.options" :key="option" :value="option">
                  {{ field.optionLabels?.[option] ?? option }}
                </option>
              </select>
              <textarea
                v-else-if="field.kind === 'json' || field.kind === 'template'"
                :value="String(values[field.key])"
                rows="3"
                :placeholder="configured(field) ? '已配置，留空保持不变' : undefined"
                @input="values[field.key] = ($event.target as HTMLTextAreaElement).value"
              />
              <input
                v-else-if="field.kind === 'number'"
                v-model.number="values[field.key]"
                type="number"
                :min="field.min ?? 1"
                :max="field.max"
                step="1"
                :required="field.required && enabled"
              >
              <input
                v-else
                v-model="values[field.key]"
                :type="field.kind === 'secret' ? 'password' : 'text'"
                :required="field.required && enabled && !configured(field)"
                autocomplete="off"
                :placeholder="configured(field) ? (field.clearable ? '已配置，清空后保存恢复默认' : '已配置，留空保持不变') : field.placeholder"
              >
              <span v-if="field.hint" class="hint">{{ field.hint }}</span>
            </label>
          </template>
        </div>

        <p v-if="type === 'wecom_app'" class="hint">
          自建应用需将接收成员加入可见范围；仅用微信接收时请开启微信插件。代理地址留空直连官方接口，填写时请使用可信的固定出口代理。
        </p>

        <div class="sub-box">
          <span class="sub-box-title">订阅事件</span>
          <div class="row-inline">
            <label v-for="event in eventOptions" :key="event" class="check-label">
              <input v-model="events" type="checkbox" :value="event">
              <span>{{ eventNames[event] }}</span>
            </label>
          </div>
        </div>

        <label class="check-label">
          <input v-model="enabled" type="checkbox">
          <span>启用此渠道</span>
        </label>

        <div v-if="error" class="banner error" role="alert">
          <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
          <a
            :href="channelDocUrl(type)"
            target="_blank"
            rel="noopener noreferrer"
            class="doc-link"
          >
            <span>配置文档</span>
            <VsIcon name="external" :size="12" />
          </a>
        </div>
      </div>

      <footer class="modal-footer">
        <button type="button" class="btn" @click="$emit('close')">取消</button>
        <button class="btn primary" :disabled="busy">
          <VsIcon name="check" :size="13" />
          <span>{{ busy ? '保存中…' : '保存' }}</span>
        </button>
      </footer>
    </form>
  </dialog>
</template>
