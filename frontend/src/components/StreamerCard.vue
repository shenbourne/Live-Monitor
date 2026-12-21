<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { isLiveCheckRestricted, showDate, showDuration, type PlatformStatus, type Streamer } from '../types'
import PlatformBadge from './PlatformBadge.vue'
import MarqueeText from './MarqueeText.vue'
import VsIcon from './VsIcon.vue'

const props = defineProps<{ streamer: Streamer; platformStatus?: PlatformStatus; now: number; compact?: boolean; busy?: boolean }>()
defineEmits<{ edit: []; toggle: []; check: []; remove: [] }>()

const restricted = computed(() => isLiveCheckRestricted(props.streamer, props.platformStatus))
const coverAttempt = ref(0)
const coverCandidates = computed(() => [...new Set([
  props.streamer.cover_proxy_url,
  props.streamer.cover_url,
].filter(Boolean))])
const coverSrc = computed(() => coverCandidates.value[coverAttempt.value] || '')
const elapsed = computed(() =>
  props.streamer.live_started_at
    ? showDuration(Math.max(0, Math.floor((props.now - Date.parse(props.streamer.live_started_at)) / 1000)))
    : '',
)

const displayName = computed(() =>
  props.streamer.alias || props.streamer.nickname || props.streamer.room_id,
)

function onCoverError() {
  if (coverAttempt.value < coverCandidates.value.length) coverAttempt.value += 1
}
</script>

<template>
  <!-- Compact Offline / Explorer Row -->
  <article v-if="compact" class="offline-row">
    <div class="offline-main">
      <div class="row-inline">
        <PlatformBadge :platform="streamer.platform" />
        <strong class="streamer-title-name">{{ displayName }}</strong>
        <span class="mono hint">#{{ streamer.room_id }}</span>
        <span v-if="streamer.group_name" class="tag">{{ streamer.group_name }}</span>
        <span v-if="!streamer.enabled" class="tag">已暂停</span>
        <span v-else class="tag">{{ streamer.live_status === 'offline' ? '未开播' : '待检测' }}</span>
        <span v-if="streamer.health_status !== 'healthy'" class="tag warn">
          <VsIcon name="warning" :size="11" />
          {{ streamer.last_error || '采集异常' }}
        </span>
      </div>
      <div class="offline-meta">
        <span v-if="streamer.checked_at" class="mono">最近检测 {{ showDate(streamer.checked_at) }}</span>
        <span v-if="streamer.title">{{ streamer.title }}</span>
      </div>
    </div>

    <div class="row-inline">
      <a class="btn ghost sm" :href="streamer.room_url" target="_blank" rel="noopener noreferrer" title="打开直播间">
        <VsIcon name="external" :size="12" />
        <span>直播间</span>
      </a>
      <button type="button" class="btn ghost sm" @click="$emit('edit')">
        <VsIcon name="edit" :size="12" />
        <span>编辑</span>
      </button>
      <button type="button" class="btn ghost sm" :disabled="busy" @click="$emit('toggle')">
        <VsIcon :name="streamer.enabled ? 'pause' : 'play'" :size="12" />
        <span>{{ streamer.enabled ? '暂停' : '恢复' }}</span>
      </button>
      <button type="button" class="btn ghost sm" :disabled="busy || !streamer.enabled" @click="$emit('check')">
        <VsIcon name="refresh" :size="12" />
        <span>检测</span>
      </button>
      <button type="button" class="btn ghost sm danger" :disabled="busy" @click="$emit('remove')">
        <VsIcon name="trash" :size="12" />
        <span>删除</span>
      </button>
    </div>
  </article>

  <!-- Live Stream Card -->
  <article v-else class="streamer-card">
    <a class="streamer-cover" :href="streamer.room_url" target="_blank" rel="noopener noreferrer">
      <img
        v-if="coverSrc"
        :src="coverSrc"
        :alt="displayName"
        loading="lazy"
        referrerpolicy="no-referrer"
        @error="onCoverError"
      >
      <div v-else class="cover-fallback" aria-hidden="true">
        <VsIcon name="broadcast" :size="24" />
        <span>LIVE STREAM</span>
      </div>
      <span v-if="restricted" class="cover-live-pill restricted">
        <VsIcon name="warning" :size="12" />
        <span>上次直播 · 检测受限</span>
      </span>
      <span v-else class="cover-live-pill">
        <span class="plat-dot live" />
        <span>LIVE</span>
        <span v-if="elapsed">· {{ elapsed }}</span>
      </span>
      <span class="cover-room-pill">#{{ streamer.room_id }}</span>
    </a>

    <div class="streamer-body">
      <RouterLink class="streamer-history-link" :to="`/rooms/${streamer.id}/history`" :aria-label="`查看 ${displayName} 的开播历史`">
        <div class="streamer-top">
          <PlatformBadge :platform="streamer.platform" />
          <MarqueeText>
            <strong class="streamer-title-name">{{ displayName }}</strong>
          </MarqueeText>
          <span v-if="streamer.group_name" class="tag">{{ streamer.group_name }}</span>
          <span v-if="!streamer.enabled" class="tag">已暂停</span>
        </div>

        <MarqueeText direction="vertical" class="streamer-room-title">
          {{ streamer.title || (restricted ? '直播状态待核实' : '直播中') }}
        </MarqueeText>
        <div v-if="streamer.category" class="streamer-category">
          分区：{{ streamer.category }}
        </div>
        <div v-if="streamer.health_status !== 'healthy'" class="streamer-error">
          <VsIcon name="warning" :size="12" />
          <span>{{ streamer.last_error || '采集异常' }}</span>
        </div>
      </RouterLink>

      <div class="streamer-footer">
        <a class="btn primary xs" :href="streamer.room_url" target="_blank" rel="noopener noreferrer">
          <span>进入直播间</span>
          <VsIcon name="external" :size="11" />
        </a>
        <div class="card-actions">
          <button type="button" class="icon-btn xs" title="编辑主播" aria-label="编辑主播" @click="$emit('edit')">
            <VsIcon name="edit" :size="13" />
          </button>
          <button
            type="button"
            class="icon-btn xs"
            :title="streamer.enabled ? '暂停监控' : '恢复监控'"
            :aria-label="streamer.enabled ? '暂停监控' : '恢复监控'"
            :disabled="busy"
            @click="$emit('toggle')"
          >
            <VsIcon :name="streamer.enabled ? 'pause' : 'play'" :size="12" />
          </button>
          <button
            type="button"
            class="icon-btn xs"
            title="立即检测"
            aria-label="立即检测"
            :disabled="busy || !streamer.enabled"
            @click="$emit('check')"
          >
            <VsIcon name="refresh" :size="13" />
          </button>
          <button
            type="button"
            class="icon-btn xs danger"
            title="删除监控"
            aria-label="删除监控"
            :disabled="busy"
            @click="$emit('remove')"
          >
            <VsIcon name="trash" :size="13" />
          </button>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.streamer-history-link { display: grid; gap: 7px; min-width: 0; color: inherit; text-decoration: none; border-radius: 4px; }
.streamer-history-link:hover .streamer-title-name { color: var(--accent); }
.streamer-history-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
</style>
