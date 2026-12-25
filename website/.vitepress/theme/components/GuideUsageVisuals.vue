<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'

defineProps<{
  scene: 'add-streamer' | 'debounce' | 'overview-gantt' | 'history-overnight' | 'douyin-cookie'
}>()

// Interactive Gantt density switcher
const ganttDays = ref<1 | 3 | 7>(1)

const ganttTicks = computed(() => {
  if (ganttDays.value === 1) {
    return ['00:00', '06:00', '12:00', '18:00', '24:00']
  }
  if (ganttDays.value === 3) {
    return ['12-22', '12-23 00:00', '12-24 00:00', '今日 24:00']
  }
  return ['12-18', '12-20', '12-22', '12-24']
})

const ganttRows = computed(() => {
  if (ganttDays.value === 1) {
    return [
      {
        name: '星夜观测台',
        plat: 'B站',
        color: '#e24989',
        bars: [
          { left: 2, width: 10, label: '00:00-02:15' },
          { left: 77, width: 7.5, live: true, label: '18:33 直播中' },
        ],
      },
      {
        name: '林间电台FM',
        plat: '抖音',
        color: '#fe6b00',
        bars: [
          { left: 50, width: 11, label: '12:00-14:40' },
          { left: 80, width: 4.5, live: true, label: '19:21 直播中' },
        ],
      },
      {
        name: '硬件实验室',
        plat: '斗鱼',
        color: '#13a9ce',
        bars: [
          { left: 74.5, width: 10, live: true, label: '17:57 直播中' },
        ],
      },
      {
        name: '周末下棋局',
        plat: '虎牙',
        color: '#f7a600',
        bars: [
          { left: 37, width: 9, label: '09:00-11:10' },
          { left: 81.5, width: 3, live: true, label: '19:39 直播中' },
        ],
      },
    ]
  }
  if (ganttDays.value === 3) {
    return [
      {
        name: '星夜观测台',
        plat: 'B站',
        color: '#e24989',
        bars: [
          { left: 24, width: 8, label: '' },
          { left: 58, width: 11, label: '' },
          { left: 86, width: 6, live: true, label: '' },
        ],
      },
      {
        name: '林间电台FM',
        plat: '抖音',
        color: '#fe6b00',
        bars: [
          { left: 16, width: 7, label: '' },
          { left: 48, width: 6, label: '' },
          { left: 79, width: 5, label: '' },
          { left: 88, width: 4, live: true, label: '' },
        ],
      },
      {
        name: '硬件实验室',
        plat: '斗鱼',
        color: '#13a9ce',
        bars: [
          { left: 11, width: 9, label: '' },
          { left: 43, width: 10, label: '' },
          { left: 84, width: 8, live: true, label: '' },
        ],
      },
      {
        name: '周末下棋局',
        plat: '虎牙',
        color: '#f7a600',
        bars: [
          { left: 28, width: 6, label: '' },
          { left: 60, width: 7, label: '' },
          { left: 89, width: 3, live: true, label: '' },
        ],
      },
    ]
  }
  return [
    {
      name: '星夜观测台',
      plat: 'B站',
      color: '#e24989',
      bars: [
        { left: 7, width: 5, label: '' },
        { left: 22, width: 6, label: '' },
        { left: 49, width: 5, label: '' },
        { left: 65, width: 6, label: '' },
        { left: 80, width: 6, label: '' },
        { left: 91, width: 4, live: true, label: '' },
      ],
    },
    {
      name: '林间电台FM',
      plat: '抖音',
      color: '#fe6b00',
      bars: [
        { left: 12, width: 4, label: '' },
        { left: 30, width: 5, label: '' },
        { left: 44, width: 4, label: '' },
        { left: 58, width: 5, label: '' },
        { left: 75, width: 5, label: '' },
        { left: 92, width: 3, live: true, label: '' },
      ],
    },
    {
      name: '硬件实验室',
      plat: '斗鱼',
      color: '#13a9ce',
      bars: [
        { left: 15, width: 6, label: '' },
        { left: 38, width: 7, label: '' },
        { left: 68, width: 6, label: '' },
        { left: 90, width: 5, live: true, label: '' },
      ],
    },
    {
      name: '周末下棋局',
      plat: '虎牙',
      color: '#f7a600',
      bars: [
        { left: 5, width: 5, label: '' },
        { left: 34, width: 5, label: '' },
        { left: 62, width: 5, label: '' },
        { left: 92, width: 3, live: true, label: '' },
      ],
    },
  ]
})

const nowLineLeft = computed(() => (ganttDays.value === 1 ? '84.5%' : ganttDays.value === 3 ? '92%' : '95%'))

// Interactive history range switcher for 星夜观测台
const histRange = ref<'all' | '30d' | '7d'>('all')
const histStats = computed(() => {
  if (histRange.value === '7d') {
    return { count: '6 场', total: '14小时20分', avg: '2小时23分', peak: '20:00 – 24:00' }
  }
  if (histRange.value === '30d') {
    return { count: '24 场', total: '58小时15分', avg: '2小时25分', peak: '20:00 – 01:00' }
  }
  return { count: '86 场', total: '214小时40分', avg: '2小时30分', peak: '20:00 – 01:00' }
})

// Real browser-extension/popup.html + lib/cookies.js platform specs
type ExtPlatform = 'douyin' | 'bilibili' | 'huya' | 'douyu'
const extPlatform = ref<ExtPlatform>('douyin')
const extCheckAfterSync = ref(true)
const extPlatforms: Array<{
  key: ExtPlatform
  name: string
  dot: string
  count: number
  httpOnly: number
  fields: string[]
}> = [
  { key: 'douyin', name: '抖音', dot: '#e11d48', count: 18, httpOnly: 5, fields: ['ttwid', 'sessionid'] },
  { key: 'bilibili', name: 'B站', dot: '#2563eb', count: 14, httpOnly: 3, fields: ['SESSDATA', 'bili_jct', 'DedeUserID'] },
  { key: 'huya', name: '虎牙', dot: '#d97706', count: 11, httpOnly: 2, fields: ['yyuid', 'udb_uid'] },
  { key: 'douyu', name: '斗鱼', dot: '#ea580c', count: 12, httpOnly: 3, fields: ['acf_uid', 'acf_auth'] },
]
const activeExtSpec = computed(
  () => extPlatforms.find((item) => item.key === extPlatform.value) ?? extPlatforms[0],
)
const activeExtSummaryText = computed(() => {
  const s = activeExtSpec.value
  return `${s.name}：已读取 ${s.count} 项（含 ${s.fields.map((f) => `${f} ✓`).join('、')}）`
})

// 14 weeks x 7 days deterministic heatmap levels (0..4)
const heatmapWeeks = [
  [0, 1, 0, 2, 1, 3, 2],
  [1, 0, 2, 1, 0, 4, 2],
  [0, 2, 1, 0, 2, 3, 1],
  [1, 1, 0, 3, 2, 2, 0],
  [0, 0, 2, 1, 3, 4, 2],
  [2, 1, 1, 0, 2, 3, 1],
  [0, 2, 3, 1, 0, 2, 2],
  [1, 0, 1, 2, 4, 3, 1],
  [0, 1, 2, 0, 2, 4, 3],
  [2, 0, 1, 3, 1, 2, 2],
  [0, 2, 0, 1, 3, 4, 1],
  [1, 1, 2, 2, 0, 3, 2],
  [0, 3, 1, 2, 3, 4, 2],
  [1, 2, 3, 2, 4, 3, 2],
]
</script>

<template>
  <!-- Scene 1: Add Streamer Modal (1:1 faithful to StreamerModal.vue) -->
  <figure v-if="scene === 'add-streamer'" class="gu-wrap">
    <div class="gu-modal">
      <div class="gu-modal-head">
        <strong>添加主播</strong>
        <span class="gu-close" aria-hidden="true">✕</span>
      </div>

      <div class="gu-modal-body">
        <div class="gu-field">
          <span class="gu-label">平台</span>
          <div class="gu-plat-grid">
            <span class="gu-tile">自动识别</span>
            <span class="gu-tile active">哔哩哔哩</span>
            <span class="gu-tile">抖音</span>
            <span class="gu-tile">斗鱼</span>
            <span class="gu-tile">虎牙</span>
          </div>
        </div>

        <div class="gu-two-col">
          <div class="gu-field">
            <span class="gu-label">输入方式</span>
            <div class="gu-seg">
              <span class="active">直播间号</span>
              <span>用户 UID</span>
            </div>
          </div>
          <div class="gu-field">
            <span class="gu-label">直播间号或链接</span>
            <div class="gu-input-row">
              <span class="gu-input mono">https://live.bilibili.com/21452505</span>
              <span class="gu-btn">解析预览</span>
            </div>
          </div>
        </div>

        <div class="gu-resolve">
          <div class="gu-resolve-badge">✓ 解析成功</div>
          <div class="gu-resolve-grid">
            <div><span>平台</span><b class="gu-pill-bili">哔哩哔哩</b></div>
            <div><span>主播昵称</span><strong>星夜观测台</strong></div>
            <div><span>实际直播间号</span><code>21452505</code></div>
            <div><span>直播间链接</span><span class="gu-link">https://live.bilibili.com/21452505</span></div>
          </div>
        </div>

        <div class="gu-two-col">
          <div class="gu-field">
            <span class="gu-label">自定义备注</span>
            <span class="gu-input">星夜观测台</span>
          </div>
          <div class="gu-field">
            <span class="gu-label">分组名称</span>
            <span class="gu-input">天文摄影</span>
          </div>
        </div>

        <div class="gu-checks">
          <span class="gu-chk on"><i>✓</i>启用监控</span>
          <span class="gu-chk on"><i>✓</i>启用通知</span>
        </div>

        <div class="gu-sub-box">
          <div class="gu-sub-title">指定通知渠道 <small>不勾选时默认发往所有已启用的全局渠道</small></div>
          <div class="gu-checks">
            <span class="gu-chk on"><i>✓</i>企业微信应用消息</span>
            <span class="gu-chk on"><i>✓</i>KOOK 频道推送</span>
            <span class="gu-chk"><i></i>Telegram Bot</span>
          </div>
        </div>
      </div>

      <div class="gu-modal-foot">
        <span class="gu-btn">取消</span>
        <span class="gu-btn primary">✓ 保存</span>
      </div>
    </div>

    <figcaption class="gu-cap">
      <strong>添加主播与解析预览</strong>
      <span>粘贴链接解析后自动填充平台与直播间号，可设置分组并按主播绑定通知渠道。</span>
    </figcaption>
  </figure>

  <!-- Scene 2: Polling & Debounce State Machine Timeline -->
  <figure v-else-if="scene === 'debounce'" class="gu-wrap">
    <div class="gu-panel">
      <div class="gu-panel-head">
        <strong>状态机防抖时序（以星夜观测台一次完整开播为例）</strong>
        <span class="gu-tag-mono">online=1 · offline=2 · startup_silent=true</span>
      </div>

      <div class="gu-timeline">
        <div class="gu-step is-muted">
          <div class="gu-step-time">T0 · 启动首轮</div>
          <div class="gu-step-dot"></div>
          <div class="gu-step-state">离线 / 同步基线</div>
          <div class="gu-step-act">静默同步，不发推送</div>
        </div>

        <div class="gu-step is-live">
          <div class="gu-step-time">T1 · 18:33</div>
          <div class="gu-step-dot"></div>
          <div class="gu-step-state">检测开播 (1/1)</div>
          <div class="gu-step-act">建场次 + 发开播通知</div>
        </div>

        <div class="gu-step is-warn">
          <div class="gu-step-time">T2 · 19:15</div>
          <div class="gu-step-dot"></div>
          <div class="gu-step-state">上游超时 / 502</div>
          <div class="gu-step-act">保留直播中，不误报</div>
        </div>

        <div class="gu-step is-pending">
          <div class="gu-step-time">T3 · 20:15</div>
          <div class="gu-step-dot"></div>
          <div class="gu-step-state">首次离线 (1/2)</div>
          <div class="gu-step-act">等待复核，暂不闭合</div>
        </div>

        <div class="gu-step is-done">
          <div class="gu-step-time">T4 · 20:16</div>
          <div class="gu-step-dot"></div>
          <div class="gu-step-state">连续离线 (2/2)</div>
          <div class="gu-step-act">闭合场次 · 发下播通知</div>
        </div>
      </div>

      <div class="gu-db-foot">
        <span>默认轮询间隔 <b>60 秒</b></span>
        <span>单次请求超时 <b>10 秒</b></span>
        <span>下播自动结算 <b>1 小时 42 分</b> 友好中文时长</span>
      </div>
    </div>

    <figcaption class="gu-cap">
      <strong>状态机防抖与确认流程</strong>
      <span>开播确认 1 次即触发通知，下播连续确认 2 次后闭合场次，接口异常时保留上次确认状态。</span>
    </figcaption>
  </figure>

  <!-- Scene 3: Overview & Interactive 1/3/7 Day Gantt -->
  <figure v-else-if="scene === 'overview-gantt'" class="gu-wrap">
    <div class="gu-panel">
      <div class="gu-gantt-top">
        <div class="gu-gantt-title">
          <strong>开播甘特图</strong>
          <span>固定左侧主播列 · 午夜分割线 · 当前时间线</span>
        </div>
        <div class="gu-seg" role="tablist" aria-label="切换甘特图时间轴密度">
          <button type="button" :class="{ active: ganttDays === 1 }" @click="ganttDays = 1">1天</button>
          <button type="button" :class="{ active: ganttDays === 3 }" @click="ganttDays = 3">3天</button>
          <button type="button" :class="{ active: ganttDays === 7 }" @click="ganttDays = 7">7天</button>
        </div>
      </div>

      <div class="gu-gantt-table">
        <!-- Header Row -->
        <div class="gu-g-row is-head">
          <div class="gu-g-sticky">主播（已固定）</div>
          <div class="gu-g-axis">
            <span v-for="t in ganttTicks" :key="t">{{ t }}</span>
            <div class="gu-now-badge" :style="{ left: nowLineLeft }">20:15</div>
          </div>
        </div>

        <!-- Streamer Rows -->
        <div v-for="row in ganttRows" :key="row.name" class="gu-g-row">
          <div class="gu-g-sticky">
            <i class="gu-g-dot" :style="{ background: row.color }"></i>
            <span class="gu-g-name">{{ row.name }}</span>
            <small>{{ row.plat }}</small>
          </div>
          <div class="gu-g-track">
            <span v-if="ganttDays === 3" class="gu-midnight" style="left: 33.3%"></span>
            <span v-if="ganttDays === 3" class="gu-midnight" style="left: 66.6%"></span>
            <span v-if="ganttDays === 7" class="gu-midnight" style="left: 28.5%"></span>
            <span v-if="ganttDays === 7" class="gu-midnight" style="left: 57%"></span>
            <span v-if="ganttDays === 7" class="gu-midnight" style="left: 85.7%"></span>
            <span class="gu-now-line" :style="{ left: nowLineLeft }"></span>
            <span
              v-for="(bar, idx) in row.bars"
              :key="idx"
              class="gu-g-bar"
              :class="{ 'is-live': bar.live }"
              :style="{ left: `${bar.left}%`, width: `${bar.width}%`, background: row.color }"
              :title="bar.label"
            ></span>
          </div>
        </div>
      </div>

      <div class="gu-gantt-legend">
        <span><i style="background:#e24989"></i>哔哩哔哩</span>
        <span><i style="background:#fe6b00"></i>抖音</span>
        <span><i style="background:#13a9ce"></i>斗鱼</span>
        <span><i style="background:#f7a600"></i>虎牙</span>
        <span class="gu-legend-now"><i class="line"></i>当前时间线（贯穿表头）</span>
      </div>
    </div>

    <figcaption class="gu-cap">
      <strong>概览开播甘特图</strong>
      <span>支持 1 天 / 3 天 / 7 天密度切换，横向滚动时固定主播列并在边界增量加载历史场次。</span>
    </figcaption>
  </figure>

  <!-- Scene 4: Single Streamer History Heatmap & Overnight Single-Track 24h -->
  <figure v-else-if="scene === 'history-overnight'" class="gu-wrap">
    <div class="gu-panel">
      <div class="gu-hist-head">
        <div class="gu-hist-who">
          <span class="gu-avatar">星</span>
          <div>
            <div class="gu-hist-title">
              <strong>星夜观测台</strong>
              <span class="gu-pill-bili">哔哩哔哩</span>
              <span class="gu-live-chip">● LIVE · 1小时42分</span>
            </div>
            <div class="gu-hist-sub">#21452505 · 天文摄影 · 深空摄影后期交流</div>
          </div>
        </div>

        <div class="gu-seg" role="tablist" aria-label="切换统计范围">
          <button type="button" :class="{ active: histRange === '7d' }" @click="histRange = '7d'">近7天</button>
          <button type="button" :class="{ active: histRange === '30d' }" @click="histRange = '30d'">近30天</button>
          <button type="button" :class="{ active: histRange === 'all' }" @click="histRange = 'all'">全部</button>
        </div>
      </div>

      <div class="gu-stat-strip">
        <div><span>开播场次</span><strong>{{ histStats.count }}</strong></div>
        <div><span>累计时长</span><strong>{{ histStats.total }}</strong></div>
        <div><span>平均时长</span><strong>{{ histStats.avg }}</strong></div>
        <div><span>常见时段</span><strong>{{ histStats.peak }}</strong></div>
      </div>

      <!-- Heatmap -->
      <div class="gu-hm-box">
        <div class="gu-hm-head">
          <span>开播日历热力图（近 14 周）</span>
          <span class="gu-hm-scale">少 <i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i> 多</span>
        </div>
        <div class="gu-hm-body">
          <div class="gu-hm-days" aria-hidden="true">
            <span>一</span><span>三</span><span>五</span><span>日</span>
          </div>
          <div class="gu-hm-grid">
            <div v-for="(week, wi) in heatmapWeeks" :key="wi" class="gu-hm-col">
              <span v-for="(lv, di) in week" :key="di" class="gu-hm-cell" :class="`lv${lv}`"></span>
            </div>
          </div>
        </div>
      </div>

      <!-- Session list -->
      <div class="gu-ov-box">
        <div class="gu-ov-head">
          <strong>历史开播记录</strong>
          <span>列表与日历视图</span>
        </div>

        <div class="gu-ov-row">
          <div class="gu-ov-meta">
            <strong>12-24（进行中）</strong>
            <span>18:33 — 至今 · 1小时42分</span>
          </div>
          <div class="gu-ov-track">
            <span class="gu-ov-seg is-live" style="left: 77.3%; width: 7.2%;"></span>
          </div>
        </div>

        <div class="gu-ov-row is-highlight">
          <div class="gu-ov-meta">
            <strong>12-22</strong>
            <span>22:30 — 次日 02:15 · 3小时45分</span>
          </div>
          <div class="gu-ov-track">
            <span class="gu-ov-seg is-wrap" style="left: 0%; width: 9.4%;"></span>
            <span class="gu-ov-seg is-wrap" style="left: 93.75%; width: 6.25%;"></span>
          </div>
        </div>
      </div>
    </div>

    <figcaption class="gu-cap">
      <strong>单主播历史统计与日历热力图</strong>
      <span>默认展示「全部」统计并支持切换近 7 天 / 近 30 天，集中呈现活跃热力图与开播记录。</span>
    </figcaption>
  </figure>

  <!-- Scene 5: Douyin Anti-Risk Control & Cookie Maintenance -->
  <figure v-else class="gu-wrap">
    <div class="gu-dy-grid">
      <!-- Left: Serial Queue & Throttled State -->
      <div class="gu-panel">
        <div class="gu-panel-head">
          <strong>抖音串行防风控队列</strong>
          <span class="gu-tag-mono">并发 = 1</span>
        </div>

        <div class="gu-queue">
          <div class="gu-q-node">
            <span class="gu-pill-dy">抖音</span>
            <strong>林间电台FM</strong>
            <code>#88342019</code>
          </div>
          <div class="gu-q-wait">⏱ 随机等待 3 – 6 秒</div>
          <div class="gu-q-node">
            <span class="gu-pill-dy">抖音</span>
            <strong>下一抖音直播间</strong>
            <code>串行检测</code>
          </div>
        </div>

        <div class="gu-limit-card">
          <div class="gu-limit-top">
            <strong>触发风控 / 验证页时的表现</strong>
            <span class="gu-limit-badge">上次直播 · 检测受限</span>
          </div>
          <p>保留上次确认状态不误报下播，并对抖音平台自动执行指数退避，待 Cookie 恢复后立即恢复轮询。</p>
        </div>
      </div>

      <!-- Right: Authentic browser-extension/popup.html UI -->
      <div class="gu-ext-shell">
        <header class="gu-ext-header">
          <div class="gu-ext-brand">
            <img :src="withBase('/icon.png')" alt="Live-Monitor" class="gu-ext-icon" width="26" height="26" />
            <div class="gu-ext-btext">
              <strong>Live-Monitor</strong>
              <span>Cookie 同步助手 · Bearer 鉴权</span>
            </div>
          </div>
          <span class="gu-ext-pill">Bearer 已就绪</span>
        </header>

        <section class="gu-ext-card">
          <div class="gu-ext-chead">
            <span class="gu-ext-slabel">选择平台</span>
            <span class="gu-ext-link">重新检测</span>
          </div>

          <div class="gu-ext-tabs" role="tablist" aria-label="直播平台">
            <button
              v-for="item in extPlatforms"
              :key="item.key"
              type="button"
              role="tab"
              class="gu-ext-tab"
              :class="{ 'is-active': extPlatform === item.key }"
              :aria-selected="extPlatform === item.key"
              @click="extPlatform = item.key"
            >
              <span class="gu-ext-dot" :style="{ background: item.dot }"></span>{{ item.name }}
            </button>
          </div>

          <div class="gu-ext-summary">
            <div class="gu-ext-stext">{{ activeExtSummaryText }}</div>
            <div class="gu-ext-badges">
              <span v-for="field in activeExtSpec.fields" :key="field" class="gu-ext-badge is-ok">
                {{ field }} ✓
              </span>
              <span class="gu-ext-badge is-meta">含 HttpOnly ×{{ activeExtSpec.httpOnly }}</span>
            </div>
          </div>

          <label class="gu-ext-chk">
            <input v-model="extCheckAfterSync" type="checkbox" />
            <span>同步后立即刷新检测并回读平台状态</span>
          </label>

          <div class="gu-ext-actions">
            <span class="gu-ext-btn is-primary">一键同步到 Live-Monitor</span>
            <span class="gu-ext-btn is-secondary">复制 Header 字符串</span>
          </div>
        </section>

        <div class="gu-ext-config">
          <span>连接配置</span>
          <span class="gu-ext-tstate">已缓存 Bearer Token</span>
          <span class="gu-ext-caret" aria-hidden="true">▾</span>
        </div>

        <footer class="gu-ext-footer">
          最近同步：{{ activeExtSpec.name }}（{{ activeExtSpec.count }} 项）· 20:12:08
        </footer>
      </div>
    </div>

    <figcaption class="gu-cap">
      <strong>抖音串行防风控队列与 Chrome / Edge Cookie 同步扩展</strong>
      <span>单路串行与随机间隔控制请求节奏；受限时打开浏览器扩展读取含 HttpOnly 的 Cookie 一键同步并刷新检测。</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.gu-wrap {
  margin: 20px 0 26px;
}

.gu-cap {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.gu-cap strong {
  color: var(--vp-c-text-1);
  font-weight: 650;
}

/* Shared Panel */
.gu-panel,
.gu-modal {
  border-radius: 14px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.06);
  overflow: hidden;
  font-size: 12px;
}

:global(.dark) .gu-panel,
:global(.dark) .gu-modal {
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.3);
}

.gu-panel-head,
.gu-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 14px;
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
  flex-wrap: wrap;
}

.gu-panel-head strong,
.gu-modal-head strong {
  font-size: 13px;
  color: var(--vp-c-text-1);
}

.gu-tag-mono {
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  color: var(--vp-c-text-2);
}

/* Scene 1: Add Streamer Modal */
.gu-close {
  color: var(--vp-c-text-3);
  font-size: 13px;
}

.gu-modal-body {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.gu-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.gu-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.gu-plat-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}

.gu-tile {
  text-align: center;
  padding: 6px 4px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.gu-tile.active {
  border-color: var(--vp-c-brand-1);
  background: rgba(79, 70, 229, 0.1);
  color: var(--vp-c-brand-1);
}

.gu-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.gu-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  align-self: flex-start;
}

.gu-seg span,
.gu-seg button {
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-2);
  transition: background 0.15s, color 0.15s;
}

.gu-seg span.active,
.gu-seg button.active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.gu-input-row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.gu-input {
  flex: 1;
  min-width: 0;
  padding: 5px 9px;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gu-input.mono {
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
}

.gu-btn {
  flex-shrink: 0;
  padding: 5px 10px;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.gu-btn.primary {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.gu-resolve {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(16, 185, 129, 0.07);
  border: 1px solid rgba(16, 185, 129, 0.28);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.gu-resolve-badge {
  font-size: 11px;
  font-weight: 700;
  color: #059669;
}

:global(.dark) .gu-resolve-badge { color: #34d399; }

.gu-resolve-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
  font-size: 11px;
}

.gu-resolve-grid > div {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.gu-resolve-grid > div > span:first-child {
  color: var(--vp-c-text-3);
  flex-shrink: 0;
}

.gu-link {
  color: var(--vp-c-brand-1);
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gu-pill-bili {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(37, 99, 235, 0.12);
  color: #2563eb;
  font-size: 10.5px;
  font-weight: 700;
}

.gu-pill-dy {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(225, 29, 72, 0.12);
  color: #e11d48;
  font-size: 10.5px;
  font-weight: 700;
}

:global(.dark) .gu-pill-bili { color: #60a5fa; }
:global(.dark) .gu-pill-dy { color: #fb7185; }

.gu-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
}

.gu-chk {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--vp-c-text-2);
}

.gu-chk i {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-style: normal;
  font-size: 9.5px;
  font-weight: 800;
}

.gu-chk.on i {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.gu-sub-box {
  padding: 9px 11px;
  border-radius: 9px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.gu-sub-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.gu-sub-title small {
  margin-left: 6px;
  font-weight: 400;
  color: var(--vp-c-text-3);
}

.gu-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 14px;
  background: var(--vp-c-bg-soft);
  border-top: 1px solid var(--vp-c-divider);
}

/* Scene 2: Debounce Timeline */
.gu-timeline {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  padding: 16px 14px 12px;
  position: relative;
}

.gu-timeline::before {
  content: '';
  position: absolute;
  top: 41px;
  left: 36px;
  right: 36px;
  height: 2px;
  background: var(--vp-c-divider);
}

.gu-step {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
}

.gu-step-time {
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  font-weight: 600;
  color: var(--vp-c-text-3);
}

.gu-step-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--vp-c-bg);
  border: 3px solid #94a3b8;
  z-index: 1;
}

.gu-step.is-live .gu-step-dot { border-color: #10b981; background: #10b981; box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.2); }
.gu-step.is-warn .gu-step-dot { border-color: #f59e0b; background: #f59e0b; }
.gu-step.is-pending .gu-step-dot { border-color: #6366f1; }
.gu-step.is-done .gu-step-dot { border-color: #4f46e5; background: #4f46e5; }

.gu-step-state {
  font-size: 11px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.gu-step-act {
  padding: 4px 6px;
  border-radius: 7px;
  font-size: 10px;
  line-height: 1.35;
  width: 100%;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-2);
}

.gu-step.is-live .gu-step-act {
  background: rgba(16, 185, 129, 0.1);
  border-color: rgba(16, 185, 129, 0.3);
  color: #047857;
}

.gu-step.is-warn .gu-step-act {
  background: rgba(245, 158, 11, 0.1);
  border-color: rgba(245, 158, 11, 0.32);
  color: #b45309;
}

.gu-step.is-done .gu-step-act {
  background: rgba(79, 70, 229, 0.1);
  border-color: rgba(79, 70, 229, 0.3);
  color: var(--vp-c-brand-1);
}

:global(.dark) .gu-step.is-live .gu-step-act { color: #34d399; }
:global(.dark) .gu-step.is-warn .gu-step-act { color: #fbbf24; }

.gu-db-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 14px;
  background: var(--vp-c-bg-soft);
  border-top: 1px solid var(--vp-c-divider);
  font-size: 11px;
  color: var(--vp-c-text-2);
}

.gu-db-foot b {
  color: var(--vp-c-text-1);
}

/* Scene 3: Gantt */
.gu-gantt-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 14px;
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
  flex-wrap: wrap;
}

.gu-gantt-title {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.gu-gantt-title strong {
  font-size: 13px;
  color: var(--vp-c-text-1);
}

.gu-gantt-title span {
  font-size: 10.5px;
  color: var(--vp-c-text-3);
}

.gu-gantt-table {
  display: flex;
  flex-direction: column;
}

.gu-g-row {
  display: grid;
  grid-template-columns: 146px minmax(0, 1fr);
  border-bottom: 1px solid var(--vp-c-divider);
}

.gu-g-row.is-head {
  background: var(--vp-c-bg-soft);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--vp-c-text-3);
}

.gu-g-sticky {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 10px;
  border-right: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
}

.gu-g-row.is-head .gu-g-sticky {
  background: var(--vp-c-bg-soft);
}

.gu-g-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.gu-g-name {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--vp-c-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gu-g-sticky small {
  margin-left: auto;
  font-size: 9.5px;
  color: var(--vp-c-text-3);
}

.gu-g-axis {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  font-family: var(--vp-font-family-mono);
}

.gu-now-badge {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  padding: 1px 6px;
  border-radius: 999px;
  background: #10b981;
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 700;
}

.gu-g-track {
  position: relative;
  min-height: 36px;
  background-image: linear-gradient(to right, var(--vp-c-divider) 1px, transparent 1px);
  background-size: 25% 100%;
}

.gu-midnight {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: rgba(99, 102, 241, 0.32);
}

.gu-now-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #10b981;
  z-index: 2;
}

.gu-g-bar {
  position: absolute;
  top: 9px;
  height: 18px;
  border-radius: 5px;
  opacity: 0.9;
  z-index: 1;
}

.gu-g-bar.is-live {
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.35);
}

.gu-gantt-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding: 8px 14px;
  background: var(--vp-c-bg-soft);
  font-size: 10.5px;
  color: var(--vp-c-text-2);
}

.gu-gantt-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.gu-gantt-legend i {
  width: 9px;
  height: 9px;
  border-radius: 3px;
  display: inline-block;
}

.gu-gantt-legend i.line {
  width: 2px;
  height: 11px;
  background: #10b981;
}

/* Scene 4: History Heatmap & Overnight */
.gu-hist-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
  flex-wrap: wrap;
}

.gu-hist-who {
  display: flex;
  align-items: center;
  gap: 10px;
}

.gu-avatar {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(135deg, #3730a3, #6366f1);
  color: #ffffff;
  font-weight: 800;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.gu-hist-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.gu-hist-title strong {
  font-size: 13px;
  color: var(--vp-c-text-1);
}

.gu-live-chip {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
  font-size: 10px;
  font-weight: 700;
}

:global(.dark) .gu-live-chip { color: #34d399; }

.gu-hist-sub {
  font-size: 10.5px;
  color: var(--vp-c-text-3);
  margin-top: 2px;
}

.gu-stat-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-bottom: 1px solid var(--vp-c-divider);
}

.gu-stat-strip > div {
  padding: 9px 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-right: 1px solid var(--vp-c-divider);
}

.gu-stat-strip > div:last-child {
  border-right: none;
}

.gu-stat-strip span {
  font-size: 10px;
  color: var(--vp-c-text-3);
}

.gu-stat-strip strong {
  font-size: 13.5px;
  color: var(--vp-c-text-1);
}

.gu-hm-box {
  padding: 12px 14px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.gu-hm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.gu-hm-scale {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10px;
  font-weight: 400;
  color: var(--vp-c-text-3);
}

.gu-hm-scale i {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  display: inline-block;
}

.gu-hm-body {
  display: flex;
  gap: 8px;
  align-items: stretch;
}

.gu-hm-days {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  font-size: 9.5px;
  color: var(--vp-c-text-3);
  padding: 1px 0;
}

.gu-hm-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(14, minmax(0, 1fr));
  gap: 4px;
}

.gu-hm-col {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gu-hm-cell {
  aspect-ratio: 1;
  border-radius: 3px;
}

.lv0 { background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-divider); }
.lv1 { background: rgba(79, 70, 229, 0.22); }
.lv2 { background: rgba(79, 70, 229, 0.45); }
.lv3 { background: rgba(79, 70, 229, 0.72); }
.lv4 { background: #4f46e5; }

:global(.dark) .lv1 { background: rgba(129, 140, 248, 0.24); }
:global(.dark) .lv2 { background: rgba(129, 140, 248, 0.48); }
:global(.dark) .lv3 { background: rgba(129, 140, 248, 0.74); }
:global(.dark) .lv4 { background: #818cf8; }

.gu-ov-box {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gu-ov-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gu-ov-head strong {
  font-size: 12px;
  color: var(--vp-c-text-1);
}

.gu-ov-head span {
  font-size: 10.5px;
  color: var(--vp-c-text-3);
}

.gu-ov-scale {
  display: flex;
  justify-content: space-between;
  font-family: var(--vp-font-family-mono);
  font-size: 9.5px;
  color: var(--vp-c-text-3);
}

.gu-ov-row {
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gu-ov-row.is-highlight {
  border-color: rgba(79, 70, 229, 0.4);
  background: rgba(79, 70, 229, 0.05);
}

.gu-ov-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
}

.gu-ov-meta span {
  color: var(--vp-c-text-2);
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
}

.gu-ov-track {
  position: relative;
  height: 16px;
  border-radius: 6px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  overflow: hidden;
}

.gu-ov-seg {
  position: absolute;
  top: 2px;
  bottom: 2px;
  border-radius: 4px;
}

.gu-ov-seg.is-live {
  background: #10b981;
}

.gu-ov-seg.is-wrap {
  background: linear-gradient(90deg, #4f46e5, #818cf8);
}

.gu-ov-note {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
}

/* Scene 5: Douyin Anti-Risk & Cookie */
.gu-dy-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 12px;
  align-items: stretch;
}

.gu-dy-grid > .gu-panel {
  display: flex;
  flex-direction: column;
}

.gu-queue {
  padding: 14px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.gu-q-node {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  font-size: 11.5px;
}

.gu-q-node code {
  margin-left: auto;
  font-size: 10px;
  color: var(--vp-c-text-3);
}

.gu-q-wait {
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
  font-size: 10.5px;
  font-weight: 700;
}

:global(.dark) .gu-q-wait { color: #fbbf24; }

.gu-limit-card {
  margin: auto 12px 12px;
  padding: 9px 10px;
  border-radius: 9px;
  background: rgba(245, 158, 11, 0.08);
  border: 1px solid rgba(245, 158, 11, 0.3);
}

.gu-limit-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 4px;
  flex-wrap: wrap;
}

.gu-limit-top strong {
  font-size: 11px;
  color: var(--vp-c-text-1);
}

.gu-limit-badge {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(245, 158, 11, 0.2);
  color: #b45309;
  font-size: 10px;
  font-weight: 700;
}

:global(.dark) .gu-limit-badge { color: #fbbf24; }

.gu-limit-card p {
  margin: 0;
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--vp-c-text-2);
}

/* Authentic browser-extension/popup.css styles */
.gu-ext-shell {
  --ext-bg: #f5f7fa;
  --ext-surf: #ffffff;
  --ext-sub: #f1f4f8;
  --ext-bdr: #e6eaf0;
  --ext-bdr-s: #d5dce6;
  --ext-strong: #0f172a;
  --ext-txt: #334155;
  --ext-muted: #64748b;
  --ext-acc: #4f46e5;
  --ext-acc-soft: #eef2ff;
  --ext-acc-bdr: #c7d2fe;
  --ext-ok-fg: #059669;
  --ext-ok-bg: #ecfdf5;
  --ext-ok-bdr: #a7f3d0;

  border-radius: 14px;
  border: 1px solid var(--ext-bdr-s);
  background: var(--ext-bg);
  color: var(--ext-txt);
  padding: 11px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.08);
  font-size: 11.5px;
}

:global(.dark) .gu-ext-shell {
  --ext-bg: #111827;
  --ext-surf: #1e293b;
  --ext-sub: #162032;
  --ext-bdr: #334155;
  --ext-bdr-s: #475569;
  --ext-strong: #f1f5f9;
  --ext-txt: #cbd5e1;
  --ext-muted: #94a3b8;
  --ext-acc: #818cf8;
  --ext-acc-soft: rgba(99, 102, 241, 0.16);
  --ext-acc-bdr: rgba(129, 140, 248, 0.4);
  --ext-ok-fg: #34d399;
  --ext-ok-bg: rgba(16, 185, 129, 0.14);
  --ext-ok-bdr: rgba(16, 185, 129, 0.34);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.34);
}

.gu-ext-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 1px 2px 2px;
}

.gu-ext-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.gu-ext-icon {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.12);
  flex-shrink: 0;
}

.gu-ext-btext {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.gu-ext-btext strong {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ext-strong);
  line-height: 1.2;
}

.gu-ext-btext span {
  font-size: 10px;
  color: var(--ext-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gu-ext-pill {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  color: var(--ext-ok-fg);
  background: var(--ext-ok-bg);
  border: 1px solid var(--ext-ok-bdr);
}

.gu-ext-card {
  background: var(--ext-surf);
  border: 1px solid var(--ext-bdr);
  border-radius: 11px;
  padding: 10px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gu-ext-chead {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.gu-ext-slabel {
  font-size: 11px;
  font-weight: 600;
  color: var(--ext-strong);
}

.gu-ext-link {
  font-size: 11px;
  color: var(--ext-acc);
  font-weight: 500;
}

.gu-ext-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
}

.gu-ext-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 5px 4px;
  border-radius: 7px;
  border: 1px solid var(--ext-bdr);
  background: var(--ext-sub);
  color: var(--ext-txt);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
}

.gu-ext-tab.is-active {
  color: var(--ext-acc);
  background: var(--ext-acc-soft);
  border-color: var(--ext-acc-bdr);
}

.gu-ext-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.gu-ext-summary {
  background: var(--ext-sub);
  border: 1px solid var(--ext-bdr);
  border-radius: 8px;
  padding: 7px 8px;
}

.gu-ext-stext {
  font-size: 11px;
  font-weight: 500;
  color: var(--ext-strong);
  line-height: 1.4;
}

.gu-ext-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}

.gu-ext-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 600;
}

.gu-ext-badge.is-ok {
  color: var(--ext-ok-fg);
  background: var(--ext-ok-bg);
  border: 1px solid var(--ext-ok-bdr);
}

.gu-ext-badge.is-meta {
  color: var(--ext-muted);
  background: var(--ext-surf);
  border: 1px solid var(--ext-bdr);
}

.gu-ext-chk {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--ext-txt);
  cursor: pointer;
}

.gu-ext-chk input {
  accent-color: #4f46e5;
  margin: 0;
}

.gu-ext-actions {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.gu-ext-btn {
  display: block;
  width: 100%;
  text-align: center;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 600;
}

.gu-ext-btn.is-primary {
  background: #4f46e5;
  color: #ffffff;
}

.gu-ext-btn.is-secondary {
  background: var(--ext-sub);
  color: var(--ext-strong);
  border: 1px solid var(--ext-bdr-s);
}

.gu-ext-config {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--ext-surf);
  border: 1px solid var(--ext-bdr);
  font-size: 11px;
  font-weight: 600;
  color: var(--ext-strong);
}

.gu-ext-tstate {
  margin-left: auto;
  font-size: 10px;
  font-weight: 500;
  color: var(--ext-ok-fg);
}

.gu-ext-caret {
  font-size: 10px;
  color: var(--ext-muted);
}

.gu-ext-footer {
  font-size: 10px;
  color: var(--ext-muted);
  text-align: center;
  padding-top: 1px;
}

@media (max-width: 720px) {
  .gu-plat-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .gu-two-col,
  .gu-resolve-grid,
  .gu-dy-grid {
    grid-template-columns: 1fr;
  }

  .gu-timeline {
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .gu-timeline::before {
    display: none;
  }

  .gu-step {
    align-items: flex-start;
    text-align: left;
  }

  .gu-g-row {
    grid-template-columns: 108px minmax(0, 1fr);
  }

  .gu-stat-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .gu-stat-strip > div:nth-child(2) {
    border-right: none;
  }

  .gu-stat-strip > div:nth-child(1),
  .gu-stat-strip > div:nth-child(2) {
    border-bottom: 1px solid var(--vp-c-divider);
  }
}
</style>
