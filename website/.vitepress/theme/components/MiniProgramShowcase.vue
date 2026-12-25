<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'

const card2Tab = ref<'rooms' | 'history'>('rooms')
const ganttRange = ref<'1d' | '3d' | '7d'>('3d')
const selectedRoomPlatform = ref<'all' | 'bilibili' | 'douyin' | 'douyu' | 'huya'>('all')
const selectedCookie = ref<'douyin' | 'bilibili' | 'huya' | 'douyu'>('douyin')

// Unified demo database matching homepage InterfaceShowcase & ChannelShowcase
const demoRooms = [
  {
    id: 1,
    name: '星夜观测台',
    initial: '星',
    platform: 'bilibili' as const,
    platformShort: 'B站',
    group: '天文摄影',
    title: '深空摄影后期交流 · 今晚整理猎户座星云素材',
    statusLabel: '直播中 1小时42分',
    meta: '开播 1小时42分',
    color: '#262159',
    coverBg: 'radial-gradient(circle at 68% 35%, rgba(168,85,247,.5), transparent 60%), linear-gradient(135deg, #0b1129, #262159)',
  },
  {
    id: 2,
    name: '林间电台FM',
    initial: '林',
    platform: 'douyin' as const,
    platformShort: '抖音',
    group: '音乐电台',
    title: '深夜黑胶与 Lo-Fi 歌单循环 · 伴读学习室',
    statusLabel: '直播中 54分',
    meta: '开播 54分',
    color: '#4a1b33',
    coverBg: 'radial-gradient(circle at 68% 35%, rgba(251,113,133,.5), transparent 60%), linear-gradient(135deg, #1d1022, #4a1b33)',
  },
  {
    id: 3,
    name: '硬件实验室',
    initial: '硬',
    platform: 'douyu' as const,
    platformShort: '斗鱼',
    group: '折腾硬件',
    title: 'NAS 静音风道改造实测 + 功耗曲线记录',
    statusLabel: '直播中 2小时18分',
    meta: '开播 2小时18分',
    color: '#123e52',
    coverBg: 'radial-gradient(circle at 68% 35%, rgba(56,189,248,.48), transparent 60%), linear-gradient(135deg, #0b1c26, #123e52)',
  },
  {
    id: 4,
    name: '周末下棋局',
    initial: '周',
    platform: 'huya' as const,
    platformShort: '虎牙',
    group: '棋牌休闲',
    title: '五分钟快棋复盘 · 观众挑战赛',
    statusLabel: '直播中 36分',
    meta: '开播 36分',
    color: '#4a310e',
    coverBg: 'radial-gradient(circle at 68% 35%, rgba(251,191,36,.48), transparent 60%), linear-gradient(135deg, #1f170a, #4a310e)',
  },
]

const filteredRooms = computed(() =>
  selectedRoomPlatform.value === 'all'
    ? demoRooms
    : demoRooms.filter((r) => r.platform === selectedRoomPlatform.value)
)

const cookiePlatforms = [
  { key: 'douyin' as const, name: '抖音', configured: true },
  { key: 'bilibili' as const, name: 'B站', configured: true },
  { key: 'huya' as const, name: '虎牙', configured: false },
  { key: 'douyu' as const, name: '斗鱼', configured: false },
]

// 9 weeks x 7 days matching room-history.wxml (#12866a with opacity steps)
const heatWeeks = [
  { month: '11月', cells: [0, 0.35, 0, 0.75, 1, 0, 0.55] },
  { month: '', cells: [0.55, 0, 0.75, 0, 1, 0.55, 0] },
  { month: '', cells: [0, 0.55, 1, 0, 0, 0.75, 0.35] },
  { month: '', cells: [0.75, 0, 0.55, 1, 0, 0.55, 0] },
  { month: '12月', cells: [0.35, 0.75, 0, 1, 0.75, 0, 0.55] },
  { month: '', cells: [0, 0.55, 0.75, 0, 1, 0.75, 0] },
  { month: '', cells: [0.75, 0, 1, 0.55, 0.75, 1, 0] },
  { month: '', cells: [0.55, 1, 0, 0.75, -1, -1, -1] },
]
</script>

<template>
  <div class="mp-grid">
    <!-- 1. 概览与甘特图 (pages/sessions) -->
    <figure class="mp-item">
      <div class="mp-phone">
        <div class="mp-wxbar">
          <span class="mp-wxtitle">概览</span>
          <span class="mp-capsule" aria-hidden="true">•••<i></i>◎</span>
        </div>

        <div class="mp-screen mp-sessions">
          <div class="mp-h1">概览与记录</div>

          <div class="mp-card mp-totals">
            <div><div class="mp-num">4</div><div class="mp-muted">直播中</div></div>
            <div><div class="mp-num">11</div><div class="mp-muted">监控总数</div></div>
            <div><div class="mp-num">0</div><div class="mp-muted">异常</div></div>
          </div>

          <div class="mp-sec-row">
            <span class="mp-live-dot"></span>
            <span class="mp-sec">正在直播</span>
            <span class="mp-badge">4</span>
          </div>

          <div class="mp-live-grid">
            <div class="mp-live-card">
              <div class="mp-live-cover" style="background: linear-gradient(135deg, #1b2247, #3a2b6e)">
                <span class="mp-live-pill">直播中 · 1小时42分</span>
              </div>
              <div class="mp-live-body">
                <div class="mp-live-name">
                  <span class="mp-pb p-bili">B站</span>
                  <span>星夜观测台</span>
                </div>
                <div class="mp-live-sub">深空摄影后期交流</div>
              </div>
            </div>
            <div class="mp-live-card">
              <div class="mp-live-cover" style="background: linear-gradient(135deg, #321626, #5e203e)">
                <span class="mp-live-pill">直播中 · 54分</span>
              </div>
              <div class="mp-live-body">
                <div class="mp-live-name">
                  <span class="mp-pb p-dy">抖音</span>
                  <span>林间电台FM</span>
                </div>
                <div class="mp-live-sub">深夜黑胶伴读室</div>
              </div>
            </div>
          </div>

          <div class="mp-sec" style="margin-top: 10px">开播甘特图</div>
          <div class="mp-toolbar">
            <span class="mp-pill">平台：全部 ▾</span>
            <div class="mp-range-tabs">
              <button
                v-for="r in (['1d', '3d', '7d'] as const)"
                :key="r"
                type="button"
                class="mp-rtab"
                :class="{ active: ganttRange === r }"
                @click="ganttRange = r"
              >
                {{ r === '1d' ? '1天' : r === '3d' ? '3天' : '7天' }}
              </button>
            </div>
            <span class="mp-now-btn">回到现在</span>
          </div>

          <div class="mp-gantt">
            <div class="mp-gantt-left">
              <div class="mp-gh">主播</div>
              <div class="mp-gr"><i style="background:#e24989"></i><span>星夜观测台</span></div>
              <div class="mp-gr"><i style="background:#fe6b00"></i><span>林间电台FM</span></div>
              <div class="mp-gr"><i style="background:#13a9ce"></i><span>硬件实验室</span></div>
              <div class="mp-gr"><i style="background:#f7a600"></i><span>周末下棋局</span></div>
            </div>
            <div class="mp-gantt-right">
              <div class="mp-mline" style="left: 34%"></div>
              <div class="mp-mline" style="left: 68%"></div>
              <div class="mp-cline" style="left: 86%"></div>
              <div class="mp-gh mp-ticks">
                <span style="left: 4%">12-23<br />00:00</span>
                <span style="left: 36%">12-24<br />00:00</span>
                <span style="left: 70%">12-25<br />00:00</span>
              </div>
              <div class="mp-gr mp-trow">
                <span class="mp-gbar" style="left: 22%; width: 22%; background: #e24989">跨夜观测</span>
                <span class="mp-gbar" style="left: 73%; width: 13%; background: #e24989">后期</span>
              </div>
              <div class="mp-gr mp-trow">
                <span class="mp-gbar" style="left: 45%; width: 19%; background: #fe6b00">黑胶FM</span>
                <span class="mp-gbar" style="left: 77%; width: 9%; background: #fe6b00">伴读</span>
              </div>
              <div class="mp-gr mp-trow">
                <span class="mp-gbar" style="left: 10%; width: 20%; background: #13a9ce">风道实测</span>
                <span class="mp-gbar" style="left: 66%; width: 20%; background: #13a9ce">NAS压测</span>
              </div>
              <div class="mp-gr mp-trow">
                <span class="mp-gbar" style="left: 36%; width: 16%; background: #f7a600">快棋局</span>
                <span class="mp-gbar" style="left: 78%; width: 8%; background: #f7a600">挑战</span>
              </div>
            </div>
          </div>
        </div>

        <div class="mp-tabbar">
          <span>直播间</span>
          <span class="is-on">概览</span>
          <span>设置</span>
        </div>
      </div>
      <figcaption class="mp-cap">
        <strong>概览与甘特图</strong>
        <span>在线统计、正在直播卡片与 1/3/7 天甘特图（含午夜粗线与红色当前时间线）</span>
      </figcaption>
    </figure>

    <!-- 2. 两栏直播间卡片与主播历史 (pages/rooms + pages/room-history) -->
    <figure class="mp-item">
      <div class="mp-phone">
        <div class="mp-wxbar">
          <span class="mp-wxtitle">{{ card2Tab === 'rooms' ? '直播间' : '主播历史' }}</span>
          <div class="mp-mini-switch" role="group" aria-label="切换两栏卡片或主播历史">
            <button type="button" :class="{ active: card2Tab === 'rooms' }" @click="card2Tab = 'rooms'">两栏</button>
            <button type="button" :class="{ active: card2Tab === 'history' }" @click="card2Tab = 'history'">历史</button>
          </div>
        </div>

        <!-- 1:1 WXML/WXSS rendering of pages/rooms (unified demo DB) -->
        <div v-if="card2Tab === 'rooms'" class="mp-screen mp-rooms">
          <div class="mp-rooms-head">
            <div>
              <div class="mp-h1">直播间</div>
              <div class="mp-muted">监控列表 · 点击卡片管理直播间</div>
            </div>
            <span class="mp-lastpoll">上次检测 20:15:00 ↻</span>
          </div>

          <div class="mp-rfilters">
            <button
              v-for="pf in [
                { key: 'all', label: '全部' },
                { key: 'bilibili', label: 'B站' },
                { key: 'douyin', label: '抖音' },
                { key: 'douyu', label: '斗鱼' },
                { key: 'huya', label: '虎牙' },
              ] as const"
              :key="pf.key"
              type="button"
              class="mp-fpill"
              :class="{ active: selectedRoomPlatform === pf.key }"
              @click="selectedRoomPlatform = pf.key"
            >
              {{ pf.label }}
            </button>
          </div>
          <div class="mp-rgroup">分组：全部分组 ▾</div>

          <div class="mp-room-grid">
            <div v-for="room in filteredRooms" :key="room.id" class="mp-rcard is-live">
              <div class="mp-rcover" :style="{ background: room.coverBg }">
                <div class="mp-rtopline">
                  <span class="mp-rplat" :class="`rp-${room.platform}`">{{ room.platformShort }}</span>
                  <span class="mp-rstatus"><i class="mp-rdot"></i>{{ room.statusLabel }}</span>
                </div>
              </div>
              <div class="mp-rbody">
                <div class="mp-rav" :style="{ background: room.color }">{{ room.initial }}</div>
                <div class="mp-rinfo">
                  <div class="mp-rnameline">
                    <b>{{ room.name }}</b>
                    <span>{{ room.group }}</span>
                  </div>
                  <div class="mp-rtitle">{{ room.title }}</div>
                  <div class="mp-rmeta">{{ room.meta }}</div>
                </div>
              </div>
            </div>
          </div>

          <span class="mp-fab" aria-hidden="true">+</span>
        </div>

        <!-- 1:1 WXML/WXSS rendering of pages/room-history -->
        <div v-else class="mp-screen mp-history">
          <div class="mp-card mp-hhead">
            <div class="mp-hvis">星</div>
            <div class="mp-hav">星</div>
            <div class="mp-hid">
              <div class="mp-hrow">
                <span class="mp-pb p-bili">哔哩哔哩</span>
                <span class="mp-online">直播中</span>
              </div>
              <div class="mp-hname">星夜观测台</div>
              <div class="mp-hroom">房间 21452505</div>
            </div>
            <span class="mp-copy-btn">复制链接</span>
          </div>

          <div class="mp-card mp-hctrl">
            <div class="mp-rswitch">
              <span>近7天</span>
              <span>近30天</span>
              <span class="active">全部</span>
            </div>
            <div class="mp-hstats">
              <div><small>场次</small><b>48</b></div>
              <div><small>总时长</small><b>142h</b></div>
              <div><small>场均</small><b>3.0h</b></div>
              <div><small>最长</small><b>5.1h</b></div>
            </div>
          </div>

          <div class="mp-card mp-heat">
            <div class="mp-stitle">开播规律</div>
            <div class="mp-hmap">
              <div class="mp-hwd">
                <span></span><span>周一</span><span></span><span>周三</span><span></span><span>周五</span><span></span><span>周日</span>
              </div>
              <div class="mp-hweeks">
                <div v-for="(w, wi) in heatWeeks" :key="wi" class="mp-hweek">
                  <span class="mp-hmonth">{{ w.month }}</span>
                  <span
                    v-for="(val, di) in w.cells"
                    :key="di"
                    class="mp-hcell"
                    :class="{ active: val > 0, pad: val < 0 }"
                    :style="val > 0 ? { opacity: val } : undefined"
                  ></span>
                </div>
              </div>
            </div>
            <div class="mp-hlegend">
              <span>少</span>
              <i class="mp-hcell"></i>
              <i class="mp-hcell active" style="opacity:.35"></i>
              <i class="mp-hcell active" style="opacity:.65"></i>
              <i class="mp-hcell active" style="opacity:1"></i>
              <span>多</span>
            </div>
          </div>

          <div class="mp-card mp-recs">
            <div class="mp-rechead">
              <span class="mp-stitle">直播记录</span>
              <div class="mp-vswitch">
                <span class="active">列表</span>
                <span>日历</span>
              </div>
            </div>

            <div class="mp-rec is-live">
              <div class="mp-rectop">
                <b>12-24</b><span>20:15 – 直播中</span><i class="mp-dur">1h42m</i>
              </div>
              <div class="mp-rectitle">
                <span>深空摄影后期交流</span>
                <em class="mp-lbadge">直播中</em>
              </div>
              <div class="mp-dtrack">
                <i style="left: 84%; width: 9%; background: #dc4c3e"></i>
              </div>
            </div>

            <div class="mp-rec">
              <div class="mp-rectop">
                <b>12-23</b><span>22:00 – 次日 01:40</span><i class="mp-dur">3h40m</i>
              </div>
              <div class="mp-rectitle"><span>跨午夜深空拍摄（单轨24h）</span></div>
              <div class="mp-dtrack">
                <i style="left: 0%; width: 7%; background: #12866a"></i>
                <i style="left: 91%; width: 9%; background: #12866a"></i>
              </div>
            </div>
          </div>
        </div>
        <div v-if="card2Tab === 'rooms'" class="mp-tabbar">
          <span class="is-on">直播间</span>
          <span>概览</span>
          <span>设置</span>
        </div>
      </div>
      <figcaption class="mp-cap">
        <strong>两栏卡片与主播历史</strong>
        <span>与主页同一演示库（4 在线 / 11 监控），点击右上角可切换「两栏直播间」与「主播历史（热力图+跨午夜单轨）」</span>
      </figcaption>
    </figure>

    <!-- 3. 移动端维护平台 Cookie (pages/settings) -->
    <figure class="mp-item">
      <div class="mp-phone">
        <div class="mp-wxbar">
          <span class="mp-wxtitle">设置</span>
          <span class="mp-capsule" aria-hidden="true">•••<i></i>◎</span>
        </div>

        <div class="mp-screen mp-settings">
          <div class="mp-h1">设置</div>

          <div class="mp-sec" style="margin-top: 8px">平台 Cookie 配置</div>
          <div class="mp-card">
            <div class="mp-cgrid">
              <button
                v-for="p in cookiePlatforms"
                :key="p.key"
                type="button"
                class="mp-cbtn"
                :class="selectedCookie === p.key ? 'primary' : 'secondary'"
                @click="selectedCookie = p.key"
              >
                <span class="mp-cname">{{ p.name }}</span>
                <span class="mp-cstate">
                  <i :class="{ on: p.configured }"></i>{{ p.configured ? '已配置' : '未配置' }}
                </span>
              </button>
            </div>

            <div class="mp-input mp-input-masked">••••••••••••••••••••••••••</div>

            <div class="mp-cactions">
              <span class="mp-btn primary">保存 Cookie</span>
              <span class="mp-btn danger">清空 Cookie</span>
              <span class="mp-btn secondary mp-btn-full">立即刷新直播状态</span>
            </div>
          </div>

          <div class="mp-sec">推送渠道</div>
          <div class="mp-card mp-chlist">
            <div class="mp-chrow">
              <div><b>企业微信应用消息</b><small>wecom_app</small></div>
              <div class="mp-chops"><span class="mp-testbtn">测试</span><span class="mp-sw on"><i></i></span></div>
            </div>
            <div class="mp-chrow">
              <div><b>KOOK 频道推送</b><small>kook</small></div>
              <div class="mp-chops"><span class="mp-testbtn">测试</span><span class="mp-sw on"><i></i></span></div>
            </div>
          </div>

          <div class="mp-sec">连接配置</div>
          <div class="mp-card">
            <div class="mp-cactions">
              <span class="mp-btn secondary">粘贴连接配置</span>
              <span class="mp-btn secondary">复制连接配置</span>
            </div>
          </div>
        </div>

        <div class="mp-tabbar">
          <span>直播间</span>
          <span>概览</span>
          <span class="is-on">设置</span>
        </div>
      </div>
      <figcaption class="mp-cap">
        <strong>移动端维护平台 Cookie</strong>
        <span>四平台状态一览、加密输入框更新/清空、一键刷新与通道测试开关</span>
      </figcaption>
    </figure>

    <!-- 4. Bearer 会话鉴权与 Cloudflare Access (pages/login) -->
    <figure class="mp-item">
      <div class="mp-phone">
        <div class="mp-wxbar">
          <span class="mp-wxtitle">连接服务</span>
          <span class="mp-capsule" aria-hidden="true">•••<i></i>◎</span>
        </div>

        <div class="mp-screen mp-login">
          <img :src="withBase('/miniprogram/brand.png')" alt="Live Monitor" class="mp-brand" />
          <div class="mp-h1">连接你的 Live Monitor</div>
          <div class="mp-muted" style="margin: 4px 0 12px">随时查看直播状态，所有配置保存在本机。</div>

          <div class="mp-card mp-login-card">
            <span class="mp-btn secondary mp-btn-full" style="margin-bottom: 10px">从剪贴板一键粘贴配置</span>

            <div class="mp-field">
              <span class="mp-label">后端 HTTPS 地址</span>
              <div class="mp-input">https://live.example.com</div>
            </div>

            <div class="mp-field">
              <span class="mp-label">访问密码（未启用时留空）</span>
              <div class="mp-input mp-input-masked">••••••••••••</div>
            </div>

            <div class="mp-sec" style="margin: 10px 0 6px; font-size: 12px">Cloudflare Access 服务令牌（可选）</div>

            <div class="mp-field">
              <span class="mp-label">Client ID</span>
              <div class="mp-input mp-input-muted">CF-Access-Client-Id</div>
            </div>

            <div class="mp-field">
              <span class="mp-label">Client Secret</span>
              <div class="mp-input mp-input-muted">CF-Access-Client-Secret</div>
            </div>

            <span class="mp-btn primary mp-btn-full" style="margin-top: 10px">连接</span>
          </div>
        </div>
      </div>
      <figcaption class="mp-cap">
        <strong>Bearer 鉴权与 Cloudflare Access</strong>
        <span>原生支持密码换取 Bearer 会话、Service Token 请求头与 <code>lmcfg://</code> 一键粘贴</span>
      </figcaption>
    </figure>
  </div>
</template>

<style scoped>
.mp-grid {
  margin: 20px 0 28px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px 18px;
  align-items: start;
}

.mp-item {
  margin: 0;
  display: grid;
  gap: 10px;
}

.mp-phone {
  height: 556px;
  border-radius: 22px;
  border: 1px solid var(--vp-c-divider);
  background: #f6f8f7;
  color: #1b3029;
  font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", sans-serif;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 12px 32px -18px rgba(15, 23, 42, 0.2);
}

/* Authentic WeChat MiniProgram top bar */
.mp-wxbar {
  height: 40px;
  padding: 0 12px;
  background: #f6f8f7;
  border-bottom: 1px solid #e7efea;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.mp-wxtitle {
  font-size: 13px;
  font-weight: 700;
  color: #1b3029;
}

.mp-capsule {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(27, 48, 41, 0.14);
  background: rgba(255, 255, 255, 0.78);
  font-size: 11px;
  color: #1b3029;
  letter-spacing: 0.5px;
}

.mp-capsule i {
  width: 1px;
  height: 11px;
  background: rgba(27, 48, 41, 0.18);
}

.mp-mini-switch {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  background: #e5efe9;
  gap: 2px;
}

.mp-mini-switch button {
  border: 0;
  background: transparent;
  color: #53695f;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: 999px;
  cursor: pointer;
}

.mp-mini-switch button.active {
  background: #ffffff;
  color: #12866a;
  box-shadow: 0 1px 2px rgba(18, 80, 60, 0.12);
}

.mp-screen {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 10px 11px 8px;
  font-size: 11.5px;
  line-height: 1.4;
}

.mp-real-wrap {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: #f6f8f7;
}

.mp-real-wrap img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top center;
}

.mp-tabbar {
  height: 36px;
  background: #ffffff;
  border-top: 1px solid #e5ede8;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  align-items: center;
  text-align: center;
  font-size: 10.5px;
  color: #7c8e85;
  flex-shrink: 0;
}

.mp-tabbar .is-on {
  color: #12866a;
  font-weight: 700;
}

/* Shared MiniProgram primitives from app.wxss */
.mp-h1 {
  font-size: 15.5px;
  font-weight: 700;
  color: #1b3029;
}

.mp-muted {
  color: #65766d;
  font-size: 10.5px;
}

.mp-sec {
  font-size: 12px;
  font-weight: 700;
  color: #1b3029;
  margin: 8px 0 6px;
}

.mp-card {
  background: #ffffff;
  border: 1px solid #e5ede8;
  border-radius: 11px;
  padding: 10px;
  margin-bottom: 8px;
  box-shadow: 0 3px 12px rgba(26, 55, 44, 0.035);
}

.mp-badge {
  font-size: 10px;
  padding: 1px 7px;
  border-radius: 999px;
  background: #edf3ef;
  color: #385449;
}

.mp-pb {
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 700;
  flex: none;
}

.mp-pb.p-bili { background: #e8f1ff; color: #2563eb; }
.mp-pb.p-dy { background: #ffeef1; color: #e11d48; }

.mp-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 29px;
  padding: 0 8px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 600;
}

.mp-btn.primary,
.mp-cbtn.primary {
  background: #12866a;
  color: #ffffff;
}

.mp-btn.secondary,
.mp-cbtn.secondary {
  background: #eaf5ef;
  color: #14765e;
}

.mp-btn.danger {
  background: #fff3f2;
  color: #c44c4c;
}

.mp-btn-full {
  grid-column: 1 / -1;
}

.mp-input {
  background: #f4f7f5;
  border: 1px solid #e4ebe7;
  border-radius: 7px;
  padding: 6px 9px;
  font-size: 11px;
  color: #1b3029;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-input-masked {
  letter-spacing: 1px;
  color: #51655c;
}

.mp-input-muted {
  color: #8b9d94;
}

/* Screen 1: sessions */
.mp-totals {
  margin-top: 7px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  text-align: center;
  padding: 8px 6px;
}

.mp-num {
  font-size: 18px;
  font-weight: 700;
  color: #13866a;
  line-height: 1.2;
}

.mp-sec-row {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 6px 0 5px;
}

.mp-sec-row .mp-sec {
  margin: 0;
}

.mp-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #18bc88;
}

.mp-live-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.mp-live-card {
  border: 1px solid #9edcc1;
  border-radius: 9px;
  background: #ffffff;
  overflow: hidden;
}

.mp-live-cover {
  position: relative;
  height: 54px;
}

.mp-live-pill {
  position: absolute;
  left: 5px;
  right: 5px;
  bottom: 5px;
  padding: 2px 5px;
  border-radius: 999px;
  background: rgba(8, 105, 79, 0.88);
  color: #ffffff;
  font-size: 9px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-live-body {
  padding: 6px;
}

.mp-live-name {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
}

.mp-live-sub {
  margin-top: 2px;
  font-size: 9.5px;
  color: #65766d;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-toolbar {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  margin-bottom: 7px;
}

.mp-pill,
.mp-now-btn {
  padding: 3px 7px;
  border-radius: 999px;
  font-size: 9.5px;
}

.mp-pill {
  background: #ffffff;
  color: #567066;
}

.mp-now-btn {
  background: #eaf5ef;
  color: #14765e;
  font-weight: 600;
}

.mp-range-tabs {
  display: inline-flex;
  gap: 3px;
}

.mp-rtab {
  border: 0;
  padding: 3px 7px;
  border-radius: 999px;
  background: #ffffff;
  color: #567066;
  font-size: 9.5px;
  cursor: pointer;
}

.mp-rtab.active {
  background: #d8f1e5;
  color: #08775a;
  font-weight: 700;
}

.mp-gantt {
  display: flex;
  border: 1px solid #e1ebe5;
  border-radius: 9px;
  background: #ffffff;
  overflow: hidden;
}

.mp-gantt-left {
  width: 78px;
  flex-shrink: 0;
  border-right: 1px solid #edf2ee;
}

.mp-gantt-right {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.mp-gh,
.mp-gr {
  height: 30px;
  border-bottom: 1px solid #edf2ee;
  display: flex;
  align-items: center;
  padding: 0 6px;
  font-size: 9.5px;
  color: #385449;
  gap: 4px;
}

.mp-gr:last-child {
  border-bottom: 0;
}

.mp-gr i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.mp-gr span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-ticks {
  position: relative;
}

.mp-ticks span {
  position: absolute;
  top: 5px;
  font-size: 8.5px;
  line-height: 1.25;
  color: #65766d;
}

.mp-mline {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1.5px;
  background: #b8ccc0;
}

.mp-cline {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1.5px;
  background: #e45252;
  z-index: 2;
}

.mp-trow {
  position: relative;
  padding: 0;
}

.mp-gbar {
  position: absolute;
  top: 6px;
  height: 17px;
  line-height: 17px;
  padding: 0 4px;
  border-radius: 5px;
  color: #ffffff !important;
  font-size: 8.5px;
  font-weight: 600;
  z-index: 1;
  box-shadow: 0 2px 5px rgba(18, 80, 60, 0.16);
}

/* Screen 2A: rooms.wxml two-column compact cards */
.mp-rooms {
  position: relative;
}

.mp-rooms-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
}

.mp-lastpoll {
  padding: 3px 7px;
  border-radius: 7px;
  background: #eaf5ef;
  color: #14765e;
  font-size: 9.5px;
  font-weight: 600;
  white-space: nowrap;
}

.mp-rfilters {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.mp-fpill {
  border: 0;
  padding: 3px 9px;
  border-radius: 999px;
  background: #ffffff;
  color: #65776d;
  font-size: 10px;
  cursor: pointer;
}

.mp-fpill.active {
  background: #d8f1e5;
  color: #08775a;
  font-weight: 700;
}

.mp-rgroup {
  margin: 6px 0 8px;
  font-size: 10px;
  color: #65766d;
}

.mp-room-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.mp-rcard {
  overflow: hidden;
  border: 1px solid #9edcc1;
  border-radius: 11px;
  background: #ffffff;
  box-shadow: 0 3px 10px rgba(26, 55, 44, 0.055);
}

.mp-rcover {
  position: relative;
  height: 76px;
}

.mp-rtopline {
  position: absolute;
  top: 6px;
  left: 6px;
  right: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.mp-rplat {
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 8.5px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
}

.mp-rplat.rp-bilibili { background: rgba(202, 80, 137, 0.9); }
.mp-rplat.rp-douyin { background: rgba(20, 28, 37, 0.85); }
.mp-rplat.rp-douyu { background: rgba(214, 104, 46, 0.92); }
.mp-rplat.rp-huya { background: rgba(165, 113, 35, 0.92); }

.mp-rstatus {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(8, 105, 79, 0.88);
  color: #ffffff;
  font-size: 8.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-rdot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #18bc88;
  flex-shrink: 0;
}

.mp-rbody {
  padding: 7px 7px 8px;
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.mp-rav {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  color: #ffffff;
  font-size: 10px;
  font-weight: 800;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.mp-rinfo {
  min-width: 0;
  flex: 1;
}

.mp-rnameline {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.mp-rnameline b {
  font-size: 10.5px;
  color: #18332a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-rnameline span {
  font-size: 8.5px;
  color: #65766d;
  white-space: nowrap;
}

.mp-rtitle {
  margin-top: 2px;
  font-size: 9.5px;
  line-height: 1.35;
  color: #52675d;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.mp-rmeta {
  margin-top: 3px;
  font-size: 9px;
  color: #718078;
}

.mp-fab {
  position: absolute;
  right: 12px;
  bottom: 12px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #12866a;
  color: #ffffff;
  font-size: 22px;
  font-weight: 300;
  display: grid;
  place-items: center;
  box-shadow: 0 4px 12px rgba(18, 134, 106, 0.35);
}

/* Screen 2: room-history */
.mp-hhead {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px;
}

.mp-hvis {
  width: 44px;
  height: 34px;
  border-radius: 7px;
  background: linear-gradient(135deg, #1b2247, #3a2b6e);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 16px;
  flex-shrink: 0;
}

.mp-hav {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  margin-left: -16px;
  border: 2px solid #ffffff;
  background: #12866a;
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}

.mp-hid {
  min-width: 0;
  flex: 1;
}

.mp-hrow {
  display: flex;
  align-items: center;
  gap: 5px;
}

.mp-online {
  font-size: 9.5px;
  font-weight: 700;
  color: #118263;
}

.mp-hname {
  font-size: 12.5px;
  font-weight: 700;
  color: #18332a;
}

.mp-hroom {
  font-size: 9.5px;
  color: #65766d;
}

.mp-copy-btn {
  padding: 4px 7px;
  border-radius: 6px;
  background: #12866a;
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 600;
  white-space: nowrap;
}

.mp-hctrl {
  padding: 8px 10px;
  display: grid;
  gap: 8px;
}

.mp-rswitch {
  display: inline-flex;
  justify-self: start;
  gap: 3px;
  padding: 2px;
  border-radius: 999px;
  background: #eaf2ed;
  font-size: 10px;
  color: #61756a;
}

.mp-rswitch span {
  padding: 2px 8px;
  border-radius: 999px;
}

.mp-rswitch span.active {
  background: #ffffff;
  color: #08775a;
  font-weight: 700;
}

.mp-hstats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  text-align: center;
}

.mp-hstats small {
  display: block;
  font-size: 9.5px;
  color: #65766d;
}

.mp-hstats b {
  font-size: 12px;
  color: #18332a;
}

.mp-stitle {
  font-size: 12px;
  font-weight: 700;
  color: #18332a;
}

.mp-heat {
  padding: 8px 10px;
}

.mp-hmap {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}

.mp-hwd,
.mp-hweek {
  display: grid;
  grid-template-rows: 12px repeat(7, 13px);
  gap: 3px;
  align-items: center;
  font-size: 8.5px;
  color: #65766d;
}

.mp-hweeks {
  display: flex;
  gap: 3px;
}

.mp-hmonth {
  white-space: nowrap;
}

.mp-hcell {
  display: inline-block;
  width: 13px;
  height: 13px;
  border-radius: 3px;
  background: #edf2ee;
}

.mp-hcell.active {
  background: #12866a;
}

.mp-hcell.pad {
  visibility: hidden;
}

.mp-hlegend {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 3px;
  margin-top: 5px;
  font-size: 9px;
  color: #65766d;
}

.mp-hlegend .mp-hcell {
  width: 9px;
  height: 9px;
}

.mp-recs {
  padding: 8px 10px;
}

.mp-rechead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.mp-vswitch {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  background: #eaf2ed;
  font-size: 9.5px;
  color: #61756a;
}

.mp-vswitch span {
  padding: 1px 7px;
  border-radius: 999px;
}

.mp-vswitch span.active {
  background: #ffffff;
  color: #08775a;
  font-weight: 700;
}

.mp-rec {
  padding: 6px 0;
  border-bottom: 1px solid #edf2ee;
}

.mp-rec:last-child {
  border-bottom: 0;
  padding-bottom: 2px;
}

.mp-rec.is-live {
  padding: 6px 7px;
  margin-bottom: 5px;
  border: 1px solid #f06a5f;
  border-radius: 8px;
  background: #fff4f2;
}

.mp-rectop {
  display: flex;
  align-items: baseline;
  gap: 5px;
  font-size: 9.5px;
}

.mp-rectop b {
  color: #18332a;
}

.mp-rectop span {
  flex: 1;
  color: #61756a;
}

.mp-dur {
  font-style: normal;
  font-weight: 700;
  color: #08775a;
}

.mp-rectitle {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 3px 0 4px;
  font-size: 10px;
  color: #41594e;
}

.mp-lbadge {
  font-style: normal;
  padding: 1px 5px;
  border-radius: 999px;
  background: #dc4c3e;
  color: #ffffff;
  font-size: 8.5px;
  font-weight: 700;
}

.mp-dtrack {
  position: relative;
  height: 5px;
  border-radius: 999px;
  background: #edf2ee;
  overflow: hidden;
}

.mp-dtrack i {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 999px;
}

/* Screen 3: settings */
.mp-cgrid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px;
  margin-bottom: 8px;
}

.mp-cbtn {
  border: 0;
  border-radius: 8px;
  padding: 6px 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  cursor: pointer;
}

.mp-cname {
  font-size: 10.5px;
  font-weight: 700;
}

.mp-cstate {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 8.5px;
  opacity: 0.9;
}

.mp-cstate i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #a9b7b0;
}

.mp-cstate i.on {
  background: #18bc88;
}

.mp-cactions {
  margin-top: 8px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

.mp-chlist {
  padding: 6px 10px;
}

.mp-chrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px solid #edf2ee;
}

.mp-chrow:last-child {
  border-bottom: 0;
}

.mp-chrow b {
  display: block;
  font-size: 11px;
  color: #1b3029;
}

.mp-chrow small {
  font-size: 9.5px;
  color: #65766d;
}

.mp-chops {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mp-testbtn {
  padding: 3px 7px;
  border-radius: 6px;
  background: #eaf5ef;
  color: #14765e;
  font-size: 9.5px;
  font-weight: 600;
}

.mp-sw {
  width: 28px;
  height: 16px;
  border-radius: 999px;
  background: #12866a;
  position: relative;
  display: inline-block;
}

.mp-sw i {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #ffffff;
}

/* Screen 4: login */
.mp-login {
  padding-top: 14px;
}

.mp-brand {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  margin-bottom: 8px;
  display: block;
}

.mp-login-card {
  padding: 10px 11px;
}

.mp-field {
  margin-bottom: 7px;
}

.mp-label {
  display: block;
  font-size: 10px;
  color: #51655c;
  margin-bottom: 3px;
}

/* Caption */
.mp-cap {
  display: grid;
  gap: 2px;
  padding: 0 2px;
}

.mp-cap strong {
  font-size: 13.5px;
  color: var(--vp-c-text-1);
}

.mp-cap span {
  font-size: 12px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

@media (max-width: 720px) {
  .mp-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .mp-phone {
    max-width: 360px;
    margin-inline: auto;
  }
}
</style>
