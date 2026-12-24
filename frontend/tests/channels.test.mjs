import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { channelTypes, eventNames } from '../src/types.ts'
import {
  channelTypeForKey,
  channelTypeOptionDisabled,
  hasLogFilters,
  KOOK_CHANNEL_ID_ERROR,
  kookConfigError,
  logCountLabel,
  logFilterQuery,
  normalizeKookConfig,
  normalizeWecomAppConfig,
  parseLogTotal,
  validAgentId,
  validApiBaseUrl,
  validKookChannelId,
  validWecomUserId,
  wecomAppError,
} from '../src/utils/channels.ts'

const modal = fs.readFileSync(new URL('../src/components/ChannelModal.vue', import.meta.url), 'utf8')
const view = fs.readFileSync(new URL('../src/views/ChannelsView.vue', import.meta.url), 'utf8')
const readme = fs.readFileSync(new URL('../../README.md', import.meta.url), 'utf8')
const css = fs.readFileSync(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const iconComponent = fs.readFileSync(new URL('../src/components/VsIcon.vue', import.meta.url), 'utf8')
const client = fs.readFileSync(new URL('../src/api/client.ts', import.meta.url), 'utf8')

test('channel types include KOOK', () => {
  assert.equal(channelTypes.kook, 'KOOK')
})

test('channel types include distinct wecom_app and existing wecom', () => {
  assert.equal(channelTypes.wecom, '企业微信')
  assert.equal(channelTypes.wecom_app, '企业微信应用消息')
  assert.notEqual(channelTypes.wecom_app, channelTypes.wecom)
})

test('channel modal keeps all channel types and renders them as a radio pill group', () => {
  assert.deepEqual(Object.keys(channelTypes), [
    'wecom', 'wecom_app', 'feishu', 'dingtalk', 'telegram', 'kook', 'webhook', 'smtp',
  ])

  const picker = modal.match(/<div[^>]*class="channel-type-picker"[\s\S]*?<\/div>/)?.[0] ?? ''
  assert.ok(picker)
  assert.match(picker, /role="radiogroup"/)
  assert.match(picker, /aria-label="渠道类型"/)
  assert.match(modal, /:aria-readonly="editing \? 'true' : undefined"/)
  assert.match(picker, /@keydown="onTypeKeydown"/)
  assert.match(picker, /v-for="option in channelChoices"/)
  assert.match(picker, /type="button"/)
  assert.match(picker, /role="radio"/)
  assert.match(picker, /class="channel-type-option"/)
  assert.match(picker, /:class="\{ active: type === option\.value \}"/)
  assert.match(picker, /:aria-checked="type === option\.value"/)
  assert.match(picker, /:tabindex="type === option\.value \? 0 : -1"/)
  assert.match(picker, /:disabled="channelTypeOptionDisabled\(busy, editing, option\.value, type\)"/)
  assert.match(picker, /:data-value="option\.value"/)
  assert.match(picker, /@click="selectType\(option\.value\)"/)
  assert.match(picker, /<VsIcon :name="option\.icon" :size="13" class="channel-type-icon" \/>/)
  assert.match(picker, /<span>\{\{ option\.label \}\}<\/span>/)
  assert.doesNotMatch(picker, /<select/)
  assert.doesNotMatch(modal, /<select[^>]*v-model="type"/)

  assert.match(modal, /Object\.keys\(channelTypes\) as ChannelType\[\]/)
  assert.match(modal, /label: channelTypes\[value\]/)
  assert.match(modal, /icon: channelTypeIcons\[value\]/)
  assert.match(modal, /const currentFields = computed\(\(\) => fields\[type\.value\]\)/)
  assert.match(
    modal,
    /function selectType\(next: ChannelType\) \{\s*if \(busy\.value \|\| editing\.value \|\| type\.value === next\) return\s*type\.value = next\s*reset\(\)\s*\}/,
  )
  assert.match(
    modal,
    /function onTypeKeydown\(event: KeyboardEvent\) \{\s*if \(busy\.value \|\| editing\.value \|\| !\(event\.target instanceof HTMLButtonElement\)\) return[\s\S]*?event\.preventDefault\(\)[\s\S]*?button\?\.focus\(\)/,
  )
  assert.match(modal, /const editing = computed\(\(\) => Boolean\(props\.channel\)\)/)
})

test('channel type pills use a complete, decorative icon set', () => {
  const picker = modal.match(/<div[^>]*class="channel-type-picker"[\s\S]*?<\/div>/)?.[0] ?? ''
  assert.ok(picker)
  const iconBlock = modal.match(/const channelTypeIcons = \{([\s\S]*?)\} as const/)?.[1] ?? ''
  assert.ok(iconBlock)
  const iconEntries = Object.fromEntries(
    [...iconBlock.matchAll(/(\w+):\s*'([^']+)'/g)].map(match => [match[1], match[2]]),
  )
  assert.deepEqual(iconEntries, {
    wecom: 'wecom',
    wecom_app: 'wecom-app',
    feishu: 'feishu',
    dingtalk: 'dingtalk',
    telegram: 'telegram',
    kook: 'kook',
    webhook: 'webhook',
    smtp: 'smtp',
  })
  assert.deepEqual(Object.keys(iconEntries), Object.keys(channelTypes))

  for (const name of Object.values(iconEntries)) {
    assert.match(iconComponent, new RegExp(`\\| '${name.replace('-', '\\-')}'`))
    assert.match(iconComponent, new RegExp(`name === '${name.replace('-', '\\-')}'`))
  }
  assert.match(iconComponent, /<svg[\s\S]*aria-hidden="true"/)
  const optionButton = picker.match(/<button[\s\S]*?<\/button>/)?.[0] ?? ''
  assert.doesNotMatch(optionButton, /aria-label=/)
  assert.doesNotMatch(optionButton, /<title/)

  const option = css.match(/\.channel-type-option\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(option, /align-items:\s*center/)
  assert.match(option, /gap:\s*6px/)
  const icon = css.match(/\.channel-type-icon\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(icon, /width:\s*1em/)
  assert.match(icon, /height:\s*1em/)
  assert.match(icon, /flex:\s*0 0 1em/)
})

test('channel type options lock to the current value while editing', () => {
  assert.equal(channelTypeOptionDisabled(false, false, 'wecom', 'wecom'), false)
  assert.equal(channelTypeOptionDisabled(false, false, 'kook', 'wecom'), false)
  assert.equal(channelTypeOptionDisabled(false, true, 'wecom', 'wecom'), false)
  assert.equal(channelTypeOptionDisabled(false, true, 'wecom_app', 'wecom'), true)
  assert.equal(channelTypeOptionDisabled(false, true, 'smtp', 'wecom'), true)
  assert.equal(channelTypeOptionDisabled(true, false, 'wecom', 'wecom'), true)
  assert.equal(channelTypeOptionDisabled(true, true, 'wecom', 'wecom'), true)
  assert.match(modal, /const editing = computed\(\(\) => Boolean\(props\.channel\)\)/)
  assert.match(modal, /const type = ref<ChannelType>\(props\.channel\?\.type \?\? 'wecom'\)/)
  assert.match(modal, /if \(busy\.value \|\| editing\.value \|\| type\.value === next\) return/)
  assert.match(modal, /if \(busy\.value \|\| editing\.value \|\| !\(event\.target instanceof HTMLButtonElement\)\) return/)
  assert.match(modal, /:aria-readonly="editing \? 'true' : undefined"/)
  assert.match(
    modal,
    /await api\(`\/channels\$\{id \? `\/\$\{id\}` : ''\}`, id \? 'PUT' : 'POST', \{\s*name: name\.value\.trim\(\),\s*type: type\.value,/,
  )
  assert.match(css, /\.channel-type-option:disabled\s*\{[^}]*opacity:\s*0\.45/)
  assert.match(css, /\.channel-type-option:disabled\s*\{[^}]*cursor:\s*not-allowed/)
})

test('channel type radio keyboard navigation cycles and supports Home and End', () => {
  const choices = Object.keys(channelTypes)
  assert.equal(channelTypeForKey('wecom', 'ArrowRight', choices), 'wecom_app')
  assert.equal(channelTypeForKey('wecom', 'ArrowDown', choices), 'wecom_app')
  assert.equal(channelTypeForKey('smtp', 'ArrowRight', choices), 'wecom')
  assert.equal(channelTypeForKey('smtp', 'ArrowDown', choices), 'wecom')
  assert.equal(channelTypeForKey('wecom', 'ArrowLeft', choices), 'smtp')
  assert.equal(channelTypeForKey('wecom', 'ArrowUp', choices), 'smtp')
  assert.equal(channelTypeForKey('kook', 'Home', choices), 'wecom')
  assert.equal(channelTypeForKey('kook', 'End', choices), 'smtp')
  assert.equal(channelTypeForKey('wecom_app', 'Enter', choices), null)
  assert.equal(channelTypeForKey('wecom_app', ' ', choices), null)
  assert.equal(channelTypeForKey('wecom_app', 'Tab', choices), null)
  assert.equal(channelTypeForKey('wecom', 'ArrowRight', []), null)
})

test('channel type pills wrap on narrow screens and share platform picker visuals', () => {
  const picker = css.match(/\.channel-type-picker\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(picker, /display:\s*flex/)
  assert.match(picker, /flex-wrap:\s*wrap/)
  assert.match(picker, /gap:\s*8px/)

  const option = css.match(/\.channel-type-option\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(option, /display:\s*inline-flex/)
  assert.match(option, /border-radius:\s*999px/)
  assert.match(option, /border:\s*1\.5px solid var\(--border\)/)
  assert.match(option, /background:\s*var\(--surface-subtle\)/)
  assert.match(option, /white-space:\s*nowrap/)
  assert.match(option, /transition:\s*background-color 140ms ease/)

  const focus = css.match(/\.channel-type-option:focus-visible\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(focus, /border-color:\s*var\(--accent\)/)
  assert.match(focus, /box-shadow:\s*0 0 0 3px var\(--accent-ring\)/)

  const active = css.match(/\.channel-type-option\.active\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(active, /border-color:\s*var\(--accent\)/)
  assert.match(active, /background:\s*var\(--accent-soft\)/)
  assert.match(active, /color:\s*var\(--accent\)/)

  const mobile = css.match(/@media \(max-width: 640px\) \{([\s\S]*?)\n\}/)?.[1] ?? ''
  assert.match(mobile, /\.channel-type-picker\s*\{\s*gap:\s*6px;\s*\}/)
  assert.match(mobile, /\.channel-type-option\s*\{\s*padding:\s*7px 11px;\s*font-size:\s*12px;\s*\}/)
})

test('channel modal exposes KOOK bot token, channel id, and optional base url', () => {
  const block = modal.match(/\n\s*kook:\s*\[([\s\S]*?)\n\s*\],/)?.[1] ?? ''
  const fields = [...block.matchAll(/\{\s*key:[\s\S]*?\}/g)].map(match => match[0].replace(/\s+/g, ' '))
  assert.equal(fields.length, 4)

  assert.match(fields[0], /key: 'bot_token'/)
  assert.match(fields[0], /label: 'Bot Token'/)
  assert.match(fields[0], /kind: 'secret'/)
  assert.match(fields[0], /required: true/)

  assert.match(fields[1], /key: 'channel_id'/)
  assert.match(fields[1], /label: '频道 ID'/)
  assert.match(fields[1], /required: true/)

  assert.match(fields[2], /key: 'api_base_url'/)
  assert.match(fields[2], /label: '自定义 API Base URL'/)
  assert.match(fields[2], /kind: 'secret'/)
  assert.match(fields[2], /placeholder: '留空默认 https:\/\/www\.kookapp\.cn\/api\/v3，不要填写 \/message\/create'/)
  assert.match(fields[2], /clearable: true/)
  assert.doesNotMatch(fields[2], /required: true/)
  assert.match(fields[3], /key: 'message_style'/)
  assert.match(fields[3], /label: '消息样式'/)
  assert.match(fields[3], /options: \['card', 'text'\]/)
  assert.match(fields[3], /card: '卡片（推荐）'/)
  assert.match(fields[1], /开发者模式/)
  assert.match(fields[1], /\(chn\)\.\.\.\(chn\)/)
  assert.match(modal, /field\.clearable \? '已配置，清空后保存恢复默认' : '已配置，留空保持不变'/)
  assert.match(modal, /config = normalizeKookConfig\(config\)/)
  assert.match(modal, /kookConfigError\(config, \{/)
})

test('KOOK config validators accept numeric IDs and reject links, mentions, and malformed values', () => {
  for (const value of ['1', '123456', ' 12345678901234567890 ', '000123']) {
    assert.equal(validKookChannelId(value), true)
  }
  for (const value of [
    '', '   ', 'https://kookapp.cn/channels/123456', '(chn)123456(chn)', 'channel-123', '123 456',
    '１２３４５６', '123456789012345678901', 123456, null, undefined,
  ]) {
    assert.equal(validKookChannelId(value), false)
  }

  assert.deepEqual(normalizeKookConfig({
    bot_token: ' mock-token ', channel_id: ' 123456 ', api_base_url: ' https://proxy.example.com/kook/api/v3 ',
  }), {
    bot_token: 'mock-token', channel_id: '123456', api_base_url: 'https://proxy.example.com/kook/api/v3',
  })
  assert.equal(kookConfigError({ channel_id: '123456', api_base_url: '' }), null)
  assert.equal(kookConfigError({ channel_id: '(chn)123456(chn)' }), KOOK_CHANNEL_ID_ERROR)
  assert.equal(kookConfigError({ channel_id: '' }, { enabled: false }), null)
  assert.equal(
    kookConfigError({ channel_id: '123456', api_base_url: 'ftp://proxy.example.com' }),
    'KOOK API 地址必须为有效的 HTTP 或 HTTPS URL',
  )
  assert.equal(
    kookConfigError({ channel_id: '123456', api_base_url: 'https://www.kookapp.cn/api/v3/message/create' }),
    'KOOK API 地址请填写到 /api/v3，不要填写 /message/create',
  )
  assert.equal(
    kookConfigError(
      { channel_id: '123456', api_base_url: '已配置 (****)' },
      { apiBaseConfigured: true },
    ),
    null,
  )
})

test('Telegram API base URL is explicitly clearable like KOOK and WeCom app', () => {
  const block = modal.match(/\n\s*telegram:\s*\[([\s\S]*?)\n\s*\],/)?.[1] ?? ''
  const apiBase = block.match(/\{\s*key: 'api_base_url'[\s\S]*?\}/)?.[0] ?? ''
  assert.match(apiBase, /clearable: true/)
  assert.match(apiBase, /留空使用 Telegram 官方 API/)
  assert.match(modal, /field\.clearable && typeof existing === 'string' \? existing : ''/)
})

test('channel modal exposes WeCom app fields, validation, and submit normalization', () => {
  const block = modal.match(/\n\s*wecom_app:\s*\[([\s\S]*?)\n\s*\],/)?.[1] ?? ''
  const fields = [...block.matchAll(/\{\s*key:[\s\S]*?\}/g)].map(match => match[0].replace(/\s+/g, ' '))
  assert.equal(fields.length, 6)

  assert.match(fields[0], /key: 'corp_id'/)
  assert.match(fields[0], /label: 'CorpID'/)
  assert.match(fields[0], /required: true/)

  assert.match(fields[1], /key: 'agent_id'/)
  assert.match(fields[1], /label: 'AgentID'/)
  assert.match(fields[1], /kind: 'number'/)
  assert.match(fields[1], /required: true/)
  assert.match(fields[1], /min: 1/)

  assert.match(fields[2], /key: 'secret'/)
  assert.match(fields[2], /label: '应用 Secret'/)
  assert.match(fields[2], /kind: 'secret'/)
  assert.match(fields[2], /required: true/)

  assert.match(fields[3], /key: 'user_id'/)
  assert.match(fields[3], /label: '接收成员 UserID'/)
  assert.match(fields[3], /required: true/)
  assert.match(fields[3], /placeholder: '@all 或 userid1\|userid2'/)

  assert.match(fields[4], /key: 'api_base_url'/)
  assert.match(fields[4], /label: '代理地址 \/ API Base URL'/)
  assert.match(fields[4], /kind: 'secret'/)
  assert.match(fields[4], /clearable: true/)
  assert.match(fields[4], /placeholder: '默认 https:\/\/qyapi\.weixin\.qq\.com'/)
  assert.doesNotMatch(fields[4], /required: true/)
  assert.match(fields[5], /key: 'message_style'/)
  assert.match(fields[5], /options: \['card', 'text'\]/)
  assert.match(fields[5], /card: '卡片（推荐）'/)

  const saveBlock = modal.match(/async function save\(\) \{([\s\S]*?)\n\}/)?.[1] ?? ''
  assert.match(saveBlock, /if \(type\.value === 'wecom_app'\)/)
  assert.match(saveBlock, /config = normalizeWecomAppConfig\(config\)/)
  assert.match(saveBlock, /const secretConfigured = configuredValue\('secret'\)/)
  assert.match(saveBlock, /const problem = wecomAppError\(config, \{ enabled: enabled\.value, secretConfigured \}\)/)
  assert.match(saveBlock, /if \(problem\) \{\s*error\.value = problem\s*return\s*\}/)
  assert.match(saveBlock, /config,/)
  assert.match(modal, /:min="field\.min \?\? 1"/)
  assert.match(modal, /:max="field\.max"/)
  assert.match(modal, /自建应用需将接收成员加入可见范围/)
  assert.match(modal, /仅用微信接收时请开启微信插件/)
  assert.match(modal, /代理地址留空直连官方接口，填写时请使用可信的固定出口代理/)
})

test('all rich-media channels expose a card-first message style selector', () => {
  const richMediaTypes = ['wecom', 'wecom_app', 'feishu', 'dingtalk', 'telegram', 'kook', 'smtp']
  for (const type of richMediaTypes) {
    const block = modal.match(new RegExp(`\\n\\s*${type}:\\s*\\[([\\s\\S]*?)\\n\\s*\\],`))?.[1] ?? ''
    const field = block.match(/\{\s*key: 'message_style'[\s\S]*?\}/)?.[0] ?? ''
    assert.ok(field, `${type} should expose message_style`)
    assert.match(field, /options: \['card', 'text'\]/)
    assert.match(field, /optionLabels: \{ card: '卡片（推荐）', text: '纯文本' \}/)
  }
  assert.match(modal, /else if \(field\.options\) values\.value\[field\.key\] = typeof existing === 'string' \? existing : field\.options\[0\]/)
  assert.match(modal, /values\.value = \{\}/)
})

test('wecom app utility validators enforce supported formats', () => {
  for (const value of [1, 1000002, '1000002', ' 42 ']) {
    assert.equal(validAgentId(value), true)
  }
  for (const value of [
    0, -1, 1.5, '0', '-2', '1.5', 'abc', '', '   ', true, null, undefined, Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.equal(validAgentId(value), false)
  }

  for (const value of ['@all', 'alice', 'alice|bob', 'user.name_1-2@corp', ' @all ']) {
    assert.equal(validWecomUserId(value), true)
  }
  for (const value of [
    '', '   ', '@all|alice', 'alice|@all', 'alice|', '|alice', 'alice||bob',
    'alice bob', '张三', null, 12,
  ]) {
    assert.equal(validWecomUserId(value), false)
  }

  for (const value of [
    'https://qyapi.weixin.qq.com',
    'http://127.0.0.1:8080/wecom',
    'https://proxy.example.com/func/wecom/',
  ]) {
    assert.equal(validApiBaseUrl(value), true)
  }
  for (const value of [
    '', 'qyapi.weixin.qq.com', 'ftp://proxy.example.com', 'file:///etc/passwd', 'https://',
    'https://proxy.example.com/wecom path', 'https:\\proxy.example.com',
    'https://user:pass@proxy.example.com', 'https://proxy.example.com/wecom#fragment',
    'https://proxy.example.com:0/wecom', null, 123,
  ]) {
    assert.equal(validApiBaseUrl(value), false)
  }
})

test('wecom app config normalization and validation errors', () => {
  assert.deepEqual(normalizeWecomAppConfig({
    corp_id: ' ww-corp ',
    agent_id: '1000002',
    secret: 'app-secret',
    user_id: ' @all ',
    api_base_url: ' https://proxy.example.com/wecom/ ',
    unsupported: 'drop',
  }), {
    corp_id: 'ww-corp',
    agent_id: 1000002,
    secret: 'app-secret',
    user_id: '@all',
    api_base_url: 'https://proxy.example.com/wecom/',
  })

  const invalid = normalizeWecomAppConfig({ agent_id: 'abc' })
  assert.equal(invalid.agent_id, 'abc')
  assert.equal(invalid.secret, '')
  assert.equal(invalid.api_base_url, '')

  const valid = {
    corp_id: 'ww-corp',
    agent_id: '1000002',
    secret: 'app-secret',
    user_id: 'alice|bob',
    api_base_url: 'https://proxy.example.com/wecom/',
  }
  assert.equal(wecomAppError(valid), null)
  assert.equal(wecomAppError({ ...valid, api_base_url: '' }), null)
  assert.equal(wecomAppError({}, { enabled: false }), null)
  assert.equal(wecomAppError({ ...valid, secret: '' }, { secretConfigured: true }), null)
  assert.equal(wecomAppError({ ...valid, secret: '' }), '请填写企业微信应用 Secret')
  assert.equal(wecomAppError({ ...valid, secret: '   ' }), '请填写企业微信应用 Secret')
  assert.equal(
    wecomAppError({ ...valid, secret: '   ' }, { enabled: false }),
    '企业微信应用 Secret 不能为空',
  )
  assert.equal(wecomAppError({ ...valid, secret: 'bad\nsecret' }), '企业微信应用 Secret 格式无效')
  assert.equal(wecomAppError({ ...valid, corp_id: '' }), '请填写企业微信应用 CorpID')
  assert.equal(wecomAppError({ ...valid, corp_id: 'ww corp' }), '企业微信应用 CorpID 格式无效')
  assert.equal(wecomAppError({ ...valid, agent_id: 0 }), '企业微信应用 AgentID 必须为正整数')
  assert.equal(wecomAppError({ ...valid, agent_id: 'abc' }), '企业微信应用 AgentID 必须为正整数')
  assert.equal(
    wecomAppError({ ...valid, agent_id: 0 }, { enabled: false }),
    '企业微信应用 AgentID 必须为正整数',
  )
  assert.equal(wecomAppError({ ...valid, user_id: '' }), '请填写企业微信应用接收成员 UserID')
  assert.equal(
    wecomAppError({ ...valid, user_id: 'alice||bob' }),
    '接收成员 UserID 需填写 @all 或使用 | 分隔的成员账号',
  )
  assert.equal(
    wecomAppError({ ...valid, api_base_url: 'ftp://proxy.example.com' }),
    '代理地址必须为有效的 HTTP 或 HTTPS URL',
  )
})

test('channel view and README document KOOK configuration', () => {
  assert.match(view, /KOOK/)
  assert.match(readme, /通知渠道支持.*KOOK/)
  assert.match(readme, /KOOK 机器人/)
  assert.match(readme, /Bot Token/)
  assert.match(readme, /频道 ID/)
  assert.match(readme, /https:\/\/www\.kookapp\.cn\/api\/v3/)
  assert.match(readme, /POST \/message\/create/)
})

test('channel view and README document WeCom app configuration and proxy caveats', () => {
  assert.match(view, /企业微信应用消息/)
  assert.match(readme, /通知渠道支持.*企业微信应用消息/)
  assert.match(readme, /### 企业微信应用消息/)
  assert.match(readme, /我的企业 → 企业信息/)
  assert.match(readme, /创建自建应用/)
  assert.match(readme, /CorpID/)
  assert.match(readme, /AgentID/)
  assert.match(readme, /应用 Secret/)
  assert.match(readme, /接收成员 UserID/)
  assert.match(readme, /@all/)
  assert.match(readme, /userid1\|userid2/)
  assert.match(readme, /https:\/\/qyapi\.weixin\.qq\.com/)
  assert.match(readme, /GET \/cgi-bin\/gettoken/)
  assert.match(readme, /POST \/cgi-bin\/message\/send\?access_token=/)
  assert.match(readme, /msgtype: "text"/)
  assert.match(readme, /企业可信 IP/)
  assert.match(readme, /微信插件/)
  assert.match(readme, /不能绕过企业微信的企业可信 IP 或域名限制/)
  assert.match(readme, /代理会经手 Corp Secret 和 `access_token`/)
  assert.match(readme, /只使用自己可控且可信的代理/)
})

test('channel list renders enable state as an accessible toggle switch', () => {
  const switchButton = view.match(/<button\s+type="button"\s+role="switch"[\s\S]*?<\/button>/)?.[0] ?? ''
  assert.ok(switchButton)
  assert.match(switchButton, /class="jb-switch"/)
  assert.match(switchButton, /:class="\{ on: channel\.enabled \}"/)
  assert.match(switchButton, /:aria-checked="channel\.enabled"/)
  assert.match(
    switchButton,
    /:aria-label="channel\.enabled \? '停用渠道：' \+ channel\.name : '启用渠道：' \+ channel\.name"/,
  )
  assert.match(
    switchButton,
    /:title="channel\.enabled \? '已启用（点击停用）' : '已停用（点击启用）'"/,
  )
  assert.match(switchButton, /:disabled="pending === channel\.id"/)
  assert.match(switchButton, /@click="apply\(channel, 'toggle'\)"/)
  assert.match(switchButton, /<span class="jb-switch-thumb" \/>/)

  assert.doesNotMatch(view, /\{\{\s*channel\.enabled \? '停用' : '启用'\s*\}\}/)
  assert.match(view, /\{\{ channel\.enabled \? '已启用' : '已停用' \}\}/)
  assert.match(view, /pending\.value = channel\.id/)
  assert.match(view, /pending\.value = undefined/)
  assert.match(view, /await api\(base, 'PUT', \{ enabled: !channel\.enabled \}\)/)
  assert.doesNotMatch(view, /channel\.enabled\s*=/)
  assert.match(view, /await load\(\)/)
  assert.match(view, /catch \(failure\) \{\s*error\.value = messageFrom\(failure\)\s*\}/)
  assert.match(view, /apply\(channel, 'test'\)/)
  assert.match(view, /edit\(channel\)/)
  assert.match(view, /apply\(channel, 'delete'\)/)

  assert.match(css, /\.jb-switch\s*\{[\s\S]*?width:\s*40px;[\s\S]*?height:\s*22px;/)
  assert.match(css, /\.jb-switch\.on\s*\{[\s\S]*?background:\s*var\(--accent\);/)
  assert.match(css, /\.jb-switch:focus-visible\s*\{[\s\S]*?box-shadow:\s*0 0 0 3px var\(--accent-ring\);/)
  assert.match(css, /\.channel-row \.jb-switch\s*\{\s*margin-right:\s*0;\s*\}/)
})

test('delivery log filter query keeps limit and offset and combines active filters', () => {
  const empty = { channelId: '', eventType: '', status: '', streamerId: '' }
  assert.equal(logFilterQuery(empty, 50, 0), '/notification-logs?limit=50&offset=0')
  assert.equal(hasLogFilters(empty), false)

  assert.equal(
    logFilterQuery({ ...empty, channelId: ' 7 ' }, 50, 100),
    '/notification-logs?limit=50&offset=100&channel_id=7',
  )
  assert.equal(
    logFilterQuery({ ...empty, eventType: 'stream_online' }, 50, 0),
    '/notification-logs?limit=50&offset=0&event_type=stream_online',
  )
  assert.equal(
    logFilterQuery({ ...empty, status: 'failed' }, 50, 0),
    '/notification-logs?limit=50&offset=0&status=failed',
  )
  assert.equal(
    logFilterQuery({ ...empty, streamerId: '12' }, 50, 0),
    '/notification-logs?limit=50&offset=0&streamer_id=12',
  )
  assert.equal(
    logFilterQuery({
      channelId: '3', eventType: 'title_changed', status: 'success', streamerId: '9',
    }, 25, 25),
    '/notification-logs?limit=25&offset=25&channel_id=3&streamer_id=9&event_type=title_changed&status=success',
  )
  assert.equal(
    logFilterQuery({
      channelId: '3', eventType: 'monitor_alert', status: 'failed', streamerId: '9',
    }, 50, 0),
    '/notification-logs?limit=50&offset=0&channel_id=3&streamer_id=9&event_type=monitor_alert&status=failed',
  )

  assert.equal(hasLogFilters({ ...empty, channelId: '3' }), true)
  for (const event of Object.keys(eventNames)) {
    assert.equal(hasLogFilters({ ...empty, eventType: event }), true)
  }
  assert.equal(hasLogFilters({ ...empty, status: 'success' }), true)
  assert.equal(hasLogFilters({ ...empty, streamerId: '9' }), true)
  assert.equal(hasLogFilters({ ...empty, channelId: '0' }), false)
  assert.equal(hasLogFilters({ ...empty, streamerId: 'abc' }), false)
  assert.equal(hasLogFilters({ ...empty, eventType: 'toString' }), false)
  assert.equal(hasLogFilters({ ...empty, status: 'pending' }), false)

  for (const value of ['0', '-1', 'abc', '1.5', '']) {
    assert.equal(
      logFilterQuery({
        ...empty, channelId: value, streamerId: value, eventType: 'toString', status: 'pending',
      }, 50, 0),
      '/notification-logs?limit=50&offset=0',
    )
  }
})

test('delivery log total parsing and count labels handle fallback and partial pages', () => {
  assert.equal(parseLogTotal('12', 5), 12)
  assert.equal(parseLogTotal(' 0 ', 5), 0)
  assert.equal(parseLogTotal(null, 5), 5)
  assert.equal(parseLogTotal('abc', 5), 5)
  assert.equal(parseLogTotal('-2', 5), 5)
  assert.equal(parseLogTotal('1.5', 5), 5)

  assert.equal(logCountLabel(5, 5, false), '共 5 条')
  assert.equal(logCountLabel(5, 12, false), '显示 5 / 共 12 条')
  assert.equal(logCountLabel(2, 2, true), '显示 2 / 共 2 条')
  assert.equal(logCountLabel(0, 0, true), '显示 0 / 共 0 条')
})

test('channels view exposes delivery log filters, clear action, and filtered empty state', () => {
  assert.match(view, /class="log-filter-bar" role="group" aria-label="筛选投递日志"/)
  assert.match(
    view,
    /<span>渠道<\/span>[\s\S]*?<option value="">全部渠道<\/option>[\s\S]*?v-for="channel in channels"/,
  )
  assert.match(
    view,
    /<span>事件<\/span>[\s\S]*?<option value="">全部事件<\/option>[\s\S]*?v-for="option in eventFilterOptions"/,
  )
  assert.match(
    view,
    /<span>结果<\/span>[\s\S]*?<option value="">全部结果<\/option>[\s\S]*?<option value="success">成功<\/option>[\s\S]*?<option value="failed">失败<\/option>/,
  )
  assert.match(
    view,
    /<span>主播<\/span>[\s\S]*?<option value="">全部主播<\/option>[\s\S]*?v-for="streamer in streamers"/,
  )
  assert.match(view, /v-model="filterChannel"/)
  assert.match(view, /v-model="filterEvent"/)
  assert.match(view, /v-model="filterStatus"/)
  assert.match(view, /v-model="filterStreamer"/)
  assert.match(view, /eventFilterOptions = \(Object\.keys\(eventNames\) as EventType\[\]\)\.map/)
  assert.match(view, /streamerFilterLabel\(streamer: Streamer\)/)
  assert.match(view, /platformShort\[streamer\.platform\]/)

  assert.match(view, /@click="refreshLogs"/)
  assert.match(view, /function refreshLogs\(\) \{\s*offset\.value = 0\s*void loadLogs\(\)\s*\}/)
  assert.match(view, /@click="clearLogFilters"/)
  assert.match(view, /:disabled="!filteredLogs"/)
  assert.match(
    view,
    /function clearLogFilters\(\) \{\s*filterChannel\.value = ''\s*filterEvent\.value = ''\s*filterStatus\.value = ''\s*filterStreamer\.value = ''\s*offset\.value = 0\s*\}/,
  )
  assert.match(
    view,
    /watch\(\[filterChannel, filterEvent, filterStatus, filterStreamer\], \(\) => \{\s*offset\.value = 0\s*void loadLogs\(\)\s*\}\)/,
  )
  assert.match(
    view,
    /apiWithHeaders<Delivery\[\]>\(\s*logFilterQuery\(logFilters\.value, limit, offset\.value\)/,
  )
  assert.match(view, /logsTotal\.value = parseLogTotal\(headers\.get\('X-Total-Count'\), data\.length\)/)
  assert.match(view, /const requestId = \+\+logsRequest/)
  assert.match(view, /if \(requestId !== logsRequest\) return/)
  assert.match(
    view,
    /Promise\.all\(\[\s*api<Channel\[\]>\('\/channels'\),\s*api<Streamer\[\]>\('\/streamers'\),\s*\]\)/,
  )
  assert.match(view, /resetMissingLogFilters\(\)/)
  assert.match(view, /filteredLogs \? '没有符合条件的投递记录' : '当前没有投递日志'/)
  assert.match(view, /logCountLabel\(logs\.length, logsTotal, filteredLogs\)/)
  assert.match(view, /role="status" aria-live="polite"/)
  assert.match(view, /changeLogPage\(-limit\)/)
  assert.match(view, /changeLogPage\(limit\)/)
  assert.match(view, /:disabled="offset \+ logs\.length >= logsTotal"/)

  for (const column of ['时间', '渠道', '主播', '事件', '结果', '耗时', '详情']) {
    assert.match(view, new RegExp(`<th>${column}</th>`))
  }
  assert.match(view, /log\.status === 'success' \? 'live' : 'danger'/)
  assert.match(view, /eventNames\[log\.event_type\]/)
  assert.match(view, /delivery\.error_message/)
  assert.match(view, /<td class="hint">\{\{ log\.error_message \|\| '—' \}\}<\/td>/)
})

test('delivery log filter bar wraps on narrow screens and client exposes response headers', () => {
  const bar = css.match(/\.log-filter-bar\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(bar, /display:\s*flex/)
  assert.match(bar, /flex-wrap:\s*wrap/)
  assert.match(bar, /align-items:\s*flex-end/)
  const field = css.match(/\.log-filter-field\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(field, /min-width:\s*0/)
  assert.match(field, /max-width:\s*200px/)
  const actions = css.match(/\.log-filter-actions\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  assert.match(actions, /flex-wrap:\s*wrap/)
  assert.match(actions, /margin-left:\s*auto/)
  const mobile = css.match(/@media \(max-width: 640px\) \{([\s\S]*?)\n\}/)?.[1] ?? ''
  assert.match(
    mobile,
    /\.log-filter-field\s*\{\s*flex:\s*1 1 calc\(50% - 4px\);\s*max-width:\s*none;\s*\}/,
  )
  assert.match(mobile, /\.log-filter-actions\s*\{\s*width:\s*100%;\s*margin-left:\s*0;/)

  assert.match(client, /export async function apiWithHeaders<T>/)
  assert.match(client, /return \{ data: await readJson<T>\(response\), headers: response\.headers \}/)
})
