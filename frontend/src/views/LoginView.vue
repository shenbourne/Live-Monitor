<script setup lang="ts">
import { ref } from 'vue'
import { api, messageFrom } from '../api/client'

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
  <form class="panel login stack" @submit.prevent="login">
    <h1>登录直播监控</h1>
    <label>访问密码<input v-model="password" type="password" autocomplete="current-password" required autofocus></label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button class="primary" :disabled="busy">{{ busy ? '正在登录…' : '登录' }}</button>
  </form>
</template>
