<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { type Channel, type InputMode, type Platform, type Streamer, type StreamerInput, type Target } from '../types'
import PlatformBadge from './PlatformBadge.vue'
import VsIcon from './VsIcon.vue'

const platformChoices: Array<{ value: Platform | ''; label: string; key: string }> = [
  { value: '', label: '自动识别', key: 'auto' },
  { value: 'bilibili', label: '哔哩哔哩', key: 'bilibili' },
  { value: 'douyin', label: '抖音', key: 'douyin' },
  { value: 'douyu', label: '斗鱼', key: 'douyu' },
  { value: 'huya', label: '虎牙', key: 'huya' },
]

const props = defineProps<{ streamer?: Streamer; channels: Channel[] }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const dialog = ref<HTMLDialogElement>()
const input = ref(props.streamer?.room_url ?? '')
const platform = ref<Platform | ''>(props.streamer?.platform ?? '')
const bilibiliMode = ref<'room_id' | 'uid'>('room_id')
const douyinMode = ref<'douyin_id' | 'room_id'>(props.streamer ? 'room_id' : 'douyin_id')

const mode = computed<InputMode>(() => {
  if (platform.value === 'bilibili') return bilibiliMode.value
  if (platform.value === 'douyin') return douyinMode.value
  return platform.value ? 'room_id' : 'auto'
})

const label = computed(() => {
  if (platform.value === 'bilibili') return mode.value === 'uid' ? '用户 UID' : '直播间号'
  if (mode.value === 'douyin_id') return '抖音号'
  return platform.value ? '直播间号或链接' : '直播间链接'
})

const placeholder = computed(() => {
  if (platform.value === 'bilibili') return bilibiliMode.value === 'uid' ? '请输入 B 站用户 UID，例如 2' : '请输入 B 站直播间号，例如 6'
  if (platform.value === 'douyin') return douyinMode.value === 'douyin_id' ? '例如 Qant53 或 @Qant53' : '例如 Qant53、数字房号或 live.douyin.com 链接'
  if (platform.value === 'huya') return '数字或字母房号，或 https://www.huya.com/...'
  if (platform.value === 'douyu') return '直播间号或 https://www.douyu.com/...'
  return '直接粘贴直播间链接（支持虎牙 / 斗鱼 / B站 / 抖音）'
})

const alias = ref(props.streamer?.alias ?? '')
const group = ref(props.streamer?.group_name ?? '')
const enabled = ref(props.streamer?.enabled ?? true)
const notify = ref(props.streamer?.notify_enabled ?? true)
const bindings = ref([...props.streamer?.channel_ids ?? []])
const resolved = ref<Target>()
const error = ref('')
const busy = ref<'resolve' | 'save' | ''>('')

const inputPayload = computed<StreamerInput>(() => ({
  raw_input: input.value.trim(),
  platform: platform.value || null,
  input_mode: mode.value,
}))

const hosts = new Map<string, Platform>([
  ['live.bilibili.com', 'bilibili'], ['space.bilibili.com', 'bilibili'],
  ['live.douyin.com', 'douyin'], ['v.douyin.com', 'douyin'], ['www.douyin.com', 'douyin'],
  ['www.douyu.com', 'douyu'], ['www.huya.com', 'huya'],
])

onMounted(() => dialog.value?.showModal())

function selectPlatform(value: Platform | '') {
  if (busy.value || platform.value === value) return
  platform.value = value
  resetPreview()
}

function resetPreview() {
  resolved.value = undefined
  error.value = ''
}

function inputChanged() {
  resetPreview()
  const value = input.value.trim()
  if (!value) return
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return
    const detected = hosts.get(url.hostname)
    if (detected) platform.value = detected
    if (url.hostname === 'space.bilibili.com') bilibiliMode.value = 'uid'
    if (url.hostname === 'live.bilibili.com') bilibiliMode.value = 'room_id'
  } catch {
    return
  }
}

function validateInput() {
  if (inputPayload.value.raw_input) return true
  error.value = `请输入${label.value}`
  return false
}

async function resolveTarget() {
  if (busy.value || !validateInput()) return
  error.value = ''
  resolved.value = undefined
  busy.value = 'resolve'
  try {
    resolved.value = await api<Target>('/streamers/resolve', 'POST', inputPayload.value)
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    busy.value = ''
  }
}

async function save() {
  if (busy.value || !validateInput()) return
  busy.value = 'save'
  error.value = ''
  const id = props.streamer?.id
  const editable = {
    alias: alias.value.trim() || null,
    group_name: group.value.trim() || null,
    enabled: enabled.value,
    notify_enabled: notify.value,
    channel_ids: bindings.value,
  }
  const sameTarget = props.streamer
    && inputPayload.value.raw_input === props.streamer.room_url
    && platform.value === props.streamer.platform
  const target = sameTarget ? {} : resolved.value ? { ...resolved.value, input_mode: mode.value } : inputPayload.value
  try {
    await api(`/streamers${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', { ...target, ...editable })
    emit('saved')
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <dialog ref="dialog" class="vs-modal" aria-labelledby="streamer-heading" @cancel.prevent="$emit('close')">
    <form class="modal-shell" @submit.prevent="save">
      <div class="modal-header">
        <h2 id="streamer-heading">{{ streamer ? '编辑主播配置' : '添加监控主播' }}</h2>
        <button type="button" class="icon-btn" aria-label="关闭" @click="$emit('close')">
          <VsIcon name="close" :size="14" />
        </button>
      </div>

      <div class="modal-body">
        <div class="field">
          <span>目标平台</span>
          <div class="platform-picker" role="radiogroup" aria-label="目标平台">
            <button
              v-for="opt in platformChoices"
              :key="opt.key"
              type="button"
              role="radio"
              class="platform-tile"
              :class="[opt.key, { active: platform === opt.value }]"
              :aria-checked="platform === opt.value"
              :disabled="!!busy"
              @click="selectPlatform(opt.value)"
            >
              <span class="platform-tile-icon" :class="opt.key" aria-hidden="true">
                <!-- Auto detect -->
                <svg v-if="opt.key === 'auto'" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M10 13a5 5 0 0 0 7.54.54l2.2-2.2a5 5 0 0 0-7.07-7.07l-1.26 1.25" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-2.2 2.2a5 5 0 0 0 7.07 7.07l1.25-1.25" />
                </svg>
                <!-- Bilibili TV -->
                <svg v-else-if="opt.key === 'bilibili'" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M7.5 4.5 10 7m6.5-2.5L14 7" />
                  <rect x="3.5" y="7" width="17" height="12.5" rx="3.2" />
                  <path d="M9 12v2.2M15 12v2.2" />
                </svg>
                <!-- Douyin Note -->
                <svg v-else-if="opt.key === 'douyin'" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M14 4v10.2a3.8 3.8 0 1 1-2.8-3.65" />
                  <path d="M14 4c.8 2.4 2.6 4.1 5 4.5" />
                </svg>
                <!-- Douyu Shark/Fish -->
                <svg v-else-if="opt.key === 'douyu'" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M19.5 12c-2.6-4-7.2-5.5-11.2-3.2L4 6.5l1.6 5.5L4 17.5l4.3-2.3c4 2.3 8.6.8 11.2-3.2Z" />
                  <circle cx="14.6" cy="11.4" r="1" fill="currentColor" stroke="none" />
                </svg>
                <!-- Huya Tiger -->
                <svg v-else width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5.5 8.5 7 4.5l3.2 2a7.5 7.5 0 0 1 3.6 0l3.2-2 1.5 4c1 1.4 1.5 3 1.5 4.8 0 3.7-3.6 6.2-8 6.2s-8-2.5-8-6.2c0-1.8.5-3.4 1.5-4.8Z" />
                  <circle cx="9.2" cy="12" r="1" fill="currentColor" stroke="none" />
                  <circle cx="14.8" cy="12" r="1" fill="currentColor" stroke="none" />
                  <path d="M9.8 15.2c.7.6 1.4.8 2.2.8s1.5-.2 2.2-.8" />
                </svg>
              </span>
              <span class="platform-tile-label">{{ opt.label }}</span>
            </button>
          </div>
        </div>

        <div v-if="platform === 'bilibili' || platform === 'douyin'" class="field">
          <span>输入方式</span>
          <div class="segmented" role="radiogroup" aria-label="输入方式">
            <template v-if="platform === 'bilibili'">
              <button
                type="button"
                role="radio"
                :aria-checked="bilibiliMode === 'room_id'"
                :class="{ active: bilibiliMode === 'room_id' }"
                :disabled="!!busy"
                @click="bilibiliMode = 'room_id'; resetPreview()"
              >直播间号</button>
              <button
                type="button"
                role="radio"
                :aria-checked="bilibiliMode === 'uid'"
                :class="{ active: bilibiliMode === 'uid' }"
                :disabled="!!busy"
                @click="bilibiliMode = 'uid'; resetPreview()"
              >用户 UID</button>
            </template>
            <template v-else>
              <button
                type="button"
                role="radio"
                :aria-checked="douyinMode === 'douyin_id'"
                :class="{ active: douyinMode === 'douyin_id' }"
                :disabled="!!busy"
                @click="douyinMode = 'douyin_id'; resetPreview()"
              >抖音号</button>
              <button
                type="button"
                role="radio"
                :aria-checked="douyinMode === 'room_id'"
                :class="{ active: douyinMode === 'room_id' }"
                :disabled="!!busy"
                @click="douyinMode = 'room_id'; resetPreview()"
              >直播间号或链接</button>
            </template>
          </div>
        </div>

        <div class="field">
          <span>{{ label }}</span>
          <div class="token-input-row">
            <input
              v-model="input"
              maxlength="2048"
              :placeholder="placeholder"
              :disabled="!!busy"
              @input="inputChanged"
            >
            <button type="button" class="btn" :disabled="!!busy" @click="resolveTarget">
              <VsIcon name="search" :size="13" />
              <span>{{ busy === 'resolve' ? '解析中…' : '解析预览' }}</span>
            </button>
          </div>
          <span v-if="platform === 'bilibili'" class="hint">
            {{ mode === 'uid' ? '请输入纯数字 UID，也可直接粘贴 space.bilibili.com 空间链接。' : '请输入纯数字直播间号，也可直接粘贴 live.bilibili.com 链接。' }}
          </span>
          <span v-else-if="platform === 'douyin'" class="hint">
            {{ mode === 'douyin_id'
              ? '支持直接输入抖音号或粘贴直播间链接。遇到风控时，请检查系统设置中的抖音 Cookie。'
              : '直播间号可含字母、数字、下划线和点，也可直接粘贴直播间链接。' }}
          </span>
        </div>

        <div v-if="resolved" class="resolve-preview">
          <div class="resolve-row">
            <span class="resolve-key">平台</span>
            <PlatformBadge :platform="resolved.platform" />
          </div>
          <div class="resolve-row">
            <span class="resolve-key">主播昵称</span>
            <strong>{{ resolved.nickname || '暂未获取' }}</strong>
          </div>
          <div class="resolve-row">
            <span class="resolve-key">实际直播间号</span>
            <span class="mono">{{ resolved.room_id }}</span>
          </div>
          <div class="resolve-row">
            <span class="resolve-key">直播间链接</span>
            <a :href="resolved.room_url" target="_blank" rel="noopener noreferrer">{{ resolved.room_url }}</a>
          </div>
        </div>

        <div class="form-grid">
          <label class="field">
            <span>自定义备注</span>
            <input v-model="alias" maxlength="200" placeholder="可选，展示时优先显示">
          </label>
          <label class="field">
            <span>分组名称</span>
            <input v-model="group" maxlength="100" placeholder="例如：游戏、科技">
          </label>
        </div>

        <div class="row-inline">
          <label class="check-label"><input v-model="enabled" type="checkbox">启用监控</label>
          <label class="check-label"><input v-model="notify" type="checkbox">启用通知</label>
        </div>

        <div v-if="channels.length && notify" class="sub-box">
          <span class="sub-box-title">指定通知渠道</span>
          <span class="hint">不勾选时默认发往所有已启用且订阅对应事件的全局渠道。</span>
          <div class="row-inline">
            <label v-for="channel in channels" :key="channel.id" class="check-label">
              <input v-model="bindings" type="checkbox" :value="channel.id">
              {{ channel.name }}{{ channel.enabled ? '' : '（已停用）' }}
            </label>
          </div>
        </div>

        <div v-if="error" class="banner error" role="alert">
          <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
        </div>
      </div>

      <footer class="modal-footer">
        <button type="button" class="btn" @click="$emit('close')">取消</button>
        <button class="btn primary" :disabled="!!busy">
          <VsIcon name="check" :size="13" />
          <span>{{ busy === 'save' ? '保存中…' : '保存' }}</span>
        </button>
      </footer>
    </form>
  </dialog>
</template>
