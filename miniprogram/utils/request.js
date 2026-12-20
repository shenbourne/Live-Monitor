const config = require('../config')
const accessError = '被 Cloudflare Access 拦截，请检查 Service Token（Client ID / Secret）是否正确'
let redirecting = false

function normalize(value) {
  return String(value || '').trim().replace(/\/+$/, '')
}

function readConnection() {
  return Object.assign({}, config.defaultConnection, wx.getStorageSync(config.storageKey) || {})
}

function saveConnection(connection) {
  const value = Object.assign({}, config.defaultConnection, connection, { baseUrl: normalize(connection.baseUrl) })
  wx.setStorageSync(config.storageKey, value)
  return value
}

function loginPage() {
  const pages = getCurrentPages()
  if (!redirecting && (!pages.length || pages[pages.length - 1].route !== 'pages/login/login')) {
    redirecting = true
    wx.reLaunch({ url: '/pages/login/login', complete() { redirecting = false } })
  }
}

function request(path, options) {
  options = options || {}
  const connection = options.connection || readConnection()
  const baseUrl = normalize(connection.baseUrl)
  if (!baseUrl) {
    if (!options.noRedirect) loginPage()
    return Promise.reject(new Error('请先配置后端地址'))
  }
  const headers = { 'Content-Type': 'application/json' }
  if (connection.cfClientId) headers['CF-Access-Client-Id'] = connection.cfClientId
  if (connection.cfClientSecret) headers['CF-Access-Client-Secret'] = connection.cfClientSecret
  if (connection.token) headers.Authorization = 'Bearer ' + connection.token
  return new Promise((resolve, reject) => wx.request({
    url: baseUrl + path, method: options.method || 'GET', data: options.data, header: headers,
    timeout: options.timeout || 30000,
    success(response) {
      const body = response.data
      const responseHeaders = response.header || {}
      const contentTypeKey = Object.keys(responseHeaders).find(key => key.toLowerCase() === 'content-type')
      const contentType = String(responseHeaders[contentTypeKey] || '').toLowerCase()
      const backendError = body && typeof body.detail === 'string' ? body.detail : ''
      const html = contentType.includes('text/html') || (typeof body === 'string' && /^\s*<!?(html|doctype)/i.test(body))
      if ((response.statusCode >= 300 && response.statusCode < 400) || html ||
          ((response.statusCode === 401 || response.statusCode === 403) && !backendError)) {
        reject(new Error(accessError))
        return
      }
      if (response.statusCode === 401 && !options.noRedirect) {
        const current = readConnection()
        if (current.baseUrl === baseUrl && current.token === connection.token) {
          current.token = ''
          saveConnection(current)
          loginPage()
        }
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        reject(new Error(backendError || '请求失败（' + response.statusCode + '）'))
        return
      }
      resolve(body)
    },
    fail(error) { reject(new Error('连接失败，请检查地址、网络和小程序合法域名：' + (error.errMsg || '未知错误'))) }
  }))
}

function imageUrl(path, baseUrl) {
  const value = String(path || '').trim()
  if (!value) return ''
  if (value.indexOf('/api/v1/proxy/image?') === 0) {
    const root = normalize(baseUrl || readConnection().baseUrl)
    return root ? root + value : ''
  }
  return /^https:\/\/[^/?#]+(?::\d{1,5})?\/api\/v1\/proxy\/image\?[^#]*$/i.test(value) ? value : ''
}

module.exports = { request, readConnection, saveConnection, normalize, imageUrl, loginPage }
