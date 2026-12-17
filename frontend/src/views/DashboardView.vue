<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { platforms, showDate, type Channel, type Platform, type Streamer, type Summary } from '../types'
import StreamerCard from '../components/StreamerCard.vue'
import StreamerModal from '../components/StreamerModal.vue'

const streamers = ref<Streamer[]>([])
const channels = ref<Channel[]>([])
const summary = ref<Summary>()
const platformFilter = ref<Platform | ''>('')
const groupFilter = ref('')
const keyword = ref('')
const liveOnly = ref(false)
const showModal = ref(false)
const editing = ref<Streamer>()
const now = ref(Date.now())
const error = ref('')
const loading = ref(true)
const refreshing = ref(false)
const pending = ref<number>()
let timer: number | undefined
let clock: number | undefined

const groups = computed(() => [...new Set(streamers.value.flatMap(item => item.group_name ? [item.group_name] : []))].sort())
const filtered = computed(() => {
  const search = keyword.value.trim().toLocaleLowerCase()
  return streamers.value.filter(item => (!platformFilter.value || item.platform === platformFilter.value)
    && (!groupFilter.value || item.group_name === groupFilter.value)
    && [item.nickname, item.alias, item.title, item.room_id].some(value => value?.toLocaleLowerCase().includes(search)))
})
const live = computed(() => filtered.value.filter(item => item.live_status === 'live'))
const offline = computed(() => filtered.value.filter(item => item.live_status !== 'live'))
const platformAlerts = computed(() => summary.value
  ? (Object.keys(platforms) as Platform[]).filter(item => summary.value?.platforms[item]?.health_status !== 'healthy')
  : [])

async function load() {
  try {
    const [rows, stats] = await Promise.all([api<Streamer[]>('/streamers'), api<Summary>('/status/summary')])
    streamers.value = rows
    summary.value = stats
    error.value = ''
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    loading.value = false
  }
}

async function openEditor(streamer?: Streamer) {
  try {
    channels.value = await api<Channel[]>('/channels')
    editing.value = streamer
    showModal.value = true
  } catch (failure) {
    error.value = messageFrom(failure)
  }
}

async function change(item: Streamer, action: 'toggle' | 'check' | 'delete') {
  if (action === 'delete' && !window.confirm(`删除「${item.alias || item.nickname || item.room_id}」的监控？`)) return
  pending.value = item.id
  error.value = ''
  try {
    const base = `/streamers/${item.id}`
    if (action === 'toggle') await api(base, 'PUT', { enabled: !item.enabled })
    if (action === 'check') await api(`${base}/check`, 'POST')
    if (action === 'delete') await api(base, 'DELETE')
    await load()
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    pending.value = undefined
  }
}

async function refresh() {
  refreshing.value = true
  error.value = ''
  try {
    await api('/streamers/check-all', 'POST')
    await load()
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    refreshing.value = false
  }
}

onMounted(() => {
  void load()
  timer = window.setInterval(load, 30_000)
  clock = window.setInterval(() => { now.value = Date.now() }, 1_000)
})
onUnmounted(() => {
  window.clearInterval(timer)
  window.clearInterval(clock)
})
</script>

<template>
  <section class="stack page">
    <div class="heading-row">
      <h1>直播看板</h1>
      <div class="action-row">
        <button :disabled="refreshing || !summary?.total" @click="refresh">{{ refreshing ? '正在检测…' : '立即全部刷新' }}</button>
        <button class="primary" @click="openEditor()">＋ 添加主播</button>
      </div>
    </div>
    <div class="stats" aria-label="监控统计">
      <div class="panel stat"><span><i class="live-dot"></i>开播中</span><strong class="green">{{ summary?.live ?? '—' }}</strong></div>
      <div class="panel stat"><span>监控总数</span><strong>{{ summary?.total ?? '—' }}</strong></div>
      <div class="panel stat"><span>异常提醒</span><strong :class="{ 'warning-text': summary?.alerts }">{{ summary?.alerts ?? '—' }}</strong></div>
    </div>
    <p v-for="platform in platformAlerts" :key="platform" class="message warning" role="status">
      <strong>{{ platforms[platform] }}</strong> · {{ summary?.platforms[platform].last_error || '平台采集异常' }}
      <span v-if="summary?.platforms[platform].backoff_until"> · 下次尝试 {{ showDate(summary.platforms[platform].backoff_until) }}</span>
    </p>
    <p v-if="error" class="message error" role="alert">{{ error }} <button class="quiet" @click="load">重试</button></p>
    <div class="filter-bar">
      <div class="platform-tabs" aria-label="筛选直播平台">
        <button :class="{ selected: !platformFilter }" :aria-pressed="!platformFilter" @click="platformFilter = ''">全部平台</button>
        <button v-for="(label, key) in platforms" :key="key" :class="{ selected: platformFilter === key }"
          :aria-pressed="platformFilter === key" @click="platformFilter = key">{{ label }}</button>
      </div>
      <div class="action-row">
        <select v-model="groupFilter" aria-label="筛选分组"><option value="">全部分组</option>
          <option v-for="group in groups" :key="group">{{ group }}</option>
        </select>
        <input v-model="keyword" type="search" aria-label="搜索主播" placeholder="搜索主播、标题或房号">
        <label class="checkbox"><input v-model="liveOnly" type="checkbox">仅看开播</label>
      </div>
    </div>
    <p v-if="loading" class="panel empty" role="status">正在加载主播…</p>
    <div v-else-if="!live.length && (liveOnly || !offline.length)" class="panel empty">
      <template v-if="!streamers.length && !error">
        <h2>还没有关注的主播</h2>
        <p>添加直播间链接或房号，开始监控开播状态。</p>
        <button class="primary" @click="openEditor()">添加第一个主播</button>
      </template>
      <p v-else-if="!error">{{ liveOnly ? '当前筛选下没有正在直播的主播' : '没有符合筛选条件的主播' }}</p>
    </div>
    <section v-if="live.length" class="stack" aria-labelledby="live-heading">
      <h2 id="live-heading">正在直播 <span class="muted">{{ live.length }}</span></h2>
      <div class="stream-grid">
        <StreamerCard v-for="item in live" :key="item.id" :streamer="item" :now="now" :busy="pending === item.id"
          @edit="openEditor(item)" @toggle="change(item, 'toggle')" @check="change(item, 'check')" @remove="change(item, 'delete')" />
      </div>
    </section>
    <details v-if="!liveOnly && offline.length" open class="offline">
      <summary>未开播与待检测 <span class="muted">{{ offline.length }}</span></summary>
      <div class="stack small">
        <StreamerCard v-for="item in offline" :key="item.id" :streamer="item" :now="now" compact :busy="pending === item.id"
          @edit="openEditor(item)" @toggle="change(item, 'toggle')" @check="change(item, 'check')" @remove="change(item, 'delete')" />
      </div>
    </details>
    <StreamerModal v-if="showModal" :streamer="editing" :channels="channels" @close="showModal = false"
      @saved="showModal = false; load()" />
  </section>
</template>
