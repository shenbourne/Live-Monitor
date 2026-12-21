function asDate(value, fallback) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value || fallback)
  return Number.isNaN(date.getTime()) ? null : date
}

function dateKey(value) {
  const date = asDate(value)
  if (!date) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatApiDateTime(value) {
  const date = asDate(value)
  if (!date) return ''
  const offsetMinutes = -date.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const absoluteOffset = Math.abs(offsetMinutes)
  const offsetHours = String(Math.floor(absoluteOffset / 60)).padStart(2, '0')
  const offsetRemainder = String(absoluteOffset % 60).padStart(2, '0')
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  const milliseconds = String(date.getMilliseconds()).padStart(3, '0')
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}.${milliseconds}${sign}${offsetHours}:${offsetRemainder}`
}

function startOfDay(value) {
  const date = asDate(value)
  if (!date) return null
  date.setHours(0, 0, 0, 0)
  return date
}

function endOfDay(value) {
  const date = startOfDay(value)
  if (!date) return null
  date.setDate(date.getDate() + 1)
  return date
}

function startOfWeek(value) {
  const date = startOfDay(value)
  if (!date) return null
  const day = date.getDay() || 7
  date.setDate(date.getDate() - day + 1)
  return date
}

function getTimeWindow(range = '24h', now = new Date()) {
  const end = asDate(now, Date.now())
  const hours = range === '3d' ? 72 : range === '7d' ? 168 : 24
  const start = new Date(end.getTime() - hours * 60 * 60 * 1000)
  return { range, start, end, startAt: formatApiDateTime(start), endAt: formatApiDateTime(end), hours }
}

const DAY_MS = 86400000
const MIN_DAY_WIDTH_PX = { 1: 624, 3: 216, 7: 96 }

function densityDays(range) {
  return range === '24h' || range === '1d' ? 1 : range === '3d' ? 3 : 7
}

function initialTimelineRange(range = '7d', now = new Date()) {
  const days = densityDays(range)
  const current = asDate(now).getTime()
  return {
    startMs: current - Math.max(days * 3, 7) * DAY_MS,
    endMs: current + Math.max(days * 1.5, 3) * DAY_MS
  }
}

function timelineMetrics(range, startMs, endMs, viewportWidth) {
  const days = densityDays(range)
  const pxPerMs = Math.max(
    Math.max(1, viewportWidth) / (days * DAY_MS),
    (MIN_DAY_WIDTH_PX[days] || 96) / DAY_MS
  )
  return {
    startMs,
    endMs: Math.max(startMs + 1, endMs),
    pxPerMs,
    timelineWidth: Math.max(1, endMs - startMs) * pxPerMs
  }
}

function buildDensityTicks(range, startMs, endMs) {
  const stepHours = densityDays(range) === 1 ? 2 : densityDays(range) === 3 ? 6 : 24
  const ticks = []
  let day = startOfDay(new Date(startMs))
  while (day.getTime() <= endMs) {
    const date = `${day.getMonth() + 1}/${day.getDate()}`
    const weekday = ['日', '一', '二', '三', '四', '五', '六'][day.getDay()]
    for (let hour = 0; hour < 24; hour += stepHours) {
      const tick = new Date(day)
      tick.setHours(hour, 0, 0, 0)
      const at = tick.getTime()
      if (at < startMs || at > endMs || tick.getHours() !== hour) continue
      ticks.push({
        at: tick.toISOString(),
        left: (at - startMs) / Math.max(1, endMs - startMs) * 100,
        date,
        label: stepHours === 24 ? `周${weekday}` : `${String(hour).padStart(2, '0')}:00`,
        midnight: hour === 0
      })
    }
    day = endOfDay(day)
  }
  return ticks
}

function expandTimelineRange(startMs, endMs, direction, days, pxPerMs) {
  const addedMs = Math.max(1, days) * DAY_MS
  return direction === 'past'
    ? { startMs: startMs - addedMs, endMs, addedWidth: addedMs * pxPerMs }
    : { startMs, endMs: endMs + addedMs, addedWidth: 0 }
}

function timelineNowPosition(nowMs, startMs, endMs) {
  return nowMs >= startMs && nowMs <= endMs && startMs < endMs
    ? (nowMs - startMs) / (endMs - startMs) * 100
    : null
}

function mergeSessions(existing = [], incoming = []) {
  const merged = new Map()
  existing.forEach(item => merged.set(String(item.id), item))
  incoming.forEach(item => merged.set(String(item.id), { ...(merged.get(String(item.id)) || {}), ...item }))
  return Array.from(merged.values()).sort((left, right) => new Date(right.started_at) - new Date(left.started_at))
}

const calculateTimeWindow = getTimeWindow

function sessionBounds(session, now = new Date()) {
  const start = asDate(session.started_at)
  const end = asDate(session.ended_at, now) || asDate(now)
  return start && end ? { start, end: end < start ? new Date(start.getTime()) : end } : null
}

function calculateGanttPosition(session, window, pixelsPerHour = 120) {
  const bounds = sessionBounds(session, window && window.end)
  if (!bounds || !window) return { left: 0, width: 0, start: null, end: null, pixelsLeft: 0, pixelsWidth: 0 }
  const windowStart = asDate(window.start)
  const windowEnd = asDate(window.end)
  const total = Math.max(1, windowEnd - windowStart)
  const leftMs = Math.max(0, bounds.start - windowStart)
  const rightMs = Math.min(total, bounds.end - windowStart)
  const widthMs = Math.max(0, rightMs - leftMs)
  const left = leftMs / total * 100
  const width = widthMs / total * 100
  return {
    left, width, start: bounds.start, end: bounds.end,
    pixelsLeft: leftMs / 3600000 * pixelsPerHour,
    pixelsWidth: widthMs / 3600000 * pixelsPerHour
  }
}

const ganttPosition = calculateGanttPosition

function currentTimePosition(window, now = new Date()) {
  if (!window) return 0
  const start = asDate(window.start)
  const end = asDate(window.end)
  const current = asDate(now)
  if (!start || !end || !current || end <= start) return 0
  return Math.max(0, Math.min(100, (current - start) / (end - start) * 100))
}

function mapLanes(sessions) {
  const lanes = []
  const byId = new Map()
  for (const session of sessions || []) {
    const id = String(session.streamer_id ?? session.room_id ?? session.streamer_name ?? '')
    if (!byId.has(id)) {
      const lane = {
        id,
        streamer_id: session.streamer_id,
        name: session.streamer_name || session.room_id || '未命名主播',
        platform: session.platform,
        sessions: []
      }
      byId.set(id, lane)
      lanes.push(lane)
    }
    byId.get(id).sessions.push(session)
  }
  return lanes
}

const buildLanes = mapLanes

function buildTicks(window, stepHours = 1) {
  const start = asDate(window && window.start)
  const end = asDate(window && window.end)
  if (!start || !end) return []
  const ticks = []
  const cursor = new Date(start.getTime())
  cursor.setMinutes(0, 0, 0)
  while (cursor <= end) {
    ticks.push({
      at: cursor.toISOString(),
      label: `${String(cursor.getHours()).padStart(2, '0')}:00`,
      date: `${cursor.getMonth() + 1}/${cursor.getDate()}`,
      left: (cursor - start) / Math.max(1, end - start) * 100
    })
    cursor.setHours(cursor.getHours() + stepHours)
  }
  return ticks
}

function splitSessionByDays(session, options = {}) {
  const bounds = sessionBounds(session, options.now)
  if (!bounds) return []
  const pieces = []
  let day = startOfDay(bounds.start)
  const lastDay = startOfDay(bounds.end)
  while (day <= lastDay) {
    const next = endOfDay(day)
    const from = bounds.start > day ? bounds.start : day
    const to = bounds.end < next ? bounds.end : next
    const startMinutes = Math.max(0, Math.min(1440, (from - day) / 60000))
    const endMinutes = Math.max(startMinutes, Math.min(1440, (to - day) / 60000))
    pieces.push({
      ...session,
      dayKey: dateKey(day),
      segmentStart: from,
      segmentEnd: to,
      startMinutes,
      endMinutes,
      top: startMinutes / 1440 * 100,
      height: Math.max(0.8, (endMinutes - startMinutes) / 1440 * 100)
    })
    day = next
  }
  return pieces
}

const splitAcrossDays = splitSessionByDays

function buildDays(start, count, sessions = [], options = {}) {
  const first = startOfDay(start)
  const result = []
  for (let index = 0; index < count; index += 1) {
    const day = new Date(first.getTime())
    day.setDate(first.getDate() + index)
    const key = dateKey(day)
    const items = sessions.filter(session => splitSessionByDays(session, options).some(piece => piece.dayKey === key))
    result.push({
      key,
      date: day,
      label: `${day.getMonth() + 1}月${day.getDate()}日`,
      weekday: ['日', '一', '二', '三', '四', '五', '六'][day.getDay()],
      sessions: items,
      pieces: items.flatMap(session => splitSessionByDays(session, options).filter(piece => piece.dayKey === key))
    })
  }
  return result
}

function buildThreeDayGrid(anchor, sessions = []) {
  return buildDays(startOfDay(anchor), 3, sessions)
}

function buildWeekGrid(anchor, sessions = [], options = {}) {
  return buildDays(startOfWeek(anchor), 7, sessions, options)
}

function buildMonthGrid(anchor, sessions = [], options = {}) {
  const month = asDate(anchor)
  if (!month) return { year: 0, month: 0, weeks: [], days: [] }
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const monday = startOfWeek(first)
  const days = buildDays(monday, 42, sessions, options).map(day => {
    const ownMonth = day.date.getMonth() === month.getMonth()
    const daySessions = sessions.filter(session => splitSessionByDays(session, options).some(piece => piece.dayKey === day.key))
    const totalSeconds = daySessions.reduce((sum, session) => {
      const pieces = splitSessionByDays(session, options).filter(piece => piece.dayKey === day.key)
      return sum + pieces.reduce((partSum, piece) => partSum + (piece.segmentEnd - piece.segmentStart) / 1000, 0)
    }, 0)
    return { ...day, ownMonth, count: daySessions.length, totalSeconds, sessions: daySessions }
  })
  return {
    year: month.getFullYear(),
    month: month.getMonth() + 1,
    weeks: Array.from({ length: 6 }, (_, index) => days.slice(index * 7, index * 7 + 7)),
    days
  }
}

function aggregateDaily(sessions) {
  const result = {}
  for (const session of sessions || []) {
    for (const piece of splitSessionByDays(session)) {
      if (!result[piece.dayKey]) result[piece.dayKey] = { date: piece.dayKey, count: 0, seconds: 0 }
      result[piece.dayKey].count += 1
      result[piece.dayKey].seconds += (piece.segmentEnd - piece.segmentStart) / 1000
    }
  }
  return result
}

function sessionDurationSeconds(session, now = new Date()) {
  const bounds = sessionBounds(session, now)
  if (!session.ended_at) return bounds ? Math.max(0, Math.floor((bounds.end - bounds.start) / 1000)) : 0
  if (typeof session.duration_seconds === 'number' && Number.isFinite(session.duration_seconds)) {
    return Math.max(0, Math.floor(session.duration_seconds))
  }
  return bounds ? Math.max(0, Math.floor((bounds.end - bounds.start) / 1000)) : 0
}

function historyRangeStart(range, now = new Date()) {
  if (range === 'all') return null
  const start = startOfDay(now)
  start.setDate(start.getDate() - (range === '7d' ? 6 : 29))
  return start
}

function filterHistorySessions(sessions = [], range = 'all', now = new Date()) {
  const current = asDate(now) || new Date()
  const start = historyRangeStart(range, current)
  return (sessions || []).filter(session => {
    const started = asDate(session.started_at)
    if (!started) return false
    if (!start) return true
    const end = session.ended_at ? asDate(session.ended_at) : current
    return Boolean(end && (end > start || started >= start))
  }).slice().sort((left, right) => new Date(right.started_at) - new Date(left.started_at))
}

function buildScheduleHeatmap(sessions, range, now = new Date()) {
  const today = startOfDay(now)
  const rangeStart = historyRangeStart(range, now)
  let first = rangeStart || today
  const activity = new Map()
  let maximum = 0
  for (const session of sessions) {
    const started = asDate(session.started_at)
    const ended = session.ended_at ? asDate(session.ended_at) : now
    if (!started || !ended || started > now || ended < started) continue
    const openingDay = startOfDay(started)
    if (!rangeStart && openingDay < first) first = openingDay
    const endMs = Math.min(ended.getTime(), now.getTime())
    let day = rangeStart && openingDay < rangeStart ? rangeStart : openingDay
    while (day.getTime() < endMs || day.getTime() === openingDay.getTime()) {
      const next = endOfDay(day)
      const hours = (Math.min(endMs, next.getTime()) - Math.max(started.getTime(), day.getTime())) / 3600000
      const value = (activity.get(day.getTime()) || 0) + hours + Number(day.getTime() === openingDay.getTime())
      activity.set(day.getTime(), value)
      maximum = Math.max(maximum, value)
      day = next
    }
  }

  const weeks = []
  let day = startOfWeek(first)
  while (day <= today) {
    const key = dateKey(day)
    let month = weeks.length === 0 ? `${first.getMonth() + 1}月` : ''
    const cells = Array.from({ length: 7 }, () => {
      const date = day
      day = endOfDay(day)
      const key = dateKey(date)
      if (date < first || date > today) return { key, padding: true }
      if (date.getDate() === 1) month = `${date.getMonth() + 1}月`
      const value = activity.get(date.getTime()) || 0
      return { key, value, opacity: value ? 0.2 + value / maximum * 0.8 : 1 }
    })
    weeks.push({ key, month, cells })
  }
  return weeks
}

function progressSegment(from, to) {
  return { left: `${from.toFixed(3)}%`, width: `${(to - from).toFixed(3)}%` }
}

function dayProgressTrack(session, now = new Date()) {
  const bounds = sessionBounds(session, now)
  if (!bounds || bounds.end <= bounds.start) return { segments: [], label: '暂无有效直播时段' }

  const { start, end } = bounds
  const firstDay = startOfDay(start)
  const nextDay = endOfDay(firstDay)
  const lastDay = startOfDay(end)
  const from = (start - firstDay) / (nextDay - firstDay) * 100
  const to = end <= nextDay ? (end - firstDay) / (nextDay - firstDay) * 100 : (end - lastDay) / (endOfDay(lastDay) - lastDay) * 100

  const segments = end <= nextDay
    ? [progressSegment(from, to)]
    : lastDay > nextDay || to >= from
      ? [progressSegment(0, 100)]
      : [progressSegment(from, 100), progressSegment(0, to)]
  const dateTime = value => formatApiDateTime(value).slice(0, 19).replace('T', ' ')
  const status = session.ended_at ? '' : '（直播中）'
  const projection = end > nextDay ? '，跨日按每日时刻合并' : ''
  return { segments, label: `24 小时直播时段${projection}：${dateTime(start)} 至 ${dateTime(end)}${status}` }
}

function historyStats(sessions = [], now = new Date()) {
  const rows = sessions || []
  const durations = rows.map(session => sessionDurationSeconds(session, now))
  const totalSeconds = durations.reduce((sum, value) => sum + value, 0)
  let longestIndex = -1
  durations.forEach((value, index) => {
    if (longestIndex === -1 || value > durations[longestIndex]) longestIndex = index
  })
  return {
    count: rows.length,
    totalSeconds,
    averageSeconds: rows.length ? Math.floor(totalSeconds / rows.length) : 0,
    longestSeconds: longestIndex === -1 ? 0 : durations[longestIndex],
    longestStartedAt: longestIndex === -1 ? null : rows[longestIndex].started_at
  }
}

function overviewStats(sessions, now = new Date()) {
  const rows = sessions || []
  const summary = historyStats(rows, now)
  const hourDistribution = Array.from({ length: 24 }, () => 0)
  const weekdayDistribution = Array.from({ length: 7 }, () => 0)
  rows.forEach(session => {
    const start = asDate(session.started_at)
    if (start) {
      hourDistribution[start.getHours()] += 1
      weekdayDistribution[(start.getDay() + 6) % 7] += 1
    }
  })
  const sorted = rows.filter(item => asDate(item.started_at)).sort((a, b) => new Date(b.started_at) - new Date(a.started_at))
  const latest = sorted[0]
  return {
    ...summary,
    latestStartedAt: latest ? latest.started_at : null,
    latestEndedAt: latest ? latest.ended_at : null,
    hourDistribution,
    weekdayDistribution,
    daily: aggregateDaily(rows)
  }
}

module.exports = {
  asDate,
  formatApiDateTime,
  dateKey,
  getTimeWindow,
  calculateTimeWindow,
  calculateGanttPosition,
  ganttPosition,
  currentTimePosition,
  mapLanes,
  buildLanes,
  buildTicks,
  splitSessionByDays,
  splitAcrossDays,
  buildThreeDayGrid,
  buildWeekGrid,
  buildMonthGrid,
  aggregateDaily,
  sessionDurationSeconds,
  historyRangeStart,
  filterHistorySessions,
  historyStats,
  buildScheduleHeatmap,
  dayProgressTrack,
  overviewStats
  ,densityDays
  ,initialTimelineRange
  ,timelineMetrics
  ,buildDensityTicks
  ,timelineNowPosition
  ,expandTimelineRange
  ,mergeSessions
}
