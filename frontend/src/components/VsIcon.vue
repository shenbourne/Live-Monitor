<script setup lang="ts">
export type IconName =
  | 'broadcast'
  | 'bell'
  | 'history'
  | 'gear'
  | 'search'
  | 'plus'
  | 'refresh'
  | 'sidebar'
  | 'sun'
  | 'moon'
  | 'monitor'
  | 'chevron-down'
  | 'chevron-right'
    | 'chevron-left'
    | 'calendar'
    | 'list'
  | 'external'
  | 'book'
  | 'warning'
  | 'error'
  | 'check'
  | 'close'
  | 'play'
  | 'pause'
  | 'trash'
  | 'edit'
  | 'key'
  | 'copy'
  | 'lock'
  | 'sign-out'
  | 'download'
  | 'upload'
  | 'folder'
  | 'live'
  | 'terminal'
  | 'filter'
  | 'wecom'
  | 'wecom-app'
  | 'feishu'
  | 'dingtalk'
  | 'telegram'
  | 'kook'
  | 'webhook'
  | 'smtp'

withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 16 })
</script>

<template>
  <svg
    class="vs-icon"
    :width="size"
    :height="size"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.35"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'broadcast'">
      <circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none" />
      <path d="M5.1 10.9a4.1 4.1 0 0 1 0-5.8M10.9 5.1a4.1 4.1 0 0 1 0 5.8" />
      <path d="M2.8 13.2a7.3 7.3 0 0 1 0-10.4M13.2 2.8a7.3 7.3 0 0 1 0 10.4" />
    </template>
    <template v-else-if="name === 'bell'">
      <path d="M8 2a4 4 0 0 0-4 4v2.6L2.7 11h10.6L12 8.6V6a4 4 0 0 0-4-4Z" />
      <path d="M6.4 12.8a1.7 1.7 0 0 0 3.2 0" />
    </template>
    <template v-else-if="name === 'history'">
      <path d="M2.5 8a5.5 5.5 0 1 0 1.4-3.7" />
      <path d="M2.2 2.5v2.6h2.6" />
      <path d="M8 5v3.2l2.2 1.3" />
    </template>
    <template v-else-if="name === 'gear'">
      <circle cx="8" cy="8" r="2.2" />
      <path d="M8 1.8v1.5M8 12.7v1.5M1.8 8h1.5M12.7 8h1.5M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1" />
    </template>
    <template v-else-if="name === 'search'">
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.4 10.4 3.3 3.3" />
    </template>
    <template v-else-if="name === 'plus'">
      <path d="M8 3v10M3 8h10" />
    </template>
    <template v-else-if="name === 'refresh'">
      <path d="M13.3 8A5.3 5.3 0 1 1 11.8 4.3" />
      <path d="M12.5 2.2v2.7H9.8" />
    </template>
    <template v-else-if="name === 'sidebar'">
      <rect x="2" y="2.5" width="12" height="11" rx="1.2" />
      <path d="M6 2.5v11" />
    </template>
    <template v-else-if="name === 'sun'">
      <circle cx="8" cy="8" r="2.8" />
      <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1" />
    </template>
    <template v-else-if="name === 'moon'">
      <path d="M12.8 10.1A5.2 5.2 0 0 1 5.9 3.2a5.5 5.5 0 1 0 6.9 6.9Z" />
    </template>
    <template v-else-if="name === 'monitor'">
      <rect x="2" y="2.6" width="12" height="8.2" rx="1.2" />
      <path d="M5.5 13.4h5M8 10.8v2.6" />
    </template>
    <template v-else-if="name === 'chevron-down'">
      <path d="m4 6 4 4 4-4" />
    </template>
    <template v-else-if="name === 'chevron-right'">
      <path d="m6 4 4 4-4 4" />
    </template>
    <template v-else-if="name === 'chevron-left'">
      <path d="m10 4-4 4 4 4" />
    </template>
    <template v-else-if="name === 'calendar'">
      <rect x="3" y="4" width="10" height="10" rx="1.5" ry="1.5" />
      <path d="M8 2v2M8 14v-2M2 8h2M14 8h-2" />
    </template>
    <template v-else-if="name === 'list'">
      <path d="M4 6h8M4 10h8M4 14h4" />
    </template>
    <template v-else-if="name === 'external'">
      <path d="M9.5 2.5h4v4M13.3 2.7 7.5 8.5" />
      <path d="M12 9v3.5a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1H7" />
    </template>
    <template v-else-if="name === 'warning'">
      <path d="M8 2.2 14 13H2L8 2.2Z" />
      <path d="M8 6.2v3.1" />
      <circle cx="8" cy="11.2" r="0.65" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'error'">
      <circle cx="8" cy="8" r="5.8" />
      <path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4" />
    </template>
    <template v-else-if="name === 'check'">
      <path d="m3.2 8.4 3.1 3.1 6.5-6.8" />
    </template>
    <template v-else-if="name === 'close'">
      <path d="m4 4 8 8M12 4l-8 8" />
    </template>
    <template v-else-if="name === 'play'">
      <path d="M5 3.3 12.6 8 5 12.7V3.3Z" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'pause'">
      <path d="M5.5 3.5v9M10.5 3.5v9" stroke-width="1.8" />
    </template>
    <template v-else-if="name === 'trash'">
      <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
    </template>
    <template v-else-if="name === 'edit'">
      <path d="M11.3 2.7 13.3 4.7 5.5 12.5 2.7 13.3l.8-2.8 7.8-7.8Z" />
    </template>
    <template v-else-if="name === 'key'">
      <circle cx="5.5" cy="8" r="2.8" />
      <path d="M8.3 8h5.7M11.8 8v2.2M13.8 8v1.6" />
    </template>
    <template v-else-if="name === 'copy'">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1" />
      <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
    </template>
    <template v-else-if="name === 'lock'">
      <rect x="3.2" y="7" width="9.6" height="6.8" rx="1.2" />
      <path d="M5.4 7V5a2.6 2.6 0 0 1 5.2 0v2" />
    </template>
    <template v-else-if="name === 'sign-out'">
      <path d="M6.5 2.5H3.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3M10.5 11l3-3-3-3M13.3 8H6" />
    </template>
    <template v-else-if="name === 'download'">
      <path d="M8 2.5v7.5M5 7.5 8 10.5l3-3M2.8 13h10.4" />
    </template>
    <template v-else-if="name === 'upload'">
      <path d="M8 10.5V3M5 5.5 8 2.5l3 3M2.8 13h10.4" />
    </template>
    <template v-else-if="name === 'folder'">
      <path d="M2 4a1 1 0 0 1 1-1h3.2l1.3 1.4H13a1 1 0 0 1 1 1v6.6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4Z" />
    </template>
    <template v-else-if="name === 'live'">
      <circle cx="8" cy="8" r="3.5" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'terminal'">
      <rect x="2" y="2.8" width="12" height="10.4" rx="1.2" />
      <path d="m4.8 6.3 2.1 1.7-2.1 1.7M8.2 9.7h3" />
    </template>
    <template v-else-if="name === 'filter'">
      <path d="M2.2 3.2h11.6L9.4 8.2v4.1l-2.8 1.2V8.2L2.2 3.2Z" />
    </template>
    <template v-else-if="name === 'wecom'">
      <path d="M6.3 3.2c-2.3 0-4.1 1.6-4.1 3.6 0 1 .4 1.8 1.2 2.4l-.4 1.6 1.8-.8c.5.1.9.2 1.5.2 2.3 0 4.1-1.6 4.1-3.6S8.6 3.2 6.3 3.2Z" />
      <path d="M9.8 6.4c2.2 0 4 1.5 4 3.4 0 .9-.4 1.7-1.1 2.3l.4 1.5-1.7-.8c-.5.2-1 .2-1.6.2-2.2 0-4-1.5-4-3.3" />
    </template>
    <template v-else-if="name === 'wecom-app'">
      <rect x="2.3" y="2.8" width="11.4" height="10.4" rx="2.1" />
      <path d="M4.9 6h6.2M4.9 8.6h3.8" />
      <circle cx="11.1" cy="10.2" r="1.15" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="name === 'feishu'">
      <path d="M13.2 2.9c-3-.5-6 .6-7.8 2.9-1.3 1.6-1.7 3.6-1.3 5.7 2-.2 3.9-1.1 5.3-2.9 1.3-1.6 2.5-3.7 3.8-5.7Z" />
      <path d="M3.7 12.2 9.8 6.1M6.5 9.2h3.4M8 7.7V5.1" />
    </template>
    <template v-else-if="name === 'dingtalk'">
      <path d="M9.4 1.9 3.8 8.6h3.8l-.9 5.5 5.9-7.5H8.4l1-4.7Z" />
    </template>
    <template v-else-if="name === 'telegram'">
      <path d="M13.8 2.5 2.2 7l4.1 1.4 1.4 4.2 2.1-2.8 2.8 2 1.2-9.3Z" />
      <path d="m6.3 8.4 7.5-5.9" />
    </template>
    <template v-else-if="name === 'kook'">
      <path d="M3.2 9.3V8a4.8 4.8 0 0 1 9.6 0v1.3" />
      <rect x="2.1" y="8.8" width="2.9" height="4.2" rx="1.2" />
      <rect x="11" y="8.8" width="2.9" height="4.2" rx="1.2" />
      <path d="M11.2 12.4c-.8.8-1.9 1.1-3.2 1.1" />
    </template>
    <template v-else-if="name === 'webhook'">
      <circle cx="4" cy="4" r="1.7" />
      <circle cx="12" cy="4" r="1.7" />
      <circle cx="8" cy="12" r="1.7" />
      <path d="M5.7 4h4.6M4.4 5.7c0 2.4.9 4.5 3.6 5.1M11.6 5.7c0 2.4-.9 4.5-3.6 5.1" />
    </template>
    <template v-else-if="name === 'smtp'">
      <rect x="2.2" y="3.4" width="11.6" height="9.2" rx="1.6" />
      <path d="m2.9 4.6 5.1 4 5.1-4" />
    </template>
    <template v-else-if="name === 'book'">
      <path d="M2.5 3.4h3.9a1.6 1.6 0 0 1 1.6 1.6v8.1a1.3 1.3 0 0 0-1.3-1.2H2.5V3.4Z" />
      <path d="M13.5 3.4H9.6A1.6 1.6 0 0 0 8 5v8.1a1.3 1.3 0 0 1 1.3-1.2h4.2V3.4Z" />
    </template>
  </svg>
</template>
