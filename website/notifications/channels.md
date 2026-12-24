# 其他七类通知渠道配置

除 [企业微信应用消息](/notifications/wecom-app) 外，Live Monitor 还支持以下七类通知渠道。新建渠道保存后，都可以在渠道卡片上点击 **「测试发送」** 即时验证连通性。

## 1. 企业微信群机器人

- **必填项**：群机器人 Webhook URL。
- **消息样式**：
  - 默认卡片模式（`card`）：对带有有效直播间链接的主播事件发送 `msgtype: "news"` 图文卡片（含受信任封面与点击跳转）；对测试消息或无链接事件自动切换为 `markdown`。
  - 纯文本模式（`text`）：发送 `msgtype: "markdown"`。

## 2. 飞书群机器人

- **必填项**：飞书自定义机器人 Webhook URL。
- **可选项**：加签密钥（`secret`）。填写后后端会自动生成时间戳与 HMAC-SHA256 签名。
- **消息样式**：
  - 默认卡片模式（`card`）：发送 `msg_type: "interactive"` 宽屏主题卡片，顶栏颜色随事件类型自动变化（开播绿、下播灰、标题变更蓝、监控异常红、测试青），并附带「进入直播间」主按钮。
  - 纯文本模式（`text`）：发送 `msg_type: "post"` 富文本段落。

## 3. 钉钉群机器人

- **必填项**：钉钉自定义机器人 Webhook URL。
- **可选项**：加签密钥（`secret`）。填写后后端自动附加毫秒级 `timestamp` 与 HMAC-SHA256 `sign` 查询参数。
- **消息样式**：
  - 默认卡片模式（`card`）：对带直播间链接的事件发送 `msgtype: "actionCard"`，展示受信任封面、结构化字段列表与「进入直播间」单按钮；无链接事件自动发送 `markdown`。
  - 纯文本模式（`text`）：发送 `msgtype: "markdown"`。

## 4. Telegram Bot

- **必填项**：`Bot Token` 与 `Chat ID`。
- **可选项**：
  - **自定义 API Base URL**：默认 `https://api.telegram.org`，网络受限时可填写自建反代地址；清空并保存恢复官方地址。
  - **包含封面**（`include_cover`）：开启后，后端按安全图片代理规则下载封面并通过 `sendPhoto` 上传（超时 25 秒）；若拉图或上传失败，自动降级为 `sendMessage` 无图 HTML 卡片。
  - **链接预览**（`link_preview`）：控制 `link_preview_options.is_disabled`。
- **消息样式**：
  - 默认卡片模式（`card`）：HTML 富文本配 `inline_keyboard` 跳转按钮。
  - 纯文本模式（`text`）：使用 `sendMessage` 发送纯文本消息。

## 5. KOOK 机器人

- **必填项**：
  - **Bot Token**：输入时带或不带 `Bot ` 前缀都会自动规范化处理。
  - **频道 ID**（`channel_id`）：**必须为 1–20 位纯数字**。请在 KOOK 客户端开启「开发者模式」，右键目标文字频道复制纯数字 ID。
- **可选项**：自定义 API Base URL（默认 `https://www.kookapp.cn/api/v3`；清空并保存恢复默认）。
- **卡片发送与四级降级**：
  - 调用官方 `POST /message/create` 接口，默认发送 `type: 10` 的 `CardMessage` 卡片（含主题色边栏、字段列表、封面模块与「进入直播间」链接按钮）。
  - 封面发送与故障降级严格按四级兜底执行：
    1. 后端安全下载封面并上传至 `POST /asset/create`，使用 KOOK 返回的资产链接发图卡；
    2. 上传失败时，尝试使用受信任的原始封面直链发图卡；
    3. 带封面卡片被上游拒绝时，自动重试发送无图 `CardMessage`；
    4. 无图卡片仍失败时，最终降级发送 `type: 9` 的 `KMarkdown` 文本消息。
  - 错误响应会经过脱敏过滤，自动隐藏 URL、Authorization、Token 与敏感字段值，不会泄露 Bot Token。

## 6. 通用 Webhook

- **必填项**：Webhook URL（有效的 `http://` 或 `https://` 地址）。
- **可选项**：
  - **HTTP 方法**：支持 `GET`、`POST`（默认）、`PUT`、`PATCH`、`DELETE`。
  - **自定义请求头 JSON**：键值均为字符串的 JSON 对象，可用于传递 `Authorization`、`X-API-Key` 等鉴权头。
  - **自定义 JSON 模板**（`json_template`）：留空时发送完整的 `NotificationEvent` JSON 对象；填写后按模板渲染。

### 模板变量与 JSON 转义规则

支持的所有模板变量来自 `NotificationEvent` 字段：

`{{event_type}}`、`{{platform}}`、`{{occurred_at}}`、`{{streamer_id}}`、`{{streamer_name}}`、`{{alias}}`、`{{room_id}}`、`{{room_url}}`、`{{title}}`、`{{category}}`、`{{cover_url}}`、`{{duration_seconds}}`、`{{alert_scope}}`、`{{error_code}}`、`{{error_message}}`

渲染引擎能区分变量是否位于 JSON 字符串引号内：
- **放在引号内**（如 `"title": "{{title}}"`）：自动执行 JSON 字符串转义，即使标题含双引号、反斜杠或换行也不会破坏 JSON 结构；值为 `null` 时渲染为空字符串。
- **放在引号外**（如 `"duration": {{duration_seconds}}`）：保留原始 JSON 类型（数字、布尔值、`null` 或字符串）。

示例模板：

```json
{
  "event": "{{event_type}}",
  "streamer": "{{streamer_name}}",
  "title": "{{title}}",
  "url": "{{room_url}}",
  "duration": {{duration_seconds}}
}
```

## 7. SMTP 邮件

- **必填项**：SMTP 主机（`host`）、发件地址（`from_address`）、收件地址（`recipients`，多个邮箱用英文逗号分隔）。
- **可选项**：
  - **端口**（`port`）：留空时根据加密方式自动使用 `465`（SSL）或 `587`（STARTTLS / 无加密）。
  - **加密方式**（`security`）：支持 `starttls`（默认）、`ssl`、`none`。
  - **账号与密码**（`username` / `password`）：按需填写，密码加密保存。
- **消息样式**：
  - 默认卡片模式（`card`）：发送响应式的 HTML 卡片邮件，状态顶栏随事件类型变色，后端下载的受信任封面以 **CID（`cid:stream-cover`）内嵌附件**形式插入，避免邮件客户端拦截外部图床；同时自动附带纯文本 `multipart/alternative` 兜底版本。
  - 纯文本模式（`text`）：仅发送纯文本邮件。
