const assert = require('node:assert/strict')
const { test, describe } = require('node:test')
const { parseConnectionBundle, formatConnectionBundle, fieldLabels, formatError } = require('../utils/connection-bundle.js')

describe('connection-bundle parseConnectionBundle', () => {
  test('lmcfg:// round-trip with Chinese and special chars', () => {
    const original = { baseUrl: 'https://live.例.商店/后端', password: '密码@#$%^&*()', token: 'token值', cfClientId: 'id_值', cfClientSecret: 'secret值' }
    const packed = formatConnectionBundle(original)
    assert.ok(packed.startsWith('lmcfg://'))
    const parsed = parseConnectionBundle(packed)
    assert.deepEqual(parsed.values, original)
    assert.equal(parsed.format, 'lmcfg')
  })

  test('JSON with snake_case keys', () => {
    const text = JSON.stringify({ base_url: 'https://api.example.com', access_password: 'pwd', bearer_token: 'tok', cf_access_client_id: 'cid', cf_access_client_secret: 'csec' })
    const parsed = parseConnectionBundle(text)
    assert.deepEqual(parsed.values, { baseUrl: 'https://api.example.com', password: 'pwd', token: 'tok', cfClientId: 'cid', cfClientSecret: 'csec' })
    assert.equal(parsed.format, 'json')
  })

  test('JSON with hyphenated keys', () => {
    const text = JSON.stringify({ 'CF-Access-Client-Id': 'cid', 'CF-Access-Client-Secret': 'csec', 'server-url': 'https://api.example.com' })
    const parsed = parseConnectionBundle(text)
    assert.deepEqual(parsed.values, { baseUrl: 'https://api.example.com', cfClientId: 'cid', cfClientSecret: 'csec' })
    assert.equal(parsed.format, 'json')
  })

  test('KEY=VALUE text with comments and quoted values', () => {
    const text = `# comment\nBASE_URL=https://live.example.com\nPASSWORD="secret pwd"\nCF-Access-Client-Id=test-id.access\nCF-Access-Client-Secret={{SECRET}}-xyz\n`
    const parsed = parseConnectionBundle(text)
    assert.deepEqual(parsed.values, { baseUrl: 'https://live.example.com', password: 'secret pwd', cfClientId: 'test-id.access', cfClientSecret: '{{SECRET}}-xyz' })
    assert.equal(parsed.format, 'text')
  })

  test('https:// URL not split by colon', () => {
    const text = 'BASE_URL=https://live.example.com:8089/path?query=val#frag'
    const parsed = parseConnectionBundle(text)
    assert.deepEqual(parsed.values, { baseUrl: 'https://live.example.com:8089/path?query=val#frag' })
    assert.equal(parsed.format, 'text')
  })

  test('bare URL', () => {
    const parsed = parseConnectionBundle('https://bare.example.com/api')
    assert.deepEqual(parsed.values, { baseUrl: 'https://bare.example.com/api' })
    assert.equal(parsed.format, 'url')
  })

  test('invalid text returns error message via thrown error', () => {
    assert.throws(() => parseConnectionBundle('lmcfg://invalid===base64'), { message: formatError })
    assert.throws(() => parseConnectionBundle('not a valid config'), { message: formatError })
    assert.throws(() => parseConnectionBundle('{}'), { message: formatError })
    assert.throws(() => parseConnectionBundle('[]'), { message: formatError })
    assert.throws(() => parseConnectionBundle('{"invalid": 123}'), { message: formatError })
  })

  test('partial fields do not clear unmatched', () => {
    const existing = { baseUrl: 'https://old.com', password: 'old', token: 'old-token', cfClientId: 'old-id', cfClientSecret: 'old-sec' }
    const parsed = parseConnectionBundle('CF-Access-Client-Id=new-id\nCF-Access-Client-Secret=new-sec')
    const merged = { ...existing, ...parsed.values }
    assert.deepEqual(merged, { baseUrl: 'https://old.com', password: 'old', token: 'old-token', cfClientId: 'new-id', cfClientSecret: 'new-sec' })
  })
})

describe('connection-bundle formatConnectionBundle', () => {
  test('outputs lmcfg:// with only non-empty fields', () => {
    const packed = formatConnectionBundle({ baseUrl: 'https://a.com', password: '', cfClientId: 'id', cfClientSecret: 'sec' })
    assert.ok(packed.startsWith('lmcfg://'))
    const parsed = parseConnectionBundle(packed)
    assert.deepEqual(parsed.values, { baseUrl: 'https://a.com', cfClientId: 'id', cfClientSecret: 'sec' })
  })

  test('all empty returns empty string', () => {
    assert.equal(formatConnectionBundle({}), '')
    assert.equal(formatConnectionBundle({ baseUrl: '', password: '   ' }), '')
  })

  test('fieldLabels exported', () => {
    assert.deepEqual(fieldLabels.baseUrl, '后端地址')
    assert.deepEqual(fieldLabels.password, '访问密码')
    assert.deepEqual(fieldLabels.token, '登录令牌')
    assert.deepEqual(fieldLabels.cfClientId, 'Client ID')
    assert.deepEqual(fieldLabels.cfClientSecret, 'Client Secret')
  })
})

test('login and settings paste handlers retain omitted fields and show only field names', () => {
  const pages = []
  const toasts = []
  global.Page = definition => pages.push({
    ...definition,
    data: structuredClone(definition.data),
    setData(values) { Object.assign(this.data, values) }
  })
  try {
    require('../pages/login/login.js')
    require('../pages/settings/settings.js')
    const [login, settings] = pages
    const cfClientSecret = 'fixture-only-secret'
    const token = 'fixture-only-token'
    let clipboard
    global.wx = {
      getClipboardData({ success }) { success({ data: `client_secret=${cfClientSecret}\nTOKEN=${token}` }) },
      setClipboardData({ data, success }) { clipboard = data; success() },
      showToast({ title }) { toasts.push(title) }
    }
    const password = '示例访问密码'
    login.setData({ baseUrl: 'https://login.example.com', password })
    login.pasteFromClipboard()
    assert.equal(login.data.baseUrl, 'https://login.example.com')
    assert.equal(login.data.password, password)
    assert.equal(login.data.cfClientSecret, cfClientSecret)
    assert.equal(login.data.token, token)

    Object.assign(settings.data.connectionDraft, { baseUrl: 'https://settings.example.com', cfClientId: 'fixture-client-id.access' })
    settings.pasteFromClipboard()
    settings.copyConnectionBundle()
    assert.deepEqual(parseConnectionBundle(clipboard).values, {
      baseUrl: 'https://settings.example.com', token, cfClientId: 'fixture-client-id.access', cfClientSecret
    })
    assert.deepEqual(toasts, [
      '已填充：Client Secret、登录令牌',
      '已填充：Client Secret、登录令牌',
      '已复制一键配置串，可在另一台设备一键粘贴'
    ])
  } finally {
    delete global.Page
    delete global.wx
  }
})
