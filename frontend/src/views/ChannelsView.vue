<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api, apiWithHeaders, messageFrom } from '../api/client'
import {
  channelTypes, eventNames, platformShort, showDate,
  type Channel, type Delivery, type EventType, type Streamer,
} from '../types'
import {
  hasLogFilters, logCountLabel, logFilterQuery, parseLogTotal, type LogFilters,
} from '../utils/channels'
import { DOCS_FAQ, DOCS_NOTIFICATIONS } from '../utils/docs'
import ChannelModal from '../components/ChannelModal.vue'
import VsIcon from '../components/VsIcon.vue'

const channels = ref<Channel[]>([])
const streamers = ref<Streamer[]>([])
const logs = ref<Delivery[]>([])
const logsTotal = ref(0)
const error = ref('')
const result = ref('')
const editing = ref<Channel>()
const modal = ref(false)
const pending = ref<number>()
const loading = ref(true)
const offset = ref(0)
const limit = 50
const filterChannel = ref('')
const filterEvent = ref('')
const filterStatus = ref('')
const filterStreamer = ref('')
const logFilters = computed<LogFilters>(() => ({
  channelId: filterChannel.value,
  eventType: filterEvent.value,
  status: filterStatus.value,
  streamerId: filterStreamer.value,
}))
const filteredLogs = computed(() => hasLogFilters(logFilters.value))
const eventFilterOptions = (Object.keys(eventNames) as EventType[]).map(value => ({
  value,
  label: eventNames[value],
}))
let logsRequest = 0

function streamerFilterLabel(streamer: Streamer) {
  return `${platformShort[streamer.platform]} · ${streamer.alias || streamer.nickname || streamer.room_id}`
}

async function loadLogs() {
  const requestId = ++logsRequest
  try {
    const { data, headers } = await apiWithHeaders<Delivery[]>(
      logFilterQuery(logFilters.value, limit, offset.value),
    )
    if (requestId !== logsRequest) return
    logs.value = data
    logsTotal.value = parseLogTotal(headers.get('X-Total-Count'), data.length)
  } catch (failure) {
    if (requestId !== logsRequest) return
    error.value = messageFrom(failure)
  }
}

function resetMissingLogFilters() {
  let changed = false
  if (filterChannel.value && !channels.value.some(item => String(item.id) === filterChannel.value)) {
    filterChannel.value = ''
    changed = true
  }
  if (filterStreamer.value && !streamers.value.some(item => String(item.id) === filterStreamer.value)) {
    filterStreamer.value = ''
    changed = true
  }
  return changed
}

async function load() {
  try {
    const [channelRows, streamerRows] = await Promise.all([
      api<Channel[]>('/channels'),
      api<Streamer[]>('/streamers'),
    ])
    channels.value = channelRows
    streamers.value = streamerRows
    if (!resetMissingLogFilters()) await loadLogs()
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    loading.value = false
  }
}

function refreshLogs() {
  offset.value = 0
  void loadLogs()
}

function clearLogFilters() {
  filterChannel.value = ''
  filterEvent.value = ''
  filterStatus.value = ''
  filterStreamer.value = ''
  offset.value = 0
}

function changeLogPage(delta: number) {
  const next = offset.value + delta
  if (next < 0) return
  offset.value = next
  void loadLogs()
}

watch([filterChannel, filterEvent, filterStatus, filterStreamer], () => {
  offset.value = 0
  void loadLogs()
})

function edit(channel?: Channel) {
  editing.value = channel
  modal.value = true
}

async function apply(channel: Channel, action: 'test' | 'toggle' | 'delete') {
  if (action === 'delete' && !window.confirm(`删除通知渠道「${channel.name}」？`)) return
  pending.value = channel.id
  error.value = ''
  result.value = ''
  try {
    const base = `/channels/${channel.id}`
    if (action === 'test') {
      const delivery = await api<{ success: boolean; attempts: number; error_message: string | null }>(`${base}/test`, 'POST')
      if (delivery.success) result.value = `「${channel.name}」测试发送成功（第 ${delivery.attempts} 次尝试）`
      else error.value = `「${channel.name}」测试发送失败。${delivery.error_message ?? ''}`
      offset.value = 0
    } else if (action === 'toggle') {
      await api(base, 'PUT', { enabled: !channel.enabled })
    } else {
      await api(base, 'DELETE')
    }
    await load()
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    pending.value = undefined
  }
}

onMounted(load)
</script>

<template>
  <section class="stack">
    <div class="page-head">
      <div>
        <div class="row-inline">
          <h1 class="page-title">通知渠道</h1>
          <span class="section-count">{{ channels.length }}</span>
        </div>
        <p class="page-subtitle subtitle-inline">
          <span>配置开播、下播或标题变更时的消息推送渠道与投递记录</span>
          <a :href="DOCS_NOTIFICATIONS" target="_blank" rel="noopener noreferrer" class="doc-link">
            <span>配置文档</span>
            <VsIcon name="external" :size="12" />
          </a>
        </p>
      </div>
      <button type="button" class="btn primary" @click="edit()">
        <VsIcon name="plus" :size="14" />
        <span>添加渠道</span>
      </button>
    </div>

    <div v-if="error" class="banner error" role="alert">
      <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
      <a :href="DOCS_FAQ" target="_blank" rel="noopener noreferrer" class="doc-link">
        <span>排查指南</span>
        <VsIcon name="external" :size="12" />
      </a>
    </div>
    <div v-if="result" class="banner success" role="status">
      <span class="banner-body"><VsIcon name="check" :size="14" />{{ result }}</span>
    </div>

    <div v-if="loading" class="empty-state">正在加载渠道…</div>
    <div v-else-if="!channels.length" class="empty-state">
      <VsIcon name="bell" :size="24" />
      <h2>还没有配置通知渠道</h2>
      <p class="hint">支持企业微信、企业微信应用消息、飞书、钉钉、Telegram Bot、KOOK、通用 Webhook 与 SMTP 邮件。</p>
      <button type="button" class="btn primary" @click="edit()">
        <VsIcon name="plus" :size="13" />
        <span>添加第一个渠道</span>
      </button>
    </div>

    <div v-else class="panel">
      <div class="panel-header">
        <h2><VsIcon name="bell" :size="14" />已配置渠道</h2>
        <span class="mono hint">{{ channels.filter(c => c.enabled).length }} / {{ channels.length }} 启用</span>
      </div>
      <article v-for="channel in channels" :key="channel.id" class="channel-row">
        <div class="offline-main">
          <div class="row-inline">
            <strong class="streamer-title-name">{{ channel.name }}</strong>
            <span class="tag">{{ channelTypes[channel.type] }}</span>
            <span class="tag" :class="{ live: channel.enabled }">{{ channel.enabled ? '已启用' : '已停用' }}</span>
          </div>
          <span class="hint">
            订阅事件：{{ channel.events.map(event => eventNames[event]).join(' · ') || '未订阅事件' }}
          </span>
        </div>

        <div class="row-inline">
          <button type="button" class="btn sm" :disabled="pending === channel.id" @click="apply(channel, 'test')">
            <VsIcon name="play" :size="11" />
            <span>{{ pending === channel.id ? '处理中…' : '测试发送' }}</span>
          </button>
          <button type="button" class="btn ghost sm" @click="edit(channel)">
            <VsIcon name="edit" :size="12" />
            <span>编辑</span>
          </button>
          <button
            type="button"
            role="switch"
            class="jb-switch"
            :class="{ on: channel.enabled }"
            :aria-checked="channel.enabled"
            :aria-label="channel.enabled ? '停用渠道：' + channel.name : '启用渠道：' + channel.name"
            :title="channel.enabled ? '已启用（点击停用）' : '已停用（点击启用）'"
            :disabled="pending === channel.id"
            @click="apply(channel, 'toggle')"
          >
            <span class="jb-switch-thumb" />
          </button>
          <button type="button" class="btn ghost sm danger" :disabled="pending === channel.id" @click="apply(channel, 'delete')">
            删除
          </button>
        </div>
      </article>
    </div>

    <!-- Output / Delivery Logs -->
    <div class="panel">
      <div class="panel-header">
        <h2><VsIcon name="history" :size="15" />推送投递日志</h2>
        <button type="button" class="btn sm" @click="refreshLogs">
          <VsIcon name="refresh" :size="12" />
          <span>刷新日志</span>
        </button>
      </div>
      <div class="log-filter-bar" role="group" aria-label="筛选投递日志">
        <label class="log-filter-field">
          <span>渠道</span>
          <select v-model="filterChannel">
            <option value="">全部渠道</option>
            <option v-for="channel in channels" :key="channel.id" :value="String(channel.id)">
              {{ channel.name }}
            </option>
          </select>
        </label>
        <label class="log-filter-field">
          <span>事件</span>
          <select v-model="filterEvent">
            <option value="">全部事件</option>
            <option v-for="option in eventFilterOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
        <label class="log-filter-field">
          <span>结果</span>
          <select v-model="filterStatus">
            <option value="">全部结果</option>
            <option value="success">成功</option>
            <option value="failed">失败</option>
          </select>
        </label>
        <label class="log-filter-field">
          <span>主播</span>
          <select v-model="filterStreamer">
            <option value="">全部主播</option>
            <option v-for="streamer in streamers" :key="streamer.id" :value="String(streamer.id)">
              {{ streamerFilterLabel(streamer) }}
            </option>
          </select>
        </label>
        <div class="log-filter-actions">
          <span class="log-filter-count mono" role="status" aria-live="polite">
            {{ logCountLabel(logs.length, logsTotal, filteredLogs) }}
          </span>
          <button type="button" class="btn ghost sm" :disabled="!filteredLogs" @click="clearLogFilters">
            <VsIcon name="close" :size="11" />
            <span>清除筛选</span>
          </button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="vs-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>渠道</th>
              <th>主播</th>
              <th>事件</th>
              <th>结果</th>
              <th>耗时</th>
              <th>详情</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in logs" :key="log.id">
              <td class="mono">{{ showDate(log.created_at) }}</td>
              <td>{{ log.channel_name }}</td>
              <td>{{ log.streamer_name || '—' }}</td>
              <td><span class="tag">{{ eventNames[log.event_type] }}</span></td>
              <td>
                <span class="tag" :class="log.status === 'success' ? 'live' : 'danger'">
                  {{ log.status === 'success' ? '成功' : '失败' }} · #{{ log.attempt }}
                </span>
              </td>
              <td class="mono">{{ log.duration_ms }} ms</td>
              <td class="hint">{{ log.error_message || '—' }}</td>
            </tr>
            <tr v-if="!logs.length">
              <td colspan="7" class="table-empty">
                {{ filteredLogs ? '没有符合条件的投递记录' : '当前没有投递日志' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="logsTotal > limit || offset > 0" class="row-inline" style="justify-content: flex-end">
      <button type="button" class="btn sm" :disabled="!offset" @click="changeLogPage(-limit)">上一页</button>
      <button
        type="button"
        class="btn sm"
        :disabled="offset + logs.length >= logsTotal"
        @click="changeLogPage(limit)"
      >下一页</button>
    </div>

    <ChannelModal v-if="modal" :channel="editing" @close="modal = false" @saved="modal = false; load()" />
  </section>
</template>
