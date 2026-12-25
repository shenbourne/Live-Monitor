<script setup lang="ts">
import { withBase } from 'vitepress'
import { RELEASE } from '../../data/release'

// Unified demo database matching homepage InterfaceShowcase, ChannelShowcase, and MiniProgramShowcase
const liveRooms = [
  {
    name: '星夜观测台',
    platform: 'B站',
    platClass: 'p-bili',
    group: '天文摄影',
    title: '深空摄影后期交流 · 今晚整理猎户座星云素材',
    elapsed: '1小时42分',
    bg: 'linear-gradient(135deg, #0b1129, #262159)',
  },
  {
    name: '林间电台FM',
    platform: '抖音',
    platClass: 'p-dy',
    group: '音乐电台',
    title: '深夜黑胶与 Lo-Fi 歌单循环 · 伴读学习室',
    elapsed: '54分',
    bg: 'linear-gradient(135deg, #1d1022, #4a1b33)',
  },
  {
    name: '硬件实验室',
    platform: '斗鱼',
    platClass: 'p-douyu',
    group: '折腾硬件',
    title: 'NAS 静音风道改造实测 + 功耗曲线记录',
    elapsed: '2小时18分',
    bg: 'linear-gradient(135deg, #0b1c26, #123e52)',
  },
  {
    name: '周末下棋局',
    platform: '虎牙',
    platClass: 'p-huya',
    group: '棋牌休闲',
    title: '五分钟快棋复盘 · 观众挑战赛',
    elapsed: '36分',
    bg: 'linear-gradient(135deg, #1f170a, #4a310e)',
  },
]
</script>

<template>
  <div class="fn-showcase">
    <div class="fn-top-grid">
      <!-- 1. fnOS Official App Center -->
      <figure class="fn-fig">
        <div class="fn-win">
          <div class="fn-win-bar">
            <div class="fn-win-left">
              <span class="fn-dot-icon" aria-hidden="true"></span>
              <strong>应用中心</strong>
            </div>
            <div class="fn-win-ctl" aria-hidden="true">
              <span></span><span></span><span></span>
            </div>
          </div>

          <div class="fn-store-body">
            <div class="fn-store-top">
              <div class="fn-search">
                <span aria-hidden="true">⌕</span>
                <span>直播监控</span>
              </div>
              <span class="fn-manual-btn">手动安装</span>
            </div>

            <div class="fn-app-card">
              <img :src="withBase('/icon.png')" alt="直播监控图标" class="fn-app-icon" />
              <div class="fn-app-meta">
                <div class="fn-app-title-row">
                  <strong>直播监控</strong>
                  <span class="fn-ver">v{{ RELEASE.version }}</span>
                </div>
                <div class="fn-app-pkg">live-monitor · shenbourne</div>
                <p class="fn-app-desc">
                  监控哔哩哔哩、虎牙、斗鱼和抖音直播状态，支持开播推送与历史查询。
                </p>
              </div>
            </div>

            <div class="fn-store-foot">
              <span class="fn-store-tag">官方应用商店 · 多架构</span>
              <span class="fn-primary-btn">安装</span>
            </div>
          </div>
        </div>
        <figcaption class="fn-cap">
          <strong>1. 官方应用中心搜索安装</strong>
          <span>直接搜索「直播监控」或 <code>live-monitor</code> 一键安装，也支持右上角手动上传签名 <code>.fpk</code></span>
        </figcaption>
      </figure>

      <!-- 2. fnOS Install Wizard (1:1 from packaging/fnos/wizard/install) -->
      <figure class="fn-fig">
        <div class="fn-win">
          <div class="fn-win-bar">
            <div class="fn-win-left">
              <img :src="withBase('/icon.png')" alt="" class="fn-bar-icon" />
              <strong>安装 直播监控</strong>
            </div>
            <div class="fn-win-ctl" aria-hidden="true">
              <span></span><span></span><span></span>
            </div>
          </div>

          <div class="fn-wiz-body">
            <div class="fn-wiz-steps">
              <span class="done">1. 储存位置</span>
              <span class="active">2. 直播监控安装设置</span>
              <span>3. 确认安装</span>
            </div>

            <div class="fn-wiz-field">
              <label>访问密码（可选，留空免登录）</label>
              <div class="fn-wiz-input">
                <span>••••••••••••</span>
                <span class="fn-eye" aria-hidden="true">👁</span>
              </div>
            </div>

            <div class="fn-wiz-chips">
              <span>端口 {{ RELEASE.fnos.hostPort }} → {{ RELEASE.fnos.containerPort }}</span>
              <span>network_mode: {{ RELEASE.fnos.networkMode }}</span>
              <span>卷 {{ RELEASE.fnos.volumeName }}</span>
            </div>

            <div class="fn-wiz-foot">
              <span class="fn-ghost-btn">上一步</span>
              <span class="fn-primary-btn">下一步</span>
            </div>
          </div>
        </div>
        <figcaption class="fn-cap">
          <strong>2. 安装向导设置</strong>
          <span>仅需按需填写可选访问密码（<code>APP_ACCESS_PASSWORD</code>），端口、内置 bridge 网络与数据卷均自动就绪</span>
        </figcaption>
      </figure>
    </div>

    <!-- 3. fnOS Desktop Independent iframe Window -->
    <figure class="fn-fig">
      <div class="fn-desktop">
        <div class="fn-desk-top" aria-hidden="true">
          <span>fnOS</span>
          <span>20:15 · 局域网</span>
        </div>

        <div class="fn-iframe-win">
          <div class="fn-win-bar">
            <div class="fn-win-left">
              <img :src="withBase('/icon.png')" alt="" class="fn-bar-icon" />
              <strong>直播监控</strong>
              <span class="fn-url-pill">http://fnos.local:{{ RELEASE.fnos.hostPort }}/</span>
            </div>
            <div class="fn-win-ctl" aria-hidden="true">
              <span></span><span></span><span></span>
            </div>
          </div>

          <div class="fn-iframe-body">
            <div class="fn-lm-top">
              <div class="fn-lm-brand">
                <img :src="withBase('/favicon.svg')" alt="" width="18" height="18" />
                <strong>直播监控</strong>
                <span class="fn-lm-nav is-on">概览</span>
                <span class="fn-lm-nav">直播间</span>
                <span class="fn-lm-nav">通知</span>
                <span class="fn-lm-nav">设置</span>
              </div>
              <span class="fn-lm-status"><i></i>监控运行中</span>
            </div>

            <div class="fn-lm-metrics">
              <div><span>正在直播</span><b class="is-green">4</b></div>
              <div><span>今日开播</span><b>7</b></div>
              <div><span>监控直播间</span><b>11</b></div>
              <div><span>异常提醒</span><b>0</b></div>
            </div>

            <div class="fn-lm-grid">
              <div v-for="room in liveRooms" :key="room.name" class="fn-lm-card">
                <div class="fn-lm-cover" :style="{ background: room.bg }">
                  <span class="fn-lm-live"><i></i>LIVE · {{ room.elapsed }}</span>
                </div>
                <div class="fn-lm-cbody">
                  <div class="fn-lm-crow">
                    <span class="fn-pb" :class="room.platClass">{{ room.platform }}</span>
                    <b>{{ room.name }}</b>
                    <small>{{ room.group }}</small>
                  </div>
                  <div class="fn-lm-ctitle">{{ room.title }}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="fn-dock" aria-hidden="true">
          <span class="fn-dock-item">文件</span>
          <span class="fn-dock-item">应用中心</span>
          <span class="fn-dock-item">Docker</span>
          <span class="fn-dock-item is-active">
            <img :src="withBase('/icon.png')" alt="" width="18" height="18" />
          </span>
        </div>
      </div>

      <figcaption class="fn-cap">
        <strong>3. fnOS 桌面独立 iframe 窗口</strong>
        <span>点击桌面「直播监控」图标直接打开（<code>live-monitor.main</code>），也可通过浏览器访问宿主机 <code>:{{ RELEASE.fnos.hostPort }}</code></span>
      </figcaption>
    </figure>
  </div>
</template>

<style scoped>
.fn-showcase {
  margin: 20px 0 28px;
  display: grid;
  gap: 20px;
}

.fn-top-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.fn-fig {
  margin: 0;
  display: grid;
  gap: 8px;
}

.fn-win {
  border-radius: 14px;
  border: 1px solid var(--vp-c-divider);
  background: #ffffff;
  color: #182230;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  height: 256px;
  box-shadow: 0 12px 30px -20px rgba(15, 23, 42, 0.25);
}

:global(.dark) .fn-win {
  background: #171c26;
  color: #edf2f7;
  border-color: #2b3344;
}

.fn-win-bar {
  height: 36px;
  padding: 0 12px;
  background: #f5f7fb;
  border-bottom: 1px solid #e6ebf2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

:global(.dark) .fn-win-bar {
  background: #1e2431;
  border-bottom-color: #2b3344;
}

.fn-win-left {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  min-width: 0;
}

.fn-dot-icon {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  background: linear-gradient(135deg, #2563eb, #38bdf8);
}

.fn-bar-icon {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  display: block;
}

.fn-url-pill {
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

:global(.dark) .fn-url-pill {
  background: rgba(255, 255, 255, 0.08);
  color: #94a3b8;
}

.fn-win-ctl {
  display: inline-flex;
  gap: 6px;
  flex-shrink: 0;
}

.fn-win-ctl span {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #cbd5e1;
}

:global(.dark) .fn-win-ctl span {
  background: #3d475c;
}

/* 1. App Center */
.fn-store-body {
  flex: 1;
  padding: 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
}

.fn-store-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fn-search {
  flex: 1;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: #334155;
}

:global(.dark) .fn-search {
  background: #10141c;
  border-color: #2b3344;
  color: #cbd5e1;
}

.fn-manual-btn,
.fn-ghost-btn {
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid #d7dfe9;
  background: #ffffff;
  color: #334155;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

:global(.dark) .fn-manual-btn,
:global(.dark) .fn-ghost-btn {
  background: #202736;
  border-color: #313b4f;
  color: #cbd5e1;
}

.fn-app-card {
  padding: 10px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #e6ecf4;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

:global(.dark) .fn-app-card {
  background: #1d2330;
  border-color: #2b3344;
}

.fn-app-icon {
  width: 46px;
  height: 46px;
  border-radius: 11px;
  flex-shrink: 0;
  display: block;
}

.fn-app-meta {
  min-width: 0;
  flex: 1;
}

.fn-app-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.fn-ver {
  padding: 1px 6px;
  border-radius: 999px;
  background: #e0edff;
  color: #1d4ed8;
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  font-weight: 700;
}

:global(.dark) .fn-ver {
  background: rgba(59, 130, 246, 0.22);
  color: #93c5fd;
}

.fn-app-pkg {
  margin-top: 1px;
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  color: #64748b;
}

.fn-app-desc {
  margin: 4px 0 0;
  font-size: 11px;
  line-height: 1.45;
  color: #475569;
}

:global(.dark) .fn-app-desc {
  color: #94a3b8;
}

.fn-store-foot,
.fn-wiz-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.fn-store-tag {
  font-size: 11px;
  color: #64748b;
}

.fn-primary-btn {
  padding: 5px 14px;
  border-radius: 7px;
  background: #2563eb;
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 600;
}

/* 2. Install Wizard */
.fn-wiz-body {
  flex: 1;
  padding: 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
}

.fn-wiz-steps {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 10.5px;
  color: #94a3b8;
  flex-wrap: wrap;
}

.fn-wiz-steps .done {
  color: #10b981;
  font-weight: 600;
}

.fn-wiz-steps .active {
  color: #2563eb;
  font-weight: 700;
}

:global(.dark) .fn-wiz-steps .active {
  color: #60a5fa;
}

.fn-wiz-field {
  display: grid;
  gap: 5px;
}

.fn-wiz-field label {
  font-size: 11.5px;
  font-weight: 600;
}

.fn-wiz-input {
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  color: #475569;
  letter-spacing: 1px;
}

:global(.dark) .fn-wiz-input {
  border-color: #334155;
  background: #10141c;
  color: #cbd5e1;
}

.fn-eye {
  font-size: 11px;
  opacity: 0.55;
  letter-spacing: 0;
}

.fn-wiz-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.fn-wiz-chips span {
  padding: 2px 7px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #475569;
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
}

:global(.dark) .fn-wiz-chips span {
  background: #202736;
  color: #94a3b8;
}

/* 3. fnOS Desktop iframe Window */
.fn-desktop {
  border-radius: 16px;
  padding: 10px 14px 12px;
  background:
    radial-gradient(circle at 20% 20%, rgba(59, 130, 246, 0.34), transparent 55%),
    radial-gradient(circle at 82% 78%, rgba(16, 185, 129, 0.28), transparent 55%),
    linear-gradient(135deg, #1b2845 0%, #274060 52%, #1d2d44 100%);
  display: grid;
  gap: 10px;
  box-shadow: 0 16px 38px -22px rgba(15, 23, 42, 0.42);
}

.fn-desk-top {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.84);
  padding: 0 2px;
}

.fn-iframe-win {
  border-radius: 12px;
  background: #f5f7fa;
  color: #0f172a;
  overflow: hidden;
  box-shadow: 0 18px 40px -16px rgba(0, 0, 0, 0.45);
}

:global(.dark) .fn-iframe-win {
  background: #0f131f;
  color: #f1f5f9;
}

.fn-iframe-body {
  padding: 11px 13px 13px;
  display: grid;
  gap: 9px;
}

.fn-lm-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.fn-lm-brand {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
}

.fn-lm-brand img {
  border-radius: 4px;
  display: block;
}

.fn-lm-nav {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  color: #64748b;
}

.fn-lm-nav.is-on {
  background: #eef2ff;
  color: #4338ca;
  font-weight: 700;
}

:global(.dark) .fn-lm-nav.is-on {
  background: rgba(99, 102, 241, 0.22);
  color: #a5b4fc;
}

.fn-lm-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  background: #ecfdf5;
  color: #059669;
  font-size: 10.5px;
  font-weight: 700;
}

:global(.dark) .fn-lm-status {
  background: rgba(16, 185, 129, 0.16);
  color: #34d399;
}

.fn-lm-status i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.fn-lm-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.fn-lm-metrics > div {
  padding: 6px 9px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #e6eaf0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

:global(.dark) .fn-lm-metrics > div {
  background: #161b29;
  border-color: #252c40;
}

.fn-lm-metrics span {
  font-size: 10.5px;
  color: #64748b;
}

.fn-lm-metrics b {
  font-family: var(--vp-font-family-mono);
  font-size: 14px;
}

.fn-lm-metrics b.is-green {
  color: #059669;
}

:global(.dark) .fn-lm-metrics b.is-green {
  color: #34d399;
}

.fn-lm-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.fn-lm-card {
  border-radius: 9px;
  background: #ffffff;
  border: 1px solid #e6eaf0;
  overflow: hidden;
}

:global(.dark) .fn-lm-card {
  background: #161b29;
  border-color: #252c40;
}

.fn-lm-cover {
  position: relative;
  height: 46px;
}

.fn-lm-live {
  position: absolute;
  top: 5px;
  left: 5px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #f8fafc;
  font-family: var(--vp-font-family-mono);
  font-size: 9px;
  font-weight: 700;
}

.fn-lm-live i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #10b981;
}

.fn-lm-cbody {
  padding: 7px 8px;
  display: grid;
  gap: 3px;
}

.fn-lm-crow {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.fn-lm-crow b {
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fn-lm-crow small {
  margin-left: auto;
  font-size: 9px;
  color: #64748b;
  white-space: nowrap;
}

.fn-pb {
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 700;
  flex-shrink: 0;
}

.fn-pb.p-bili { background: #eff6ff; color: #2563eb; }
.fn-pb.p-dy { background: #fff1f2; color: #e11d48; }
.fn-pb.p-douyu { background: #fff7ed; color: #ea580c; }
.fn-pb.p-huya { background: #fffbeb; color: #d97706; }

:global(.dark) .fn-pb.p-bili { background: rgba(59, 130, 246, 0.2); color: #60a5fa; }
:global(.dark) .fn-pb.p-dy { background: rgba(244, 63, 94, 0.2); color: #fb7185; }
:global(.dark) .fn-pb.p-douyu { background: rgba(249, 115, 22, 0.2); color: #fb923c; }
:global(.dark) .fn-pb.p-huya { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }

.fn-lm-ctitle {
  font-size: 10px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fn-dock {
  justify-self: center;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(10px);
}

.fn-dock-item {
  padding: 3px 8px;
  border-radius: 7px;
  font-size: 10.5px;
  color: rgba(255, 255, 255, 0.86);
  display: inline-flex;
  align-items: center;
}

.fn-dock-item.is-active {
  padding: 3px 5px;
  background: rgba(255, 255, 255, 0.24);
  box-shadow: 0 2px 0 0 #38bdf8;
}

.fn-dock-item img {
  border-radius: 5px;
  display: block;
}

.fn-cap {
  display: grid;
  gap: 2px;
  padding: 0 2px;
}

.fn-cap strong {
  font-size: 13.5px;
  color: var(--vp-c-text-1);
}

.fn-cap span {
  font-size: 12px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

@media (max-width: 720px) {
  .fn-top-grid,
  .fn-lm-grid,
  .fn-lm-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .fn-top-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .fn-win {
    height: auto;
  }
}
</style>
