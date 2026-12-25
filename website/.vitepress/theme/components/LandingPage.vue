<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { CHANGELOG, RELEASE } from '../../data/release'
import ChannelShowcase from './ChannelShowcase.vue'

type AccentStep = 'indigo' | 'emerald' | 'cobalt' | 'amber'
type SectionId = 'top' | 'monitor' | 'notify' | 'deploy' | 'changelog'
type DeployId = 'docker' | 'fnos' | 'clients' | 'source'

const { isDark } = useData()

const accentStep = ref<AccentStep>('indigo')
const activeSection = ref<SectionId>('top')
const railShown = ref(false)
const mobileMenuOpen = ref(false)
const previewOverride = ref<'auto' | 'light' | 'dark'>('auto')
const lightboxOpen = ref(false)
const activeDeploy = ref<DeployId>('docker')
const copiedKey = ref('')
const showAllLog = ref(false)

const previewDark = computed(() =>
  previewOverride.value === 'auto' ? isDark.value : previewOverride.value === 'dark'
)

const previewSrc = computed(() =>
  withBase(previewDark.value ? '/preview-dark.png' : '/preview.png')
)

const visibleChangelog = computed(() =>
  showAllLog.value ? CHANGELOG : CHANGELOG.slice(0, 4)
)

const railItems: { id: SectionId; label: string }[] = [
  { id: 'top', label: '概览' },
  { id: 'monitor', label: '监控' },
  { id: 'notify', label: '通知' },
  { id: 'deploy', label: '部署' },
  { id: 'changelog', label: '日志' },
]

const marqueeTop = [
  '哔哩哔哩',
  '虎牙直播',
  '斗鱼直播',
  '抖音直播',
  'Docker AMD64 / ARM64',
  '飞牛 fnOS',
  '微信小程序',
  'Chrome / Edge 扩展',
  '只读 REST API',
  'SQLite + Fernet',
]

const marqueeBottom = [
  '企业微信群机器人',
  '企业微信应用消息',
  '飞书群机器人',
  '钉钉群机器人',
  'Telegram Bot',
  'KOOK 机器人',
  '通用 Webhook',
  'SMTP 邮件',
]

const deployOptions: {
  id: DeployId
  label: string
  badge: string
  desc: string
  points: string[]
  fileLabel: string
  code: string
  docLink: string
  docText: string
}[] = [
  {
    id: 'docker',
    label: 'Docker Compose',
    badge: 'amd64 / arm64',
    desc: '拉取官方多架构镜像即可启动，运行在非 root 用户（UID/GID 10001），SQLite 与加密密钥保存在 ./data 目录。',
    points: ['默认端口 8080', '非 root 10001 运行', '文档页附带交互式配置生成器'],
    fileLabel: 'shell',
    code: `cp .env.example .env
sudo install -d -m 0700 -o 10001 -g 10001 data
docker compose pull
docker compose up -d`,
    docLink: '/deploy/docker.html',
    docText: '打开 Docker 部署与配置生成器',
  },
  {
    id: 'fnos',
    label: '飞牛 fnOS',
    badge: '.fpk 签名包',
    desc: `支持通过 FnDepot 应用源或应用中心手动安装签名 .fpk。包名固定 ${RELEASE.fnos.appName}，复用内置 ${RELEASE.fnos.networkMode} 网络，桌面以 iframe 独立窗口打开。`,
    points: [
      `宿主机 ${RELEASE.fnos.hostPort} → 容器 ${RELEASE.fnos.containerPort}`,
      `保留卷 ${RELEASE.fnos.volumeName}`,
      `锁定 v${RELEASE.version} 多架构摘要`,
    ],
    fileLabel: 'fnos-offline-image',
    code: `# 离线安装前先导入对应多架构摘要镜像：
docker pull ${RELEASE.dockerPinnedImage}

# 安装完成后直接打开桌面「直播监控」图标，或访问：
http://<你的fnOS地址>:${RELEASE.fnos.hostPort}`,
    docLink: '/deploy/fnos.html',
    docText: '查看飞牛 fnOS 安装与离线说明',
  },
  {
    id: 'clients',
    label: '微信小程序与浏览器扩展',
    badge: '免构建 · lmcfg://',
    desc: '小程序与 Chrome / Edge MV3 扩展均无需构建依赖即可直接加载，通过单行 lmcfg:// 紧凑串在多端无损同步连接信息与 Cloudflare Access 令牌。',
    points: ['小程序支持体验版通道', '扩展一键同步四平台 Cookie', '支持 lmcfg:// 与 JSON 粘贴'],
    fileLabel: 'lmcfg:// 多端同步',
    code: `# 1. 微信开发者工具直接导入 miniprogram/ 目录
# 2. Chrome / Edge 开发者模式加载已解压扩展 browser-extension/
# 3. 任意一端导出单行配置串，粘贴到另一端即可完成连接：
lmcfg://<base64url(utf8-json)>`,
    docLink: '/ecosystem/miniprogram.html',
    docText: '查看微信小程序与扩展文档',
  },
  {
    id: 'source',
    label: '从源码运行与打包',
    badge: 'Python 3.12 · Vue 3',
    desc: '后端基于 FastAPI 与 aiosqlite，前端基于 Vue 3 与 Vite；仓库自带跨平台 fnOS 签名打包脚本与 GitHub Actions 流水线。',
    points: ['后端 344 项单元测试', '前端 46 项验证用例', 'scripts/build-fpk.sh 签名打包'],
    fileLabel: 'shell',
    code: `python -m pip install -e './backend[test]'
python -m pytest backend/tests -q
npm --prefix frontend ci && npm --prefix frontend run build
DATA_DIR=./data python -m app.main`,
    docLink: '/deploy/source.html',
    docText: '查看源码构建与 fnpack 打包指南',
  },
]

const currentDeploy = computed(
  () => deployOptions.find((item) => item.id === activeDeploy.value) ?? deployOptions[0]
)

function toggleTheme() {
  isDark.value = !isDark.value
  previewOverride.value = 'auto'
}

async function copyCode(text: string, key: string) {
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
  railShown.value = window.scrollY > 420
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
        if (!visible.length) return
        const el = visible[0].target as HTMLElement
        const step = el.dataset.lmStep as AccentStep | undefined
        const sec = el.id as SectionId | undefined
        if (step) accentStep.value = step
        if (sec) activeSection.value = sec
      },
      { rootMargin: '-30% 0px -45% 0px', threshold: [0.1, 0.35, 0.65] }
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
    <!-- Floating Dual-Pill Top Bar -->
    <header class="lm-top">
      <a href="#top" class="lm-brand-pill" aria-label="Live Monitor 回到顶部">
        <img :src="withBase('/favicon.svg')" alt="" width="26" height="26" />
        <span>Live Monitor</span>
      </a>

      <div class="lm-top-right">
        <nav class="lm-pill-group" aria-label="文档导航">
          <a :href="withBase('/guide/')">指南</a>
          <a :href="withBase('/deploy/docker.html')">部署</a>
          <a :href="withBase('/notifications/')">通知</a>
          <a :href="withBase('/ecosystem/api.html')">API</a>
        </nav>

        <a
          :href="RELEASE.links.github"
          target="_blank"
          rel="noreferrer"
          class="lm-pill-btn lm-pill-icon"
          aria-label="GitHub 仓库"
          title="GitHub"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-1.96c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.68.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
          </svg>
        </a>

        <button
          type="button"
          class="lm-pill-btn lm-pill-icon"
          :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
          :title="isDark ? '切换到浅色模式' : '切换到深色模式'"
          @click="toggleTheme"
        >
          <svg v-if="isDark" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
          <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        </button>

        <button
          type="button"
          class="lm-pill-btn lm-pill-icon lm-mobile-btn"
          :aria-expanded="mobileMenuOpen"
          aria-label="展开菜单"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path v-if="!mobileMenuOpen" d="M4 7h16M4 12h16M4 17h16" />
            <path v-else d="M6 6l12 12M18 6l-12 12" />
          </svg>
        </button>
      </div>
    </header>

    <div v-if="mobileMenuOpen" class="lm-mobile-sheet">
      <a :href="withBase('/guide/')" @click="mobileMenuOpen = false">使用指南 <span>→</span></a>
      <a :href="withBase('/deploy/docker.html')" @click="mobileMenuOpen = false">部署与安装 <span>→</span></a>
      <a :href="withBase('/notifications/')" @click="mobileMenuOpen = false">通知渠道 <span>→</span></a>
      <a :href="withBase('/ecosystem/miniprogram.html')" @click="mobileMenuOpen = false">生态与 API <span>→</span></a>
      <a :href="withBase('/faq.html')" @click="mobileMenuOpen = false">常见问题 <span>→</span></a>
    </div>

    <!-- Floating Bottom Section Rail -->
    <nav class="lm-rail" :class="{ 'is-shown': railShown }" aria-label="章节快速跳转">
      <a
        v-for="item in railItems"
        :key="item.id"
        :href="`#${item.id}`"
        :class="{ 'is-current': activeSection === item.id }"
      >
        {{ item.label }}
      </a>
    </nav>

    <!-- 1. Hero -->
    <section id="top" class="lm-hero" data-lm-step="indigo">
      <div class="lm-hero-orb lm-hero-orb-a" aria-hidden="true"></div>
      <div class="lm-hero-orb lm-hero-orb-b" aria-hidden="true"></div>

      <div class="lm-wrap">
        <div class="lm-hero-content">
          <h1 class="lm-hero-title">
            多平台直播监控，<br />
            <em>自建在自己手里</em>
          </h1>

          <p class="lm-hero-lede">
            集中跟踪哔哩哔哩、虎牙、斗鱼与抖音主播的开播动态、甘特图与历史热力图，并通过八类渠道直推卡片通知。
          </p>

          <div class="lm-hero-actions">
            <a :href="withBase('/deploy/docker.html')" class="lm-cta lm-cta-primary">快速部署</a>
            <a :href="withBase('/guide/')" class="lm-cta lm-cta-tonal">阅读文档</a>
          </div>

          <p class="lm-hero-meta">
            <a href="#changelog">v{{ RELEASE.version }}</a>
            <span class="lm-dot-sep">·</span>
            <span>仅采集公开状态与元数据，不做拉流录播</span>
            <span class="lm-dot-sep">·</span>
            <a :href="RELEASE.links.github" target="_blank" rel="noreferrer">GitHub ↗</a>
          </p>
        </div>

        <!-- Clean Real Screenshot Showcase -->
        <div class="lm-showcase">
          <div class="lm-showcase-frame">
            <div
              class="lm-showcase-stage"
              role="button"
              tabindex="0"
              aria-label="放大查看 Live Monitor 真实界面截图"
              @click="lightboxOpen = true"
              @keydown.enter.prevent="lightboxOpen = true"
            >
              <img
                :src="previewSrc"
                :alt="`Live Monitor Web 看板与微信小程序${previewDark ? '深色' : '浅色'}界面实拍`"
                loading="eager"
              />
            </div>

            <div class="lm-showcase-controls">
              <span class="lm-showcase-caption">Web 概览看板与配套微信小程序实景 · 点击图片可放大</span>
              <div class="lm-tone-pills" role="group" aria-label="切换截图外观">
                <button
                  type="button"
                  :class="{ 'is-active': !previewDark }"
                  @click="previewOverride = 'light'"
                >
                  浅色外观
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': previewDark }"
                  @click="previewOverride = 'dark'"
                >
                  深色外观
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Curved Transition: Hero -> Full-Color Field -->
    <svg class="lm-edge-svg" viewBox="0 0 1440 72" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,48 C420,-8 1020,80 1440,20 L1440,72 L0,72 Z" fill="var(--lm-primary)" />
    </svg>

    <!-- 2. Full-Color Monitoring Field (emerald) -->
    <section id="monitor" class="lm-field" data-lm-step="emerald">
      <div class="lm-wrap">
        <div class="lm-field-head">
          <h2 class="lm-title">不误报，不漏场，<br />把开播节奏看清楚</h2>
          <p class="lm-sub">
            为日常追播与长期回顾打磨状态机、时间轴和防风控策略，所有数据落在本地 SQLite，敏感凭据使用 Fernet 加密保存。
          </p>
        </div>

        <div class="lm-metrics">
          <article class="lm-metric-card">
            <div class="lm-metric-fig">4</div>
            <div class="lm-metric-label">大平台统一解析</div>
            <p class="lm-metric-desc">
              覆盖哔哩哔哩、虎牙、斗鱼与抖音，粘贴链接或房号即可预览入库；抖音按平台串行节流并自动维护访客 Cookie。
            </p>
          </article>

          <article class="lm-metric-card">
            <div class="lm-metric-fig">1 / 2</div>
            <div class="lm-metric-label">开播下播防抖机制</div>
            <p class="lm-metric-desc">
              首次同步默认静默；开播确认 1 次立即推送，下播连续确认 2 次再闭合场次，接口抖动时保留上次确认状态。
            </p>
          </article>

          <article class="lm-metric-card">
            <div class="lm-metric-fig">1·3·7d</div>
            <div class="lm-metric-label">多密度甘特图与热力图</div>
            <p class="lm-metric-desc">
              概览甘特图支持 1 天、3 天、7 天密度切换并固定主播列；单主播页提供日历热力图、场次统计与列表回顾。
            </p>
          </article>
        </div>

        <div class="lm-track-strip">
          <div class="lm-track-copy">
            <h3>跨午夜场次，单轨 24 小时完整呈现</h3>
            <p>
              22:00 开播至次日 01:40 的跨夜直播不再被拆成两段割裂的记录：午夜前落于右端，次日凌晨自然续接在左端同一条轨道上。
            </p>
          </div>

          <div class="lm-track-viz" aria-hidden="true">
            <div class="lm-track-ticks">
              <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
            </div>
            <div class="lm-track-rail">
              <div class="lm-track-seg lm-track-seg-left">00:00–01:40</div>
              <div class="lm-track-seg lm-track-seg-right">22:00–24:00</div>
            </div>
            <div class="lm-track-legend">
              <span>单轨跨日映射（左端凌晨 + 右端午夜前）</span>
              <span>持续 3 小时 40 分</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Curved Transition: Full-Color Field -> Page -->
    <svg class="lm-edge-svg" viewBox="0 0 1440 72" preserveAspectRatio="none" aria-hidden="true" style="background: var(--lm-primary)">
      <path d="M0,20 C420,80 1020,-8 1440,48 L1440,72 L0,72 Z" fill="var(--lm-page)" />
    </svg>

    <!-- 3. Drifting Ecosystem Marquee -->
    <section class="lm-proto" aria-label="支持平台、部署形态与通知渠道">
      <div class="lm-wrap">
        <p class="lm-proto-label">接入平台、终端与通知生态</p>
      </div>
      <div class="lm-proto-stack">
        <div class="lm-proto-row">
          <template v-for="copy in 2" :key="`t-${copy}`">
            <span v-for="item in marqueeTop" :key="`t-${copy}-${item}`" class="lm-proto-item">{{ item }}</span>
          </template>
        </div>
        <div class="lm-proto-row is-rev">
          <template v-for="copy in 2" :key="`b-${copy}`">
            <span v-for="item in marqueeBottom" :key="`b-${copy}-${item}`" class="lm-proto-item">{{ item }}</span>
          </template>
        </div>
      </div>
    </section>

    <!-- 4. Authentic 8-Channel Notification Preview (cobalt) -->
    <section id="notify" class="lm-section" data-lm-step="cobalt">
      <div class="lm-wrap">
        <div class="lm-section-head">
          <h2 class="lm-title">八类通知渠道，<br />还原各端真实卡片样式</h2>
          <p class="lm-sub">
            下方展示严格对应后端实际发送结构：除通用 Webhook 外，七类渠道默认发送各自原生卡片或富媒体消息，并可随时按渠道切回纯文本。
          </p>
        </div>

        <ChannelShowcase />
      </div>
    </section>

    <!-- 5. Multi-Platform Deployment Accordion Split (amber) -->
    <section id="deploy" class="lm-section" data-lm-step="amber">
      <div class="lm-wrap">
        <div class="lm-section-head">
          <h2 class="lm-title">数分钟部署上线，<br />多端配置一行同步</h2>
          <p class="lm-sub">
            无论运行在 Linux 服务器、飞牛 fnOS 还是本地开发环境，都可搭配免构建微信小程序与浏览器 Cookie 扩展使用。
          </p>
        </div>

        <div class="lm-deploy-split">
          <div class="lm-views" role="tablist" aria-label="部署方式选择">
            <div
              v-for="opt in deployOptions"
              :key="opt.id"
              class="lm-view-item"
              :class="{ 'is-on': activeDeploy === opt.id }"
            >
              <button
                type="button"
                role="tab"
                class="lm-view-trigger"
                :aria-selected="activeDeploy === opt.id"
                @click="activeDeploy = opt.id"
              >
                <span>{{ opt.label }}</span>
                <span class="lm-view-badge">{{ opt.badge }}</span>
              </button>

              <div v-if="activeDeploy === opt.id" class="lm-view-body">
                <p>{{ opt.desc }}</p>
                <a :href="withBase(opt.docLink)" class="lm-view-link">
                  {{ opt.docText }} →
                </a>
              </div>
            </div>
          </div>

          <div class="lm-deploy-stage">
            <div class="lm-deploy-points">
              <span v-for="pt in currentDeploy.points" :key="pt">{{ pt }}</span>
            </div>

            <div class="lm-code-box">
              <div class="lm-code-head">
                <span>{{ currentDeploy.fileLabel }}</span>
                <button
                  type="button"
                  class="lm-copy-btn"
                  @click="copyCode(currentDeploy.code, currentDeploy.id)"
                >
                  {{ copiedKey === currentDeploy.id ? '已复制' : '复制' }}
                </button>
              </div>
              <pre><code>{{ currentDeploy.code }}</code></pre>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 6. Editorial Changelog (indigo) -->
    <section id="changelog" class="lm-section" data-lm-step="indigo">
      <div class="lm-wrap">
        <div class="lm-section-head">
          <h2 class="lm-title">更新日志</h2>
          <p class="lm-sub">同步自仓库正式版本标签，每一项变更都可追溯。</p>
        </div>

        <div class="lm-log-list">
          <article v-for="entry in visibleChangelog" :key="entry.version" class="lm-log-row">
            <div class="lm-log-ver">
              <a
                :href="`${RELEASE.links.github}/releases/tag/${entry.tag}`"
                target="_blank"
                rel="noreferrer"
              >
                {{ entry.tag }}
              </a>
              <time :datetime="entry.date">{{ entry.date }}</time>
            </div>

            <div class="lm-log-detail">
              <p class="lm-log-summary">{{ entry.summary }}</p>
              <ul class="lm-log-points">
                <li v-for="line in entry.highlights" :key="line">{{ line }}</li>
              </ul>
            </div>
          </article>
        </div>

        <div class="lm-log-more">
          <button
            type="button"
            class="lm-cta lm-cta-tonal"
            style="height: 44px; padding: 0 22px; font-size: 14px"
            @click="showAllLog = !showAllLog"
          >
            {{ showAllLog ? '收起早期版本' : `展开全部 ${CHANGELOG.length} 个版本` }}
          </button>
          <a
            :href="RELEASE.links.tags"
            target="_blank"
            rel="noreferrer"
            class="lm-view-link"
          >
            在 GitHub 查看全部 Tags ↗
          </a>
        </div>
      </div>
    </section>

    <!-- 7. Minimal Footer -->
    <footer class="lm-footer">
      <div class="lm-wrap">
        <div class="lm-footer-bar">
          <div class="lm-footer-id">
            <img :src="withBase('/favicon.svg')" alt="" width="24" height="24" />
            <strong>Live Monitor</strong>
            <span>v{{ RELEASE.version }}</span>
          </div>

          <div class="lm-footer-links">
            <a :href="withBase('/guide/')">文档</a>
            <a :href="withBase('/deploy/docker.html')">Docker</a>
            <a :href="withBase('/deploy/fnos.html')">fnOS</a>
            <a :href="withBase('/notifications/')">通知</a>
            <a :href="withBase('/faq.html')">FAQ</a>
            <a :href="RELEASE.links.github" target="_blank" rel="noreferrer">GitHub ↗</a>
            <a :href="RELEASE.links.fnDepot" target="_blank" rel="noreferrer">FnDepot ↗</a>
            <a :href="RELEASE.links.home" target="_blank" rel="noreferrer">← app.shenb.net</a>
          </div>
        </div>
      </div>
    </footer>

    <!-- Lightbox -->
    <div
      v-if="lightboxOpen"
      class="lm-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="放大查看 Live Monitor 界面预览"
      @click.self="lightboxOpen = false"
    >
      <div class="lm-lightbox-inner">
        <div class="lm-lightbox-bar">
          <span>Live Monitor {{ previewDark ? '深色外观' : '浅色外观' }}</span>
          <div style="display: flex; gap: 8px">
            <button
              type="button"
              class="lm-copy-btn"
              @click="previewOverride = previewDark ? 'light' : 'dark'"
            >
              切换{{ previewDark ? '浅色' : '深色' }}
            </button>
            <button type="button" class="lm-copy-btn" @click="lightboxOpen = false">
              关闭
            </button>
          </div>
        </div>
        <img :src="previewSrc" alt="Live Monitor 高清界面截图" class="lm-lightbox-img" />
      </div>
    </div>
  </div>
</template>
