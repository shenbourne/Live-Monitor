# 其他七类通知渠道配置

除 [企业微信应用消息](/notifications/wecom-app) 外，Live Monitor 还支持以下七类通知渠道。新建并保存渠道后，均可在渠道列表点击 **「测试发送」** 验证连通性。

## 1. 企业微信群机器人

### 配置步骤

1. 在企业微信桌面端或手机端打开目标**内部群聊**（外部群不支持群机器人）。
2. 点击聊天窗口右上角 **`···`** 打开「聊天信息」抽屉，点击 **「添加群机器人」**（部分版本显示为「群机器人」/「消息推送」）。
3. 选择 **「新创建一个机器人」**，设置名称与头像后确认添加。
4. 在创建成功窗口中点击 **「复制地址」**，获取形如 `https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...` 的 Webhook 地址。
5. 打开 Live Monitor **「通知 → 添加通知渠道」**，选择 **「企业微信群机器人」**，粘贴至 `Webhook URL` 并保存测试。

<NotifChannelsGuide channel="wecom" />

### 字段与消息样式

- **必填项**：`Webhook URL`。
- **卡片模式（默认）**：带有效直播间链接的主播事件发送 `msgtype: "news"` 图文卡片（含受信任封面与点击跳转）；测试消息或无链接事件切换为 `markdown`。
- **纯文本模式**：发送 `msgtype: "markdown"`。

## 2. 飞书群机器人

### 配置步骤

1. 在飞书打开目标群聊，点击右上角 **「设置」** → **「群机器人」** → **「添加机器人」** → 选择 **「自定义机器人」**。
2. 填写机器人名称与描述后点击 **「添加」**，进入「第二步：配置 webhook」弹窗。
3. 复制 **「webhook 地址」**（形如 `https://open.feishu.cn/open-apis/bot/v2/hook/...`）。
4. 在下方 **「安全设置」** 中建议勾选 **「签名校验」**，复制生成的密钥，点击右下角 **「完成」**。
5. 在 Live Monitor 新建 **「飞书」** 渠道，将地址与密钥分别填入 `Webhook URL` 和 `加签密钥` 并保存测试。

<NotifChannelsGuide channel="feishu" />

### 字段与消息样式

- **必填项**：`Webhook URL`。
- **可选项**：`加签密钥`（仅在飞书侧开启「签名校验」时填写；后端自动计算秒级时间戳与 HMAC-SHA256 签名）。
- **卡片模式（默认）**：发送 `msg_type: "interactive"` 宽屏主题卡片，顶栏按事件类型变色（开播绿、下播灰、标题变更蓝、监控异常红、测试青），附带「进入直播间」主按钮。
- **纯文本模式**：发送 `msg_type: "post"` 富文本段落。

## 3. 钉钉群机器人

### 配置步骤

1. 在钉钉打开目标群聊，点击右上角 **「群设置」** → **「智能群助手」** → **「添加机器人」** → 选择 **「自定义」**（通过 Webhook 接入自定义服务），点击 **「添加」**。
2. 填写机器人名字；在 **「安全设置」** 中勾选 **「加签」**，复制下方以 `SEC` 开头的密钥。
3. 勾选《自定义机器人服务及免责条款》并点击 **「完成」**。
4. 在完成界面点击 **「复制」** 获取 `Webhook` 地址（形如 `https://oapi.dingtalk.com/robot/send?access_token=...`）。
5. 在 Live Monitor 新建 **「钉钉」** 渠道，分别填入 `Webhook URL` 与 `加签密钥` 并保存测试。

<NotifChannelsGuide channel="dingtalk" />

### 字段与消息样式

- **必填项**：`Webhook URL`。
- **可选项**：`加签密钥`（`SEC` 开头；填写后后端自动附加毫秒级 `timestamp` 与 HMAC-SHA256 `sign` 参数）。
- **卡片模式（默认）**：带直播间链接的事件发送 `msgtype: "actionCard"`，展示受信任封面、字段列表与「进入直播间」单按钮；无链接事件发送 `markdown`。
- **纯文本模式**：发送 `msgtype: "markdown"`。

## 4. Telegram Bot

### 配置步骤

1. **创建机器人并获取 Token**：在 Telegram 搜索并打开官方认证的 **`@BotFather`**，发送 `/newbot`，依次回复机器人显示名称与以 `bot` 结尾的用户名（例如 `live_monitor_notify_bot`），复制回复中的 HTTP API Token（形如 `7184920315:AAH...`）。
2. **获取 Chat ID**：
   - **私聊推送**：先点开 `@BotFather` 回复里的 `t.me/<你的机器人>` 链接并发送 `/start`（激活对话）；再向 **`@userinfobot`** 发送 `/start` 获取纯数字 `Id`。
   - **群组 / 频道推送**：将机器人加入群组或设为频道管理员，在群内发送一条消息后访问 `https://api.telegram.org/bot<你的Token>/getUpdates`，读取 `chat.id`（超级群或频道通常以 `-100` 开头）。
3. 在 Live Monitor 新建 **「Telegram」** 渠道，填写 `Bot Token` 与 `Chat ID`；如部署环境访问官方接口受限，可在 `自定义 API Base URL` 填写自建反代地址。

<NotifChannelsGuide channel="telegram" />

### 字段与消息样式

- **必填项**：`Bot Token`、`Chat ID`。
- **可选项**：
  - **自定义 API Base URL**：默认 `https://api.telegram.org`；清空并保存恢复默认地址。
  - **优先发送直播封面**（`include_cover`）：开启后后端下载封面并通过 `sendPhoto` 上传（超时 25 秒）；失败时自动降级为 `sendMessage` 无图 HTML 卡片。
  - **显示链接预览**（`link_preview`）：控制 `link_preview_options.is_disabled`。
- **卡片模式（默认）**：HTML 富文本配 `inline_keyboard` 跳转按钮；**纯文本模式**使用 `sendMessage` 发送纯文本。

## 5. KOOK 机器人

### 配置步骤

1. **创建应用并获取 Token**：登录 [KOOK 开发者中心](https://developer.kookapp.cn/)，点击 **「新建应用」** 并进入应用管理页；在左侧点击 **「机器人」**，复制页面中的 `Token`（填入 Live Monitor 时带或不带 `Bot ` 前缀均可）。
2. **邀请机器人进入服务器**：点击左侧 **「邀请链接」**，勾选机器人所需角色权限（需包含目标频道的发送消息权限），复制生成的邀请链接并在浏览器中打开，选择目标服务器完成授权。
3. **开启开发者模式并复制频道 ID**：在 KOOK 电脑端左下角进入 **「用户设置 → 高级设置」** 开启 **「开发者模式」**；回到服务器列表，右键目标文字频道点击 **「复制 ID」** 获取 1–20 位纯数字频道 ID。
4. 在 Live Monitor 新建 **「KOOK」** 渠道，填写 `Bot Token` 与纯数字 `频道 ID`（不要填写频道链接或 `(chn)...(chn)` 提及）并保存测试。

<NotifChannelsGuide channel="kook" />

### 卡片发送与四级降级

- 调用官方 `POST /message/create`，默认发送 `type: 10` 的 `CardMessage`（含主题边栏、字段列表、封面模块与「进入直播间」链接按钮）；可选自定义 `API Base URL`（默认 `https://www.kookapp.cn/api/v3`）。
- 封面上传与故障兜底按四级依次执行：
  1. 后端下载封面上传至 `POST /asset/create`，使用返回的资产链接发图卡；
  2. 上传失败时，尝试受信任原始封面直链发图卡；
  3. 带封面卡片被拒绝时，重试无图 `CardMessage`；
  4. 无图卡片仍失败时，降级发送 `type: 9` 的 `KMarkdown` 文本消息。

## 6. 通用 Webhook

### 配置步骤

1. 在 Live Monitor 新建 **「通用 Webhook」** 渠道，填写目标接收服务的 `Webhook URL`（`http://` 或 `https://`）并选择 `请求方法`（默认 `POST`，支持 `GET / POST / PUT / PATCH / DELETE`）。
2. 如接收端需要鉴权，在 `请求头 JSON` 中填写键值均为字符串的 JSON 对象（例如 `{"Authorization": "Bearer your-token"}`）。
3. `自定义 JSON 模板` 留空时发送完整的 `NotificationEvent` JSON 对象；需要对接特定格式时可按下方变量编写模板。

<NotifChannelsGuide channel="webhook" />

### 模板变量与 JSON 转义规则

可用变量来自 `NotificationEvent` 字段：

`{{event_type}}`、`{{platform}}`、`{{occurred_at}}`、`{{streamer_id}}`、`{{streamer_name}}`、`{{alias}}`、`{{room_id}}`、`{{room_url}}`、`{{title}}`、`{{category}}`、`{{cover_url}}`、`{{duration_seconds}}`、`{{alert_scope}}`、`{{error_code}}`、`{{error_message}}`

- **位于 JSON 引号内**（如 `"title": "{{title}}"`）：自动执行 JSON 字符串转义，值为 `null` 时渲染为空字符串。
- **位于 JSON 引号外**（如 `"duration": {{duration_seconds}}`）：保留原始 JSON 类型（数字、布尔值、`null` 或字符串）。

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

### 配置步骤（以 QQ 邮箱为例）

1. 使用浏览器登录 [QQ 邮箱网页版](https://mail.qq.com)，点击右上角 **「设置」** → **「账号与安全」**（经典版在「账户」选项卡）。
2. 向下滚动找到 **「POP3/IMAP/SMTP/Exchange/CardDAV 服务」**，开启服务后点击 **「生成授权码」**。
3. 按页面提示使用绑定手机号完成短信验证，立即复制生成的 **16 位授权码**（关闭弹窗后无法再次查看）。
4. 在 Live Monitor 新建 **「SMTP 邮件」** 渠道，填写主机、端口、加密方式、完整邮箱账号与 **16 位授权码**（不要填写邮箱登录密码），保存后点击 **「测试发送」**。

<NotifChannelsGuide channel="smtp" />

### 常用邮箱 SMTP 参数参考

| 邮箱服务 | SMTP 主机 | 端口 | 加密方式 | 密码字段说明 |
| --- | --- | --- | --- | --- |
| **QQ 邮箱** | `smtp.qq.com` | `465` | `ssl` | 16 位客户端授权码 |
| **网易 163 邮箱** | `smtp.163.com` | `465` | `ssl` | 客户端授权密码 |
| **Gmail** | `smtp.gmail.com` | `587` | `starttls` | 开启两步验证后的应用专用密码 |
| **Outlook / Microsoft 365** | `smtp.office365.com` | `587` | `starttls` | 账号密码或应用密码 |

### 字段与消息样式

- **必填项**：`SMTP 主机`、`发件地址`、`收件地址`（多个邮箱用英文逗号分隔）。
- **端口留空规则**：按加密方式自动使用 `465`（`ssl`）或 `587`（`starttls` / `none`）。
- **卡片模式（默认）**：发送响应式 HTML 卡片邮件，状态顶栏按事件变色，后端下载的受信任封面以 **CID（`cid:stream-cover`）内嵌附件**形式插入，并附带纯文本 `multipart/alternative` 版本；**纯文本模式**仅发纯文本邮件。
