<script setup lang="ts">
import { withBase } from 'vitepress'

defineProps<{
  scene: 'corpid' | 'app-detail' | 'lm-form'
}>()
</script>

<template>
  <!-- 1. 企业微信管理后台：我的企业 -> 企业信息 -> 企业ID -->
  <figure v-if="scene === 'corpid'" class="nw-wrap">
    <div class="nw-console">
      <aside class="nw-side-1">
        <div class="nw-wecom-logo">
          <span class="nw-wc-ico" aria-hidden="true">企</span>
          <strong>企业微信</strong>
        </div>
        <div class="nw-nav-item">首页</div>
        <div class="nw-nav-item">通讯录</div>
        <div class="nw-nav-item">协作</div>
        <div class="nw-nav-item">应用管理</div>
        <div class="nw-nav-item">客户与上下游</div>
        <div class="nw-nav-item">安全与管理</div>
        <div class="nw-nav-item is-active">我的企业</div>
      </aside>

      <aside class="nw-side-2">
        <div class="nw-sub-item is-active">企业信息</div>
        <div class="nw-sub-item">权限管理</div>
        <div class="nw-sub-item">聊天管理</div>
        <div class="nw-sub-item">通讯录管理</div>
        <div class="nw-sub-item">工作台管理</div>
        <div class="nw-sub-item">微信插件</div>
        <div class="nw-sub-item">安全与保密</div>
      </aside>

      <div class="nw-main">
        <div class="nw-page-title">企业信息</div>
        <div class="nw-info-rows">
          <div class="nw-info-row"><span>企业简称</span><b>星夜观测工作室</b></div>
          <div class="nw-info-row"><span>企业成员</span><b>2 个成员</b></div>
          <div class="nw-info-row"><span>企业部门</span><b>1 个部门</b></div>
          <div class="nw-info-row"><span>行业类型</span><b>互联网和相关服务</b></div>
          <div class="nw-info-row"><span>创建时间</span><b>2026年12月24日</b></div>
          <div class="nw-info-row is-focus">
            <span>企业ID</span>
            <code>ww1a2b3c4d5e6f7890</code>
            <em class="nw-pin">填入 CorpID</em>
          </div>
        </div>
      </div>
    </div>
    <figcaption class="nw-cap">
      <strong>步骤 1：企业微信管理后台 → 我的企业 → 企业信息</strong>
      <span>页面最底部即为全局唯一的「企业ID」（以 <code>ww</code> 开头），顺手可在左侧「微信插件」中扫码开启个人微信接收。</span>
    </figcaption>
  </figure>

  <!-- 2. 自建应用详情页：AgentId / Secret 弹窗 + 企业可信IP 弹窗 -->
  <figure v-else-if="scene === 'app-detail'" class="nw-wrap">
    <div class="nw-two">
      <!-- Left: App detail + 查看Secret dialog -->
      <div class="nw-card">
        <div class="nw-app-head">
          <img :src="withBase('/icon.png')" alt="" class="nw-app-ava" />
          <div>
            <strong>直播监控</strong>
            <span>多平台直播开播通知</span>
          </div>
        </div>

        <div class="nw-kv">
          <div class="nw-kv-row is-focus">
            <span>AgentId</span>
            <code>1000003</code>
            <em class="nw-pin">填入 AgentID</em>
          </div>
          <div class="nw-kv-row">
            <span>Secret</span>
            <span class="nw-blue-link">查看</span>
          </div>
          <div class="nw-kv-row">
            <span>可见范围</span>
            <span class="nw-dept-chip">全员 / 指定成员</span>
          </div>
        </div>

        <div class="nw-dialog">
          <div class="nw-dlg-head">
            <strong>查看Secret</strong>
            <span aria-hidden="true">✕</span>
          </div>
          <div class="nw-dlg-tip">
            「直播监控」Secret将通过“企业微信团队”下发。为确保数据安全，请确认为企业内部使用，切勿泄漏给第三方。
          </div>
          <div class="nw-dlg-send">
            <span>🔒 发送Secret到企业微信中查看</span>
            <span class="nw-wc-btn">发送</span>
          </div>
        </div>
      </div>

      <!-- Right: 开发者接口 -> 企业可信IP dialog -->
      <div class="nw-card">
        <div class="nw-sec-title">开发者接口</div>
        <div class="nw-dev-grid">
          <div class="nw-dev-box">
            <strong>网页授权及JS-SDK</strong>
            <span>设置可信域名</span>
          </div>
          <div class="nw-dev-box is-focus">
            <strong>企业可信IP</strong>
            <span class="nw-blue-link">配置</span>
          </div>
        </div>

        <div class="nw-dialog">
          <div class="nw-dlg-head">
            <strong>企业可信IP</strong>
            <span aria-hidden="true">✕</span>
          </div>
          <div class="nw-dlg-desc">
            企业可信IP为本企业服务器的IP地址，仅所配IP可通过接口获取企业数据。
          </div>
          <div class="nw-textarea">
            203.0.113.10;198.51.100.25
            <small>IP地址以英文“;”分隔，最多120个</small>
          </div>
          <div class="nw-dlg-foot">
            <span class="nw-wc-btn">确定</span>
            <span class="nw-wc-btn is-ghost">取消</span>
          </div>
        </div>
      </div>
    </div>
    <figcaption class="nw-cap">
      <strong>步骤 2–3：自建应用详情页获取 AgentId / Secret 并配置企业可信 IP</strong>
      <span>点击「查看」后通过手机端「企业微信团队」消息收取 Secret；在下方「开发者接口 → 企业可信IP」填入服务器或代理的公网出口 IP（多个以英文 <code>;</code> 分隔）。</span>
    </figcaption>
  </figure>

  <!-- 3. Live Monitor ChannelModal.vue 表单 -->
  <figure v-else class="nw-wrap">
    <div class="nw-lm-modal">
      <div class="nw-lm-head">
        <strong>添加通知渠道</strong>
        <span aria-hidden="true">✕</span>
      </div>
      <div class="nw-lm-body">
        <div class="nw-lm-pills">
          <span>企业微信群机器人</span>
          <span class="active">企业微信应用消息</span>
          <span>飞书</span>
          <span>钉钉</span>
          <span>Telegram</span>
          <span>KOOK</span>
          <span>通用 Webhook</span>
          <span>SMTP 邮件</span>
        </div>

        <div class="nw-lm-grid">
          <div class="nw-field">
            <label>渠道名称</label>
            <div class="nw-input">企业微信应用推送</div>
          </div>
          <div class="nw-field">
            <label>CorpID *</label>
            <div class="nw-input mono">ww1a2b3c4d5e6f7890</div>
          </div>
          <div class="nw-field">
            <label>AgentID *</label>
            <div class="nw-input mono">1000003</div>
          </div>
          <div class="nw-field">
            <label>应用 Secret *</label>
            <div class="nw-input mono">••••••••••••••••••••••••</div>
          </div>
          <div class="nw-field">
            <label>接收成员 UserID *</label>
            <div class="nw-input mono">@all</div>
          </div>
          <div class="nw-field">
            <label>代理地址 / API Base URL</label>
            <div class="nw-input is-muted">默认 https://qyapi.weixin.qq.com</div>
          </div>
          <div class="nw-field">
            <label>消息样式</label>
            <div class="nw-input">卡片（推荐） ▾</div>
          </div>
          <div class="nw-field">
            <label>订阅事件</label>
            <div class="nw-events">
              <span class="on">✓ 主播开播</span>
              <span class="on">✓ 主播下播</span>
              <span>标题变更</span>
            </div>
          </div>
        </div>
      </div>
      <div class="nw-lm-foot">
        <span class="nw-btn">取消</span>
        <span class="nw-btn is-primary">✓ 保存</span>
      </div>
    </div>
    <figcaption class="nw-cap">
      <strong>步骤 5：在 Live Monitor「通知 → 添加通知渠道」填写参数并保存测试</strong>
      <span>「接收成员 UserID」在管理后台「通讯录 → 成员详情 → 账号」查看，全员推送可直接填 <code>@all</code>。</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.nw-wrap {
  margin: 18px 0 24px;
}

.nw-cap {
  margin-top: 9px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.nw-cap strong {
  color: var(--vp-c-text-1);
  font-weight: 650;
}

/* WeCom Admin Console (work.weixin.qq.com) */
.nw-console {
  display: grid;
  grid-template-columns: 124px 104px minmax(0, 1fr);
  border-radius: 13px;
  overflow: hidden;
  border: 1px solid #dce3ee;
  background: #ffffff;
  color: #1e293b;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
  font-size: 11.5px;
}

:global(.dark) .nw-console {
  border-color: var(--vp-c-divider);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.34);
}

.nw-side-1 {
  background: #f5f7fb;
  border-right: 1px solid #e6ebf2;
  padding: 11px 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.nw-wecom-logo {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px 8px;
  color: #267ef0;
  font-size: 13px;
}

.nw-wc-ico {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  background: #267ef0;
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.nw-nav-item {
  padding: 5px 8px;
  border-radius: 6px;
  font-size: 11px;
  color: #475569;
}

.nw-nav-item.is-active {
  background: #dceafe;
  color: #1d6fe2;
  font-weight: 700;
}

.nw-side-2 {
  background: #ffffff;
  border-right: 1px solid #edf0f5;
  padding: 12px 7px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.nw-sub-item {
  padding: 5px 8px;
  border-radius: 6px;
  font-size: 11px;
  color: #475569;
}

.nw-sub-item.is-active {
  background: #ebf3fe;
  color: #1d6fe2;
  font-weight: 700;
}

.nw-main {
  padding: 13px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nw-page-title {
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
  padding-bottom: 8px;
  border-bottom: 1px solid #edf0f5;
}

.nw-info-rows {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.nw-info-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 8px;
  border-radius: 7px;
  font-size: 11.5px;
}

.nw-info-row span {
  width: 68px;
  flex-shrink: 0;
  color: #64748b;
}

.nw-info-row b {
  font-weight: 500;
  color: #0f172a;
}

.nw-info-row.is-focus {
  background: #eff6ff;
  border: 1.5px solid #267ef0;
}

.nw-info-row code {
  font-family: var(--vp-font-family-mono);
  font-weight: 700;
  color: #0f172a;
  background: transparent;
  padding: 0;
}

.nw-pin {
  margin-left: auto;
  font-style: normal;
  padding: 1px 7px;
  border-radius: 999px;
  background: #267ef0;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}

/* Scene 2: Two side-by-side panels */
.nw-two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.nw-card {
  border-radius: 13px;
  border: 1px solid #dce3ee;
  background: #ffffff;
  color: #1e293b;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.05);
  font-size: 11.5px;
}

.nw-app-head {
  display: flex;
  align-items: center;
  gap: 9px;
}

.nw-app-ava {
  width: 34px;
  height: 34px;
  border-radius: 8px;
}

.nw-app-head strong {
  display: block;
  font-size: 13px;
  color: #0f172a;
}

.nw-app-head span {
  font-size: 10.5px;
  color: #64748b;
}

.nw-kv {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.nw-kv-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px;
  border-radius: 7px;
}

.nw-kv-row span:first-child {
  width: 56px;
  color: #64748b;
}

.nw-kv-row.is-focus {
  background: #eff6ff;
  border: 1px solid #93c5fd;
}

.nw-kv-row code {
  font-family: var(--vp-font-family-mono);
  font-weight: 700;
  color: #0f172a;
  background: transparent;
  padding: 0;
}

.nw-blue-link {
  color: #267ef0;
  font-weight: 600;
}

.nw-dept-chip {
  padding: 2px 7px;
  border-radius: 5px;
  background: #f1f5f9;
  color: #334155;
  font-size: 10.5px;
}

.nw-sec-title {
  font-size: 11.5px;
  font-weight: 700;
  color: #64748b;
}

.nw-dev-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.nw-dev-box {
  padding: 8px 9px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nw-dev-box.is-focus {
  border-color: #267ef0;
  background: #eff6ff;
}

.nw-dev-box strong {
  font-size: 11px;
  color: #0f172a;
}

.nw-dev-box span {
  font-size: 10.5px;
}

.nw-dialog {
  margin-top: auto;
  border-radius: 10px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  padding: 10px 11px;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.08);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nw-dlg-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: #0f172a;
}

.nw-dlg-tip {
  padding: 7px 8px;
  border-radius: 6px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  font-size: 10px;
  line-height: 1.45;
  color: #475569;
}

.nw-dlg-send {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px solid #e2e8f0;
  font-size: 10.5px;
  color: #0f172a;
}

.nw-dlg-desc {
  font-size: 10.5px;
  color: #475569;
  line-height: 1.45;
}

.nw-textarea {
  padding: 7px 9px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  color: #0f172a;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nw-textarea small {
  font-family: var(--vp-font-family-base);
  font-size: 9.5px;
  color: #94a3b8;
}

.nw-dlg-foot {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.nw-wc-btn {
  padding: 4px 12px;
  border-radius: 5px;
  background: #267ef0;
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
}

.nw-wc-btn.is-ghost {
  background: #ffffff;
  color: #475569;
  border: 1px solid #cbd5e1;
}

/* Scene 3: Live Monitor ChannelModal */
.nw-lm-modal {
  border-radius: 13px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
  overflow: hidden;
  font-size: 11.5px;
}

.nw-lm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
  font-size: 12.5px;
}

.nw-lm-body {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.nw-lm-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.nw-lm-pills span {
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 10.5px;
  color: var(--vp-c-text-2);
}

.nw-lm-pills span.active {
  background: rgba(79, 70, 229, 0.12);
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  font-weight: 700;
}

.nw-lm-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px 12px;
}

.nw-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nw-field label {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.nw-input {
  padding: 5px 9px;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nw-input.mono {
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
}

.nw-input.is-muted {
  color: var(--vp-c-text-3);
}

.nw-events {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding-top: 2px;
}

.nw-events span {
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 10px;
  color: var(--vp-c-text-3);
}

.nw-events span.on {
  border-color: rgba(79, 70, 229, 0.35);
  background: rgba(79, 70, 229, 0.1);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.nw-lm-foot {
  display: flex;
  justify-content: flex-end;
  gap: 7px;
  padding: 9px 14px;
  background: var(--vp-c-bg-soft);
  border-top: 1px solid var(--vp-c-divider);
}

.nw-btn {
  padding: 4px 11px;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  font-size: 11px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.nw-btn.is-primary {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

@media (max-width: 720px) {
  .nw-console {
    grid-template-columns: 1fr;
  }

  .nw-side-1,
  .nw-side-2 {
    flex-direction: row;
    flex-wrap: wrap;
    border-right: none;
    border-bottom: 1px solid #e6ebf2;
  }

  .nw-two,
  .nw-lm-grid {
    grid-template-columns: 1fr;
  }
}
</style>
