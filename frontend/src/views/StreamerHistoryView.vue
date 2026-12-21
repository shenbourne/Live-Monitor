<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, messageFrom } from '../api/client'
import { formatDateOnly, parseIso } from '../utils/schedule'
import {
  buildHistoryHeatmap,
  dayProgressTrack,
  filterHistorySessions,
  formatApiDateTime,
  fetchHistorySessions,
  historyStats,
  sessionDurationSeconds,
  type HistoryRange,
} from '../utils/history'
import { showDate, showDuration, showTimeShort, type Platform, type Session, type Streamer } from '../types'
import PlatformBadge from '../components/PlatformBadge.vue'
import VsIcon from '../components/VsIcon.vue'

type RecordView = 'list' | 'calendar'

const route = useRoute()
const router = useRouter()
const id = computed(() => Number(route.params.id))
const streamer = ref<Streamer | null>(null)
const sessions = ref<Session[]>([])
const error = ref('')
const loading = ref(true)
const range = ref<HistoryRange>('all')
const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const heatmapLegend = [0.25, 0.5, 0.75, 1]
const recordView = ref<RecordView>('list')
const now = ref(Date.now())
const selectedMonth = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
const selectedDay = ref<string | null>(null)
const detailSession = ref<Session | null>(null)
let clock: number | undefined

const platformColor: Record<Platform, string> = {
  bilibili: '#e24989',
  douyin: '#fe6b00',
  douyu: '#13a9ce',
  huya: '#f7a600',
}

function sessionDuration(session: Session): number {
  return sessionDurationSeconds(session, now.value)
}

function isLive(session: Session): boolean {
  return !session.ended_at
}

const filteredSessions = computed(() => filterHistorySessions(sessions.value, range.value, now.value))
const stats = computed(() => historyStats(filteredSessions.value, now.value))
const heatmap = computed(() => buildHistoryHeatmap(filteredSessions.value, range.value, now.value))

const dateGroups = computed(() => {
  const groups = new Map<string, Session[]>()
  for (const session of filteredSessions.value) {
    const date = parseIso(session.started_at)
    if (!date) continue
    const key = formatDateOnly(date)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(session)
  }
  return [...groups.entries()].map(([date, rows]) => ({ date, sessions: rows }))
})

const calendarDays = computed(() => {
  const first = new Date(selectedMonth.value.getFullYear(), selectedMonth.value.getMonth(), 1)
  const monday = new Date(first)
  const offset = (monday.getDay() + 6) % 7
  monday.setDate(monday.getDate() - offset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    const key = formatDateOnly(date)
    const rows = filteredSessions.value.filter(session => {
      const started = parseIso(session.started_at)
      return started && formatDateOnly(started) === key
    })
    return { date, key, rows, inMonth: date.getMonth() === selectedMonth.value.getMonth() }
  })
})

const selectedDaySessions = computed(() =>
  selectedDay.value
    ? filteredSessions.value.filter(session => formatDateOnly(parseIso(session.started_at) || new Date(0)) === selectedDay.value)
    : [],
)

async function loadSessions(streamerId: number) {
  const sessionParams = new URLSearchParams({
    streamer_id: String(streamerId),
    start_at: '1970-01-01T00:00:00.000+00:00',
    end_at: formatApiDateTime(new Date()),
  })
  return fetchHistorySessions((limit, offset) => {
    sessionParams.set('limit', String(limit))
    sessionParams.set('offset', String(offset))
    return api<Session[]>(`/sessions?${sessionParams}`)
  })
}

async function load() {
  error.value = ''
  loading.value = true
  const [streamerResult, sessionsResult] = await Promise.allSettled([
    api<Streamer>(`/streamers/${id.value}`),
    loadSessions(id.value),
  ])
  if (streamerResult.status === 'fulfilled') {
    streamer.value = streamerResult.value
  } else {
    error.value = messageFrom(streamerResult.reason)
  }
  if (sessionsResult.status === 'fulfilled') {
    sessions.value = sessionsResult.value
  } else if (!error.value) {
    error.value = messageFrom(sessionsResult.reason)
  }
  loading.value = false
}

function compactDuration(seconds: number): string {
  return showDuration(Math.max(0, Math.floor(seconds)))
}

function dateLabel(value: string): string {
  const date = parseIso(value.includes('T') ? value : `${value}T00:00:00`)
  return date ? `${date.getMonth() + 1}月${date.getDate()}日` : '—'
}

function endLabel(session: Session): string {
  return session.ended_at ? showTimeShort(session.ended_at) : '现在'
}

const sessionRecords = computed(() => filteredSessions.value.map(session => ({
  session,
  progress: dayProgressTrack(session, now.value),
})))

function openStreamerDetail(session: Session) {
  detailSession.value = session
}

function closeDetail() {
  detailSession.value = null
}

function goBack() {
  router.push('/rooms')
}

function checkStreamer() {
  if (!streamer.value) return
  void api(`/streamers/${streamer.value.id}/check`, 'POST').then(() => void load())
}

function openRoom() {
  if (streamer.value?.room_url) window.open(streamer.value.room_url, '_blank', 'noopener,noreferrer')
}

function changeMonth(amount: number) {
  const month = new Date(selectedMonth.value)
  month.setMonth(month.getMonth() + amount)
  selectedMonth.value = month
}

function selectDay(key: string) {
  selectedDay.value = selectedDay.value === key ? null : key
}

onMounted(() => {
  void load()
  clock = window.setInterval(() => { now.value = Date.now() }, 1000)
})

onUnmounted(() => {
  if (clock !== undefined) window.clearInterval(clock)
})
</script>

<template>
  <section class="stack">
    <div class="view-header">
      <div class="breadcrumb">
        <button type="button" class="btn sm ghost" @click="goBack">
          <span aria-hidden="true">←</span>
          <span>返回直播间</span>
        </button>
        <h1 class="view-title">{{ streamer?.alias || streamer?.nickname || streamer?.room_id }}</h1>
        <span class="section-count">{{ sessions.length }} 场记录</span>
      </div>
      <button type="button" class="btn sm" :disabled="loading" @click="checkStreamer">
        <VsIcon name="refresh" :size="12" />
        <span>立即检测</span>
      </button>
    </div>

    <div v-if="error" class="banner error" role="alert">
      <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
    </div>

    <div v-if="loading && !streamer" class="empty-state">
      <VsIcon name="refresh" :size="20" />
      <p>正在加载主播信息…</p>
    </div>

    <div v-else-if="streamer" class="streamer-history-wrap">
      <section class="streamer-head">
        <div class="streamer-avatar">
          <img v-if="streamer.avatar_url || streamer.cover_url" :src="streamer.avatar_url || streamer.cover_url || ''" :alt="streamer.nickname || ''" loading="lazy" referrerpolicy="no-referrer" />
          <span v-else class="avatar-fallback mono">{{ (streamer.alias || streamer.nickname || streamer.room_id).slice(0, 2).toUpperCase() }}</span>
        </div>
        <div class="streamer-meta">
          <div class="row-inline"><PlatformBadge :platform="streamer.platform" /><span v-if="streamer.group_name" class="tag">{{ streamer.group_name }}</span></div>
          <h2>{{ streamer.alias || streamer.nickname || streamer.room_id }}</h2>
          <p class="hint">#{{ streamer.room_id }}</p>
        </div>
        <div class="streamer-status">
          <span class="status-dot" :class="{ live: streamer.live_status === 'live', warn: streamer.live_status === 'offline' }" />
          <span class="status-text">{{ streamer.live_status === 'live' ? '直播中' : streamer.live_status === 'offline' ? '未开播' : '待检测' }}</span>
          <span v-if="streamer.live_status === 'live' && streamer.live_started_at" class="status-sub mono">已播 {{ compactDuration(Math.max(0, (now - Date.parse(streamer.live_started_at)) / 1000)) }}</span>
          <button type="button" class="btn primary sm" :disabled="!streamer.room_url" @click="openRoom">
            <VsIcon name="external" :size="12" />
            <span>打开直播间</span>
          </button>
        </div>
      </section>

      <section class="history-controls panel">
        <div class="range-switch" role="tablist" aria-label="时间范围">
          <button v-for="item in [{ key: '7d', label: '近7天' }, { key: '30d', label: '近30天' }, { key: 'all', label: '全部' }]" :key="item.key" type="button" role="tab" :aria-selected="range === item.key" :class="{ active: range === item.key }" @click="range = item.key as HistoryRange">{{ item.label }}</button>
        </div>
        <div class="stats-strip">
          <div><span class="stats-label">场次</span><strong>{{ stats.count }}</strong></div>
          <i aria-hidden="true" />
          <div><span class="stats-label">总时长</span><strong>{{ compactDuration(stats.totalSeconds) }}</strong></div>
          <i aria-hidden="true" />
          <div><span class="stats-label">场均</span><strong>{{ compactDuration(stats.averageSeconds) }}</strong></div>
          <i aria-hidden="true" />
          <div><span class="stats-label">最长</span><strong>{{ stats.longest ? compactDuration(stats.longestSeconds) : '—' }}</strong><small v-if="stats.longest">{{ dateLabel(stats.longest.started_at) }}</small></div>
        </div>
      </section>

      <section class="panel heatmap-panel">
        <div class="panel-header"><h2>开播规律</h2></div>
        <div class="heatmap-layout">
          <div class="heatmap-weekdays">
            <span aria-hidden="true" />
            <span v-for="day in weekdays" :key="day">{{ day }}</span>
          </div>
          <div class="heatmap" tabindex="0" role="region" aria-label="开播日历热力图">
            <div v-for="week in heatmap" :key="week.key" class="heatmap-week">
              <span class="heatmap-month">{{ week.month }}</span>
              <span v-for="(cell, weekday) in week.cells" :key="weekday" class="heatmap-cell"
                :class="{ 'is-active': cell?.value, 'is-padding': !cell }" :style="{ opacity: cell?.opacity }"
                :data-date="cell?.date" :data-value="cell?.value.toFixed(4)"
                :title="cell ? `${cell.date} · 活跃度 ${cell.value.toFixed(2)}` : undefined" />
            </div>
          </div>
        </div>
        <div class="heatmap-legend" aria-label="开播活跃度由少到多">
          <span>少</span>
          <span class="heatmap-cell" />
          <span v-for="opacity in heatmapLegend" :key="opacity" class="heatmap-cell is-active" :style="{ opacity }" />
          <span>多</span>
        </div>
      </section>

      <section class="panel records-panel">
        <div class="panel-header">
          <h2>直播记录</h2>
          <div class="range-switch compact" role="tablist" aria-label="记录视图">
            <button type="button" role="tab" :class="{ active: recordView === 'list' }" @click="recordView = 'list'">列表</button>
            <button type="button" role="tab" :class="{ active: recordView === 'calendar' }" @click="recordView = 'calendar'">日历</button>
          </div>
        </div>
        <div v-if="recordView === 'list'" class="panel-body">
          <div v-if="filteredSessions.length === 0" class="table-empty">暂无开播记录</div>
          <div v-else class="session-list">
            <article v-for="{ session, progress } in sessionRecords" :key="session.id" class="session-row" :class="{ 'is-live': isLive(session) }" @click="openStreamerDetail(session)">
              <div class="session-date mono">{{ dateLabel(session.started_at) }}</div>
              <div class="session-time mono">{{ showTimeShort(session.started_at) }} – {{ endLabel(session) }}</div>
              <div class="session-duration mono">{{ compactDuration(sessionDuration(session)) }}</div>
              <div class="session-info"><strong>{{ session.title || '—' }}</strong><span v-if="isLive(session)" class="tag live">直播中</span></div>
              <div class="day-progress" role="img" :aria-label="progress.label" :title="progress.label">
                <span v-for="segment in progress.segments" :key="segment.left" class="day-progress-fill" :style="{ left: segment.left, width: segment.width, background: platformColor[session.platform] || 'var(--accent)' }" />
              </div>
            </article>
          </div>
        </div>
        <div v-else class="panel-body calendar-body">
          <div class="calendar-toolbar">
            <button type="button" class="btn sm" aria-label="上个月" @click="changeMonth(-1)">←</button>
            <strong>{{ selectedMonth.getFullYear() }}年{{ selectedMonth.getMonth() + 1 }}月</strong>
            <button type="button" class="btn sm" aria-label="下个月" @click="changeMonth(1)">→</button>
          </div>
          <div class="month-grid">
            <span v-for="day in ['周一', '周二', '周三', '周四', '周五', '周六', '周日']" :key="day" class="month-weekday">{{ day }}</span>
            <button v-for="day in calendarDays" :key="day.key" type="button" class="month-day" :class="{ 'in-month': day.inMonth, selected: selectedDay === day.key }" @click="selectDay(day.key)">
              <strong>{{ day.date.getDate() }}</strong>
              <span v-if="day.rows.length">{{ day.rows.length }} 场 · {{ compactDuration(day.rows.reduce((sum, session) => sum + sessionDuration(session), 0)) }}</span>
            </button>
          </div>
          <div v-if="selectedDay" class="day-detail">
            <h3>{{ selectedDay }}</h3>
            <div v-if="selectedDaySessions.length === 0" class="table-empty">当天无开播记录</div>
            <button v-for="session in selectedDaySessions" :key="session.id" type="button" class="day-detail-row" @click="openStreamerDetail(session)">
              <span class="mono">{{ showTimeShort(session.started_at) }} – {{ endLabel(session) }}</span><span>{{ session.title || '—' }}</span><span class="mono">{{ compactDuration(sessionDuration(session)) }}</span>
            </button>
          </div>
        </div>
      </section>

      <div v-if="detailSession" class="modal-backdrop" @click.self="closeDetail">
        <section class="detail-modal">
          <div class="modal-header"><h2>{{ detailSession.title || '直播记录' }}</h2><button type="button" class="btn sm" @click="closeDetail">关闭</button></div>
          <div class="modal-body">
            <div class="row-inline"><PlatformBadge :platform="detailSession.platform" /><span class="tag">{{ streamer.alias || streamer.nickname || streamer.room_id }}</span></div>
            <div class="field"><label class="field-label">开播时间</label><span class="mono">{{ showDate(detailSession.started_at) }}</span></div>
            <div class="field"><label class="field-label">下播时间</label><span class="mono">{{ detailSession.ended_at ? showDate(detailSession.ended_at) : '直播中' }}</span></div>
            <div class="field"><label class="field-label">持续时长</label><span class="mono">{{ compactDuration(sessionDuration(detailSession)) }}</span></div>
            <div class="field"><label class="field-label">直播标题</label><span>{{ detailSession.title || '—' }}</span></div>
          </div>
        </section>
      </div>
    </div>

    <div v-else class="empty-state">
      <VsIcon name="error" :size="20" />
      <p>无法加载主播信息</p>
    </div>
  </section>
</template>

<style scoped>
.streamer-history-wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.streamer-head { display: flex; align-items: center; gap: 16px; padding: 18px 20px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; }
.streamer-avatar { width: 72px; height: 72px; border-radius: 14px; background: var(--surface-subtle); overflow: hidden; display: grid; place-items: center; flex: none; }
.streamer-avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-fallback { color: var(--accent); background: var(--accent-soft); font-weight: 700; font-size: 20px; }
.streamer-meta { flex: 1; min-width: 0; }
.streamer-meta h2 { margin: 7px 0 2px; color: var(--text-strong); font-size: 18px; }
.streamer-meta p { margin: 0; font-size: 13px; }
.streamer-status { display: flex; align-items: flex-end; flex-direction: column; gap: 5px; flex: none; }
.status-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--text-muted); }
.status-dot.live { background: var(--live); box-shadow: 0 0 0 3px var(--live-soft); }
.status-dot.warn { background: var(--warn); }
.status-text { color: var(--text-strong); font-size: 13px; font-weight: 700; }
.status-sub { color: var(--text-muted); font-size: 12px; }
.history-controls { display: grid; gap: 16px; padding: 16px 18px; }
.range-switch { display: inline-flex; justify-self: start; gap: 4px; width: fit-content; padding: 4px; border-radius: 999px; background: var(--surface-subtle); }
.range-switch button { border: 0; border-radius: 999px; padding: 7px 16px; background: transparent; color: var(--text-muted); cursor: pointer; font: inherit; font-size: 13px; }
.range-switch button.active { background: var(--surface); color: var(--accent); box-shadow: 0 1px 4px rgba(0, 0, 0, .08); font-weight: 700; }
.range-switch.compact button { padding: 5px 12px; font-size: 12px; }
.stats-strip { display: flex; justify-content: center; align-items: center; gap: 18px; }
.stats-strip > div { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.stats-strip strong { color: var(--text-strong); font-size: 18px; white-space: nowrap; }
.stats-strip small { color: var(--text-muted); font-size: 11px; }
.stats-label { color: var(--text-muted); font-size: 12px; }
.stats-strip i { width: 1px; height: 26px; background: var(--border); }
.heatmap-panel, .records-panel { overflow: hidden; }
.heatmap-layout { display: grid; grid-template-columns: max-content minmax(0, 1fr); align-items: start; column-gap: 12px; padding: 12px 18px 8px; }
.heatmap { display: flex; align-items: start; gap: 4px; min-width: 0; overflow-x: auto; }
.heatmap:focus-visible { outline-offset: -2px; }
.heatmap-weekdays, .heatmap-week { display: grid; grid-template-rows: 18px repeat(7, 22px); align-items: center; gap: 4px; color: var(--text-muted); font-size: 11px; }
.heatmap-weekdays { align-self: start; white-space: nowrap; }
.heatmap-week { flex: 0 0 22px; grid-template-columns: 22px; }
.heatmap-month { white-space: nowrap; }
.heatmap-cell { display: block; width: 22px; height: 22px; border-radius: 4px; background: var(--accent); opacity: .18; }
.heatmap-cell.is-active { opacity: 1; }
.heatmap-cell.is-padding { visibility: hidden; }
.heatmap-legend { display: flex; justify-content: flex-end; align-items: center; gap: 4px; padding: 0 18px 14px; color: var(--text-muted); font-size: 11px; }
.heatmap-legend .heatmap-cell { width: 12px; height: 12px; border-radius: 3px; }
.records-panel .panel-header { align-items: center; }
.session-list { display: grid; gap: 8px; }
.session-row { display: grid; grid-template-columns: 88px 130px 92px minmax(120px, 1fr) minmax(120px, 22%); align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); cursor: pointer; }
.session-row:hover { border-color: var(--accent-border); background: var(--surface-subtle); }
.session-row.is-live { border-color: var(--live); background: var(--live-soft); }
.session-date, .session-time, .session-duration { color: var(--text-muted); font-size: 12px; white-space: nowrap; }
.session-info { display: flex; align-items: center; gap: 8px; min-width: 0; }
.session-info strong { overflow: hidden; color: var(--text-strong); text-overflow: ellipsis; white-space: nowrap; }
.day-progress { position: relative; height: 6px; overflow: hidden; border-radius: 99px; background: var(--surface-subtle); }
.day-progress::before { position: absolute; inset: 0; background: repeating-linear-gradient(90deg, transparent 0, transparent calc(4.166% - 1px), var(--border) calc(4.166% - 1px), var(--border) 4.166%); content: ''; }
.day-progress-fill { position: absolute; top: 0; bottom: 0; border-radius: inherit; }
.calendar-body { display: grid; gap: 14px; }
.calendar-toolbar { display: flex; align-items: center; justify-content: center; gap: 16px; }
.month-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 1px; overflow: hidden; border: 1px solid var(--border); border-radius: 10px; background: var(--border); }
.month-weekday { padding: 8px; background: var(--surface-subtle); color: var(--text-muted); font-size: 12px; text-align: center; }
.month-day { min-height: 76px; padding: 8px; border: 0; background: var(--surface); color: var(--text-muted); cursor: pointer; text-align: left; }
.month-day.in-month { color: var(--text-strong); }
.month-day.selected { outline: 2px solid var(--accent); outline-offset: -2px; }
.month-day span { display: block; margin-top: 8px; color: var(--text-muted); font-size: 11px; }
.day-detail { display: grid; gap: 6px; padding: 14px; border: 1px solid var(--border); border-radius: 10px; }
.day-detail h3 { margin: 0 0 4px; color: var(--text-strong); font-size: 14px; }
.day-detail-row { display: grid; grid-template-columns: 150px 1fr 100px; gap: 12px; padding: 8px 0; border: 0; border-bottom: 1px solid var(--border-subtle); background: transparent; color: var(--text); cursor: pointer; text-align: left; }
.modal-backdrop { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; padding: 20px; background: rgba(15, 23, 42, .38); }
.detail-modal { width: min(520px, 100%); overflow: hidden; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: 0 24px 70px rgba(15, 23, 42, .24); }
.modal-header, .modal-body { padding: 16px 18px; }
.modal-header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border); }
.modal-header h2 { margin: 0; color: var(--text-strong); font-size: 16px; }
.modal-body { display: grid; gap: 14px; }
.field { display: grid; gap: 4px; }
.field-label { color: var(--text-muted); font-size: 12px; }
@media (max-width: 760px) {
  .streamer-head { align-items: flex-start; flex-wrap: wrap; }
  .streamer-meta { flex: 1 1 calc(100% - 88px); }
  .streamer-status { flex: 1 0 calc(100% - 88px); flex-direction: row; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-left: 88px; }
  .stats-strip { flex-wrap: wrap; gap: 10px 14px; }
  .stats-strip i { display: none; }
  .session-row { grid-template-columns: 1fr 1fr; }
  .session-info, .day-progress { grid-column: 1 / -1; }
}
</style>
