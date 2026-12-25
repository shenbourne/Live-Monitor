<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { RouterLink } from 'vue-router'
import { api, messageFrom } from '../api/client'
import {
  platforms,
  showDate,
  showDuration,
  showTimeShort,
  type Platform,
  type Session,
  type Streamer,
  type Summary,
} from '../types'
import { workbench } from '../stores/workbench'
import {
  parseIso,
  formatHourMinute,
  type DensityKind,
  densityDays,
  initialTimelineRange,
  timelineBounds,
  buildDensityTicks,
  sessionTimelinePosition,
  timelineNowOffset,
  expandTimelineRange,
  mergeSessions,
  scrollLeftForTime,
  timeAtScrollLeft,
} from '../utils/schedule'
import { formatApiDateTime } from '../utils/history'
import { DOCS_FAQ, DOCS_USAGE, platformAlertDocUrl } from '../utils/docs'
import PlatformBadge from '../components/PlatformBadge.vue'
import StreamerCard from '../components/StreamerCard.vue'
import StreamerModal from '../components/StreamerModal.vue'
import VsIcon from '../components/VsIcon.vue'

const router = useRouter()

const streamers = ref<Streamer[]>([])
const summary = ref<Summary>()
const sessions = ref<Session[]>([])
const error = ref('')
const loading = ref(true)
const sessionsLoading = ref(true)
const refreshing = ref(false)
const pending = ref<number>()
const now = ref(Date.now())
const sessionPlatform = ref<Platform | ''>('')
const sessionGroup = ref('')
const sessionStreamer = ref<number | ''>('')
const showModal = ref(false)
const editing = ref<Streamer>()
const ganttScrollLeft = ref(0)
const ganttBody = ref<HTMLDivElement>()
const ganttViewportWidth = ref(window.innerWidth)
const rangeStartMs = ref(Date.now())
const rangeEndMs = ref(Date.now())
const density = ref<DensityKind>('7d')
const ganttDragging = ref(false)
const dragStartX = ref(0)
const dragStartScrollLeft = ref(0)
let clock: number | undefined
let timer: number | undefined
let requestId = 0
let resizeObserver: ResizeObserver | undefined
let resizeFallback: (() => void) | undefined
let suppressBoundaryCheck = false

const liveStreamers = computed(() => {
  const listed = streamers.value.filter(item => item.live_status === 'live')
  const reported = summary.value?.live_streamers || []
  if (!reported.length) return listed
  const byId = new Map(listed.map(item => [item.id, item]))
  for (const item of reported) byId.set(item.id, { ...byId.get(item.id), ...item })
  return [...byId.values()]
})
const platformAlerts = computed(() =>
  summary.value
    ? (Object.keys(platforms) as Platform[]).filter(item => summary.value?.platforms[item]?.health_status !== 'healthy')
    : [],
)

const ganttLabelWidth = 220
const timelineViewportWidth = computed(() => Math.max(1, ganttViewportWidth.value - ganttLabelWidth))
const bounds = computed(() => timelineBounds(rangeStartMs.value, rangeEndMs.value, density.value, timelineViewportWidth.value))
const timelineWidth = computed(() => (rangeEndMs.value - rangeStartMs.value) * (bounds.value.pxPerMs ?? 0))
const timeTicks = computed(() => buildDensityTicks(bounds.value, density.value))
const nowOffset = computed(() => timelineNowOffset(now.value, bounds.value))

const groups = computed(() =>
  [...new Set(streamers.value.flatMap(item => item.group_name ? [item.group_name] : []))].sort(),
)

const filteredStreamers = computed(() =>
  streamers.value.filter(item =>
    (!sessionPlatform.value || item.platform === sessionPlatform.value)
    && (!sessionGroup.value || item.group_name === sessionGroup.value)
    && (!sessionStreamer.value || Number(item.id) === Number(sessionStreamer.value)),
  ),
)

const ganttLanes = computed(() => {
  return filteredStreamers.value.map(item => ({
    streamerId: item.id,
    streamerName: item.alias || item.nickname || item.room_id,
    platform: item.platform,
    sessions: sessions.value.filter(session =>
      Number(session.streamer_id) === Number(item.id)
      && (!sessionPlatform.value || session.platform === sessionPlatform.value)
      && (!sessionStreamer.value || Number(session.streamer_id) === Number(sessionStreamer.value)),
    ),
  }))
})

const platformColor: Record<Platform, string> = {
  bilibili: '#e24989',
  douyin: '#fe6b00',
  douyu: '#13a9ce',
  huya: '#f7a600',
}

const isLive = (session: Session) => session.ended_at === null

function isToday(iso: string) {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return false
  const current = new Date()
  return dt.getFullYear() === current.getFullYear()
    && dt.getMonth() === current.getMonth()
    && dt.getDate() === current.getDate()
}

const openDetail = (session: Session, event: MouseEvent) => {
  event.stopPropagation()
  window.dispatchEvent(new CustomEvent('live-monitor:open-streamer-history', { detail: { streamerId: session.streamer_id, sessionId: session.id } }))
}

async function loadOverview() {
  try {
    const [rows, stats] = await Promise.all([
      api<Streamer[]>('/streamers?proxy_images=1'),
      api<Summary>('/status/summary'),
    ])
    streamers.value = rows
    summary.value = stats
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

async function loadSessions(
  requestStartMs = bounds.value.start.getTime(),
  requestEndMs = bounds.value.end.getTime(),
  blocking = true,
) {
  const current = ++requestId
  const showLoading = blocking && !ganttBody.value
  if (showLoading) sessionsLoading.value = true
  const params = new URLSearchParams()
  params.set('limit', '2000')
  params.set('offset', '0')
  if (sessionPlatform.value) params.set('platform', sessionPlatform.value)
  if (sessionStreamer.value) params.set('streamer_id', String(sessionStreamer.value))
  params.set('start_at', formatApiDateTime(new Date(requestStartMs)))
  params.set('end_at', formatApiDateTime(new Date(requestEndMs)))
  try {
    const response = await api<Session[]>(`/sessions?${params}`)
    if (current === requestId) {
      sessions.value = mergeSessions(sessions.value, response)
    }
  } catch (failure) {
    if (current === requestId) error.value = messageFrom(failure)
  } finally {
    if (showLoading && current === requestId) sessionsLoading.value = false
  }
}

function refreshSessions() {
  void loadSessions()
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

function jumpToday() {
  now.value = Date.now()
  const range = initialTimelineRange(density.value, new Date(now.value))
  rangeStartMs.value = range.startMs
  rangeEndMs.value = range.endMs
  suppressBoundaryCheck = true
  void loadSessions().then(() => centerGanttOnNow()).finally(() => {
    suppressBoundaryCheck = false
  })
}

async function setDensity(nextDensity: DensityKind) {
  if (nextDensity === density.value) return
  const anchor = ganttBody.value
    ? timeAtScrollLeft(ganttBody.value.scrollLeft, bounds.value, ganttBody.value.clientWidth, ganttLabelWidth)
    : now.value
  density.value = nextDensity
  suppressBoundaryCheck = true
  try {
    await nextTick()
    if (!ganttBody.value) return
    const targetScrollLeft = scrollLeftForTime(anchor, bounds.value, ganttBody.value.clientWidth, ganttLabelWidth)
    ganttBody.value.scrollLeft = targetScrollLeft
    await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()))
    if (!ganttBody.value) return
    ganttBody.value.scrollLeft = targetScrollLeft
    ganttScrollLeft.value = ganttBody.value.scrollLeft
  } finally {
    suppressBoundaryCheck = false
  }
}

async function centerGanttOnNow() {
  await nextTick()
  if (!ganttBody.value) return
  ganttBody.value.scrollLeft = scrollLeftForTime(
    now.value,
    bounds.value,
    ganttBody.value.clientWidth,
    ganttLabelWidth,
      0.8,
  )
  ganttScrollLeft.value = ganttBody.value.scrollLeft
}

function onWheel(event: WheelEvent) {
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    event.preventDefault()
    const container = event.currentTarget as HTMLElement | null
    if (container) container.scrollLeft += event.deltaY
  }
  void checkScrollBoundaries(event.currentTarget as HTMLElement | null)
}

let expanding = false

async function checkScrollBoundaries(container: HTMLElement | null) {
  if (!container || expanding || suppressBoundaryCheck) return
  const nearLeft = container.scrollLeft < 80
  const nearRight = container.scrollWidth - container.clientWidth - container.scrollLeft < 80
  if (!nearLeft && !nearRight) return

  expanding = true
  const direction = nearLeft ? 'past' : 'future'
  const addedDays = Math.max(densityDays(density.value) * 2, 7)
  const scale = bounds.value.pxPerMs ?? 0
  const oldStartMs = rangeStartMs.value
  const oldEndMs = rangeEndMs.value
  const expansion = expandTimelineRange(rangeStartMs.value, rangeEndMs.value, direction, addedDays, scale)
  const oldScrollLeft = container.scrollLeft
  if (direction === 'past') rangeStartMs.value = expansion.startMs
  else rangeEndMs.value = expansion.endMs
  try {
    await loadSessions(
      direction === 'past' ? expansion.startMs : oldEndMs,
      direction === 'past' ? oldStartMs : expansion.endMs,
      false,
    )
    await nextTick()
    if (direction === 'past') container.scrollLeft = oldScrollLeft + expansion.addedWidth
    ganttScrollLeft.value = container.scrollLeft
  } finally {
    expanding = false
  }
}

function onGanttMouseDown(event: MouseEvent) {
  if (event.button !== 0 || !ganttBody.value) return
  ganttDragging.value = true
  dragStartX.value = event.clientX
  dragStartScrollLeft.value = ganttBody.value.scrollLeft
  document.addEventListener('mousemove', onGanttMouseMove)
  document.addEventListener('mouseup', onGanttMouseUp)
}

function onGanttMouseMove(event: MouseEvent) {
  if (!ganttDragging.value || !ganttBody.value) return
  ganttBody.value.scrollLeft = dragStartScrollLeft.value - (event.clientX - dragStartX.value)
  void checkScrollBoundaries(ganttBody.value)
}

function onGanttMouseUp() {
  ganttDragging.value = false
  document.removeEventListener('mousemove', onGanttMouseMove)
  document.removeEventListener('mouseup', onGanttMouseUp)
}

function sessionStyle(session: Session): Record<string, string> {
  const position = sessionTimelinePosition(session, bounds.value, new Date(now.value))
  if (!position || position.width <= 0) return { display: 'none' }
  return {
    left: `${position.left}px`,
    width: `${position.width}px`,
    background: platformColor[session.platform] || '#64748b',
  }
}

function onGanttScroll(event: Event) {
  const target = event.currentTarget as HTMLElement
  ganttScrollLeft.value = target.scrollLeft
  void checkScrollBoundaries(target)
}

async function openEditor(streamer?: Streamer) {
  try {
    const channels = await api<import('../types').Channel[]>('/channels')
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

watch([sessionPlatform, sessionGroup, sessionStreamer], () => {
  void loadSessions(undefined, undefined, false)
})
watch(() => workbench.refreshAllTick, () => { void refreshAll() })

function openStreamerHistoryListener(event: Event) {
  const detail = (event as CustomEvent<{ streamerId: number }>).detail
  if (detail?.streamerId) {
    void router.push(`/rooms/${detail.streamerId}/history`)
  }
}

onMounted(() => {
  window.addEventListener('live-monitor:open-streamer-history', openStreamerHistoryListener)
  const initialRange = initialTimelineRange(density.value, new Date(now.value))
  rangeStartMs.value = initialRange.startMs
  rangeEndMs.value = initialRange.endMs
  const observeGantt = () => {
    const element = ganttBody.value
    if (!element) return
    const updateViewportWidth = () => {
      const width = element.clientWidth
      if (width > 0) ganttViewportWidth.value = width
    }
    updateViewportWidth()
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver?.disconnect()
      resizeObserver = new ResizeObserver(entries => {
        const width = entries[0]?.contentRect.width || element.clientWidth
        if (width > 0) ganttViewportWidth.value = width
      })
      resizeObserver.observe(element)
    } else {
      resizeFallback = updateViewportWidth
      window.addEventListener('resize', resizeFallback, { passive: true })
    }
  }
  void loadOverview()
  suppressBoundaryCheck = true
  void loadSessions().then(async () => {
    await nextTick()
    observeGantt()
    await centerGanttOnNow()
  }).finally(() => {
    suppressBoundaryCheck = false
  })
  timer = window.setInterval(() => {
    void loadOverview()
    void loadSessions(undefined, undefined, false)
  }, 30_000)
  clock = window.setInterval(() => { now.value = Date.now() }, 1000)
})

onUnmounted(() => {
  window.removeEventListener('live-monitor:open-streamer-history', openStreamerHistoryListener)
  onGanttMouseUp()
  window.clearInterval(timer)
  window.clearInterval(clock)
  resizeObserver?.disconnect()
  if (resizeFallback) window.removeEventListener('resize', resizeFallback)
})
</script>

<template>
  <section class="stack">
    <div class="page-head">
      <div>
        <h1 class="page-title">监控概览</h1>
        <p class="page-subtitle subtitle-inline">
          <span>实时掌握各平台开播动态与近期直播记录</span>
          <a :href="DOCS_USAGE" target="_blank" rel="noopener noreferrer" class="doc-link">
            <span>使用指南</span>
            <VsIcon name="external" :size="12" />
          </a>
        </p>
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
        <strong class="metric-value">{{ (sessions.filter(item => isToday(item.started_at)).length) ?? '—' }}<span class="metric-unit">次</span></strong>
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
        <span class="metric-foot metric-foot-row">
          <span>{{ (summary?.alerts ?? 0) > 0 ? '请检查对应平台状态或 Cookie' : '全部平台运行正常' }}</span>
          <a
            v-if="(summary?.alerts ?? 0) > 0"
            :href="DOCS_FAQ"
            target="_blank"
            rel="noopener noreferrer"
            class="doc-link"
          >
            <span>排查指南</span>
            <VsIcon name="external" :size="11" />
          </a>
        </span>
      </div>
    </div>

    <div v-for="platform in platformAlerts" :key="platform" class="banner warn" role="status">
      <span class="banner-body">
        <VsIcon name="warning" :size="14" />
        <strong>{{ platforms[platform] }}</strong>
        <span>{{ summary?.platforms[platform].last_error || '平台采集异常' }}</span>
        <span v-if="summary?.platforms[platform].backoff_until" class="mono hint">
          下次尝试 {{ showDate(summary.platforms[platform].backoff_until) }}
        </span>
      </span>
      <a
        :href="platformAlertDocUrl(platform)"
        target="_blank"
        rel="noopener noreferrer"
        class="doc-link"
      >
        <span>{{ platform === 'douyin' ? 'Cookie 与防风控指南' : '查看排查指南' }}</span>
        <VsIcon name="external" :size="12" />
      </a>
    </div>

    <div v-if="error" class="banner error" role="alert">
      <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
      <div class="row-inline">
        <a :href="DOCS_FAQ" target="_blank" rel="noopener noreferrer" class="doc-link">
          <span>排查指南</span>
          <VsIcon name="external" :size="12" />
        </a>
        <button type="button" class="btn sm" @click="loadOverview">重试</button>
      </div>
    </div>

    <!-- Live Now Section -->
    <section v-if="loading || liveStreamers.length" class="stack sm">
      <div class="row-between">
        <div class="section-head">
          <span class="plat-dot live" />
          <span>正在直播</span>
          <span class="section-count">{{ liveStreamers.length }}</span>
        </div>
      </div>

      <div v-if="loading" class="empty-state">正在加载直播状态…</div>
      <div v-else class="stream-grid">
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
    </section>

    <!-- Gantt overview of opening records -->
    <section class="panel gantt-panel">
      <div class="panel-header">
        <h2><VsIcon name="history" :size="14" />开播记录</h2>
        <div class="row-inline">
          <select v-model="sessionPlatform" aria-label="筛选平台" @change="sessionStreamer = ''; sessionGroup = ''">
            <option value="">全部平台</option>
            <option v-for="(label, key) in platforms" :key="key" :value="key">{{ label }}</option>
          </select>
          <select v-model="sessionGroup" aria-label="筛选分组" @change="sessionStreamer = ''">
            <option value="">全部分组</option>
            <option v-for="group in groups" :key="group" :value="group">{{ group }}</option>
          </select>
          <select v-model="sessionStreamer" aria-label="筛选主播">
            <option value="">全部主播</option>
            <option
              v-for="item in filteredStreamers"
              :key="item.id"
              :value="item.id"
            >
              {{ item.alias || item.nickname || item.room_id }}
            </option>
          </select>
          <div class="segmented" aria-label="时间轴密度">
            <button type="button" :class="{ active: density === '1d' }" @click="setDensity('1d')">1天</button>
            <button type="button" :class="{ active: density === '3d' }" @click="setDensity('3d')">3天</button>
            <button type="button" :class="{ active: density === '7d' }" @click="setDensity('7d')">7天</button>
          </div>
          <button type="button" class="btn sm" @click="jumpToday">
            <VsIcon name="monitor" :size="12" /> <span>回到现在</span>
          </button>
          <button type="button" class="btn sm" :disabled="sessionsLoading" @click="refreshSessions">
            <VsIcon name="refresh" :size="12" />
            <span>刷新</span>
          </button>
        </div>
      </div>

      <div v-if="sessionsLoading" class="empty-state">
        <VsIcon name="refresh" :size="20" />
        <p>正在加载开播记录…</p>
      </div>

      <div v-else class="gantt-wrap">
        <div
          ref="ganttBody"
          class="gantt-scroll"
          :class="{ 'is-dragging': ganttDragging }"
          @wheel="onWheel"
          @mousedown="onGanttMouseDown"
          @mousemove="onGanttMouseMove"
          @mouseup="onGanttMouseUp"
          @mouseleave="onGanttMouseUp"
          @scroll="onGanttScroll"
        >
          <div class="gantt-surface" :style="{ '--timeline-width': `${timelineWidth}px` }">
            <div class="gantt-lane-header">
              <div class="lane-label sticky-label">主播</div>
              <div class="time-axis">
                <div v-if="nowOffset !== null" class="now-line header-now-line" :style="{ left: `${nowOffset}px` }" />
                <div v-for="tick in timeTicks" :key="tick.at" class="time-tick timeline-line" :class="{ midnight: tick.midnight }" :data-at="tick.at" :style="{ left: `${tick.offset}px` }">
                  <span>{{ tick.date }}</span>
                  <span class="mono">{{ tick.time }}</span>
                </div>
              </div>
            </div>
            <div class="gantt-body">
              <div class="gantt-track" :style="{ width: `${timelineWidth}px` }" aria-hidden="true">
                <div v-for="tick in timeTicks" :key="tick.at" class="timeline-line" :class="{ midnight: tick.midnight }" :data-at="tick.at" :style="{ left: `${tick.offset}px` }" />
                <div v-if="nowOffset !== null" class="now-line" :style="{ left: `${nowOffset}px` }" />
              </div>
              <div v-for="lane in ganttLanes" :key="lane.streamerId" class="gantt-lane">
                <div class="lane-row">
                  <div class="lane-label sticky-label">
                    <PlatformBadge :platform="lane.platform" size="sm" />
                    <span class="lane-name">{{ lane.streamerName }}</span>
                  </div>
                  <div class="lane-track" :style="{ width: `${timelineWidth}px` }">
                  <div
                    v-for="session in lane.sessions"
                    :key="session.id"
                    class="gantt-block"
                    :class="{ 'live-block': !session.ended_at }"
                    :style="sessionStyle(session)"
                    @click="openDetail(session, $event)"
                  >
                    <span class="block-time">{{ formatHourMinute(parseIso(session.started_at) || new Date()) }}</span>
                    <span class="block-title">{{ session.title || '—' }}</span>
                    <span v-if="!session.ended_at" class="block-live">直播中</span>
                  </div>
                </div>
                  </div>
                <div class="lane-divider" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="ganttLanes.length === 0 && !sessionsLoading" class="table-empty">暂无符合条件的开播记录</div>
    </section>

    <StreamerModal
      v-if="showModal"
      :streamer="editing"
      :channels="[]"
      @close="showModal = false"
      @saved="showModal = false; loadOverview(); loadSessions()"
    />
  </section>
</template>

<style scoped>
.gantt-panel { overflow: hidden; min-width: 0; max-width: 100%; }
.gantt-wrap {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 520px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  overflow: hidden;
}
.gantt-scroll {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  cursor: grab;
}
.gantt-scroll.is-dragging { cursor: grabbing; user-select: none; }
.gantt-surface {
  position: relative;
  width: max(100%, calc(var(--timeline-width) + 220px));
  min-width: max(100%, calc(var(--timeline-width) + 220px));
}
.gantt-lane-header {
  display: flex;
  width: calc(var(--timeline-width) + 220px);
  height: 54px;
  background: var(--surface);
  border-bottom: 1px solid var(--border-subtle);
}
.lane-label {
  position: sticky;
  left: 0;
  width: 220px;
  min-width: 220px;
  background: var(--surface);
  z-index: 5;
  border-right: 1px solid var(--border-subtle);
  padding: 10px 14px;
  font-weight: 600;
  color: var(--text-strong);
  font-size: 13px;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 8px;
}
.lane-label.sticky-label { background: var(--surface); }
.time-axis {
  position: relative;
  width: var(--timeline-width);
  min-width: var(--timeline-width);
  border-bottom: 1px solid var(--border-subtle);
  background: var(--surface-subtle);
}
.timeline-line {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px solid var(--border-subtle);
  pointer-events: none;
}
.timeline-line.midnight { border-left-width: 2px; border-left-color: var(--border-strong); }
.time-tick {
  width: max-content;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
  align-items: flex-start;
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}
.gantt-body {
  position: relative;
  width: calc(var(--timeline-width) + 220px);
  min-height: 48px;
}
.gantt-track {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 220px;
  pointer-events: none;
  z-index: 1;
}
.now-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--live);
  box-shadow: 0 0 0 3px var(--live-soft);
  z-index: 3;
  pointer-events: none;
}
.header-now-line { top: 0; bottom: -2px; }
.time-tick { z-index: 4; }
.gantt-lane {
  position: relative;
  display: flex;
  width: calc(var(--timeline-width) + 220px);
  height: 48px;
  border-bottom: 1px solid var(--border-subtle);
}
.lane-row {
  display: flex;
  width: calc(var(--timeline-width) + 220px);
  flex-shrink: 0;
}
.lane-track {
  position: relative;
  height: 100%;
}
.gantt-block {
  position: absolute;
  top: 50%;
  min-width: 12px;
  height: 26px;
  transform: translateY(-50%);
  border-radius: 8px;
  padding: 3px 8px;
  font-size: 11.5px;
  color: #fff;
  overflow: hidden;
  border: 1px solid rgba(255,255,255,0.5);
  cursor: pointer;
  z-index: 2;
}
.gantt-block:hover { opacity: 0.95; }
.gantt-block.live-block { animation: pulse 2s infinite; }
.block-time {
  font-family: var(--font-mono);
  font-size: 10.5px;
  opacity: 0.9;
}
.block-title { font-weight: 600; overflow-wrap: anywhere; line-height: 1.4; }
.block-live { display: inline-block; margin-top: 4px; font-size: 10px; font-weight: 700; }
.lane-divider { flex-shrink: 0; width: 1px; background: var(--border-subtle); }

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.65; }
}
</style>
