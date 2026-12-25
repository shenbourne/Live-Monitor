<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api, messageFrom } from '../api/client'
import {
  isLiveCheckRestricted,
  platforms,
  platformShort,
  showDate,
  showDuration,
  showEndedTime,
  showTimeFull,
  type Channel,
  type Platform,
  type Streamer,
  type Summary,
} from '../types'
import { workbench } from '../stores/workbench'
import { DOCS_FAQ, platformAlertDocUrl } from '../utils/docs'
import PlatformBadge from '../components/PlatformBadge.vue'
import MarqueeText from '../components/MarqueeText.vue'
import StreamerModal from '../components/StreamerModal.vue'
import VsIcon from '../components/VsIcon.vue'

const platformOrder: Platform[] = ['bilibili', 'douyin', 'douyu', 'huya']

const router = useRouter()
const streamers = ref<Streamer[]>([])
const channels = ref<Channel[]>([])
const summary = ref<Summary>()
const showModal = ref(false)
const editing = ref<Streamer>()
const now = ref(Date.now())
const error = ref('')
const loading = ref(true)
const refreshing = ref(false)
const pending = ref<number>()
const searchInput = ref<HTMLInputElement>()
let timer: number | undefined
let clock: number | undefined

const groups = computed(() =>
  [...new Set(streamers.value.flatMap(item => item.group_name ? [item.group_name] : []))].sort(),
)

const filtered = computed(() => {
  const search = workbench.keyword.trim().toLocaleLowerCase()
  return streamers.value.filter(item =>
    (!workbench.platformFilter || item.platform === workbench.platformFilter)
    && (!workbench.groupFilter || item.group_name === workbench.groupFilter)
    && (!search || [item.nickname, item.alias, item.title, item.room_id].some(v => v?.toLocaleLowerCase().includes(search))),
  )
})

const groupedByPlatform = computed(() =>
  platformOrder
    .map(platform => {
      const items = filtered.value
        .filter(item => item.platform === platform)
        .sort((a, b) => {
          const score = (s: Streamer) => (s.live_status === 'live' ? 0 : s.enabled ? 1 : 2)
          return score(a) - score(b) || a.id - b.id
        })
      const liveCount = items.filter(item => item.live_status === 'live').length
      return { platform, items, liveCount }
    })
    .filter(group => group.items.length > 0),
)

const platformAlerts = computed(() =>
  summary.value
    ? platformOrder.filter(item => summary.value?.platforms[item]?.health_status !== 'healthy')
    : [],
)

function displayName(item: Streamer) {
  return item.alias || item.nickname || item.room_id
}

function thumbUrl(item: Streamer) {
  return item.cover_url || item.avatar_url || ''
}

function restricted(item: Streamer) {
  return isLiveCheckRestricted(item, summary.value?.platforms[item.platform])
}

function elapsedText(item: Streamer) {
  if (!item.live_started_at) return ''
  return showDuration(Math.max(0, Math.floor((now.value - Date.parse(item.live_started_at)) / 1000)))
}

function openStreamerHistory(item: Streamer, event: MouseEvent) {
  event.stopPropagation()
  router.push(`/rooms/${item.id}/history`)
}

async function load() {
  try {
    const [rows, stats] = await Promise.all([api<Streamer[]>('/streamers'), api<Summary>('/status/summary')])
    streamers.value = rows
    summary.value = stats
    workbench.streamers = rows
    workbench.summary = stats
    workbench.lastSyncedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false })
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
  if (action === 'delete' && !window.confirm(`删除「${displayName(item)}」的监控？`)) return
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
  if (refreshing.value || !summary.value?.total) return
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

function onKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchInput.value?.focus()
    searchInput.value?.select()
  }
}

watch(() => workbench.refreshAllTick, () => { void refresh() })
watch(() => workbench.addStreamerTick, () => { void openEditor() })

onMounted(() => {
  void load()
  window.addEventListener('keydown', onKeydown)
  timer = window.setInterval(load, 30_000)
  clock = window.setInterval(() => { now.value = Date.now() }, 1_000)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  window.clearInterval(timer)
  window.clearInterval(clock)
})
</script>

<template>
  <section class="stack">
    <!-- Top Filter & Action Toolbar -->
    <div class="rooms-toolbar">
      <div class="rooms-toolbar-left">
        <div class="jb-search" role="search">
          <VsIcon name="search" :size="13" />
          <input
            ref="searchInput"
            v-model="workbench.keyword"
            class="cmd-input"
            type="search"
            aria-label="搜索主播、标题或房号"
            placeholder="搜索主播、标题或房号…"
          >
          <span class="jb-kbd">Ctrl+K</span>
        </div>

        <div class="pill-tabs" aria-label="筛选平台">
          <button
            type="button"
            class="pill-tab"
            :class="{ selected: !workbench.platformFilter }"
            @click="workbench.platformFilter = ''"
          >全部</button>
          <button
            v-for="key in platformOrder"
            :key="key"
            type="button"
            class="pill-tab"
            :class="{ selected: workbench.platformFilter === key }"
            @click="workbench.platformFilter = key"
          >
            <span class="plat-dot" :class="key" />
            <span>{{ platformShort[key] }}</span>
          </button>
        </div>

        <select v-if="groups.length" v-model="workbench.groupFilter" aria-label="筛选分组">
          <option value="">全部分组</option>
          <option v-for="group in groups" :key="group" :value="group">{{ group }}</option>
        </select>
      </div>

      <div class="row-inline">
        <button
          type="button"
          class="btn last-poll-btn"
          :disabled="refreshing || !summary?.total"
          :title="summary?.last_poll_at ? `上次检测：${showDate(summary.last_poll_at)}（点击立即全部刷新）` : '点击立即全部刷新'"
          @click="refresh"
        >
          <VsIcon name="refresh" :size="14" :class="{ spin: refreshing }" />
          <template v-if="refreshing">
            <span>检测中…</span>
          </template>
          <template v-else>
            <span class="last-poll-label">上次检测</span>
            <strong class="mono">{{ summary?.last_poll_at ? showTimeFull(summary.last_poll_at) : '—' }}</strong>
          </template>
        </button>
        <button type="button" class="btn primary" @click="openEditor()">
          <VsIcon name="plus" :size="14" />
          <span>添加直播间</span>
        </button>
      </div>
    </div>

    <!-- Platform Health Alerts -->
    <div v-for="platform in platformAlerts" :key="platform" class="banner warn" role="status">
      <span class="banner-body">
        <VsIcon name="warning" :size="14" />
        <strong>{{ platforms[platform] }}</strong>
        <span>{{ summary?.platforms[platform].last_error || '平台采集异常' }}</span>
        <span v-if="summary?.platforms[platform].backoff_until" class="mono hint">
          下次尝试 {{ showDate(summary.platforms[platform].backoff_until) }}
        </span>
      </span>
      <a
        :href="platformAlertDocUrl(platform)"
        target="_blank"
        rel="noopener noreferrer"
        class="doc-link"
      >
        <span>{{ platform === 'douyin' ? 'Cookie 与防风控指南' : '查看排查指南' }}</span>
        <VsIcon name="external" :size="12" />
      </a>
    </div>

    <div v-if="error" class="banner error" role="alert">
      <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
      <div class="row-inline">
        <a :href="DOCS_FAQ" target="_blank" rel="noopener noreferrer" class="doc-link">
          <span>排查指南</span>
          <VsIcon name="external" :size="12" />
        </a>
        <button type="button" class="btn sm" @click="load">重试</button>
      </div>
    </div>

    <!-- Loading / Empty -->
    <div v-if="loading" class="empty-state" role="status">
      <VsIcon name="refresh" :size="20" />
      <p>正在加载直播间…</p>
    </div>

    <div v-else-if="!groupedByPlatform.length" class="empty-state">
      <template v-if="!streamers.length && !error">
        <VsIcon name="broadcast" :size="24" />
        <h2>还没有添加监控直播间</h2>
        <p class="hint">支持 B站直播间号 / UID、抖音号 / 链接、斗鱼与虎牙直播间号或链接。</p>
        <button type="button" class="btn primary" @click="openEditor()">
          <VsIcon name="plus" :size="13" />
          <span>添加第一个直播间</span>
        </button>
      </template>
      <template v-else-if="!error">
        <VsIcon name="filter" :size="20" />
        <p>没有符合筛选条件的直播间</p>
      </template>
    </div>

    <!-- Platform-Grouped Room Lists (Matching Reference Structure) -->
    <section
      v-for="group in groupedByPlatform"
      :key="group.platform"
      class="room-group"
      :aria-label="platforms[group.platform]"
    >
      <div class="room-group-header">
        <div class="row-inline">
          <PlatformBadge :platform="group.platform" short />
          <span
            v-if="summary?.platforms[group.platform]?.health_status && summary.platforms[group.platform].health_status !== 'healthy'"
            class="tag warn"
          >
            <VsIcon name="warning" :size="11" />
            <span>{{ summary.platforms[group.platform].health_status === 'auth_required'
              ? '需更新 Cookie' : summary.platforms[group.platform].health_status === 'rate_limited' ? '检测限流' : '采集降级' }}</span>
          </span>
        </div>
        <span class="room-group-count mono">
          {{ group.items.length }} 个直播间 · {{ group.liveCount }} 个直播中
        </span>
      </div>

      <div class="room-group-card">
        <article
          v-for="item in group.items"
          :key="item.id"
          class="room-row"
          :class="{ 'is-live': item.live_status === 'live' && !restricted(item), 'is-paused': !item.enabled }"
          @click="openStreamerHistory(item, $event)"
        >
          <!-- Thumbnail -->
          <a
            class="room-thumb"
            :href="item.room_url"
            target="_blank"
            rel="noopener noreferrer"
            :title="displayName(item)"
          >
            <img
              v-if="thumbUrl(item)"
              :src="thumbUrl(item)"
              :alt="displayName(item)"
              loading="lazy"
              referrerpolicy="no-referrer"
            >
            <span v-else class="room-thumb-fallback mono">
              {{ displayName(item).slice(0, 2).toUpperCase() }}
            </span>
            <span v-if="item.live_status === 'live' && !restricted(item)" class="thumb-live-dot" aria-hidden="true" />
          </a>

          <!-- Main Info -->
          <div class="room-info">
            <div class="room-title-line">
              <PlatformBadge :platform="item.platform" short />
              <MarqueeText>
                <strong class="room-name">{{ displayName(item) }}</strong>
                <span v-if="item.title" class="room-sep">·</span>
                <span v-if="item.title" class="room-stream-title">{{ item.title }}</span>
              </MarqueeText>
            </div>
            <div class="room-sub-line">
              <span class="mono">#{{ item.room_id }}</span>
              <span v-if="item.category" class="room-cat">{{ item.category }}</span>
              <span v-if="item.health_status !== 'healthy'" class="room-err">
                <VsIcon name="warning" :size="11" />
                {{ item.last_error || '采集异常' }}
              </span>
            </div>
          </div>

          <!-- Group Tag & Status Column -->
          <div class="room-status-wrap">
            <span v-if="item.group_name" class="tag" :title="item.group_name">{{ item.group_name }}</span>
            <div class="room-status">
              <template v-if="restricted(item)">
                <span class="status-dot warn" />
                <span class="status-text warn">上次直播 · 检测受限</span>
              </template>
              <template v-else-if="item.live_status === 'live'">
                <span class="status-dot live" />
                <span class="status-text live">直播中</span>
                <span v-if="elapsedText(item)" class="status-sub mono">{{ elapsedText(item) }}</span>
              </template>
              <template v-else-if="!item.enabled">
                <span class="status-dot" />
                <span class="status-text">已暂停</span>
              </template>
              <template v-else>
                <span class="status-dot" />
                <span class="status-text">{{ item.live_status === 'offline' ? '未开播' : '待检测' }}</span>
                <span v-if="item.live_status === 'offline' && item.last_ended_at" class="status-sub mono">
                  下播 {{ showEndedTime(item.last_ended_at) }}
                </span>
              </template>
            </div>
          </div>

          <!-- Right Controls (Toggle Switch + Check/Edit + 打开 + 删除) -->
          <div class="room-controls" @click.stop>
            <button
              type="button"
              role="switch"
              class="jb-switch"
              :class="{ on: item.enabled }"
              :aria-checked="item.enabled"
              :aria-label="item.enabled ? '暂停监控' : '启用监控'"
              :title="item.enabled ? '已启用监控（点击暂停）' : '已暂停监控（点击恢复）'"
              :disabled="pending === item.id"
              @click="change(item, 'toggle')"
            >
              <span class="jb-switch-thumb" />
            </button>

            <button
              type="button"
              class="icon-btn"
              title="立即检测状态"
              aria-label="立即检测状态"
              :disabled="pending === item.id || !item.enabled"
              @click="change(item, 'check')"
            >
              <VsIcon name="refresh" :size="13" />
            </button>

            <button
              type="button"
              class="icon-btn"
              title="编辑主播配置"
              aria-label="编辑主播配置"
              @click="openEditor(item)"
            >
              <VsIcon name="edit" :size="13" />
            </button>

            <a
              class="btn sm"
              :class="{ primary: item.live_status === 'live' && !restricted(item) }"
              :href="item.room_url"
              target="_blank"
              rel="noopener noreferrer"
            >打开</a>

            <button
              type="button"
              class="btn sm danger-outline"
              :disabled="pending === item.id"
              @click="change(item, 'delete')"
            >删除</button>
          </div>
        </article>
      </div>
    </section>

    <StreamerModal
      v-if="showModal"
      :streamer="editing"
      :channels="channels"
      @close="showModal = false"
      @saved="showModal = false; load()"
    />
  </section>
</template>
