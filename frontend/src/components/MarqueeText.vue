<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, onUpdated, ref } from 'vue'

const props = withDefaults(defineProps<{ direction?: 'horizontal' | 'vertical' }>(), {
  direction: 'horizontal',
})

const outer = ref<HTMLElement>()
const inner = ref<HTMLElement>()
const overflowPx = ref(0)
let observer: ResizeObserver | undefined

function measure() {
  if (!outer.value || !inner.value) return
  const diff = props.direction === 'vertical'
    ? Math.ceil(inner.value.scrollHeight - outer.value.clientHeight)
    : Math.ceil(inner.value.scrollWidth - outer.value.clientWidth)
  overflowPx.value = diff > 2 ? diff : 0
}

const marqueeStyle = computed(() => {
  if (!overflowPx.value) return undefined
  if (props.direction === 'vertical') {
    const shift = overflowPx.value + 10
    const duration = Math.max(3.0, Math.min(12, shift / 24 + 1.6))
    return {
      '--marquee-shift': `${shift}px`,
      '--marquee-duration': `${duration.toFixed(2)}s`,
    }
  }
  const shift = overflowPx.value + 28
  const duration = Math.max(2.8, Math.min(14, shift / 48 + 1.4))
  return {
    '--marquee-shift': `${shift}px`,
    '--marquee-duration': `${duration.toFixed(2)}s`,
  }
})

onMounted(() => {
  void nextTick(measure)
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    if (outer.value) observer.observe(outer.value)
    if (inner.value) observer.observe(inner.value)
  }
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(measure)
  }
})

onUpdated(() => {
  void nextTick(measure)
})

onUnmounted(() => {
  observer?.disconnect()
})
</script>

<template>
  <div
    ref="outer"
    class="marquee-box"
    :class="{
      'is-vertical': direction === 'vertical',
      'is-overflow': overflowPx > 0,
    }"
    :style="marqueeStyle"
  >
    <div ref="inner" :class="direction === 'vertical' ? 'marquee-track-v' : 'marquee-track'">
      <slot />
    </div>
  </div>
</template>
