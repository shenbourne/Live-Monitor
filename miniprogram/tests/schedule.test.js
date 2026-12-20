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
