<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { channelTypes, eventNames, showDate, type Channel, type Delivery } from '../types'
import ChannelModal from '../components/ChannelModal.vue'
import VsIcon from '../components/VsIcon.vue'

const channels = ref<Channel[]>([])
const logs = ref<Delivery[]>([])
const error = ref('')
const result = ref('')
const editing = ref<Channel>()
const modal = ref(false)
const pending = ref<number>()
const loading = ref(true)
const offset = ref(0)
const limit = 50

async function loadLogs() {
  try {
    logs.value = await api<Delivery[]>(`/notification-logs?limit=${limit}&offset=${offset.value}`)
  } catch (failure) {
    error.value = messageFrom(failure)
  }
}

async function load() {
  try {
    channels.value = await api<Channel[]>('/channels')
    await loadLogs()
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    loading.value = false
  }
}

function edit(channel?: Channel) {
  editing.value = channel
  modal.value = true
}

async function apply(channel: Channel, action: 'test' | 'toggle' | 'delete') {
  if (action === 'delete' && !window.confirm(`删除通知渠道「${channel.name}」？`)) return
  pending.value = channel.id
  error.value = ''
  result.value = ''
  try {
    const base = `/channels/${channel.id}`
    if (action === 'test') {
      const delivery = await api<{ success: boolean; attempts: number; error_message: string | null }>(`${base}/test`, 'POST')
      if (delivery.success) result.value = `「${channel.name}」测试发送成功（第 ${delivery.attempts} 次尝试）`
      else error.value = `「${channel.name}」测试发送失败。${delivery.error_message ?? ''}`
      offset.value = 0
    } else if (action === 'toggle') {
      await api(base, 'PUT', { enabled: !channel.enabled })
    } else {
      await api(base, 'DELETE')
    }
    await load()
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    pending.value = undefined
  }
}

onMounted(load)
</script>

<template>
  <section class="stack">
    <div class="page-head">
      <div>
        <div class="row-inline">
          <h1 class="page-title">通知渠道</h1>
          <span class="section-count">{{ channels.length }}</span>
        </div>
        <p class="page-subtitle">配置开播、下播或标题变更时的消息推送渠道与投递记录</p>
      </div>
      <button type="button" class="btn primary" @click="edit()">
        <VsIcon name="plus" :size="14" />
        <span>添加渠道</span>
      </button>
    </div>

    <div v-if="error" class="banner error" role="alert">
      <span class="banner-body"><VsIcon name="error" :size="14" />{{ error }}</span>
    </div>
    <div v-if="result" class="banner success" role="status">
      <span class="banner-body"><VsIcon name="check" :size="14" />{{ result }}</span>
    </div>

    <div v-if="loading" class="empty-state">正在加载渠道…</div>
    <div v-else-if="!channels.length" class="empty-state">
      <VsIcon name="bell" :size="24" />
      <h2>还没有配置通知渠道</h2>
      <p class="hint">支持企业微信、飞书、钉钉、Telegram Bot、通用 Webhook 与 SMTP 邮件。</p>
      <button type="button" class="btn primary" @click="edit()">
        <VsIcon name="plus" :size="13" />
        <span>添加第一个渠道</span>
      </button>
    </div>

    <div v-else class="panel">
      <div class="panel-header">
        <h2><VsIcon name="bell" :size="14" />已配置渠道</h2>
        <span class="mono hint">{{ channels.filter(c => c.enabled).length }} / {{ channels.length }} 启用</span>
      </div>
      <article v-for="channel in channels" :key="channel.id" class="channel-row">
        <div class="offline-main">
          <div class="row-inline">
            <strong class="streamer-title-name">{{ channel.name }}</strong>
            <span class="tag">{{ channelTypes[channel.type] }}</span>
            <span class="tag" :class="{ live: channel.enabled }">{{ channel.enabled ? '已启用' : '已停用' }}</span>
          </div>
          <span class="hint">
            订阅事件：{{ channel.events.map(event => eventNames[event]).join(' · ') || '未订阅事件' }}
          </span>
        </div>

        <div class="row-inline">
          <button type="button" class="btn sm" :disabled="pending === channel.id" @click="apply(channel, 'test')">
            <VsIcon name="play" :size="11" />
            <span>{{ pending === channel.id ? '处理中…' : '测试发送' }}</span>
          </button>
          <button type="button" class="btn ghost sm" @click="edit(channel)">
            <VsIcon name="edit" :size="12" />
            <span>编辑</span>
          </button>
          <button type="button" class="btn ghost sm" :disabled="pending === channel.id" @click="apply(channel, 'toggle')">
            {{ channel.enabled ? '停用' : '启用' }}
          </button>
          <button type="button" class="btn ghost sm danger" :disabled="pending === channel.id" @click="apply(channel, 'delete')">
            删除
          </button>
        </div>
      </article>
    </div>

    <!-- Output / Delivery Logs -->
    <div class="panel">
      <div class="panel-header">
        <h2><VsIcon name="history" :size="15" />推送投递日志</h2>
        <button type="button" class="btn sm" @click="offset = 0; loadLogs()">
          <VsIcon name="refresh" :size="12" />
          <span>刷新日志</span>
        </button>
      </div>
      <div class="table-wrap">
        <table class="vs-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>渠道</th>
              <th>主播</th>
              <th>事件</th>
              <th>结果</th>
              <th>耗时</th>
              <th>详情</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in logs" :key="log.id">
              <td class="mono">{{ showDate(log.created_at) }}</td>
              <td>{{ log.channel_name }}</td>
              <td>{{ log.streamer_name || '—' }}</td>
              <td><span class="tag">{{ eventNames[log.event_type] }}</span></td>
              <td>
                <span class="tag" :class="log.status === 'success' ? 'live' : 'danger'">
                  {{ log.status === 'success' ? '成功' : '失败' }} · #{{ log.attempt }}
                </span>
              </td>
              <td class="mono">{{ log.duration_ms }} ms</td>
              <td class="hint">{{ log.error_message || '—' }}</td>
            </tr>
            <tr v-if="!logs.length">
              <td colspan="7" class="table-empty">当前没有投递日志</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="offset || logs.length === limit" class="row-inline" style="justify-content: flex-end">
      <button type="button" class="btn sm" :disabled="!offset" @click="offset -= limit; loadLogs()">上一页</button>
      <button type="button" class="btn sm" :disabled="logs.length < limit" @click="offset += limit; loadLogs()">下一页</button>
    </div>

    <ChannelModal v-if="modal" :channel="editing" @close="modal = false" @saved="modal = false; load()" />
  </section>
</template>
