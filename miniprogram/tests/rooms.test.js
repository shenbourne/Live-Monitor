const assert = require('node:assert/strict')
const { test } = require('node:test')
const { roomStatus, roomCard } = require('../utils/format')
const { nextImageState } = require('../utils/room-view')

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

test('room cards map signed cover and avatar proxy URLs with a fallback placeholder', () => {
  const resolve = value => value ? 'https://live.example.com' + value : ''
  const card = roomCard({
    ...live,
    id: 7,
    platform: 'bilibili',
    room_id: '100',
    nickname: '主播',
    title: '测试直播',
    category: '游戏',
    viewer_count: 18,
    cover_proxy_url: '/api/v1/proxy/image?url=cover',
    avatar_proxy_url: '/api/v1/proxy/image?url=avatar',
    last_ended_at: '2020-01-02T03:04:00Z'
  }, undefined, resolve, '2020-01-03T00:00:00Z')
  assert.equal(card.coverSrc, 'https://live.example.com/api/v1/proxy/image?url=cover')
  assert.equal(card.avatarSrc, 'https://live.example.com/api/v1/proxy/image?url=avatar')
  assert.equal(card.coverSource, 'cover')
  assert.equal(card.initial, '主')
  assert.equal(card.status.label, '直播中 48 小时 0 分钟')
  assert.equal(card.endedLabel, '下播 01-02 11:04')

  const noImages = roomCard({ ...live, platform: 'douyin', room_id: '200', nickname: 'D' }, undefined, resolve)
  assert.equal(noImages.coverSrc, '')
  assert.equal(noImages.avatarSrc, '')
  assert.equal(noImages.coverSource, 'placeholder')
  assert.equal(noImages.avatarSource, 'placeholder')
})

test('cover binderror falls back once to avatar and then to placeholder', () => {
  const item = {
    coverSource: 'cover',
    coverSrc: 'https://live.example.com/api/v1/proxy/image?url=cover',
    avatarUrl: 'https://live.example.com/api/v1/proxy/image?url=avatar',
    avatarSrc: 'https://live.example.com/api/v1/proxy/image?url=avatar',
    avatarSource: 'avatar'
  }
  const avatarFallback = nextImageState(item, 'cover')
  assert.equal(avatarFallback.coverSource, 'avatar')
  assert.equal(avatarFallback.coverSrc, item.avatarUrl)
  const placeholder = nextImageState(avatarFallback, 'cover')
  assert.equal(placeholder.coverSource, 'placeholder')
  assert.equal(placeholder.coverSrc, '')
  assert.deepEqual(nextImageState(placeholder, 'cover'), placeholder)
  const avatarPlaceholder = nextImageState(item, 'avatar')
  assert.equal(avatarPlaceholder.avatarSource, 'placeholder')
  assert.equal(avatarPlaceholder.avatarSrc, '')
})

test('room card formatting covers restricted, offline, and paused states', () => {
  const resolve = value => value ? 'https://live.example.com' + value : ''
  const restricted = roomCard({
    ...live,
    platform: 'douyu',
    room_id: '301',
    nickname: '受限主播',
    health_status: 'rate_limited'
  }, undefined, resolve)
  assert.deepEqual(restricted.status, { label: '上次直播 · 检测受限', tone: 'restricted' })

  const offline = roomCard({
    ...live,
    platform: 'huya',
    room_id: '302',
    nickname: '未开播主播',
    live_status: 'offline',
    live_started_at: null
  }, undefined, resolve)
  assert.deepEqual(offline.status, { label: '未开播', tone: '' })

  const ended = roomCard({
    ...offline,
    room_id: '303',
    last_ended_at: '2020-01-01T01:02:00Z'
  }, undefined, resolve, '2020-01-01T02:00:00Z')
  assert.match(ended.status.label, /^下播 /)

  const paused = roomCard({
    ...live,
    platform: 'bilibili',
    room_id: '304',
    nickname: '暂停主播',
    enabled: false
  }, undefined, resolve)
  assert.deepEqual(paused.status, { label: '监控已暂停', tone: '' })
})
