const assert = require('node:assert/strict')
const { beforeEach, test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

let definition
global.Page = page => { definition = page }
require('../pages/room-history/room-history')
delete global.Page

const NOW = Date.now()
const ago = (days, minutes = 0) => new Date(NOW - days * 86400000 - minutes * 60000).toISOString()
const rows = [
  { id: 1, platform: 'bilibili', title: '正在直播', started_at: ago(0, 30), ended_at: null, duration_seconds: null },
  { id: 2, platform: 'douyin', title: '两天前', started_at: ago(2, 120), ended_at: ago(2, 60), duration_seconds: 3600 },
  { id: 3, platform: 'douyu', title: '八天前', started_at: ago(8, 240), ended_at: ago(8, 210), duration_seconds: 1800 },
  { id: 4, platform: 'huya', title: '六十天前', started_at: ago(60, 180), ended_at: ago(60, 60), duration_seconds: 7200 }
]
let page
let requests

beforeEach(() => {
  requests = []
  const wx = {
    getStorageSync: () => ({ baseUrl: 'https://fixture.example.invalid' }),
    request: options => {
      requests.push(options)
      if (options.url.includes('/streamers/7')) {
        options.success({
          statusCode: 200,
          data: {
            id: 7, platform: 'bilibili', room_id: '100', nickname: '测试主播', displayName: '测试主播', alias: '测试主播',
            room_url: 'https://live.example.invalid/100', enabled: true, live_status: 'live', health_status: 'healthy',
            live_started_at: ago(0, 30), avatar_proxy_url: '', cover_proxy_url: ''
          }
        })
      } else {
        options.success({ statusCode: 200, data: structuredClone(rows) })
      }
    }
  }
  global.wx = wx
  page = Object.assign({}, definition, {
    data: structuredClone(definition.data),
    setData(values) { Object.assign(this.data, values) }
  })
})

test('room history refreshes from the full API and defaults to the last 30 days', async () => {
  page.setData({ id: '7' })
  await page.refresh()
  assert.equal(requests.length, 2)
  assert.match(requests[0].url, /\/api\/v1\/streamers\/7\?proxy_images=1$/)
  assert.match(requests[1].url, /limit=2000/)
  assert.equal(page.data.range, '30d')
  assert.deepEqual(page.data.ranges.map(item => item.label), ['近7天', '近30天', '全部'])
  assert.equal(page.data.recordView, 'list')
  assert.equal(page.data.room.statusLabel, '直播中 30 分钟')
  assert.equal(page.data.stats.count, 3)
  assert.equal(page.data.stats.totalLabel, '2 小时 0 分钟')
  assert.equal(page.data.stats.averageLabel, '40 分钟')
  assert.deepEqual(page.data.records.map(item => item.id), [1, 2, 3])
  assert.equal(page.data.records[0].live, true)
  assert.equal(page.data.records[0].endLabel, '现在')
  assert.equal(page.data.records[0].durationLabel, '30 分钟')
  assert.equal(page.data.monthGrid.weeks.length, 6)
})

test('range switching updates stats, records and heatmap together', async () => {
  page.setData({ id: '7' })
  await page.refresh()
  page.chooseRange({ currentTarget: { dataset: { range: '7d' } } })
  assert.equal(page.data.stats.count, 2)
  assert.equal(page.data.stats.totalLabel, '1 小时 30 分钟')
  assert.deepEqual(page.data.records.map(item => item.id), [1, 2])
  page.chooseRange({ currentTarget: { dataset: { range: 'all' } } })
  assert.equal(page.data.stats.count, 4)
  assert.equal(page.data.stats.longestLabel, '2 小时 0 分钟')
  assert.deepEqual(page.data.records.map(item => item.id), [1, 2, 3, 4])
  assert.equal(page.data.heatmap.length, 7)
  assert.ok(page.data.heatmap.every(day => day.cells.length === 24))
  const active = page.data.heatmap.flatMap(day => day.cells).filter(cell => !cell.empty)
  assert.ok(active.length > 0)
  assert.ok(active.every(cell => /^opacity:/.test(cell.style)))
  assert.ok(page.data.heatmap.flatMap(day => day.cells).some(cell => cell.empty && cell.style === ''))
})

test('running records and statistics advance with current time', async () => {
  page.setData({ id: '7' })
  await page.refresh()
  page.applyRows(rows, new Date(NOW + 15 * 60000))
  assert.equal(page.data.records[0].durationLabel, '45 分钟')
  assert.equal(page.data.records[0].endLabel, '现在')
  assert.equal(page.data.stats.totalLabel, '2 小时 15 分钟')
})

test('calendar view switches, navigates months and selects a day', async () => {
  page.setData({ id: '7' })
  await page.refresh()
  page.chooseView({ currentTarget: { dataset: { view: 'calendar' } } })
  assert.equal(page.data.recordView, 'calendar')
  const month = page.data.monthGrid.month
  const dataDay = page.data.monthGrid.days.find(item => item.count > 0)
  assert.ok(dataDay)
  page.selectDay({ currentTarget: { dataset: { key: dataDay.key } } })
  assert.equal(page.data.selectedDay.key, dataDay.key)
  page.shiftPeriod({ currentTarget: { dataset: { amount: '1' } } })
  assert.notEqual(page.data.monthGrid.month, month)
  assert.equal(page.data.selectedDay, null)
  page.chooseRange({ currentTarget: { dataset: { range: '7d' } } })
  assert.equal(page.data.selectedDay, null)
})

test('room history markup removes the legacy tabs and defensive copy', () => {
  const root = path.join(__dirname, '..', 'pages', 'room-history')
  const wxml = fs.readFileSync(path.join(root, 'room-history.wxml'), 'utf8')
  const js = fs.readFileSync(path.join(root, 'room-history.js'), 'utf8')
  for (const removed of ['概览', '三日', '数据不足', '常开播时段', '星期分布']) assert.ok(!wxml.includes(removed), removed)
  for (const added of ['开播规律', '直播记录', '列表', '日历', '直播中', 'heat-cell', 'day-track-fill']) assert.ok(wxml.includes(added), added)
  for (const label of ['近7天', '近30天', '全部']) assert.ok(js.includes(label), label)
  assert.match(js, /range: '30d'/)
})
