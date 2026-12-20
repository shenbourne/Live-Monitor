const platforms = {
  bilibili: { name: 'B站', color: '#e481a8' },
  douyin: { name: '抖音', color: '#303d4a' },
  douyu: { name: '斗鱼', color: '#ef874b' },
  huya: { name: '虎牙', color: '#d8a343' }
}
function pad(value) { return String(value).padStart(2, '0') }
function date(value) { const result = new Date(value); return value && !isNaN(result.getTime()) ? result : null }
function duration(seconds) {
  seconds = Math.max(0, Math.floor(seconds || 0))
  const minutes = Math.floor(seconds / 60)
  if (!minutes) return seconds + ' 秒'
  return minutes < 60 ? minutes + ' 分钟' : Math.floor(minutes / 60) + ' 小时 ' + (minutes % 60) + ' 分钟'
}
function since(value, now = Date.now()) { const start = date(value); return start ? duration((new Date(now).getTime() - start.getTime()) / 1000) : '' }
function checkRestricted(health) { return health === 'auth_required' || health === 'rate_limited' }
function roomStatus(item, platform, now = Date.now()) {
  if (!item.enabled) return { label: '监控已暂停', tone: '' }
  if (item.live_status === 'live') {
    if (checkRestricted(item.health_status) || (platform && (checkRestricted(platform.health_status) || platform.backoff_until))) {
      return { label: '上次直播 · 检测受限', tone: 'restricted' }
    }
    return { label: ('直播中 ' + since(item.live_started_at, now)).trim(), tone: 'online' }
  }
  return { label: ended(item.last_ended_at, now) || (item.live_status === 'unknown' ? '状态未知' : '未开播'), tone: '' }
}
function ended(value, now = new Date()) {
  const item = date(value)
  if (!item) return ''
  const current = new Date(now)
  const prefix = item.toDateString() === current.toDateString() ? '' : pad(item.getMonth() + 1) + '-' + pad(item.getDate()) + ' '
  return '下播 ' + prefix + pad(item.getHours()) + ':' + pad(item.getMinutes())
}
function full(value) {
  const item = date(value)
  return item ? pad(item.getMonth() + 1) + '-' + pad(item.getDate()) + ' ' + pad(item.getHours()) + ':' + pad(item.getMinutes()) : '—'
}
function time(value) {
  const item = date(value)
  return item ? pad(item.getHours()) + ':' + pad(item.getMinutes()) + ':' + pad(item.getSeconds()) : '尚无记录'
}
function platformInfo(key) { return platforms[key] || { name: key || '未知平台', color: '#71847a' } }
function displayName(item) { return item.alias || item.nickname || item.room_id || '未命名直播间' }
function roomCard(item, platform, imageResolver, now) {
  const info = platformInfo(item.platform)
  const resolveImage = typeof imageResolver === 'function' ? imageResolver : () => ''
  const coverUrl = resolveImage(item.cover_proxy_url)
  const avatarUrl = resolveImage(item.avatar_proxy_url)
  const name = displayName(item)
  const status = roomStatus(item, platform, now)
  return Object.assign({}, item, {
    platformName: info.name,
    color: info.color,
    displayName: name,
    initial: name.slice(0, 1).toUpperCase(),
    coverUrl,
    avatarUrl,
    coverSrc: coverUrl || avatarUrl,
    coverSource: coverUrl ? 'cover' : avatarUrl ? 'avatar' : 'placeholder',
    avatarSrc: avatarUrl,
    avatarSource: avatarUrl ? 'avatar' : 'placeholder',
    endedLabel: ended(item.last_ended_at, now),
    metaLabel: item.live_status === 'live'
      ? (item.live_started_at ? '开播 ' + since(item.live_started_at, now) : '直播中')
      : (ended(item.last_ended_at, now) || status.label),
    status,
  })
}
module.exports = { platforms, duration, since, full, time, roomStatus, checkRestricted, platformInfo, displayName, roomCard }
