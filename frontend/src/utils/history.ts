import type { Session } from '../types'

export function formatApiDateTime(value: Date): string {
  const date = new Date(value.getTime())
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

export type HistoryRange = '7d' | '30d' | 'all'

export interface HeatmapCell {
  value: number
  style: Record<string, string>
}

function parseIso(value: string): Date | null {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function sessionDurationSeconds(session: Session, nowMs = Date.now()): number {
  const start = parseIso(session.started_at)
  if (!start) return 0
  const end = session.ended_at ? parseIso(session.ended_at) : new Date(nowMs)
  return end ? Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000)) : 0
}

export function filterHistorySessions(sessions: Session[], range: HistoryRange, nowMs = Date.now()): Session[] {
  const startMs = range === 'all' ? null : nowMs - (range === '7d' ? 7 : 30) * 86_400_000
  return sessions
    .filter(session => {
      const started = parseIso(session.started_at)
      const ended = session.ended_at ? parseIso(session.ended_at) : new Date(nowMs)
      if (!started || !ended) return false
      return startMs === null || ended.getTime() >= startMs
    })
    .sort((left, right) => Date.parse(right.started_at) - Date.parse(left.started_at))
}

export function historyStats(sessions: Session[], nowMs = Date.now()) {
  const totalSeconds = sessions.reduce((sum, session) => sum + sessionDurationSeconds(session, nowMs), 0)
  let longest: Session | null = null
  for (const session of sessions) {
    if (!longest || sessionDurationSeconds(session, nowMs) > sessionDurationSeconds(longest, nowMs)) {
      longest = session
    }
  }
  return {
    count: sessions.length,
    totalSeconds,
    averageSeconds: sessions.length ? Math.floor(totalSeconds / sessions.length) : 0,
    longest,
    longestSeconds: longest ? sessionDurationSeconds(longest, nowMs) : 0,
  }
}

export function buildHistoryHeatmap(sessions: Session[], nowMs = Date.now()): HeatmapCell[][] {
  const cells = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0))
  for (const session of sessions) {
    const started = parseIso(session.started_at)
    if (!started) continue
    const weekday = (started.getDay() + 6) % 7
    cells[weekday][started.getHours()] += 1 + sessionDurationSeconds(session, nowMs) / 3600
  }
  const maximum = Math.max(0, ...cells.flat())
  return cells.map(row => row.map(value => {
    const style: Record<string, string> = value
      ? { opacity: (0.18 + (value / maximum) * 0.82).toFixed(3) }
      : {}
    return { value, style }
  }))
}

export function dayProgressStyle(session: Session, nowMs = Date.now()): Record<string, string> {
  const start = parseIso(session.started_at)
  if (!start) return { left: '0%', width: '0%' }
  const startMinutes = start.getHours() * 60 + start.getMinutes()
  const durationMinutes = sessionDurationSeconds(session, nowMs) / 60
  const widthMinutes = Math.min(1440 - startMinutes, Math.max(4, Math.min(1440, durationMinutes)))
  return {
    left: `${((startMinutes / 1440) * 100).toFixed(3)}%`,
    width: `${((widthMinutes / 1440) * 100).toFixed(3)}%`,
  }
}
