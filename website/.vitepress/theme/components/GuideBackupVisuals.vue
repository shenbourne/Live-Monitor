<script setup lang="ts">
import { computed, ref } from 'vue'

defineProps<{
  scene: 'data-volume' | 'json-migration'
}>()

// Interactive toggle matching SettingsView.vue includeSecrets checkbox
const includeSecrets = ref(false)

const jsonSnippet = computed(() => {
  const secretVal = includeSecrets.value
    ? '"corpsecret": "wx_live_9f2a8c..."'
    : '"corpsecret": "***REDACTED***"'
  const cookieVal = includeSecrets.value
    ? '"douyin_cookie": "ttwid=1%7C9a8b..."'
    : '"douyin_cookie": "***REDACTED***"'
  return `{
  "version": 1,
  "include_secrets": ${includeSecrets.value},
  "settings": { ${cookieVal} },
  "streamers": [
    { "platform": "bilibili", "room_id": "21452505", "alias": "星夜观测台" }
  ],
  "channels": [
    { "id": 1, "type": "wecom_app", "name": "企业微信应用消息", ${secretVal} }
  ]
}`
})
</script>

<template>
  <!-- Scene 1: Data Directory & Fernet Secret Key Pairing -->
  <figure v-if="scene === 'data-volume'" class="gb-wrap">
    <div class="gb-panel">
      <div class="gb-head">
        <strong>宿主机 / 命名卷映射与容器 <code>/data</code> 核心文件</strong>
        <span class="gb-uid">容器权限 UID/GID 10001</span>
      </div>

      <div class="gb-mounts">
        <div class="gb-mount-pill">
          <span class="gb-tag">Docker Compose</span>
          <code>./data</code>
          <i>→</i>
          <code>/data</code>
        </div>
        <div class="gb-mount-pill">
          <span class="gb-tag is-fn">飞牛 fnOS</span>
          <code>fnos-live-monitor-data</code>
          <i>→</i>
          <code>/data</code>
        </div>
      </div>

      <div class="gb-files">
        <div class="gb-file-card">
          <div class="gb-file-title">
            <span class="gb-file-icon">DB</span>
            <div>
              <strong>live_monitor.db</strong>
              <span>SQLite 单文件数据库</span>
            </div>
          </div>
          <div class="gb-tables">
            <span>主播列表（11 个直播间）</span>
            <span>开播历史场次</span>
            <span>通知投递日志</span>
            <span class="is-enc">🔒 平台 Cookie / 渠道密钥（Fernet 密文）</span>
          </div>
        </div>

        <div class="gb-key-bridge" aria-hidden="true">
          <span>Fernet 加解密</span>
          <i>⇄</i>
        </div>

        <div class="gb-file-card is-key">
          <div class="gb-file-title">
            <span class="gb-file-icon is-key">KEY</span>
            <div>
              <strong>.secret_key</strong>
              <span>或环境变量 <code>APP_SECRET_KEY</code></span>
            </div>
          </div>
          <p class="gb-key-desc">
            未指定环境变量时自动生成于数据目录；负责加解密数据库内所有 Cookie、Webhook、Bot Token 与 SMTP 密码。
          </p>
        </div>
      </div>

      <div class="gb-compare">
        <div class="gb-cmp is-ok">
          <strong>✓ 连同密钥一起迁移</strong>
          <span>历史场次、日志、Cookie 与通知凭据完整无缝恢复，开机即监控。</span>
        </div>
        <div class="gb-cmp is-warn">
          <strong>! 仅拷贝 .db 而丢失密钥</strong>
          <span>历史与主播列表仍在，但旧密文无法解密，需重新填写渠道密钥与平台 Cookie。</span>
        </div>
      </div>
    </div>

    <figcaption class="gb-cap">
      <strong>完整数据目录结构与 Fernet 密钥绑定关系</strong>
      <span>备份 Docker <code>./data</code> 或 fnOS 命名卷 <code>fnos-live-monitor-data</code> 时，务必保证数据库与加密密钥成对迁移。</span>
    </figcaption>
  </figure>

  <!-- Scene 2: SettingsView JSON Backup Panel + 4-Step Merge Rules -->
  <figure v-else class="gb-wrap">
    <div class="gb-panel">
      <div class="gb-head">
        <strong>系统设置 · 配置备份与导入（可勾选下方复选框对比输出）</strong>
        <span class="gb-uid">version: 1</span>
      </div>

      <!-- 1:1 faithful to SettingsView.vue Config Backup panel -->
      <div class="gb-settings-row">
        <label class="gb-check-label">
          <input v-model="includeSecrets" type="checkbox" />
          <span>导出文件包含敏感凭据（Cookie / Webhook 密钥 / SMTP 密码）</span>
        </label>
        <div class="gb-btn-group">
          <span class="gb-btn is-primary">↓ 导出 JSON</span>
          <span class="gb-btn">↑ 导入 JSON</span>
        </div>
      </div>

      <div class="gb-json-box">
        <div class="gb-json-head">
          <span>{{ includeSecrets ? '含明文凭据导出（仅限受信任迁移）' : '默认脱敏导出（安全存档 / 排查分享）' }}</span>
          <span class="gb-json-badge" :class="{ 'is-secret': includeSecrets }">
            {{ includeSecrets ? 'include_secrets=true' : 'include_secrets=false' }}
          </span>
        </div>
        <pre class="gb-code"><code>{{ jsonSnippet }}</code></pre>
      </div>

      <!-- 4-Step Merge Flow -->
      <div class="gb-merge-grid">
        <div class="gb-merge-step">
          <span class="gb-step-num">01</span>
          <strong>导入前事务校验</strong>
          <span>校验版本号、渠道编号与引用关系，异常时整次事务回滚。</span>
        </div>
        <div class="gb-merge-step">
          <span class="gb-step-num">02</span>
          <strong>主播按平台+房号合并</strong>
          <span>按 <code>(platform, room_id)</code> 更新或新建，不清空已有数据。</span>
        </div>
        <div class="gb-merge-step">
          <span class="gb-step-num">03</span>
          <strong>渠道按类型+名称合并</strong>
          <span>按 <code>(type, name)</code> 匹配并自动重映射主播渠道绑定。</span>
        </div>
        <div class="gb-merge-step">
          <span class="gb-step-num">04</span>
          <strong>脱敏新渠道自动停用</strong>
          <span>防止占位符误推报错，补齐凭据后打开启停开关即可启用。</span>
        </div>
      </div>
    </div>

    <figcaption class="gb-cap">
      <strong>JSON 配置导入导出界面与合并写入策略</strong>
      <span>轻量迁移主播、渠道与监控参数而不携带海量历史记录；勾选复选框可实时预览脱敏与含凭据两种导出格式。</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.gb-wrap {
  margin: 20px 0 26px;
}

.gb-cap {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.gb-cap strong {
  color: var(--vp-c-text-1);
  font-weight: 650;
}

.gb-panel {
  border-radius: 14px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.06);
  overflow: hidden;
  font-size: 12px;
}

:global(.dark) .gb-panel {
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.3);
}

.gb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 14px;
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
  flex-wrap: wrap;
}

.gb-head strong {
  font-size: 13px;
  color: var(--vp-c-text-1);
}

.gb-uid {
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  color: var(--vp-c-text-2);
}

/* Scene 1: Mounts & Files */
.gb-mounts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 12px 14px 0;
}

.gb-mount-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 9px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  flex-wrap: wrap;
  font-size: 11px;
}

.gb-tag {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(37, 99, 235, 0.12);
  color: #2563eb;
  font-weight: 700;
  font-size: 10px;
}

.gb-tag.is-fn {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

:global(.dark) .gb-tag { color: #60a5fa; }
:global(.dark) .gb-tag.is-fn { color: #34d399; }

.gb-mount-pill code {
  font-size: 10.5px;
}

.gb-mount-pill i {
  font-style: normal;
  color: var(--vp-c-brand-1);
  font-weight: 700;
}

.gb-files {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) 74px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
}

.gb-file-card {
  padding: 11px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
}

.gb-file-card.is-key {
  border-color: rgba(245, 158, 11, 0.42);
  background: rgba(245, 158, 11, 0.06);
}

.gb-file-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.gb-file-icon {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: rgba(79, 70, 229, 0.12);
  color: var(--vp-c-brand-1);
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.gb-file-icon.is-key {
  background: rgba(245, 158, 11, 0.18);
  color: #b45309;
}

:global(.dark) .gb-file-icon.is-key { color: #fbbf24; }

.gb-file-title strong {
  display: block;
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  color: var(--vp-c-text-1);
}

.gb-file-title span {
  font-size: 10px;
  color: var(--vp-c-text-3);
}

.gb-tables {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gb-tables span {
  padding: 4px 7px;
  border-radius: 6px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  font-size: 10.5px;
  color: var(--vp-c-text-2);
}

.gb-tables span.is-enc {
  border-color: rgba(245, 158, 11, 0.4);
  color: #b45309;
  font-weight: 600;
}

:global(.dark) .gb-tables span.is-enc { color: #fbbf24; }

.gb-key-bridge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  text-align: center;
  color: var(--vp-c-brand-1);
}

.gb-key-bridge span {
  font-size: 9.5px;
  font-weight: 700;
}

.gb-key-bridge i {
  font-style: normal;
  font-size: 18px;
  font-weight: 800;
}

.gb-key-desc {
  margin: 0;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.gb-compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 0 14px 14px;
}

.gb-cmp {
  padding: 8px 10px;
  border-radius: 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gb-cmp.is-ok {
  background: rgba(16, 185, 129, 0.08);
  border: 1px solid rgba(16, 185, 129, 0.28);
}

.gb-cmp.is-warn {
  background: rgba(245, 158, 11, 0.08);
  border: 1px solid rgba(245, 158, 11, 0.3);
}

.gb-cmp strong {
  font-size: 11px;
}

.gb-cmp.is-ok strong { color: #059669; }
.gb-cmp.is-warn strong { color: #b45309; }
:global(.dark) .gb-cmp.is-ok strong { color: #34d399; }
:global(.dark) .gb-cmp.is-warn strong { color: #fbbf24; }

.gb-cmp span {
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--vp-c-text-2);
}

/* Scene 2: JSON Settings & Merge Rules */
.gb-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--vp-c-divider);
  flex-wrap: wrap;
}

.gb-check-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  cursor: pointer;
}

.gb-check-label input {
  accent-color: var(--vp-c-brand-1);
  width: 14px;
  height: 14px;
}

.gb-btn-group {
  display: inline-flex;
  gap: 7px;
}

.gb-btn {
  padding: 5px 10px;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.gb-btn.is-primary {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.gb-json-box {
  margin: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  overflow: hidden;
  background: var(--vp-c-bg-soft);
}

.gb-json-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 11px;
  border-bottom: 1px solid var(--vp-c-divider);
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.gb-json-badge {
  padding: 1px 7px;
  border-radius: 5px;
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.gb-json-badge.is-secret {
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}

:global(.dark) .gb-json-badge { color: #34d399; }
:global(.dark) .gb-json-badge.is-secret { color: #fbbf24; }

.gb-code {
  margin: 0;
  padding: 10px 12px;
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  line-height: 1.5;
  overflow-x: auto;
  color: var(--vp-c-text-1);
  background: transparent;
}

.gb-merge-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 0 14px 14px;
}

.gb-merge-step {
  padding: 9px 10px;
  border-radius: 9px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gb-step-num {
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
  font-weight: 800;
  color: var(--vp-c-brand-1);
}

.gb-merge-step strong {
  font-size: 11.5px;
  color: var(--vp-c-text-1);
}

.gb-merge-step span {
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--vp-c-text-2);
}

.gb-merge-step code {
  font-size: 10px;
}

@media (max-width: 720px) {
  .gb-mounts,
  .gb-files,
  .gb-compare,
  .gb-merge-grid {
    grid-template-columns: 1fr;
  }

  .gb-key-bridge {
    flex-direction: row;
    justify-content: center;
    gap: 6px;
  }
}
</style>
