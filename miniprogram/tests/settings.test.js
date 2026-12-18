const assert = require('node:assert/strict')
const { beforeEach, test } = require('node:test')

let definition
global.Page = page => { definition = page }
require('../pages/settings/settings')
delete global.Page

let page
let requests
let toasts
let settings

beforeEach(() => {
  requests = []
  toasts = []
  settings = {
    poll_interval: 80, request_timeout: 17, online_confirmations: 3, offline_confirmations: 4,
    startup_silent_first_poll: false, notify_on_initial_live: true, notify_title_changed: true,
    password_enabled: true, password_managed_by_env: false, api_token_configured: true,
    platforms: {
      douyin: { cookie: '', user_agent: 'Fixture browser', max_backoff: 120, poll_interval: 80 },
      bilibili: { cookie: '已配置 (****bili)', user_agent: null, max_backoff: 150, poll_interval: 80 },
      huya: { cookie: '', user_agent: null, max_backoff: 180, poll_interval: 80 },
      douyu: { cookie: '已配置 (****douyu)', user_agent: null, max_backoff: 200, poll_interval: 80 }
    }
  }
  page = Object.assign({}, definition, {
    data: structuredClone(definition.data),
    setData(values) { Object.assign(this.data, values) }
  })
  global.wx = {
    getStorageSync: () => ({ baseUrl: 'https://fixture.example.invalid' }),
    showToast: toast => toasts.push(toast),
    request: options => {
      requests.push(options)
      if (options.url.endsWith('/settings')) {
        if (options.method === 'PUT') {
          for (const [key, change] of Object.entries(options.data.platforms)) {
            settings.platforms[key].cookie = change.clear_cookie ? '' : '已配置 (****new)'
          }
        }
        options.success({ statusCode: 200, data: structuredClone(settings) })
      } else if (options.url.endsWith('/check-all')) {
        options.success({ statusCode: 200, data: [{ health_status: 'auth_required' }] })
      } else {
        options.success({ statusCode: 200, data: [] })
      }
    }
  }
})

test('only shows platform Cookie configuration status', async () => {
  await page.refresh()
  assert.deepEqual(page.data.cookiePlatforms, [
    { key: 'douyin', name: '抖音', configured: false },
    { key: 'bilibili', name: 'B站', configured: true },
    { key: 'huya', name: '虎牙', configured: false },
    { key: 'douyu', name: '斗鱼', configured: true }
  ])
  assert.equal(page.data.cookiePlatform, 'douyin')
  assert.equal(page.data.cookieDraft, '')
})

test('saving updates only the selected platform Cookie and enables immediate refresh', async () => {
  await page.refresh()
  const original = structuredClone(settings)
  page.inputCookie({ detail: { value: '  session=fixture-only  ' } })
  await page.saveCookie()
  assert.deepEqual(requests[2].data, { platforms: { douyin: { cookie: 'session=fixture-only' } } })
  original.platforms.douyin.cookie = '已配置 (****new)'
  assert.deepEqual(settings, original)
  assert.equal(page.data.cookiePlatforms[0].configured, true)
  assert.equal(page.data.cookieDraft, '')
  assert.equal(page.data.canCheck, true)
  await page.checkAll()
  assert.equal(requests[3].url, 'https://fixture.example.invalid/api/v1/streamers/check-all')
  assert.equal(requests[3].method, 'POST')
  assert.equal(toasts.at(-1).title, '部分直播间仍受限')
})

test('clearing sends the explicit action and preserves a different platform Cookie and all other fields', async () => {
  await page.refresh()
  const original = structuredClone(settings)
  page.selectCookiePlatform({ currentTarget: { dataset: { platform: 'bilibili' } } })
  await page.clearCookie()
  assert.deepEqual(requests[2].data, { platforms: { bilibili: { clear_cookie: true } } })
  original.platforms.bilibili.cookie = ''
  assert.deepEqual(settings, original)
  assert.equal(page.data.cookiePlatforms[1].configured, false)
  assert.equal(page.data.canCheck, true)
})
