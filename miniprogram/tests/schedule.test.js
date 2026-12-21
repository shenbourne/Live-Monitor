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

test('density metrics keep readable day widths on a narrow viewport', () => {
  const viewport = 240
  for (const [range, days, minimumDayWidth, minimumTickSpacing] of [
    ['1d', 1, 624, 52],
    ['3d', 3, 216, 52],
    ['7d', 7, 96, 52],
  ]) {
    const initial = schedule.initialTimelineRange(range, new Date('2026-12-20T12:00:00Z'))
    const metrics = schedule.timelineMetrics(range, initial.startMs, initial.endMs, viewport)
    const dayWidth = days * 86400000 * metrics.pxPerMs
    assert.ok(dayWidth >= minimumDayWidth)
    const tickHours = range === '1d' ? 2 : range === '3d' ? 6 : 24
    assert.ok(dayWidth / (24 / tickHours) >= minimumTickSpacing)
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

test('mini-program midnight ticks, non-midnight lines and now position share exact boundaries', () => {
  const now = new Date(2026, 11, 21, 14, 37, 12)
  for (const range of ['1d', '3d', '7d']) {
    const initial = schedule.initialTimelineRange(range, now)
    const ticks = schedule.buildDensityTicks(range, initial.startMs, initial.endMs)
    const midnight = new Date(2026, 11, 22, 0, 0, 0).getTime()
    const boundary = ticks.find(tick => tick.at === new Date(midnight).toISOString())
    assert.ok(boundary)
    assert.equal(boundary.midnight, true)
    assert.equal(boundary.label, range === '7d' ? '周二' : '00:00')
    assert.ok(Math.abs(boundary.left - (midnight - initial.startMs) / (initial.endMs - initial.startMs) * 100) < 1e-9)
    if (range !== '7d') {
      const noon = ticks.find(tick => tick.at === new Date(2026, 11, 22, 12, 0, 0).toISOString())
      assert.equal(noon.midnight, false)
      assert.ok(Math.abs(noon.left - (Date.parse(noon.at) - initial.startMs) / (initial.endMs - initial.startMs) * 100) < 1e-9)
    }
    assert.ok(ticks.every(tick => tick.left >= 0 && tick.left <= 100))
  }
  const start = new Date(2026, 11, 21, 0, 0, 0).getTime()
  const end = new Date(2026, 11, 22, 0, 0, 0).getTime()
  assert.equal(schedule.timelineNowPosition(start - 1, start, end), null)
  assert.equal(schedule.timelineNowPosition(end + 1, start, end), null)
  assert.equal(schedule.timelineNowPosition(start, start, end), 0)
  assert.equal(schedule.timelineNowPosition(end, start, end), 100)
  assert.ok(Math.abs(schedule.timelineNowPosition(start + 3600001, start, end) - 1 / 24 * 100) < 1e-5)
})

test('mini-program calendar heatmap keeps local natural days and shades active dates', () => {
  const now = new Date(2026, 11, 21, 12, 0, 0)
  const local = (y, m, d, h) => new Date(y, m - 1, d, h).toISOString()
  const rows = [
    { started_at: local(2026, 12, 20, 23), ended_at: local(2026, 12, 21, 1) },
    { started_at: local(2026, 12, 20, 9), ended_at: local(2026, 12, 20, 10) },
  ]
  const cells = schedule.buildScheduleHeatmap(rows, '7d', now).flatMap(week => week.cells).filter(cell => !cell.padding)
  assert.equal(cells.length, 7)
  const day20 = cells.find(cell => cell.key === '2026-12-20')
  const day21 = cells.find(cell => cell.key === '2026-12-21')
  assert.equal(day20.value, 4)
  assert.equal(day21.value, 1)
  assert.ok(day20.opacity > day21.opacity)
  assert.equal(cells.find(cell => cell.key === '2026-12-19').value, 0)
  assert.equal(cells.find(cell => cell.key === '2026-12-19').opacity, 1)
  assert.equal(schedule.buildScheduleHeatmap(rows, '30d', now).flatMap(week => week.cells).filter(cell => !cell.padding).length, 30)
  assert.equal(schedule.buildScheduleHeatmap([{ started_at: local(2026, 1, 2, 10), ended_at: local(2026, 1, 2, 11) }], 'all', now).flatMap(week => week.cells).filter(cell => !cell.padding)[0].key, '2026-01-02')
})

test('mini-program progress overlays daily times on a single 24-hour track', () => {
  const now = new Date(2026, 11, 21, 12, 0, 0)
  const local = (y, m, d, h, min = 0) => new Date(y, m - 1, d, h, min).toISOString()
  const overnight = { started_at: local(2026, 12, 19, 23, 10), ended_at: local(2026, 12, 20, 1, 25) }
  assert.deepEqual(schedule.dayProgressTrack(overnight, now), {
    segments: [{ left: '96.528%', width: '3.472%' }, { left: '0.000%', width: '5.903%' }],
    label: '24 小时直播时段，跨日按每日时刻合并：2026-12-19 23:10:00 至 2026-12-20 01:25:00',
  })
  const endsAtMidnight = { ...overnight, ended_at: local(2026, 12, 20, 0) }
  assert.deepEqual(schedule.dayProgressTrack(endsAtMidnight, now).segments, [{ left: '96.528%', width: '3.472%' }])
  const startsAtMidnight = { ...overnight, started_at: local(2026, 12, 20, 0) }
  assert.deepEqual(schedule.dayProgressTrack(startsAtMidnight, now).segments, [{ left: '0.000%', width: '5.903%' }])

  const multiDay = { started_at: local(2026, 12, 19, 23, 10), ended_at: local(2026, 12, 22, 1, 25) }
  assert.deepEqual(schedule.dayProgressTrack(multiDay, now).segments, [{ left: '0.000%', width: '100.000%' }])
  for (const minute of [10, 25]) {
    const fullDay = { ...overnight, ended_at: local(2026, 12, 20, 23, minute) }
    assert.deepEqual(schedule.dayProgressTrack(fullDay, now).segments, [{ left: '0.000%', width: '100.000%' }])
  }

  const live = { started_at: local(2026, 12, 20, 23, 10), ended_at: null }
  assert.deepEqual(schedule.dayProgressTrack(live, now), {
    segments: [{ left: '96.528%', width: '3.472%' }, { left: '0.000%', width: '50.000%' }],
    label: '24 小时直播时段，跨日按每日时刻合并：2026-12-20 23:10:00 至 2026-12-21 12:00:00（直播中）',
  })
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
