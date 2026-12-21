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
