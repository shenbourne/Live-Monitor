const api = require('../../utils/request')
const format = require('../../utils/format')
const roomView = require('../../utils/room-view')
const schedule = require('../../utils/schedule')

const ranges = [{ key: '7d', label: '近7天' }, { key: '30d', label: '近30天' }, { key: 'all', label: '全部' }]
const weekdays = ['一', '二', '三', '四', '五', '六', '日']

function pad(value) { return String(value).padStart(2, '0') }
function monthDay(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : (date.getMonth() + 1) + '月' + date.getDate() + '日'
}
function clockLabel(value) { return pad(new Date(value).getHours()) + ':' + pad(new Date(value).getMinutes()) }

Page({
  data: {
    id: '', room: null, sessions: [], ranges, range: 'all', recordView: 'list', weekdays,
    heatmapLegend: [0.25, 0.5, 0.75, 1],
    anchor: null, stats: null, heatmap: [], records: [], monthGrid: null, selectedDay: null,
    detail: null, edit: null, busy: false, error: '',
    coverSrc: '', avatarSrc: '', coverSource: 'placeholder', avatarSource: 'placeholder'
  },
  onLoad(options) {
    this.setData({ id: options.id || '' })
    this.refresh()
  },
  onShow() {
    if (this._clock) return
    this._clock = setInterval(() => {
      if (this._rows) this.applyRows(this._rows, new Date())
    }, 15000)
  },
  onHide() { this.clearClock() },
  onUnload() { this.clearClock() },
  clearClock() {
    if (this._clock) clearInterval(this._clock)
    this._clock = null
  },
  async onPullDownRefresh() { try { await this.refresh() } finally { wx.stopPullDownRefresh() } },
  async loadSessions(id, now) {
    const limit = 2000
    const query = [
      'streamer_id=' + encodeURIComponent(id),
      'start_at=1970-01-01T00%3A00%3A00.000%2B00%3A00',
      'end_at=' + encodeURIComponent(schedule.formatApiDateTime(now)),
      'limit=' + limit
    ].join('&')
    const rows = []
    for (let offset = 0; ; offset += limit) {
      const page = await api.request('/api/v1/sessions?' + query + (offset ? '&offset=' + offset : ''))
      rows.push(...page)
      if (page.length < limit) return rows
    }
  },
  async refresh() {
    if (!this.data.id) return
    try {
      const now = new Date()
      const [room, rows] = await Promise.all([
        api.request('/api/v1/streamers/' + this.data.id + '?proxy_images=1'),
        this.loadSessions(this.data.id, now)
      ])
      const card = format.roomCard(room, null, api.imageUrl, now)
      const anchor = this.data.anchor ? new Date(this.data.anchor) : now
      const status = format.roomStatus(room)
      this.setData({
        room: { ...card, status, statusLabel: room.live_status === 'live' ? status.label : '未开播' },
        anchor: anchor.toISOString(),
        coverSrc: card.coverSrc, avatarSrc: card.avatarSrc, coverSource: card.coverSource, avatarSource: card.avatarSource, error: ''
      })
      this.applyRows(rows, now)
    } catch (error) { this.setData({ error: error.message }) }
  },
  applyRows(rows, now = new Date()) {
    const filtered = schedule.filterHistorySessions(rows, this.data.range, now)
    const summary = schedule.historyStats(filtered, now)
    const stats = {
      count: summary.count,
      totalLabel: format.duration(summary.totalSeconds),
      averageLabel: format.duration(summary.averageSeconds),
      longestLabel: summary.count ? format.duration(summary.longestSeconds) : '—',
      longestDate: summary.count ? monthDay(summary.longestStartedAt) : ''
    }
    const heatmap = schedule.buildScheduleHeatmap(filtered, this.data.range, now)
    const records = filtered.map(session => {
      const live = !session.ended_at
      const progress = schedule.dayProgressTrack(session, now)
      const color = format.platformInfo(session.platform).color
      return {
        ...session,
        live,
        dateLabel: monthDay(session.started_at),
        startLabel: clockLabel(session.started_at),
        endLabel: session.ended_at ? clockLabel(session.ended_at) : '现在',
        durationLabel: format.duration(schedule.sessionDurationSeconds(session, now)),
        color,
        progressLabel: progress.label,
        progress: progress.segments.map(segment => ({
          ...segment,
          style: 'left:' + segment.left + ';width:' + segment.width + ';background:' + color
        }))
      }
    })
    const anchor = this.data.anchor ? new Date(this.data.anchor) : now
    this._rows = rows
    this.setData({
      sessions: filtered,
      stats,
      heatmap,
      records,
      monthGrid: this.decorateMonth(schedule.buildMonthGrid(anchor, filtered, { now })),
      selectedDay: null
    })
  },
  decorateMonth(grid) {
    return Object.assign({}, grid, {
      weeks: grid.weeks.map(week => week.map(day => ({ ...day, label: day.date.getDate(), total: day.count ? format.duration(day.totalSeconds) : '' })))
    })
  },
  chooseRange(event) {
    const range = event.currentTarget.dataset.range
    this.setData({ range, selectedDay: null })
    this.applyRows(this._rows || this.data.sessions, new Date())
  },
  chooseView(event) { this.setData({ recordView: event.currentTarget.dataset.view }) },
  shiftPeriod(event) {
    const amount = Number(event.currentTarget.dataset.amount)
    const anchor = new Date(this.data.anchor || Date.now())
    anchor.setDate(1)
    anchor.setMonth(anchor.getMonth() + amount)
    this.setData({ anchor: anchor.toISOString(), selectedDay: null })
    this.applyRows(this._rows || this.data.sessions, new Date())
  },
  thisMonth() {
    this.setData({ anchor: new Date().toISOString(), selectedDay: null })
    this.applyRows(this._rows || this.data.sessions, new Date())
  },
  selectDay(event) {
    const key = event.currentTarget.dataset.key
    const day = (this.data.monthGrid.days || []).find(item => item.key === key)
    this.setData({ selectedDay: day || null })
  },
  openDetail(event) {
    const id = event.currentTarget.dataset.id
    const detail = this.data.sessions.find(item => String(item.id) === String(id))
    if (detail) this.setData({ detail })
  },
  closeDetail() { this.setData({ detail: null }) },
  copyRoom() {
    if (this.data.room && this.data.room.room_url) {
      wx.setClipboardData({ data: this.data.room.room_url, success: () => wx.showToast({ title: '已复制直播间链接' }) })
    }
  },
  async check() {
    if (this.data.busy || !this.data.room) return
    this.setData({ busy: true })
    try {
      const result = await api.request('/api/v1/streamers/' + this.data.id + '/check', { method: 'POST' })
      wx.showToast({ title: result.error_message || '检测完成', icon: result.error_message ? 'none' : 'success' })
      await this.refresh()
    } catch (error) { this.setData({ error: error.message }) } finally { this.setData({ busy: false }) }
  },
  async toggle() {
    if (this.data.busy || !this.data.room) return
    this.setData({ busy: true })
    try {
      await api.request('/api/v1/streamers/' + this.data.id, { method: 'PUT', data: { enabled: !this.data.room.enabled } })
      await this.refresh()
    } catch (error) { this.setData({ error: error.message }) } finally { this.setData({ busy: false }) }
  },
  openEdit() {
    const room = this.data.room || {}
    this.setData({ edit: { alias: room.alias || '', group_name: room.group_name || '', notify_enabled: Boolean(room.notify_enabled) } })
  },
  closeEdit() { if (!this.data.busy) this.setData({ edit: null }) },
  input(event) { this.setData({ ['edit.' + event.currentTarget.dataset.field]: event.detail.value }) },
  notify(event) { this.setData({ 'edit.notify_enabled': event.detail.value }) },
  async saveEdit() {
    if (this.data.busy || !this.data.edit) return
    this.setData({ busy: true })
    try {
      await api.request('/api/v1/streamers/' + this.data.id, { method: 'PUT', data: this.data.edit })
      this.setData({ edit: null })
      await this.refresh()
    } catch (error) { this.setData({ error: error.message }) } finally { this.setData({ busy: false }) }
  },
  async remove() {
    if (this.data.busy) return
    const result = await new Promise(resolve => wx.showModal({ title: '删除直播间', content: '确定删除此直播间？历史记录仍会保留。', success: resolve, fail: () => resolve({ confirm: false }) }))
    if (!result.confirm) return
    this.setData({ busy: true })
    try {
      await api.request('/api/v1/streamers/' + this.data.id, { method: 'DELETE' })
      wx.showToast({ title: '已删除' })
      wx.navigateBack()
    } catch (error) { this.setData({ error: error.message }); this.setData({ busy: false }) }
  },
  imageError(event) {
    const kind = event.currentTarget.dataset.kind
    const next = roomView.nextImageState({ coverSrc: this.data.coverSrc, avatarUrl: this.data.avatarSrc, coverSource: this.data.coverSource, avatarSrc: this.data.avatarSrc, avatarSource: this.data.avatarSource }, kind)
    this.setData({ coverSrc: next.coverSrc, coverSource: next.coverSource, avatarSrc: next.avatarSrc, avatarSource: next.avatarSource })
  },
  noop() {}
})
