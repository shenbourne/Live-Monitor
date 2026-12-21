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
  assert.match(card, /<RouterLink class="streamer-history-link" :to="`\/rooms\/\$\{streamer\.id\}\/history`"/)
  assert.match(card, /<a class="streamer-cover"/)
  assert.ok(card.indexOf('streamer-history-link') < card.indexOf('</RouterLink>'))
  assert.ok(card.indexOf('</RouterLink>') < card.indexOf('class="streamer-footer"'))
  assert.match(card, /<a class="btn primary xs" :href="streamer\.room_url"/)
  assert.match(card, /\.streamer-history-link:focus-visible/)
})

test('overview gantt header and track share the same ticks including thicker midnight separators', () => {
  assert.match(overview, /const timeTicks = computed\(\(\) => buildDensityTicks\(bounds\.value, density\.value\)\)/)
  assert.match(overview, /class="time-tick timeline-line" :class="\{ midnight: tick\.midnight \}"/)
  assert.match(overview, /<div class="gantt-track"[^>]*aria-hidden="true">\s*<div v-for="tick in timeTicks"[^>]*class="timeline-line" :class="\{ midnight: tick\.midnight \}"/)
  assert.match(overview, /\.timeline-line\.midnight \{ border-left-width: 2px;/)
  assert.match(overview, /timelineNowOffset\(now\.value, bounds\.value\)/)
  assert.match(overview, /<div v-if="nowOffset !== null" class="now-line header-now-line" :style="\{ left: `\$\{nowOffset\}px` \}" \/>/)
  assert.match(overview, /\.header-now-line \{ top: 0; bottom: -2px; \}/)
  assert.match(overview, /\.time-tick \{ z-index: 4; \}/)
  assert.ok(overview.indexOf('class="now-line header-now-line"') < overview.indexOf('class="time-tick timeline-line"'))
  assert.doesNotMatch(overview, /--grid-step/)
})

test('history view defaults to all and keeps centered stats with an accent-primary room button', () => {
  const history = fs.readFileSync(new URL('../src/views/StreamerHistoryView.vue', import.meta.url), 'utf8')
  assert.match(history, /const range = ref<HistoryRange>\('all'\)/)
  assert.match(history, /<button type="button" class="btn primary sm"[^>]*@click="openRoom"/)
  assert.match(history, /\.stats-strip \{ display: flex; justify-content: center;/)
  assert.match(history, /\.range-switch \{ display: inline-flex; justify-self: start;/)
  assert.match(history, /\.heatmap-layout \{[^}]*grid-template-columns: max-content minmax\(0, 1fr\)/)
  assert.match(history, /\.heatmap \{ display: flex;[^}]*min-width: 0;[^}]*overflow-x: auto;/)
  const weekdayMarkup = history.indexOf('class="heatmap-weekdays"')
  const heatmapMarkup = history.indexOf('class="heatmap"', weekdayMarkup)
  assert.ok(weekdayMarkup > 0 && heatmapMarkup > weekdayMarkup, 'weekday labels must sit outside the heatmap scroller')
  const weekdayCss = history.match(/\.heatmap-weekdays \{[^}]*\}/)?.[0] || ''
  assert.match(weekdayCss, /white-space: nowrap/)
  assert.doesNotMatch(weekdayCss, /position: sticky/)
  assert.match(history, /heatmap-legend/)
  assert.match(history, /class="day-progress" role="img" :aria-label="progress\.label" :title="progress\.label">\s*<span v-for="segment in progress\.segments"/)
  assert.doesNotMatch(history, /class="day-progress-date"/)
  assert.doesNotMatch(history, /数据不足/)
})
