<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { api, messageFrom } from '../api/client'
import {
  platforms,
  showDate,
  showDuration,
  type Channel,
  type Platform,
  type Session,
  type Streamer,
  type Summary,
} from '../types'
import { workbench } from '../stores/workbench'
import PlatformBadge from '../components/PlatformBadge.vue'
import StreamerCard from '../components/StreamerCard.vue'
import StreamerModal from '../components/StreamerModal.vue'
import VsIcon from '../components/VsIcon.vue'

const streamers = ref<Streamer[]>([])
const channels = ref<Channel[]>([])
const summary = ref<Summary>()
const todayLiveCount = ref<number>()
const sessions = ref<Session[]>([])
const sessionPlatform = ref<Platform | ''>('')
const sessionStreamer = ref<number | ''>('')
const offset = ref(0)
const limit = 50
const now = ref(Date.now())
const showModal = ref(false)
const editing = ref<Streamer>()
const loading = ref(true)
const sessionsLoading = ref(true)
const refreshing = ref(false)
const pending = ref<number>()
const error = ref('')
let timer: number | undefined
let clock: number | undefined
let requestId = 0

const liveStreamers = computed(() => streamers.value.filter(item => item.live_status === 'live'))
const platformAlerts = computed(() =>
  summary.value
    ? (Object.keys(platforms) as Platform[]).filter(item => summary.value?.platforms[item]?.health_status !== 'healthy')
    : [],
)

function isToday(iso: string) {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return false
  const current = new Date()
  return dt.getFullYear() === current.getFullYear()
    && dt.getMonth() === current.getMonth()
    && dt.getDate() === current.getDate()
}

async function loadOverview() {
  try {
    const [rows, stats, recentSessions] = await Promise.all([
      api<Streamer[]>('/streamers'),
      api<Summary>('/status/summary'),
      api<Session[]>('/sessions?limit=500'),
    ])
    streamers.value = rows
    summary.value = stats
    todayLiveCount.value = recentSessions.filter(item => isToday(item.started_at)).length
    workbench.streamers = rows
    workbench.summary = stats
    workbench.lastSyncedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false })
    error.value = ''
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    loading.value = false
  }
}

async function loadSessions() {
  const current = ++requestId
  sessionsLoading.value = true
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset.value) })
  if (sessionPlatform.value) params.set('platform', sessionPlatform.value)
  if (sessionStreamer.value) params.set('streamer_id', String(sessionStreamer.value))
  try {
    const response = await api<Session[]>(`/sessions?${params}`)
    if (current === requestId) sessions.value = response
  } catch (failure) {
    if (current === requestId) error.value = messageFrom(failure)
  } finally {
    if (current === requestId) sessionsLoading.value = false
  }
}

async function openEditor(streamer?: Streamer) {
  try {
    channels.value = await api<Channel[]>('/channels')
    editing.value = streamer
    showModal.value = true
  } catch (failure) {
    error.value = messageFrom(failure)
  }
}

async function change(item: Streamer, action: 'toggle' | 'check' | 'delete') {
  if (action === 'delete' && !window.confirm(`删除「${item.alias || item.nickname || item.room_id}」的监控？`)) return
  pending.value = item.id
  error.value = ''
  try {
    const base = `/streamers/${item.id}`
    if (action === 'toggle') await api(base, 'PUT', { enabled: !item.enabled })
    if (action === 'check') await api(`${base}/check`, 'POST')
    if (action === 'delete') await api(base, 'DELETE')
    await Promise.all([loadOverview(), loadSessions()])
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    pending.value = undefined
  }
}

async function refreshAll() {
  if (refreshing.value || !summary.value?.total) return
  refreshing.value = true
  error.value = ''
  try {
    await api('/streamers/check-all', 'POST')
    await Promise.all([loadOverview(), loadSessions()])
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    refreshing.value = false
  }
}

watch([sessionPlatform, sessionStreamer], () => {
  offset.value = 0
  void loadSessions()
})

watch(() => workbench.refreshAllTick, () => { void refreshAll() })

onMounted(() => {
  void loadOverview()
  void loadSessions()
  timer = window.setInterval(() => {
    void loadOverview()
    void loadSessions()
  }, 30_000)
  clock = window.setInterval(() => { now.value = Date.now() }, 1_000)
})

onUnmounted(() => {
  window.clearInterval(timer)
  window.clearInterval(clock)
})
</script>

<template>
  <section class="stack">
    <div class="page-head">
      <div>
        <h1 class="page-title">监控概览</h1>
        <p class="page-subtitle">实时掌握各平台开播动态与近期直播记录</p>
      </div>
      <div class="row-inline">
        <button type="button" class="btn" :disabled="refreshing || !summary?.total" @click="refreshAll">
          <VsIcon name="refresh" :size="14" />
          <span>{{ refreshing ? '检测中…' : '立即全部刷新' }}</span>
        </button>
        <RouterLink to="/rooms" class="btn primary">
          <VsIcon name="monitor" :size="14" />
          <span>管理直播间</span>
        </RouterLink>
      </div>
    </div>

    <!-- Summary Metrics -->
    <div class="metrics-grid" aria-label="监控统计">
      <div class="metric-card live">
        <div class="metric-top">
          <span class="metric-caption">正在直播</span>
          <span class="metric-icon live" aria-hidden="true"><VsIcon name="broadcast" :size="15" /></span>
        </div>
        <strong class="metric-value live">{{ summary?.live ?? '—' }}</strong>
        <span class="metric-foot">开播主播自动置顶显示</span>
      </div>
      <div class="metric-card">
        <div class="metric-top">
          <span class="metric-caption">今日开播</span>
          <span class="metric-icon accent" aria-hidden="true"><VsIcon name="history" :size="15" /></span>
        </div>
        <strong class="metric-value">
          {{ todayLiveCount ?? '—' }}<span v-if="todayLiveCount !== undefined" class="metric-unit">次</span>
        </strong>
        <span class="metric-foot">今日累计开播场次统计</span>
      </div>
      <div class="metric-card">
        <div class="metric-top">
          <span class="metric-caption">监控直播间</span>
          <span class="metric-icon accent" aria-hidden="true"><VsIcon name="monitor" :size="15" /></span>
        </div>
        <strong class="metric-value">{{ summary?.total ?? '—' }}</strong>
        <span class="metric-foot">覆盖 B站、抖音、斗鱼、虎牙</span>
      </div>
      <div class="metric-card" :class="{ warn: (summary?.alerts ?? 0) > 0 }">
        <div class="metric-top">
          <span class="metric-caption">异常提醒</span>
          <span class="metric-icon" :class="(summary?.alerts ?? 0) > 0 ? 'warn' : 'muted'" aria-hidden="true">
            <VsIcon name="warning" :size="15" />
          </span>
        </div>
        <strong class="metric-value" :class="{ warn: (summary?.alerts ?? 0) > 0 }">{{ summary?.alerts ?? '—' }}</strong>
        <span class="metric-foot">{{ (summary?.alerts ?? 0) > 0 ? '请检查对应平台状态或 Cookie' : '全部平台运行正常' }}</span>
      </div>
    </div>

    <!-- Platform Alerts -->
    <div v-for="platform in platformAlerts" :key="platform" class="banner warn" role="status">
      <span class="banner-body">
        <VsIcon name="warning" :size="14" />
        <strong>{{ platforms[platform] }}</strong>
        <span>{{ summary?.platforms[platform].last_error || '平台采集异常' }}</span>
        <span v-if="summary?.platforms[platform].backoff_until" class="mono hint">
          下次尝试 {{ showDate(summary.platforms[platform].backoff_until) }}
        </span>
      </span>
    </div>

    <div v-if="error" class="banner error" role="alert">
      <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
      <button type="button" class="btn sm" @click="loadOverview">重试</button>
    </div>

    <!-- Live Now Section -->
    <section class="stack sm">
      <div class="row-between">
        <div class="section-head">
          <span class="plat-dot live" />
          <span>正在直播</span>
          <span class="section-count">{{ liveStreamers.length }}</span>
        </div>
      </div>

      <div v-if="loading" class="empty-state">正在加载直播状态…</div>
      <div v-else-if="liveStreamers.length" class="stream-grid">
        <StreamerCard
          v-for="item in liveStreamers"
          :key="item.id"
          :streamer="item"
          :platform-status="summary?.platforms[item.platform]"
          :now="now"
          :busy="pending === item.id"
          @edit="openEditor(item)"
          @toggle="change(item, 'toggle')"
          @check="change(item, 'check')"
          @remove="change(item, 'delete')"
        />
      </div>
      <div v-else class="panel panel-body row-between">
        <span class="hint">当前没有正在直播的主播，开播后会自动置顶展示并触发推送。</span>
        <RouterLink to="/rooms" class="btn sm">查看直播间列表</RouterLink>
      </div>
    </section>

    <!-- Live Sessions History -->
    <section class="panel">
      <div class="panel-header">
        <h2><VsIcon name="history" :size="14" />开播记录</h2>
        <div class="row-inline">
          <select v-model="sessionPlatform" aria-label="筛选平台" @change="sessionStreamer = ''">
            <option value="">全部平台</option>
            <option v-for="(label, key) in platforms" :key="key" :value="key">{{ label }}</option>
          </select>
          <select v-model="sessionStreamer" aria-label="筛选主播">
            <option value="">全部主播</option>
            <option
              v-for="item in streamers.filter(row => !sessionPlatform || row.platform === sessionPlatform)"
              :key="item.id"
              :value="item.id"
            >
              {{ item.alias || item.nickname || item.room_id }}
            </option>
          </select>
          <button type="button" class="btn sm" :disabled="sessionsLoading" @click="loadSessions">
            <VsIcon name="refresh" :size="12" />
            <span>刷新</span>
          </button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="vs-table">
          <thead>
            <tr>
              <th>平台</th>
              <th>主播</th>
              <th>直播标题</th>
              <th>开播时间</th>
              <th>下播时间</th>
              <th>持续时长</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="session in sessions" :key="session.id">
              <td><PlatformBadge :platform="session.platform" short /></td>
              <td><strong>{{ session.streamer_name || session.room_id }}</strong></td>
              <td>{{ session.title || '—' }}</td>
              <td class="mono">{{ showDate(session.started_at) }}</td>
              <td class="mono">
                <span v-if="!session.ended_at" class="tag live">直播中</span>
                <span v-else>{{ showDate(session.ended_at) }}</span>
              </td>
              <td class="mono">{{ session.duration_seconds === null ? '—' : showDuration(session.duration_seconds) }}</td>
            </tr>
            <tr v-if="!sessions.length">
              <td colspan="6" class="table-empty">{{ sessionsLoading ? '正在加载…' : '暂无符合条件的开播记录' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div v-if="offset || sessions.length === limit" class="row-inline" style="justify-content: flex-end">
      <button type="button" class="btn sm" :disabled="!offset || sessionsLoading" @click="offset -= limit; loadSessions()">上一页</button>
      <button type="button" class="btn sm" :disabled="sessions.length < limit || sessionsLoading" @click="offset += limit; loadSessions()">下一页</button>
    </div>

    <StreamerModal
      v-if="showModal"
      :streamer="editing"
      :channels="channels"
      @close="showModal = false"
      @saved="showModal = false; loadOverview(); loadSessions()"
    />
  </section>
</template>
