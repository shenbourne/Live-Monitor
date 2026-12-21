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
  const start = historyRangeStart(range, nowMs)
  return sessions
    .filter(session => {
      const started = parseIso(session.started_at)
      const ended = session.ended_at ? parseIso(session.ended_at) : new Date(nowMs)
      if (!started || !ended) return false
      return !start || ended > start || started >= start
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

function localDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function advanceDay(date: Date, days = 1): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

function historyRangeStart(range: HistoryRange, nowMs: number): Date | null {
  return range === 'all' ? null : advanceDay(localDay(new Date(nowMs)), range === '7d' ? -6 : -29)
}

export function buildHistoryHeatmap(sessions: Session[], range: HistoryRange, nowMs = Date.now()) {
  const today = localDay(new Date(nowMs))
  const rangeStart = historyRangeStart(range, nowMs)
  let first = rangeStart ?? today
  const activity = new Map<number, number>()
  let maximum = 0
  for (const session of sessions) {
    const started = parseIso(session.started_at)
    const ended = session.ended_at ? parseIso(session.ended_at) : new Date(nowMs)
    if (!started || !ended || started.getTime() > nowMs || ended < started) continue
    const openingDay = localDay(started)
    if (!rangeStart && openingDay < first) first = openingDay
    const endMs = Math.min(ended.getTime(), nowMs)
    let day = rangeStart && openingDay < rangeStart ? rangeStart : openingDay
    while (day.getTime() < endMs || day.getTime() === openingDay.getTime()) {
      const next = advanceDay(day)
      const hours = (Math.min(endMs, next.getTime()) - Math.max(started.getTime(), day.getTime())) / 3_600_000
      const value = (activity.get(day.getTime()) ?? 0) + hours + Number(day.getTime() === openingDay.getTime())
      activity.set(day.getTime(), value)
      maximum = Math.max(maximum, value)
      day = next
    }
  }

  const weeks = []
  let monday = advanceDay(first, -((first.getDay() + 6) % 7))
  while (monday <= today) {
    let month: string = weeks.length === 0 ? `${first.getMonth() + 1}月` : ''
    const cells = Array.from({ length: 7 }, (_, weekday) => {
      const day = advanceDay(monday, weekday)
      if (day < first || day > today) return null
      if (day.getDate() === 1) month = `${day.getMonth() + 1}月`
      const value = activity.get(day.getTime()) ?? 0
      return {
        date: formatApiDateTime(day).slice(0, 10),
        value,
        opacity: value ? 0.18 + value / maximum * 0.82 : undefined,
      }
    })
    weeks.push({ key: monday.getTime(), month, cells })
    monday = advanceDay(monday, 7)
  }
  return weeks
}

export async function fetchHistorySessions(
  loadPage: (limit: number, offset: number) => Promise<Session[]>,
  limit = 2000,
): Promise<Session[]> {
  const rows: Session[] = []
  for (let offset = 0; ; offset += limit) {
    const page = await loadPage(limit, offset)
    rows.push(...page)
    if (page.length < limit) return rows
  }
}

function progressSegment(from: number, to: number) {
  return { left: `${from.toFixed(3)}%`, width: `${(to - from).toFixed(3)}%` }
}

export function dayProgressTrack(session: Session, nowMs = Date.now()) {
  const start = parseIso(session.started_at)
  const end = session.ended_at ? parseIso(session.ended_at) : new Date(nowMs)
  if (!start || !end || !(end > start)) return { segments: [], label: '暂无有效直播时段' }

  const firstDay = localDay(start)
  const nextDay = advanceDay(firstDay)
  const lastDay = localDay(end)
  const from = (start.getTime() - firstDay.getTime()) / (nextDay.getTime() - firstDay.getTime()) * 100
  const to = end <= nextDay
    ? (end.getTime() - firstDay.getTime()) / (nextDay.getTime() - firstDay.getTime()) * 100
    : (end.getTime() - lastDay.getTime()) / (advanceDay(lastDay).getTime() - lastDay.getTime()) * 100

  const segments = end <= nextDay
    ? [progressSegment(from, to)]
    : lastDay > nextDay || to >= from
      ? [progressSegment(0, 100)]
      : [progressSegment(from, 100), progressSegment(0, to)]
  const dateTime = (value: Date) => formatApiDateTime(value).slice(0, 19).replace('T', ' ')
  const status = session.ended_at ? '' : '（直播中）'
  const projection = end > nextDay ? '，跨日按每日时刻合并' : ''
  return { segments, label: `24 小时直播时段${projection}：${dateTime(start)} 至 ${dateTime(end)}${status}` }
}
