<script setup lang="ts">
import { computed } from 'vue'
import { showDate, showDuration, type Streamer } from '../types'
import PlatformBadge from './PlatformBadge.vue'

const props = defineProps<{ streamer: Streamer; now: number; compact?: boolean; busy?: boolean }>()
defineEmits<{ edit: []; toggle: []; check: []; remove: [] }>()
const elapsed = computed(() => props.streamer.live_started_at
  ? showDuration(Math.max(0, Math.floor((props.now - Date.parse(props.streamer.live_started_at)) / 1000))) : '')
</script>

<template>
  <article class="streamer panel" :class="{ compact }">
    <div v-if="!compact" class="cover">
      <img v-if="streamer.cover_url" :src="streamer.cover_url" alt="" loading="lazy" referrerpolicy="no-referrer">
      <span v-else class="cover-placeholder" aria-hidden="true">▶</span>
      <span class="cover-status"><span class="live-dot"></span>直播中<span v-if="elapsed"> · {{ elapsed }}</span></span>
    </div>
    <div class="streamer-info">
      <div class="streamer-name">
        <PlatformBadge :platform="streamer.platform" />
        <strong>{{ streamer.alias || streamer.nickname || streamer.room_id }}</strong>
        <span v-if="streamer.group_name" class="muted">{{ streamer.group_name }}</span>
        <span v-if="!streamer.enabled" class="status">已暂停</span>
        <span v-else-if="compact" class="status">{{ streamer.live_status === 'offline' ? '未开播' : '待检测' }}</span>
      </div>
      <div v-if="!compact" class="stream-title">{{ streamer.title || '直播中' }}<small v-if="streamer.category">{{ streamer.category }}</small></div>
      <p v-if="streamer.health_status !== 'healthy'" class="warning-text">{{ streamer.last_error || '采集异常' }}</p>
      <small v-if="compact && streamer.checked_at" class="muted">最近检测 {{ showDate(streamer.checked_at) }}</small>
      <div class="action-row streamer-actions">
        <a v-if="!compact" class="button primary" :href="streamer.room_url" target="_blank" rel="noopener noreferrer">进入直播间 ↗</a>
        <button class="quiet" @click="$emit('edit')">编辑</button>
        <button class="quiet" :disabled="busy" @click="$emit('toggle')">{{ streamer.enabled ? '暂停' : '恢复' }}</button>
        <button class="quiet" :disabled="busy || !streamer.enabled" @click="$emit('check')">立即检测</button>
        <button class="quiet danger-text" :disabled="busy" @click="$emit('remove')">删除</button>
      </div>
    </div>
  </article>
</template>
