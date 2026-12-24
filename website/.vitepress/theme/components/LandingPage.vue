<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { CHANGELOG, RELEASE } from '../../data/release'
import LandingStage from './LandingStage.vue'
import ChannelShowcase from './ChannelShowcase.vue'

const { isDark } = useData()

const accentStep = ref<'indigo' | 'emerald' | 'blue' | 'rose'>('indigo')
const isScrolled = ref(false)
const mobileMenuOpen = ref(false)
const previewOverride = ref<'auto' | 'light' | 'dark'>('auto')
const lightboxOpen = ref(false)
const activeFeature = ref<'parse' | 'debounce' | 'gantt' | 'heatmap'>('gantt')
const activeDeployTab = ref<'docker' | 'fnos' | 'clients' | 'source'>('docker')
const copiedKey = ref('')
const showAllChangelog = ref(false)

const previewDark = computed(() => {
  if (previewOverride.value === 'auto') return isDark.value
  return previewOverride.value === 'dark'
})

const previewSrc = computed(() =>
  withBase(previewDark.value ? '/preview-dark.png' : '/preview.png')
)

const visibleChangelog = computed(() =>
  showAllChangelog.value ? CHANGELOG : CHANGELOG.slice(0, 4)
)

const features: {
  id: 'parse' | 'debounce' | 'gantt' | 'heatmap'
  title: string
  tag: string
  desc: string
}[] = [
  {
    id: 'parse',
    title: '四平台链接一键解析',
    tag: 'B站 / 虎牙 / 斗鱼 / 抖音',
    desc: '粘贴直播间链接或房间号即可识别平台并预览主播信息；支持分组管理与按主播绑定不同通知渠道。',
  },
  {
    id: 'debounce',
    title: '开播 1 次 / 下播 2 次防抖',
    tag: '首次同步静默',
    desc: '开播确认 1 次立即推送，下播连续确认 2 次再闭合场次并计算友好中文时长，采集失败自动保留上次确认状态。',
  },
  {
    id: 'gantt',
    title: '1 / 3 / 7 天开播甘特图',
    tag: '固定主播列',
    desc: '时间轴支持 1 天、3 天与 7 天密度切换，突出每日午夜线并将当前时间线延伸至表头，滚向历史自动增量加载。',
  },
  {
    id: 'heatmap',
    title: '单主播热力图与跨午夜单轨',
    tag: '24 小时合并展示',
    desc: '按近 7 天、近 30 天或全部查看开播日历热力图与场次记录；跨午夜直播会合并展示在同一条 24 小时轨道上。',
  },
]

const marqueeTop = [
  { label: '哔哩哔哩', color: '#2563eb' },
  { label: '虎牙直播', color: '#eab308' },
  { label: '斗鱼直播', color: '#f97316' },
  { label: '抖音直播', color: '#e11d48' },
  { label: 'Docker AMD64 / ARM64', color: '#0284c7' },
  { label: '飞牛 fnOS', color: '#4f46e5' },
  { label: '微信小程序', color: '#10b981' },
  { label: 'Chrome / Edge 扩展', color: '#6366f1' },
  { label: '只读 REST API', color: '#0ea5e9' },
  { label: 'SQLite + Fernet', color: '#14b8a6' },
]

const marqueeBottom = [
  { label: '企业微信群机器人', color: '#07c160' },
  { label: '企业微信应用消息', color: '#2563eb' },
  { label: '飞书群机器人', color: '#00b96b' },
  { label: '钉钉群机器人', color: '#007fff' },
  { label: 'Telegram Bot', color: '#229ed9' },
  { label: 'KOOK 机器人', color: '#67c23a' },
  { label: '通用 Webhook', color: '#4f46e5' },
  { label: 'SMTP 邮件', color: '#e11d48' },
]

const deployTabs: Record<
  'docker' | 'fnos' | 'clients' | 'source',
  {
    label: string
    title: string
    desc: string
    bullets: string[]
    fileLabel: string
    code: string
    docLink: string
    docText: string
  }
> = {
  docker: {
    label: 'Docker Compose',
    title: '一条 Compose 快速部署（AMD64 / ARM64）',
    desc: '官方多架构镜像运行在非 root 用户（UID/GID 10001），浏览器访问 8080 端口即可使用。公网暴露建议配置访问密码并搭配 HTTPS 反代。',
    bullets: [
      `默认镜像：${RELEASE.dockerImage}:${RELEASE.dockerTag}`,
      'SQLite 与 .secret_key 持久化在 ./data 目录',
      '支持在文档页使用交互式 Compose 配置生成器',
    ],
    fileLabel: 'shell',
    code: `cp .env.example .env
sudo install -d -m 0700 -o 10001 -g 10001 data
docker compose pull
docker compose up -d`,
    docLink: '/deploy/docker.html',
    docText: '查看 Docker 部署与生成器',
  },
  fnos: {
    label: '飞牛 fnOS',
    title: '飞牛 NAS 桌面独立窗口应用',
    desc: `包名 ${RELEASE.fnos.appName}，安装向导仅需填写可选访问密码。复用 Docker 内置 ${RELEASE.fnos.networkMode} 网络，通过 ${RELEASE.fnos.hostPort} 端口映射容器 ${RELEASE.fnos.containerPort}，桌面入口以 iframe 窗口打开。`,
    bullets: [
      `命名数据卷：${RELEASE.fnos.volumeName}`,
      `固定多架构摘要：v${RELEASE.version} (${RELEASE.dockerDigest.slice(0, 19)}…)`,
      '支持通过 FnDepot 或手动上传已签名 .fpk 安装',
    ],
    fileLabel: 'fnos-docker-image',
    code: `# 如需离线安装，先导入对应摘要镜像：
docker pull ${RELEASE.dockerPinnedImage}

# 默认宿主机访问地址（端口可在安装时调整）：
http://<你的fnOS地址>:${RELEASE.fnos.hostPort}`,
    docLink: '/deploy/fnos.html',
    docText: '查看飞牛 fnOS 部署指南',
  },
  clients: {
    label: '微信小程序 & 扩展',
    title: '免构建多端配套工具，lmcfg:// 一键同步配置',
    desc: '微信小程序与 Chrome / Edge MV3 扩展均无需构建依赖即可加载，通过单行 lmcfg:// 紧凑串即可在多端无损同步连接信息与 Cloudflare Access 服务令牌。',
    bullets: [
      '微信小程序：支持 Bearer 会话鉴权、签名图片代理与双栏卡片看板',
      '浏览器扩展：一键读取四平台 HttpOnly Cookie 并通过官方 Bearer 鉴权同步',
      '支持 lmcfg://、JSON、KEY=VALUE 与裸 URL 四种粘贴识别',
    ],
    fileLabel: 'lmcfg:// 示例流程',
    code: `# 1. 微信开发者工具直接导入 miniprogram/ 目录（无需 npm install）
# 2. Chrome/Edge 开启开发者模式，加载已解压扩展 browser-extension/
# 3. 在任一端点击「一键复制连接配置」，生成单行配置串：
lmcfg://<base64url(utf8-json)>`,
    docLink: '/ecosystem/miniprogram.html',
    docText: '查看小程序与扩展文档',
  },
  source: {
    label: '源码运行',
    title: 'Python 3.12 + Node.js 20 本地构建与调试',
    desc: '前后端清晰分层（FastAPI + Vue 3），在仓库根目录即可完成测试、静态构建与本地运行，也支持使用 fnpack 打包已签名的 fnOS .fpk。',
    bullets: [
      '后端：FastAPI + aiosqlite + httpx + cryptography (Fernet)',
      '前端：Vue 3 + TypeScript + Vite（开发模式 /api 代理至 8080）',
      '打包脚本：scripts/build-fpk.sh 与 scripts/build-fpk.ps1',
    ],
    fileLabel: 'shell',
    code: `python -m pip install -e './backend[test]'
python -m pytest backend/tests -q
npm --prefix frontend ci && npm --prefix frontend run build
DATA_DIR=./data python -m app.main`,
    docLink: '/deploy/source.html',
    docText: '查看源码构建与打包文档',
  },
}

const currentDeploy = computed(() => deployTabs[activeDeployTab.value])

function toggleTheme() {
  isDark.value = !isDark.value
  previewOverride.value = 'auto'
}

function togglePreviewTone() {
  previewOverride.value = previewDark.value ? 'light' : 'dark'
}

async function copyText(text: string, key: string) {
  try {
    await navigator.clipboard.writeText(text)
    copiedKey.value = key
    window.setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = ''
    }, 1800)
  } catch {
    copiedKey.value = ''
  }
}

let observer: IntersectionObserver | null = null

function onScroll() {
  isScrolled.value = window.scrollY > 24
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && lightboxOpen.value) {
    lightboxOpen.value = false
  }
}

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKeydown)

  const sections = document.querySelectorAll<HTMLElement>('[data-lm-step]')
  if (sections.length && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
        if (visible.length) {
          const step = visible[0].target.getAttribute('data-lm-step') as
            | 'indigo'
            | 'emerald'
            | 'blue'
            | 'rose'
            | null
          if (step) accentStep.value = step
        }
      },
      { rootMargin: '-32% 0px -45% 0px', threshold: [0.1, 0.35, 0.6] }
    )
    sections.forEach((el) => observer?.observe(el))
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKeydown)
  observer?.disconnect()
})
</script>

<template>
  <div class="lm-landing" :data-accent-step="accentStep">
    <!-- Floating Glass Pill Navbar -->
    <header class="lm-nav-wrap">
      <nav class="lm-nav" :class="{ 'is-scrolled': isScrolled }" aria-label="主导航">
        <a :href="withBase('/')" class="lm-nav-brand">
          <img :src="withBase('/favicon.svg')" alt="Live Monitor 图标" width="30" height="30" />
          <span>Live Monitor</span>
        </a>

        <div class="lm-nav-right">
          <div class="lm-nav-links">
            <a :href="withBase('/guide/')" class="lm-nav-link">指南</a>
            <a :href="withBase('/deploy/docker.html')" class="lm-nav-link">部署</a>
            <a :href="withBase('/notifications/')" class="lm-nav-link">通知渠道</a>
          </div>

          <a
            :href="RELEASE.links.github"
            target="_blank"
            rel="noreferrer"
            class="lm-icon-btn"
            aria-label="GitHub 仓库"
            title="GitHub"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11.06 11.06 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.77.11 3.06.74.8 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.27 5.68.42.36.79 1.07.79 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"
              />
            </svg>
          </a>

          <button
            type="button"
            class="lm-icon-btn"
            :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
            :title="isDark ? '切换到浅色模式' : '切换到深色模式'"
            @click="toggleTheme"
          >
            <svg v-if="isDark" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
            <svg v-else width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          </button>

          <button
            type="button"
            class="lm-icon-btn lm-mobile-toggle"
            :aria-expanded="mobileMenuOpen"
            aria-label="展开导航菜单"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path v-if="!mobileMenuOpen" d="M4 7h16M4 12h16M4 17h16" />
              <path v-else d="M6 6l12 12M18 6l-12 12" />
            </svg>
          </button>
        </div>
      </nav>

      <div v-if="mobileMenuOpen" class="lm-mobile-menu">
        <a :href="withBase('/guide/')" @click="mobileMenuOpen = false">使用指南 <span>→</span></a>
        <a :href="withBase('/deploy/docker.html')" @click="mobileMenuOpen = false">部署与安装 <span>→</span></a>
        <a :href="withBase('/notifications/')" @click="mobileMenuOpen = false">通知渠道 <span>→</span></a>
        <a :href="withBase('/ecosystem/miniprogram.html')" @click="mobileMenuOpen = false">生态与 API <span>→</span></a>
        <a :href="withBase('/faq.html')" @click="mobileMenuOpen = false">常见问题 <span>→</span></a>
      </div>
    </header>

    <!-- 1. Hero Section (indigo) -->
    <section class="lm-hero" data-lm-step="indigo">
      <div class="lm-container">
        <div class="lm-hero-inner">
          <a href="#changelog" class="lm-version-pill">
            <span class="lm-pulse-dot" aria-hidden="true"></span>
            <span>v{{ RELEASE.version }} · 多平台自建直播看板</span>
          </a>

          <h1 class="lm-hero-title">
            集中追踪四平台开播动态，<br />
            <span class="lm-accent-text">自建轻量直播状态看板</span>
          </h1>

          <p class="lm-hero-sub">
            面向个人与家庭服务器部署，统一监控哔哩哔哩、虎牙、斗鱼与抖音主播的开播状态、甘特图与历史热力图，并通过八类通知渠道推送卡片消息。仅采集公开状态与元数据，不做拉流、录播或转码。
          </p>

          <div class="lm-cta-row">
            <a :href="withBase('/deploy/docker.html')" class="lm-btn lm-btn-primary">快速部署</a>
            <a :href="withBase('/guide/')" class="lm-btn lm-btn-secondary">阅读文档</a>
            <a
              :href="RELEASE.links.github"
              target="_blank"
              rel="noreferrer"
              class="lm-btn lm-btn-ghost"
            >
              GitHub ↗
            </a>
          </div>
        </div>

        <!-- Browser-Framed Light/Dark Adaptive Preview -->
        <div class="lm-browser-frame">
          <div class="lm-browser-bar">
            <div class="lm-browser-dots" aria-hidden="true">
              <span></span><span></span><span></span>
            </div>
            <div class="lm-browser-url">http://localhost:8080 · 直播监控</div>
            <div class="lm-browser-actions">
              <button type="button" class="lm-mini-pill" @click="togglePreviewTone">
                {{ previewDark ? '切浅色预览' : '切深色预览' }}
              </button>
              <button type="button" class="lm-mini-pill" @click="lightboxOpen = true">
                放大查看
              </button>
            </div>
          </div>
          <div
            class="lm-browser-viewport"
            role="button"
            tabindex="0"
            aria-label="点击放大查看 Live Monitor 界面预览图"
            @click="lightboxOpen = true"
            @keydown.enter.prevent="lightboxOpen = true"
          >
            <img
              :src="previewSrc"
              :alt="`Live Monitor Web 看板与微信小程序${previewDark ? '深色' : '浅色'}预览`"
              loading="eager"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- Curved Edge: Hero -> Sticky Kanban (emerald) -->
    <div class="lm-edge-wrap" style="background: var(--lm-bg)" aria-hidden="true">
      <svg class="lm-edge" viewBox="0 0 1440 72" preserveAspectRatio="none">
        <path d="M0,18 C360,72 1080,0 1440,54 L1440,72 L0,72 Z" fill="var(--lm-bg-band)" />
      </svg>
    </div>

    <!-- 2. Core Dashboard & Gantt Sticky Split-Screen (emerald) -->
    <section class="lm-band lm-band-tinted" data-lm-step="emerald">
      <div class="lm-container">
        <div class="lm-section-head">
          <span class="lm-kicker">核心监控体验</span>
          <h2 class="lm-section-title">清晰掌握开播节奏，不误报、不漏场</h2>
          <p class="lm-section-desc">
            从一键解析直播间链接，到防抖状态机、多主播甘特图与单主播跨午夜时间轨，每一处都为日常追播与回顾设计。
          </p>
        </div>

        <div class="lm-split">
          <div class="lm-feature-list" role="tablist" aria-label="核心特性切换">
            <button
              v-for="item in features"
              :key="item.id"
              type="button"
              role="tab"
              :aria-selected="activeFeature === item.id"
              class="lm-feature-item"
              :class="{ 'is-active': activeFeature === item.id }"
              @click="activeFeature = item.id"
            >
              <div class="lm-feature-top">
                <span class="lm-feature-title">{{ item.title }}</span>
                <span class="lm-feature-tag">{{ item.tag }}</span>
              </div>
              <p class="lm-feature-desc">{{ item.desc }}</p>
            </button>
          </div>

          <div class="lm-sticky-stage">
            <LandingStage :active-id="activeFeature" />
          </div>
        </div>
      </div>
    </section>

    <!-- 3. Dual-Row Drifting Ecosystem Marquee -->
    <section class="lm-marquee-band" aria-label="支持平台、部署方式与通知生态">
      <div class="lm-proto-stack">
        <div class="lm-proto-row">
          <template v-for="copy in 2" :key="`top-${copy}`">
            <span v-for="chip in marqueeTop" :key="`top-${copy}-${chip.label}`" class="lm-proto-chip">
              <span class="lm-proto-dot" :style="{ background: chip.color }"></span>
              <span>{{ chip.label }}</span>
            </span>
          </template>
        </div>
        <div class="lm-proto-row is-reverse">
          <template v-for="copy in 2" :key="`bot-${copy}`">
            <span v-for="chip in marqueeBottom" :key="`bot-${copy}-${chip.label}`" class="lm-proto-chip">
              <span class="lm-proto-dot" :style="{ background: chip.color }"></span>
              <span>{{ chip.label }}</span>
            </span>
          </template>
        </div>
      </div>
    </section>

    <!-- 4. Interactive Notification Channels & Card/Text Stage (blue) -->
    <section class="lm-band lm-band-plain" data-lm-step="blue">
      <div class="lm-container">
        <div class="lm-section-head">
          <span class="lm-kicker">八类通知渠道</span>
          <h2 class="lm-section-title">默认卡片与富媒体推送，按需切回纯文本</h2>
          <p class="lm-section-desc">
            除通用 Webhook 外，七类渠道默认发送结构化卡片或富媒体消息。封面下载复用图片代理安全校验与瞬态重试规则，同一事件在多渠道间共享封面缓存，拉图失败自动降级无图卡片。
          </p>
        </div>

        <ChannelShowcase />
      </div>
    </section>

    <!-- Curved Edge: Notifications -> Quick Deploy (rose) -->
    <div class="lm-edge-wrap" style="background: var(--lm-bg)" aria-hidden="true">
      <svg class="lm-edge" viewBox="0 0 1440 72" preserveAspectRatio="none">
        <path d="M0,48 C420,0 1020,72 1440,18 L1440,72 L0,72 Z" fill="var(--lm-bg-band)" />
      </svg>
    </div>

    <!-- 5. Quick Deploy & Multi-Client Section (rose) -->
    <section class="lm-band lm-band-tinted" data-lm-step="rose">
      <div class="lm-container">
        <div class="lm-section-head">
          <span class="lm-kicker">多端部署与配套</span>
          <h2 class="lm-section-title">数分钟完成自建，跨端保持同步</h2>
          <p class="lm-section-desc">
            无论部署在 Linux 服务器、飞牛 fnOS 还是本地开发环境，都可搭配免构建微信小程序与浏览器扩展使用。
          </p>
        </div>

        <div class="lm-deploy-tabs" role="tablist" aria-label="选择部署方式">
          <button
            v-for="(tab, key) in deployTabs"
            :key="key"
            type="button"
            role="tab"
            :aria-selected="activeDeployTab === key"
            class="lm-deploy-tab"
            :class="{ 'is-active': activeDeployTab === key }"
            @click="activeDeployTab = key"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="lm-deploy-card">
          <div class="lmd-info">
            <h3>{{ currentDeploy.title }}</h3>
            <p class="lmd-desc">{{ currentDeploy.desc }}</p>
            <ul class="lmd-list">
              <li v-for="b in currentDeploy.bullets" :key="b">{{ b }}</li>
            </ul>
            <div class="lmd-actions">
              <a :href="withBase(currentDeploy.docLink)" class="lm-btn lm-btn-primary">
                {{ currentDeploy.docText }} →
              </a>
            </div>
          </div>

          <div class="lm-code-box">
            <div class="lm-code-head">
              <span>{{ currentDeploy.fileLabel }}</span>
              <button
                type="button"
                class="lm-copy-btn"
                @click="copyText(currentDeploy.code, activeDeployTab)"
              >
                {{ copiedKey === activeDeployTab ? '已复制' : '复制命令' }}
              </button>
            </div>
            <pre><code>{{ currentDeploy.code }}</code></pre>
          </div>
        </div>
      </div>
    </section>

    <!-- Curved Edge: Quick Deploy -> Changelog (indigo) -->
    <div class="lm-edge-wrap" style="background: var(--lm-bg-band)" aria-hidden="true">
      <svg class="lm-edge" viewBox="0 0 1440 72" preserveAspectRatio="none">
        <path d="M0,16 C480,68 960,4 1440,56 L1440,72 L0,72 Z" fill="var(--lm-bg)" />
      </svg>
    </div>

    <!-- 6. Structured Changelog (indigo) -->
    <section id="changelog" class="lm-band lm-band-plain" data-lm-step="indigo">
      <div class="lm-container">
        <div class="lm-section-head">
          <span class="lm-kicker">版本演进</span>
          <h2 class="lm-section-title">近期更新日志</h2>
          <p class="lm-section-desc">
            以下记录同步自仓库正式发布标签与 fnOS 清单，完整提交历史可在 GitHub Tags 查看。
          </p>
        </div>

        <div class="lm-changelog-grid">
          <article v-for="entry in visibleChangelog" :key="entry.version" class="lm-release-card">
            <div class="lm-release-head">
              <div class="lm-release-ver">
                <a
                  :href="`${RELEASE.links.github}/releases/tag/${entry.tag}`"
                  target="_blank"
                  rel="noreferrer"
                  class="lm-ver-badge"
                >
                  {{ entry.tag }}
                </a>
                <span class="lm-release-summary">{{ entry.summary }}</span>
              </div>
              <span class="lm-release-date">{{ entry.date }}</span>
            </div>
            <ul class="lm-release-list">
              <li v-for="line in entry.highlights" :key="line">{{ line }}</li>
            </ul>
          </article>
        </div>

        <div class="lmd-changelog-more">
          <button
            type="button"
            class="lm-btn lm-btn-secondary"
            @click="showAllChangelog = !showAllChangelog"
          >
            {{ showAllChangelog ? '收起早期版本' : `展开全部 ${CHANGELOG.length} 个近期版本` }}
          </button>
          <a
            :href="RELEASE.links.tags"
            target="_blank"
            rel="noreferrer"
            class="lm-btn lm-btn-ghost"
          >
            查看全部 GitHub Tags ↗
          </a>
        </div>
      </div>
    </section>

    <!-- 7. Footer -->
    <footer class="lm-footer">
      <div class="lm-container">
        <div class="lm-footer-grid">
          <div class="lm-footer-brand">
            <a :href="withBase('/')" class="lm-nav-brand">
              <img :src="withBase('/favicon.svg')" alt="Live Monitor" width="28" height="28" />
              <span>Live Monitor</span>
            </a>
            <p>
              面向自建部署的多平台直播状态看板，支持哔哩哔哩、虎牙、斗鱼与抖音开播监控、历史记录与八类消息推送。
            </p>
          </div>

          <div class="lm-footer-cols">
            <div class="lm-footer-col">
              <h4>文档</h4>
              <a :href="withBase('/guide/')">使用指南</a>
              <a :href="withBase('/guide/usage.html')">看板与甘特图</a>
              <a :href="withBase('/guide/backup.html')">备份与迁移</a>
              <a :href="withBase('/faq.html')">常见问题</a>
            </div>
            <div class="lm-footer-col">
              <h4>部署与通知</h4>
              <a :href="withBase('/deploy/docker.html')">Docker Compose</a>
              <a :href="withBase('/deploy/fnos.html')">飞牛 fnOS</a>
              <a :href="withBase('/notifications/')">八类通知渠道</a>
              <a :href="withBase('/notifications/wecom-app.html')">企业微信应用消息</a>
            </div>
            <div class="lm-footer-col">
              <h4>生态与社区</h4>
              <a :href="withBase('/ecosystem/miniprogram.html')">微信小程序</a>
              <a :href="withBase('/ecosystem/extension.html')">浏览器扩展</a>
              <a :href="withBase('/ecosystem/api.html')">只读 REST API</a>
              <a :href="RELEASE.links.github" target="_blank" rel="noreferrer">GitHub 仓库 ↗</a>
              <a :href="RELEASE.links.issues" target="_blank" rel="noreferrer">GitHub Issues ↗</a>
              <a :href="RELEASE.links.fnDepot" target="_blank" rel="noreferrer">FnDepot ↗</a>
            </div>
          </div>
        </div>

        <div class="lm-footer-bottom">
          <span>Live Monitor v{{ RELEASE.version }}</span>
          <a :href="RELEASE.links.home" target="_blank" rel="noreferrer">
            ← 返回项目总览 app.shenb.net
          </a>
        </div>
      </div>
    </footer>

    <!-- Preview Lightbox -->
    <div
      v-if="lightboxOpen"
      class="lm-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="界面预览放大查看"
      @click.self="lightboxOpen = false"
    >
      <div class="lm-lightbox-inner">
        <div class="lm-lightbox-bar">
          <span>Live Monitor {{ previewDark ? '深色模式' : '浅色模式' }}界面预览</span>
          <div style="display: flex; gap: 8px">
            <button type="button" class="lm-copy-btn" @click="togglePreviewTone">
              切换{{ previewDark ? '浅色' : '深色' }}
            </button>
            <button type="button" class="lm-copy-btn" @click="lightboxOpen = false">
              关闭 (Esc)
            </button>
          </div>
        </div>
        <img :src="previewSrc" alt="Live Monitor 高清界面预览" class="lm-lightbox-img" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.lmd-info {
  display: grid;
  gap: 14px;
}

.lmd-info h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--lm-text-strong);
  letter-spacing: -0.02em;
}

.lmd-desc {
  margin: 0;
  font-size: 14px;
  color: var(--lm-text-muted);
  line-height: 1.7;
}

.lmd-list {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 6px;
  font-size: 13.5px;
  color: var(--lm-text);
}

.lmd-actions {
  padding-top: 4px;
}

.lmd-changelog-more {
  margin-top: 22px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
</style>
