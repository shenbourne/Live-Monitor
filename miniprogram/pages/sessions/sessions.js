const api = require('../../utils/request')
const format = require('../../utils/format')
const roomView = require('../../utils/room-view')
const schedule = require('../../utils/schedule')

const rangeOptions = [
  { key: '1d', name: '1天' },
  { key: '3d', name: '3天' },
  { key: '7d', name: '7天' }
]

Page({
  data: {
    platforms: [], platformOptions: [{ key: '', name: '全部平台' }], groupOptions: [{ key: '', name: '全部分组' }], streamerOptions: [{ id: '', name: '全部主播' }],
    sessions: [], lanes: [], ticks: [], rangeStartMs: 0, rangeEndMs: 0, viewportWidth: 1, timelineWidth: 1,
    currentPosition: null, currentScrollLeft: 0, range: '7d', rangeOptions, platform: '', group: '', streamerId: '',
    total: 0, live: 0, alerts: 0, liveStreamers: [], error: '', selected: null, expanding: false, pendingScrollLeft: 0
  },

  onShow() {
    this.refresh()
    this._clock = setInterval(() => this.setData({ currentPosition: this.currentTimePosition(this.data) }), 15000)
  },
  onHide() { clearInterval(this._clock) },
  onUnload() { clearInterval(this._clock) },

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
    this.streamerCache = null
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
      `start_at=${encodeURIComponent(schedule.formatApiDateTime(new Date(queryStartMs)))}`,
      `end_at=${encodeURIComponent(schedule.formatApiDateTime(new Date(queryEndMs)))}`,
      'limit=2000'
    ]
    if (this.data.platform) query.push(`platform=${encodeURIComponent(this.data.platform)}`)
    if (this.data.streamerId) query.push(`streamer_id=${encodeURIComponent(this.data.streamerId)}`)
    try {
      const streamersRequest = this.streamerCache ? Promise.resolve(this.streamerCache) : api.request('/api/v1/streamers?proxy_images=1')
      const [summary, rows, streamers] = await Promise.all([
        api.request('/api/v1/status/summary'),
        api.request('/api/v1/sessions?' + query.join('&')),
        streamersRequest
      ])
      this.streamerCache = streamers
      const labels = { healthy: '正常', degraded: '异常', auth_required: '需要认证', rate_limited: '检测限流' }
      const platforms = Object.keys(format.platforms).map(key => {
        const item = summary.platforms[key] || {}
        return { key, name: format.platforms[key].name, color: format.platforms[key].color, total: item.total || 0, live: item.live || 0, health: labels[item.health_status] || '未知', lastError: item.last_error || '', backoff: item.backoff_until ? format.full(item.backoff_until) : '' }
      })
      const streamerGroups = {}
      for (const streamer of streamers) {
        if (streamer.group_name) streamerGroups[String(streamer.id)] = streamer.group_name
      }
      const groupNames = [...new Set(streamers.map(item => item.group_name).filter(Boolean))].sort()
      const groupOptions = [{ key: '', name: '全部分组' }, ...groupNames.map(name => ({ key: name, name }))]
      const group = groupOptions.some(item => item.key === this.data.group) ? this.data.group : ''
      const streamerOptions = [{ id: '', name: '全部主播' }, ...streamers
        .filter(item => (!this.data.platform || item.platform === this.data.platform) && (!group || item.group_name === group))
        .map(item => ({ id: item.id, name: item.alias || item.nickname || item.room_id }))]
      const streamerId = this.data.streamerId && streamerOptions.some(item => String(item.id) === String(this.data.streamerId)) ? this.data.streamerId : ''
      const merged = reset ? schedule.mergeSessions([], rows) : schedule.mergeSessions(this.data.sessions, rows)
      const filtered = merged.filter(item =>
        (!this.data.platform || item.platform === this.data.platform)
        && (!group || streamerGroups[String(item.streamer_id)] === group)
        && (!streamerId || String(item.streamer_id) === String(streamerId)))
      const lanes = schedule.mapLanes(filtered).map(lane => ({ ...lane, sessions: lane.sessions.map(item => this.decorate(item, metrics)) }))
      const liveStreamers = streamers
        .filter(item => item.live_status === 'live')
        .map(item => format.roomCard(item, (summary.platforms || {})[item.platform], api.imageUrl))
      this.setData({
        platforms, sessions: merged, lanes, groupOptions, group, streamerOptions, streamerId,
        platformOptions: [{ key: '', name: '全部平台' }, ...platforms],
        ticks: schedule.buildDensityTicks(this.data.range, metrics.startMs, metrics.endMs),
        timelineWidth: metrics.timelineWidth, currentPosition: this.currentTimePosition(this.data),
        total: summary.total || 0, live: summary.live || 0, alerts: summary.alerts || 0, liveStreamers, error: ''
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

  currentTimePosition({ rangeStartMs, rangeEndMs }) {
    return schedule.timelineNowPosition(Date.now(), rangeStartMs, rangeEndMs)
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
    this.setData({ platform: this.data.platformOptions[event.detail.value].key, group: '', streamerId: '' }, () => this.loadRange({ reset: true }))
  },

  chooseGroup(event) {
    this.setData({ group: this.data.groupOptions[event.detail.value].key, streamerId: '' }, () => this.loadRange({ reset: true }))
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
  openLive(event) {
    wx.navigateTo({ url: '/pages/room-history/room-history?id=' + event.currentTarget.dataset.id })
  },
  imageError(event) {
    const id = event.currentTarget.dataset.id
    const kind = event.currentTarget.dataset.kind
    const liveStreamers = this.data.liveStreamers.map(item => item.id === id ? roomView.nextImageState(item, kind) : item)
    this.setData({ liveStreamers })
  },
  openDetail(event) {
    const selected = this.data.sessions.find(item => String(item.id) === String(event.currentTarget.dataset.id))
    if (selected) this.setData({ selected })
  },
  closeDetail() { this.setData({ selected: null }) },
  noop() {},
  openHistory() { if (this.data.selected) wx.navigateTo({ url: '/pages/room-history/room-history?id=' + this.data.selected.streamer_id }) },
  openLane(event) { wx.navigateTo({ url: '/pages/room-history/room-history?id=' + event.currentTarget.dataset.id }) }
})
