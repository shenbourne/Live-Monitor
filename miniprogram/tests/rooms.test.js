const assert = require('node:assert/strict')
const { test } = require('node:test')
const { roomStatus } = require('../utils/format')

const live = { enabled: true, live_status: 'live', health_status: 'healthy', live_started_at: '2020-01-01T00:00:00Z' }

test('stale live rooms show a warning in place of the running duration', () => {
  const warning = { label: '上次直播 · 检测受限', tone: 'restricted' }
  for (const health_status of ['auth_required', 'rate_limited']) {
    assert.deepEqual(roomStatus({ ...live, health_status }), warning)
    assert.deepEqual(roomStatus(live, { health_status }), warning)
  }
  assert.deepEqual(roomStatus(live, { health_status: 'degraded', backoff_until: '2030-01-01T00:00:00Z' }), warning)
})

test('healthy live, offline and paused states keep their labels', () => {
  const status = roomStatus(live)
  assert.equal(status.tone, 'online')
  assert.match(status.label, /^直播中 \d+ 小时 \d+ 分钟$/)
  assert.deepEqual(roomStatus({ ...live, live_status: 'offline', health_status: 'rate_limited' }), { label: '未开播', tone: '' })
  assert.deepEqual(roomStatus({ ...live, enabled: false }), { label: '监控已暂停', tone: '' })
})
