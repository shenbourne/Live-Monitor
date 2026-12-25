<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import { RELEASE } from '../../data/release'

defineProps<{
  scene: 'download' | 'install' | 'sync' | 'lmcfg'
}>()

type ExtPlatform = 'douyin' | 'bilibili' | 'huya' | 'douyu'
const activePlatform = ref<ExtPlatform>('douyin')
const checkAfterSync = ref(true)

const platformSpecs: Array<{
  key: ExtPlatform
  name: string
  dot: string
  count: number
  httpOnly: number
  fields: string[]
}> = [
  { key: 'douyin', name: '抖音', dot: '#e11d48', count: 18, httpOnly: 5, fields: ['ttwid', 'sessionid'] },
  { key: 'bilibili', name: 'B站', dot: '#2563eb', count: 14, httpOnly: 3, fields: ['SESSDATA', 'bili_jct', 'DedeUserID'] },
  { key: 'huya', name: '虎牙', dot: '#d97706', count: 11, httpOnly: 2, fields: ['yyuid', 'udb_uid'] },
  { key: 'douyu', name: '斗鱼', dot: '#ea580c', count: 12, httpOnly: 3, fields: ['acf_uid', 'acf_auth'] },
]

const currentSpec = computed(
  () => platformSpecs.find((p) => p.key === activePlatform.value) ?? platformSpecs[0],
)

const summaryText = computed(() => {
  const s = currentSpec.value
  return `${s.name}：已读取 ${s.count} 项（含 ${s.fields.map((f) => `${f} ✓`).join('、')}）`
})
</script>

<template>
  <!-- Scene 0: Standalone Direct Download Action Bar -->
  <div v-if="scene === 'download'" class="eg-dl-bar">
    <div class="eg-dl-info">
      <img :src="withBase('/icon.png')" alt="" class="eg-dl-ico" />
      <div class="eg-dl-text">
        <strong>Live-Monitor Cookie 同步扩展 {{ RELEASE.tag }}</strong>
        <span><code>{{ RELEASE.extensionZipName }}</code> · Manifest V3 · Chrome / Edge</span>
      </div>
    </div>
    <div class="eg-dl-actions">
      <a :href="RELEASE.links.extensionZip" target="_blank" rel="noreferrer" class="eg-dl-btn is-primary">
        ↓ 直接下载扩展包
      </a>
      <a :href="RELEASE.links.releasePage" target="_blank" rel="noreferrer" class="eg-dl-btn">
        查看 Release ↗
      </a>
    </div>
  </div>

  <!-- Scene 1: chrome://extensions/ MV3 Unpacked Install -->
  <figure v-else-if="scene === 'install'" class="eg-wrap">
    <div class="eg-chrome">
      <div class="eg-ch-bar">
        <div class="eg-ch-left">
          <span class="eg-ch-burger" aria-hidden="true">☰</span>
          <strong>扩展程序</strong>
        </div>
        <div class="eg-ch-search">
          <span aria-hidden="true">⌕</span>
          <span>搜索扩展程序</span>
        </div>
        <div class="eg-ch-dev is-hl">
          <span>开发者模式</span>
          <i class="eg-ch-sw" aria-hidden="true"></i>
        </div>
      </div>

      <div class="eg-ch-subbar">
        <span class="eg-ch-btn is-hl">加载已解压的扩展程序</span>
        <span class="eg-ch-btn">打包扩展程序</span>
        <span class="eg-ch-btn">更新</span>
        <span class="eg-ch-path">选择目录：<code>browser-extension/</code></span>
      </div>

      <div class="eg-ch-body">
        <div class="eg-ext-card">
          <div class="eg-ext-top">
            <img :src="withBase('/icon.png')" alt="Live-Monitor Cookie 同步" class="eg-ext-ico" />
            <div class="eg-ext-info">
              <div class="eg-ext-title">
                <strong>Live-Monitor Cookie 同步</strong>
                <span>{{ RELEASE.version }}</span>
              </div>
              <p>一键读取本机直播平台 Cookie 并通过正式 Bearer 鉴权同步至自建 Live-Monitor 实例</p>
              <div class="eg-ext-meta">
                <span>ID：lmckpfghejabcd...</span>
                <span>查看视图：<a>Service Worker</a></span>
              </div>
            </div>
          </div>
          <div class="eg-ext-foot">
            <div class="eg-ext-fbtns">
              <span class="eg-ch-btn">详细信息</span>
              <span class="eg-ch-btn">移除</span>
            </div>
            <i class="eg-ch-sw" aria-hidden="true"></i>
          </div>
        </div>
      </div>
    </div>

    <figcaption class="eg-cap">
      <strong>在 chrome://extensions/ 开启「开发者模式」并加载 browser-extension/ 目录</strong>
      <span>加载完成后可点击浏览器右上角拼图图标，将「Live-Monitor Cookie 同步」固定到工具栏。</span>
    </figcaption>
  </figure>

  <!-- Scene 2: Real popup.html Main View + Expanded Connection Config & CF Access -->
  <figure v-else-if="scene === 'sync'" class="eg-wrap">
    <div class="eg-pop-grid">
      <!-- Left: Main Popup (Platform tabs + Summary + Actions + Success status banner) -->
      <div class="eg-pop">
        <header class="eg-p-head">
          <div class="eg-p-brand">
            <img :src="withBase('/icon.png')" alt="" width="26" height="26" />
            <div>
              <strong>Live-Monitor</strong>
              <span>Cookie 同步助手 · Bearer 鉴权</span>
            </div>
          </div>
          <span class="eg-p-pill">Bearer 已就绪</span>
        </header>

        <section class="eg-p-card">
          <div class="eg-p-chead">
            <strong>选择平台</strong>
            <span class="eg-p-link">重新检测</span>
          </div>

          <div class="eg-p-tabs" role="tablist" aria-label="直播平台">
            <button
              v-for="item in platformSpecs"
              :key="item.key"
              type="button"
              role="tab"
              class="eg-p-tab"
              :class="{ 'is-active': activePlatform === item.key }"
              :aria-selected="activePlatform === item.key"
              @click="activePlatform = item.key"
            >
              <i :style="{ background: item.dot }"></i>{{ item.name }}
            </button>
          </div>

          <div class="eg-p-summary">
            <div class="eg-p-stext">{{ summaryText }}</div>
            <div class="eg-p-badges">
              <span v-for="f in currentSpec.fields" :key="f" class="eg-p-badge is-ok">{{ f }} ✓</span>
              <span class="eg-p-badge is-meta">含 HttpOnly ×{{ currentSpec.httpOnly }}</span>
            </div>
          </div>

          <label class="eg-p-chk">
            <input v-model="checkAfterSync" type="checkbox" />
            <span>同步后立即刷新检测并回读平台状态</span>
          </label>

          <div class="eg-p-actions">
            <span class="eg-p-btn is-primary">一键同步到 Live-Monitor</span>
            <span class="eg-p-btn is-secondary">复制 Header 字符串</span>
          </div>
        </section>

        <section class="eg-p-banner">
          <strong>Cookie 同步成功</strong>
          <div>{{ summaryText }}</div>
          <div>{{ currentSpec.name }}平台状态正常，已触发刷新检测。</div>
        </section>

        <div class="eg-p-collapsed">
          <span>连接配置</span>
          <span class="eg-p-tstate">已缓存 Bearer Token</span>
          <i aria-hidden="true">▾</i>
        </div>

        <footer class="eg-p-foot">
          最近同步：{{ currentSpec.name }}（{{ currentSpec.count }} 项）· 20:12:08
        </footer>
      </div>

      <!-- Right: Expanded Config Panel + Advanced Options (Bearer / Cloudflare Access) -->
      <div class="eg-pop">
        <div class="eg-p-cfg">
          <div class="eg-p-cfg-head">
            <strong>连接配置</strong>
            <span class="eg-p-tstate">已缓存 Bearer Token</span>
            <i aria-hidden="true">▴</i>
          </div>

          <div class="eg-p-cfg-body">
            <div class="eg-p-toolbar">
              <span class="eg-p-sm is-sec">从剪贴板一键粘贴</span>
              <span class="eg-p-sm is-out">复制一键配置串</span>
            </div>

            <div class="eg-p-field">
              <label>后端地址</label>
              <div class="eg-p-inp mono">https://live.example.com</div>
            </div>

            <div class="eg-p-field">
              <div class="eg-p-frow">
                <label>访问密码（方式 A Bearer 登录）</label>
                <span class="eg-p-link">清除已缓存 Token</span>
              </div>
              <div class="eg-p-inp">••••••••••••</div>
            </div>

            <div class="eg-p-adv">
              <div class="eg-p-adv-sum">▴ 高级选项：手动 Bearer Token / Cloudflare Access</div>
              <div class="eg-p-field">
                <label>手动填入 / 更新 Bearer Token（可选）</label>
                <div class="eg-p-inp is-ph">留空则使用访问密码自动登录获取</div>
              </div>
              <div class="eg-p-field">
                <label>CF-Access-Client-Id（可选）</label>
                <div class="eg-p-inp mono">a1b2c3d4e5f67890.access</div>
              </div>
              <div class="eg-p-field">
                <label>CF-Access-Client-Secret（可选）</label>
                <div class="eg-p-inp">••••••••••••••••••••••••</div>
              </div>
            </div>

            <div class="eg-p-cfg-acts">
              <span class="eg-p-btn is-secondary">保存配置</span>
              <span class="eg-p-btn is-outline">测试连接</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <figcaption class="eg-cap">
      <strong>扩展主界面（左）与展开后的连接配置及 Cloudflare Access 高级选项（右）</strong>
      <span>左图支持点击切换四平台标签查看对应关键字段；免密实例可直接点击「复制 Header 字符串」手动粘贴。</span>
    </figcaption>
  </figure>

  <!-- Scene 3: lmcfg:// Interop between Extension and WeChat Mini Program -->
  <figure v-else class="eg-wrap">
    <div class="eg-interop">
      <div class="eg-io-node">
        <div class="eg-io-tag">Chrome / Edge 扩展</div>
        <div class="eg-io-btns">
          <span class="eg-p-sm is-sec">从剪贴板一键粘贴</span>
          <span class="eg-p-sm is-out">复制一键配置串</span>
        </div>
        <div class="eg-io-toast">
          <strong>粘贴成功</strong>
          <span>已填充：后端地址、访问密码、Client ID、Client Secret</span>
        </div>
      </div>

      <div class="eg-io-mid">
        <div class="eg-io-arrow" aria-hidden="true">⇄</div>
        <div class="eg-io-bundle">
          <span>单行配置串互通</span>
          <code>lmcfg://eyJiYXNlVXJsIjoiaHR0cHM6Ly9saXZlLmV4YW1wbGUuY29tIiwi...</code>
        </div>
        <div class="eg-io-formats">
          兼容 <code>lmcfg://</code> · JSON · <code>KEY=VALUE</code> · 裸 URL
        </div>
      </div>

      <div class="eg-io-node">
        <div class="eg-io-tag is-mp">微信小程序</div>
        <div class="eg-io-mp-btns">
          <span class="eg-mp-btn">从剪贴板一键粘贴配置</span>
          <span class="eg-mp-btn is-outline">一键复制连接配置</span>
        </div>
        <div class="eg-io-fallback">
          <span>剪贴板受限时自动展开：</span>
          <div class="eg-io-fb-row">
            <code>在此粘贴连接配置</code>
            <b>解析并填充</b>
          </div>
        </div>
      </div>
    </div>

    <figcaption class="eg-cap">
      <strong>扩展与微信小程序通过 lmcfg:// 配置串双向互通</strong>
      <span>解析到 Token 或 Cloudflare Access 凭据时自动展开高级选项，仅以脱敏字段名回显填充结果。</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.eg-wrap {
  margin: 18px 0 26px;
}

/* Scene 0: Standalone Direct Download Action Bar */
.eg-dl-bar {
  margin: 14px 0 18px;
  padding: 13px 15px;
  border-radius: 13px;
  border: 1px solid rgba(79, 70, 229, 0.28);
  background: linear-gradient(135deg, rgba(79, 70, 229, 0.06), var(--vp-c-bg-soft));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.eg-dl-info {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.eg-dl-ico {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  flex-shrink: 0;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);
}

.eg-dl-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.eg-dl-text strong {
  font-size: 13.5px;
  color: var(--vp-c-text-1);
}

.eg-dl-text span {
  font-size: 11.5px;
  color: var(--vp-c-text-2);
}

.eg-dl-text code {
  font-size: 11px;
}

.eg-dl-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.eg-dl-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 7px 14px;
  border-radius: 9px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1) !important;
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none !important;
  transition: transform 0.12s ease, background 0.15s ease, border-color 0.15s ease;
}

.eg-dl-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1) !important;
}

.eg-dl-btn.is-primary {
  background: #4f46e5;
  border-color: #4f46e5;
  color: #ffffff !important;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
}

.eg-dl-btn.is-primary:hover {
  background: #4338ca;
  border-color: #4338ca;
  color: #ffffff !important;
  transform: translateY(-1px);
}

.eg-cap {
  margin-top: 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.eg-cap strong {
  color: var(--vp-c-text-1);
  font-weight: 650;
}

/* Scene 1: Chrome chrome://extensions/ */
.eg-chrome {
  border-radius: 13px;
  border: 1px solid #dadce0;
  background: #f8f9fa;
  color: #202124;
  overflow: hidden;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
  font-size: 12px;
}

:global(.dark) .eg-chrome {
  border-color: var(--vp-c-divider);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.34);
}

.eg-ch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  background: #ffffff;
  border-bottom: 1px solid #e8eaed;
  flex-wrap: wrap;
}

.eg-ch-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: #202124;
}

.eg-ch-burger {
  color: #5f6368;
  font-size: 14px;
}

.eg-ch-search {
  flex: 1;
  max-width: 240px;
  min-width: 120px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  background: #f1f3f4;
  color: #5f6368;
  font-size: 11px;
}

.eg-ch-dev {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: #202124;
}

.eg-ch-dev.is-hl {
  background: #e8f0fe;
  border: 1.5px solid #1a73e8;
  color: #1a73e8;
}

.eg-ch-sw {
  width: 28px;
  height: 15px;
  border-radius: 999px;
  background: #1a73e8;
  position: relative;
  display: inline-block;
}

.eg-ch-sw::after {
  content: '';
  position: absolute;
  top: 2px;
  right: 2px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: #ffffff;
}

.eg-ch-subbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 9px 14px;
  background: #ffffff;
  border-bottom: 1px solid #e8eaed;
}

.eg-ch-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid #dadce0;
  background: #ffffff;
  color: #1a73e8;
  font-size: 11px;
  font-weight: 600;
}

.eg-ch-btn.is-hl {
  border-color: #1a73e8;
  background: #e8f0fe;
}

.eg-ch-path {
  margin-left: auto;
  font-size: 10.5px;
  color: #5f6368;
}

.eg-ch-path code {
  color: #1a73e8;
  background: #e8f0fe;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10.5px;
}

.eg-ch-body {
  padding: 14px;
}

.eg-ext-card {
  max-width: 440px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #dadce0;
  box-shadow: 0 2px 6px rgba(60, 64, 67, 0.12);
  overflow: hidden;
}

.eg-ext-top {
  display: flex;
  gap: 12px;
  padding: 13px 14px 10px;
}

.eg-ext-ico {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  flex-shrink: 0;
}

.eg-ext-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.eg-ext-title {
  display: flex;
  align-items: baseline;
  gap: 7px;
}

.eg-ext-title strong {
  font-size: 13px;
  color: #202124;
}

.eg-ext-title span {
  font-size: 11px;
  color: #5f6368;
}

.eg-ext-info p {
  margin: 0;
  font-size: 11px;
  line-height: 1.45;
  color: #5f6368;
}

.eg-ext-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 10px;
  color: #5f6368;
}

.eg-ext-meta a {
  color: #1a73e8;
  text-decoration: none;
}

.eg-ext-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px;
  border-top: 1px solid #f1f3f4;
}

.eg-ext-fbtns {
  display: inline-flex;
  gap: 7px;
}

/* Scene 2: Real popup.css Twin Views */
.eg-pop-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: start;
}

.eg-pop {
  --p-bg: #f5f7fa;
  --p-surf: #ffffff;
  --p-sub: #f1f4f8;
  --p-bdr: #e6eaf0;
  --p-bdr-s: #d5dce6;
  --p-strong: #0f172a;
  --p-txt: #334155;
  --p-muted: #64748b;
  --p-acc: #4f46e5;
  --p-acc-soft: #eef2ff;
  --p-acc-bdr: #c7d2fe;
  --p-ok-fg: #059669;
  --p-ok-bg: #ecfdf5;
  --p-ok-bdr: #a7f3d0;

  border-radius: 13px;
  border: 1px solid var(--p-bdr-s);
  background: var(--p-bg);
  color: var(--p-txt);
  padding: 11px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.08);
  font-size: 11.5px;
}

:global(.dark) .eg-pop {
  --p-bg: #111827;
  --p-surf: #1e293b;
  --p-sub: #162032;
  --p-bdr: #334155;
  --p-bdr-s: #475569;
  --p-strong: #f1f5f9;
  --p-txt: #cbd5e1;
  --p-muted: #94a3b8;
  --p-acc: #818cf8;
  --p-acc-soft: rgba(99, 102, 241, 0.16);
  --p-acc-bdr: rgba(129, 140, 248, 0.4);
  --p-ok-fg: #34d399;
  --p-ok-bg: rgba(16, 185, 129, 0.14);
  --p-ok-bdr: rgba(16, 185, 129, 0.34);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.34);
}

.eg-p-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.eg-p-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.eg-p-brand img {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.12);
}

.eg-p-brand strong {
  display: block;
  font-size: 13.5px;
  color: var(--p-strong);
  line-height: 1.2;
}

.eg-p-brand span {
  font-size: 10px;
  color: var(--p-muted);
}

.eg-p-pill {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  color: var(--p-ok-fg);
  background: var(--p-ok-bg);
  border: 1px solid var(--p-ok-bdr);
}

.eg-p-card,
.eg-p-cfg {
  background: var(--p-surf);
  border: 1px solid var(--p-bdr);
  border-radius: 11px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.eg-p-card {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.eg-p-chead {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.eg-p-chead strong {
  font-size: 11px;
  color: var(--p-strong);
}

.eg-p-link {
  font-size: 10.5px;
  color: var(--p-acc);
  font-weight: 500;
}

.eg-p-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
}

.eg-p-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 5px 4px;
  border-radius: 7px;
  border: 1px solid var(--p-bdr);
  background: var(--p-sub);
  color: var(--p-txt);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.eg-p-tab.is-active {
  color: var(--p-acc);
  background: var(--p-acc-soft);
  border-color: var(--p-acc-bdr);
}

.eg-p-tab i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.eg-p-summary {
  background: var(--p-sub);
  border: 1px solid var(--p-bdr);
  border-radius: 8px;
  padding: 7px 8px;
}

.eg-p-stext {
  font-size: 11px;
  font-weight: 500;
  color: var(--p-strong);
}

.eg-p-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}

.eg-p-badge {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 600;
}

.eg-p-badge.is-ok {
  color: var(--p-ok-fg);
  background: var(--p-ok-bg);
  border: 1px solid var(--p-ok-bdr);
}

.eg-p-badge.is-meta {
  color: var(--p-muted);
  background: var(--p-surf);
  border: 1px solid var(--p-bdr);
}

.eg-p-chk {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  cursor: pointer;
}

.eg-p-chk input {
  accent-color: #4f46e5;
  margin: 0;
}

.eg-p-actions {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.eg-p-btn {
  display: block;
  width: 100%;
  text-align: center;
  padding: 7px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 600;
}

.eg-p-btn.is-primary {
  background: #4f46e5;
  color: #ffffff;
}

.eg-p-btn.is-secondary {
  background: var(--p-sub);
  color: var(--p-strong);
  border: 1px solid var(--p-bdr-s);
}

.eg-p-btn.is-outline {
  background: var(--p-surf);
  color: var(--p-acc);
  border: 1px solid var(--p-acc-bdr);
}

.eg-p-banner {
  border-radius: 9px;
  padding: 7px 9px;
  background: var(--p-ok-bg);
  border: 1px solid var(--p-ok-bdr);
  color: var(--p-ok-fg);
  font-size: 10.5px;
  line-height: 1.45;
}

.eg-p-banner strong {
  display: block;
  font-size: 11px;
  margin-bottom: 1px;
}

.eg-p-collapsed {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--p-surf);
  border: 1px solid var(--p-bdr);
  font-size: 11px;
  font-weight: 600;
  color: var(--p-strong);
}

.eg-p-tstate {
  margin-left: auto;
  font-size: 10px;
  font-weight: 500;
  color: var(--p-ok-fg);
}

.eg-p-collapsed i,
.eg-p-cfg-head i {
  font-style: normal;
  font-size: 10px;
  color: var(--p-muted);
}

.eg-p-foot {
  font-size: 10px;
  color: var(--p-muted);
  text-align: center;
}

/* Right Expanded Config */
.eg-p-cfg {
  overflow: hidden;
}

.eg-p-cfg-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 10px;
  font-size: 11.5px;
  color: var(--p-strong);
  border-bottom: 1px solid var(--p-bdr);
}

.eg-p-cfg-body {
  padding: 9px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.eg-p-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.eg-p-sm {
  padding: 5px 9px;
  border-radius: 7px;
  font-size: 10.5px;
  font-weight: 600;
}

.eg-p-sm.is-sec {
  background: var(--p-sub, var(--vp-c-bg-soft));
  color: var(--p-strong, var(--vp-c-text-1));
  border: 1px solid var(--p-bdr-s, var(--vp-c-divider));
}

.eg-p-sm.is-out {
  background: var(--p-surf, var(--vp-c-bg));
  color: var(--p-acc, var(--vp-c-brand-1));
  border: 1px solid var(--p-acc-bdr, rgba(79, 70, 229, 0.35));
}

.eg-p-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.eg-p-field label {
  font-size: 10px;
  font-weight: 600;
  color: var(--p-muted);
}

.eg-p-frow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.eg-p-inp {
  padding: 5px 8px;
  border-radius: 7px;
  border: 1px solid var(--p-bdr-s);
  background: var(--p-surf);
  color: var(--p-strong);
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.eg-p-inp.mono {
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
}

.eg-p-inp.is-ph {
  color: var(--p-muted);
}

.eg-p-adv {
  padding: 7px 8px;
  border-radius: 8px;
  border: 1px dashed var(--p-bdr-s);
  background: var(--p-sub);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.eg-p-adv-sum {
  font-size: 10px;
  font-weight: 700;
  color: var(--p-muted);
}

.eg-p-cfg-acts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin-top: 2px;
}

/* Scene 3: lmcfg:// Interop */
.eg-interop {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 0.95fr) minmax(0, 1fr);
  gap: 10px;
  align-items: stretch;
  padding: 12px;
  border-radius: 13px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  font-size: 11px;
}

.eg-io-node {
  padding: 10px;
  border-radius: 10px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.eg-io-tag {
  align-self: flex-start;
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(79, 70, 229, 0.12);
  color: var(--vp-c-brand-1);
  font-size: 10.5px;
  font-weight: 700;
}

.eg-io-tag.is-mp {
  background: rgba(18, 134, 106, 0.14);
  color: #12866a;
}

:global(.dark) .eg-io-tag.is-mp { color: #34d399; }

.eg-io-btns,
.eg-io-mp-btns {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.eg-io-btns .eg-p-sm {
  text-align: center;
}

.eg-io-toast {
  margin-top: auto;
  padding: 6px 8px;
  border-radius: 7px;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
  color: #059669;
  font-size: 10px;
  line-height: 1.4;
}

:global(.dark) .eg-io-toast { color: #34d399; }

.eg-io-toast strong {
  display: block;
}

.eg-io-mid {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 8px;
  text-align: center;
}

.eg-io-arrow {
  font-size: 20px;
  font-weight: 800;
  color: var(--vp-c-brand-1);
}

.eg-io-bundle {
  width: 100%;
  padding: 8px;
  border-radius: 9px;
  background: var(--vp-c-bg);
  border: 1px solid rgba(79, 70, 229, 0.35);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.eg-io-bundle span {
  font-size: 10px;
  font-weight: 700;
  color: var(--vp-c-brand-1);
}

.eg-io-bundle code {
  font-size: 9.5px;
  word-break: break-all;
  color: var(--vp-c-text-1);
  background: transparent;
  padding: 0;
}

.eg-io-formats {
  font-size: 10px;
  color: var(--vp-c-text-2);
}

.eg-io-formats code {
  font-size: 9.5px;
}

.eg-mp-btn {
  text-align: center;
  padding: 5px 8px;
  border-radius: 7px;
  background: #12866a;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 600;
}

.eg-mp-btn.is-outline {
  background: var(--vp-c-bg-soft);
  color: #12866a;
  border: 1px solid rgba(18, 134, 106, 0.4);
}

:global(.dark) .eg-mp-btn.is-outline { color: #34d399; }

.eg-io-fallback {
  margin-top: auto;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px dashed var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 9.5px;
  color: var(--vp-c-text-3);
}

.eg-io-fb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
}

.eg-io-fb-row code {
  flex: 1;
  padding: 2px 5px;
  border-radius: 4px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  font-size: 9px;
}

.eg-io-fb-row b {
  flex-shrink: 0;
  padding: 2px 6px;
  border-radius: 4px;
  background: #4f46e5;
  color: #ffffff;
  font-size: 9px;
}

@media (max-width: 720px) {
  .eg-pop-grid,
  .eg-interop {
    grid-template-columns: 1fr;
  }
}
</style>
