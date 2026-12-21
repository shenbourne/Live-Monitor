const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const root = path.join(__dirname, '..', 'pages', 'sessions')
const js = fs.readFileSync(path.join(root, 'sessions.js'), 'utf8')
const wxml = fs.readFileSync(path.join(root, 'sessions.wxml'), 'utf8')

test('mini-program overview exposes live streamer cards from summary state', () => {
  assert.match(js, /liveStreamers: \[\]/)
  assert.match(js, /streamers\?proxy_images=1/)
  assert.match(js, /filter\(item => item\.live_status === 'live'\)/)
  assert.match(js, /liveStreamers/)
  for (const text of ['正在直播', '直播中', 'live-card', 'live-title', 'openLive']) assert.ok(wxml.includes(text), text)
})
