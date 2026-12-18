const api = require('../../utils/request')
const { platforms, checkRestricted } = require('../../utils/format')
const cookiePlatforms = ['douyin', 'bilibili', 'huya', 'douyu']

function cookieStatuses(settings) {
  return cookiePlatforms.map(key => ({
    key, name: platforms[key].name, configured: Boolean(settings.platforms && settings.platforms[key] && settings.platforms[key].cookie)
  }))
}

Page({
  data: {
    settings: null, channels: [], connection: {}, busy: false, error: '', cfClientId: '', cfClientSecret: '',
    cookiePlatform: 'douyin', cookiePlatforms: [], cookieDraft: '', cookieBusy: false, canCheck: false, checking: false
  },
  onShow() { this.refresh() },
  onHide() { this.setData({ cookieDraft: '' }) },
  async onPullDownRefresh() { try { await this.refresh() } finally { wx.stopPullDownRefresh() } },
  async refresh() {
    const connection = api.readConnection()
    this.setData({ connection, cfClientId: connection.cfClientId, cfClientSecret: connection.cfClientSecret })
    try {
      const [settings, channels] = await Promise.all([api.request('/api/v1/settings'), api.request('/api/v1/channels')])
      this.setData({ settings, channels, cookiePlatforms: cookieStatuses(settings), error: '' })
    } catch (error) { this.setData({ error: error.message }) }
  },
  input(event) { this.setData({ ['settings.' + event.currentTarget.dataset.field]: event.detail.value }) },
  cfInput(event) { this.setData({ [event.currentTarget.dataset.field]: event.detail.value }) },
  selectCookiePlatform(event) {
    if (this.data.cookieBusy) return
    const platform = event.currentTarget.dataset.platform
    if (platform !== this.data.cookiePlatform) this.setData({ cookiePlatform: platform, cookieDraft: '' })
  },
  inputCookie(event) { this.setData({ cookieDraft: event.detail.value }) },
  saveCookie() {
    const cookie = this.data.cookieDraft.trim()
    if (!cookie) {
      this.setData({ error: '请粘贴新 Cookie' })
      return
    }
    return this.updateCookie({ cookie })
  },
  clearCookie() { return this.updateCookie({ clear_cookie: true }) },
  async updateCookie(change) {
    if (this.data.cookieBusy || this.data.checking) return
    this.setData({ cookieBusy: true, error: '' })
    try {
      const settings = await api.request('/api/v1/settings', {
        method: 'PUT', data: { platforms: { [this.data.cookiePlatform]: change } }
      })
      this.setData({ cookiePlatforms: cookieStatuses(settings), cookieDraft: '', canCheck: true })
      wx.showToast({ title: change.clear_cookie ? 'Cookie 已清空' : 'Cookie 已保存' })
    } catch (error) { this.setData({ error: error.message }) }
    finally { this.setData({ cookieBusy: false }) }
  },
  async checkAll() {
    if (this.data.checking || this.data.cookieBusy) return
    this.setData({ checking: true, error: '' })
    try {
      const results = await api.request('/api/v1/streamers/check-all', { method: 'POST', timeout: 60000 })
      const restricted = results.some(item => checkRestricted(item.health_status))
      wx.showToast({
        title: restricted ? '部分直播间仍受限' : '检测完成',
        icon: restricted ? 'none' : 'success'
      })
    } catch (error) { this.setData({ error: error.message }) }
    finally { this.setData({ checking: false }) }
  },
  async save() {
    const fields = ['poll_interval', 'request_timeout', 'online_confirmations', 'offline_confirmations']
    const payload = {}
    fields.forEach(field => { payload[field] = Number(this.data.settings[field]) })
    this.setData({ busy: true, error: '' })
    try {
      await api.request('/api/v1/settings', { method: 'PUT', data: payload })
      wx.showToast({ title: '已保存' }); await this.refresh()
    } catch (error) { this.setData({ error: error.message }) }
    finally { this.setData({ busy: false }) }
  },
  async saveCf() {
    const connection = Object.assign({}, api.readConnection(), { cfClientId: this.data.cfClientId.trim(), cfClientSecret: this.data.cfClientSecret.trim() })
    if (!!connection.cfClientId !== !!connection.cfClientSecret) {
      this.setData({ error: '请同时填写 Cloudflare Client ID 和 Client Secret' }); return
    }
    this.setData({ busy: true, error: '' })
    try {
      const state = await api.request('/api/v1/auth/me', { connection, noRedirect: true })
      if (!state.authenticated) throw new Error('会话已失效，请重新连接')
      api.saveConnection(connection); this.setData({ connection })
      wx.showToast({ title: '已保存' })
    } catch (error) { this.setData({ error: error.message }) }
    finally { this.setData({ busy: false }) }
  },
  async channelToggle(event) {
    const channel = this.data.channels.find(item => item.id === event.currentTarget.dataset.id)
    try {
      await api.request('/api/v1/channels/' + channel.id, { method: 'PUT', data: { enabled: event.detail.value } })
      await this.refresh()
    } catch (error) {
      await this.refresh()
      this.setData({ error: error.message })
    }
  },
  async testChannel(event) {
    try {
      const result = await api.request('/api/v1/channels/' + event.currentTarget.dataset.id + '/test', { method: 'POST' })
      wx.showToast({ title: result.success ? '测试成功' : (result.error_message || '测试失败'), icon: result.success ? 'success' : 'none', duration: 3000 })
    } catch (error) { wx.showToast({ title: error.message, icon: 'none', duration: 3000 }) }
  },
  reconnect() { const connection = api.readConnection(); connection.token = ''; api.saveConnection(connection); wx.reLaunch({ url: '/pages/login/login' }) }
})
