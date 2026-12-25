<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { platforms, type Platform, type PlatformSettings, type Settings } from '../types'
import { setThemePref, workbench, type ThemePreference } from '../stores/workbench'
import { DOCS_API, DOCS_BACKUP, DOCS_EXTENSION } from '../utils/docs'
import PlatformBadge from '../components/PlatformBadge.vue'
import VsIcon from '../components/VsIcon.vue'

const themeOptions: Array<{ value: ThemePreference; label: string; icon: 'sun' | 'moon' | 'monitor' }> = [
  { value: 'light', label: '浅色模式', icon: 'sun' },
  { value: 'dark', label: '深色模式', icon: 'moon' },
  { value: 'system', label: '跟随系统', icon: 'monitor' },
]

const emit = defineEmits<{ 'auth-changed': [] }>()
const settings = ref<Settings>()
const platformInputs = ref<Partial<Record<Platform, PlatformSettings>>>({})
const password = ref('')
const token = ref('')
const copied = ref(false)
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
  const {
    poll_interval, request_timeout, online_confirmations, offline_confirmations,
    startup_silent_first_poll, notify_on_initial_live, notify_title_changed,
  } = settings.value
  const platformsPayload = Object.fromEntries(
    Object.entries(platformInputs.value).map(([key, value]) => [
      key,
      {
        max_backoff: value?.max_backoff,
        user_agent: value?.user_agent,
        cookie: value?.cookie,
      },
    ]),
  )
  await run(async () => {
    await api('/settings', 'PUT', {
      poll_interval, request_timeout, online_confirmations, offline_confirmations,
      startup_silent_first_poll, notify_on_initial_live, notify_title_changed,
      platforms: platformsPayload,
    })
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
    copied.value = false
    await load()
  })
}

async function copyToken() {
  if (!token.value) return
  try {
    await navigator.clipboard.writeText(token.value)
    copied.value = true
    window.setTimeout(() => { copied.value = false }, 2000)
  } catch {
    // fallback: user can select input directly
  }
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
  <section class="stack">
    <div class="page-head">
      <div>
        <h1 class="page-title">系统设置</h1>
        <p class="page-subtitle">外观偏好、各平台轮询与 Cookie、安全访问及配置备份</p>
      </div>
    </div>

    <div v-if="error" class="banner error" role="alert">
      <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
    </div>
    <div v-if="feedback" class="banner success" role="status">
      <span class="banner-body"><VsIcon name="check" :size="14" />{{ feedback }}</span>
    </div>

    <div v-if="!settings && !error" class="empty-state">正在加载设置…</div>

    <section class="panel">
      <div class="panel-header">
        <h2><VsIcon name="monitor" :size="15" />外观主题</h2>
        <span class="tag">当前：{{ workbench.theme === 'dark' ? '深色' : '浅色' }}</span>
      </div>
      <div class="panel-body row-between">
        <span class="hint">可自由选择浅色模式、深色模式，或自动跟随系统明暗主题切换。</span>
        <div class="segmented" role="radiogroup" aria-label="外观主题">
          <button
            v-for="opt in themeOptions"
            :key="opt.value"
            type="button"
            role="radio"
            :aria-checked="workbench.themePref === opt.value"
            :class="{ active: workbench.themePref === opt.value }"
            @click="setThemePref(opt.value)"
          >
            <VsIcon :name="opt.icon" :size="12" style="margin-right: 4px" />
            <span>{{ opt.label }}</span>
          </button>
        </div>
      </div>
    </section>

    <template v-if="settings">
      <form class="stack" @submit.prevent="saveMonitor">
        <!-- Poll & State Machine -->
        <section class="panel">
          <div class="panel-header">
            <h2><VsIcon name="gear" :size="15" />统一轮询与状态判定</h2>
            <span class="tag">全平台统一每 {{ settings.poll_interval }}s 检测 · 超时 {{ settings.request_timeout }}s</span>
          </div>
          <div class="panel-body stack">
            <div class="form-grid">
              <label class="field">
                <span>统一检测间隔（秒）</span>
                <input v-model.number="settings.poll_interval" type="number" min="5" max="86400" required>
              </label>
              <label class="field">
                <span>请求超时时间（秒）</span>
                <input v-model.number="settings.request_timeout" type="number" min="1" max="120" required>
              </label>
              <label class="field">
                <span>开播确认次数</span>
                <input v-model.number="settings.online_confirmations" type="number" min="1" max="20" required>
              </label>
              <label class="field">
                <span>下播确认次数</span>
                <input v-model.number="settings.offline_confirmations" type="number" min="1" max="20" required>
              </label>
            </div>
            <div class="row-inline">
              <label class="check-label"><input v-model="settings.startup_silent_first_poll" type="checkbox">启动首轮静默同步</label>
              <label class="check-label"><input v-model="settings.notify_on_initial_live" type="checkbox">新主播已在播时立即推送</label>
              <label class="check-label"><input v-model="settings.notify_title_changed" type="checkbox">发送标题变更通知</label>
            </div>
          </div>
        </section>

        <!-- Per-Platform Settings -->
        <div class="platform-settings-grid">
          <template v-for="(label, key) in platforms" :key="key">
            <section v-if="platformInputs[key]" class="platform-setting-card">
              <div class="platform-setting-head">
                <PlatformBadge :platform="key" />
                <div class="row-inline">
                  <a
                    v-if="key === 'douyin'"
                    :href="DOCS_EXTENSION"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="doc-link"
                  >
                    <span>扩展一键同步</span>
                    <VsIcon name="external" :size="11" />
                  </a>
                  <span class="hint">最长退避 {{ platformInputs[key].max_backoff }}s</span>
                </div>
              </div>
              <div class="platform-setting-body">
                <div class="form-grid">
                  <label class="field wide">
                    <span>最长退避（秒）</span>
                    <input v-model.number="platformInputs[key].max_backoff" type="number" min="5" max="86400" required>
                  </label>
                  <label class="field wide">
                    <span>{{ label }} User-Agent</span>
                    <input v-model="platformInputs[key].user_agent" maxlength="512" placeholder="默认浏览器标识">
                  </label>
                  <label v-if="key === 'douyin' || key === 'bilibili'" class="field wide">
                    <span>{{ label }} Cookie</span>
                    <input
                      v-model="platformInputs[key].cookie"
                      type="password"
                      autocomplete="off"
                      :placeholder="settings.platforms[key].cookie ? '已配置，留空保持不变' : '可选'"
                    >
                  </label>
                </div>
              </div>
            </section>
          </template>
        </div>

        <div class="row-inline" style="justify-content: flex-end">
          <button class="btn primary" :disabled="busy">
            <VsIcon name="check" :size="13" />
            <span>保存监控设置</span>
          </button>
        </div>
      </form>

      <!-- Access Password -->
      <section class="panel">
        <div class="panel-header">
          <h2><VsIcon name="lock" :size="15" />访问密码</h2>
          <span class="tag" :class="{ live: settings.password_enabled }">
            {{ settings.password_enabled ? '已启用' : '免登录' }}
          </span>
        </div>
        <div class="panel-body">
          <p v-if="settings.password_managed_by_env" class="hint">
            密码由 <code class="mono">APP_ACCESS_PASSWORD</code> 环境变量托管，Web 页为只读状态。
          </p>
          <form v-else class="row-inline" @submit.prevent="savePassword()">
            <input
              v-model="password"
              type="password"
              autocomplete="new-password"
              aria-label="新访问密码"
              maxlength="1024"
              placeholder="输入新访问密码"
              style="flex: 1; min-width: 200px"
              required
            >
            <button class="btn primary" :disabled="busy">
              {{ settings.password_enabled ? '更新密码' : '启用密码' }}
            </button>
            <button
              v-if="settings.password_enabled"
              type="button"
              class="btn danger"
              :disabled="busy"
              @click="savePassword(true)"
            >
              关闭密码
            </button>
          </form>
        </div>
      </section>

      <!-- Read-only API Token -->
      <section class="panel">
        <div class="panel-header">
          <h2><VsIcon name="key" :size="15" />只读 API Token</h2>
          <div class="row-inline">
            <a :href="DOCS_API" target="_blank" rel="noopener noreferrer" class="doc-link">
              <span>API 文档</span>
              <VsIcon name="external" :size="11" />
            </a>
            <span class="tag" :class="{ live: settings.api_token_configured }">
              {{ settings.api_token_configured ? '已配置' : '未生成' }}
            </span>
          </div>
        </div>
        <div class="panel-body stack sm">
          <p class="hint">
            用于外部仪表盘或脚本通过 <code class="mono">Authorization: Bearer &lt;token&gt;</code> 只读查询状态汇总和主播列表。
          </p>
          <div v-if="token" class="token-box">
            <span class="hint">请立即复制保存此 Token，离开页面后将不再明文显示：</span>
            <div class="token-input-row">
              <input :value="token" readonly aria-label="新 API Token" @focus="($event.target as HTMLInputElement).select()">
              <button type="button" class="btn sm" @click="copyToken">
                <VsIcon :name="copied ? 'check' : 'copy'" :size="12" />
                <span>{{ copied ? '已复制' : '复制' }}</span>
              </button>
            </div>
          </div>
          <div class="row-inline">
            <button type="button" class="btn" :disabled="busy" @click="rotate">
              <VsIcon name="key" :size="12" />
              <span>{{ settings.api_token_configured ? '重置 Token' : '生成 Token' }}</span>
            </button>
            <button v-if="settings.api_token_configured" type="button" class="btn danger" :disabled="busy" @click="revoke">
              撤销 Token
            </button>
          </div>
        </div>
      </section>

      <!-- Config Backup -->
      <section class="panel">
        <div class="panel-header">
          <h2><VsIcon name="download" :size="15" />配置备份与导入</h2>
          <a :href="DOCS_BACKUP" target="_blank" rel="noopener noreferrer" class="doc-link">
            <span>备份与迁移指南</span>
            <VsIcon name="external" :size="11" />
          </a>
        </div>
        <div class="panel-body row-between">
          <label class="check-label">
            <input v-model="includeSecrets" type="checkbox">
            <span>导出文件包含敏感凭据（Cookie / Webhook 密钥 / SMTP 密码）</span>
          </label>
          <div class="row-inline">
            <button type="button" class="btn" :disabled="busy" @click="exportConfig">
              <VsIcon name="download" :size="12" />
              <span>导出 JSON</span>
            </button>
            <button type="button" class="btn" :disabled="busy" @click="fileInput?.click()">
              <VsIcon name="upload" :size="12" />
              <span>导入 JSON</span>
            </button>
            <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importConfig">
          </div>
        </div>
      </section>
    </template>
  </section>
</template>
