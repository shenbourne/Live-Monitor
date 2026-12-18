const api = require('../../utils/request')
Page({
  data: { baseUrl: '', password: '', cfClientId: '', cfClientSecret: '', busy: false, error: '' },
  onLoad() {
    const connection = api.readConnection()
    this.setData({ baseUrl: connection.baseUrl, cfClientId: connection.cfClientId, cfClientSecret: connection.cfClientSecret })
  },
  input(event) { this.setData({ [event.currentTarget.dataset.field]: event.detail.value }) },
  async connect() {
    if (this.data.busy) return
    const baseUrl = api.normalize(this.data.baseUrl)
    const connection = { baseUrl, token: '', cfClientId: this.data.cfClientId.trim(), cfClientSecret: this.data.cfClientSecret.trim() }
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
      if (state.password_enabled) {
        if (!this.data.password) throw new Error('后端已启用访问密码，请填写密码')
        const login = await api.request('/api/v1/auth/login', { connection, noRedirect: true, method: 'POST', data: { password: this.data.password } })
        if (!login.authenticated || !login.token) throw new Error('登录响应无有效会话令牌')
        connection.token = login.token
        const verified = await api.request('/api/v1/auth/me', { connection, noRedirect: true })
        if (!verified.authenticated) throw new Error('登录会话验证失败')
      } else if (!state.authenticated || state.password_enabled !== false) {
        throw new Error('后端鉴权状态无效')
      }
      api.saveConnection(connection)
      this.setData({ password: '' })
      wx.switchTab({ url: '/pages/rooms/rooms' })
    } catch (error) {
      this.setData({ error: error.message })
    } finally { this.setData({ busy: false }) }
  }
})
