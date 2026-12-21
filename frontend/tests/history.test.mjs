import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildHistoryHeatmap,
  dayProgressTrack,
  fetchHistorySessions,
  formatApiDateTime,
  filterHistorySessions,
  historyStats,
  sessionDurationSeconds,
} from '../src/utils/history.ts'

const nowMs = new Date(2026, 11, 21, 12, 0, 0).getTime()
const at = (daysAgo, hours = 0, minutes = 0) => new Date(nowMs - daysAgo * 86400000 - hours * 3600000 - minutes * 60000).toISOString()
const local = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString()

test('history duration includes running sessions up to the current time', () => {
  const live = { id: 1, started_at: at(0, 0, 45), ended_at: null, duration_seconds: null }
  assert.equal(sessionDurationSeconds(live, nowMs), 2700)
  const stats = historyStats([live, { id: 2, started_at: at(1, 0), ended_at: at(1, -1), duration_seconds: null }], nowMs)
  assert.equal(stats.count, 2)
  assert.equal(stats.totalSeconds, 6300)
  assert.equal(stats.averageSeconds, 3150)
  assert.equal(stats.longest.id, 2)
  assert.equal(stats.longestSeconds, 3600)
  assert.equal(stats.longest.started_at, at(1, 0))
})

test('history range filters every section by overlap and sorts newest first', () => {
  const rows = [
    { id: 1, started_at: at(0, 0, 30), ended_at: null },
    { id: 2, started_at: at(2, 0), ended_at: at(2, -1) },
    { id: 3, started_at: at(8, 0), ended_at: at(8, -0.5) },
    { id: 4, started_at: at(60, 0), ended_at: at(60, -2) },
  ]
  assert.deepEqual(filterHistorySessions(rows, '7d', nowMs).map(item => item.id), [1, 2])
  assert.deepEqual(filterHistorySessions(rows, '30d', nowMs).map(item => item.id), [1, 2, 3])
  assert.deepEqual(filterHistorySessions(rows, 'all', nowMs).map(item => item.id), [1, 2, 3, 4])
  assert.equal(historyStats(filterHistorySessions(rows, '30d', nowMs), nowMs).totalSeconds, 1800 + 3600 + 1800)
  const crossingBoundary = [{ id: 5, started_at: at(8, 0), ended_at: at(6) }]
  assert.equal(filterHistorySessions(crossingBoundary, '7d', nowMs).length, 1)
})

test('history progress keeps one fill for ordinary sessions and exact midnight boundaries', () => {
  const session = { started_at: local(2026, 12, 21, 10, 30), ended_at: local(2026, 12, 21, 12) }
  assert.deepEqual(dayProgressTrack(session, nowMs).segments, [{ left: '43.750%', width: '6.250%' }])
  const endsAtMidnight = { started_at: local(2026, 12, 21, 23, 30), ended_at: local(2026, 12, 22) }
  assert.deepEqual(dayProgressTrack(endsAtMidnight, nowMs).segments, [{ left: '97.917%', width: '2.083%' }])
  const startsAtMidnight = { started_at: local(2026, 12, 22), ended_at: local(2026, 12, 22, 1) }
  assert.deepEqual(dayProgressTrack(startsAtMidnight, nowMs).segments, [{ left: '0.000%', width: '4.167%' }])
  assert.deepEqual(dayProgressTrack({ ...session, ended_at: session.started_at }, nowMs).segments, [])
})

test('history progress overlays overnight and multi-day times on the same 24-hour track', () => {
  const overnight = {
    started_at: local(2026, 12, 19, 23, 10),
    ended_at: local(2026, 12, 20, 1, 25),
  }
  assert.deepEqual(dayProgressTrack(overnight, nowMs), {
    segments: [{ left: '96.528%', width: '3.472%' }, { left: '0.000%', width: '5.903%' }],
    label: '24 小时直播时段，跨日按每日时刻合并：2026-12-19 23:10:00 至 2026-12-20 01:25:00',
  })

  const multiDay = {
    started_at: local(2026, 12, 19, 23, 10),
    ended_at: local(2026, 12, 22, 1, 25),
  }
  assert.deepEqual(dayProgressTrack(multiDay, nowMs).segments, [{ left: '0.000%', width: '100.000%' }])
  for (const minute of [10, 25]) {
    const fullDay = { ...overnight, ended_at: local(2026, 12, 20, 23, minute) }
    assert.deepEqual(dayProgressTrack(fullDay, nowMs).segments, [{ left: '0.000%', width: '100.000%' }])
  }

  const liveOvernight = { started_at: local(2026, 12, 20, 23, 10), ended_at: null }
  assert.deepEqual(dayProgressTrack(liveOvernight, nowMs), {
    segments: [{ left: '96.528%', width: '3.472%' }, { left: '0.000%', width: '50.000%' }],
    label: '24 小时直播时段，跨日按每日时刻合并：2026-12-20 23:10:00 至 2026-12-21 12:00:00（直播中）',
  })
  assert.deepEqual(dayProgressTrack({ started_at: 'invalid', ended_at: null }, nowMs).segments, [])
})

test('empty history stats keep neutral zero values and missing longest marker', () => {
  assert.deepEqual(historyStats([], nowMs), { count: 0, totalSeconds: 0, averageSeconds: 0, longest: null, longestSeconds: 0 })
})

test('API date-time formatting keeps an explicit timezone offset', () => {
  const value = new Date('2026-12-21T04:05:06.007Z')
  assert.match(formatApiDateTime(value), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/)
})

test('calendar heatmap spans exactly seven and thirty local dates and includes the whole history', () => {
  const rows = [
    { id: 1, started_at: local(2026, 1, 2, 22), ended_at: local(2026, 1, 3, 1) },
    { id: 2, started_at: local(2026, 12, 21, 10), ended_at: local(2026, 12, 21, 11) },
  ]
  const seven = buildHistoryHeatmap(rows, '7d', nowMs)
  assert.equal(seven.flatMap(week => week.cells).filter(Boolean).length, 7)
  const thirty = buildHistoryHeatmap(rows, '30d', nowMs)
  assert.equal(thirty.flatMap(week => week.cells).filter(Boolean).length, 30)
  const all = buildHistoryHeatmap(rows, 'all', nowMs).flatMap(week => week.cells).filter(Boolean)
  assert.equal(all[0].date, '2026-01-02')
  assert.equal(all.at(-1).date, '2026-12-21')
  assert.equal(seven.flatMap(week => week.cells).filter(Boolean).at(-1).date, '2026-12-21')
})

test('calendar heatmap aggregates natural days, splits midnight sessions, and shades active days only', () => {
  const rows = [
    { id: 1, started_at: local(2026, 12, 20, 23), ended_at: local(2026, 12, 21, 1) },
    { id: 2, started_at: local(2026, 12, 20, 9), ended_at: local(2026, 12, 20, 10) },
  ]
  const cells = buildHistoryHeatmap(rows, '7d', nowMs).flatMap(week => week.cells).filter(Boolean)
  const day21 = cells.find(cell => cell.date === '2026-12-21')
  const day20 = cells.find(cell => cell.date === '2026-12-20')
  assert.equal(day20.value, 4)
  assert.equal(day21.value, 1)
  assert.ok(day20.opacity > day21.opacity)
  const empty = cells.find(cell => cell.date === '2026-12-19')
  assert.equal(empty.value, 0)
  assert.equal(empty.opacity, undefined)
  assert.ok(cells.every(cell => cell.value >= 0))
  const blank = buildHistoryHeatmap([], 'all', nowMs).flatMap(week => week.cells).filter(Boolean)
  assert.equal(blank.length, 1)
  assert.equal(blank[0].value, 0)
})

test('calendar heatmap includes month labels and Monday-first rows with empty padding', () => {
  const grid = buildHistoryHeatmap([], '30d', nowMs)
  assert.ok(grid.some(week => week.month === '12月'))
  assert.equal(grid[0].cells.length, 7)
  assert.ok(grid[0].cells.includes(null))
})

test('history fetch reads every page beyond the 2000-row API limit', async () => {
  const all = Array.from({ length: 4003 }, (_, id) => ({ id }))
  const calls = []
  const rows = await fetchHistorySessions(async (limit, offset) => {
    calls.push({ limit, offset })
    return all.slice(offset, offset + limit)
  })
  assert.equal(rows.length, 4003)
  assert.deepEqual(calls, [{ limit: 2000, offset: 0 }, { limit: 2000, offset: 2000 }, { limit: 2000, offset: 4000 }])
})
