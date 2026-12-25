import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const docsSource = readFileSync(new URL('../src/utils/docs.ts', import.meta.url), 'utf8')
const appSource = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
const channelModalSource = readFileSync(new URL('../src/components/ChannelModal.vue', import.meta.url), 'utf8')
const overviewSource = readFileSync(new URL('../src/views/OverviewView.vue', import.meta.url), 'utf8')
const dashboardSource = readFileSync(new URL('../src/views/DashboardView.vue', import.meta.url), 'utf8')
const channelsViewSource = readFileSync(new URL('../src/views/ChannelsView.vue', import.meta.url), 'utf8')
const settingsViewSource = readFileSync(new URL('../src/views/SettingsView.vue', import.meta.url), 'utf8')

test('docs utility defines official homepage base and all eight channel tutorial URLs', () => {
  assert.match(docsSource, /https:\/\/app\.shenb\.net\/Live-Monitor/)
  for (const key of ['wecom', 'wecom_app', 'feishu', 'dingtalk', 'telegram', 'kook', 'webhook', 'smtp']) {
    assert.match(docsSource, new RegExp(`\\b${key}:`))
  }
  assert.match(docsSource, /wecom-app\.html/)
  assert.match(docsSource, /channels\.html#_1-企业微信群机器人/)
  assert.match(docsSource, /channels\.html#_7-smtp-邮件/)
})

test('web views expose contextual official docs links in topbar, channel modal, overview, alerts and settings', () => {
  assert.match(appSource, /DOCS_HOME/)
  assert.match(appSource, /DOCS_FAQ/)
  assert.match(channelModalSource, /channelDocUrl\(type\)/)
  assert.match(overviewSource, /DOCS_USAGE/)
  assert.match(overviewSource, /DOCS_FAQ/)
  assert.match(overviewSource, /platformAlertDocUrl\(platform\)/)
  assert.match(dashboardSource, /platformAlertDocUrl\(platform\)/)
  assert.match(channelsViewSource, /DOCS_NOTIFICATIONS/)
  assert.match(channelsViewSource, /DOCS_FAQ/)
  assert.match(settingsViewSource, /DOCS_EXTENSION/)
  assert.match(settingsViewSource, /DOCS_API/)
  assert.match(settingsViewSource, /DOCS_BACKUP/)
})
