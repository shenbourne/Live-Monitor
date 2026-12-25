<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { api, messageFrom } from './api/client'
import type { AuthState, Streamer, Summary } from './types'
import { cycleTheme, initTheme, requestRefreshAll, workbench } from './stores/workbench'
import { DOCS_FAQ, DOCS_HOME } from './utils/docs'
import VsIcon, { type IconName } from './components/VsIcon.vue'
import LoginView from './views/LoginView.vue'

const auth = ref<AuthState>()
const error = ref('')

const navItems = [
  { path: '/overview', label: '概览' },
  { path: '/rooms', label: '直播间' },
  { path: '/channels', label: '通知' },
  { path: '/settings', label: '设置' },
]

const themeIcon = computed<IconName>(() => {
  if (workbench.themePref === 'light') return 'sun'
  if (workbench.themePref === 'dark') return 'moon'
  return 'monitor'
})

const themeTitle = computed(() => {
  if (workbench.themePref === 'light') return '外观：浅色（点击切换至深色）'
  if (workbench.themePref === 'dark') return '外观：深色（点击切换至跟随系统）'
  return `外观：跟随系统（当前${workbench.theme === 'dark' ? '深色' : '浅色'}，点击切换至浅色）`
})

const hasAlerts = computed(() => (workbench.summary?.alerts ?? 0) > 0)

async function syncHeaderSummary() {
  if (!auth.value?.authenticated) return
  try {
    const [rows, stats] = await Promise.all([
      api<Streamer[]>('/streamers'),
      api<Summary>('/status/summary'),
    ])
    workbench.streamers = rows
    workbench.summary = stats
    workbench.lastSyncedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  } catch {
    // views display errors directly
  }
}

async function refreshAuth() {
  try {
    auth.value = await api<AuthState>('/auth/me')
    error.value = ''
    if (auth.value.authenticated && !workbench.summary) {
      void syncHeaderSummary()
    }
  } catch (failure) {
    error.value = messageFrom(failure)
  }
}

async function logout() {
  try {
    await api('/auth/logout', 'POST')
    workbench.summary = undefined
    workbench.streamers = []
    await refreshAuth()
  } catch (failure) {
    error.value = messageFrom(failure)
  }
}

onMounted(() => {
  initTheme()
  window.addEventListener('live-monitor:auth-required', refreshAuth)
  void refreshAuth()
})

onUnmounted(() => {
  window.removeEventListener('live-monitor:auth-required', refreshAuth)
})
</script>

<template>
  <div class="app-shell">
    <header class="app-topbar">
      <div class="topbar-inner">
        <div class="brand-cluster">
          <RouterLink class="brand-link" to="/rooms">
            <img class="brand-mark" src="/favicon.svg" alt="" aria-hidden="true">
            <span class="brand-copy">
              <strong>直播监控</strong>
              <small>B站 · 抖音 · 斗鱼 · 虎牙</small>
            </span>
          </RouterLink>

          <nav v-if="auth?.authenticated" class="top-nav" aria-label="主导航">
            <RouterLink
              v-for="item in navItems"
              :key="item.path"
              :to="item.path"
              class="nav-pill"
            >
              <span>{{ item.label }}</span>
              <span
                v-if="item.path === '/rooms' && workbench.summary && workbench.summary.live > 0"
                class="nav-live-badge"
              >{{ workbench.summary.live }}</span>
            </RouterLink>
          </nav>
        </div>

        <div class="top-actions">
          <button
            v-if="auth?.authenticated"
            type="button"
            class="health-pill"
            :class="{ warn: hasAlerts }"
            :title="workbench.lastSyncedAt ? `最近同步 ${workbench.lastSyncedAt}，点击立即全量检测` : '点击立即全量检测'"
            @click="requestRefreshAll"
          >
            <span class="status-pulse" :class="hasAlerts ? 'warn' : 'live'" />
            <span>{{ hasAlerts ? `监控异常 (${workbench.summary?.alerts})` : '监控运行中' }}</span>
          </button>

          <a
            :href="DOCS_HOME"
            target="_blank"
            rel="noopener noreferrer"
            class="top-icon-btn"
            title="Live Monitor 官网与使用文档"
            aria-label="官网与使用文档"
          >
            <VsIcon name="book" :size="16" />
          </a>

          <button
            type="button"
            class="top-icon-btn"
            :title="themeTitle"
            :aria-label="themeTitle"
            @click="cycleTheme"
          >
            <VsIcon :name="themeIcon" :size="16" />
          </button>

          <button
            v-if="auth?.password_enabled && auth.authenticated"
            type="button"
            class="top-icon-btn"
            title="退出登录"
            aria-label="退出登录"
            @click="logout"
          >
            <VsIcon name="sign-out" :size="16" />
          </button>
        </div>
      </div>
    </header>

    <main class="app-main">
      <div class="app-container">
        <div v-if="error" class="banner error" style="margin-bottom: 16px" role="alert">
          <span class="banner-body"><VsIcon name="error" :size="15" />{{ error }}</span>
          <div class="row-inline">
            <a :href="DOCS_FAQ" target="_blank" rel="noopener noreferrer" class="doc-link">
              <span>排查文档</span>
              <VsIcon name="external" :size="12" />
            </a>
            <button type="button" class="btn sm" @click="refreshAuth">重试</button>
          </div>
        </div>
        <RouterView v-if="auth?.authenticated" @auth-changed="refreshAuth" />
        <LoginView v-else-if="auth" @success="refreshAuth" />
        <div v-else-if="!error" class="empty-state" role="status">
          <VsIcon name="refresh" :size="22" />
          <p>正在连接监控服务…</p>
        </div>
      </div>
    </main>
  </div>
</template>
