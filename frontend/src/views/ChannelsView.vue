<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { channelTypes, eventNames, showDate, type Channel, type Delivery } from '../types'
import ChannelModal from '../components/ChannelModal.vue'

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
  <section class="stack page">
    <div class="heading-row"><h1>通知渠道</h1><button class="primary" @click="edit()">＋ 添加渠道</button></div>
    <p v-if="error" class="message error" role="alert">{{ error }}</p>
    <p v-if="result" class="message success" role="status">{{ result }}</p>
    <p v-if="loading" class="panel empty">正在加载渠道…</p>
    <p v-else-if="!channels.length" class="panel empty">还没有通知渠道。</p>
    <div v-else class="stack small">
      <article v-for="channel in channels" :key="channel.id" class="panel list-row">
        <div>
          <div class="action-row"><strong>{{ channel.name }}</strong><span class="status">{{ channelTypes[channel.type] }}</span>
            <span class="status" :class="{ green: channel.enabled }">{{ channel.enabled ? '已启用' : '已停用' }}</span>
          </div>
          <small class="muted">{{ channel.events.map(event => eventNames[event]).join(' · ') || '未订阅事件' }}</small>
        </div>
        <div class="action-row">
          <button :disabled="pending === channel.id" @click="apply(channel, 'test')">{{ pending === channel.id ? '处理中…' : '测试发送' }}</button>
          <button class="quiet" @click="edit(channel)">编辑</button>
          <button class="quiet" :disabled="pending === channel.id" @click="apply(channel, 'toggle')">{{ channel.enabled ? '停用' : '启用' }}</button>
          <button class="quiet danger-text" :disabled="pending === channel.id" @click="apply(channel, 'delete')">删除</button>
        </div>
      </article>
    </div>
    <div class="heading-row"><h2>最近推送日志</h2><button @click="offset = 0; loadLogs()">刷新日志</button></div>
    <div class="panel table-wrap">
      <table>
        <thead><tr><th>时间</th><th>渠道</th><th>主播</th><th>事件</th><th>结果</th><th>耗时</th><th>详情</th></tr></thead>
        <tbody>
          <tr v-for="log in logs" :key="log.id">
            <td>{{ showDate(log.created_at) }}</td><td>{{ log.channel_name }}</td><td>{{ log.streamer_name || '—' }}</td>
            <td>{{ eventNames[log.event_type] }}</td><td :class="log.status === 'success' ? 'green' : 'danger-text'">
              {{ log.status === 'success' ? '成功' : '失败' }} · {{ log.attempt }}
            </td><td>{{ log.duration_ms }} ms</td><td>{{ log.error_message || '—' }}</td>
          </tr>
          <tr v-if="!logs.length"><td colspan="7" class="table-empty">当前没有投递日志</td></tr>
        </tbody>
      </table>
    </div>
    <div class="action-row footer-actions" v-if="offset || logs.length === limit">
      <button :disabled="!offset" @click="offset -= limit; loadLogs()">上一页</button>
      <button :disabled="logs.length < limit" @click="offset += limit; loadLogs()">下一页</button>
    </div>
    <ChannelModal v-if="modal" :channel="editing" @close="modal = false" @saved="modal = false; load()" />
  </section>
</template>
