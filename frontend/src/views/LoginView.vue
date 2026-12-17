<script setup lang="ts">
import { ref } from 'vue'
import { api, messageFrom } from '../api/client'
import VsIcon from '../components/VsIcon.vue'

const emit = defineEmits<{ success: [] }>()
const password = ref('')
const error = ref('')
const busy = ref(false)

async function login() {
  busy.value = true
  error.value = ''
  try {
    await api('/auth/login', 'POST', { password: password.value })
    emit('success')
  } catch (failure) {
    error.value = messageFrom(failure)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="login-wrap">
    <form class="login-card" @submit.prevent="login">
      <div class="login-head">
        <span class="brand-mark" aria-hidden="true">
          <VsIcon name="bell" :size="18" />
        </span>
        <div>
          <h1>登录直播开播通知</h1>
          <p class="hint">输入访问密码以管理直播间与通知渠道</p>
        </div>
      </div>
      <div class="login-body">
        <label class="field">
          <span>访问密码</span>
          <input v-model="password" type="password" autocomplete="current-password" placeholder="请输入访问密码" required autofocus>
        </label>
        <div v-if="error" class="banner error" role="alert">
          <span class="banner-body"><VsIcon name="error" :size="15" />{{ error }}</span>
        </div>
        <button class="btn primary full" :disabled="busy">
          <span>{{ busy ? '正在登录…' : '登录' }}</span>
        </button>
      </div>
    </form>
  </div>
</template>
