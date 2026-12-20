const api = require('../../utils/request')
const format = require('../../utils/format')
const roomView = require('../../utils/room-view')
const schedule = require('../../utils/schedule')

const tabs = [{ key: 'summary', name: '概览' }, { key: 'list', name: '列表' }, { key: 'three', name: '三日' }, { key: 'week', name: '周' }, { key: 'month', name: '月' }]

Page({
  data: {
    id: '', room: null, sessions: [], tabs, view: 'summary', anchor: null, stats: null,
    threeDays: [], weekDays: [], monthGrid: null, detail: null, edit: null, busy: false,
    error: '', coverSrc: '', avatarSrc: '', coverSource: 'placeholder', avatarSource: 'placeholder'
  },
  onLoad(options) {
    this.setData({ id: options.id || '' })
    this.refresh()
  },
  async onPullDownRefresh() { try { await this.refresh() } finally { wx.stopPullDownRefresh() } },
  async refresh() {
    if (!this.data.id) return
    try {
      const [room, rows] = await Promise.all([
        api.request('/api/v1/streamers/' + this.data.id + '?proxy_images=1'),
        api.request('/api/v1/sessions?streamer_id=' + encodeURIComponent(this.data.id) + '&limit=2000')
      ])
      const card = format.roomCard(room, null, api.imageUrl)
      const anchor = this.data.anchor ? new Date(this.data.anchor) : new Date()
      this.setData({
        room: { ...card, status: format.roomStatus(room) },
        sessions: rows,
        anchor: anchor.toISOString(),
        stats: schedule.overviewStats(rows),
        threeDays: schedule.buildThreeDayGrid(anchor, rows).map(day => this.decorateDay(day)),
        weekDays: schedule.buildWeekGrid(anchor, rows).map(day => this.decorateDay(day)),
        monthGrid: this.decorateMonth(schedule.buildMonthGrid(anchor, rows)),
        coverSrc: card.coverSrc, avatarSrc: card.avatarSrc, coverSource: card.coverSource, avatarSource: card.avatarSource, error: ''
      })
    } catch (error) { this.setData({ error: error.message }) }
  },
  decorateDay(day) {
    return { ...day, pieces: day.pieces.map(piece => ({ ...piece, style: `top:${piece.top}%;height:${piece.height}%` })) }
  },
  decorateMonth(grid) {
    return { ...grid, weeks: grid.weeks.map(week => week.map(day => ({ ...day, label: day.date.getDate(), total: format.duration(day.totalSeconds) }))) }
  },
  chooseView(event) {
    this.setData({ view: event.currentTarget.dataset.view })
    if (event.currentTarget.dataset.view !== 'summary') this.refresh()
  },
  shiftPeriod(event) {
    const amount = Number(event.currentTarget.dataset.amount)
    const anchor = new Date(this.data.anchor || Date.now())
    if (this.data.view === 'month') anchor.setMonth(anchor.getMonth() + amount)
    else if (this.data.view === 'week') anchor.setDate(anchor.getDate() + amount * 7)
    else anchor.setDate(anchor.getDate() + amount * (this.data.view === 'three' ? 3 : 1))
    this.setData({ anchor: anchor.toISOString() })
    this.refresh()
  },
  today() { this.setData({ anchor: new Date().toISOString() }); this.refresh() },
  selectDay(event) {
    const key = event.currentTarget.dataset.key
    const day = (this.data.monthGrid.days || []).find(item => item.key === key)
    if (day) this.setData({ selectedDay: day })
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
