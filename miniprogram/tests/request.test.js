const assert = require('node:assert/strict')
const { beforeEach, test } = require('node:test')
const api = require('../utils/request')

let storage
let requests
let replies
let navigation

beforeEach(() => {
  storage = {}
  requests = []
  replies = []
  navigation = []
  global.getCurrentPages = () => [{ route: 'pages/rooms/rooms' }]
  global.wx = {
    getStorageSync: key => storage[key],
    setStorageSync: (key, value) => { storage[key] = Object.assign({}, value) },
    request: options => { requests.push(options); options.success(replies.shift()) },
    reLaunch: options => { navigation.push(options.url); options.complete() },
    switchTab: options => { navigation.push(options.url) }
  }
})

test('saved connection adds Cloudflare and Bearer headers to JSON requests', async () => {
  api.saveConnection({ baseUrl: ' https://live.example.com/// ', cfClientId: 'test-id', cfClientSecret: 'test-secret', token: 'test-token' })
  replies.push({ statusCode: 200, data: [] })
  await api.request('/api/v1/streamers?proxy_images=1')
  assert.equal(requests[0].url, 'https://live.example.com/api/v1/streamers?proxy_images=1')
  assert.equal(requests[0].header['CF-Access-Client-Id'], 'test-id')
  assert.equal(requests[0].header['CF-Access-Client-Secret'], 'test-secret')
  assert.equal(requests[0].header.Authorization, 'Bearer test-token')
  assert.equal(api.imageUrl('/api/v1/proxy/image?url=example'), 'https://live.example.com/api/v1/proxy/image?url=example')
  assert.equal(api.imageUrl('/api/v1/proxy/image?url=example', 'https://other.example.com///'), 'https://other.example.com/api/v1/proxy/image?url=example')
  assert.equal(api.imageUrl('https://cdn.example.com/image.jpg'), '')
  assert.equal(api.imageUrl('https://live.example.com/api/v1/proxy/image?url=example'), 'https://live.example.com/api/v1/proxy/image?url=example')
})

test('Access redirect, HTML, and non-backend denial get a Cloudflare message', async () => {
  api.saveConnection({ baseUrl: 'https://live.example.com' })
  const blockers = [
    { statusCode: 302 },
    { statusCode: 200, header: { 'CONTENT-TYPE': 'text/html' }, data: '<html></html>' },
    { statusCode: 403, data: { error: 'denied' } },
    { statusCode: 401, data: 'invalid service token' }
  ]
  for (const blocker of blockers) {
    replies.push(blocker)
    await assert.rejects(api.request('/api/v1/auth/me'), /被 Cloudflare Access 拦截/)
  }
  assert.deepEqual(navigation, [])
})

test('backend 401 clears only the session token and relaunches login', async () => {
  api.saveConnection({ baseUrl: 'https://live.example.com', cfClientId: 'test-id', cfClientSecret: 'test-secret', token: 'old-session' })
  replies.push({ statusCode: 401, data: { detail: 'API Token 无效' } })
  await assert.rejects(api.request('/api/v1/settings'), /API Token 无效/)
  assert.equal(api.readConnection().token, '')
  assert.equal(api.readConnection().cfClientSecret, 'test-secret')
  assert.deepEqual(navigation, ['/pages/login/login'])
})

test('login uses the service token to probe and enters a passwordless backend', async () => {
  let page
  global.Page = definition => { page = definition }
  require('../pages/login/login')
  Object.assign(page.data, { baseUrl: 'https://live.example.com', cfClientId: 'test-id', cfClientSecret: 'test-secret' })
  page.setData = data => Object.assign(page.data, data)
  replies.push({ statusCode: 200, data: { password_enabled: false, authenticated: true } })
  await page.connect()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, 'https://live.example.com/api/v1/auth/me')
  assert.equal(requests[0].header['CF-Access-Client-Id'], 'test-id')
  assert.equal(requests[0].header['CF-Access-Client-Secret'], 'test-secret')
  assert.equal(requests[0].header.Authorization, undefined)
  assert.equal(api.readConnection().cfClientSecret, 'test-secret')
  assert.deepEqual(navigation, ['/pages/rooms/rooms'])
})
