<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { platforms, type Platform, type PlatformSettings, type Settings } from '../types'
import PlatformBadge from '../components/PlatformBadge.vue'

const emit = defineEmits<{ 'auth-changed': [] }>()
const settings = ref<Settings>()
const platformInputs = ref<Partial<Record<Platform, PlatformSettings>>>({})
const password = ref('')
const token = ref('')
const includeSecrets = ref(false)
const fileInput = ref<HTMLInputElement>()
const busy = ref(false)
const error = ref('')
const feedback = ref('')

async function load() {
  try {
    const data = await api<Settings>('/settings')
    settings.value = data
    platformInputs.value = Object.fromEntries(
      Object.entries(data.platforms).map(([key, value]) => [key, { ...value, cookie: '' }]),
    )
  } catch (failure) {
    error.value = messageFrom(failure)
  }
}

async function run(action: () => Promise<void>) {
  busy.value = true
  error.value = ''
  feedback.value = ''
  try {
    await action()
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    busy.value = false
  }
}

async function saveMonitor() {
  if (!settings.value) return
  const { online_confirmations, offline_confirmations, startup_silent_first_poll,
    notify_on_initial_live, notify_title_changed } = settings.value
  await run(async () => {
    await api('/settings', 'PUT', { online_confirmations, offline_confirmations, startup_silent_first_poll,
      notify_on_initial_live, notify_title_changed, platforms: platformInputs.value })
    await load()
    feedback.value = '监控设置已保存'
  })
}

async function savePassword(disable = false) {
  if (disable && !window.confirm('关闭访问密码保护？')) return
  await run(async () => {
    await api('/settings', 'PUT', { access_password: disable ? '' : password.value })
    password.value = ''
    emit('auth-changed')
    feedback.value = disable ? '已关闭访问密码' : '访问密码已更新，请重新登录'
    if (disable) await load()
  })
}

async function rotate() {
  if (settings.value?.api_token_configured && !window.confirm('重置只读 API Token？旧 Token 将立即失效。')) return
  await run(async () => {
    token.value = (await api<{ token: string }>('/settings/api-token/rotate', 'POST')).token
    await load()
  })
}

async function revoke() {
  if (!window.confirm('撤销设备使用的只读 API Token？')) return
  await run(async () => {
    await api('/settings/api-token', 'DELETE')
    token.value = ''
    await load()
    feedback.value = '已撤销 API Token'
  })
}

async function exportConfig() {
  await run(async () => {
    const result = await api<unknown>(`/config/export?include_secrets=${includeSecrets.value}`)
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'live-monitor-config.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
}

async function importConfig(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !window.confirm(`合并配置文件「${file.name}」？同一直播间或同名同类型渠道会更新。`)) return
  await run(async () => {
    let data: unknown
    try {
      data = JSON.parse(await file.text())
    } catch {
      error.value = '文件不是有效的 JSON 配置'
      return
    }
    const counts = await api<{ streamers: number; channels: number }>('/config/import', 'POST', data)
    await load()
    feedback.value = `已导入 ${counts.streamers} 个主播和 ${counts.channels} 个渠道`
  })
}

onMounted(load)
</script>

<template>
  <section class="stack page">
    <h1>系统设置</h1>
    <p v-if="error" class="message error" role="alert">{{ error }}</p>
    <p v-if="feedback" class="message success" role="status">{{ feedback }}</p>
    <p v-if="!settings && !error" class="panel empty">正在加载设置…</p>
    <template v-if="settings">
      <form class="stack" @submit.prevent="saveMonitor">
        <section class="panel settings-panel stack">
          <h2>轮询与状态判定</h2>
          <div class="form-grid">
            <label>开播确认次数<input v-model.number="settings.online_confirmations" type="number" min="1" max="20" required></label>
            <label>下播确认次数<input v-model.number="settings.offline_confirmations" type="number" min="1" max="20" required></label>
          </div>
          <div class="action-row">
            <label class="checkbox"><input v-model="settings.startup_silent_first_poll" type="checkbox">启动首轮静默同步</label>
            <label class="checkbox"><input v-model="settings.notify_on_initial_live" type="checkbox">新主播已在播时立即推送</label>
            <label class="checkbox"><input v-model="settings.notify_title_changed" type="checkbox">发送标题变更通知</label>
          </div>
        </section>
        <div class="settings-platforms">
          <template v-for="(label, key) in platforms" :key="key">
            <fieldset v-if="platformInputs[key]" class="panel settings-panel">
              <legend><PlatformBadge :platform="key" /></legend>
              <div class="form-grid">
                <label>轮询间隔（秒）<input v-model.number="platformInputs[key].poll_interval" type="number" min="5" max="86400" required></label>
                <label>最长退避（秒）<input v-model.number="platformInputs[key].max_backoff" type="number" min="5" max="86400" required></label>
                <label class="wide">{{ label }} User-Agent<input v-model="platformInputs[key].user_agent" maxlength="512" placeholder="默认浏览器标识"></label>
                <label v-if="key === 'douyin' || key === 'bilibili'" class="wide">
                  {{ label }} Cookie<input v-model="platformInputs[key].cookie" type="password" autocomplete="off"
                    :placeholder="settings.platforms[key].cookie ? '已配置，留空保持不变' : '可选'">
                </label>
              </div>
            </fieldset>
          </template>
        </div>
        <div class="action-row footer-actions"><button class="primary" :disabled="busy">保存监控设置</button></div>
      </form>
      <section class="panel settings-panel stack">
        <h2>访问密码</h2>
        <p v-if="settings.password_managed_by_env" class="muted">密码由 APP_ACCESS_PASSWORD 环境变量托管。</p>
        <form v-else class="action-row" @submit.prevent="savePassword()">
          <input v-model="password" type="password" autocomplete="new-password" aria-label="新访问密码"
            maxlength="1024" placeholder="新访问密码" required>
          <button :disabled="busy">{{ settings.password_enabled ? '更新密码' : '启用密码' }}</button>
          <button v-if="settings.password_enabled" type="button" :disabled="busy" @click="savePassword(true)">关闭密码</button>
        </form>
      </section>
      <section class="panel settings-panel stack">
        <h2>只读 API Token</h2>
        <p class="muted">使用 Bearer Token 读取直播状态汇总和主播列表。</p>
        <div v-if="token" class="message success">
          <label>请保存此 Token，离开页面后不再显示<input :value="token" readonly aria-label="新 API Token" @focus="($event.target as HTMLInputElement).select()"></label>
        </div>
        <div class="action-row">
          <button :disabled="busy" @click="rotate">{{ settings.api_token_configured ? '重置 Token' : '生成 Token' }}</button>
          <button v-if="settings.api_token_configured" :disabled="busy" @click="revoke">撤销 Token</button>
        </div>
      </section>
      <section class="panel settings-panel stack">
        <h2>配置备份</h2>
        <div class="action-row">
          <label class="checkbox"><input v-model="includeSecrets" type="checkbox">导出文件包含敏感凭据</label>
          <button :disabled="busy" @click="exportConfig">导出 JSON</button>
          <button :disabled="busy" @click="fileInput?.click()">导入 JSON</button>
          <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importConfig">
        </div>
      </section>
    </template>
  </section>
</template>
