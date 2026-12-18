const api = require('../../utils/request')
const format = require('../../utils/format')
Page({
  data: { platforms: [], sessions: [], total: 0, live: 0, alerts: 0, error: '' },
  onShow() { this.refresh() },
  async onPullDownRefresh() { try { await this.refresh() } finally { wx.stopPullDownRefresh() } },
  async refresh() {
    try {
      const [summary, sessions] = await Promise.all([api.request('/api/v1/status/summary'), api.request('/api/v1/sessions?limit=100')])
      const labels = { healthy: '正常', degraded: '异常', auth_required: '需要认证', rate_limited: '检测限流' }
      const platforms = Object.keys(format.platforms).map(key => {
        const item = summary.platforms[key] || {}
        return { key, name: format.platforms[key].name, color: format.platforms[key].color,
          total: item.total || 0, live: item.live || 0, health: labels[item.health_status] || '未知',
          lastError: item.last_error || '', backoff: item.backoff_until ? format.full(item.backoff_until) : '' }
      })
      this.setData({ platforms, sessions: sessions.map(item => Object.assign({}, item, {
        platformName: (format.platforms[item.platform] || {}).name || item.platform,
        start: format.full(item.started_at), end: item.ended_at ? format.full(item.ended_at) : '直播中',
        duration: item.duration_seconds != null ? format.duration(item.duration_seconds) : format.since(item.started_at)
      })), total: summary.total, live: summary.live, alerts: summary.alerts, error: '' })
    } catch (error) { this.setData({ error: error.message }) }
  }
})
