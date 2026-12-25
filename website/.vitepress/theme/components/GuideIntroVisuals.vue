<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { RELEASE } from '../../data/release'

defineProps<{
  scene:
    | 'preview'
    | 'architecture'
    | 'feature-gantt'
    | 'feature-history'
    | 'feature-channels'
    | 'feature-ecosystem'
    | 'feature-deploy'
}>()

const { isDark } = useData()
const previewDark = ref(isDark.value)

watch(isDark, (val) => {
  previewDark.value = val
})

// Unified demo database matching Homepage, MiniProgramShowcase, and FnosShowcase
const liveRooms = [
  {
    name: '星夜观测台',
    platform: '哔哩哔哩',
    platKey: 'bili',
    roomId: '#21452505',
    group: '天文摄影',
    title: '深空摄影后期交流 · 今晚整理猎户座星云素材',
    area: '知识 · 科技',
    elapsed: '1小时42分',
    bg: 'linear-gradient(135deg, #0b1129 0%, #262159 55%, #3730a3 100%)',
  },
  {
    name: '林间电台FM',
    platform: '抖音',
    platKey: 'dy',
    roomId: '#88342019',
    group: '音乐电台',
    title: '深夜黑胶与 Lo-Fi 歌单循环 · 伴读学习室',
    area: '音乐 · 聊天',
    elapsed: '54分',
    bg: 'linear-gradient(135deg, #1d1022 0%, #4a1b33 55%, #881337 100%)',
  },
  {
    name: '硬件实验室',
    platform: '斗鱼',
    platKey: 'douyu',
    roomId: '#509218',
    group: '折腾硬件',
    title: 'NAS 静音风道改造实测 + 功耗曲线记录',
    area: '数码 · 硬件',
    elapsed: '2小时18分',
    bg: 'linear-gradient(135deg, #0b1c26 0%, #123e52 55%, #0e7490 100%)',
  },
  {
    name: '周末下棋局',
    platform: '虎牙',
    platKey: 'huya',
    roomId: '#660124',
    group: '棋牌休闲',
    title: '五分钟快棋复盘 · 观众挑战赛',
    area: '棋牌 · 综合',
    elapsed: '36分',
    bg: 'linear-gradient(135deg, #1f170a 0%, #4a310e 55%, #92400e 100%)',
  },
]

// Interactive states for Core Feature visuals
const featDays = ref<1 | 3 | 7>(1)
const featTicks = computed(() =>
  featDays.value === 1
    ? ['00:00', '06:00', '12:00', '18:00', '24:00']
    : featDays.value === 3
      ? ['12-22', '12-23 00:00', '12-24 00:00', '今日 24:00']
      : ['12-18', '12-20', '12-22', '12-24'],
)
const featNowLeft = computed(() => (featDays.value === 1 ? '84.5%' : featDays.value === 3 ? '92%' : '95%'))
const featGanttRows = computed(() =>
  featDays.value === 1
    ? [
        { name: '星夜观测台', plat: 'B站', color: '#e24989', bars: [{ l: 2, w: 9.5 }, { l: 77, w: 7.5, live: true }] },
        { name: '林间电台FM', plat: '抖音', color: '#fe6b00', bars: [{ l: 50, w: 10 }, { l: 80, w: 4.5, live: true }] },
        { name: '硬件实验室', plat: '斗鱼', color: '#13a9ce', bars: [{ l: 74.5, w: 10, live: true }] },
        { name: '周末下棋局', plat: '虎牙', color: '#f7a600', bars: [{ l: 37, w: 8.5 }, { l: 81.5, w: 3, live: true }] },
      ]
    : featDays.value === 3
      ? [
          { name: '星夜观测台', plat: 'B站', color: '#e24989', bars: [{ l: 24, w: 8 }, { l: 58, w: 10 }, { l: 86, w: 6, live: true }] },
          { name: '林间电台FM', plat: '抖音', color: '#fe6b00', bars: [{ l: 16, w: 7 }, { l: 48, w: 6 }, { l: 88, w: 4, live: true }] },
          { name: '硬件实验室', plat: '斗鱼', color: '#13a9ce', bars: [{ l: 11, w: 9 }, { l: 43, w: 10 }, { l: 84, w: 8, live: true }] },
          { name: '周末下棋局', plat: '虎牙', color: '#f7a600', bars: [{ l: 28, w: 6 }, { l: 60, w: 7 }, { l: 89, w: 3, live: true }] },
        ]
      : [
          { name: '星夜观测台', plat: 'B站', color: '#e24989', bars: [{ l: 7, w: 5 }, { l: 24, w: 6 }, { l: 52, w: 5 }, { l: 78, w: 6 }, { l: 91, w: 4, live: true }] },
          { name: '林间电台FM', plat: '抖音', color: '#fe6b00', bars: [{ l: 12, w: 4 }, { l: 32, w: 5 }, { l: 58, w: 5 }, { l: 92, w: 3, live: true }] },
          { name: '硬件实验室', plat: '斗鱼', color: '#13a9ce', bars: [{ l: 15, w: 6 }, { l: 40, w: 7 }, { l: 68, w: 6 }, { l: 90, w: 5, live: true }] },
          { name: '周末下棋局', plat: '虎牙', color: '#f7a600', bars: [{ l: 6, w: 5 }, { l: 35, w: 5 }, { l: 63, w: 5 }, { l: 92, w: 3, live: true }] },
        ],
)

const featHeatmap = [
  [0, 1, 0, 2, 1, 3, 2],
  [1, 0, 2, 1, 0, 4, 2],
  [0, 2, 1, 0, 2, 3, 1],
  [1, 1, 0, 3, 2, 2, 0],
  [0, 0, 2, 1, 3, 4, 2],
  [2, 1, 1, 0, 2, 3, 1],
  [0, 2, 3, 1, 0, 2, 2],
  [1, 0, 1, 2, 4, 3, 1],
  [0, 1, 2, 0, 2, 4, 3],
  [1, 2, 3, 2, 4, 3, 2],
]

const channelStyle = ref<'card' | 'text'>('card')
const channelBadges = [
  { name: '企业微信应用消息', mode: '图文卡片', on: true },
  { name: '企业微信群机器人', mode: 'Markdown', on: true },
  { name: '飞书机器人', mode: '交互卡片', on: true },
  { name: '钉钉机器人', mode: 'Markdown', on: false },
  { name: 'Telegram Bot', mode: '封面图文', on: true },
  { name: 'KOOK 机器人', mode: 'CardMsg', on: true },
  { name: '通用 Webhook', mode: 'JSON', on: false },
  { name: 'SMTP 邮件', mode: 'HTML 卡片', on: true },
]
</script>

<template>
  <!-- Scene 1: Interactive Dual-Theme Web Dashboard Preview -->
  <figure v-if="scene === 'preview'" class="gi-wrap">
    <div class="gi-toolbar">
      <div class="gi-toolbar-title">
        <span class="gi-dot-live" aria-hidden="true"></span>
        <span>Web 看板实景示意（与主页演示数据一致）</span>
      </div>
      <div class="gi-theme-switch" role="tablist" aria-label="切换预览主题">
        <button
          type="button"
          role="tab"
          :aria-selected="!previewDark"
          :class="{ active: !previewDark }"
          @click="previewDark = false"
        >浅色</button>
        <button
          type="button"
          role="tab"
          :aria-selected="previewDark"
          :class="{ active: previewDark }"
          @click="previewDark = true"
        >深色</button>
      </div>
    </div>

    <div class="gi-browser" :class="{ 'is-dark': previewDark }">
      <div class="gi-chrome">
        <div class="gi-lights" aria-hidden="true">
          <span></span><span></span><span></span>
        </div>
        <div class="gi-url">http://192.168.1.10:8080/overview</div>
        <span class="gi-health-pill">4 平台正常</span>
      </div>

      <div class="gi-app">
        <aside class="gi-sidebar">
          <div class="gi-brand">
            <img :src="withBase('/icon.png')" alt="" class="gi-brand-img" />
            <span>直播监控</span>
          </div>
          <nav class="gi-nav" aria-label="示意导航">
            <span class="active">概览</span>
            <span>直播间</span>
            <span>通知</span>
            <span>系统设置</span>
          </nav>
          <div class="gi-side-foot">轮询 60s · 正常</div>
        </aside>

        <div class="gi-main">
          <div class="gi-kpi-row">
            <div class="gi-kpi">
              <span>正在直播</span>
              <strong class="is-green">4</strong>
            </div>
            <div class="gi-kpi">
              <span>今日开播</span>
              <strong>7</strong>
            </div>
            <div class="gi-kpi">
              <span>监控直播间</span>
              <strong>11</strong>
            </div>
            <div class="gi-kpi">
              <span>异常提醒</span>
              <strong>0</strong>
            </div>
          </div>

          <div class="gi-sec-head">
            <span class="gi-sec-label"><i aria-hidden="true"></i>正在直播 <b>4</b></span>
            <span class="gi-sec-sub">点击卡片进入主播历史与热力图</span>
          </div>

          <div class="gi-cards">
            <div v-for="room in liveRooms" :key="room.roomId" class="gi-card">
              <div class="gi-cover" :style="{ background: room.bg }">
                <span class="gi-live-tag"><i></i>LIVE · {{ room.elapsed }}</span>
                <span class="gi-room-id">{{ room.roomId }}</span>
              </div>
              <div class="gi-card-body">
                <div class="gi-card-top">
                  <span class="gi-plat" :class="`p-${room.platKey}`">{{ room.platform }}</span>
                  <strong class="gi-name">{{ room.name }}</strong>
                  <span class="gi-group">{{ room.group }}</span>
                </div>
                <p class="gi-title">{{ room.title }}</p>
                <div class="gi-card-foot">
                  <span>分区：{{ room.area }}</span>
                  <span class="gi-jump">进入直播间 ↗</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <figcaption class="gi-caption">
      <strong>轻量自建看板，支持浅色 / 深色双主题切换</strong>
      <span>顶部聚合正在直播、今日开播、监控总数与异常统计，卡片直达单主播历史热力图与直播间。</span>
    </figcaption>
  </figure>

  <!-- Scene 2: System Architecture & Boundary Diagram -->
  <figure v-else-if="scene === 'architecture'" class="gi-wrap">
    <div class="gi-arch">
      <!-- Column 1: Platforms -->
      <div class="gi-arch-col">
        <div class="gi-arch-badge">1. 公开状态采集</div>
        <div class="gi-plat-stack">
          <div class="gi-plat-row">
            <span class="gi-plat p-bili">哔哩哔哩</span>
            <span>房间号 / UID / 链接</span>
          </div>
          <div class="gi-plat-row">
            <span class="gi-plat p-huya">虎牙</span>
            <span>房间号 / 链接</span>
          </div>
          <div class="gi-plat-row">
            <span class="gi-plat p-douyu">斗鱼</span>
            <span>房间号 / 链接</span>
          </div>
          <div class="gi-plat-row">
            <span class="gi-plat p-dy">抖音</span>
            <span>抖音号 / 分享短链</span>
          </div>
        </div>
        <div class="gi-boundary-box">
          <span class="gi-ok">✓ 仅读状态 / 标题 / 分区 / 封面</span>
          <span class="gi-no">× 不拉流 · 不录播 · 不转码</span>
        </div>
      </div>

      <div class="gi-arrow" aria-hidden="true">→</div>

      <!-- Column 2: Core -->
      <div class="gi-arch-col is-core">
        <div class="gi-arch-badge is-core">2. Live Monitor 核心</div>
        <div class="gi-core-grid">
          <div class="gi-core-item">
            <strong>状态机防抖</strong>
            <span>开播 1 次确认 · 下播连判 2 次</span>
          </div>
          <div class="gi-core-item">
            <strong>平台防风控</strong>
            <span>抖音串行信号量=1 · 3–6s 间隔</span>
          </div>
          <div class="gi-core-item">
            <strong>本地 SQLite</strong>
            <span><code>live_monitor.db</code> 单文件持久化</span>
          </div>
          <div class="gi-core-item">
            <strong>Fernet 加密</strong>
            <span>Cookie 与渠道密钥加密落盘</span>
          </div>
        </div>
        <div class="gi-core-foot">单容器常驻 · CPU / 磁盘极低占用</div>
      </div>

      <div class="gi-arrow" aria-hidden="true">→</div>

      <!-- Column 3: Consumers -->
      <div class="gi-arch-col">
        <div class="gi-arch-badge">3. 多端消费与推送</div>
        <div class="gi-out-list">
          <div class="gi-out-item">
            <strong>Web 看板</strong>
            <span>1/3/7 天甘特图 · 热力图 · 跨午夜单轨</span>
          </div>
          <div class="gi-out-item">
            <strong>8 类通知渠道</strong>
            <span>企微 / 飞书 / 钉钉 / TG / KOOK / 邮件等</span>
          </div>
          <div class="gi-out-item">
            <strong>小程序 & 扩展</strong>
            <span><code>lmcfg://</code> 互通 · 一键同步 Cookie</span>
          </div>
          <div class="gi-out-item">
            <strong>只读 REST API</strong>
            <span>Bearer 鉴权 · 供脚本与小组件接入</span>
          </div>
        </div>
      </div>
    </div>

    <figcaption class="gi-caption">
      <strong>系统边界与数据流转一览</strong>
      <span>只采集公开状态元数据并在本地加密落盘，由单一核心同时驱动 Web 看板、8 类消息推送与多端生态。</span>
    </figcaption>
  </figure>

  <!-- Feature 1: Overview Dashboard & 1/3/7 Day Gantt -->
  <figure v-else-if="scene === 'feature-gantt'" class="gi-wrap gi-feat-wrap">
    <div class="gi-feat-box">
      <div class="gi-feat-head">
        <div class="gi-feat-pills">
          <span class="gi-pill-live">● 正在直播 4</span>
          <span class="gi-pill-ok">异常 0</span>
          <span class="gi-pill-ok">B站 · 抖音 · 斗鱼 · 虎牙 正常</span>
        </div>
        <div class="gi-seg" role="tablist" aria-label="切换甘特图密度">
          <button type="button" :class="{ active: featDays === 1 }" @click="featDays = 1">1天</button>
          <button type="button" :class="{ active: featDays === 3 }" @click="featDays = 3">3天</button>
          <button type="button" :class="{ active: featDays === 7 }" @click="featDays = 7">7天</button>
        </div>
      </div>

      <div class="gi-g-table">
        <div class="gi-g-row is-head">
          <div class="gi-g-left">主播（固定列）</div>
          <div class="gi-g-axis">
            <span v-for="t in featTicks" :key="t">{{ t }}</span>
            <span class="gi-now-tag" :style="{ left: featNowLeft }">20:15</span>
          </div>
        </div>

        <div v-for="row in featGanttRows" :key="row.name" class="gi-g-row">
          <div class="gi-g-left">
            <i :style="{ background: row.color }"></i>
            <span>{{ row.name }}</span>
            <small>{{ row.plat }}</small>
          </div>
          <div class="gi-g-track">
            <span v-if="featDays === 3" class="gi-mid" style="left: 33.3%"></span>
            <span v-if="featDays === 3" class="gi-mid" style="left: 66.6%"></span>
            <span v-if="featDays === 7" class="gi-mid" style="left: 28.5%"></span>
            <span v-if="featDays === 7" class="gi-mid" style="left: 57%"></span>
            <span v-if="featDays === 7" class="gi-mid" style="left: 85.7%"></span>
            <span class="gi-now-line" :style="{ left: featNowLeft }"></span>
            <span
              v-for="(bar, idx) in row.bars"
              :key="idx"
              class="gi-g-bar"
              :class="{ 'is-live': bar.live }"
              :style="{ left: `${bar.l}%`, width: `${bar.w}%`, background: row.color }"
            ></span>
          </div>
        </div>
      </div>
    </div>
    <figcaption class="gi-caption">
      <strong>概览状态汇总 + 交互式 1 / 3 / 7 天开播甘特图</strong>
      <span>支持按平台/分组/主播筛选，横向浏览时固定主播列并突出每日午夜分割线与贯穿表头的当前时间线。</span>
    </figcaption>
  </figure>

  <!-- Feature 2: Single Streamer History & Calendar Heatmap & Overnight Track -->
  <figure v-else-if="scene === 'feature-history'" class="gi-wrap gi-feat-wrap">
    <div class="gi-feat-box">
      <div class="gi-feat-head">
        <div class="gi-who">
          <span class="gi-ava">星</span>
          <strong>星夜观测台</strong>
          <span class="gi-plat p-bili">哔哩哔哩</span>
          <span class="gi-mono-sm">#21452505</span>
        </div>
        <div class="gi-range-tags">
          <span>近7天</span>
          <span>近30天</span>
          <span class="active">全部 · 86 场 / 214小时40分</span>
        </div>
      </div>

      <div class="gi-hist-split">
        <div class="gi-hist-left">
          <div class="gi-mini-title">
            <span>开播日历热力图</span>
            <span class="gi-hm-leg">少 <i class="lv0"></i><i class="lv2"></i><i class="lv4"></i> 多</span>
          </div>
          <div class="gi-hm-wrap">
            <div class="gi-hm-axis" aria-hidden="true"><span>一</span><span>三</span><span>五</span><span>日</span></div>
            <div class="gi-hm-cols">
              <div v-for="(wk, wi) in featHeatmap" :key="wi" class="gi-hm-col">
                <span v-for="(lv, di) in wk" :key="di" class="gi-hm-c" :class="`lv${lv}`"></span>
              </div>
            </div>
          </div>
        </div>

        <div class="gi-hist-right">
          <div class="gi-mini-title">
            <span>开播记录与 24 小时轨道</span>
            <span class="gi-view-tabs"><b class="active">列表</b><b>日历</b></span>
          </div>
          <div class="gi-ov-list">
            <div class="gi-ov-card">
              <div class="gi-ov-top">
                <strong>12-22 跨午夜场次</strong>
                <span>22:30 — 次日 02:15 · 3小时45分</span>
              </div>
              <div class="gi-ov-title">冬季银河构图与赤道仪极轴校准</div>
              <div class="gi-ov-bar-bg">
                <span class="gi-ov-fill" style="left:0%;width:9.4%"></span>
                <span class="gi-ov-fill" style="left:93.75%;width:6.25%"></span>
              </div>
            </div>

            <div class="gi-ov-card is-regular">
              <div class="gi-ov-top">
                <strong>12-20 常规场次</strong>
                <span>19:30 — 22:45 · 3小时15分</span>
              </div>
              <div class="gi-ov-title">猎户座大星云长曝光堆栈与后期调色</div>
              <div class="gi-ov-bar-bg">
                <span class="gi-ov-fill" style="left:81.25%;width:13.5%"></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <figcaption class="gi-caption">
      <strong>单主播历史统计、开播热力图与跨午夜单轨 24 小时轨道</strong>
      <span>聚合近 7 天 / 近 30 天 / 全部场次与时长，跨 00:00 的直播合并在同一条 24 小时轨道直观展示。</span>
    </figcaption>
  </figure>

  <!-- Feature 3: 8 Notification Channels & Card/Text Toggle + 4D Delivery Log -->
  <figure v-else-if="scene === 'feature-channels'" class="gi-wrap gi-feat-wrap">
    <div class="gi-feat-box">
      <div class="gi-feat-head">
        <strong>八类通知渠道与四维投递日志</strong>
        <div class="gi-seg" role="tablist" aria-label="切换消息样式预览">
          <button type="button" :class="{ active: channelStyle === 'card' }" @click="channelStyle = 'card'">卡片 / 富媒体</button>
          <button type="button" :class="{ active: channelStyle === 'text' }" @click="channelStyle = 'text'">纯文本</button>
        </div>
      </div>

      <div class="gi-ch-split">
        <!-- Left: 8 channels list + 4D log filter -->
        <div class="gi-ch-left">
          <div class="gi-ch-grid">
            <div v-for="ch in channelBadges" :key="ch.name" class="gi-ch-item">
              <div class="gi-ch-meta">
                <strong>{{ ch.name }}</strong>
                <span>{{ ch.mode }}</span>
              </div>
              <span class="gi-toggle" :class="{ on: ch.on }" aria-hidden="true"></span>
            </div>
          </div>
          <div class="gi-log-filter">
            <span class="gi-log-lbl">四维日志筛选：</span>
            <span>状态: 成功</span>
            <span>渠道: 企微应用</span>
            <span>主播: 星夜观测台</span>
            <span>事件: 开播</span>
          </div>
        </div>

        <!-- Right: Real WeCom App news / text preview -->
        <div class="gi-ch-right">
          <div class="gi-msg-top">
            <span class="gi-msg-ico">播</span>
            <span>企业微信应用消息 · 20:15</span>
          </div>
          <div v-if="channelStyle === 'card'" class="gi-wecom-card">
            <div class="gi-wecom-cov">
              <span>LIVE · 哔哩哔哩</span>
            </div>
            <div class="gi-wecom-body">
              <strong>主播开播 | 星夜观测台</strong>
              <div>主播：星夜观测台</div>
              <div>标题：深空摄影后期交流 · 今晚整理猎户座星云素材</div>
              <div>分区：知识 · 科技</div>
            </div>
          </div>
          <pre v-else class="gi-wecom-text"><code>【开播提醒】星夜观测台（哔哩哔哩）
标题：深空摄影后期交流 · 今晚整理猎户座星云素材
分区：知识 · 科技
时间：2026-12-24 20:15:00
链接：https://live.bilibili.com/21452505</code></pre>
        </div>
      </div>
    </div>
    <figcaption class="gi-caption">
      <strong>八类推送渠道、卡片 / 纯文本一键切换与四维投递日志</strong>
      <span>七类富媒体渠道默认发送卡片（可按渠道切回纯文本），支持按主播精准绑定并按状态/渠道/主播/事件四维排查日志。</span>
    </figcaption>
  </figure>

  <!-- Feature 4: Companion Ecosystem (MiniProgram + Extension + Read-only API) -->
  <figure v-else-if="scene === 'feature-ecosystem'" class="gi-wrap gi-feat-wrap">
    <div class="gi-eco-grid">
      <!-- 1. WeChat MiniProgram -->
      <div class="gi-eco-card">
        <div class="gi-eco-tag">微信小程序</div>
        <div class="gi-mp-frame">
          <div class="gi-mp-bar">
            <span>直播间</span>
            <span class="gi-mp-pill">••• | ◉</span>
          </div>
          <div class="gi-mp-cards">
            <div class="gi-mp-item">
              <div class="gi-mp-cov" style="background:linear-gradient(135deg,#0b1129,#3730a3)"><span>B站 · 1h42m</span></div>
              <strong>星夜观测台</strong>
              <small>深空摄影后期交流</small>
            </div>
            <div class="gi-mp-item">
              <div class="gi-mp-cov" style="background:linear-gradient(135deg,#1d1022,#881337)"><span>抖音 · 54m</span></div>
              <strong>林间电台FM</strong>
              <small>深夜黑胶 Lo-Fi</small>
            </div>
          </div>
        </div>
        <p class="gi-eco-desc">两栏紧凑直播间卡片、甘特图与移动端 Cookie 维护，支持 CF Access。</p>
      </div>

      <!-- 2. Browser Extension + lmcfg:// -->
      <div class="gi-eco-card">
        <div class="gi-eco-tag">Chrome / Edge 扩展</div>
        <div class="gi-ext-box">
          <div class="gi-ext-cfg">
            <span>配置串互通</span>
            <code>lmcfg://eyJ1cmwiOiJodHRw...</code>
          </div>
          <div class="gi-ext-site">
            <span class="gi-plat p-dy">抖音</span>
            <span>live.douyin.com 已登录</span>
          </div>
          <div class="gi-ext-btn">一键同步含 HttpOnly Cookie →</div>
        </div>
        <p class="gi-eco-desc">与小程序共用单行 <code>lmcfg://</code> 配置串，一键推送四平台 Cookie。</p>
      </div>

      <!-- 3. Read-only REST API -->
      <div class="gi-eco-card">
        <div class="gi-eco-tag">只读 REST API</div>
        <pre class="gi-api-code"><code>GET /api/v1/streamers
Authorization: Bearer lm_tok_•••

{
  "live": 4, "total": 11,
  "items": [{
    "nickname": "星夜观测台",
    "platform": "bilibili",
    "is_live": true
  }]
}</code></pre>
        <p class="gi-eco-desc">独立只读 Bearer Token，方便桌面小组件、状态页或自动化脚本接入。</p>
      </div>
    </div>
    <figcaption class="gi-caption">
      <strong>多端配套生态：微信小程序、Cookie 同步扩展与只读 API</strong>
      <span>移动端随时巡检、浏览器一键续期 Cookie、外部脚本只读拉取状态，一套后端全端打通。</span>
    </figcaption>
  </figure>

  <!-- Feature 5: Flexible Deployment & JSON Migration -->
  <figure v-else class="gi-wrap gi-feat-wrap">
    <div class="gi-eco-grid">
      <!-- 1. Docker Multi-Arch -->
      <div class="gi-eco-card">
        <div class="gi-eco-tag">Docker 多架构镜像</div>
        <div class="gi-dep-badges">
          <code>linux/amd64</code>
          <code>linux/arm64</code>
        </div>
        <pre class="gi-api-code"><code>image: ghcr.io/shenbourne/live-monitor:latest
ports: ["8080:8080"]
volumes: ["./data:/data"]</code></pre>
        <p class="gi-eco-desc">单容器轻量部署，宿主机 <code>./data</code> 持久保存数据库与密钥。</p>
      </div>

      <!-- 2. fnOS Official Store -->
      <div class="gi-eco-card">
        <div class="gi-eco-tag is-fn">飞牛 fnOS 官方商店</div>
        <div class="gi-fn-mini">
          <img :src="withBase('/icon.png')" alt="" class="gi-fn-ico" />
          <div>
            <strong>直播监控 <small>v{{ RELEASE.version }}</small></strong>
            <span>live-monitor · 官方应用商店已上架</span>
          </div>
        </div>
        <div class="gi-dep-badges">
          <code>独立 iframe 窗口</code>
          <code>:8089</code>
          <code>.fpk</code>
        </div>
        <p class="gi-eco-desc">在 fnOS 应用中心直接搜索安装，也支持离线上传已签名 <code>.fpk</code>。</p>
      </div>

      <!-- 3. JSON Config Migration -->
      <div class="gi-eco-card">
        <div class="gi-eco-tag is-amber">JSON 配置迁移</div>
        <div class="gi-mig-box">
          <div class="gi-mig-row"><span>默认脱敏导出</span><code>***REDACTED***</code></div>
          <div class="gi-mig-row"><span>含凭据导出</span><code>完整迁移</code></div>
          <div class="gi-mig-row"><span>导入策略</span><code>合并写入 / 失败回滚</code></div>
        </div>
        <p class="gi-eco-desc">不携带海量历史日志即可跨实例迁移主播、渠道与监控设置。</p>
      </div>
    </div>
    <figcaption class="gi-caption">
      <strong>多架构 Docker、飞牛 fnOS 官方应用包与 JSON 轻量迁移</strong>
      <span>按你的服务器或 NAS 环境自由选择部署方式，升级换机无负担。</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.gi-wrap {
  margin: 22px 0 26px;
}

.gi-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.gi-toolbar-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.gi-dot-live {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2);
}

.gi-theme-switch {
  display: inline-flex;
  padding: 2px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

.gi-theme-switch button {
  padding: 3px 10px;
  font-size: 11.5px;
  font-weight: 600;
  border-radius: 6px;
  color: var(--vp-c-text-2);
  transition: background 0.15s, color 0.15s;
}

.gi-theme-switch button.active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

/* Browser Frame */
.gi-browser {
  --bg: #f5f7fa;
  --surf: #ffffff;
  --surf-2: #f8fafc;
  --line: #e2e8f0;
  --txt: #0f172a;
  --txt-2: #475569;
  --txt-3: #64748b;
  --accent: #4f46e5;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  background: var(--bg);
  color: var(--txt);
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
  font-size: 12px;
}

.gi-browser.is-dark {
  --bg: #0f172a;
  --surf: #1e293b;
  --surf-2: #162032;
  --line: #334155;
  --txt: #f1f5f9;
  --txt-2: #cbd5e1;
  --txt-3: #94a3b8;
  --accent: #818cf8;
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.36);
}

.gi-chrome {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: var(--surf);
  border-bottom: 1px solid var(--line);
}

.gi-lights {
  display: inline-flex;
  gap: 5px;
}

.gi-lights span {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #cbd5e1;
}

.gi-lights span:nth-child(1) { background: #f87171; }
.gi-lights span:nth-child(2) { background: #fbbf24; }
.gi-lights span:nth-child(3) { background: #34d399; }

.gi-url {
  flex: 1;
  min-width: 0;
  padding: 3px 10px;
  border-radius: 6px;
  background: var(--surf-2);
  border: 1px solid var(--line);
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  color: var(--txt-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gi-health-pill {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.gi-browser.is-dark .gi-health-pill {
  color: #34d399;
}

.gi-app {
  display: grid;
  grid-template-columns: 118px minmax(0, 1fr);
}

.gi-sidebar {
  display: flex;
  flex-direction: column;
  padding: 12px 9px;
  background: var(--surf);
  border-right: 1px solid var(--line);
}

.gi-brand {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  font-size: 12px;
  margin-bottom: 12px;
  color: var(--txt);
}

.gi-brand-img {
  width: 18px;
  height: 18px;
  border-radius: 5px;
}

.gi-nav {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gi-nav span {
  padding: 5px 8px;
  border-radius: 6px;
  font-size: 11px;
  color: var(--txt-2);
  font-weight: 500;
}

.gi-nav span.active {
  background: rgba(79, 70, 229, 0.12);
  color: var(--accent);
  font-weight: 700;
}

.gi-side-foot {
  margin-top: auto;
  padding-top: 10px;
  font-size: 10px;
  color: var(--txt-3);
}

.gi-main {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gi-kpi-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.gi-kpi {
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 7px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gi-kpi span {
  font-size: 10px;
  color: var(--txt-3);
}

.gi-kpi strong {
  font-size: 16px;
  line-height: 1.2;
  font-weight: 800;
  color: var(--txt);
}

.gi-kpi strong.is-green {
  color: #10b981;
}

.gi-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gi-sec-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 700;
}

.gi-sec-label i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #10b981;
}

.gi-sec-label b {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--surf);
  border: 1px solid var(--line);
  font-size: 10.5px;
}

.gi-sec-sub {
  font-size: 10.5px;
  color: var(--txt-3);
}

.gi-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.gi-card {
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
}

.gi-cover {
  height: 54px;
  padding: 6px 8px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.gi-live-tag {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 700;
}

.gi-live-tag i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #34d399;
}

.gi-room-id {
  align-self: flex-end;
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.72);
  color: #e2e8f0;
  font-family: var(--vp-font-family-mono);
  font-size: 9.5px;
}

.gi-card-body {
  padding: 8px 9px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gi-card-top {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.gi-plat {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 9.5px;
  font-weight: 700;
}

.p-bili { background: rgba(37, 99, 235, 0.12); color: #2563eb; }
.p-dy { background: rgba(225, 29, 72, 0.12); color: #e11d48; }
.p-douyu { background: rgba(234, 88, 12, 0.12); color: #ea580c; }
.p-huya { background: rgba(217, 119, 6, 0.14); color: #b45309; }

.gi-browser.is-dark .p-bili,
:global(.dark) .gi-arch .p-bili { color: #60a5fa; }
.gi-browser.is-dark .p-dy,
:global(.dark) .gi-arch .p-dy { color: #fb7185; }
.gi-browser.is-dark .p-douyu,
:global(.dark) .gi-arch .p-douyu { color: #fb923c; }
.gi-browser.is-dark .p-huya,
:global(.dark) .gi-arch .p-huya { color: #fbbf24; }

.gi-name {
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gi-group {
  margin-left: auto;
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surf-2);
  border: 1px solid var(--line);
  font-size: 9.5px;
  color: var(--txt-3);
}

.gi-title {
  margin: 0;
  font-size: 10.5px;
  line-height: 1.4;
  color: var(--txt-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gi-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 4px;
  border-top: 1px dashed var(--line);
  font-size: 9.5px;
  color: var(--txt-3);
}

.gi-jump {
  color: var(--accent);
  font-weight: 700;
}

/* Scene 2: Architecture Diagram */
.gi-arch {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 22px minmax(0, 1.15fr) 22px minmax(0, 1fr);
  align-items: stretch;
  gap: 6px;
  padding: 14px;
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

.gi-arch-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px;
  border-radius: 11px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
}

.gi-arch-col.is-core {
  border-color: rgba(79, 70, 229, 0.4);
  background: linear-gradient(180deg, rgba(79, 70, 229, 0.06), var(--vp-c-bg));
}

.gi-arch-badge {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  border: 1px solid var(--vp-c-divider);
}

.gi-arch-badge.is-core {
  background: var(--vp-c-brand-1);
  color: #ffffff;
  border-color: transparent;
}

.gi-plat-stack,
.gi-out-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gi-plat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 7px;
  background: var(--vp-c-bg-soft);
  font-size: 10.5px;
  color: var(--vp-c-text-2);
}

.gi-boundary-box {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 8px;
  border-top: 1px dashed var(--vp-c-divider);
  font-size: 10.5px;
  font-weight: 600;
}

.gi-ok {
  color: #059669;
}

.gi-no {
  color: #dc2626;
}

:global(.dark) .gi-ok { color: #34d399; }
:global(.dark) .gi-no { color: #f87171; }

.gi-core-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
}

.gi-core-item,
.gi-out-item {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--vp-c-bg-soft);
}

.gi-core-item strong,
.gi-out-item strong {
  font-size: 11px;
  color: var(--vp-c-text-1);
}

.gi-core-item span,
.gi-out-item span {
  font-size: 10px;
  line-height: 1.35;
  color: var(--vp-c-text-2);
}

.gi-core-item code,
.gi-out-item code {
  font-size: 9.5px;
}

.gi-core-foot {
  margin-top: auto;
  padding: 4px 8px;
  border-radius: 6px;
  text-align: center;
  font-size: 10px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
  background: rgba(79, 70, 229, 0.08);
}

.gi-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 800;
  color: var(--vp-c-brand-1);
}

.gi-caption {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.gi-caption strong {
  color: var(--vp-c-text-1);
  font-weight: 650;
}

/* Core Features Visuals */
.gi-feat-wrap {
  margin: 14px 0 28px;
}

.gi-feat-box {
  border-radius: 13px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.05);
  overflow: hidden;
  font-size: 12px;
}

:global(.dark) .gi-feat-box {
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);
}

.gi-feat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
  flex-wrap: wrap;
}

.gi-feat-head strong {
  font-size: 12.5px;
  color: var(--vp-c-text-1);
}

.gi-feat-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.gi-pill-live {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
  font-size: 10.5px;
  font-weight: 700;
}

:global(.dark) .gi-pill-live { color: #34d399; }

.gi-pill-ok {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  font-size: 10.5px;
  color: var(--vp-c-text-2);
}

.gi-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 7px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
}

.gi-seg button {
  padding: 2px 9px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.gi-seg button.active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

/* Feature 1: Gantt */
.gi-g-table {
  display: flex;
  flex-direction: column;
}

.gi-g-row {
  display: grid;
  grid-template-columns: 142px minmax(0, 1fr);
  border-bottom: 1px solid var(--vp-c-divider);
}

.gi-g-row:last-child {
  border-bottom: none;
}

.gi-g-row.is-head {
  background: var(--vp-c-bg-soft);
  font-size: 10px;
  font-weight: 600;
  color: var(--vp-c-text-3);
}

.gi-g-left {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border-right: 1px solid var(--vp-c-divider);
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.gi-g-left i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.gi-g-left small {
  margin-left: auto;
  font-size: 9.5px;
  font-weight: 400;
  color: var(--vp-c-text-3);
}

.gi-g-axis {
  position: relative;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  font-family: var(--vp-font-family-mono);
}

.gi-now-tag {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  padding: 1px 6px;
  border-radius: 999px;
  background: #10b981;
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
}

.gi-g-track {
  position: relative;
  min-height: 32px;
  background-image: linear-gradient(to right, var(--vp-c-divider) 1px, transparent 1px);
  background-size: 25% 100%;
}

.gi-mid {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: rgba(99, 102, 241, 0.3);
}

.gi-now-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #10b981;
  z-index: 2;
}

.gi-g-bar {
  position: absolute;
  top: 7px;
  height: 17px;
  border-radius: 4px;
  z-index: 1;
}

.gi-g-bar.is-live {
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.35);
}

/* Feature 2: History & Heatmap */
.gi-who {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.gi-ava {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: linear-gradient(135deg, #3730a3, #6366f1);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.gi-mono-sm {
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  color: var(--vp-c-text-3);
}

.gi-range-tags {
  display: inline-flex;
  gap: 4px;
  font-size: 10px;
}

.gi-range-tags span {
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-3);
}

.gi-range-tags span.active {
  background: rgba(79, 70, 229, 0.12);
  border-color: rgba(79, 70, 229, 0.3);
  color: var(--vp-c-brand-1);
  font-weight: 700;
}

.gi-hist-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 12px;
  padding: 12px;
}

.gi-mini-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.gi-hm-leg {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 9.5px;
  font-weight: 400;
  color: var(--vp-c-text-3);
}

.gi-hm-leg i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  display: inline-block;
}

.gi-hm-wrap {
  display: flex;
  gap: 6px;
}

.gi-hm-axis {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  font-size: 9px;
  color: var(--vp-c-text-3);
}

.gi-hm-cols {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 3px;
}

.gi-hm-col {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gi-hm-c {
  aspect-ratio: 1;
  border-radius: 2.5px;
}

.lv0 { background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-divider); }
.lv1 { background: rgba(79, 70, 229, 0.22); }
.lv2 { background: rgba(79, 70, 229, 0.46); }
.lv3 { background: rgba(79, 70, 229, 0.72); }
.lv4 { background: #4f46e5; }
:global(.dark) .lv4 { background: #818cf8; }

.gi-view-tabs {
  display: inline-flex;
  gap: 3px;
}

.gi-view-tabs b {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 9.5px;
  font-weight: 600;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-3);
}

.gi-view-tabs b.active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.gi-ov-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-ov-card {
  padding: 9px 10px;
  border-radius: 9px;
  background: rgba(79, 70, 229, 0.05);
  border: 1px solid rgba(79, 70, 229, 0.28);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.gi-ov-card.is-regular {
  background: var(--vp-c-bg-soft);
  border-color: var(--vp-c-divider);
}

.gi-ov-top {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-size: 10.5px;
  flex-wrap: wrap;
}

.gi-ov-top span {
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  color: var(--vp-c-text-2);
}

.gi-ov-title {
  font-size: 10.5px;
  color: var(--vp-c-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gi-ov-bar-bg {
  position: relative;
  height: 14px;
  border-radius: 5px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  overflow: hidden;
}

.gi-ov-fill {
  position: absolute;
  top: 2px;
  bottom: 2px;
  border-radius: 3px;
  background: linear-gradient(90deg, #4f46e5, #818cf8);
}

/* Feature 3: Channels */
.gi-ch-split {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 12px;
  padding: 12px;
}

.gi-ch-left {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-ch-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.gi-ch-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

.gi-ch-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.gi-ch-meta strong {
  font-size: 10.5px;
  color: var(--vp-c-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gi-ch-meta span {
  font-size: 9.5px;
  color: var(--vp-c-text-3);
}

.gi-toggle {
  flex-shrink: 0;
  width: 24px;
  height: 13px;
  border-radius: 999px;
  background: var(--vp-c-divider);
  position: relative;
}

.gi-toggle::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #ffffff;
}

.gi-toggle.on {
  background: #10b981;
}

.gi-toggle.on::after {
  left: 13px;
}

.gi-log-filter {
  margin-top: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px dashed var(--vp-c-divider);
  font-size: 9.5px;
}

.gi-log-lbl {
  font-weight: 700;
  color: var(--vp-c-text-2);
}

.gi-log-filter span:not(.gi-log-lbl) {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-2);
}

.gi-ch-right {
  padding: 10px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-msg-top {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  color: var(--vp-c-text-2);
  font-weight: 600;
}

.gi-msg-ico {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  background: #3b5bfd;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.gi-wecom-card {
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
}

.gi-wecom-cov {
  height: 58px;
  padding: 6px 8px;
  background: linear-gradient(135deg, #0b1129 0%, #262159 60%, #4338ca 100%);
  display: flex;
  align-items: flex-start;
}

.gi-wecom-cov span {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
}

.gi-wecom-body {
  padding: 8px 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 10px;
  color: var(--vp-c-text-2);
}

.gi-wecom-body strong {
  font-size: 11px;
  color: var(--vp-c-text-1);
  margin-bottom: 2px;
}

.gi-wecom-text {
  margin: 0;
  padding: 9px;
  border-radius: 8px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  font-family: var(--vp-font-family-mono);
  font-size: 9.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  color: var(--vp-c-text-1);
}

/* Features 4 & 5: 3-Column Bento */
.gi-eco-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.gi-eco-card {
  padding: 11px;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.04);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-eco-tag {
  align-self: flex-start;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(79, 70, 229, 0.12);
  color: var(--vp-c-brand-1);
  font-size: 10.5px;
  font-weight: 700;
}

.gi-eco-tag.is-fn {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.gi-eco-tag.is-amber {
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
}

:global(.dark) .gi-eco-tag.is-fn { color: #34d399; }
:global(.dark) .gi-eco-tag.is-amber { color: #fbbf24; }

.gi-eco-desc {
  margin: auto 0 0;
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--vp-c-text-2);
}

.gi-eco-desc code {
  font-size: 9.5px;
}

.gi-mp-frame {
  border-radius: 9px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gi-mp-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 9.5px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.gi-mp-pill {
  padding: 1px 5px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  font-size: 8.5px;
  color: var(--vp-c-text-3);
}

.gi-mp-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.gi-mp-item {
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  padding-bottom: 4px;
}

.gi-mp-cov {
  height: 30px;
  padding: 3px 4px;
  display: flex;
  align-items: flex-start;
}

.gi-mp-cov span {
  padding: 1px 4px;
  border-radius: 4px;
  background: rgba(15, 23, 42, 0.7);
  color: #ffffff;
  font-size: 8px;
}

.gi-mp-item strong {
  display: block;
  padding: 3px 4px 0;
  font-size: 9px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gi-mp-item small {
  display: block;
  padding: 0 4px;
  font-size: 8px;
  color: var(--vp-c-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gi-ext-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 9px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

.gi-ext-cfg {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 9.5px;
  color: var(--vp-c-text-3);
}

.gi-ext-cfg code {
  font-size: 9px;
  padding: 3px 5px;
  border-radius: 5px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gi-ext-site {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  color: var(--vp-c-text-2);
}

.gi-ext-btn {
  text-align: center;
  padding: 5px 6px;
  border-radius: 6px;
  background: var(--vp-c-brand-1);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
}

.gi-api-code {
  margin: 0;
  padding: 8px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  font-family: var(--vp-font-family-mono);
  font-size: 9px;
  line-height: 1.45;
  overflow-x: auto;
  color: var(--vp-c-text-1);
}

.gi-dep-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.gi-dep-badges code {
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  font-size: 9.5px;
  color: var(--vp-c-text-1);
}

.gi-fn-mini {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
}

.gi-fn-ico {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  flex-shrink: 0;
}

.gi-fn-mini strong {
  display: block;
  font-size: 11px;
  color: var(--vp-c-text-1);
}

.gi-fn-mini strong small {
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.gi-fn-mini span {
  font-size: 9.5px;
  color: var(--vp-c-text-3);
}

.gi-mig-box {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.gi-mig-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 6px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  font-size: 10px;
  color: var(--vp-c-text-2);
}

.gi-mig-row code {
  font-size: 9px;
}

@media (max-width: 720px) {
  .gi-hist-split,
  .gi-ch-split,
  .gi-eco-grid {
    grid-template-columns: 1fr;
  }

  .gi-g-row {
    grid-template-columns: 106px minmax(0, 1fr);
  }
}

@media (max-width: 720px) {
  .gi-app {
    grid-template-columns: 1fr;
  }

  .gi-sidebar {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    border-right: none;
    border-bottom: 1px solid var(--line);
    padding: 8px 10px;
  }

  .gi-brand {
    margin-bottom: 0;
  }

  .gi-nav {
    flex-direction: row;
  }

  .gi-side-foot {
    display: none;
  }

  .gi-kpi-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .gi-cards {
    grid-template-columns: 1fr;
  }

  .gi-arch {
    grid-template-columns: 1fr;
  }

  .gi-arrow {
    transform: rotate(90deg);
    height: 20px;
  }
}
</style>
