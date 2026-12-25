<script setup lang="ts">
defineProps<{
  channel: 'wecom' | 'feishu' | 'dingtalk' | 'telegram' | 'kook' | 'webhook' | 'smtp'
}>()
</script>

<template>
  <!-- 1. 企业微信群机器人 -->
  <figure v-if="channel === 'wecom'" class="ncg-wrap">
    <div class="ncg-two">
      <!-- Left: 企业微信群聊右侧抽屉「聊天信息」 -->
      <div class="ncg-win is-light">
        <div class="ncg-win-head">
          <strong>企业微信 · 聊天信息</strong>
          <span>右上角 ···</span>
        </div>
        <div class="ncg-wc-drawer">
          <div class="ncg-wc-row"><span>群聊名称</span><small>开播提醒群 ›</small></div>
          <div class="ncg-wc-row"><span>群管理</span><small>›</small></div>
          <div class="ncg-wc-row"><span>消息免打扰</span><i class="ncg-sw"></i></div>
          <div class="ncg-wc-row is-hl">
            <span>添加群机器人</span>
            <small>›</small>
          </div>
          <div class="ncg-wc-row is-dim"><span>查看群成员日程</span><small>›</small></div>
        </div>
      </div>

      <!-- Right: 创建成功后的 Webhook 地址窗口 -->
      <div class="ncg-win is-light">
        <div class="ncg-wc-done">
          <div class="ncg-wc-bot-ava">
            <span aria-hidden="true">🤖</span>
            <i>✓</i>
          </div>
          <strong>已添加 直播监控助手，配置 Webhook 后可推送消息到群</strong>
          <div class="ncg-wc-urlbox">
            <span>Webhook 地址：</span>
            <code>https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=693a91f6-7xxx-4bc4-97a0-0ec2sifa5aaa</code>
          </div>
          <div class="ncg-wc-links">
            <b>复制地址</b>
            <i>|</i>
            <span>配置说明</span>
          </div>
        </div>
      </div>
    </div>

    <div class="ncg-lm-strip">
      <span class="ncg-lm-badge">Live Monitor 表单</span>
      <span>渠道类型：<b>企业微信群机器人</b></span>
      <span>Webhook URL：<code>粘贴上方地址</code></span>
      <span>消息样式：<b>卡片（推荐）</b></span>
    </div>

    <figcaption class="ncg-cap">
      <strong>企业微信群机器人获取 Webhook 路径</strong>
      <span>仅限内部群聊；创建后点击「复制地址」并粘贴到 Live Monitor 渠道表单的 <code>Webhook URL</code> 字段。</span>
    </figcaption>
  </figure>

  <!-- 2. 飞书群机器人 -->
  <figure v-else-if="channel === 'feishu'" class="ncg-wrap">
    <div class="ncg-two">
      <!-- Left: 飞书客户端「第二步：配置 webhook」深色/标准弹窗 -->
      <div class="ncg-fs-modal">
        <div class="ncg-fs-top">
          <span aria-hidden="true">‹</span>
          <div class="ncg-fs-ico" aria-hidden="true">🤖</div>
          <span aria-hidden="true">✕</span>
        </div>
        <div class="ncg-fs-title">
          <strong>第二步：配置 webhook</strong>
          <span>复制以下地址，在外部系统中完成 webhook 设置</span>
        </div>

        <div class="ncg-fs-row">
          <label>webhook 地址</label>
          <div class="ncg-fs-ctrl">
            <div class="ncg-fs-input-row">
              <span class="ncg-fs-inp">https://open.feishu.cn/open-apis/bot/v2/hook/9b7a4...</span>
              <span class="ncg-fs-btn">复制</span>
            </div>
            <span class="ncg-fs-warn">请保管好此 webhook 地址，避免公开泄露。</span>
          </div>
        </div>

        <div class="ncg-fs-row">
          <label>安全设置</label>
          <div class="ncg-fs-ctrl">
            <span class="ncg-fs-chk">☐ 自定义关键词</span>
            <span class="ncg-fs-chk">☐ IP 白名单</span>
            <span class="ncg-fs-chk is-on">☑ 签名校验</span>
            <div class="ncg-fs-input-row">
              <span class="ncg-fs-inp">IV9x8mKp2Lq7wR5tYn...</span>
              <span class="ncg-fs-btn is-muted">重置</span>
              <span class="ncg-fs-btn">复制</span>
            </div>
          </div>
        </div>

        <div class="ncg-fs-foot">
          <span class="ncg-fs-primary">完成</span>
        </div>
      </div>

      <!-- Right: Live Monitor 飞书表单 -->
      <div class="ncg-lm-card">
        <div class="ncg-lm-chead">
          <strong>Live Monitor · 添加通知渠道</strong>
          <span class="ncg-lm-pill">飞书</span>
        </div>
        <div class="ncg-lm-fields">
          <div class="ncg-f"><label>渠道名称</label><div>个人飞书群</div></div>
          <div class="ncg-f">
            <label>Webhook URL *</label>
            <div class="mono">https://open.feishu.cn/open-apis/bot/v2/hook/9b7a4...</div>
          </div>
          <div class="ncg-f">
            <label>加签密钥（开启签名校验时填写）</label>
            <div class="mono">IV9x8mKp2Lq7wR5tYn...</div>
          </div>
          <div class="ncg-f"><label>消息样式</label><div>卡片（推荐） ▾</div></div>
        </div>
        <div class="ncg-lm-tip">
          勾选飞书「签名校验」时，需将生成的密钥同步填入「加签密钥」；未勾选则留空。
        </div>
      </div>
    </div>

    <figcaption class="ncg-cap">
      <strong>飞书群设置 → 群机器人 → 添加自定义机器人与签名校验</strong>
      <span>复制弹窗内的 <code>webhook 地址</code> 与勾选「签名校验」后显示的密钥，对应填入 Live Monitor 即可。</span>
    </figcaption>
  </figure>

  <!-- 3. 钉钉群机器人 -->
  <figure v-else-if="channel === 'dingtalk'" class="ncg-wrap">
    <div class="ncg-two">
      <!-- Left: 钉钉「机器人管理」步骤 1（安全设置：加签 SEC...） -->
      <div class="ncg-dd-modal">
        <div class="ncg-dd-head">
          <strong>机器人管理</strong>
          <span aria-hidden="true">✕</span>
        </div>
        <div class="ncg-dd-body">
          <div class="ncg-dd-row">
            <label>机器人名字：</label>
            <div class="ncg-dd-inp">直播监控助手</div>
          </div>
          <div class="ncg-dd-row">
            <label><em>*</em> 添加到群组：</label>
            <div class="ncg-dd-inp is-dis">开播通知群</div>
          </div>
          <div class="ncg-dd-row is-top">
            <label><em>*</em> 安全设置：</label>
            <div class="ncg-dd-sec">
              <span>☐ 自定义关键词</span>
              <span class="is-on">☑ 加签</span>
              <div class="ncg-dd-secbox">
                <code>SECff815edcbeb58c71284e59e0094...</code>
                <span class="ncg-dd-mini">复制</span>
              </div>
            </div>
          </div>
          <div class="ncg-dd-agree">☑ 我已阅读并同意《自定义机器人服务及免责条款》</div>
        </div>
        <div class="ncg-dd-foot">
          <span class="ncg-dd-btn">取消</span>
          <span class="ncg-dd-btn is-blue">完成</span>
        </div>
      </div>

      <!-- Right: 钉钉「机器人管理」步骤 2（获取 Webhook） + Live Monitor 映射 -->
      <div class="ncg-dd-modal">
        <div class="ncg-dd-head">
          <strong>机器人管理</strong>
          <span aria-hidden="true">✕</span>
        </div>
        <div class="ncg-dd-body">
          <div class="ncg-dd-ok">1. 添加机器人 ✓</div>
          <div class="ncg-dd-step2">2. 设置 webhook，复制下方地址</div>
          <div class="ncg-dd-row">
            <label>Webhook:</label>
            <div class="ncg-dd-secbox">
              <code>https://oapi.dingtalk.com/robot/send?access_token=...</code>
              <span class="ncg-dd-mini">复制</span>
            </div>
          </div>
          <div class="ncg-dd-warn">* 请保管好此 Webhook 地址，不要公布在外部网站上</div>

          <div class="ncg-dd-map">
            <span>Live Monitor 对应字段：</span>
            <div><b>Webhook URL</b> ← 上方 Webhook</div>
            <div><b>加签密钥</b> ← 上一步 <code>SEC...</code> 密钥</div>
          </div>
        </div>
      </div>
    </div>

    <figcaption class="ncg-cap">
      <strong>钉钉群设置 → 智能群助手 → 添加自定义机器人（加签）</strong>
      <span>安全设置勾选「加签」并复制 <code>SEC</code> 开头的密钥，点「完成」后再复制 <code>Webhook</code> 地址填入 Live Monitor。</span>
    </figcaption>
  </figure>

  <!-- 4. Telegram Bot -->
  <figure v-else-if="channel === 'telegram'" class="ncg-wrap">
    <div class="ncg-two">
      <!-- Left: Telegram Desktop @BotFather 真实对话 -->
      <div class="ncg-tg-win">
        <div class="ncg-tg-head">
          <span class="ncg-tg-ava">BF</span>
          <div>
            <strong>BotFather <i class="ncg-tg-ver">✓</i></strong>
            <span>bot</span>
          </div>
        </div>

        <div class="ncg-tg-chat">
          <div class="ncg-tg-out">/newbot</div>
          <div class="ncg-tg-in">
            Alright, a new bot. How are we going to call it? Please choose a name for your bot.
          </div>
          <div class="ncg-tg-out">Live Monitor Notify</div>
          <div class="ncg-tg-out">live_monitor_notify_bot</div>
          <div class="ncg-tg-in">
            Done! Congratulations on your new bot. You will find it at <u>t.me/live_monitor_notify_bot</u>.<br />
            Use this token to access the HTTP API:<br />
            <code class="ncg-tg-tok">7184920315:AAH8xK2mP9qR4vL1nT6wY0zB3cD5eF7gH8i</code>
          </div>
        </div>
      </div>

      <!-- Right: 获取 Chat ID + Live Monitor Telegram 表单 -->
      <div class="ncg-lm-card">
        <div class="ncg-lm-chead">
          <strong>获取 Chat ID & 填写表单</strong>
          <span class="ncg-lm-pill">Telegram</span>
        </div>

        <div class="ncg-tg-cid">
          <div><b>私聊：</b>先给新建的机器人发送 <code>/start</code>，再向 <code>@userinfobot</code> 发 <code>/start</code> 获取纯数字 <code>Id</code>（如 <code>21567838</code>）。</div>
          <div><b>群组 / 频道：</b>把机器人拉入群或设为频道管理员，通过 <code>getUpdates</code> 读取 <code>chat.id</code>（通常以 <code>-100</code> 开头）。</div>
        </div>

        <div class="ncg-lm-fields">
          <div class="ncg-f"><label>Bot Token *</label><div class="mono">7184920315:AAH8xK2mP9qR4v...</div></div>
          <div class="ncg-f"><label>Chat ID *</label><div class="mono">21567838</div></div>
          <div class="ncg-f"><label>自定义 API Base URL</label><div class="is-muted">留空使用 Telegram 官方 API</div></div>
          <div class="ncg-f-chks">
            <span>☑ 优先发送直播封面</span>
            <span>☑ 显示链接预览</span>
          </div>
        </div>
      </div>
    </div>

    <figcaption class="ncg-cap">
      <strong>通过 @BotFather 创建机器人并获取 Chat ID</strong>
      <span>私聊推送前务必先向新建机器人发送一次 <code>/start</code>，否则 Telegram 会拒绝机器人主动发起私聊。</span>
    </figcaption>
  </figure>

  <!-- 5. KOOK 机器人 -->
  <figure v-else-if="channel === 'kook'" class="ncg-wrap">
    <div class="ncg-two">
      <!-- Left: KOOK 开发者中心 (developer.kookapp.cn) -->
      <div class="ncg-kook-dev">
        <aside class="ncg-k-side">
          <div class="ncg-k-back">‹ 返回应用程序</div>
          <div class="ncg-k-app">
            <i>🤖</i>
            <span>直播监控助手</span>
          </div>
          <div class="ncg-k-menu">概况</div>
          <div class="ncg-k-menu">Oauth2</div>
          <div class="ncg-k-menu is-on">机器人</div>
          <div class="ncg-k-menu is-sub">邀请链接</div>
          <div class="ncg-k-menu is-sub">服务器管理</div>
        </aside>

        <div class="ncg-k-main">
          <strong>机器人</strong>
          <div class="ncg-k-row">
            <span>机器人连接模式</span>
            <div class="ncg-k-sel">websocket ▾</div>
          </div>
          <div class="ncg-k-field">
            <label>Token</label>
            <div class="ncg-k-tok">
              <code>1/NDI4OTA=/S11rnQ/EfQtxd9x...</code>
              <span class="ncg-k-btn">复制</span>
              <span class="ncg-k-btn">重新生成</span>
            </div>
          </div>
          <div class="ncg-k-field">
            <label>邀请链接（将机器人加入目标服务器）</label>
            <div class="ncg-k-tok">
              <code>https://www.kookapp.cn/app/oauth2/authorize?...&amp;scope=bot</code>
              <span class="ncg-k-btn">复制</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Right: KOOK 客户端开启开发者模式 + 右键文字频道「复制 ID」 -->
      <div class="ncg-kook-cli">
        <div class="ncg-kc-head">
          <strong>KOOK 客户端 · 获取频道 ID</strong>
          <span>用户设置 → 高级设置 → 开启开发者模式</span>
        </div>

        <div class="ncg-kc-body">
          <div class="ncg-kc-tree">
            <div class="ncg-kc-cat">▾ 文字频道</div>
            <div class="ncg-kc-ch"># 综合大厅</div>
            <div class="ncg-kc-ch is-active"># 开播提醒</div>
            <div class="ncg-kc-ch"># 闲聊灌水</div>
          </div>

          <div class="ncg-kc-menu">
            <div>标记为已读</div>
            <div>编辑频道</div>
            <div>静音频道</div>
            <div class="ncg-kc-div"></div>
            <div class="is-hl">复制 ID</div>
          </div>
        </div>

        <div class="ncg-kc-foot">
          <span>复制到 Live Monitor「频道 ID」：</span>
          <code>4829104756182930</code>
        </div>
      </div>
    </div>

    <figcaption class="ncg-cap">
      <strong>KOOK 开发者中心获取 Token / 邀请入服，并在客户端复制纯数字频道 ID</strong>
      <span>需先通过「邀请链接」将机器人拉入服务器并授予目标文字频道发消息权限；频道 ID 仅填纯数字。</span>
    </figcaption>
  </figure>

  <!-- 6. 通用 Webhook -->
  <figure v-else-if="channel === 'webhook'" class="ncg-wrap">
    <div class="ncg-two">
      <!-- Left: Live Monitor 通用 Webhook 表单 -->
      <div class="ncg-lm-card">
        <div class="ncg-lm-chead">
          <strong>Live Monitor · 添加通知渠道</strong>
          <span class="ncg-lm-pill">通用 Webhook</span>
        </div>
        <div class="ncg-lm-fields">
          <div class="ncg-f">
            <label>Webhook URL *</label>
            <div class="mono">https://hooks.example.com/live-monitor</div>
          </div>
          <div class="ncg-f">
            <label>请求方法</label>
            <div>POST ▾</div>
          </div>
          <div class="ncg-f">
            <label>请求头 JSON</label>
            <div class="mono">{"Authorization": "Bearer hk_live_•••"}</div>
          </div>
          <div class="ncg-f">
            <label>自定义 JSON 模板（留空发送完整事件）</label>
            <div class="mono">{"event":"&#123;&#123;event_type&#125;&#125;","title":"&#123;&#123;title&#125;&#125;"}</div>
          </div>
        </div>
      </div>

      <!-- Right: 实际发出的 HTTP POST 负载示例 -->
      <div class="ncg-lm-card">
        <div class="ncg-lm-chead">
          <strong>实际发送的 HTTP 请求</strong>
          <span class="ncg-lm-pill is-ok">POST · JSON</span>
        </div>
        <pre class="ncg-code"><code>POST /live-monitor HTTP/1.1
Content-Type: application/json
Authorization: Bearer hk_live_•••

{
  "event_type": "stream_online",
  "platform": "bilibili",
  "streamer_name": "星夜观测台",
  "room_id": "21452505",
  "room_url": "https://live.bilibili.com/21452505",
  "title": "深空摄影后期交流 · 今晚整理猎户座星云素材",
  "category": "知识 · 科技",
  "duration_seconds": null
}</code></pre>
      </div>
    </div>

    <figcaption class="ncg-cap">
      <strong>通用 Webhook 表单配置与默认事件负载</strong>
      <span>留空 JSON 模板时发送完整事件对象；自定义模板中引号内变量自动做 JSON 转义，引号外保留原始类型。</span>
    </figcaption>
  </figure>

  <!-- 7. SMTP 邮件 -->
  <figure v-else class="ncg-wrap">
    <div class="ncg-two">
      <!-- Left: 新版 QQ 邮箱 mail.qq.com -> 账号与安全 -> POP3/IMAP/SMTP 服务 -->
      <div class="ncg-win is-light">
        <div class="ncg-win-head">
          <strong>QQ 邮箱 · 设置 → 账号与安全</strong>
          <span>mail.qq.com</span>
        </div>
        <div class="ncg-qq-body">
          <div class="ncg-qq-title">POP3/IMAP/SMTP/Exchange/CardDAV 服务（已开启）</div>
          <div class="ncg-qq-sub">
            你可以在 <u>授权码管理</u> 页面管理已生成的授权码。查看 <u>配置方法</u>
          </div>
          <div class="ncg-qq-btns">
            <span class="ncg-qq-btn is-blue">生成授权码</span>
            <span class="ncg-qq-btn">关闭服务</span>
          </div>

          <div class="ncg-qq-modal">
            <div class="ncg-qq-mhead">生成授权码（短信验证通过后显示）</div>
            <div class="ncg-qq-code">nmtu abcd geoo bidi</div>
            <div class="ncg-qq-hint">第三方客户端密码框请填写此 16 位授权码（非 QQ 登录密码）</div>
          </div>
        </div>
      </div>

      <!-- Right: Live Monitor SMTP 邮件表单 -->
      <div class="ncg-lm-card">
        <div class="ncg-lm-chead">
          <strong>Live Monitor · 添加通知渠道</strong>
          <span class="ncg-lm-pill">SMTP 邮件</span>
        </div>
        <div class="ncg-lm-grid2">
          <div class="ncg-f"><label>SMTP 主机 *</label><div class="mono">smtp.qq.com</div></div>
          <div class="ncg-f"><label>端口</label><div class="mono">465</div></div>
          <div class="ncg-f"><label>加密方式</label><div>ssl ▾</div></div>
          <div class="ncg-f"><label>消息样式</label><div>卡片（推荐） ▾</div></div>
          <div class="ncg-f is-full"><label>用户名 / 发件地址 *</label><div class="mono">notify@qq.com</div></div>
          <div class="ncg-f is-full"><label>密码（填写 16 位授权码）</label><div class="mono">••••••••••••••••</div></div>
          <div class="ncg-f is-full"><label>收件地址（逗号分隔）*</label><div class="mono">user1@example.com, user2@example.com</div></div>
        </div>
      </div>
    </div>

    <figcaption class="ncg-cap">
      <strong>以 QQ 邮箱为例开启 POP3/IMAP/SMTP 服务并填写 Live Monitor 表单</strong>
      <span>主流个人邮箱（QQ / 163 / Gmail）均需使用客户端授权码或应用专用密码，而非账号登录密码。</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.ncg-wrap {
  margin: 16px 0 26px;
}

.ncg-cap {
  margin-top: 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.ncg-cap strong {
  color: var(--vp-c-text-1);
  font-weight: 650;
}

.ncg-two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: stretch;
}

/* Light third-party console window */
.ncg-win.is-light {
  border-radius: 12px;
  border: 1px solid #dce3ee;
  background: #ffffff;
  color: #1e293b;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.05);
  font-size: 11.5px;
}

.ncg-win-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 12px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  font-size: 11.5px;
  color: #0f172a;
}

.ncg-win-head span {
  font-size: 10.5px;
  color: #64748b;
}

/* 1. WeCom Group Bot */
.ncg-wc-drawer {
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
}

.ncg-wc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 6px;
  border-bottom: 1px solid #f1f5f9;
  font-size: 11.5px;
  color: #1e293b;
}

.ncg-wc-row:last-child {
  border-bottom: none;
}

.ncg-wc-row small {
  color: #94a3b8;
  font-size: 11px;
}

.ncg-wc-row.is-hl {
  margin: 3px -4px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1.5px solid #267ef0;
  background: #eff6ff;
  color: #1d6fe2;
  font-weight: 700;
}

.ncg-wc-row.is-dim {
  color: #64748b;
}

.ncg-sw {
  width: 24px;
  height: 13px;
  border-radius: 999px;
  background: #cbd5e1;
  position: relative;
}

.ncg-sw::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #ffffff;
}

.ncg-wc-done {
  padding: 16px 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  margin: auto 0;
}

.ncg-wc-bot-ava {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: linear-gradient(135deg, #60a5fa, #3b82f6);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
}

.ncg-wc-bot-ava i {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #10b981;
  color: #ffffff;
  font-style: normal;
  font-size: 10px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #ffffff;
}

.ncg-wc-done strong {
  font-size: 12px;
  color: #0f172a;
}

.ncg-wc-urlbox {
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1.5px solid #267ef0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ncg-wc-urlbox span {
  font-size: 10.5px;
  color: #64748b;
}

.ncg-wc-urlbox code {
  font-family: var(--vp-font-family-mono);
  font-size: 9.5px;
  color: #0f172a;
  word-break: break-all;
  background: transparent;
  padding: 0;
}

.ncg-wc-links {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 11.5px;
  color: #267ef0;
}

.ncg-wc-links i {
  font-style: normal;
  color: #cbd5e1;
}

.ncg-lm-strip {
  margin-top: 9px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  font-size: 11px;
  color: var(--vp-c-text-2);
}

.ncg-lm-badge {
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--vp-c-brand-1);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
}

/* 2. Feishu Custom Bot Modal */
.ncg-fs-modal {
  border-radius: 12px;
  border: 1px solid #2e333b;
  background: #1f2329;
  color: #eff0f1;
  padding: 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 11px;
}

.ncg-fs-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #9ca3af;
  font-size: 14px;
}

.ncg-fs-ico {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: linear-gradient(135deg, #fb923c, #ea580c);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
}

.ncg-fs-title {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ncg-fs-title strong {
  font-size: 12.5px;
  color: #ffffff;
}

.ncg-fs-title span {
  font-size: 10px;
  color: #8f959e;
}

.ncg-fs-row {
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr);
  gap: 8px;
  align-items: start;
}

.ncg-fs-row label {
  padding-top: 4px;
  font-size: 10.5px;
  color: #d0d3d6;
}

.ncg-fs-ctrl {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.ncg-fs-input-row {
  display: flex;
  gap: 5px;
  align-items: center;
}

.ncg-fs-inp {
  flex: 1;
  min-width: 0;
  padding: 4px 7px;
  border-radius: 5px;
  background: #2b2f36;
  border: 1px solid #434852;
  font-family: var(--vp-font-family-mono);
  font-size: 9.5px;
  color: #e5e7eb;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ncg-fs-btn {
  flex-shrink: 0;
  padding: 3px 8px;
  border-radius: 5px;
  border: 1px solid #3370ff;
  color: #5b8cff;
  font-size: 10px;
  font-weight: 600;
}

.ncg-fs-btn.is-muted {
  border-color: #4b5563;
  color: #d1d5db;
}

.ncg-fs-warn {
  font-size: 9.5px;
  color: #f87171;
}

.ncg-fs-chk {
  font-size: 10.5px;
  color: #9ca3af;
}

.ncg-fs-chk.is-on {
  color: #60a5fa;
  font-weight: 600;
}

.ncg-fs-foot {
  margin-top: auto;
  display: flex;
  justify-content: flex-end;
}

.ncg-fs-primary {
  padding: 4px 14px;
  border-radius: 6px;
  background: #3370ff;
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
}

/* 3. DingTalk Modal */
.ncg-dd-modal {
  border-radius: 12px;
  border: 1px solid #dce3ee;
  background: #ffffff;
  color: #1e293b;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.05);
  font-size: 11px;
}

.ncg-dd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 12px;
  border-bottom: 1px solid #edf0f5;
  font-size: 12px;
  color: #0f172a;
}

.ncg-dd-body {
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
}

.ncg-dd-row {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr);
  gap: 6px;
  align-items: center;
}

.ncg-dd-row.is-top {
  align-items: start;
}

.ncg-dd-row label {
  text-align: right;
  font-size: 10.5px;
  color: #475569;
}

.ncg-dd-row em {
  font-style: normal;
  color: #ef4444;
}

.ncg-dd-inp {
  padding: 4px 8px;
  border-radius: 5px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  font-size: 11px;
  color: #0f172a;
}

.ncg-dd-inp.is-dis {
  background: #f1f5f9;
  color: #475569;
}

.ncg-dd-sec {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.ncg-dd-sec span.is-on {
  color: #0089ff;
  font-weight: 700;
}

.ncg-dd-secbox {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.ncg-dd-secbox code {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border-radius: 5px;
  background: #f8fafc;
  border: 1px solid #0089ff;
  font-family: var(--vp-font-family-mono);
  font-size: 9.5px;
  color: #0f172a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ncg-dd-mini {
  flex-shrink: 0;
  padding: 3px 7px;
  border-radius: 4px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  font-size: 10px;
  color: #334155;
}

.ncg-dd-agree {
  font-size: 10px;
  color: #0089ff;
}

.ncg-dd-foot {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  padding: 8px 12px;
  border-top: 1px solid #edf0f5;
}

.ncg-dd-btn {
  padding: 4px 12px;
  border-radius: 5px;
  border: 1px solid #cbd5e1;
  font-size: 11px;
  color: #475569;
}

.ncg-dd-btn.is-blue {
  background: #0089ff;
  border-color: #0089ff;
  color: #ffffff;
  font-weight: 600;
}

.ncg-dd-ok {
  font-size: 12px;
  font-weight: 700;
  color: #10b981;
}

.ncg-dd-step2 {
  font-size: 11px;
  color: #0f172a;
}

.ncg-dd-warn {
  font-size: 9.5px;
  color: #ef4444;
}

.ncg-dd-map {
  margin-top: auto;
  padding: 8px 9px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px dashed #cbd5e1;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 10.5px;
  color: #334155;
}

.ncg-dd-map span {
  font-weight: 700;
  color: #4f46e5;
}

.ncg-dd-map code {
  font-size: 9.5px;
}

/* 4. Telegram BotFather */
.ncg-tg-win {
  border-radius: 12px;
  border: 1px solid #cbd5e1;
  background: #e6ebee;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  font-size: 11px;
}

.ncg-tg-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
}

.ncg-tg-ava {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #2aabee;
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ncg-tg-head strong {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #0f172a;
}

.ncg-tg-ver {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #2aabee;
  color: #ffffff;
  font-style: normal;
  font-size: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ncg-tg-head span {
  font-size: 10px;
  color: #64748b;
}

.ncg-tg-chat {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ncg-tg-out {
  align-self: flex-end;
  padding: 5px 9px;
  border-radius: 10px 10px 3px 10px;
  background: #effdde;
  color: #0f172a;
  font-size: 10.5px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.ncg-tg-in {
  align-self: flex-start;
  max-width: 94%;
  padding: 7px 9px;
  border-radius: 10px 10px 10px 3px;
  background: #ffffff;
  color: #0f172a;
  font-size: 10px;
  line-height: 1.45;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.ncg-tg-in u {
  color: #2aabee;
  text-decoration: none;
}

.ncg-tg-tok {
  display: block;
  margin-top: 4px;
  padding: 3px 6px;
  border-radius: 5px;
  background: #eff6ff;
  border: 1px solid #93c5fd;
  font-family: var(--vp-font-family-mono);
  font-size: 9px;
  color: #1d4ed8;
  word-break: break-all;
}

.ncg-tg-cid {
  padding: 8px 9px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--vp-c-text-2);
}

.ncg-tg-cid code {
  font-size: 9.5px;
}

/* 5. KOOK Developer Center + Client */
.ncg-kook-dev {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  border-radius: 12px;
  border: 1px solid #dce3ee;
  background: #ffffff;
  color: #1e293b;
  overflow: hidden;
  font-size: 11px;
}

.ncg-k-side {
  background: #f5f6f8;
  border-right: 1px solid #e5e7eb;
  padding: 9px 7px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ncg-k-back {
  font-size: 9.5px;
  color: #64748b;
  margin-bottom: 4px;
}

.ncg-k-app {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 700;
  color: #0f172a;
  margin-bottom: 6px;
}

.ncg-k-app i {
  font-style: normal;
}

.ncg-k-menu {
  padding: 4px 7px;
  border-radius: 5px;
  font-size: 10.5px;
  color: #475569;
}

.ncg-k-menu.is-on {
  color: #6568e8;
  font-weight: 700;
}

.ncg-k-menu.is-sub {
  padding-left: 14px;
  font-size: 10px;
}

.ncg-k-main {
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.ncg-k-main strong {
  font-size: 13px;
  color: #0f172a;
}

.ncg-k-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10.5px;
  color: #334155;
}

.ncg-k-sel {
  padding: 2px 8px;
  border-radius: 5px;
  border: 1px solid #cbd5e1;
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
}

.ncg-k-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ncg-k-field label {
  font-size: 10px;
  color: #64748b;
}

.ncg-k-tok {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 5px;
  border-radius: 6px;
  border: 1px solid #d1d5db;
  background: #fafafa;
}

.ncg-k-tok code {
  flex: 1;
  min-width: 0;
  font-family: var(--vp-font-family-mono);
  font-size: 9px;
  color: #0f172a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: transparent;
  padding: 0;
}

.ncg-k-btn {
  flex-shrink: 0;
  padding: 2px 6px;
  border-radius: 4px;
  background: #6568e8;
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 600;
}

.ncg-kook-cli {
  border-radius: 12px;
  border: 1px solid #23262b;
  background: #2f3136;
  color: #dcddde;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  font-size: 11px;
}

.ncg-kc-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ncg-kc-head strong {
  font-size: 12px;
  color: #ffffff;
}

.ncg-kc-head span {
  font-size: 9.5px;
  color: #9ca3af;
}

.ncg-kc-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 114px;
  gap: 8px;
  align-items: start;
}

.ncg-kc-tree {
  background: #292b2f;
  border-radius: 8px;
  padding: 7px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ncg-kc-cat {
  font-size: 9.5px;
  color: #8e9297;
  margin-bottom: 2px;
}

.ncg-kc-ch {
  padding: 4px 7px;
  border-radius: 5px;
  font-size: 10.5px;
  color: #96989d;
}

.ncg-kc-ch.is-active {
  background: #393c43;
  color: #ffffff;
  font-weight: 600;
}

.ncg-kc-menu {
  background: #18191c;
  border: 1px solid #3f4249;
  border-radius: 7px;
  padding: 4px;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 10px;
}

.ncg-kc-menu > div {
  padding: 4px 7px;
  border-radius: 4px;
  color: #b9bbbe;
}

.ncg-kc-div {
  height: 1px;
  padding: 0 !important;
  margin: 2px 0;
  background: #2f3136;
}

.ncg-kc-menu > div.is-hl {
  background: #6568e8;
  color: #ffffff;
  font-weight: 700;
}

.ncg-kc-foot {
  margin-top: auto;
  padding: 6px 8px;
  border-radius: 7px;
  background: #202225;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 10px;
  color: #b9bbbe;
}

.ncg-kc-foot code {
  color: #86efac;
  background: transparent;
  padding: 0;
  font-size: 10px;
}

/* 7. QQ Mail SMTP */
.ncg-qq-body {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
}

.ncg-qq-title {
  font-size: 12px;
  font-weight: 700;
  color: #0f172a;
}

.ncg-qq-sub {
  font-size: 10.5px;
  color: #64748b;
}

.ncg-qq-sub u {
  color: #2563eb;
  text-decoration: none;
}

.ncg-qq-btns {
  display: flex;
  gap: 7px;
}

.ncg-qq-btn {
  padding: 4px 12px;
  border-radius: 5px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  font-size: 11px;
  color: #334155;
}

.ncg-qq-btn.is-blue {
  border-color: #3b82f6;
  color: #2563eb;
  font-weight: 600;
}

.ncg-qq-modal {
  margin-top: auto;
  padding: 9px 10px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ncg-qq-mhead {
  font-size: 10.5px;
  font-weight: 700;
  color: #0f172a;
}

.ncg-qq-code {
  padding: 7px 10px;
  border-radius: 6px;
  background: #e0f2fe;
  border: 1.5px dashed #38bdf8;
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #0f172a;
  text-align: center;
}

.ncg-qq-hint {
  font-size: 10px;
  color: #64748b;
}

/* Shared Live Monitor Form Card */
.ncg-lm-card {
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.04);
  font-size: 11.5px;
}

.ncg-lm-chead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-bottom: 7px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.ncg-lm-chead strong {
  font-size: 12px;
  color: var(--vp-c-text-1);
}

.ncg-lm-pill {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(79, 70, 229, 0.12);
  color: var(--vp-c-brand-1);
  font-size: 10px;
  font-weight: 700;
}

.ncg-lm-pill.is-ok {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

:global(.dark) .ncg-lm-pill.is-ok { color: #34d399; }

.ncg-lm-fields {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.ncg-lm-grid2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px 8px;
}

.ncg-f {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.ncg-f.is-full {
  grid-column: 1 / -1;
}

.ncg-f label {
  font-size: 10px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.ncg-f > div {
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ncg-f > div.mono {
  font-family: var(--vp-font-family-mono);
  font-size: 9.5px;
}

.ncg-f > div.is-muted {
  color: var(--vp-c-text-3);
}

.ncg-f-chks {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 10.5px;
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.ncg-lm-tip {
  margin-top: auto;
  padding: 7px 9px;
  border-radius: 7px;
  background: var(--vp-c-bg-soft);
  border: 1px dashed var(--vp-c-divider);
  font-size: 10px;
  line-height: 1.45;
  color: var(--vp-c-text-2);
}

.ncg-code {
  margin: 0;
  padding: 9px 10px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  font-family: var(--vp-font-family-mono);
  font-size: 9.5px;
  line-height: 1.48;
  overflow-x: auto;
  color: var(--vp-c-text-1);
  flex: 1;
}

@media (max-width: 720px) {
  .ncg-two,
  .ncg-kook-dev,
  .ncg-kc-body,
  .ncg-lm-grid2 {
    grid-template-columns: 1fr;
  }

  .ncg-k-side {
    flex-direction: row;
    flex-wrap: wrap;
    border-right: none;
    border-bottom: 1px solid #e5e7eb;
  }
}
</style>
