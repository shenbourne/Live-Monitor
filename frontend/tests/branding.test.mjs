import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const frontendRoot = fileURLToPath(new URL('..', import.meta.url))
const read = (relativePath) => fs.readFileSync(path.join(frontendRoot, relativePath), 'utf8')

const indexHtml = read('index.html')
const app = read('src/App.vue')
const loginView = read('src/views/LoginView.vue')

test('browser tab title uses the unified monitor branding', () => {
  assert.match(indexHtml, /<title>直播监控 · Live Monitor<\/title>/)
  assert.doesNotMatch(indexHtml, /直播开播通知/)
})

test('app header shows the monitor brand while keeping the platform subtitle', () => {
  const brand = app.match(/<span class="brand-copy">([\s\S]*?)<\/span>/)?.[1] ?? ''
  assert.match(brand, /<strong>直播监控<\/strong>/)
  assert.match(brand, /<small>B站 · 抖音 · 斗鱼 · 虎牙<\/small>/)
  assert.doesNotMatch(brand, /直播开播通知/)
})

test('login heading uses the same monitor branding', () => {
  assert.match(loginView, /<h1>登录直播监控<\/h1>/)
  assert.doesNotMatch(loginView, /直播开播通知/)
})

test('no frontend runtime or static asset keeps the retired title', () => {
  const roots = ['index.html', 'public', 'src'].map((entry) => path.join(frontendRoot, entry))
  const files = []

  const collect = (target) => {
    const stat = fs.statSync(target)
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(target)) collect(path.join(target, entry))
    } else {
      files.push(target)
    }
  }

  roots.forEach(collect)
  for (const file of files) {
    assert.doesNotMatch(
      fs.readFileSync(file, 'utf8'),
      /直播开播通知/,
      `retired title found in ${path.relative(frontendRoot, file)}`,
    )
  }
})
