<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { CHANGELOG, RELEASE } from '../../data/release'
import InterfaceShowcase from './InterfaceShowcase.vue'
import ChannelShowcase from './ChannelShowcase.vue'
import DeployShowcase from './DeployShowcase.vue'

type AccentStep = 'indigo' | 'emerald' | 'cobalt' | 'amber'
type SectionId = 'top' | 'preview' | 'monitor' | 'notify' | 'deploy' | 'changelog'

const { isDark } = useData()

const accentStep = ref<AccentStep>('indigo')
const activeSection = ref<SectionId>('top')
const passedHero = ref(false)
const mobileMenuOpen = ref(false)
const previewOverride = ref<'auto' | 'light' | 'dark'>('auto')
const lightboxOpen = ref(false)
const showAllLog = ref(false)
const heroMonitoring = ref(true)

const topNavLinks = [
  { label: '指南', link: '/guide/' },
  { label: '部署', link: '/deploy/docker.html' },
  { label: '通知渠道', link: '/notifications/' },
  { label: '生态与API', link: '/ecosystem/miniprogram.html' },
  { label: '常见问题', link: '/faq.html' },
]

const sidebarGroups = [
  {
    title: '使用指南',
    items: [
      { label: '项目简介', link: '/guide/' },
      { label: '看板、甘特图与防风控', link: '/guide/usage.html' },
      { label: '数据备份与配置迁移', link: '/guide/backup.html' },
    ],
  },
  {
    title: '部署与构建',
    items: [
      { label: 'Docker Compose 部署', link: '/deploy/docker.html' },
      { label: '飞牛 fnOS 部署', link: '/deploy/fnos.html' },
      { label: '源码构建与打包', link: '/deploy/source.html' },
    ],
  },
  {
    title: '通知渠道',
    items: [
      { label: '通知能力总览与封面缓存', link: '/notifications/' },
      { label: '企业微信应用消息', link: '/notifications/wecom-app.html' },
      { label: '其他七类通知渠道配置', link: '/notifications/channels.html' },
    ],
  },
  {
    title: '生态与接口',
    items: [
      { label: '微信小程序', link: '/ecosystem/miniprogram.html' },
      { label: 'Chrome / Edge Cookie 扩展', link: '/ecosystem/extension.html' },
      { label: '只读 REST API', link: '/ecosystem/api.html' },
    ],
  },
  {
    title: '故障排查',
    items: [{ label: '常见问题 FAQ', link: '/faq.html' }],
  },
]

const wordChars = 'LiveMonitor'.split('')

function buildScallopPath(lobes: number, baseR: number, amp: number, steps = 160): string {
  const pts: string[] = []
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2
    const r = baseR + amp * Math.cos(lobes * theta)
    const x = 500 + r * Math.cos(theta)
    const y = 500 + r * Math.sin(theta)
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
  }
  return `${pts.join(' ')} Z`
}

const outerPetalPath = buildScallopPath(12, 438, 30)
const innerPetalPath = buildScallopPath(8, 396, 30)
const cloudLeftPath = buildScallopPath(4, 385, 62)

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
  { id: 'preview', label: '实景界面' },
  { id: 'monitor', label: '三视图' },
  { id: 'notify', label: '通知渠道' },
  { id: 'deploy', label: '部署方式' },
  { id: 'changelog', label: '更新日志' },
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

function toggleTheme() {
  isDark.value = !isDark.value
  previewOverride.value = 'auto'
}

let observer: IntersectionObserver | null = null
let revealObserver: IntersectionObserver | null = null

function onScroll() {
  const threshold = Math.max(360, window.innerHeight * 0.58)
  passedHero.value = window.scrollY > threshold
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
        const visible = entries.filter((entry) => entry.isIntersecting)
        if (!visible.length) return
        const el = visible[visible.length - 1].target as HTMLElement
        const step = el.dataset.lmStep as AccentStep | undefined
        const sec = el.id as SectionId | undefined
        if (step) accentStep.value = step
        if (sec) activeSection.value = sec
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: 0 }
    )
    sections.forEach((el) => observer?.observe(el))
  }

  const revealEls = document.querySelectorAll<HTMLElement>('[data-lm-reveal]')
  if (revealEls.length && 'IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in')
          }
        })
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.08 }
    )
    revealEls.forEach((el) => revealObserver?.observe(el))
  } else {
    revealEls.forEach((el) => el.classList.add('is-in'))
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKeydown)
  observer?.disconnect()
  revealObserver?.disconnect()
})
</script>

<template>
  <div class="lm-landing" :data-accent-step="accentStep">
    <!-- Floating Top Bar: Brand + 5 Nav Links + GitHub + Dark Mode -->
    <header class="lm-top">
      <a href="#top" class="lm-brand-pill" aria-label="Live Monitor 回到顶部">
        <img :src="withBase('/favicon.svg')" alt="" width="24" height="24" />
        <span>Live Monitor</span>
      </a>

      <div class="lm-top-right">
        <nav class="lm-pill-group" aria-label="主导航">
          <a v-for="nav in topNavLinks" :key="nav.link" :href="withBase(nav.link)">
            {{ nav.label }}
          </a>
        </nav>

        <a
          :href="RELEASE.links.github"
          target="_blank"
          rel="noreferrer"
          class="lm-pill-btn lm-pill-icon"
          aria-label="GitHub 仓库"
          title="GitHub"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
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
          class="lm-pill-btn lm-pill-icon lm-mobile-btn"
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
    </header>

    <div v-if="mobileMenuOpen" class="lm-mobile-sheet">
      <a
        v-for="nav in topNavLinks"
        :key="nav.link"
        :href="withBase(nav.link)"
        @click="mobileMenuOpen = false"
      >
        {{ nav.label }} <span>→</span>
      </a>
    </div>

    <!-- Animated Floating Left Docs Directory (matches docs sidebar, hidden on Hero) -->
    <aside class="lm-side-dir" :class="{ 'is-shown': passedHero }" aria-label="文档目录">
      <template v-for="(group, gIdx) in sidebarGroups" :key="group.title">
        <div v-if="gIdx > 0" class="lm-dir-divider"></div>
        <div class="lm-dir-group">
          <div class="lm-dir-heading">{{ group.title }}</div>
          <a
            v-for="item in group.items"
            :key="item.link"
            :href="withBase(item.link)"
            class="lm-dir-link"
          >
            {{ item.label }}
          </a>
        </div>
      </template>
    </aside>

    <!-- Floating Bottom Section Rail (compact fallback on narrower screens) -->
    <nav class="lm-rail" :class="{ 'is-shown': passedHero }" aria-label="章节快速跳转">
      <a
        v-for="item in railItems"
        :key="item.id"
        :href="`#${item.id}`"
        :class="{ 'is-current': activeSection === item.id }"
      >
        {{ item.label }}
      </a>
    </nav>

    <!-- 1. Full-Bleed Edge-to-Edge Hero (ZERO sidebar, ZERO side margins) -->
    <section id="top" class="lm-hero" data-lm-step="indigo">
      <div class="lm-hero-canvas">
        <!-- Soft organic backdrop shape on the left -->
        <svg class="lm-hero-cloud" viewBox="0 0 1000 1000" aria-hidden="true">
          <path :d="cloudLeftPath" />
        </svg>

        <!-- Upper row: left editorial copy + right interactive sculptural emblem -->
        <div class="lm-hero-upper">
          <div class="lm-hero-copy">
            <p class="lm-hero-lede">
              多平台自建直播看板。<br />
              实时追踪四平台开播动态，<wbr />八类渠道直推卡片通知。
            </p>

            <div class="lm-hero-cta-row">
              <a href="#deploy" class="lm-hero-cta">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 4.5v13m0 0-5.4-5.4m5.4 5.4 5.4-5.4" />
                </svg>
                <span>快速部署</span>
              </a>
              <div class="lm-hero-submeta">
                <div>v{{ RELEASE.version }} · 飞牛官方商店已上架</div>
                <div>开源，仅采集公开状态</div>
              </div>
            </div>

            <a href="#preview" class="lm-scroll-hint">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M8 2.5v11m0 0-4-4m4 4 4-4" />
              </svg>
              <span>往下看实景界面、三视图、通知样式和部署</span>
            </a>
          </div>

          <!-- Right interactive scalloped emblem (FlClash-inspired, Live Monitor identity) -->
          <div class="lm-hero-emblem" :class="{ 'is-paused': !heroMonitoring }">
            <svg class="lm-emblem-halo" viewBox="0 0 1000 1000" aria-hidden="true">
              <path :d="outerPetalPath" />
            </svg>

            <span class="lm-emblem-chip" :class="{ 'is-live': heroMonitoring }">
              <i></i>
              <span>{{ heroMonitoring ? '监控中' : '已暂停' }}</span>
            </span>

            <button
              type="button"
              class="lm-emblem-btn"
              :aria-pressed="heroMonitoring"
              :aria-label="heroMonitoring ? '当前监控中，点击切换暂停演示' : '当前已暂停，点击恢复监控演示'"
              @click="heroMonitoring = !heroMonitoring"
            >
              <svg class="lm-emblem-shape" viewBox="0 0 1000 1000" aria-hidden="true">
                <path :d="innerPetalPath" />
              </svg>
              <svg v-if="heroMonitoring" class="lm-emblem-glyph" viewBox="0 0 120 120" fill="none" aria-hidden="true">
                <path
                  d="M27 37.5C27 31.8 33.2 28.3 38.1 31.2L74.5 52.7C79.3 55.5 79.3 62.5 74.5 65.3L38.1 86.8C33.2 89.7 27 86.2 27 80.5V37.5Z"
                  fill="currentColor"
                />
                <path d="M84 44 A 24 24 0 0 1 84 74" stroke="currentColor" stroke-width="8.5" stroke-linecap="round" />
                <path d="M99 35 A 40 40 0 0 1 99 83" stroke="currentColor" stroke-opacity="0.78" stroke-width="8.5" stroke-linecap="round" />
              </svg>
              <svg v-else class="lm-emblem-glyph" viewBox="0 0 120 120" fill="none" aria-hidden="true">
                <rect x="37" y="30" width="14" height="60" rx="7" fill="currentColor" />
                <rect x="69" y="30" width="14" height="60" rx="7" fill="currentColor" />
              </svg>
            </button>
          </div>
        </div>

        <!-- Bottom edge-to-edge monumental wordmark -->
        <h1 class="lm-word" aria-label="LiveMonitor">
          <span v-for="(ch, idx) in wordChars" :key="idx" aria-hidden="true">{{ ch }}</span>
        </h1>
      </div>
    </section>

    <!-- Main Page Body (framed with breathing margins & left directory below Hero) -->
    <div class="lm-main-body" :class="{ 'is-revealed': passedHero }">
      <!-- Real Screenshot Showcase -->
      <section id="preview" class="lm-preview-band lm-reveal" data-lm-step="indigo" data-lm-reveal>
        <div class="lm-wrap lm-showcase">
          <div class="lm-showcase-frame">
            <div
              class="lm-showcase-stage"
              role="button"
              tabindex="0"
              aria-label="放大查看 Live Monitor 真实界面截图"
              @click="lightboxOpen = true"
              @keydown.enter.prevent="lightboxOpen = true"
            >
              <Transition name="lm-img-fade" mode="out-in">
                <img
                  :key="previewSrc"
                  :src="previewSrc"
                  :alt="`Live Monitor Web 看板与微信小程序${previewDark ? '深色' : '浅色'}界面实拍`"
                  loading="eager"
                />
              </Transition>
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
      </section>

    <!-- Curved Transition: Hero -> Full-Color Field -->
    <svg class="lm-edge-svg" viewBox="0 0 1440 72" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,48 C420,-8 1020,80 1440,20 L1440,72 L0,72 Z" fill="var(--lm-primary)" />
    </svg>

    <!-- 2. Full-Color Scroll-Pinned Interface Showcase (emerald) -->
    <section id="monitor" class="lm-field lm-field-scrolly" data-lm-step="emerald">
      <InterfaceShowcase />
    </section>

    <!-- Curved Transition: Full-Color Field -> Page -->
    <svg class="lm-edge-svg" viewBox="0 0 1440 72" preserveAspectRatio="none" aria-hidden="true" style="background: var(--lm-primary)">
      <path d="M0,20 C420,80 1020,-8 1440,48 L1440,72 L0,72 Z" fill="var(--lm-page)" />
    </svg>

    <!-- 3. Drifting Ecosystem Marquee -->
    <section class="lm-proto lm-reveal" data-lm-reveal aria-label="支持平台、部署形态与通知渠道">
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

    <!-- 4. Authentic 8-Channel Notification Preview (cobalt, scroll-pinned) -->
    <section id="notify" class="lm-section lm-section-scrolly" data-lm-step="cobalt">
      <ChannelShowcase />
    </section>

    <!-- 5. Multi-Platform Deployment Scroll-Pinned Showcase (amber) -->
    <section id="deploy" class="lm-section lm-section-scrolly" data-lm-step="amber">
      <DeployShowcase />
    </section>

    <!-- 6. Editorial Changelog (indigo) -->
    <section id="changelog" class="lm-section lm-reveal" data-lm-step="indigo" data-lm-reveal>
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
            <a :href="RELEASE.links.dockerHub" target="_blank" rel="noreferrer">Docker Hub ↗</a>
            <a :href="RELEASE.links.home" target="_blank" rel="noreferrer">← app.shenb.net</a>
          </div>
        </div>
      </div>
    </footer>
    </div>

    <!-- Lightbox -->
    <Transition name="lm-modal">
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
          <Transition name="lm-img-fade" mode="out-in">
            <img :key="previewSrc" :src="previewSrc" alt="Live Monitor 高清界面截图" class="lm-lightbox-img" />
          </Transition>
        </div>
      </div>
    </Transition>
  </div>
</template>
