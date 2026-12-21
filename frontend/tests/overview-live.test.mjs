import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'

const overview = fs.readFileSync(new URL('../src/views/OverviewView.vue', import.meta.url), 'utf8')
const card = fs.readFileSync(new URL('../src/components/StreamerCard.vue', import.meta.url), 'utf8')

test('overview renders live cards only when live rows exist', () => {
  assert.match(overview, /const liveStreamers = computed\(\(\) =>/)
  assert.match(overview, /summary\.value\?\.live_streamers/)
  assert.match(overview, /\/streamers\?proxy_images=1/)
  assert.match(overview, /<section v-if="loading \|\| liveStreamers\.length" class="stack sm">/)
  assert.match(overview, /<div v-else class="stream-grid">/)
  assert.doesNotMatch(overview, /当前没有正在直播的主播/)
})

test('overview cards keep image, platform, title and elapsed duration entry points', () => {
  assert.match(card, /props\.streamer\.cover_proxy_url/)
  assert.match(card, /props\.streamer\.cover_url/)
  assert.match(card, /@error="onCoverError"/)
  assert.match(card, /PlatformBadge/)
  assert.match(card, /elapsed/)
  assert.match(card, /streamer\.title/)
  assert.match(card, /进入直播间/)
})
