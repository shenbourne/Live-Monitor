<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'

defineProps<{
  compact?: boolean
}>()

const zoomed = ref(false)
const qrSrc = withBase('/miniprogram/qrcode.jpg')

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && zoomed.value) {
    zoomed.value = false
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="mpqr-card" :class="{ 'is-compact': compact }">
    <button
      type="button"
      class="mpqr-code-box"
      aria-label="放大查看 Live 追播看板 微信小程序码"
      title="点击放大二维码"
      @click="zoomed = true"
    >
      <img :src="qrSrc" alt="Live 追播看板 微信小程序码" loading="lazy" />
      <span class="mpqr-zoom-hint">点击放大</span>
    </button>

    <div class="mpqr-info">
      <div class="mpqr-head">
        <span class="mpqr-wx-badge">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9.5 14.5a3.5 3.5 0 1 1 2.47-5.97L14.5 11a3.5 3.5 0 1 1-2.47 5.97" />
          </svg>
          微信小程序 · 正式版
        </span>
      </div>

      <div class="mpqr-title-row">
        <strong class="mpqr-name">Live 追播看板</strong>
      </div>

      <div class="mpqr-search-pill" aria-label="微信搜一搜 Live 追播看板">
        <span class="mpqr-search-label">微信搜一搜</span>
        <span class="mpqr-search-box">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span>Live 追播看板</span>
        </span>
      </div>

      <p class="mpqr-desc">
        微信扫一扫小程序码即可打开；填入自建后端 HTTPS 地址，或粘贴来自浏览器扩展的
        <code>lmcfg://</code> 配置串即可快速连接。
      </p>
    </div>

    <Teleport to="body">
      <div
        v-if="zoomed"
        class="mpqr-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Live 追播看板 微信小程序码"
        @click.self="zoomed = false"
      >
        <div class="mpqr-modal-card">
          <div class="mpqr-modal-head">
            <div>
              <strong>Live 追播看板</strong>
              <span>微信扫一扫打开小程序</span>
            </div>
            <button type="button" class="mpqr-modal-close" aria-label="关闭" @click="zoomed = false">
              ✕
            </button>
          </div>
          <div class="mpqr-modal-img-wrap">
            <img :src="qrSrc" alt="Live 追播看板 微信小程序码" />
          </div>
          <div class="mpqr-modal-foot">或在微信搜一搜「Live 追播看板」</div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.mpqr-card {
  margin: 20px 0 26px;
  padding: 20px 22px;
  border-radius: 18px;
  border: 1px solid var(--vp-c-divider);
  background: linear-gradient(135deg, rgba(7, 193, 96, 0.06), rgba(99, 102, 241, 0.04));
  display: grid;
  grid-template-columns: 148px minmax(0, 1fr);
  gap: 22px;
  align-items: center;
}

.mpqr-card.is-compact {
  margin: 0;
  padding: 14px 16px;
  border-radius: 16px;
  border-color: var(--lm-line, var(--vp-c-divider));
  background: var(--lm-surface, var(--vp-c-bg-soft));
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 16px;
}

.mpqr-code-box {
  position: relative;
  width: 148px;
  height: 148px;
  padding: 9px;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #ffffff;
  box-shadow: 0 10px 24px -16px rgba(15, 23, 42, 0.35);
  cursor: zoom-in;
  overflow: hidden;
  transition: transform 0.22s ease, box-shadow 0.22s ease;
}

.mpqr-card.is-compact .mpqr-code-box {
  width: 112px;
  height: 112px;
  padding: 7px;
  border-radius: 14px;
}

.mpqr-code-box:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 28px -14px rgba(7, 193, 96, 0.35);
}

.mpqr-code-box img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 8px;
}

.mpqr-zoom-hint {
  position: absolute;
  left: 50%;
  bottom: 6px;
  transform: translateX(-50%);
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.18s ease;
  pointer-events: none;
}

.mpqr-code-box:hover .mpqr-zoom-hint {
  opacity: 1;
}

.mpqr-info {
  display: grid;
  gap: 9px;
  min-width: 0;
}

.mpqr-card.is-compact .mpqr-info {
  gap: 7px;
}

.mpqr-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mpqr-wx-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(7, 193, 96, 0.13);
  color: #06a350;
  font-size: 12px;
  font-weight: 700;
}

.dark .mpqr-wx-badge {
  background: rgba(7, 193, 96, 0.2);
  color: #4ade80;
}

.mpqr-title-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.mpqr-name {
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1, var(--lm-ink));
  line-height: 1.25;
}

.mpqr-card.is-compact .mpqr-name {
  font-size: 17px;
}

.mpqr-search-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mpqr-search-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--vp-c-text-2, var(--lm-ink-sub));
}

.mpqr-search-box {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 12px;
  border-radius: 8px;
  background: #07c160;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.01em;
}

.mpqr-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--vp-c-text-2, var(--lm-ink-sub));
}

.mpqr-card.is-compact .mpqr-desc {
  font-size: 12.5px;
  line-height: 1.55;
}

.mpqr-desc code {
  font-size: 0.92em;
}

.mpqr-modal {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(10, 14, 24, 0.72);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.mpqr-modal-card {
  width: min(360px, 100%);
  border-radius: 22px;
  background: var(--vp-c-bg, #ffffff);
  border: 1px solid var(--vp-c-divider, rgba(15, 23, 42, 0.1));
  padding: 18px 20px 20px;
  box-shadow: 0 28px 64px -20px rgba(0, 0, 0, 0.45);
  display: grid;
  gap: 14px;
}

.mpqr-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.mpqr-modal-head strong {
  display: block;
  font-size: 17px;
  color: var(--vp-c-text-1);
}

.mpqr-modal-head span {
  display: block;
  font-size: 12.5px;
  color: var(--vp-c-text-2);
}

.mpqr-modal-close {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 14px;
  cursor: pointer;
}

.mpqr-modal-img-wrap {
  padding: 14px;
  border-radius: 18px;
  background: #ffffff;
  border: 1px solid rgba(15, 23, 42, 0.08);
}

.mpqr-modal-img-wrap img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 10px;
}

.mpqr-modal-foot {
  text-align: center;
  font-size: 13px;
  font-weight: 600;
  color: #06a350;
}

@media (max-width: 600px) {
  .mpqr-card,
  .mpqr-card.is-compact {
    grid-template-columns: 1fr;
    justify-items: center;
    text-align: center;
  }

  .mpqr-head,
  .mpqr-title-row,
  .mpqr-search-pill {
    justify-content: center;
  }
}
</style>
