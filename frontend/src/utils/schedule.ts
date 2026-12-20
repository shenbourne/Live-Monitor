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
