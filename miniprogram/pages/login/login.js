const api = require('../../utils/request')
const { parseConnectionBundle, fieldLabels, formatError } = require('../../utils/connection-bundle.js')
Page({
  data: { baseUrl: '', password: '', token: '', cfClientId: '', cfClientSecret: '', busy: false, error: '' },
  onLoad() {
    const connection = api.readConnection()
    this.setData({ baseUrl: connection.baseUrl, cfClientId: connection.cfClientId, cfClientSecret: connection.cfClientSecret })
  },
  input(event) { this.setData({ [event.currentTarget.dataset.field]: event.detail.value }) },
  pasteFromClipboard() {
    wx.getClipboardData({
      success: ({ data }) => {
        try {
          const { values, matchedFields } = parseConnectionBundle(data)
          this.setData({ ...values, error: '' })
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
  async connect() {
    if (this.data.busy) return
    const baseUrl = api.normalize(this.data.baseUrl)
    const connection = { baseUrl, token: this.data.token.trim(), cfClientId: this.data.cfClientId.trim(), cfClientSecret: this.data.cfClientSecret.trim() }
    if (!/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?(?:\/[^?#\\\s]*)?$/i.test(baseUrl)) {
      this.setData({ error: '请输入有效的 HTTPS 后端地址' })
      return
    }
    if (!!connection.cfClientId !== !!connection.cfClientSecret) {
      this.setData({ error: '请同时填写 Cloudflare Client ID 和 Client Secret' })
      return
    }
    this.setData({ busy: true, error: '' })
    try {
      const state = await api.request('/api/v1/auth/me', { connection, noRedirect: true })
      if (state.password_enabled && (!connection.token || state.authenticated !== true)) {
        if (!this.data.password) throw new Error('后端已启用访问密码，请填写密码')
        const login = await api.request('/api/v1/auth/login', { connection, noRedirect: true, method: 'POST', data: { password: this.data.password } })
        if (!login.authenticated || !login.token) throw new Error('登录响应无有效会话令牌')
        connection.token = login.token
        const verified = await api.request('/api/v1/auth/me', { connection, noRedirect: true })
        if (!verified.authenticated) throw new Error('登录会话验证失败')
      } else if (!state.authenticated || typeof state.password_enabled !== 'boolean') {
        throw new Error('后端鉴权状态无效')
      }
      api.saveConnection(connection)
      this.setData({ password: '', token: '' })
      wx.switchTab({ url: '/pages/rooms/rooms' })
    } catch (error) {
      this.setData({ error: error.message })
    } finally { this.setData({ busy: false }) }
  }
})
