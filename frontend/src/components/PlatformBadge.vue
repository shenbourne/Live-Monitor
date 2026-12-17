<script setup lang="ts">
import { platforms, platformShort, type Platform } from '../types'
defineProps<{ platform: Platform; short?: boolean }>()
</script>

<template>
  <span class="platform-badge" :class="platform">
    <span class="plat-dot" :class="platform" aria-hidden="true" />
    <span>{{ short ? platformShort[platform] : platforms[platform] }}</span>
  </span>
</template>
