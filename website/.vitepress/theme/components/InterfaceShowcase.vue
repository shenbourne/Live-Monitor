<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

type ViewId = 'cards' | 'gantt' | 'detail'

const STEPS: {
  id: ViewId
  num: string
  title: string
  short: string
  desc: string
  breadcrumb: string
}[] = [
  {
    id: 'cards',
    num: '01',
    title: '卡片界面',
    short: '卡片界面',
    desc: '顶部汇总正在直播、今日开播与异常状态；直播中主播以封面卡片呈现，显示实时开播时长，点击主体直达主播历史。',
    breadcrumb: '概览 · 正在直播',
  },
  {
    id: 'gantt',
    num: '02',
    title: '甘特图界面',
    short: '甘特图',
    desc: '左侧固定主播列，右侧支持 1 天 / 3 天 / 7 天时间轴密度切换，突出每日午夜分隔线并将绿色当前时间线延伸至表头。',
    breadcrumb: '概览 · 开播记录甘特图',
  },
  {
    id: 'detail',
    num: '03',
    title: '详情界面',
    short: '详情界面',
    desc: '单主播页聚合场次统计、开播日历热力图与历史记录列表。',
    breadcrumb: '主播历史 · 星夜观测台',
  },
]

const trackRef = ref<HTMLElement | null>(null)
const activeIndex = ref(0)
const direction = ref<1 | -1>(1)
const stepProgress = ref(0)
const entryProgress = ref(1)
const ganttDensity = ref<'1d' | '3d' | '7d'>('3d')
const detailRange = ref<'7d' | '30d' | 'all'>('all')

const activeStep = computed(() => STEPS[activeIndex.value])
const swapTransitionName = computed(() => (direction.value >= 0 ? 'is-swap-down' : 'is-swap-up'))

const sideEntryStyle = computed(() => {
  const t = entryProgress.value
  const y = (1 - t) * 28
  return {
    opacity: `${0.18 + t * 0.82}`,
    transform: `translate3d(0, ${y.toFixed(1)}px, 0)`,
  }
})

const stageEntryStyle = computed(() => {
  const t = entryProgress.value
  const y = (1 - t) * 40
  const s = 0.945 + t * 0.055
  return {
    opacity: `${0.15 + t * 0.85}`,
    transform: `translate3d(0, ${y.toFixed(1)}px, 0) scale(${s.toFixed(4)})`,
  }
})

// Sample live streamers matching real StreamerCard.vue structure
const liveCards = [
  {
    id: 1,
    name: '星夜观测台',
    platform: 'bilibili' as const,
    platformLabel: '哔哩哔哩',
    roomId: '21452505',
    group: '天文摄影',
    title: '深空摄影后期交流 · 今晚整理猎户座星云素材',
    category: '知识 · 科技',
    elapsed: '1小时42分',
    skyA: '#0b1129',
    skyB: '#262159',
    glow: '#a855f7',
  },
  {
    id: 2,
    name: '林间电台FM',
    platform: 'douyin' as const,
    platformLabel: '抖音',
    roomId: '88342019',
    group: '音乐电台',
    title: '深夜黑胶与 Lo-Fi 歌单循环 · 伴读学习室',
    category: '音乐 · 聊天',
    elapsed: '54分',
    skyA: '#1d1022',
    skyB: '#4a1b33',
    glow: '#fb7185',
  },
  {
    id: 3,
    name: '硬件实验室',
    platform: 'douyu' as const,
    platformLabel: '斗鱼',
    roomId: '509218',
    group: '折腾硬件',
    title: 'NAS 静音风道改造实测 + 功耗曲线记录',
    category: '数码 · 硬件',
    elapsed: '2小时18分',
    skyA: '#0b1c26',
    skyB: '#123e52',
    glow: '#38bdf8',
  },
  {
    id: 4,
    name: '周末下棋局',
    platform: 'huya' as const,
    platformLabel: '虎牙',
    roomId: '660124',
    group: '棋牌休闲',
    title: '五分钟快棋复盘 · 观众挑战赛',
    category: '棋牌 · 综合',
    elapsed: '36分',
    skyA: '#1f170a',
    skyB: '#4a310e',
    glow: '#fbbf24',
  },
]

// Gantt data matching real OverviewView.vue platformColor & layout
const ganttTicks = computed(() => {
  if (ganttDensity.value === '1d') {
    return [
      { date: '12-24', time: '00:00', left: 0, midnight: true },
      { date: '12-24', time: '06:00', left: 25, midnight: false },
      { date: '12-24', time: '12:00', left: 50, midnight: false },
      { date: '12-24', time: '18:00', left: 75, midnight: false },
    ]
  }
  if (ganttDensity.value === '3d') {
    return [
      { date: '12-22', time: '00:00', left: 0, midnight: true },
      { date: '12-23', time: '00:00', left: 33.3, midnight: true },
      { date: '12-24', time: '00:00', left: 66.6, midnight: true },
      { date: '12-24', time: '12:00', left: 83.3, midnight: false },
    ]
  }
  return [
    { date: '12-19', time: '00:00', left: 0, midnight: true },
    { date: '12-21', time: '00:00', left: 28.5, midnight: true },
    { date: '12-23', time: '00:00', left: 57.1, midnight: true },
    { date: '12-24', time: '00:00', left: 71.4, midnight: true },
  ]
})

const ganttNowLeft = computed(() => {
  if (ganttDensity.value === '1d') return 84
  if (ganttDensity.value === '3d') return 91
  return 88
})

const ganttLanes = computed(() => {
  const scale = ganttDensity.value === '1d' ? '1d' : ganttDensity.value === '3d' ? '3d' : '7d'
  if (scale === '1d') {
    return [
      {
        name: '星夜观测台',
        platform: 'bilibili' as const,
        platformLabel: 'B站',
        color: '#e24989',
        blocks: [
          { left: 2, width: 10, time: '00:00', title: '跨夜收尾', live: false },
          { left: 72, width: 12, time: '20:15', title: '猎户座星云后期', live: true },
        ],
      },
      {
        name: '林间电台FM',
        platform: 'douyin' as const,
        platformLabel: '抖音',
        color: '#fe6b00',
        blocks: [
          { left: 38, width: 16, time: '09:10', title: '午间伴读歌单', live: false },
          { left: 76, width: 8, time: '21:05', title: '深夜黑胶 FM', live: true },
        ],
      },
      {
        name: '硬件实验室',
        platform: 'douyu' as const,
        platformLabel: '斗鱼',
        color: '#13a9ce',
        blocks: [
          { left: 56, width: 28, time: '18:00', title: 'NAS 静音风道实测', live: true },
        ],
      },
      {
        name: '周末下棋局',
        platform: 'huya' as const,
        platformLabel: '虎牙',
        color: '#f7a600',
        blocks: [
          { left: 18, width: 15, time: '04:20', title: '早盘复盘', live: false },
          { left: 78, width: 6, time: '21:20', title: '快棋挑战赛', live: true },
        ],
      },
    ]
  }
  if (scale === '7d') {
    return [
      {
        name: '星夜观测台',
        platform: 'bilibili' as const,
        platformLabel: 'B站',
        color: '#e24989',
        blocks: [
          { left: 8, width: 9, time: '20:00', title: '星野修图', live: false },
          { left: 32, width: 11, time: '21:30', title: '深空堆叠', live: false },
          { left: 61, width: 10, time: '22:00', title: '跨夜观测', live: false },
          { left: 80, width: 8, time: '20:15', title: '猎户座后期', live: true },
        ],
      },
      {
        name: '林间电台FM',
        platform: 'douyin' as const,
        platformLabel: '抖音',
        color: '#fe6b00',
        blocks: [
          { left: 16, width: 10, time: '21:00', title: '黑胶电台', live: false },
          { left: 45, width: 9, time: '20:40', title: '雨声伴读', live: false },
          { left: 81, width: 7, time: '21:05', title: '深夜 FM', live: true },
        ],
      },
      {
        name: '硬件实验室',
        platform: 'douyu' as const,
        platformLabel: '斗鱼',
        color: '#13a9ce',
        blocks: [
          { left: 22, width: 12, time: '19:00', title: '装机走线', live: false },
          { left: 52, width: 11, time: '19:30', title: '散热压测', live: false },
          { left: 77, width: 11, time: '18:00', title: 'NAS 风道', live: true },
        ],
      },
      {
        name: '周末下棋局',
        platform: 'huya' as const,
        platformLabel: '虎牙',
        color: '#f7a600',
        blocks: [
          { left: 12, width: 8, time: '14:00', title: '残局拆解', live: false },
          { left: 39, width: 10, time: '19:00', title: '水友赛', live: false },
          { left: 65, width: 8, time: '15:20', title: '快棋局', live: false },
          { left: 82, width: 6, time: '21:20', title: '挑战赛', live: true },
        ],
      },
    ]
  }
  // default 3d
  return [
    {
      name: '星夜观测台',
      platform: 'bilibili' as const,
      platformLabel: 'B站',
      color: '#e24989',
      blocks: [
        { left: 19, width: 12, time: '20:30', title: '赤道仪校准', live: false },
        { left: 58, width: 13, time: '22:00', title: '深夜观星直播', live: false },
        { left: 83, width: 8, time: '20:15', title: '猎户座后期', live: true },
      ],
    },
    {
      name: '林间电台FM',
      platform: 'douyin' as const,
      platformLabel: '抖音',
      color: '#fe6b00',
      blocks: [
        { left: 10, width: 11, time: '13:00', title: '午后轻音乐', live: false },
        { left: 46, width: 10, time: '19:30', title: '胶片与歌单', live: false },
        { left: 85, width: 6, time: '21:05', title: '深夜黑胶', live: true },
      ],
    },
    {
      name: '硬件实验室',
      platform: 'douyu' as const,
      platformLabel: '斗鱼',
      color: '#13a9ce',
      blocks: [
        { left: 26, width: 14, time: '21:00', title: '风扇噪音测试', live: false },
        { left: 79, width: 12, time: '18:00', title: 'NAS 风道实测', live: true },
      ],
    },
    {
      name: '周末下棋局',
      platform: 'huya' as const,
      platformLabel: '虎牙',
      color: '#f7a600',
      blocks: [
        { left: 37, width: 11, time: '11:00', title: '快棋连胜', live: false },
        { left: 69, width: 7, time: '09:30', title: '复盘教学', live: false },
        { left: 86, width: 5, time: '21:20', title: '观众赛', live: true },
      ],
    },
  ]
})

// Detail view: heatmap (12 weeks x 7 days) + session list with real 24h single-track progress
const heatmapWeeks = [
  { month: '10月', days: [0, 1, 0, 1, 1, 0, 1] },
  { month: '', days: [1, 0, 1, 0, 1, 1, 0] },
  { month: '', days: [0, 1, 1, 0, 0, 1, 1] },
  { month: '', days: [1, 0, 1, 1, 0, 1, 0] },
  { month: '11月', days: [0, 1, 0, 1, 1, 1, 0] },
  { month: '', days: [1, 1, 0, 1, 0, 1, 1] },
  { month: '', days: [0, 0, 1, 1, 1, 0, 1] },
  { month: '', days: [1, 0, 1, 0, 1, 1, 1] },
  { month: '12月', days: [1, 1, 0, 1, 1, 0, 1] },
  { month: '', days: [0, 1, 1, 0, 1, 1, 0] },
  { month: '', days: [1, 0, 1, 1, 1, 1, 0] },
  { month: '', days: [1, 1, 0, 1, -1, -1, -1] },
]

const detailStats = computed(() => {
  if (detailRange.value === '7d') {
    return { count: '5 场', total: '14小时20分', longest: '3小时40分' }
  }
  if (detailRange.value === '30d') {
    return { count: '19 场', total: '56小时15分', longest: '4小时12分' }
  }
  return { count: '48 场', total: '142小时30分', longest: '5小时08分' }
})

const detailSessions = [
  {
    date: '2026-12-24',
    time: '20:15 – 直播中',
    duration: '1小时42分',
    title: '深空摄影后期交流 · 今晚整理猎户座星云素材',
    live: true,
    segments: [{ left: 84.3, width: 7.2, color: '#10b981' }],
  },
  {
    date: '2026-12-23',
    time: '22:00 – 次日 01:40',
    duration: '3小时40分',
    title: '深空摄影 · M42 长时间曝光实况',
    live: false,
    segments: [
      { left: 0, width: 6.9, color: '#4f46e5' },
      { left: 91.6, width: 8.4, color: '#4f46e5' },
    ],
  },
  {
    date: '2026-12-22',
    time: '20:30 – 23:15',
    duration: '2小时45分',
    title: '赤道仪极轴校准与导星参数调优',
    live: false,
    segments: [{ left: 85.4, width: 11.5, color: '#4f46e5' }],
  },
  {
    date: '2026-12-20',
    time: '19:45 – 22:50',
    duration: '3小时05分',
    title: 'PixInsight 降噪与星点分离流程拆解',
    live: false,
    segments: [{ left: 82.2, width: 12.9, color: '#4f46e5' }],
  },
]

let rafId = 0

function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return 1 - Math.pow(1 - c, 3)
}

function syncFromScroll() {
  rafId = 0
  const el = trackRef.value
  if (!el || window.innerWidth <= 980) {
    entryProgress.value = 1
    return
  }
  const rect = el.getBoundingClientRect()
  const vh = Math.max(1, window.innerHeight)

  // Smooth scroll-in choreography as the section enters the viewport before pinning
  const enterRaw = (vh * 0.88 - rect.top) / (vh * 0.72)
  entryProgress.value = easeOutCubic(enterRaw)

  const scrollable = Math.max(1, el.offsetHeight - vh)
  const raw = Math.min(1, Math.max(0, -rect.top / scrollable))
  const scaled = raw * STEPS.length
  const idx = Math.min(STEPS.length - 1, Math.floor(scaled))
  if (idx !== activeIndex.value) {
    direction.value = idx > activeIndex.value ? 1 : -1
    activeIndex.value = idx
  }
  stepProgress.value = idx === STEPS.length - 1 ? Math.min(1, scaled - idx) : scaled - idx
}

function onScroll() {
  if (!rafId) {
    rafId = window.requestAnimationFrame(syncFromScroll)
  }
}

function jumpToStep(index: number) {
  if (index !== activeIndex.value) {
    direction.value = index > activeIndex.value ? 1 : -1
  }
  activeIndex.value = index
  stepProgress.value = 0.5
  const el = trackRef.value
  if (!el || window.innerWidth <= 980) return
  const top = el.getBoundingClientRect().top + window.scrollY
  const scrollable = Math.max(1, el.offsetHeight - window.innerHeight)
  const targetRatio = STEPS.length === 1 ? 0 : (index + 0.35) / STEPS.length
  window.scrollTo({
    top: top + scrollable * Math.min(0.98, targetRatio),
    behavior: 'smooth',
  })
}

onMounted(() => {
  syncFromScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  if (rafId) window.cancelAnimationFrame(rafId)
})
</script>

<template>
  <div ref="trackRef" class="is-track">
    <div class="is-pin">
      <div class="lm-wrap is-grid">
        <!-- Left: narrative + scroll-linked steps -->
        <div class="is-side" :style="sideEntryStyle">
          <h2 class="lm-title is-heading">
            <span class="is-heading-line">三种核心视图，</span>
            <span class="is-heading-line">随滚轮依次展开</span>
          </h2>
          <p class="lm-sub is-lead">
            从实时直播卡片，到多主播开播甘特图，再到单主播日历热力图与历史列表，继续向下滚动切换界面。
          </p>

          <div class="is-steps" role="tablist" aria-label="核心界面视图切换">
            <button
              v-for="(step, idx) in STEPS"
              :key="step.id"
              type="button"
              role="tab"
              :aria-selected="activeIndex === idx"
              class="is-step"
              :class="{ 'is-on': activeIndex === idx }"
              @click="jumpToStep(idx)"
            >
              <div class="is-step-head">
                <span class="is-step-num">{{ step.num }}</span>
                <span class="is-step-title">{{ step.title }}</span>
              </div>
              <div class="is-step-collapse" :aria-hidden="activeIndex !== idx">
                <div class="is-step-collapse-inner">
                  <p class="is-step-desc">{{ step.desc }}</p>
                  <span class="is-step-bar" aria-hidden="true">
                    <i :style="{ transform: `scaleX(${Math.max(0.14, stepProgress)})` }"></i>
                  </span>
                </div>
              </div>
            </button>
          </div>
        </div>

        <!-- Right: real Live Monitor UI stage -->
        <div class="is-stage" :style="stageEntryStyle">
          <div class="is-app">
            <!-- App top bar -->
            <div class="is-app-bar">
              <div class="is-app-brand">
                <span class="is-live-dot" aria-hidden="true"></span>
                <Transition name="is-crumb" mode="out-in">
                  <strong :key="activeStep.id">{{ activeStep.breadcrumb }}</strong>
                </Transition>
              </div>
              <div class="is-app-dots" aria-hidden="true">
                <span
                  v-for="(step, idx) in STEPS"
                  :key="step.id"
                  :class="{ 'is-on': activeIndex === idx }"
                ></span>
              </div>
            </div>

            <!-- Viewport with smooth directional transitions between 3 real views -->
            <div class="is-app-body">
              <Transition :name="swapTransitionName" mode="out-in">
                <!-- VIEW 1: Cards View (OverviewView + StreamerCard) -->
                <div v-if="activeStep.id === 'cards'" key="cards" class="iv-cards">
                  <div class="iv-metrics">
                    <div class="iv-m">
                      <span>正在直播</span>
                      <strong class="is-live-num">4</strong>
                    </div>
                    <div class="iv-m">
                      <span>今日开播</span>
                      <strong>7</strong>
                    </div>
                    <div class="iv-m">
                      <span>监控直播间</span>
                      <strong>11</strong>
                    </div>
                    <div class="iv-m">
                      <span>异常提醒</span>
                      <strong>0</strong>
                    </div>
                  </div>

                  <div class="iv-section-label">
                    <span class="is-live-dot"></span>
                    <span>正在直播</span>
                    <span class="iv-count">4</span>
                  </div>

                  <div class="iv-card-grid">
                    <article v-for="card in liveCards" :key="card.id" class="iv-scard">
                      <div
                        class="iv-scard-cover"
                        :style="{
                          background: `radial-gradient(circle at 68% 35%, ${card.glow}66, transparent 58%), linear-gradient(135deg, ${card.skyA}, ${card.skyB})`,
                        }"
                      >
                        <span class="iv-live-pill">
                          <i class="is-live-dot"></i>
                          LIVE · {{ card.elapsed }}
                        </span>
                        <span class="iv-room-pill">#{{ card.roomId }}</span>
                      </div>
                      <div class="iv-scard-body">
                        <div class="iv-scard-top">
                          <span class="iv-plat" :class="`p-${card.platform}`">{{ card.platformLabel }}</span>
                          <strong>{{ card.name }}</strong>
                          <span class="iv-group">{{ card.group }}</span>
                        </div>
                        <div class="iv-scard-title">{{ card.title }}</div>
                        <div class="iv-scard-cat">分区：{{ card.category }}</div>
                        <div class="iv-scard-foot">
                          <span class="iv-open-btn">进入直播间 ↗</span>
                          <span class="iv-mini-ops">编辑 · 暂停 · 刷新</span>
                        </div>
                      </div>
                    </article>
                  </div>
                </div>

                <!-- VIEW 2: Gantt View (OverviewView .gantt-panel) -->
                <div v-else-if="activeStep.id === 'gantt'" key="gantt" class="iv-gantt">
                  <div class="iv-gantt-bar">
                    <div class="iv-gantt-title">开播记录 · 甘特图</div>
                    <div class="iv-gantt-ctl">
                      <div class="iv-density" role="group" aria-label="切换甘特图密度">
                        <button
                          v-for="d in (['1d', '3d', '7d'] as const)"
                          :key="d"
                          type="button"
                          :class="{ 'is-on': ganttDensity === d }"
                          @click="ganttDensity = d"
                        >
                          {{ d === '1d' ? '1天' : d === '3d' ? '3天' : '7天' }}
                        </button>
                      </div>
                      <span class="iv-now-badge">回到现在</span>
                    </div>
                  </div>

                  <Transition name="is-crumb" mode="out-in">
                    <div :key="ganttDensity" class="iv-gantt-table">
                    <div class="iv-gantt-head">
                      <div class="iv-lane-label">主播</div>
                      <div class="iv-axis">
                        <div class="iv-now-line" :style="{ left: `${ganttNowLeft}%` }"></div>
                        <div
                          v-for="tick in ganttTicks"
                          :key="`${tick.date}-${tick.time}`"
                          class="iv-tick"
                          :class="{ 'is-midnight': tick.midnight }"
                          :style="{ left: `${tick.left}%` }"
                        >
                          <span>{{ tick.date }}</span>
                          <i>{{ tick.time }}</i>
                        </div>
                      </div>
                    </div>

                    <div class="iv-gantt-lanes">
                      <div v-for="lane in ganttLanes" :key="lane.name" class="iv-lane">
                        <div class="iv-lane-label">
                          <span class="iv-plat" :class="`p-${lane.platform}`">{{ lane.platformLabel }}</span>
                          <span class="iv-lane-name">{{ lane.name }}</span>
                        </div>
                        <div class="iv-lane-track">
                          <div
                            v-for="tick in ganttTicks"
                            :key="`${lane.name}-${tick.date}-${tick.time}`"
                            class="iv-gridline"
                            :class="{ 'is-midnight': tick.midnight }"
                            :style="{ left: `${tick.left}%` }"
                          ></div>
                          <div class="iv-now-line" :style="{ left: `${ganttNowLeft}%` }"></div>
                          <div
                            v-for="blk in lane.blocks"
                            :key="`${lane.name}-${blk.time}-${blk.left}`"
                            class="iv-gblock"
                            :class="{ 'is-live': blk.live }"
                            :style="{
                              left: `${blk.left}%`,
                              width: `${blk.width}%`,
                              background: lane.color,
                            }"
                          >
                            <span>{{ blk.time }} {{ blk.title }}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  </Transition>

                  <div class="iv-gantt-note">
                    <span>粗竖线为每日 00:00 午夜分隔线 · 绿线为实时当前时间线</span>
                    <span>滚轮横向平移自动增量加载历史</span>
                  </div>
                </div>

                <!-- VIEW 3: Streamer Detail View (StreamerHistoryView: Heatmap + Session List) -->
                <div v-else key="detail" class="iv-detail">
                  <div class="iv-detail-head">
                    <div class="iv-detail-id">
                      <div class="iv-detail-avatar">星</div>
                      <div>
                        <div class="iv-detail-name">
                          <strong>星夜观测台</strong>
                          <span class="iv-plat p-bilibili">哔哩哔哩</span>
                          <span class="iv-detail-live"><i class="is-live-dot"></i>直播中</span>
                        </div>
                        <div class="iv-detail-sub">房间号 #21452505 · 知识 · 科技</div>
                      </div>
                    </div>
                    <div class="iv-density" role="group" aria-label="切换历史统计范围">
                      <button
                        v-for="r in (['7d', '30d', 'all'] as const)"
                        :key="r"
                        type="button"
                        :class="{ 'is-on': detailRange === r }"
                        @click="detailRange = r"
                      >
                        {{ r === '7d' ? '近7天' : r === '30d' ? '近30天' : '全部' }}
                      </button>
                    </div>
                  </div>

                  <Transition name="is-crumb" mode="out-in">
                    <div :key="detailRange" class="iv-stats-strip">
                      <div><span>开播场次</span><strong>{{ detailStats.count }}</strong></div>
                      <i></i>
                      <div><span>累计时长</span><strong>{{ detailStats.total }}</strong></div>
                      <i></i>
                      <div><span>最长单场</span><strong>{{ detailStats.longest }}</strong></div>
                    </div>
                  </Transition>

                  <!-- Calendar Heatmap -->
                  <div class="iv-panel">
                    <div class="iv-panel-head">
                      <span>开播日历热力图</span>
                      <span class="iv-hm-legend">
                        未开播 <i class="iv-hm-cell"></i><i class="iv-hm-cell is-active"></i> 已开播
                      </span>
                    </div>
                    <div class="iv-hm-wrap">
                      <div class="iv-hm-weekdays">
                        <span></span><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span>
                      </div>
                      <div class="iv-hm-grid">
                        <div v-for="(week, wIdx) in heatmapWeeks" :key="wIdx" class="iv-hm-col">
                          <span class="iv-hm-month">{{ week.month }}</span>
                          <span
                            v-for="(val, dIdx) in week.days"
                            :key="dIdx"
                            class="iv-hm-cell"
                            :class="{ 'is-active': val === 1, 'is-pad': val === -1 }"
                          ></span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- History Session List with 24h Single-Track Overnight Progress -->
                  <div class="iv-panel">
                    <div class="iv-panel-head">
                      <span>开播记录列表</span>
                    </div>
                    <div class="iv-slist">
                      <div
                        v-for="row in detailSessions"
                        :key="row.date + row.time"
                        class="iv-srow"
                        :class="{ 'is-live': row.live }"
                      >
                        <span class="iv-sdate">{{ row.date }}</span>
                        <span class="iv-stime">{{ row.time }}</span>
                        <span class="iv-sdur">{{ row.duration }}</span>
                        <span class="iv-stitle">{{ row.title }}</span>
                        <div class="iv-daybar" aria-hidden="true">
                          <span
                            v-for="(seg, sIdx) in row.segments"
                            :key="sIdx"
                            class="iv-dayfill"
                            :style="{ left: `${seg.left}%`, width: `${seg.width}%`, background: seg.color }"
                          ></span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Tall scroll track + pinned 100vh stage (FlClash .pin architecture) */
.is-track {
  position: relative;
  height: 310vh;
}

.is-pin {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  align-items: flex-start;
  padding: clamp(78px, 10.5vh, 116px) 0 40px;
}

.is-grid {
  display: grid;
  grid-template-columns: minmax(0, 420px) minmax(0, 1fr);
  gap: clamp(24px, 3vw, 44px);
  align-items: start;
}

/* Left column: top-anchored so title never jitters vertically */
.is-side {
  display: grid;
  gap: 16px;
  align-content: start;
  will-change: transform, opacity;
}

.is-stage {
  will-change: transform, opacity;
}

.is-heading {
  font-size: clamp(30px, 3.2vw, 44px);
  line-height: 1.16;
}

.is-heading-line {
  display: block;
  white-space: nowrap;
}

.is-lead {
  margin-top: 4px;
  font-size: 16px;
  line-height: 1.68;
}

.is-steps {
  margin-top: 8px;
  display: grid;
  gap: 8px;
}

.is-step {
  position: relative;
  border: 0;
  border-radius: 20px;
  padding: 16px 18px;
  text-align: left;
  background: color-mix(in srgb, var(--lm-on-primary) 7%, transparent);
  color: color-mix(in srgb, var(--lm-on-primary) 76%, transparent);
  display: grid;
  gap: 0;
  overflow: hidden;
  transition:
    background-color 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    color 0.28s ease,
    transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.is-step:hover {
  background: color-mix(in srgb, var(--lm-on-primary) 13%, transparent);
  color: var(--lm-on-primary);
}

.is-step.is-on {
  background: color-mix(in srgb, var(--lm-on-primary) 16%, transparent);
  color: var(--lm-on-primary);
}

.is-step-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.is-step-num {
  font-family: var(--lm-mono);
  font-size: 13.5px;
  font-weight: 700;
  opacity: 0.72;
}

.is-step-title {
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.015em;
}

/* Smooth CSS Grid accordion fold/unfold (no abrupt height pop) */
.is-step-collapse {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transform: translateY(-4px);
  transition:
    grid-template-rows 0.38s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.26s ease,
    transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}

.is-step.is-on .is-step-collapse {
  grid-template-rows: 1fr;
  opacity: 1;
  transform: translateY(0);
}

.is-step-collapse-inner {
  overflow: hidden;
  display: grid;
  gap: 10px;
}

.is-step-desc {
  margin: 8px 0 0;
  font-size: 15.5px;
  line-height: 1.65;
  opacity: 0.92;
}

.is-step-bar {
  display: block;
  height: 3px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--lm-on-primary) 22%, transparent);
  overflow: hidden;
  margin-top: 2px;
}

.is-step-bar i {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--lm-on-primary);
  transform-origin: left center;
  transition: transform 0.12s linear;
}

/* Right stage: realistic Live Monitor window */
.is-app {
  border-radius: 24px;
  background: #f5f7fa;
  color: #0f172a;
  box-shadow: 0 32px 72px -24px rgba(0, 0, 0, 0.34);
  overflow: hidden;
}

:global(.dark) .is-app {
  background: #0f131f;
  color: #f1f5f9;
}

.is-app-bar {
  padding: 13px 18px;
  background: #ffffff;
  border-bottom: 1px solid #e6eaf0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

:global(.dark) .is-app-bar {
  background: #161b29;
  border-bottom-color: #252c40;
}

.is-app-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
}

.is-live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.22);
  display: inline-block;
  flex-shrink: 0;
}

.is-app-dots {
  display: inline-flex;
  gap: 6px;
}

.is-app-dots span {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #cbd5e1;
  transition: width 0.3s ease, background-color 0.3s ease;
}

:global(.dark) .is-app-dots span {
  background: #334155;
}

.is-app-dots span.is-on {
  width: 22px;
  background: #4f46e5;
}

/* Fixed stage height prevents any vertical frame jump across the 3 views */
.is-app-body {
  padding: 16px;
  height: clamp(524px, 69vh, 594px);
  overflow-y: auto;
  overflow-x: hidden;
  display: grid;
  align-content: start;
}

/* Smooth directional view swap animations */
.is-swap-down-enter-active,
.is-swap-down-leave-active,
.is-swap-up-enter-active,
.is-swap-up-leave-active {
  transition:
    opacity 0.28s ease,
    transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
}

.is-swap-down-enter-from {
  opacity: 0;
  transform: translate3d(0, 24px, 0) scale(0.985);
}

.is-swap-down-leave-to {
  opacity: 0;
  transform: translate3d(0, -18px, 0) scale(0.985);
}

.is-swap-up-enter-from {
  opacity: 0;
  transform: translate3d(0, -24px, 0) scale(0.985);
}

.is-swap-up-leave-to {
  opacity: 0;
  transform: translate3d(0, 18px, 0) scale(0.985);
}

/* Breadcrumb micro-transition */
.is-crumb-enter-active,
.is-crumb-leave-active {
  transition: opacity 0.2s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.is-crumb-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.is-crumb-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* Shared platform badges (real main.css colors) */
.iv-plat {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
}

.iv-plat.p-bilibili { background: #eff6ff; color: #2563eb; }
.iv-plat.p-douyin { background: #fff1f2; color: #e11d48; }
.iv-plat.p-douyu { background: #fff7ed; color: #ea580c; }
.iv-plat.p-huya { background: #fffbeb; color: #d97706; }

:global(.dark) .iv-plat.p-bilibili { background: rgba(59, 130, 246, 0.18); color: #60a5fa; }
:global(.dark) .iv-plat.p-douyin { background: rgba(244, 63, 94, 0.18); color: #fb7185; }
:global(.dark) .iv-plat.p-douyu { background: rgba(249, 115, 22, 0.18); color: #fb923c; }
:global(.dark) .iv-plat.p-huya { background: rgba(245, 158, 11, 0.18); color: #fbbf24; }

/* ==================== View 1: Cards ==================== */
.iv-cards {
  display: grid;
  gap: 12px;
}

.iv-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.iv-m {
  background: #ffffff;
  border: 1px solid #e6eaf0;
  border-radius: 10px;
  padding: 9px 11px;
  display: grid;
  gap: 2px;
}

:global(.dark) .iv-m {
  background: #161b29;
  border-color: #252c40;
}

.iv-m span {
  font-size: 11px;
  color: #64748b;
}

.iv-m strong {
  font-family: var(--lm-mono);
  font-size: 18px;
  line-height: 1.2;
}

.iv-m strong.is-live-num {
  color: #059669;
}

:global(.dark) .iv-m strong.is-live-num {
  color: #34d399;
}

.iv-section-label {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 700;
}

.iv-count {
  font-family: var(--lm-mono);
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: #e2e8f0;
  color: #334155;
}

:global(.dark) .iv-count {
  background: #252c40;
  color: #cbd5e1;
}

.iv-card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.iv-scard {
  background: #ffffff;
  border: 1px solid #e6eaf0;
  border-radius: 12px;
  overflow: hidden;
  display: grid;
}

:global(.dark) .iv-scard {
  background: #161b29;
  border-color: #252c40;
}

.iv-scard-cover {
  position: relative;
  height: 64px;
}

.iv-live-pill {
  position: absolute;
  top: 7px;
  left: 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #f8fafc;
  font-family: var(--lm-mono);
  font-size: 10px;
  font-weight: 700;
}

.iv-live-pill .is-live-dot {
  width: 6px;
  height: 6px;
  box-shadow: none;
}

.iv-room-pill {
  position: absolute;
  right: 8px;
  bottom: 7px;
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.65);
  color: #e2e8f0;
  font-family: var(--lm-mono);
  font-size: 10px;
}

.iv-scard-body {
  padding: 10px 11px;
  display: grid;
  gap: 5px;
}

.iv-scard-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.iv-scard-top strong {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.iv-group {
  margin-left: auto;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #64748b;
  white-space: nowrap;
}

:global(.dark) .iv-group {
  background: #232a3e;
  color: #94a3b8;
}

.iv-scard-title {
  font-size: 12px;
  color: #334155;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

:global(.dark) .iv-scard-title {
  color: #cbd5e1;
}

.iv-scard-cat {
  font-size: 11px;
  color: #64748b;
}

.iv-scard-foot {
  margin-top: 3px;
  padding-top: 7px;
  border-top: 1px solid #edf0f5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

:global(.dark) .iv-scard-foot {
  border-top-color: #252c40;
}

.iv-open-btn {
  padding: 3px 9px;
  border-radius: 6px;
  background: #4f46e5;
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
}

.iv-mini-ops {
  font-size: 10.5px;
  color: #94a3b8;
}

/* ==================== View 2: Gantt ==================== */
.iv-gantt {
  display: grid;
  gap: 12px;
}

.iv-gantt-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.iv-gantt-title {
  font-size: 13.5px;
  font-weight: 700;
}

.iv-gantt-ctl {
  display: flex;
  align-items: center;
  gap: 8px;
}

.iv-density {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  background: #e2e8f0;
  gap: 2px;
}

:global(.dark) .iv-density {
  background: #232a3e;
}

.iv-density button {
  border: 0;
  background: transparent;
  color: #475569;
  font-size: 11.5px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
}

:global(.dark) .iv-density button {
  color: #94a3b8;
}

.iv-density button.is-on {
  background: #ffffff;
  color: #4f46e5;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
}

:global(.dark) .iv-density button.is-on {
  background: #161b29;
  color: #818cf8;
}

.iv-now-badge {
  font-size: 11.5px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #d5dce6;
  color: #334155;
}

:global(.dark) .iv-now-badge {
  background: #161b29;
  border-color: #2e3750;
  color: #cbd5e1;
}

.iv-gantt-table {
  background: #ffffff;
  border: 1px solid #e6eaf0;
  border-radius: 12px;
  overflow: hidden;
}

:global(.dark) .iv-gantt-table {
  background: #161b29;
  border-color: #252c40;
}

.iv-gantt-head,
.iv-lane {
  display: grid;
  grid-template-columns: 142px minmax(0, 1fr);
}

.iv-gantt-head {
  height: 46px;
  border-bottom: 1px solid #e6eaf0;
  background: #f8fafc;
}

:global(.dark) .iv-gantt-head {
  border-bottom-color: #252c40;
  background: #121724;
}

.iv-lane {
  height: 56px;
  border-bottom: 1px solid #edf0f5;
}

.iv-lane:last-child {
  border-bottom: 0;
}

:global(.dark) .iv-lane {
  border-bottom-color: #20273a;
}

.iv-lane-label {
  padding: 0 11px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  border-right: 1px solid #e6eaf0;
  min-width: 0;
}

:global(.dark) .iv-lane-label {
  border-right-color: #252c40;
}

.iv-lane-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.iv-axis,
.iv-lane-track {
  position: relative;
  overflow: hidden;
}

.iv-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px solid #e2e8f0;
  padding: 6px 6px 0;
  display: flex;
  flex-direction: column;
  font-size: 10px;
  color: #64748b;
  line-height: 1.3;
  white-space: nowrap;
}

.iv-tick i {
  font-style: normal;
  font-family: var(--lm-mono);
}

.iv-tick.is-midnight,
.iv-gridline.is-midnight {
  border-left-width: 2px;
  border-left-color: #cbd5e1;
}

:global(.dark) .iv-tick,
:global(.dark) .iv-gridline {
  border-left-color: #252c40;
}

:global(.dark) .iv-tick.is-midnight,
:global(.dark) .iv-gridline.is-midnight {
  border-left-color: #475569;
}

.iv-gridline {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px solid #edf0f5;
}

.iv-now-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2);
  z-index: 3;
}

.iv-gblock {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  height: 28px;
  border-radius: 8px;
  padding: 0 7px;
  display: flex;
  align-items: center;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 600;
  border: 1px solid rgba(255, 255, 255, 0.45);
  overflow: hidden;
  white-space: nowrap;
  z-index: 2;
}

.iv-gblock span {
  overflow: hidden;
  text-overflow: ellipsis;
}

.iv-gblock.is-live {
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.35);
}

.iv-gantt-note {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: #64748b;
}

/* ==================== View 3: Detail (Heatmap + List) ==================== */
.iv-detail {
  display: grid;
  gap: 10px;
}

.iv-detail-head {
  background: #ffffff;
  border: 1px solid #e6eaf0;
  border-radius: 12px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

:global(.dark) .iv-detail-head {
  background: #161b29;
  border-color: #252c40;
}

.iv-detail-id {
  display: flex;
  align-items: center;
  gap: 10px;
}

.iv-detail-avatar {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #4f46e5;
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 14px;
  font-weight: 700;
}

.iv-detail-name {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 13.5px;
}

.iv-detail-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 700;
  color: #059669;
}

:global(.dark) .iv-detail-live {
  color: #34d399;
}

.iv-detail-live .is-live-dot {
  width: 6px;
  height: 6px;
  box-shadow: none;
}

.iv-detail-sub {
  font-size: 11px;
  color: #64748b;
}

.iv-stats-strip {
  background: #ffffff;
  border: 1px solid #e6eaf0;
  border-radius: 12px;
  padding: 9px 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
  flex-wrap: wrap;
}

:global(.dark) .iv-stats-strip {
  background: #161b29;
  border-color: #252c40;
}

.iv-stats-strip > div {
  display: flex;
  align-items: baseline;
  gap: 7px;
}

.iv-stats-strip span {
  font-size: 11.5px;
  color: #64748b;
}

.iv-stats-strip strong {
  font-family: var(--lm-mono);
  font-size: 14.5px;
}

.iv-stats-strip i {
  width: 1px;
  height: 18px;
  background: #e2e8f0;
}

:global(.dark) .iv-stats-strip i {
  background: #252c40;
}

.iv-panel {
  background: #ffffff;
  border: 1px solid #e6eaf0;
  border-radius: 12px;
  padding: 10px 13px;
  display: grid;
  gap: 8px;
}

:global(.dark) .iv-panel {
  background: #161b29;
  border-color: #252c40;
}

.iv-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
}

.iv-panel-hint,
.iv-hm-legend {
  font-size: 11px;
  font-weight: 500;
  color: #64748b;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.iv-hm-wrap {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 8px;
  align-items: start;
  overflow-x: auto;
  overflow-y: hidden;
}

.iv-hm-weekdays {
  display: grid;
  grid-template-rows: 14px repeat(7, 13px);
  gap: 3px;
  font-size: 10px;
  color: #64748b;
  align-items: center;
}

.iv-hm-grid {
  display: flex;
  gap: 3px;
}

.iv-hm-col {
  display: grid;
  grid-template-rows: 14px repeat(7, 13px);
  gap: 3px;
  flex: 0 0 13px;
}

.iv-hm-month {
  font-size: 10px;
  color: #64748b;
  white-space: nowrap;
}

.iv-hm-cell {
  display: inline-block;
  width: 13px;
  height: 13px;
  border-radius: 3px;
  background: #4f46e5;
  opacity: 0.16;
}

:global(.dark) .iv-hm-cell {
  background: #818cf8;
}

.iv-hm-cell.is-active {
  opacity: 1;
}

.iv-hm-cell.is-pad {
  visibility: hidden;
}

/* Session List Rows */
.iv-slist {
  display: grid;
  gap: 6px;
}

.iv-srow {
  display: grid;
  grid-template-columns: 74px 104px 66px minmax(90px, 1fr) 96px;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid #edf0f5;
  background: #f8fafc;
  font-size: 11px;
}

:global(.dark) .iv-srow {
  border-color: #252c40;
  background: #121724;
}

.iv-srow.is-live {
  border-color: #10b981;
  background: #ecfdf5;
}

:global(.dark) .iv-srow.is-live {
  border-color: rgba(52, 211, 153, 0.55);
  background: rgba(16, 185, 129, 0.12);
}

.iv-sdate,
.iv-stime,
.iv-sdur {
  font-family: var(--lm-mono);
  color: #64748b;
  white-space: nowrap;
}

:global(.dark) .iv-sdate,
:global(.dark) .iv-stime,
:global(.dark) .iv-sdur {
  color: #94a3b8;
}

.iv-stitle {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.iv-daybar {
  position: relative;
  height: 6px;
  border-radius: 999px;
  background: #e2e8f0;
  overflow: hidden;
}

:global(.dark) .iv-daybar {
  background: #252c40;
}

.iv-dayfill {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 999px;
}

/* Mobile fallback: no 310vh scroll trap on narrow screens */
@media (max-width: 980px) {
  .is-track {
    height: auto;
  }

  .is-pin {
    position: static;
    height: auto;
    padding: 0;
  }

  .is-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .is-steps {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .is-step {
    padding: 12px 14px;
  }

  .is-step-collapse,
  .is-step-desc,
  .is-step-bar {
    display: none;
  }

  .is-app-body {
    height: auto;
    min-height: 0;
    overflow: visible;
  }

  .iv-card-grid,
  .iv-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .iv-srow {
    grid-template-columns: 1fr 1fr;
  }

  .iv-stitle,
  .iv-daybar {
    grid-column: 1 / -1;
  }
}

@media (max-width: 600px) {
  .is-heading-line {
    white-space: normal;
  }

  .iv-card-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .iv-gantt-head,
  .iv-lane {
    grid-template-columns: 104px minmax(0, 1fr);
  }
}
</style>
