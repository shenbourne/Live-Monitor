<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { channelTypes, eventNames, type Channel, type ChannelType, type EventType } from '../types'
import VsIcon from './VsIcon.vue'

interface Field {
  key: string
  label: string
  kind?: 'secret' | 'number' | 'check' | 'json' | 'template'
  options?: string[]
  required?: boolean
}

const webhook: Field = { key: 'webhook_url', label: 'Webhook URL', kind: 'secret', required: true }
const secret: Field = { key: 'secret', label: '加签密钥', kind: 'secret' }
const fields: Record<ChannelType, Field[]> = {
  wecom: [webhook],
  feishu: [webhook, secret],
  dingtalk: [webhook, secret],
  telegram: [
    { key: 'bot_token', label: 'Bot Token', kind: 'secret', required: true },
    { key: 'chat_id', label: 'Chat ID', required: true },
    { key: 'api_base_url', label: '自定义 API Base URL', kind: 'secret' },
    { key: 'include_cover', label: '优先发送直播封面', kind: 'check' },
    { key: 'link_preview', label: '显示链接预览', kind: 'check' },
  ],
  webhook: [
    webhook,
    { key: 'method', label: '请求方法', options: ['POST', 'GET', 'PUT', 'PATCH', 'DELETE'] },
    { key: 'headers', label: '请求头 JSON', kind: 'json' },
    { key: 'json_template', label: '自定义 JSON 模板', kind: 'template' },
  ],
  smtp: [
    { key: 'host', label: 'SMTP 主机', required: true },
    { key: 'port', label: '端口', kind: 'number' },
    { key: 'security', label: '加密方式', options: ['starttls', 'ssl', 'none'] },
    { key: 'username', label: '用户名' },
    { key: 'password', label: '密码', kind: 'secret' },
    { key: 'from_address', label: '发件地址', required: true },
    { key: 'recipients', label: '收件地址（逗号分隔）', required: true },
  ],
}

const props = defineProps<{ channel?: Channel }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const dialog = ref<HTMLDialogElement>()
const type = ref<ChannelType>(props.channel?.type ?? 'wecom')
const name = ref(props.channel?.name ?? '')
const enabled = ref(props.channel?.enabled ?? true)
const events = ref<EventType[]>([...props.channel?.events ?? ['stream_online']])
const error = ref('')
const busy = ref(false)
const values = ref<Record<string, string | boolean | number>>({})
const eventOptions = (Object.keys(eventNames) as EventType[]).filter(event => event !== 'test')
const currentFields = computed(() => fields[type.value])

function reset() {
  values.value = {}
  for (const field of currentFields.value) {
    const existing = props.channel?.type === type.value ? props.channel.config[field.key] : undefined
    if (field.kind === 'check') values.value[field.key] = typeof existing === 'boolean' ? existing : field.key === 'link_preview'
    else if (field.options) values.value[field.key] = typeof existing === 'string' ? existing : field.options[0]
    else if (field.kind === 'number') values.value[field.key] = typeof existing === 'number' ? existing : ''
    else if (field.kind === 'secret' || field.kind === 'json' || field.kind === 'template') values.value[field.key] = ''
    else values.value[field.key] = typeof existing === 'string' ? existing : ''
  }
}

function configured(field: Field) {
  return props.channel?.type === type.value
    && typeof props.channel.config[field.key] === 'string'
    && (props.channel.config[field.key] as string).startsWith('已配置')
}

async function save() {
  error.value = ''
  const config: Record<string, unknown> = {}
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
        <div class="form-grid">
          <label class="field">
            <span>渠道名称</span>
            <input v-model="name" required maxlength="120" placeholder="例如：个人飞书群">
          </label>
          <label class="field">
            <span>渠道类型</span>
            <select v-model="type" @change="reset">
              <option v-for="(label, key) in channelTypes" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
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
                <option v-for="option in field.options" :key="option">{{ option }}</option>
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
                min="1"
                max="65535"
              >
              <input
                v-else
                v-model="values[field.key]"
                :type="field.kind === 'secret' ? 'password' : 'text'"
                :required="field.required && enabled && !configured(field)"
                autocomplete="off"
                :placeholder="configured(field) ? '已配置，留空保持不变' : undefined"
              >
            </label>
          </template>
        </div>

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
