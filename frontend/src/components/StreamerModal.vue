<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, messageFrom } from '../api/client'
import { platforms, type Channel, type Platform, type Streamer, type Target } from '../types'
import PlatformBadge from './PlatformBadge.vue'

const props = defineProps<{ streamer?: Streamer; channels: Channel[] }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const dialog = ref<HTMLDialogElement>()
const input = ref(props.streamer?.room_url ?? '')
const platform = ref<Platform | ''>(props.streamer?.platform ?? '')
const alias = ref(props.streamer?.alias ?? '')
const group = ref(props.streamer?.group_name ?? '')
const enabled = ref(props.streamer?.enabled ?? true)
const notify = ref(props.streamer?.notify_enabled ?? true)
const bindings = ref([...props.streamer?.channel_ids ?? []])
const resolved = ref<Target>()
const error = ref('')
const busy = ref<'resolve' | 'save' | ''>('')

onMounted(() => dialog.value?.showModal())

async function resolveTarget() {
  if (!input.value.trim()) {
    error.value = '请输入直播间链接或房号'
    return
  }
  error.value = ''
  resolved.value = undefined
  busy.value = 'resolve'
  try {
    resolved.value = await api<Target>('/streamers/resolve', 'POST', {
      raw_input: input.value.trim(), platform: platform.value || null,
    })
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    busy.value = ''
  }
}

async function save() {
  busy.value = 'save'
  error.value = ''
  const id = props.streamer?.id
  const editable = {
    alias: alias.value.trim() || null, group_name: group.value.trim() || null,
    enabled: enabled.value, notify_enabled: notify.value, channel_ids: bindings.value,
  }
  const sameTarget = id && input.value.trim() === props.streamer?.room_url && platform.value === props.streamer.platform
  const target = sameTarget ? {} : resolved.value ?? { raw_input: input.value.trim(), platform: platform.value || null }
  try {
    await api(`/streamers${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', { ...target, ...editable })
    emit('saved')
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <dialog ref="dialog" class="modal" aria-labelledby="streamer-heading" @cancel.prevent="$emit('close')">
    <form class="stack" @submit.prevent="save">
      <div class="heading-row">
        <h2 id="streamer-heading">{{ streamer ? '编辑主播' : '添加主播' }}</h2>
        <button type="button" class="quiet" aria-label="关闭" @click="$emit('close')">✕</button>
      </div>
      <div class="form-grid">
        <label>平台
          <select v-model="platform" :disabled="!!busy" @change="resolved = undefined">
            <option value="">根据链接识别</option>
            <option v-for="(label, key) in platforms" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>直播间链接或房号<input v-model="input" required maxlength="2048" :disabled="!!busy" @input="resolved = undefined"></label>
      </div>
      <div class="action-row">
        <button type="button" :disabled="!!busy" @click="resolveTarget">{{ busy === 'resolve' ? '正在解析…' : '解析链接' }}</button>
        <span v-if="resolved" class="resolved"><PlatformBadge :platform="resolved.platform" /> {{ resolved.nickname || resolved.room_id }}</span>
      </div>
      <div class="form-grid">
        <label>备注<input v-model="alias" maxlength="200"></label>
        <label>分组<input v-model="group" maxlength="100"></label>
      </div>
      <div class="action-row">
        <label class="checkbox"><input v-model="enabled" type="checkbox">启用监控</label>
        <label class="checkbox"><input v-model="notify" type="checkbox">启用通知</label>
      </div>
      <fieldset v-if="channels.length && notify">
        <legend>指定通知渠道</legend>
        <p class="muted">未选择时，使用所有已启用且订阅当前事件的渠道。</p>
        <div class="action-row">
          <label v-for="channel in channels" :key="channel.id" class="checkbox">
            <input v-model="bindings" type="checkbox" :value="channel.id">{{ channel.name }}{{ channel.enabled ? '' : '（已停用）' }}
          </label>
        </div>
      </fieldset>
      <p v-if="error" class="message error" role="alert">{{ error }}</p>
      <footer class="action-row footer-actions">
        <button type="button" @click="$emit('close')">取消</button>
        <button class="primary" :disabled="!!busy">{{ busy === 'save' ? '正在保存…' : '保存' }}</button>
      </footer>
    </form>
  </dialog>
</template>
