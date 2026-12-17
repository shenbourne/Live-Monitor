<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { api, messageFrom } from './api/client'
import type { AuthState } from './types'
import LoginView from './views/LoginView.vue'

const auth = ref<AuthState>()
const error = ref('')
const pages = [
  { path: '/', label: '直播看板' },
  { path: '/channels', label: '通知渠道' },
  { path: '/sessions', label: '开播记录' },
  { path: '/settings', label: '系统设置' },
]

async function refreshAuth() {
  try {
    auth.value = await api<AuthState>('/auth/me')
    error.value = ''
  } catch (failure) {
    error.value = messageFrom(failure)
  }
}

async function logout() {
  try {
    await api('/auth/logout', 'POST')
    await refreshAuth()
  } catch (failure) {
    error.value = messageFrom(failure)
  }
}

onMounted(() => {
  window.addEventListener('live-monitor:auth-required', refreshAuth)
  void refreshAuth()
})
onUnmounted(() => window.removeEventListener('live-monitor:auth-required', refreshAuth))
</script>

<template>
  <header class="topbar">
    <div class="shell header-inner">
      <RouterLink class="brand" to="/"><span aria-hidden="true" class="brand-mark"></span>直播监控</RouterLink>
      <nav v-if="auth?.authenticated" aria-label="主导航">
        <RouterLink v-for="page in pages" :key="page.path" :to="page.path">{{ page.label }}</RouterLink>
      </nav>
      <button v-if="auth?.password_enabled && auth.authenticated" class="quiet sign-out" @click="logout">退出登录</button>
    </div>
  </header>
  <main class="shell">
    <p v-if="error" class="message error" role="alert">{{ error }} <button class="quiet" @click="refreshAuth">重试</button></p>
    <RouterView v-if="auth?.authenticated" @auth-changed="refreshAuth" />
    <LoginView v-else-if="auth" @success="refreshAuth" />
    <p v-else-if="!error" class="empty" role="status">正在连接监控服务…</p>
  </main>
</template>
