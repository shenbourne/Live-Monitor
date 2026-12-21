import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildHistoryHeatmap,
  dayProgressStyle,
  formatApiDateTime,
  filterHistorySessions,
  historyStats,
  sessionDurationSeconds,
} from '../src/utils/history.ts'

const nowMs = new Date(2026, 11, 21, 12, 0, 0).getTime()
const at = (daysAgo, hours = 0, minutes = 0) => new Date(nowMs - daysAgo * 86400000 - hours * 3600000 - minutes * 60000).toISOString()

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

test('history heatmap is seven by twenty-four and shades only active cells', () => {
  const monday = new Date(2026, 11, 21, 10, 30, 0)
  const later = new Date(2026, 11, 21, 11, 30, 0)
  const row = [
    { id: 1, started_at: monday.toISOString(), ended_at: later.toISOString() },
    { id: 2, started_at: monday.toISOString(), ended_at: later.toISOString() },
  ]
  const grid = buildHistoryHeatmap(row, nowMs)
  assert.equal(grid.length, 7)
  assert.ok(grid.every(day => day.length === 24))
  const day = (monday.getDay() + 6) % 7
  assert.equal(grid[day][10].value, 4)
  assert.ok(Number(grid[day][10].style.opacity) > 0.18)
  assert.deepEqual(grid[day][11], { value: 0, style: {} })
  assert.ok(buildHistoryHeatmap([], nowMs).flat().every(cell => cell.value === 0 && Object.keys(cell.style).length === 0))
})

test('history progress places a session on the 24-hour track and clips midnight', () => {
  const session = { started_at: new Date(2026, 11, 21, 10, 30).toISOString(), ended_at: new Date(2026, 11, 21, 12, 0).toISOString() }
  assert.deepEqual(dayProgressStyle(session, nowMs), { left: '43.750%', width: '6.250%' })
  const late = { started_at: new Date(2026, 11, 21, 23, 30).toISOString(), ended_at: new Date(2026, 11, 22, 1, 0).toISOString() }
  assert.deepEqual(dayProgressStyle(late, nowMs), { left: '97.917%', width: '2.083%' })
  const live = { started_at: new Date(2026, 11, 21, 11, 30).toISOString(), ended_at: null }
  assert.deepEqual(dayProgressStyle(live, nowMs), { left: '47.917%', width: '2.083%' })
})

test('empty history stats keep neutral zero values', () => {
  assert.deepEqual(historyStats([], nowMs), { count: 0, totalSeconds: 0, averageSeconds: 0, longest: null, longestSeconds: 0 })
})

test('API date-time formatting keeps an explicit timezone offset', () => {
  const value = new Date('2026-12-21T04:05:06.007Z')
  assert.match(formatApiDateTime(value), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/)
})
