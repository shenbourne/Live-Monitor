const assert = require('node:assert/strict')
const { test } = require('node:test')
const schedule = require('../utils/schedule')

test('time windows and gantt coordinates are bounded', () => {
  const now = new Date('2026-12-20T12:00:00Z')
  const window = schedule.getTimeWindow('24h', now)
  assert.equal(window.start.toISOString(), '2026-12-19T12:00:00.000Z')
  const position = schedule.calculateGanttPosition({ started_at: '2026-12-19T18:00:00Z', ended_at: '2026-12-19T20:00:00Z' }, window)
  assert.equal(position.left, 25)
  assert.ok(Math.abs(position.width - 100 / 12) < 1e-9)
  assert.equal(schedule.currentTimePosition(window, now), 100)
})

test('API date-time formatting keeps an explicit timezone offset', () => {
  assert.match(schedule.formatApiDateTime(new Date('2026-12-21T04:05:06.007Z')), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/)
})

test('open sessions extend to now and lanes group by streamer', () => {
  const window = schedule.getTimeWindow('3d', new Date('2026-12-20T12:00:00Z'))
  const position = schedule.calculateGanttPosition({ started_at: '2026-12-20T00:00:00Z' }, window)
  assert.equal(position.end.toISOString(), window.end.toISOString())
  assert.equal(schedule.buildLanes([{ streamer_id: 1, streamer_name: 'A' }, { streamer_id: 1, streamer_name: 'A' }]).length, 1)
})

test('sessions crossing midnight split into natural-day pieces', () => {
  const pieces = schedule.splitSessionByDays({ id: 1, started_at: '2026-12-19T23:30:00', ended_at: '2026-12-20T01:15:00' })
  assert.equal(pieces.length, 2)
  assert.deepEqual(pieces.map(item => item.dayKey), ['2026-12-19', '2026-12-20'])
  assert.equal(pieces[0].startMinutes, 1410)
  assert.equal(pieces[0].endMinutes, 1440)
  assert.equal(pieces[1].startMinutes, 0)
  assert.equal(pieces[1].endMinutes, 75)
})

test('three-day, week and month grids expose calendar aggregation', () => {
  const sessions = [
    { id: 1, started_at: '2026-12-19T23:30:00', ended_at: '2026-12-20T01:15:00' },
    { id: 2, started_at: '2026-12-20T10:00:00', ended_at: '2026-12-20T11:00:00' }
  ]
  assert.equal(schedule.buildThreeDayGrid('2026-12-19', sessions).length, 3)
  assert.equal(schedule.buildWeekGrid('2026-12-20', sessions).length, 7)
  const month = schedule.buildMonthGrid('2026-12-20', sessions)
  assert.equal(month.weeks.length, 6)
  assert.equal(month.days.find(item => item.key === '2026-12-20').count, 2)
})

test('overview statistics report duration and distributions', () => {
  const stats = schedule.overviewStats([
    { started_at: '2026-12-20T10:00:00', ended_at: '2026-12-20T11:30:00' },
    { started_at: '2026-12-19T08:00:00', ended_at: '2026-12-19T08:20:00' }
  ])
  assert.equal(stats.count, 2)
  assert.equal(stats.totalSeconds, 6600)
  assert.equal(stats.longestSeconds, 5400)
  assert.equal(stats.hourDistribution[10], 1)
  assert.equal(stats.weekdayDistribution.reduce((a, b) => a + b, 0), 2)
})

test('density metrics make one visible screen exactly one, three or seven days', () => {
  const viewport = 700
  for (const [range, days] of [['1d', 1], ['3d', 3], ['7d', 7]]) {
    const now = Date.parse('2026-12-20T12:00:00Z')
    const initial = schedule.initialTimelineRange(range, new Date(now))
    const metrics = schedule.timelineMetrics(range, initial.startMs, initial.endMs, viewport)
    assert.ok(Math.abs(days * 86400000 * metrics.pxPerMs - viewport) < 1e-9)
    assert.equal(schedule.densityDays(range), days)
  }
})

test('density ticks adapt from hours to days', () => {
  const initial = schedule.initialTimelineRange('7d', new Date('2026-12-20T12:00:00Z'))
  const ticks = schedule.buildDensityTicks('7d', initial.startMs, initial.endMs, 700)
  assert.ok(ticks.length >= 8)
  assert.match(ticks[0].label, /周/)
  const compact = schedule.buildDensityTicks('1d', initial.startMs, initial.startMs + 86400000, 700)
  assert.ok(compact.length >= 10)
  assert.match(compact[0].label, /:/)
})

test('past expansion compensates scroll width and future expansion keeps scroll', () => {
  const initial = schedule.initialTimelineRange('3d', new Date('2026-12-20T12:00:00Z'))
  const metrics = schedule.timelineMetrics('3d', initial.startMs, initial.endMs, 700)
  const past = schedule.expandTimelineRange(metrics.startMs, metrics.endMs, 'past', 7, metrics.pxPerMs)
  const future = schedule.expandTimelineRange(metrics.startMs, metrics.endMs, 'future', 7, metrics.pxPerMs)
  assert.equal(past.endMs, initial.endMs)
  assert.equal(past.addedWidth, 7 * 86400000 * metrics.pxPerMs)
  assert.equal(future.startMs, initial.startMs)
  assert.equal(future.addedWidth, 0)
})

test('history merge is idempotent and keeps the newest row by id', () => {
  const first = [{ id: 1, started_at: '2026-12-19T00:00:00Z', title: 'old' }]
  const merged = schedule.mergeSessions(first, [
    { id: 1, started_at: '2026-12-19T00:00:00Z', title: 'new' },
    { id: 2, started_at: '2026-12-18T00:00:00Z', title: 'other' }
  ])
  assert.equal(merged.length, 2)
  assert.equal(merged.find(item => item.id === 1).title, 'new')
  assert.equal(schedule.mergeSessions(merged, merged).length, 2)
})
