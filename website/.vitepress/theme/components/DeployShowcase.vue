<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { RELEASE } from '../../data/release'
import MiniProgramQrCard from './MiniProgramQrCard.vue'

type DeployId = 'docker' | 'fnos' | 'clients' | 'source'

const SCROLL_SEQUENCE: DeployId[] = ['docker', 'fnos', 'clients']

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
    badge: '官方应用商店已上架',
    desc: `已在飞牛 fnOS 官方应用商店上架，打开 fnOS 应用中心搜索「直播监控」即可直接安装。包名固定 ${RELEASE.fnos.appName}，复用内置 ${RELEASE.fnos.networkMode} 网络，桌面以 iframe 独立窗口打开。`,
    points: [
      '官方应用商店一键安装',
      `宿主机 ${RELEASE.fnos.hostPort} → 容器 ${RELEASE.fnos.containerPort}`,
      `保留卷 ${RELEASE.fnos.volumeName}`,
    ],
    fileLabel: 'fnOS 安装与访问',
    code: `# 1. 打开飞牛 fnOS「应用中心」，搜索「直播监控」直接点击安装
# 2. 安装向导按需填写可选访问密码，完成后在桌面点击图标即可打开
http://<你的fnOS地址>:${RELEASE.fnos.hostPort}

# 如需完全离线安装，可提前导入当前锁定多架构镜像：
docker pull ${RELEASE.dockerPinnedImage}`,
    docLink: '/deploy/fnos.html',
    docText: '查看飞牛 fnOS 部署与离线说明',
  },
  {
    id: 'clients',
    label: '微信小程序与浏览器扩展',
    badge: '正式版已上线',
    desc: '微信扫码或搜一搜「Live 追播看板」即可直接使用正式版小程序，也可免构建自行部署；Chrome / Edge MV3 扩展一键同步四平台 Cookie，通过单行 lmcfg:// 紧凑串在多端无损互通连接配置。',
    points: ['微信扫码即用「Live 追播看板」', '扩展一键同步四平台 Cookie', '支持 lmcfg:// 与 JSON 粘贴'],
    fileLabel: 'lmcfg:// 多端同步',
    code: `# 1. 微信扫码或搜一搜「Live 追播看板」打开小程序（也可导入 miniprogram/ 自建）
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

const trackRef = ref<HTMLElement | null>(null)
const activeDeploy = ref<DeployId>('docker')
const direction = ref<1 | -1>(1)
const stepProgress = ref(0)
const entryProgress = ref(1)
const copiedKey = ref('')

let lastScrollStep = 0
let rafId = 0

function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return 1 - Math.pow(1 - c, 3)
}

function deployOrder(id: DeployId): number {
  return deployOptions.findIndex((o) => o.id === id)
}

const headEntryStyle = computed(() => {
  const t = entryProgress.value
  return {
    opacity: `${0.18 + t * 0.82}`,
    transform: `translate3d(0, ${((1 - t) * 24).toFixed(1)}px, 0)`,
  }
})

const splitEntryStyle = computed(() => {
  const t = entryProgress.value
  return {
    opacity: `${0.15 + t * 0.85}`,
    transform: `translate3d(0, ${((1 - t) * 34).toFixed(1)}px, 0) scale(${(0.96 + t * 0.04).toFixed(4)})`,
  }
})

const swapTransitionName = computed(() => (direction.value >= 0 ? 'dp-swap-down' : 'dp-swap-up'))

function scrollOrderOf(id: DeployId): number {
  return SCROLL_SEQUENCE.indexOf(id)
}

const currentDeploy = computed(
  () => deployOptions.find((item) => item.id === activeDeploy.value) ?? deployOptions[0]
)

function syncFromScroll() {
  rafId = 0
  const el = trackRef.value
  if (!el || window.innerWidth <= 980) {
    entryProgress.value = 1
    return
  }
  const rect = el.getBoundingClientRect()
  const vh = Math.max(1, window.innerHeight)

  const enterRaw = (vh * 0.88 - rect.top) / (vh * 0.7)
  entryProgress.value = easeOutCubic(enterRaw)

  const scrollable = Math.max(1, el.offsetHeight - vh)
  const raw = Math.min(1, Math.max(0, -rect.top / scrollable))
  const scaled = raw * SCROLL_SEQUENCE.length
  const idx = Math.min(SCROLL_SEQUENCE.length - 1, Math.floor(scaled))
  stepProgress.value = idx === SCROLL_SEQUENCE.length - 1 ? Math.min(1, scaled - idx) : scaled - idx

  if (idx !== lastScrollStep) {
    direction.value = idx > lastScrollStep ? 1 : -1
    lastScrollStep = idx
    activeDeploy.value = SCROLL_SEQUENCE[idx]
  }
}

function onScroll() {
  if (!rafId) {
    rafId = window.requestAnimationFrame(syncFromScroll)
  }
}

function selectDeploy(id: DeployId) {
  if (id !== activeDeploy.value) {
    direction.value = deployOrder(id) >= deployOrder(activeDeploy.value) ? 1 : -1
  }
  activeDeploy.value = id
  const seqIdx = scrollOrderOf(id)
  if (seqIdx === -1) return
  lastScrollStep = seqIdx
  stepProgress.value = 0.5
  const el = trackRef.value
  if (!el || window.innerWidth <= 980) return
  const top = el.getBoundingClientRect().top + window.scrollY
  const scrollable = Math.max(1, el.offsetHeight - window.innerHeight)
  const targetRatio = (seqIdx + 0.35) / SCROLL_SEQUENCE.length
  window.scrollTo({
    top: top + scrollable * Math.min(0.98, targetRatio),
    behavior: 'smooth',
  })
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
  <div ref="trackRef" class="dp-track">
    <div class="dp-pin">
      <div class="lm-wrap dp-layout">
        <div class="dp-head" :style="headEntryStyle">
          <h2 class="lm-title">数分钟部署上线，<br />多端配置一行同步</h2>
          <p class="lm-sub">
            向下滚动依次查看 Docker Compose、飞牛 fnOS 官方商店与微信小程序 / 扩展部署方式，源码构建可随时点击展开。
          </p>
        </div>

        <div class="lm-deploy-split" :style="splitEntryStyle">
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
                @click="selectDeploy(opt.id)"
              >
                <span class="dp-trigger-left">
                  <span v-if="scrollOrderOf(opt.id) !== -1" class="dp-order">
                    0{{ scrollOrderOf(opt.id) + 1 }}
                  </span>
                  <span>{{ opt.label }}</span>
                </span>
                <span class="lm-view-badge">{{ opt.badge }}</span>
              </button>

              <div class="dp-collapse" :aria-hidden="activeDeploy !== opt.id">
                <div class="dp-collapse-inner">
                  <div class="lm-view-body">
                    <p>{{ opt.desc }}</p>
                    <a :href="withBase(opt.docLink)" class="lm-view-link">
                      {{ opt.docText }} →
                    </a>
                    <span
                      v-if="scrollOrderOf(opt.id) !== -1"
                      class="dp-progress"
                      aria-hidden="true"
                    >
                      <i :style="{ transform: `scaleX(${Math.max(0.14, stepProgress)})` }"></i>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="lm-deploy-stage dp-stage">
            <Transition :name="swapTransitionName" mode="out-in">
              <div :key="currentDeploy.id" class="dp-stage-inner">
                <div class="lm-deploy-points">
                  <span v-for="pt in currentDeploy.points" :key="pt">{{ pt }}</span>
                </div>

                <MiniProgramQrCard v-if="currentDeploy.id === 'clients'" compact />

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
            </Transition>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dp-track {
  position: relative;
  height: 280vh;
}

.dp-pin {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  align-items: flex-start;
  padding: clamp(78px, 10vh, 114px) 0 40px;
}

.dp-layout {
  display: grid;
  gap: clamp(20px, 2.8vh, 32px);
}

.dp-head {
  max-width: 720px;
  will-change: transform, opacity;
}

.lm-deploy-split {
  will-change: transform, opacity;
}

/* Smooth CSS Grid accordion fold/unfold */
.dp-collapse {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transform: translateY(-4px);
  transition:
    grid-template-rows 0.38s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.26s ease,
    transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}

.lm-view-item.is-on .dp-collapse {
  grid-template-rows: 1fr;
  opacity: 1;
  transform: translateY(0);
}

.dp-collapse-inner {
  overflow: hidden;
}

.dp-trigger-left {
  display: inline-flex;
  align-items: baseline;
  gap: 10px;
}

.dp-order {
  font-family: var(--lm-mono);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--lm-ink-sub);
  opacity: 0.72;
}

.lm-view-item.is-on .dp-order {
  color: var(--lm-primary);
  opacity: 1;
}

.dp-progress {
  display: block;
  height: 3px;
  border-radius: 999px;
  background: var(--lm-block);
  overflow: hidden;
  margin-top: 2px;
}

.dp-progress i {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--lm-primary);
  transform-origin: left center;
  transition: transform 0.12s linear;
}

.dp-stage {
  position: static;
  min-height: 468px;
  align-content: start;
}

.dp-stage-inner {
  display: grid;
  gap: 16px;
}

.dp-swap-down-enter-active,
.dp-swap-down-leave-active,
.dp-swap-up-enter-active,
.dp-swap-up-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}

.dp-swap-down-enter-from {
  opacity: 0;
  transform: translate3d(0, 18px, 0) scale(0.985);
}

.dp-swap-down-leave-to {
  opacity: 0;
  transform: translate3d(0, -14px, 0) scale(0.985);
}

.dp-swap-up-enter-from {
  opacity: 0;
  transform: translate3d(0, -18px, 0) scale(0.985);
}

.dp-swap-up-leave-to {
  opacity: 0;
  transform: translate3d(0, 14px, 0) scale(0.985);
}

@media (max-width: 980px) {
  .dp-track {
    height: auto;
  }

  .dp-pin {
    position: static;
    height: auto;
    padding: 0;
  }

  .dp-stage {
    min-height: 0;
  }

  .dp-progress {
    display: none;
  }
}
</style>
