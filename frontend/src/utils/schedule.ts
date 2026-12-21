import type { Platform } from '../types'

export interface SessionRow {
  id: number
  platform: Platform
  room_id: string
  streamer_name: string | null
  streamer_id: number
  title: string | null
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
}

export interface DaySegment {
  date: string
  startMinute: number
  endMinute: number
  session: SessionRow
}

export interface TimelineBounds {
  start: Date
  end: Date
  minutes: number
  pxPerMinute: number
  densityDays?: number
  viewportWidth?: number
  pxPerMs?: number
}

export interface GanttLane {
  streamerId: number
  streamerName: string
  platform: Platform
  segments: DaySegment[]
  liveSegment: DaySegment | null
}

export function parseIso(value: string): Date | null {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDateOnly(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatHourMinute(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function dayStart(date: Date): Date {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  return result
}

export function dayEnd(date: Date): Date {
  const result = new Date(date)
  result.setHours(23, 59, 59, 999)
  return result
}

export function minutesSinceMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes()
}

export function durationMinutes(start: Date, end: Date): number {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000))
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function isWithin(value: Date, start: Date, end: Date): boolean {
  return value.getTime() >= start.getTime() && value.getTime() <= end.getTime()
}

export function splitAcrossMidnight(session: SessionRow): DaySegment[] {
  const start = parseIso(session.started_at)
  if (!start) return []
  const end = session.ended_at ? parseIso(session.ended_at) : null

  const segments: DaySegment[] = []
  let cursor = start
  let currentDay = dayStart(cursor)

  while (true) {
    const dayLimit = dayEnd(currentDay)
    const segmentEnd = end ? Math.min(end.getTime(), dayLimit.getTime()) : dayLimit.getTime()
    const segmentDate = formatDateOnly(currentDay)
    segments.push({
      date: segmentDate,
      startMinute: minutesSinceMidnight(cursor),
      endMinute: minutesSinceMidnight(new Date(segmentEnd)),
      session,
    })

    if (end && end.getTime() <= dayLimit.getTime()) break
    cursor = new Date(currentDay)
    cursor.setDate(cursor.getDate() + 1)
    currentDay = dayStart(cursor)
    if (!end) break
  }
  return segments
}

export function windowBounds(kind: '24h' | '3d' | '7d', now: Date): TimelineBounds {
  const start = dayStart(now)
  let spanDays = 1
  if (kind === '3d') spanDays = 3
  if (kind === '7d') spanDays = 7
  const end = new Date(start)
  end.setDate(end.getDate() + spanDays)
  const minutes = durationMinutes(start, end)
  return { start, end, minutes, pxPerMinute: 2 }
}

export function buildGanttLanes(
  sessions: SessionRow[],
  streamers: { id: number; nickname: string | null; alias: string | null; room_id: string; platform: Platform }[],
  bounds: TimelineBounds,
  now: Date,
): GanttLane[] {
  const byStreamer = new Map<number, GanttLane>()
  for (const streamer of streamers) {
    byStreamer.set(streamer.id, {
      streamerId: streamer.id,
      streamerName: streamer.alias || streamer.nickname || streamer.room_id,
      platform: streamer.platform,
      segments: [],
      liveSegment: null,
    })
  }

  for (const session of sessions) {
    const lane = byStreamer.get(Number(session.streamer_id))
    if (!lane) continue
    const start = parseIso(session.started_at)
    if (!start) continue
    const end = session.ended_at ? parseIso(session.ended_at) : null

    if (end) {
      for (const segment of splitAcrossMidnight(session)) {
        lane.segments.push(segment)
      }
    } else {
      const clipEnd = new Date(Math.min(bounds.end.getTime(), now.getTime()))
      lane.liveSegment = {
        date: formatDateOnly(start),
      startMinute: minutesSinceMidnight(start),
      endMinute: minutesSinceMidnight(clipEnd),
      session,
      }
    }
  }

  return Array.from(byStreamer.values()).filter(lane => lane.segments.length || lane.liveSegment)
}

export function calendarStats(sessions: SessionRow[]) {
  const total = sessions.length
  const totalSeconds = sessions.reduce(
    (sum, item) => sum + (item.duration_seconds ?? 0),
    0,
  )
  const averageSeconds = total ? Math.round(totalSeconds / total) : 0
  const longest = sessions.reduce(
    (best, item) => (item.duration_seconds ?? 0) > (best?.duration_seconds ?? 0) ? item : best,
    null as SessionRow | null,
  )
  const hourCounts = new Array(24).fill(0)
  const weekdayCounts = new Array(7).fill(0)
  for (const session of sessions) {
    const date = parseIso(session.started_at)
    if (date) {
      hourCounts[date.getHours()] += 1
      weekdayCounts[date.getDay()] += 1
    }
  }
  const weekdayLabels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return {
    total,
    totalSeconds,
    averageSeconds,
    longest,
    hourCounts,
    weekdayCounts,
    weekdayLabels,
  }
}

export function monthDays(year: number, month: number): Date[] {
  const first = new Date(year, month, 1)
  const start = new Date(first)
  start.setDate(start.getDate() - first.getDay() + 1)
  const days: Date[] = []
  for (let i = 0; i < 42; i += 1) {
    const day = new Date(start)
    day.setDate(day.getDate() + i)
    days.push(day)
  }
  return days
}
export type DensityKind = '1d' | '3d' | '7d'

export interface TimelineTick {
  at: string
  offset: number
  date: string
  time: string
  label: string
  midnight: boolean
}

export interface TimelinePosition {
  left: number
  width: number
  start: Date
  end: Date
  clippedStart: Date
  clippedEnd: Date
  live: boolean
}

export interface TimelineExpansion {
  startMs: number
  endMs: number
  addedWidth: number
}

const DAY_MS = 86_400_000
const MIN_DAY_WIDTH_PX: Record<DensityKind, number> = { '1d': 624, '3d': 216, '7d': 96 }

export function densityDays(kind: DensityKind | '24h' | '3d' | '7d'): number {
  return kind === '1d' || kind === '24h' ? 1 : kind === '3d' ? 3 : 7
}

export function densityLabel(kind: DensityKind): string {
  return `${densityDays(kind)}天/屏`
}

export function initialTimelineRange(kind: DensityKind, now = new Date()): { startMs: number; endMs: number } {
  const days = densityDays(kind)
  const current = now.getTime()
  return {
    startMs: current - Math.max(days * 3, 7) * DAY_MS,
    endMs: current + Math.max(days * 1.5, 3) * DAY_MS,
  }
}

export function timelineBounds(
  startMs: number,
  endMs: number,
  kind: DensityKind,
  viewportWidth: number,
): TimelineBounds {
  const start = new Date(startMs)
  const end = new Date(Math.max(startMs + 1, endMs))
  const minutes = durationMinutes(start, end)
  const days = densityDays(kind)
  const pxPerMs = Math.max(
    Math.max(0.000001, viewportWidth) / (days * DAY_MS),
    MIN_DAY_WIDTH_PX[kind] / DAY_MS,
  )
  return {
    start,
    end,
    minutes,
    pxPerMinute: pxPerMs * 60_000,
    densityDays: densityDays(kind),
    viewportWidth,
    pxPerMs,
  }
}

export function buildDensityTicks(bounds: TimelineBounds, kind: DensityKind): TimelineTick[] {
  const stepHours = kind === '1d' ? 2 : kind === '3d' ? 6 : 24
  const ticks: TimelineTick[] = []
  const day = dayStart(bounds.start)
  while (day <= bounds.end) {
    const date = `${day.getMonth() + 1}/${day.getDate()}`
    const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][day.getDay()]
    for (let hour = 0; hour < 24; hour += stepHours) {
      const tick = new Date(day)
      tick.setHours(hour, 0, 0, 0)
      if (tick < bounds.start || tick > bounds.end || tick.getHours() !== hour) continue
      const time = formatHourMinute(tick)
      ticks.push({
        at: tick.toISOString(),
        offset: (tick.getTime() - bounds.start.getTime()) * (bounds.pxPerMs ?? 0),
        date,
        time,
        label: kind === '7d' ? `${date} ${weekday}` : time,
        midnight: hour === 0,
      })
    }
    day.setDate(day.getDate() + 1)
    day.setHours(0, 0, 0, 0)
  }
  return ticks
}

export function sessionTimelinePosition(
  session: Pick<SessionRow, 'started_at' | 'ended_at'>,
  bounds: TimelineBounds,
  now = new Date(),
  minimumWidth = 12,
): TimelinePosition | null {
  const start = parseIso(session.started_at)
  if (!start) return null
  const end = session.ended_at ? parseIso(session.ended_at) : now
  if (!end) return null
  const clippedStart = new Date(Math.max(start.getTime(), bounds.start.getTime()))
  const clippedEnd = new Date(Math.min(end.getTime(), bounds.end.getTime()))
  const scale = bounds.pxPerMs ?? (bounds.pxPerMinute / 60_000)
  const left = Math.max(0, (clippedStart.getTime() - bounds.start.getTime()) * scale)
  const rawWidth = Math.max(0, (clippedEnd.getTime() - clippedStart.getTime()) * scale)
  return {
    left,
    width: rawWidth > 0 ? Math.max(rawWidth, minimumWidth) : 0,
    start,
    end,
    clippedStart,
    clippedEnd,
    live: !session.ended_at,
  }
}

export function timelineNowOffset(nowMs: number, bounds: TimelineBounds): number | null {
  const scale = bounds.pxPerMs ?? (bounds.pxPerMinute / 60_000)
  const offset = (nowMs - bounds.start.getTime()) * scale
  return offset >= 0 && offset <= (bounds.end.getTime() - bounds.start.getTime()) * scale ? offset : null
}

export function expandTimelineRange(
  startMs: number,
  endMs: number,
  direction: 'past' | 'future',
  days: number,
  pxPerMs: number,
): TimelineExpansion {
  const addedMs = Math.max(1, days) * DAY_MS
  const addedWidth = addedMs * pxPerMs
  return direction === 'past'
    ? { startMs: startMs - addedMs, endMs, addedWidth }
    : { startMs, endMs: endMs + addedMs, addedWidth: 0 }
}

export function mergeSessions<T extends { id: number | string; started_at: string }>(existing: T[], incoming: T[]): T[] {
  const merged = new Map<string, T>()
  for (const row of existing) merged.set(String(row.id), row)
  for (const row of incoming) {
    const key = String(row.id)
    merged.set(key, { ...(merged.get(key) || {}), ...row })
  }
  return Array.from(merged.values()).sort(
    (left, right) => new Date(right.started_at).getTime() - new Date(left.started_at).getTime(),
  )
}

export function scrollLeftForTime(
  timeMs: number,
  bounds: TimelineBounds,
  viewportWidth: number,
  labelWidth: number,
  visibleRatio = 0.5,
): number {
  const scale = bounds.pxPerMs ?? (bounds.pxPerMinute / 60_000)
  const offset = Math.max(0, (timeMs - bounds.start.getTime()) * scale)
  const timelineViewportWidth = Math.max(1, viewportWidth - labelWidth)
  return Math.max(0, offset - timelineViewportWidth * visibleRatio)
}

export function timeAtScrollLeft(
  scrollLeft: number,
  bounds: TimelineBounds,
  viewportWidth: number,
  labelWidth: number,
  visibleRatio = 0.5,
): number {
  const scale = bounds.pxPerMs ?? (bounds.pxPerMinute / 60_000)
  const timelineViewportWidth = Math.max(1, viewportWidth - labelWidth)
  return bounds.start.getTime() + Math.max(0, scrollLeft + timelineViewportWidth * visibleRatio) / scale
}
