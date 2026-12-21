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
let pagedRows = null

beforeEach(() => {
  requests = []
  pagedRows = null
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
        if (!pagedRows) {
          options.success({ statusCode: 200, data: structuredClone(rows) })
          return
        }
        const limit = Number(options.url.match(/limit=(\d+)/)[1])
        const offset = Number((options.url.match(/offset=(\d+)/) || [0, 0])[1])
        options.success({ statusCode: 200, data: structuredClone(pagedRows.slice(offset, offset + limit)) })
      }
    }
  }
  global.wx = wx
  page = Object.assign({}, definition, {
    data: structuredClone(definition.data),
    setData(values) { Object.assign(this.data, values) }
  })
})

test('room history refreshes from the full API and defaults to all history', async () => {
  page.setData({ id: '7' })
  await page.refresh()
  assert.equal(requests.length, 2)
  assert.match(requests[0].url, /\/api\/v1\/streamers\/7\?proxy_images=1$/)
  assert.match(requests[1].url, /limit=2000/)
  assert.equal(page.data.range, 'all')
  assert.deepEqual(page.data.ranges.map(item => item.label), ['近7天', '近30天', '全部'])
  assert.equal(page.data.recordView, 'list')
  assert.equal(page.data.room.statusLabel, '直播中 30 分钟')
  assert.equal(page.data.stats.count, 4)
  assert.equal(page.data.stats.totalLabel, '4 小时 0 分钟')
  assert.equal(page.data.stats.averageLabel, '1 小时 0 分钟')
  assert.equal(page.data.stats.longestLabel, '2 小时 0 分钟')
  assert.deepEqual(page.data.records.map(item => item.id), [1, 2, 3, 4])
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
  assert.ok(page.data.heatmap.length >= 9)
  assert.ok(page.data.heatmap.every(week => week.cells.length === 7))
  const active = page.data.heatmap.flatMap(week => week.cells).filter(cell => cell.value > 0)
  assert.ok(active.length > 0)
  assert.ok(active.every(cell => !cell.padding && cell.opacity > 0.2 && cell.opacity <= 1))
  assert.ok(page.data.heatmap.flatMap(week => week.cells).some(cell => cell.key && !cell.padding && cell.value === 0 && cell.opacity === 1))
  page.chooseRange({ currentTarget: { dataset: { range: '30d' } } })
  assert.equal(page.data.stats.count, 3)
  assert.equal(page.data.stats.totalLabel, '2 小时 0 分钟')
  assert.equal(page.data.heatmap.flatMap(week => week.cells).filter(cell => !cell.padding).length, 30)
  page.chooseRange({ currentTarget: { dataset: { range: '7d' } } })
  assert.equal(page.data.heatmap.flatMap(week => week.cells).filter(cell => !cell.padding).length, 7)
})

test('running records and statistics advance with current time', async () => {
  page.setData({ id: '7' })
  await page.refresh()
  page.applyRows(rows, new Date(NOW + 15 * 60000))
  assert.equal(page.data.records[0].durationLabel, '45 分钟')
  assert.equal(page.data.records[0].endLabel, '现在')
  assert.equal(page.data.stats.totalLabel, '4 小时 15 分钟')
})

test('room history keeps one track with both overnight fills and a full track for multi-day records', () => {
  const now = new Date(2026, 11, 21, 12, 0, 0)
  const local = (y, m, d, h, min = 0) => new Date(y, m - 1, d, h, min).toISOString()
  page.setData({ id: '7' })
  page.applyRows([
    {
      id: 1, platform: 'bilibili', title: '跨午夜通关',
      started_at: local(2026, 12, 19, 23, 10), ended_at: local(2026, 12, 20, 1, 25)
    },
    {
      id: 2, platform: 'douyin', title: '跨多天连播',
      started_at: local(2026, 12, 15, 22, 0), ended_at: local(2026, 12, 18, 2, 30)
    }
  ], now)
  const overnight = page.data.records.find(record => record.id === 1)
  assert.equal(overnight.dateLabel, '12月19日')
  assert.equal(overnight.startLabel, '23:10')
  assert.equal(overnight.endLabel, '01:25')
  assert.equal(overnight.durationLabel, '2 小时 15 分钟')
  assert.match(overnight.progressLabel, /跨日按每日时刻合并.*2026-12-19 23:10:00 至 2026-12-20 01:25:00/)
  assert.deepEqual(overnight.progress.map(segment => segment.left), ['96.528%', '0.000%'])
  assert.deepEqual(overnight.progress.map(segment => segment.width), ['3.472%', '5.903%'])
  assert.equal(overnight.progress[0].style, `left:96.528%;width:3.472%;background:${overnight.color}`)
  assert.equal(overnight.progress[1].style, `left:0.000%;width:5.903%;background:${overnight.color}`)

  const multiDay = page.data.records.find(record => record.id === 2)
  assert.deepEqual(multiDay.progress.map(segment => [segment.left, segment.width]), [['0.000%', '100.000%']])
  assert.match(multiDay.progressLabel, /2026-12-15 22:00:00 至 2026-12-18 02:30:00/)
  assert.equal(multiDay.durationLabel, '52 小时 30 分钟')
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

test('empty range formats zero durations and keeps the longest placeholder', async () => {
  page.setData({ id: '7' })
  await page.refresh()
  page.applyRows([], new Date(NOW))
  assert.equal(page.data.stats.count, 0)
  assert.equal(page.data.stats.totalLabel, '0 秒')
  assert.equal(page.data.stats.averageLabel, '0 秒')
  assert.equal(page.data.stats.longestLabel, '—')
  const cells = page.data.heatmap.flatMap(week => week.cells).filter(cell => !cell.padding)
  assert.equal(cells.length, 1)
  assert.equal(cells[0].value, 0)
})

test('all history reads more than two thousand rows through the API offset', async () => {
  pagedRows = Array.from({ length: 4001 }, (_, index) => ({ ...rows[index % rows.length], id: index + 1 }))
  page.setData({ id: '7' })
  await page.refresh()
  assert.equal(page.data.stats.count, 4001)
  assert.deepEqual(requests.filter(item => item.url.includes('/sessions')).map(item => item.url.match(/offset=(\d+)/)?.[1] || '0'), ['0', '2000', '4000'])
  assert.ok(requests.every(item => item.url.includes('/sessions') ? item.url.match(/limit=(\d+)/)[1] === '2000' : true))
})

test('room history markup removes the legacy tabs and defensive copy', () => {
  const root = path.join(__dirname, '..', 'pages', 'room-history')
  const wxml = fs.readFileSync(path.join(root, 'room-history.wxml'), 'utf8')
  const js = fs.readFileSync(path.join(root, 'room-history.js'), 'utf8')
  for (const removed of ['概览', '三日', '数据不足', '常开播时段', '星期分布']) assert.ok(!wxml.includes(removed), removed)
  for (const added of ['开播规律', '直播记录', '列表', '日历', '直播中', 'heat-cell', 'day-track-fill']) assert.ok(wxml.includes(added), added)
  for (const label of ['近7天', '近30天', '全部']) assert.ok(js.includes(label), label)
  assert.match(js, /range: 'all'/)
  for (const added of ['heat-weekdays', 'heat-weeks', 'heat-legend', 'is-padding']) assert.ok(wxml.includes(added), added)
  assert.match(wxml, /class="copy-room primary action-button"/)
  assert.match(fs.readFileSync(path.join(root, 'room-history.wxss'), 'utf8'), /\.heat-scroll \{ flex: 1; width: 0;/)
  assert.ok(wxml.indexOf('class="heat-weekdays"') < wxml.indexOf('<scroll-view class="heat-scroll"'))
  assert.match(fs.readFileSync(path.join(root, 'room-history.wxss'), 'utf8'), /\.heat-weekdays \{[^}]*align-self: flex-start;[^}]*flex: 0 0 64rpx;/)
  assert.match(wxml, /class="day-track" aria-role="img" aria-label="\{\{item\.progressLabel\}\}">\s*<view wx:for="\{\{item\.progress\}\}"[^>]*class="day-track-fill"/)
  assert.doesNotMatch(wxml, /class="day-progress-date"/)
})
