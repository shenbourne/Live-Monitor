<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { api, messageFrom } from '../api/client'
import { platforms, showDate, showDuration, type Platform, type Session, type Streamer } from '../types'
import PlatformBadge from '../components/PlatformBadge.vue'

const platform = ref<Platform | ''>('')
const streamer = ref<number | ''>('')
const streamers = ref<Streamer[]>([])
const sessions = ref<Session[]>([])
const error = ref('')
const loading = ref(true)
const offset = ref(0)
const limit = 100
let requestId = 0

async function load() {
  const current = ++requestId
  error.value = ''
  loading.value = true
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset.value) })
  if (platform.value) params.set('platform', platform.value)
  if (streamer.value) params.set('streamer_id', String(streamer.value))
  try {
    const response = await api<Session[]>(`/sessions?${params}`)
    if (current === requestId) sessions.value = response
  } catch (failure) {
    if (current === requestId) error.value = messageFrom(failure)
  } finally {
    if (current === requestId) loading.value = false
  }
}

watch([platform, streamer], () => {
  offset.value = 0
  void load()
})

onMounted(async () => {
  void load()
  try {
    streamers.value = await api<Streamer[]>('/streamers')
  } catch (failure) {
    error.value = messageFrom(failure)
  }
})
</script>

<template>
  <section class="stack page">
    <div class="heading-row"><h1>开播记录</h1><button :disabled="loading" @click="load">刷新</button></div>
    <div class="action-row">
      <select v-model="platform" aria-label="筛选平台" @change="streamer = ''">
        <option value="">全部平台</option>
        <option v-for="(label, key) in platforms" :key="key" :value="key">{{ label }}</option>
      </select>
      <select v-model="streamer" aria-label="筛选主播">
        <option value="">全部主播</option>
        <option v-for="item in streamers.filter(row => !platform || row.platform === platform)" :key="item.id" :value="item.id">
          {{ item.alias || item.nickname || item.room_id }}
        </option>
      </select>
    </div>
    <p v-if="error" class="message error" role="alert">{{ error }}</p>
    <div class="panel table-wrap">
      <table>
        <thead><tr><th>平台</th><th>主播</th><th>直播标题</th><th>开播</th><th>下播</th><th>时长</th></tr></thead>
        <tbody>
          <tr v-for="session in sessions" :key="session.id">
            <td><PlatformBadge :platform="session.platform" /></td>
            <td>{{ session.streamer_name || session.room_id }}</td><td>{{ session.title || '—' }}</td>
            <td>{{ showDate(session.started_at) }}</td><td>{{ session.ended_at ? showDate(session.ended_at) : '直播中' }}</td>
            <td>{{ session.duration_seconds === null ? '—' : showDuration(session.duration_seconds) }}</td>
          </tr>
          <tr v-if="!sessions.length"><td colspan="6" class="table-empty">{{ loading ? '正在加载…' : '没有符合条件的直播记录' }}</td></tr>
        </tbody>
      </table>
    </div>
    <div class="action-row footer-actions" v-if="offset || sessions.length === limit">
      <button :disabled="!offset || loading" @click="offset -= limit; load()">上一页</button>
      <button :disabled="sessions.length < limit || loading" @click="offset += limit; load()">下一页</button>
    </div>
  </section>
</template>
