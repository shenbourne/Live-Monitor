<script setup lang="ts">
import { ref } from 'vue'

defineProps<{
  activeId: 'parse' | 'debounce' | 'gantt' | 'heatmap'
}>()

const ganttDensity = ref<'1d' | '3d' | '7d'>('3d')

const ganttTicks: Record<'1d' | '3d' | '7d', string[]> = {
  '1d': ['00:00', '06:00', '12:00', '18:00', '24:00'],
  '3d': ['前天 00:00', '昨天 00:00', '今天 00:00', '今天 18:00'],
  '7d': ['6天前', '4天前', '2天前', '今天'],
}

const ganttRows = [
  {
    name: '星夜观测台',
    platform: '哔哩哔哩',
    color: '#2563eb',
    bars: {
      '1d': [{ left: 56, width: 28, live: true }],
      '3d': [
        { left: 12, width: 16, live: false },
        { left: 46, width: 15, live: false },
        { left: 75, width: 14, live: true },
      ],
      '7d': [
        { left: 8, width: 8, live: false },
        { left: 26, width: 9, live: false },
        { left: 48, width: 10, live: false },
        { left: 68, width: 8, live: false },
        { left: 83, width: 7, live: true },
      ],
    },
  },
  {
    name: '山海电台',
    platform: '虎牙',
    color: '#ca8a04',
    bars: {
      '1d': [{ left: 18, width: 32, live: false }],
      '3d': [
        { left: 24, width: 18, live: false },
        { left: 61, width: 14, live: false },
      ],
      '7d': [
        { left: 16, width: 11, live: false },
        { left: 39, width: 9, live: false },
        { left: 60, width: 12, live: false },
      ],
    },
  },
  {
    name: '风声游戏屋',
    platform: '斗鱼',
    color: '#ea580c',
    bars: {
      '1d': [
        { left: 0, width: 14, live: false },
        { left: 68, width: 16, live: true },
      ],
      '3d': [
        { left: 31, width: 13, live: false },
        { left: 78, width: 11, live: true },
      ],
      '7d': [
        { left: 20, width: 9, live: false },
        { left: 52, width: 11, live: false },
        { left: 84, width: 6, live: true },
      ],
    },
  },
  {
    name: '深夜声控',
    platform: '抖音',
    color: '#e11d48',
    bars: {
      '1d': [{ left: 72, width: 12, live: true }],
      '3d': [
        { left: 5, width: 14, live: false },
        { left: 54, width: 11, live: false },
        { left: 80, width: 9, live: true },
      ],
      '7d': [
        { left: 11, width: 7, live: false },
        { left: 34, width: 8, live: false },
        { left: 74, width: 7, live: false },
        { left: 86, width: 4, live: true },
      ],
    },
  },
]

// 5 weeks x 7 days heatmap intensity levels (0..4)
const heatmapCells = [
  0, 1, 2, 0, 3, 2, 1,
  1, 0, 2, 3, 2, 4, 2,
  0, 2, 1, 2, 3, 3, 1,
  1, 2, 0, 1, 4, 3, 2,
  2, 1, 3, 2, 3, 4, 2,
]
</script>

<template>
  <div class="lm-stage-card">
    <div class="lm-stage-head">
      <strong v-if="activeId === 'parse'">多平台直播间解析</strong>
      <strong v-else-if="activeId === 'debounce'">开播 / 下播状态机防抖</strong>
      <strong v-else-if="activeId === 'gantt'">多主播开播甘特图</strong>
      <strong v-else>单主播热力图 · 跨午夜单轨</strong>

      <span v-if="activeId === 'parse'">POST /api/v1/streamers/resolve</span>
      <span v-else-if="activeId === 'debounce'">online=1 · offline=2</span>
      <span v-else-if="activeId === 'gantt'">1d / 3d / 7d</span>
      <span v-else>00:00 — 24:00 单轨</span>
    </div>

    <div class="lm-stage-body">
      <!-- 1. URL Parse Stage -->
      <div v-if="activeId === 'parse'" class="lms-stack">
        <div class="lms-input-row">
          <div class="lms-input-fake">https://live.bilibili.com/21452505</div>
          <span class="lms-parse-btn">解析链接</span>
        </div>

        <div class="lms-plat-grid">
          <span class="lms-plat-pill is-bili">哔哩哔哩 · 链接 / 房号</span>
          <span class="lms-plat-pill is-huya">虎牙 · 链接 / 房号</span>
          <span class="lms-plat-pill is-douyu">斗鱼 · 链接 / 房号</span>
          <span class="lms-plat-pill is-douyin">抖音 · web_rid / 短链</span>
        </div>

        <div class="lms-preview-room">
          <div class="lms-room-avatar">B</div>
          <div class="lms-room-meta">
            <div class="lms-room-top">
              <strong>星夜观测台</strong>
              <span class="lms-live-tag">直播中</span>
            </div>
            <p class="lms-room-title">深空摄影后期交流 · 今晚整理猎户座星云素材</p>
            <div class="lms-room-sub">
              <span>房号 21452505</span>
              <span>分区 知识 · 科技</span>
              <span>绑定 2 个渠道</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Debounce State Machine Stage -->
      <div v-else-if="activeId === 'debounce'" class="lms-stack">
        <div class="lms-flow-list">
          <div class="lms-flow-item is-live">
            <div class="lms-flow-badge">1 次确认</div>
            <div class="lms-flow-copy">
              <strong>离线 → 开播：立即推送</strong>
              <p>首次同步默认静默，避免重启刷屏；后续轮询检测到开播 1 次即记录场次并推送通知。</p>
            </div>
          </div>
          <div class="lms-flow-item is-neutral">
            <div class="lms-flow-badge">连续 2 次</div>
            <div class="lms-flow-copy">
              <strong>开播 → 下播：防抖确认</strong>
              <p>单次波动不会误报下播；连续 2 次确认下播后闭合场次、结算中文时长并推送下播通知。</p>
            </div>
          </div>
          <div class="lms-flow-item is-warn">
            <div class="lms-flow-badge">状态保持</div>
            <div class="lms-flow-copy">
              <strong>采集异常 / 限流：保留上次确认态</strong>
              <p>网络抖动或平台风控期间不篡改当前直播状态，标记检测受限并按平台指数退避重试。</p>
            </div>
          </div>
        </div>
      </div>

      <!-- 3. Gantt Chart Stage -->
      <div v-else-if="activeId === 'gantt'" class="lms-stack">
        <div class="lms-gantt-bar">
          <span class="lms-gantt-note">固定主播列 · 午夜虚线 · 当前时间线延伸至表头</span>
          <div class="lms-density-seg">
            <button
              v-for="d in (['1d', '3d', '7d'] as const)"
              :key="d"
              type="button"
              :class="{ 'is-active': ganttDensity === d }"
              @click="ganttDensity = d"
            >
              {{ d === '1d' ? '1 天' : d === '3d' ? '3 天' : '7 天' }}
            </button>
          </div>
        </div>

        <div class="lms-gantt">
          <div class="lms-gantt-head">
            <div class="lms-gantt-col-name">主播</div>
            <div class="lms-gantt-axis">
              <span v-for="tick in ganttTicks[ganttDensity]" :key="tick">{{ tick }}</span>
              <span class="lms-now-pin">NOW</span>
            </div>
          </div>
          <div v-for="row in ganttRows" :key="row.name" class="lms-gantt-row">
            <div class="lms-gantt-col-name">
              <span class="lms-gantt-dot" :style="{ background: row.color }"></span>
              <span>{{ row.name }}</span>
            </div>
            <div class="lms-gantt-track">
              <span class="lms-midnight-line" style="left: 33%"></span>
              <span class="lms-midnight-line" style="left: 66%"></span>
              <span class="lms-now-line"></span>
              <span
                v-for="(bar, idx) in row.bars[ganttDensity]"
                :key="idx"
                class="lms-gantt-seg"
                :class="{ 'is-live': bar.live }"
                :style="{ left: `${bar.left}%`, width: `${bar.width}%`, background: row.color }"
              ></span>
            </div>
          </div>
        </div>
      </div>

      <!-- 4. Heatmap & Midnight-Crossing Single 24h Track -->
      <div v-else class="lms-stack">
        <div class="lms-heat-head">
          <div>
            <strong>近 30 天开播日历热力图</strong>
            <p class="lms-heat-sub">支持近 7 天 / 近 30 天 / 全部切换，默认展示全部历史</p>
          </div>
          <span class="lms-heat-stat">26 场 · 68 小时</span>
        </div>

        <div class="lms-heat-grid" aria-label="开播日历热力图示意">
          <span
            v-for="(lv, idx) in heatmapCells"
            :key="idx"
            class="lms-heat-cell"
            :data-level="lv"
          ></span>
        </div>

        <div class="lms-midnight-card">
          <div class="lms-midnight-top">
            <strong>跨午夜单轨 24 小时展示</strong>
            <span>22:30 → 次日 02:15（3 小时 45 分）</span>
          </div>
          <div class="lms-rail">
            <span class="lms-rail-seg" style="left: 0%; width: 9.4%"></span>
            <span class="lms-rail-seg" style="left: 93.75%; width: 6.25%"></span>
          </div>
          <div class="lms-rail-ticks">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lms-stack {
  display: grid;
  gap: 14px;
}

.lms-input-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.lms-input-fake {
  flex: 1;
  min-width: 0;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--lm-surface-soft);
  border: 1px solid var(--lm-border);
  font-family: var(--lm-mono);
  font-size: 12px;
  color: var(--lm-text-strong);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lms-parse-btn {
  padding: 8px 14px;
  border-radius: 10px;
  background: var(--lm-accent);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
}

.lms-plat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.lms-plat-pill {
  padding: 7px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid transparent;
}
.lms-plat-pill.is-bili { background: var(--lm-bili-soft); color: var(--lm-bili); }
.lms-plat-pill.is-huya { background: var(--lm-huya-soft); color: var(--lm-huya); }
.lms-plat-pill.is-douyu { background: var(--lm-douyu-soft); color: var(--lm-douyu); }
.lms-plat-pill.is-douyin { background: var(--lm-douyin-soft); color: var(--lm-douyin); }

.lms-preview-room {
  display: flex;
  gap: 12px;
  padding: 14px;
  border-radius: 14px;
  background: var(--lm-surface-soft);
  border: 1px solid var(--lm-border);
}

.lms-room-avatar {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: #2563eb;
  color: #ffffff;
  font-weight: 800;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.lms-room-meta {
  min-width: 0;
  display: grid;
  gap: 4px;
}

.lms-room-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.lms-room-top strong {
  font-size: 14px;
  color: var(--lm-text-strong);
}

.lms-live-tag {
  font-size: 11px;
  font-weight: 700;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--lm-live-soft);
  color: var(--lm-live);
}

.lms-room-title {
  margin: 0;
  font-size: 12.5px;
  color: var(--lm-text);
}

.lms-room-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-family: var(--lm-mono);
  font-size: 11px;
  color: var(--lm-text-muted);
}

/* Flow / Debounce */
.lms-flow-list {
  display: grid;
  gap: 10px;
}

.lms-flow-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 13px 14px;
  border-radius: 13px;
  background: var(--lm-surface-soft);
  border: 1px solid var(--lm-border);
}

.lms-flow-badge {
  font-family: var(--lm-mono);
  font-size: 11px;
  font-weight: 700;
  padding: 4px 9px;
  border-radius: 999px;
  white-space: nowrap;
  flex-shrink: 0;
}

.lms-flow-item.is-live .lms-flow-badge {
  background: var(--lm-live-soft);
  color: var(--lm-live);
}
.lms-flow-item.is-neutral .lms-flow-badge {
  background: var(--lm-accent-soft);
  color: var(--lm-accent);
}
.lms-flow-item.is-warn .lms-flow-badge {
  background: var(--lm-huya-soft);
  color: var(--lm-huya);
}

.lms-flow-copy strong {
  display: block;
  font-size: 13.5px;
  color: var(--lm-text-strong);
  margin-bottom: 3px;
}

.lms-flow-copy p {
  margin: 0;
  font-size: 12.5px;
  color: var(--lm-text-muted);
  line-height: 1.55;
}

/* Gantt */
.lms-gantt-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.lms-gantt-note {
  font-size: 12px;
  color: var(--lm-text-muted);
}

.lms-density-seg {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: var(--lm-surface-soft);
  border: 1px solid var(--lm-border);
  gap: 2px;
}

.lms-density-seg button {
  border: 0;
  background: transparent;
  color: var(--lm-text-muted);
  font-size: 11.5px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 6px;
}

.lms-density-seg button.is-active {
  background: var(--lm-accent);
  color: #ffffff;
}

.lms-gantt {
  border-radius: 13px;
  border: 1px solid var(--lm-border);
  overflow: hidden;
  background: var(--lm-surface-soft);
}

.lms-gantt-head,
.lms-gantt-row {
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr);
  align-items: center;
}

.lms-gantt-head {
  font-size: 11px;
  font-family: var(--lm-mono);
  color: var(--lm-text-muted);
  border-bottom: 1px solid var(--lm-border);
  background: var(--lm-surface);
}

.lms-gantt-col-name {
  padding: 9px 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--lm-text-strong);
  display: flex;
  align-items: center;
  gap: 6px;
  border-right: 1px solid var(--lm-border);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lms-gantt-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.lms-gantt-axis {
  position: relative;
  display: flex;
  justify-content: space-between;
  padding: 9px 10px;
}

.lms-now-pin {
  position: absolute;
  right: 10%;
  top: 50%;
  transform: translate(50%, -50%);
  font-size: 9.5px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--lm-live);
  color: #ffffff;
}

.lms-gantt-row {
  border-bottom: 1px solid var(--lm-border);
}

.lms-gantt-row:last-child {
  border-bottom: 0;
}

.lms-gantt-track {
  position: relative;
  height: 36px;
}

.lms-midnight-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  border-left: 1px dashed var(--lm-border-strong);
}

.lms-now-line {
  position: absolute;
  top: 0;
  bottom: 0;
  right: 10%;
  width: 2px;
  background: var(--lm-live);
  opacity: 0.78;
}

.lms-gantt-seg {
  position: absolute;
  top: 10px;
  height: 16px;
  border-radius: 6px;
  opacity: 0.88;
}

.lms-gantt-seg.is-live {
  box-shadow: 0 0 0 2px var(--lm-live-soft);
}

/* Heatmap & Midnight Rail */
.lms-heat-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.lms-heat-head strong {
  font-size: 13.5px;
  color: var(--lm-text-strong);
}

.lms-heat-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--lm-text-muted);
}

.lms-heat-stat {
  font-family: var(--lm-mono);
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--lm-accent-soft);
  color: var(--lm-accent);
  white-space: nowrap;
}

.lms-heat-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
  padding: 12px;
  border-radius: 13px;
  background: var(--lm-surface-soft);
  border: 1px solid var(--lm-border);
}

.lms-heat-cell {
  height: 18px;
  border-radius: 5px;
  background: var(--lm-border);
}

.lms-heat-cell[data-level="1"] { background: rgba(16, 185, 129, 0.25); }
.lms-heat-cell[data-level="2"] { background: rgba(16, 185, 129, 0.48); }
.lms-heat-cell[data-level="3"] { background: rgba(16, 185, 129, 0.74); }
.lms-heat-cell[data-level="4"] { background: #10b981; }

.lms-midnight-card {
  padding: 13px 14px;
  border-radius: 13px;
  background: var(--lm-surface-soft);
  border: 1px solid var(--lm-border);
  display: grid;
  gap: 8px;
}

.lms-midnight-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.lms-midnight-top strong {
  font-size: 12.5px;
  color: var(--lm-text-strong);
}

.lms-midnight-top span {
  font-family: var(--lm-mono);
  font-size: 11px;
  color: var(--lm-text-muted);
}

.lms-rail {
  position: relative;
  height: 14px;
  border-radius: 999px;
  background: var(--lm-border);
  overflow: hidden;
}

.lms-rail-seg {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--lm-accent);
  border-radius: 999px;
}

.lms-rail-ticks {
  display: flex;
  justify-content: space-between;
  font-family: var(--lm-mono);
  font-size: 10.5px;
  color: var(--lm-text-muted);
}
</style>
