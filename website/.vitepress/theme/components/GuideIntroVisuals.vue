<script setup lang="ts">
import { ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'

defineProps<{
  scene: 'preview' | 'architecture'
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
  <figure v-else class="gi-wrap">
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
