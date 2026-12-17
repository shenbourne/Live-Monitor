<script setup lang="ts">
import { platforms, type Platform } from '../types'
defineProps<{ platform: Platform }>()
</script>

<template>
  <span class="platform-badge" :class="platform">{{ platforms[platform] }}</span>
</template>
