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
function since(value) { const start = date(value); return start ? duration((Date.now() - start.getTime()) / 1000) : '' }
function ended(value) {
  const item = date(value)
  if (!item) return ''
  const now = new Date()
  const prefix = item.toDateString() === now.toDateString() ? '' : pad(item.getMonth() + 1) + '-' + pad(item.getDate()) + ' '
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
module.exports = { platforms, duration, since, ended, full, time }
