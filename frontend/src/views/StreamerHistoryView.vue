<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, messageFrom } from '../api/client'
import {
  platforms,
  platformShort,
  showDate,
  showDuration,
  showTimeShort,
  type Platform,
  type Session,
  type Streamer,
} from '../types'
import { workbench } from '../stores/workbench'
import {
  parseIso,
  formatDateOnly,
  formatHourMinute,
  dayStart,
  windowBounds,
  buildGanttLanes,
  calendarStats,
  monthDays,
  type DaySegment,
} from '../utils/schedule'
import PlatformBadge from '../components/PlatformBadge.vue'
import VsIcon from '../components/VsIcon.vue'

const route = useRoute()
const router = useRouter()
const id = computed(() => Number(route.params.id))

const streamer = ref<Streamer | null>(null)
const sessions = ref<Session[]>([])
const error = ref('')
const loading = ref(true)
const activeView = ref<'overview' | 'list' | 'three' | 'week' | 'month'>('overview')
const windowKind = ref<'24h' | '3d' | '7d'>('3d')
const now = ref(Date.now())
const selectedMonth = ref<Date>(dayStart(new Date()))
const selectedDay = ref<string | null>(null)
const detailSession = ref<Session | null>(null)
let clock: number | undefined

const platformOrder: Platform[] = ['bilibili', 'douyin', 'douyu', 'huya']

const platformColor: Record<Platform, string> = {
  bilibili: '#e24989',
  douyin: '#fe6b00',
  douyu: '#13a9ce',
  huya: '#f7a600',
}

const filteredSessions = computed(() =>
  sessions.value.slice().sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at)),
)

const bounds = computed(() => windowBounds(windowKind.value, new Date(now.value)))

const ganttLanes = computed(() =>
  buildGanttLanes(
    filteredSessions.value,
    streamer.value
      ? [{ id: streamer.value.id, nickname: streamer.value.nickname, alias: streamer.value.alias, room_id: streamer.value.room_id, platform: streamer.value.platform }]
      : [],
    bounds.value,
    new Date(now.value),
  ),
)

const stats = computed(() => calendarStats(filteredSessions.value))

const weekdayOrder = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

const weekdayStats = computed(() => {
  const counts = new Array(7).fill(0)
  const durations = new Array(7).fill(0)
  for (const session of filteredSessions.value) {
    const date = parseIso(session.started_at)
    if (!date) continue
    const idx = (date.getDay() + 6) % 7
    counts[idx] += 1
    durations[idx] += session.duration_seconds ?? 0
  }
  return { counts, durations, labels: weekdayOrder }
})

const hourStats = computed(() => {
  const counts = new Array(24).fill(0)
  for (const session of filteredSessions.value) {
    const date = parseIso(session.started_at)
    if (date) counts[date.getHours()] += 1
  }
  return counts
})

const daySessions = computed(() => {
  if (!selectedDay.value) return []
  const target = new Date(selectedDay.value)
  return filteredSessions.value.filter(session => {
    const date = parseIso(session.started_at)
    return date && isSameDay(date, target)
  })
})

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

async function load() {
  try {
    error.value = ''
    loading.value = true
    const [streamerResp, sessionsResp] = await Promise.all([
      api<Streamer>(`/streamers/${id.value}`),
      api<Session[]>(`/sessions?streamer_id=${id.value}&limit=2000`),
    ])
    streamer.value = streamerResp
    sessions.value = sessionsResp
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    loading.value = false
  }
}

function openStreamerDetail(session: Session, event: MouseEvent) {
  event.stopPropagation()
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
  if (!streamer.value?.room_url) return
  window.open(streamer.value.room_url, '_blank')
}

function prevMonth() {
  const next = new Date(selectedMonth.value)
  next.setMonth(next.getMonth() - 1)
  selectedMonth.value = dayStart(next)
}

function nextMonth() {
  const next = new Date(selectedMonth.value)
  next.setMonth(next.getMonth() + 1)
  selectedMonth.value = dayStart(next)
}

function today() {
  selectedMonth.value = dayStart(new Date())
}

function prevWindow() {
  const d = new Date(now.value)
  d.setDate(d.getDate() - (windowKind.value === '3d' ? 3 : windowKind.value === '7d' ? 7 : 1))
  now.value = d.getTime()
}

function nextWindow() {
  const d = new Date(now.value)
  d.setDate(d.getDate() + (windowKind.value === '3d' ? 3 : windowKind.value === '7d' ? 7 : 1))
  now.value = d.getTime()
}

function jumpToday() {
  now.value = Date.now()
}

function windowTitle(): string {
  const start = dayStart(new Date(now.value))
  const end = new Date(start)
  end.setDate(end.getDate() + (windowKind.value === '3d' ? 3 : windowKind.value === '7d' ? 7 : 1) - 1)
  const fmt = (d: Date) => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
  return windowKind.value === '24h' ? fmt(start) : `${fmt(start)} – ${fmt(end)}`
}

function dateGroupKey(session: Session): string {
  const date = parseIso(session.started_at)
  return date ? formatDateOnly(date) : ''
}

const dateGroups = computed(() => {
  const map = new Map<string, Session[]>()
  for (const session of filteredSessions.value) {
    const key = dateGroupKey(session)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(session)
  }
  return [...map.entries()].map(([date, sessions]) => ({ date, sessions })).sort((a, b) => b.date.localeCompare(a.date))
})

function scheduleDays(): { date: string; weekday: string; segments: DaySegment[]; liveSegment: DaySegment | null }[] {
  const start = dayStart(new Date(now.value))
  const span = windowKind.value === '24h' ? 1 : windowKind.value === '3d' ? 3 : 7
  const days: { date: string; weekday: string; segments: DaySegment[]; liveSegment: DaySegment | null }[] = []
  const labels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  for (let i = 0; i < span; i += 1) {
    const day = new Date(start)
    day.setDate(day.getDate() + i)
    const date = formatDateOnly(day)
    const lane = ganttLanes.value[0]
    const segments = (lane?.segments ?? []).filter(seg => seg.date === date)
    const liveSegment = lane?.liveSegment && lane.liveSegment.date === date ? lane.liveSegment : null
    days.push({ date, weekday: labels[day.getDay()], segments, liveSegment })
  }
  return days
}

function blockStyle(segment: DaySegment): Record<string, string> {
  const start = parseIso(segment.session.started_at)
  if (!start) return {}
  const dayStartTime = dayStart(start)
  const topMinutes = durationMinutes(dayStartTime, start)
  const heightMinutes = segment.endMinute - segment.startMinute
  return { top: `${topMinutes * 30}px`, height: `${Math.max(heightMinutes * 30, 24)}px`, background: platformColor[segment.session.platform as Platform] || '#64748b' }
}

function durationMinutes(start: Date, end: Date): number {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000))
}

function dayStats(day: Date): { platform: Platform; count: number }[] {
  const target = formatDateOnly(day)
  const map = new Map<Platform, number>()
  for (const session of filteredSessions.value) {
    const date = parseIso(session.started_at)
    if (date && formatDateOnly(date) === target) {
      map.set(session.platform as Platform, (map.get(session.platform as Platform) ?? 0) + 1)
    }
  }
  return [...map.entries()].map(([platform, count]) => ({ platform, count }))
}

function daySummary(day: Date): { count: number; durationSeconds: number; platforms: { platform: Platform; count: number }[] } {
  const items = dayStats(day)
  const target = formatDateOnly(day)
  const dayItems = filteredSessions.value.filter(session => {
    const date = parseIso(session.started_at)
    return date && formatDateOnly(date) === target
  })
  return {
    count: dayItems.length,
    durationSeconds: dayItems.reduce((sum, session) => sum + (session.duration_seconds ?? 0), 0),
    platforms: items,
  }
}

function compactDayDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) return `${hours}h${minutes ? `${minutes}m` : ''}`
  return minutes ? `${minutes}m` : '0m'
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
      <div class="row-inline">
        <button type="button" class="btn sm" :disabled="loading" @click="checkStreamer">
          <VsIcon name="refresh" :size="12" />
          <span>立即检测</span>
        </button>
        <a :href="streamer?.room_url" class="btn sm" target="_blank" rel="noopener noreferrer" :disabled="!streamer?.room_url">
          <VsIcon name="external" :size="12" />
          <span>打开直播间</span>
        </a>
      </div>
    </div>

    <div v-if="error" class="banner error" role="alert">
      <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
    </div>

    <div v-if="!streamer" class="empty-state">
      <VsIcon name="refresh" :size="20" />
      <p>正在加载主播信息…</p>
    </div>

    <div v-else-if="streamer" class="streamer-history-wrap">
      <div class="streamer-head">
        <div class="streamer-avatar">
          <img v-if="streamer.cover_url || streamer.avatar_url" :src="(streamer.cover_url || streamer.avatar_url) || ''" :alt="streamer.nickname || ''" loading="lazy" referrerpolicy="no-referrer" />
          <span v-else class="avatar-fallback mono">{{ (streamer.alias || streamer.nickname || streamer.room_id).slice(0, 2).toUpperCase() }}</span>
        </div>
        <div class="streamer-meta">
          <div class="row-inline">
            <PlatformBadge :platform="streamer.platform" />
            <span v-if="streamer.group_name" class="tag">{{ streamer.group_name }}</span>
          </div>
          <h2>{{ streamer.alias || streamer.nickname || streamer.room_id }}</h2>
          <p class="hint">#{{ streamer.room_id }} · {{ streamer.live_status === 'live' ? '直播中' : streamer.live_status === 'offline' ? '未开播' : '待检测' }}</p>
        </div>
        <div class="streamer-status">
          <span class="status-dot" :class="{ live: streamer.live_status === 'live', warn: streamer.live_status === 'offline' }" />
          <span class="status-text">{{ streamer.live_status === 'live' ? '直播中' : streamer.live_status === 'offline' ? '未开播' : '待检测' }}</span>
           <span v-if="streamer.live_status === 'live' && streamer.live_started_at" class="status-sub mono">已开播 {{ showDuration(Math.max(0, Math.floor((now - Date.parse(streamer.live_started_at)) / 1000))) }}</span>
        </div>
      </div>

      <div class="segmented" role="tablist">
        <button type="button" role="tab" :class="{ active: activeView === 'overview' }" @click="activeView = 'overview'">
          <VsIcon name="history" :size="13" /> <span>概览</span>
        </button>
        <button type="button" role="tab" :class="{ active: activeView === 'list' }" @click="activeView = 'list'">
          <VsIcon name="list" :size="13" /> <span>列表</span>
        </button>
        <button type="button" role="tab" :class="{ active: activeView === 'three' }" @click="windowKind = '3d'; activeView = 'three'">
          <VsIcon name="monitor" :size="13" /> <span>三日</span>
        </button>
        <button type="button" role="tab" :class="{ active: activeView === 'week' }" @click="windowKind = '7d'; activeView = 'week'">
          <VsIcon name="monitor" :size="13" /> <span>周</span>
        </button>
        <button type="button" role="tab" :class="{ active: activeView === 'month' }" @click="activeView = 'month'">
          <VsIcon name="calendar" :size="13" /> <span>月</span>
        </button>
      </div>

      <section v-if="activeView === 'overview'" class="panel">
        <div class="panel-header">
          <h2>开播概览</h2>
          <div class="row-inline"><button type="button" class="btn sm" @click="today">今天</button></div>
        </div>
        <div class="panel-body">
          <div class="metrics-grid">
            <div class="metric-card">
              <div class="metric-top"><span class="metric-caption">总开播场次</span><span class="metric-icon" aria-hidden="true"><VsIcon name="broadcast" :size="15" /></span></div>
              <strong class="metric-value">{{ stats.total }}</strong><span class="metric-foot">累计开播记录</span>
            </div>
            <div class="metric-card">
              <div class="metric-top"><span class="metric-caption">累计直播时长</span><span class="metric-icon accent" aria-hidden="true"><VsIcon name="monitor" :size="15" /></span></div>
              <strong class="metric-value">{{ Math.floor(stats.totalSeconds / 3600) }} 小时 {{ Math.floor((stats.totalSeconds % 3600) / 60) }} 分钟</strong><span class="metric-foot">合计直播时长</span>
            </div>
            <div class="metric-card">
              <div class="metric-top"><span class="metric-caption">平均每场时长</span><span class="metric-icon accent" aria-hidden="true"><VsIcon name="history" :size="15" /></span></div>
              <strong class="metric-value">{{ showDuration(stats.averageSeconds) }}</strong><span class="metric-foot">场均直播时长</span>
            </div>
            <div class="metric-card">
              <div class="metric-top"><span class="metric-caption">最长单场时长</span><span class="metric-icon warn" aria-hidden="true"><VsIcon name="warning" :size="15" /></span></div>
              <strong class="metric-value">{{ stats.longest ? showDuration(stats.longest.duration_seconds ?? 0) : '—' }}</strong><span class="metric-foot">最长一次直播</span>
            </div>
          </div>
          <div class="row-between" style="margin-top: 20px">
            <div>
              <h3 class="hint" style="margin-bottom: 10px">常开播时段（0–23h）</h3>
              <div class="hour-dist">
                <div v-for="(count, hour) in hourStats" :key="hour" class="hour-bar">
                  <div class="hour-bar-fill" :style="{ height: hourStats.length ? (count / Math.max(1, Math.max(...hourStats)) * 100) + '%' : '0%' }" />
                  <span class="hour-label mono">{{ hour }}</span>
                </div>
              </div>
            </div>
            <div>
              <h3 class="hint" style="margin-bottom: 10px">星期分布（周一–周日）</h3>
              <div class="weekday-dist">
                <div v-for="(count, idx) in weekdayStats.counts" :key="idx" class="weekday-bar">
                  <div class="weekday-bar-fill" :style="{ height: weekdayStats.counts.length ? (count / Math.max(1, Math.max(...weekdayStats.counts)) * 100) + '%' : '0%' }" />
                  <span class="weekday-label">{{ weekdayStats.labels[idx] }}</span>
                  <span class="weekday-value mono">{{ count }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section v-if="activeView === 'list'" class="panel">
        <div class="panel-header"><h2>开播列表</h2></div>
        <div class="panel-body">
          <div v-if="filteredSessions.length === 0" class="table-empty">暂无开播记录</div>
          <div v-else>
            <div v-for="group in dateGroups" :key="group.date" class="session-date-group">
              <h3 class="hint">{{ group.date }}</h3>
              <div class="session-list">
                <div v-for="session in group.sessions" :key="session.id" class="session-row" @click="openStreamerDetail(session, $event)">
                  <div class="session-time mono">
                    <span>{{ showTimeShort(session.started_at) }}</span>
                    <span v-if="session.ended_at">– {{ showTimeShort(session.ended_at) }}</span>
                    <span v-else class="tag live" style="font-size: 11px">直播中</span>
                  </div>
                  <div class="session-info">
                    <strong>{{ session.title || '—' }}</strong>
                    <span class="session-duration mono hint">{{ session.duration_seconds === null ? '—' : showDuration(session.duration_seconds) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section v-if="activeView === 'three' || activeView === 'week'" class="panel schedule-panel">
        <div class="panel-header">
          <h2>{{ activeView === 'three' ? '三日日程' : '周日程' }}</h2>
          <div class="row-inline">
            <button type="button" class="btn sm" aria-label="上一周期" @click="prevWindow"><span aria-hidden="true">←</span></button>
            <button type="button" class="btn sm active" @click="jumpToday">今天</button>
            <button type="button" class="btn sm" @click="nextWindow"><VsIcon name="chevron-right" :size="12" /></button>
            <span class="mono hint">{{ windowTitle() }}</span>
            <div class="segmented">
              <button type="button" :class="{ active: windowKind === '3d' }" @click="windowKind = '3d'; activeView = 'three'">三日</button>
              <button type="button" :class="{ active: windowKind === '7d' }" @click="windowKind = '7d'; activeView = 'week'">周</button>
            </div>
          </div>
        </div>
        <div class="panel-body">
          <div class="schedule-grid">
            <div class="time-axis">
              <div v-for="h in 25" :key="h" class="time-tick">{{ String(h % 24).padStart(2, '0') }}:00</div>
            </div>
            <div class="days-axis">
              <div v-for="day in scheduleDays()" :key="day.date" class="day-column">
                <div class="day-header">
                  <strong>{{ day.date }}</strong>
                  <span class="day-week hint">{{ day.weekday }}</span>
                </div>
                <div class="day-body">
                  <div v-for="segment in day.segments" :key="segment.session.id + '-' + segment.date" class="session-block" :style="blockStyle(segment)" @click="openStreamerDetail(segment.session, $event)">
                    <span class="block-time">{{ formatHourMinute(parseIso(segment.session.started_at) || new Date()) }}</span>
                    <span class="block-title">{{ segment.session.title || '—' }}</span>
                  </div>
                  <div v-if="day.liveSegment" class="session-block live-block" @click="openStreamerDetail(day.liveSegment.session, $event)">
                    <span class="block-time">{{ formatHourMinute(parseIso(day.liveSegment.session.started_at) || new Date()) }}</span>
                    <span class="block-title">{{ day.liveSegment.session.title || '—' }}</span>
                    <span class="block-live">直播中</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section v-if="activeView === 'month'" class="panel">
        <div class="panel-header">
          <h2>月历</h2>
          <div class="row-inline">
            <button type="button" class="btn sm" aria-label="上一个月" @click="prevMonth"><span aria-hidden="true">←</span></button>
            <button type="button" class="btn sm active" @click="today">今天</button>
            <button type="button" class="btn sm" @click="nextMonth"><VsIcon name="chevron-right" :size="12" /></button>
            <span class="mono hint">{{ selectedMonth.getFullYear() }}年{{ selectedMonth.getMonth() + 1 }}月</span>
          </div>
        </div>
        <div class="panel-body">
          <div class="month-grid">
            <div class="month-weekday" v-for="label in ['周一','周二','周三','周四','周五','周六','周日']" :key="label">{{ label }}</div>
            <div
              v-for="day in monthDays(selectedMonth.getFullYear(), selectedMonth.getMonth())"
              :key="formatDateOnly(day)"
              class="month-day"
              :class="{ today: isSameDay(day, new Date()), selected: selectedDay === formatDateOnly(day), 'in-month': day.getMonth() === selectedMonth.getMonth() }"
              @click="selectedDay = formatDateOnly(day)"
            >
              <div class="month-day-num">{{ day.getDate() }}</div>
              <div v-if="daySummary(day).count" class="month-day-count">
                <span class="month-summary">{{ daySummary(day).count }} 场 · {{ compactDayDuration(daySummary(day).durationSeconds) }}</span>
                <span class="month-bars" aria-hidden="true">
                  <span
                    v-for="item in daySummary(day).platforms.slice(0, 4)"
                    :key="item.platform"
                    class="month-bar"
                    :style="{ background: platformColor[item.platform] || '#64748b', flex: item.count }"
                  />
                </span>
              </div>
            </div>
          </div>
          <div v-if="selectedDay" class="day-detail">
            <h3>{{ selectedDay }}</h3>
            <div v-if="daySessions.length === 0" class="table-empty">当天无开播记录</div>
            <table class="vs-table" v-else>
              <thead><tr><th>开播</th><th>下播</th><th>标题</th><th>时长</th></tr></thead>
              <tbody>
                <tr v-for="session in daySessions" :key="session.id">
                  <td class="mono">{{ showTimeShort(session.started_at) }}</td>
                  <td class="mono">{{ session.ended_at ? showTimeShort(session.ended_at) : '—' }}</td>
                  <td>{{ session.title || '—' }}</td>
                  <td class="mono">{{ session.duration_seconds === null ? '—' : showDuration(session.duration_seconds) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <dialog v-if="detailSession" class="vs-modal" @click.close="closeDetail">
        <div class="modal-shell">
          <div class="modal-header">
            <h2>{{ detailSession.title || '直播记录' }}</h2>
            <button type="button" class="btn sm" @click="closeDetail"><VsIcon name="close" :size="13" /></button>
          </div>
          <div class="modal-body">
            <div class="row-inline">
              <PlatformBadge :platform="detailSession.platform" />
              <span class="tag">{{ streamer?.alias || streamer?.nickname || streamer?.room_id }}</span>
            </div>
            <div class="field">
              <label class="field-label">开播时间</label>
              <span class="mono">{{ showDate(detailSession.started_at) }}</span>
            </div>
            <div class="field">
              <label class="field-label">下播时间</label>
              <span class="mono">{{ detailSession.ended_at ? showDate(detailSession.ended_at) : '直播中' }}</span>
            </div>
            <div class="field">
              <label class="field-label">持续时长</label>
              <span class="mono">{{ detailSession.duration_seconds === null ? '—' : showDuration(detailSession.duration_seconds) }}</span>
            </div>
            <div class="field">
              <label class="field-label">直播标题</label>
              <span>{{ detailSession.title || '—' }}</span>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" @click="closeDetail">关闭</button>
          </div>
        </div>
      </dialog>
    </div>
  </section>
</template>

<style scoped>
.streamer-history-wrap { display: grid; gap: 16px; }

.streamer-head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
}

.streamer-avatar {
  position: relative;
  width: 88px;
  height: 88px;
  border-radius: 14px;
  background: var(--surface-subtle);
  overflow: hidden;
  display: grid;
  place-items: center;
  flex: none;
}

.streamer-avatar img { width: 100%; height: 100%; object-fit: cover; }

.avatar-fallback {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 700;
  font-size: 20px;
}

.streamer-meta { flex: 1; min-width: 0; }
.streamer-meta h2 { font-size: 18px; font-weight: 700; color: var(--text-strong); margin: 0 0 4px; }
.streamer-meta p { margin: 0; color: var(--text-muted); font-size: 13px; }

.streamer-status {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  flex: none;
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--text-muted);
  flex: none;
}

.status-dot.live { background: var(--live); box-shadow: 0 0 0 3px var(--live-soft); }
.status-dot.warn { background: var(--warn); }

.status-text { font-size: 13px; font-weight: 600; color: var(--text-strong); }
.status-text.live { color: var(--live-fg); }
.status-sub { font-size: 12px; color: var(--text-muted); }

.schedule-panel .schedule-grid {
  display: flex;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow-x: auto;
  overflow-y: hidden;
  background: var(--surface);
}

.schedule-panel .time-axis {
  display: flex;
  flex-direction: column;
  flex: none;
  border-right: 1px solid var(--border-subtle);
  background: var(--surface-subtle);
}

.schedule-panel .time-tick {
  height: 30px;
  display: grid;
  place-items: center;
  font-size: 11px;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border-subtle);
  width: 56px;
  text-align: right;
  padding-right: 8px;
}

.schedule-panel .days-axis {
  display: flex;
  flex: none;
  width: max-content;
  min-width: max-content;
}

.schedule-panel .day-column {
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
  min-width: 140px;
  flex: 1;
}

.schedule-panel .day-column:first-child { border-left: 0; }
.schedule-panel .day-column:last-child { border-right: 0; }

.schedule-panel .day-header {
  padding: 8px 10px;
  background: var(--surface-subtle);
  border-bottom: 1px solid var(--border-subtle);
  text-align: center;
}

.schedule-panel .day-header strong { display: block; font-size: 14px; font-weight: 700; color: var(--text-strong); }
.schedule-panel .day-header .day-week { font-size: 11px; color: var(--text-muted); }

.schedule-panel .day-body {
  flex: 1;
  position: relative;
  min-height: 600px;
  display: grid;
  grid-template-rows: repeat(24, 1fr);
}

.schedule-panel .session-block {
  position: absolute;
  left: 2px;
  right: 2px;
  border-radius: 8px;
  padding: 4px 8px;
  font-size: 11.5px;
  color: #fff;
  overflow: hidden;
  border: 1px solid rgba(255,255,255,0.5);
  cursor: pointer;
  z-index: 2;
}

.schedule-panel .session-block:hover { opacity: 0.95; }

.schedule-panel .block-time {
  font-family: var(--font-mono);
  font-size: 10.5px;
  opacity: 0.9;
}

.schedule-panel .block-title { font-weight: 600; overflow-wrap: anywhere; line-height: 1.4; }

.schedule-panel .live-block { background: var(--live); animation: pulse 2s infinite; }
.schedule-panel .block-live { display: inline-block; margin-top: 4px; font-size: 10px; font-weight: 700; }

.month-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 1px;
  background: var(--border);
  border-radius: 10px;
  overflow: hidden;
  min-width: 0;
}

.month-weekday {
  padding: 8px;
  background: var(--surface-subtle);
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.month-day {
  aspect-ratio: 1;
  background: var(--surface);
  padding: 6px;
  cursor: pointer;
  position: relative;
  font-size: 12px;
  min-width: 0;
  overflow: hidden;
}

.month-day.today { background: var(--accent-soft); }
.month-day.selected { background: var(--accent); color: #fff; }
.month-day.selected .month-day-num,
.month-day.selected .month-summary { color: #fff; }
.month-day.in-month.month-day { color: var(--text-strong); }
.month-day:not(.in-month) { color: var(--text-muted); }

.month-day-num { font-weight: 700; margin-bottom: 4px; }
.month-day-count { display: grid; gap: 5px; min-width: 0; }
.month-summary { display: block; overflow: hidden; color: var(--text-muted); font-size: 11px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.month-bars { display: flex; gap: 2px; width: 100%; height: 5px; }
.month-bar { min-width: 3px; border-radius: 99px; }
.month-day.selected .month-bar { box-shadow: 0 0 0 1px rgba(255,255,255,.7); }
.month-more { font-size: 10px; }

.day-detail {
  margin-top: 16px;
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}

.day-detail h3 { margin: 0 0 10px; font-size: 16px; font-weight: 700; color: var(--text-strong); }

.hour-dist { display: flex; gap: 6px; align-items: flex-end; }
.hour-bar { display: flex; flex-direction: column; align-items: center; gap: 4px; flex: 1; }
.hour-bar-fill { width: 100%; background: var(--accent); border-radius: 4px 4px 0 0; transition: height 200ms ease; }
.hour-label { font-size: 10px; color: var(--text-muted); writing-mode: vertical-rl; text-orientation: mixed; height: 60px; }

.weekday-dist { display: flex; gap: 6px; align-items: flex-end; }
.weekday-bar { display: flex; flex-direction: column; align-items: center; gap: 4px; flex: 1; }
.weekday-bar-fill { width: 100%; background: var(--warn); border-radius: 4px 4px 0 0; transition: height 200ms ease; }
.weekday-label { font-size: 11px; color: var(--text-muted); }
.weekday-value { font-size: 11px; font-weight: 700; color: var(--text-strong); }

.session-date-group { margin-bottom: 14px; }
.session-list { display: flex; flex-direction: column; gap: 8px; }

.session-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.session-row:hover { border-color: var(--accent-border); background: var(--surface-subtle); }
.session-time { flex: none; min-width: 110px; font-size: 12.5px; }
.session-info { flex: 1; min-width: 0; }
.session-info strong { color: var(--text-strong); }
.session-duration { margin-top: 2px; }

.ghost { background: transparent; border: 1px solid var(--border); color: var(--text); }

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.65; }
}
</style>
