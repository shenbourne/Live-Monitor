const api = require('../../utils/request')
const format = require('../../utils/format')
const roomView = require('../../utils/room-view')
const platformOptions = [{ key: '', name: '自动识别' }, ...Object.keys(format.platforms).map(key => ({ key, name: format.platforms[key].name }))]
const modes = [{ key: 'auto', name: '自动识别' }, { key: 'room_id', name: '房号' }, { key: 'uid', name: 'B站 UID' }, { key: 'douyin_id', name: '抖音号' }]
Page({
  data: { items: [], filtered: [], platform: '', group: '', platforms: platformOptions, modes, groups: ['全部分组'], checking: false, lastPoll: '尚无记录', modal: '', form: {}, platformIndex: 0, modeIndex: 0, error: '', saving: false },
  onShow() { this.refresh() },
  async onPullDownRefresh() {
    try {
      await this.checkAll()
    } finally {
      wx.stopPullDownRefresh()
    }
  },
  async refresh() {
    try {
      const [rows, summary] = await Promise.all([api.request('/api/v1/streamers?proxy_images=1'), api.request('/api/v1/status/summary')])
      const items = rows.map(item => format.roomCard(item, (summary.platforms || {})[item.platform], api.imageUrl))
      const groups = ['全部分组', ...new Set(items.map(item => item.group_name).filter(Boolean))]
      const group = groups.slice(1).includes(this.data.group) ? this.data.group : ''
      this.setData({ items, groups, group, lastPoll: format.time(summary.last_poll_at) })
      this.filter()
    } catch (error) { wx.showToast({ title: error.message, icon: 'none', duration: 3000 }) }
  },
  filter() {
    this.setData({ filtered: this.data.items.filter(item =>
      (!this.data.platform || item.platform === this.data.platform) && (!this.data.group || item.group_name === this.data.group)) })
  },
  choosePlatform(event) { this.setData({ platform: event.currentTarget.dataset.platform }); this.filter() },
  chooseGroup(event) {
    const index = Number(event.detail.value)
    this.setData({ group: index ? this.data.groups[index] : '' })
    this.filter()
  },
  openHistory(event) {
    wx.navigateTo({ url: '/pages/room-history/room-history?id=' + event.currentTarget.dataset.id })
  },
  imageError(event) {
    const id = event.currentTarget.dataset.id
    const kind = event.currentTarget.dataset.kind
    const items = this.data.items.map(item => item.id === id ? roomView.nextImageState(item, kind) : item)
    this.setData({ items }); this.filter()
  },
  async checkAll() {
    if (this.data.checking) return
    this.setData({ checking: true })
    try { await api.request('/api/v1/streamers/check-all', { method: 'POST', timeout: 60000 }); await this.refresh() }
    catch (error) { wx.showToast({ title: error.message, icon: 'none' }) }
    finally { this.setData({ checking: false }) }
  },
  openActions(event) {
    this.setData({ modal: 'actions', selected: this.data.items.find(item => item.id === event.currentTarget.dataset.id), error: '' })
  },
  close() { if (!this.data.saving) this.setData({ modal: '', error: '' }) },
  noop() {},
  copy() { wx.setClipboardData({ data: this.data.selected.room_url }); this.close() },
  async action(event) {
    if (this.data.saving) return
    const kind = event.currentTarget.dataset.action
    const item = this.data.selected
    if (kind === 'edit') {
      this.setData({ modal: 'edit', form: { alias: item.alias || '', group_name: item.group_name || '', notify_enabled: item.notify_enabled }, error: '' })
      return
    }
    if (kind === 'delete') {
      const result = await new Promise(resolve => wx.showModal({ title: '删除直播间', content: '确定删除此直播间？历史记录仍会保留。', success: resolve, fail: () => resolve({ confirm: false }) }))
      if (!result.confirm) return
    }
    this.setData({ saving: true })
    try {
      const suffix = kind === 'check' ? '/check' : ''
      const method = kind === 'check' ? 'POST' : kind === 'delete' ? 'DELETE' : 'PUT'
      const result = await api.request('/api/v1/streamers/' + item.id + suffix, {
        method, data: kind === 'toggle' ? { enabled: !item.enabled } : undefined
      })
      this.setData({ modal: '' })
      await this.refresh()
      if (kind === 'check') {
        wx.showToast({ title: result.error_message || '检测完成', icon: result.error_message ? 'none' : 'success' })
      }
    } catch (error) { wx.showToast({ title: error.message, icon: 'none', duration: 3000 }) }
    finally { this.setData({ saving: false }) }
  },
  add() { this.setData({ modal: 'add', form: { raw_input: '', alias: '', group_name: '', notify_enabled: true }, platformIndex: 0, modeIndex: 0, error: '' }) },
  input(event) { this.setData({ ['form.' + event.currentTarget.dataset.field]: event.detail.value }) },
  notify(event) { this.setData({ 'form.notify_enabled': event.detail.value }) },
  platformChange(event) { this.setData({ platformIndex: Number(event.detail.value) }) },
  modeChange(event) { this.setData({ modeIndex: Number(event.detail.value) }) },
  async save() {
    if (this.data.saving) return
    this.setData({ saving: true, error: '' })
    try {
      const form = this.data.form
      if (this.data.modal === 'add') {
        if (!form.raw_input.trim()) throw new Error('请输入直播链接、房号或抖音号')
        const rawInput = form.raw_input.trim()
        const mode = modes[this.data.modeIndex].key
        const platform = platformOptions[this.data.platformIndex].key || null
        const inputMode = mode === 'auto' && rawInput.startsWith('@') ? 'douyin_id' : mode
        const target = { raw_input: rawInput, platform, input_mode: inputMode }
        const resolved = await api.request('/api/v1/streamers/resolve', { method: 'POST', data: target })
        await api.request('/api/v1/streamers', { method: 'POST', data: {
          platform: resolved.platform, room_id: resolved.room_id, input_mode: 'room_id', nickname: resolved.nickname,
          alias: form.alias, group_name: form.group_name, notify_enabled: form.notify_enabled
        } })
      } else {
        await api.request('/api/v1/streamers/' + this.data.selected.id, { method: 'PUT', data: form })
      }
      this.setData({ modal: '' }); await this.refresh()
    } catch (error) { this.setData({ error: error.message }) }
    finally { this.setData({ saving: false }) }
  }
})
