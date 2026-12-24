<script setup lang="ts">
import { computed, ref } from 'vue'
import { RELEASE } from '../../data/release'

const hostPort = ref('8080')
const dataDir = ref('./data')
const accessPassword = ref('')
const showPassword = ref(false)
const imagePreset = ref<'latest' | 'version' | 'pinned' | 'custom'>('latest')
const customTag = ref(RELEASE.version)
const copied = ref<'' | 'env' | 'compose' | 'cmd'>('')

const safePort = computed(() => {
  const num = Number.parseInt(hostPort.value.trim(), 10)
  if (!Number.isFinite(num) || num < 1 || num > 65535) return '8080'
  return String(num)
})

const safeDataDir = computed(() => {
  const raw = dataDir.value.trim()
  return raw || './data'
})

const imageRef = computed(() => {
  if (imagePreset.value === 'latest') return `${RELEASE.dockerImage}:latest`
  if (imagePreset.value === 'version') return `${RELEASE.dockerImage}:${RELEASE.version}`
  if (imagePreset.value === 'pinned') return RELEASE.dockerPinnedImage
  const tag = customTag.value.trim() || 'latest'
  return tag.includes('/') ? tag : `${RELEASE.dockerImage}:${tag}`
})

function formatEnvValue(value: string): string {
  if (!value) return ''
  if (/[\s#"'`$\\]/.test(value)) {
    const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    return `"${escaped}"`
  }
  return value
}

const envContent = computed(() => {
  const pwd = formatEnvValue(accessPassword.value)
  return [
    `LIVE_MONITOR_IMAGE=${imageRef.value}`,
    `APP_ACCESS_PASSWORD=${pwd}`,
    'APP_SECRET_KEY=',
  ].join('\n')
})

const composeContent = computed(() => {
  const vol = `${safeDataDir.value}:/data`
  const volYaml = /[\s:#'"]/.test(vol) ? `"${vol.replace(/"/g, '\\"')}"` : vol
  return `services:
  live-monitor:
    image: \${LIVE_MONITOR_IMAGE:-${imageRef.value}}
    # build: .
    restart: unless-stopped
    ports:
      - "${safePort.value}:8080"
    volumes:
      - ${volYaml}
    environment:
      APP_ACCESS_PASSWORD: \${APP_ACCESS_PASSWORD:-}
      APP_SECRET_KEY: \${APP_SECRET_KEY:-}`
})

const initCommand = computed(() => {
  const quoted = /[\s"'$`\\]/.test(safeDataDir.value)
    ? `'${safeDataDir.value.replace(/'/g, `'\\''`)}'`
    : safeDataDir.value
  return `sudo install -d -m 0700 -o 10001 -g 10001 ${quoted}
docker compose pull
docker compose up -d`
})

async function copy(text: string, target: 'env' | 'compose' | 'cmd') {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = target
    window.setTimeout(() => {
      if (copied.value === target) copied.value = ''
    }, 1800)
  } catch {
    copied.value = ''
  }
}
</script>

<template>
  <div class="lm-gen">
    <div class="lm-gen-head">
      <div>
        <strong>交互式 Compose 配置生成器</strong>
        <p>修改下方参数实时生成可复制的 <code>.env</code> 与 <code>docker-compose.yml</code>，所有内容仅在浏览器本地生成。</p>
      </div>
    </div>

    <div class="lm-gen-form">
      <label class="lm-gen-field">
        <span>宿主机端口</span>
        <input v-model="hostPort" type="number" min="1" max="65535" placeholder="8080" />
        <small>映射到容器内部 8080 端口，默认访问 <code>http://localhost:{{ safePort }}</code></small>
      </label>

      <label class="lm-gen-field">
        <span>宿主机数据目录</span>
        <input v-model="dataDir" type="text" placeholder="./data" />
        <small>挂载到容器 <code>/data</code>，存放 SQLite 数据库与 <code>.secret_key</code></small>
      </label>

      <label class="lm-gen-field">
        <span>访问密码（可选）</span>
        <div class="lm-gen-pwd">
          <input
            v-model="accessPassword"
            :type="showPassword ? 'text' : 'password'"
            placeholder="留空则默认免登录"
            autocomplete="off"
          />
          <button type="button" class="lm-gen-mini" @click="showPassword = !showPassword">
            {{ showPassword ? '隐藏' : '显示' }}
          </button>
        </div>
        <small>公网部署建议填写并配合 HTTPS 反向代理；填写后将接管 Web 设置里的密码字段</small>
      </label>

      <div class="lm-gen-field">
        <span>镜像标签</span>
        <div class="lm-gen-chips">
          <button
            type="button"
            :class="{ active: imagePreset === 'latest' }"
            @click="imagePreset = 'latest'"
          >
            latest（最新稳定）
          </button>
          <button
            type="button"
            :class="{ active: imagePreset === 'version' }"
            @click="imagePreset = 'version'"
          >
            {{ RELEASE.version }}
          </button>
          <button
            type="button"
            :class="{ active: imagePreset === 'pinned' }"
            @click="imagePreset = 'pinned'"
          >
            锁定摘要
          </button>
          <button
            type="button"
            :class="{ active: imagePreset === 'custom' }"
            @click="imagePreset = 'custom'"
          >
            自定义
          </button>
        </div>
        <input
          v-if="imagePreset === 'custom'"
          v-model="customTag"
          type="text"
          placeholder="例如 1.5 或 my-registry/live-monitor:1.5.0"
          style="margin-top: 6px"
        />
      </div>
    </div>

    <div class="lm-gen-outputs">
      <div class="lm-gen-block">
        <div class="lm-gen-bar">
          <span>.env</span>
          <button type="button" class="lm-gen-copy" @click="copy(envContent, 'env')">
            {{ copied === 'env' ? '已复制' : '复制 .env' }}
          </button>
        </div>
        <pre><code>{{ envContent }}</code></pre>
      </div>

      <div class="lm-gen-block">
        <div class="lm-gen-bar">
          <span>docker-compose.yml</span>
          <button type="button" class="lm-gen-copy" @click="copy(composeContent, 'compose')">
            {{ copied === 'compose' ? '已复制' : '复制 Compose' }}
          </button>
        </div>
        <pre><code>{{ composeContent }}</code></pre>
      </div>

      <div class="lm-gen-block">
        <div class="lm-gen-bar">
          <span>Linux 宿主机启动命令（含 UID/GID 10001 目录权限）</span>
          <button type="button" class="lm-gen-copy" @click="copy(initCommand, 'cmd')">
            {{ copied === 'cmd' ? '已复制' : '复制命令' }}
          </button>
        </div>
        <pre><code>{{ initCommand }}</code></pre>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lm-gen {
  margin: 20px 0 24px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  overflow: hidden;
}

.lm-gen-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-alt);
}

.lm-gen-head strong {
  display: block;
  font-size: 15px;
  color: var(--vp-c-text-1);
}

.lm-gen-head p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.lm-gen-form {
  padding: 18px 20px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.lm-gen-field {
  display: grid;
  gap: 6px;
  align-content: start;
}

.lm-gen-field > span {
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.lm-gen-field input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 13.5px;
  font-family: var(--vp-font-family-mono);
}

.lm-gen-field input:focus {
  outline: none;
  border-color: var(--vp-c-brand-1);
}

.lm-gen-field small {
  font-size: 12px;
  color: var(--vp-c-text-2);
  line-height: 1.5;
}

.lm-gen-pwd {
  display: flex;
  gap: 6px;
}

.lm-gen-mini {
  flex-shrink: 0;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  cursor: pointer;
}

.lm-gen-mini:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.lm-gen-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lm-gen-chips button {
  padding: 6px 11px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.lm-gen-chips button.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.lm-gen-outputs {
  padding: 0 20px 20px;
  display: grid;
  gap: 12px;
}

.lm-gen-block {
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-code-block-bg);
  overflow: hidden;
}

.lm-gen-bar {
  padding: 8px 14px;
  border-bottom: 1px solid var(--vp-c-divider);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  color: var(--vp-c-text-2);
}

.lm-gen-copy {
  padding: 4px 10px;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 12px;
  cursor: pointer;
}

.lm-gen-copy:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.lm-gen-block pre {
  margin: 0;
  padding: 14px;
  overflow-x: auto;
  font-size: 13px;
  line-height: 1.65;
  color: var(--vp-c-text-1);
}

@media (max-width: 720px) {
  .lm-gen-form {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
