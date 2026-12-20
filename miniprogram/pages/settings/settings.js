const api = require('../../utils/request')
const { platforms, checkRestricted } = require('../../utils/format')
const { parseConnectionBundle, formatConnectionBundle, fieldLabels, formatError } = require('../../utils/connection-bundle.js')
const cookiePlatforms = ['douyin', 'bilibili', 'huya', 'douyu']

function cookieStatuses(settings) {
  return cookiePlatforms.map(key => ({
    key, name: platforms[key].name, configured: Boolean(settings.platforms && settings.platforms[key] && settings.platforms[key].cookie)
  }))
}

Page({
  data: {
    settings: null, channels: [], busy: false, error: '',
    connectionDraft: { baseUrl: '', password: '', token: '', cfClientId: '', cfClientSecret: '' },
    cookiePlatform: 'douyin', cookiePlatforms: [], cookieDraft: '', cookieBusy: false, canCheck: false, checking: false
  },
  onShow() { this.refresh() },
  onHide() { this.setData({ cookieDraft: '' }) },
  async onPullDownRefresh() { try { await this.refresh() } finally { wx.stopPullDownRefresh() } },
  async refresh() {
    const connection = api.readConnection()
    this.setData({ connectionDraft: { ...connection, password: '' } })
    try {
      const [settings, channels] = await Promise.all([api.request('/api/v1/settings'), api.request('/api/v1/channels')])
      this.setData({ settings, channels, cookiePlatforms: cookieStatuses(settings), error: '' })
    } catch (error) { this.setData({ error: error.message }) }
  },
  input(event) { this.setData({ ['settings.' + event.currentTarget.dataset.field]: event.detail.value }) },
  connectionInput(event) { this.setData({ ['connectionDraft.' + event.currentTarget.dataset.field]: event.detail.value }) },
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
    if (this.data.busy) return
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
  async saveConnection() {
    if (this.data.busy) return
    const { baseUrl, password, token, cfClientId, cfClientSecret } = this.data.connectionDraft
    const connection = {
      baseUrl: api.normalize(baseUrl), token: token.trim(), cfClientId: cfClientId.trim(), cfClientSecret: cfClientSecret.trim()
    }
    if (!/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?(?:\/[^?#\\\s]*)?$/i.test(connection.baseUrl)) {
      this.setData({ error: '请输入有效的 HTTPS 后端地址' })
      return
    }
    if (!!connection.cfClientId !== !!connection.cfClientSecret) {
      this.setData({ error: '请同时填写 Cloudflare Client ID 和 Client Secret' }); return
    }
    this.setData({ busy: true, error: '' })
    try {
      const options = { connection, noRedirect: true }
      let state = await api.request('/api/v1/auth/me', options)
      if (!state.authenticated && state.password_enabled && password) {
        const login = await api.request('/api/v1/auth/login', {
          ...options, method: 'POST', data: { password }
        })
        if (!login.authenticated || !login.token) throw new Error('登录响应无有效会话令牌')
        connection.token = login.token
        state = await api.request('/api/v1/auth/me', options)
      }
      if (!state.authenticated) throw new Error('会话已失效，请重新连接')
      api.saveConnection(connection)
      this.setData({ connectionDraft: { ...connection, password: '' } })
      wx.showToast({ title: '已保存' })
    } catch (error) { this.setData({ error: error.message }) }
    finally { this.setData({ busy: false }) }
  },
  pasteFromClipboard() {
    wx.getClipboardData({
      success: ({ data }) => {
        try {
          const { values, matchedFields } = parseConnectionBundle(data)
          this.setData({ connectionDraft: { ...this.data.connectionDraft, ...values }, error: '' })
          wx.showToast({ title: '已填充：' + matchedFields.map(field => fieldLabels[field]).join('、'), icon: 'none' })
        } catch {
          this.setData({ error: formatError })
        }
      },
      fail: () => {
        this.setData({ error: '无法读取剪贴板，请复制配置后重试' })
      }
    })
  },
  copyConnectionBundle() {
    const bundle = formatConnectionBundle(this.data.connectionDraft)
    if (!bundle) {
      this.setData({ error: '当前无有效连接配置可导出' })
      return
    }
    wx.setClipboardData({
      data: bundle,
      success: () => {
        this.setData({ error: '' })
        wx.showToast({ title: '已复制一键配置串，可在另一台设备一键粘贴', icon: 'none' })
      },
      fail: () => {
        this.setData({ error: '写入剪贴板失败，请重试' })
      }
    })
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
