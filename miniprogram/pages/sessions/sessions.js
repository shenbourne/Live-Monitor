const api = require('../../utils/request')
const format = require('../../utils/format')
const schedule = require('../../utils/schedule')

const rangeOptions = [{ key: '24h', name: '24小时' }, { key: '3d', name: '3天' }, { key: '7d', name: '7天' }]

Page({
  data: {
    platforms: [], platformOptions: [{ key: '', name: '全部平台' }], streamerOptions: [{ id: '', name: '全部主播' }],
    platform: '', streamerId: '', sessions: [], lanes: [], ticks: [], window: null, timelineWidth: 2880,
    currentPosition: 0, range: '24h', rangeOptions, total: 0, live: 0, alerts: 0, error: '', selected: null
  },
  onShow() { this.refresh() },
  async onPullDownRefresh() { try { await this.refresh() } finally { wx.stopPullDownRefresh() } },
  async refresh() {
    const window = schedule.getTimeWindow(this.data.range)
    const query = `?start_at=${encodeURIComponent(window.startAt)}&end_at=${encodeURIComponent(window.endAt)}&limit=500`
    try {
      const [summary, rows] = await Promise.all([
        api.request('/api/v1/status/summary'),
        api.request('/api/v1/sessions' + query)
      ])
      const labels = { healthy: '正常', degraded: '异常', auth_required: '需要认证', rate_limited: '检测限流' }
      const platforms = Object.keys(format.platforms).map(key => {
        const item = summary.platforms[key] || {}
        return { key, name: format.platforms[key].name, color: format.platforms[key].color, total: item.total || 0, live: item.live || 0, health: labels[item.health_status] || '未知', lastError: item.last_error || '', backoff: item.backoff_until ? format.full(item.backoff_until) : '' }
      })
      const sessions = rows.map(item => this.decorate(item, window))
      const filtered = sessions.filter(item => (!this.data.platform || item.platform === this.data.platform) && (!this.data.streamerId || String(item.streamer_id) === String(this.data.streamerId)))
      const streamers = [{ id: '', name: '全部主播' }, ...schedule.mapLanes(sessions).map(item => ({ id: item.streamer_id, name: item.name }))]
      const lanes = schedule.mapLanes(filtered).map(lane => ({ ...lane, sessions: lane.sessions.map(item => this.decorate(item, window)) }))
      this.setData({
        platforms, sessions, lanes, streamerOptions: streamers, platformOptions: [{ key: '', name: '全部平台' }, ...platforms],
        window, ticks: schedule.buildTicks(window, this.data.range === '24h' ? 1 : 6),
        currentPosition: schedule.currentTimePosition(window),
        timelineWidth: this.data.range === '24h' ? 2880 : this.data.range === '3d' ? 4320 : 6720,
        total: summary.total || 0, live: summary.live || 0, alerts: summary.alerts || 0, error: ''
      })
    } catch (error) { this.setData({ error: error.message }) }
  },
  decorate(item, window) {
    const position = schedule.calculateGanttPosition(item, window)
    const info = format.platforms[item.platform] || {}
    return { ...item, platformName: info.name || item.platform, color: info.color || '#71847a', start: format.full(item.started_at), end: item.ended_at ? format.full(item.ended_at) : '直播中', duration: item.duration_seconds != null ? format.duration(item.duration_seconds) : format.since(item.started_at), position, style: `left:${position.left}%;width:${Math.max(position.width, .35)}%;background:${info.color || '#71847a'}` }
  },
  chooseRange(event) { const range = event.currentTarget.dataset.range; if (range !== this.data.range) { this.setData({ range }); this.refresh() } },
  choosePlatform(event) { this.setData({ platform: this.data.platformOptions[event.detail.value].key }); this.refresh() },
  chooseStreamer(event) { this.setData({ streamerId: this.data.streamerOptions[event.detail.value].id }); this.refresh() },
  goNow() { this.setData({ range: '24h' }); this.refresh() },
  openDetail(event) {
    const selected = this.data.sessions.find(item => String(item.id) === String(event.currentTarget.dataset.id))
    if (selected) this.setData({ selected })
  },
  closeDetail() { this.setData({ selected: null }) },
  noop() {},
  openHistory() { if (this.data.selected) wx.navigateTo({ url: '/pages/room-history/room-history?id=' + this.data.selected.streamer_id }) },
  openLane(event) { wx.navigateTo({ url: '/pages/room-history/room-history?id=' + event.currentTarget.dataset.id }) }
})
