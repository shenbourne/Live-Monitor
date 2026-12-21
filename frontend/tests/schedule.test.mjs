import assert from 'node:assert/strict'
import test from 'node:test'
import {
  densityDays,
  initialTimelineRange,
  timelineBounds,
  buildDensityTicks,
  expandTimelineRange,
  mergeSessions,
  scrollLeftForTime,
  timeAtScrollLeft,
  sessionTimelinePosition,
  timelineNowOffset,
} from '../src/utils/schedule.ts'

test('web density fills exactly one, three, or seven days', () => {
  for (const [kind, days] of [['1d', 1], ['3d', 3], ['7d', 7]]) {
    const viewport = 900
    const range = initialTimelineRange(kind, new Date('2026-12-20T12:00:00Z'))
    const bounds = timelineBounds(range.startMs, range.endMs, kind, viewport)
    assert.equal(densityDays(kind), days)
    assert.ok(Math.abs((days * 86400000) * bounds.pxPerMs - viewport) < 1e-9)
  }
})

test('web narrow timeline keeps readable day widths for every density', () => {
  const viewport = 127
  for (const [kind, days, minimumDayWidth, minimumTickSpacing] of [
    ['1d', 1, 624, 52],
    ['3d', 3, 216, 52],
    ['7d', 7, 96, 52],
  ]) {
    const range = initialTimelineRange(kind, new Date('2026-12-20T12:00:00Z'))
    const bounds = timelineBounds(range.startMs, range.endMs, kind, viewport)
    const dayWidth = days * 86400000 * bounds.pxPerMs
    assert.ok(dayWidth >= minimumDayWidth, `${kind}: day width ${dayWidth}`)
    const tickHours = kind === '1d' ? 2 : kind === '3d' ? 6 : 24
    assert.ok(dayWidth / (24 / tickHours) >= minimumTickSpacing, `${kind}: tick labels would overlap`)
    const ticks = buildDensityTicks(bounds, kind)
    const labels = new Set(ticks.map(tick => tick.at))
    assert.equal(labels.size, ticks.length)
  }
})

test('web ticks and session positions adapt to density', () => {
  const range = initialTimelineRange('7d', new Date('2026-12-20T12:00:00Z'))
  const bounds = timelineBounds(range.startMs, range.endMs, '7d', 900)
  const ticks = buildDensityTicks(bounds, '7d')
  assert.ok(ticks.some(item => item.label.includes('周')))
  const position = sessionTimelinePosition(
    { started_at: '2026-12-19T00:00:00Z', ended_at: null },
    bounds,
    new Date('2026-12-20T12:00:00Z'),
  )
  assert.ok(position && position.width > 0 && position.live)
})

test('web anchor remains stable across density changes and now jump', () => {
  const range = initialTimelineRange('3d', new Date('2026-12-20T12:00:00Z'))
  const bounds = timelineBounds(range.startMs, range.endMs, '3d', 900)
  const scroll = scrollLeftForTime(Date.parse('2026-12-20T08:00:00Z'), bounds, 900, 220)
  const anchor = timeAtScrollLeft(scroll, bounds, 900, 220)
  assert.ok(Math.abs(anchor - Date.parse('2026-12-20T08:00:00Z')) < 1)
})

test('web past expansion adds compensating width and merge is idempotent', () => {
  const range = initialTimelineRange('1d', new Date('2026-12-20T12:00:00Z'))
  const bounds = timelineBounds(range.startMs, range.endMs, '1d', 900)
  const expansion = expandTimelineRange(range.startMs, range.endMs, 'past', 7, bounds.pxPerMs)
  assert.equal(expansion.addedWidth, 7 * 86400000 * bounds.pxPerMs)
  const rows = mergeSessions(
    [{ id: 1, started_at: '2026-12-19T00:00:00Z', title: 'old' }],
    [{ id: 1, started_at: '2026-12-19T00:00:00Z', title: 'new' }],
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0].title, 'new')
})

test('web midnight ticks, hour ticks, and now marker stay accurate across day boundaries', () => {
  const now = new Date(2026, 11, 21, 14, 37, 12)
  for (const kind of ['1d', '3d', '7d']) {
    const range = initialTimelineRange(kind, now)
    const bounds = timelineBounds(range.startMs, range.endMs, kind, 900)
    const ticks = buildDensityTicks(bounds, kind)
    const midnights = ticks.filter(tick => tick.midnight)
    assert.ok(midnights.length >= 7)
    for (const tick of ticks) {
      const date = new Date(tick.at)
      assert.ok(date >= bounds.start && date <= bounds.end)
      assert.equal(tick.midnight, date.getHours() === 0 && date.getMinutes() === 0)
      assert.ok(Math.abs(tick.offset - (date.getTime() - bounds.start.getTime()) * bounds.pxPerMs) < 1e-6)
      if (tick.midnight) {
        assert.equal(tick.time, '00:00')
        assert.equal(tick.date, `${date.getMonth() + 1}/${date.getDate()}`)
      } else assert.ok(date.getHours() % 2 === 0 && date.getMinutes() === 0)
    }
    const expectedMidnight = new Date(2026, 11, 21, 0, 0, 0).getTime()
    const boundary = midnights.find(tick => Date.parse(tick.at) === expectedMidnight)
    assert.ok(boundary)
    assert.equal(boundary.offset, (expectedMidnight - bounds.start.getTime()) * bounds.pxPerMs)
    const todayOffset = timelineNowOffset(expectedMidnight, bounds)
    const tomorrowOffset = timelineNowOffset(new Date(2026, 11, 22, 0, 0, 0).getTime(), bounds)
    assert.ok(timelineNowOffset(now.getTime(), bounds) > todayOffset)
    assert.ok(timelineNowOffset(now.getTime(), bounds) < tomorrowOffset)
    assert.ok(midnights.some(tick => Date.parse(tick.at) === new Date(2026, 11, 22, 0, 0, 0).getTime()))
  }
})

test('web now marker follows time, hides outside the timeline, and stays inside the current day', () => {
  const now = new Date(2026, 11, 21, 14, 37, 12)
  const range = initialTimelineRange('3d', now)
  const bounds = timelineBounds(range.startMs, range.endMs, '3d', 900)
  const beforeMidnight = new Date(2026, 11, 20, 23, 59, 59).getTime()
  const afterMidnight = new Date(2026, 11, 21, 0, 0, 1).getTime()
  assert.equal(timelineNowOffset(now.getTime(), bounds), (now.getTime() - bounds.start.getTime()) * bounds.pxPerMs)
  assert.ok(timelineNowOffset(afterMidnight, bounds) - timelineNowOffset(beforeMidnight, bounds) > 0)
  assert.equal(timelineNowOffset(bounds.start.getTime(), bounds), 0)
  assert.equal(timelineNowOffset(bounds.end.getTime(), bounds), (bounds.end.getTime() - bounds.start.getTime()) * bounds.pxPerMs)
  assert.equal(timelineNowOffset(bounds.start.getTime() - 1, bounds), null)
  assert.equal(timelineNowOffset(bounds.end.getTime() + 1, bounds), null)
})
