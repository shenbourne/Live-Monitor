const api = require('../../utils/request')
const format = require('../../utils/format')
const schedule = require('../../utils/schedule')

const rangeOptions = [
  { key: '1d', name: '1天/屏' },
  { key: '3d', name: '3天/屏' },
  { key: '7d', name: '7天/屏' }
]

Page({
  data: {
    platforms: [], platformOptions: [{ key: '', name: '全部平台' }], streamerOptions: [{ id: '', name: '全部主播' }],
    sessions: [], lanes: [], ticks: [], rangeStartMs: 0, rangeEndMs: 0, viewportWidth: 1, timelineWidth: 1, gridStep: 1,
    currentPosition: 0, currentScrollLeft: 0, range: '7d', rangeOptions, platform: '', streamerId: '',
    total: 0, live: 0, alerts: 0, error: '', selected: null, expanding: false, pendingScrollLeft: 0
  },

  onShow() { this.refresh() },

  async onPullDownRefresh() {
    try { await this.refresh() } finally { wx.stopPullDownRefresh() }
  },

  measureViewport(callback) {
    const fallback = () => {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      callback(Math.max(1, info.windowWidth - 170 * (info.windowWidth / 750)))
    }
    const query = wx.createSelectorQuery().in(this)
    query.select('.timeline-scroll').boundingClientRect(rect => {
      if (rect && rect.width) callback(rect.width)
      else fallback()
    }).exec()
  },

  refresh() {
    return new Promise(resolve => this.measureViewport(viewportWidth => {
      const initial = schedule.initialTimelineRange(this.data.range, new Date())
      this.currentScrollLeft = 0
      this.setData({ viewportWidth, rangeStartMs: initial.startMs, rangeEndMs: initial.endMs }, async () => {
        await this.loadRange({ reset: true, centerNow: true })
        resolve()
      })
    }))
  },

  async loadRange({ reset = false, centerNow = false, requestStartMs, requestEndMs } = {}) {
    const metrics = schedule.timelineMetrics(this.data.range, this.data.rangeStartMs, this.data.rangeEndMs, this.data.viewportWidth)
    const queryStartMs = requestStartMs == null ? metrics.startMs : requestStartMs
    const queryEndMs = requestEndMs == null ? metrics.endMs : requestEndMs
    const query = [
      `start_at=${encodeURIComponent(new Date(queryStartMs).toISOString())}`,
      `end_at=${encodeURIComponent(new Date(queryEndMs).toISOString())}`,
      'limit=2000'
    ]
    if (this.data.platform) query.push(`platform=${encodeURIComponent(this.data.platform)}`)
    if (this.data.streamerId) query.push(`streamer_id=${encodeURIComponent(this.data.streamerId)}`)
    try {
      const [summary, rows] = await Promise.all([
        api.request('/api/v1/status/summary'),
        api.request('/api/v1/sessions?' + query.join('&'))
      ])
      const labels = { healthy: '正常', degraded: '异常', auth_required: '需要认证', rate_limited: '检测限流' }
      const platforms = Object.keys(format.platforms).map(key => {
        const item = summary.platforms[key] || {}
        return { key, name: format.platforms[key].name, color: format.platforms[key].color, total: item.total || 0, live: item.live || 0, health: labels[item.health_status] || '未知', lastError: item.last_error || '', backoff: item.backoff_until ? format.full(item.backoff_until) : '' }
      })
      const merged = reset ? schedule.mergeSessions([], rows) : schedule.mergeSessions(this.data.sessions, rows)
      const filtered = merged.filter(item => (!this.data.platform || item.platform === this.data.platform) && (!this.data.streamerId || String(item.streamer_id) === String(this.data.streamerId)))
      const streamers = [{ id: '', name: '全部主播' }, ...schedule.mapLanes(merged).map(item => ({ id: item.streamer_id, name: item.name }))]
      const lanes = schedule.mapLanes(filtered).map(lane => ({ ...lane, sessions: lane.sessions.map(item => this.decorate(item, metrics)) }))
      this.setData({
        platforms, sessions: merged, lanes, streamerOptions: streamers,
        platformOptions: [{ key: '', name: '全部平台' }, ...platforms],
        ticks: schedule.buildDensityTicks(this.data.range, metrics.startMs, metrics.endMs, this.data.viewportWidth),
        timelineWidth: metrics.timelineWidth, gridStep: metrics.gridStep, currentPosition: this.currentTimePosition(metrics),
        total: summary.total || 0, live: summary.live || 0, alerts: summary.alerts || 0, error: ''
      }, () => { if (centerNow) this.scrollToNow() })
    } catch (error) {
      this.setData({ error: error.message })
    }
  },

  decorate(item, metrics) {
    const position = this.position(item, metrics)
    const info = format.platforms[item.platform] || {}
    return { ...item, platformName: info.name || item.platform, color: info.color || '#71847a', start: format.full(item.started_at), end: item.ended_at ? format.full(item.ended_at) : '直播中', duration: item.duration_seconds != null ? format.duration(item.duration_seconds) : format.since(item.started_at), position, style: `left:${position.left}%;width:${Math.max(position.width, .35)}%;background:${info.color || '#71847a'}` }
  },

  position(item, metrics) {
    const start = new Date(item.started_at).getTime()
    const end = item.ended_at ? new Date(item.ended_at).getTime() : Date.now()
    const clippedStart = Math.max(start, metrics.startMs)
    const clippedEnd = Math.min(end, metrics.endMs)
    return { left: Math.max(0, (clippedStart - metrics.startMs) / Math.max(1, metrics.endMs - metrics.startMs) * 100), width: Math.max(0, (clippedEnd - clippedStart) / Math.max(1, metrics.endMs - metrics.startMs) * 100) }
  },

  currentTimePosition(metrics) {
    return Math.max(0, Math.min(100, (Date.now() - metrics.startMs) / Math.max(1, metrics.endMs - metrics.startMs) * 100))
  },

  chooseRange(event) {
    const range = event.currentTarget.dataset.range
    if (range === this.data.range) return
    const anchor = this.visibleAnchor()
    this.setData({ range }, async () => {
      await this.loadRange({ reset: true })
      this.scrollToTime(anchor)
    })
  },

  choosePlatform(event) {
    this.setData({ platform: this.data.platformOptions[event.detail.value].key }, () => this.loadRange({ reset: true }))
  },

  chooseStreamer(event) {
    this.setData({ streamerId: this.data.streamerOptions[event.detail.value].id }, () => this.loadRange({ reset: true }))
  },

  goNow() {
    const initial = schedule.initialTimelineRange(this.data.range, new Date())
    this.setData({ rangeStartMs: initial.startMs, rangeEndMs: initial.endMs }, () => this.loadRange({ reset: true, centerNow: true }))
  },

  onTimelineScroll(event) {
    const scrollLeft = event.detail.scrollLeft
    this.currentScrollLeft = scrollLeft
    if (Math.abs((this.data.pendingScrollLeft || 0) - scrollLeft) > 1) {
      this.setData({ pendingScrollLeft: scrollLeft })
    }
    if (this.data.expanding) return
    const metrics = schedule.timelineMetrics(this.data.range, this.data.rangeStartMs, this.data.rangeEndMs, this.data.viewportWidth)
    const maxScroll = Math.max(0, metrics.timelineWidth - this.data.viewportWidth)
    if (scrollLeft <= 80) this.expandTimeline('past', scrollLeft)
    else if (maxScroll - scrollLeft <= 80) this.expandTimeline('future', scrollLeft)
  },

  async expandTimeline(direction, scrollLeft) {
    if (this.data.expanding) return
    this.setData({ expanding: true })
    try {
      const metrics = schedule.timelineMetrics(this.data.range, this.data.rangeStartMs, this.data.rangeEndMs, this.data.viewportWidth)
      const expansion = schedule.expandTimelineRange(metrics.startMs, metrics.endMs, direction, Math.max(schedule.densityDays(this.data.range) * 2, 7), metrics.pxPerMs)
      const oldStartMs = metrics.startMs
      const oldEndMs = metrics.endMs
      await new Promise(resolve => this.setData(
        { rangeStartMs: expansion.startMs, rangeEndMs: expansion.endMs },
        resolve,
      ))
      await this.loadRange({
        requestStartMs: direction === 'past' ? expansion.startMs : oldEndMs,
        requestEndMs: direction === 'past' ? oldStartMs : expansion.endMs
      })
      const nextScrollLeft = direction === 'past' ? scrollLeft + expansion.addedWidth : scrollLeft
      this.currentScrollLeft = nextScrollLeft
      this.setData({ pendingScrollLeft: nextScrollLeft, currentScrollLeft: nextScrollLeft })
    } finally {
      this.setData({ expanding: false })
    }
  },
  visibleAnchor() {
    const metrics = schedule.timelineMetrics(this.data.range, this.data.rangeStartMs, this.data.rangeEndMs, this.data.viewportWidth)
    const scrollLeft = this.currentScrollLeft == null ? this.data.pendingScrollLeft : this.currentScrollLeft
    return metrics.startMs + (scrollLeft + this.data.viewportWidth / 2) / metrics.pxPerMs
  },

  scrollToTime(timeMs) {
    const metrics = schedule.timelineMetrics(this.data.range, this.data.rangeStartMs, this.data.rangeEndMs, this.data.viewportWidth)
    const scrollLeft = Math.max(0, (timeMs - metrics.startMs) * metrics.pxPerMs - this.data.viewportWidth * .8)
    this.currentScrollLeft = scrollLeft
    this.setData({ pendingScrollLeft: scrollLeft, currentScrollLeft: scrollLeft })
  },

  scrollToNow() { this.scrollToTime(Date.now()) },
  openDetail(event) {
    const selected = this.data.sessions.find(item => String(item.id) === String(event.currentTarget.dataset.id))
    if (selected) this.setData({ selected })
  },
  closeDetail() { this.setData({ selected: null }) },
  noop() {},
  openHistory() { if (this.data.selected) wx.navigateTo({ url: '/pages/room-history/room-history?id=' + this.data.selected.streamer_id }) },
  openLane(event) { wx.navigateTo({ url: '/pages/room-history/room-history?id=' + event.currentTarget.dataset.id }) }
})
