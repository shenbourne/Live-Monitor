# 通知能力总览与封面缓存

Live Monitor 内置 **8 类通知渠道**，支持按事件类型订阅（开播、下播、标题变更、监控异常），也支持按主播绑定不同渠道，避免无关消息打扰。

## 八类通知渠道能力对比

| 渠道类型 | 卡片 / 富媒体默认格式 | 封面支持 | 鉴权 / 加签 | 自定义 API Base URL | 切回纯文本 |
| --- | --- | --- | --- | --- | --- |
| **企业微信群机器人** | `news` 图文卡片（无链接事件自动切 `markdown`） | 外链封面（白名单校验） | Webhook URL | — | 支持（`markdown`） |
| **企业微信应用消息** | 有封面 `news` / 无封面带链接 `textcard` | 外链封面（白名单校验） | CorpID + AgentID + Secret | 支持（可信 IP 代理） | 支持（`text`） |
| **飞书群机器人** | `interactive` 宽屏主题卡片 + 按钮 | 无封面（主题色顶栏） | Webhook URL + 可选加签密钥 | — | 支持（`post`） |
| **钉钉群机器人** | `actionCard` 封面卡片 + 单按钮 | 外链封面（白名单校验） | Webhook URL + 可选加签密钥 | — | 支持（`markdown`） |
| **Telegram** | HTML 富文本 + `inline_keyboard` 按钮 | 后端安全拉图并上传 `sendPhoto` | Bot Token | 支持（默认 `api.telegram.org`） | 支持（`sendMessage`） |
| **KOOK 机器人** | `CardMessage`（`type: 10`）含封面与按钮 | 后端拉图上传 `/asset/create` + 四级降级 | `Bot Token`（自动规范化前缀） | 支持（默认 `kookapp.cn/api/v3`） | 支持（`KMarkdown`） |
| **通用 Webhook** | 自定义 JSON 模板或完整事件对象 | 事件字段含 `cover_url` | 自定义 HTTP 请求头 JSON | Webhook URL 任意配置 | — |
| **SMTP 邮件** | HTML 卡片邮件（附纯文本 multipart 兜底） | 后端安全拉图并 CID 内嵌封面 | 可选账号密码 + STARTTLS / SSL | SMTP 主机与端口 | 支持（纯文本邮件） |

## 渠道管理交互特性

- **编辑时锁定渠道类型**：新建渠道时可通过带图标的胶囊选择渠道类型；编辑已有渠道时锁定类型，避免误切导致旧加密凭据错配。
- **一键启停与测试发送**：渠道列表支持直接开关启停；新建或编辑后可点击 **「测试发送」** 即时验证网络连通性与凭据是否正确。
- **清空自定义反代地址**：对于支持自定义 `API Base URL` 的渠道（企业微信应用消息、Telegram、KOOK），清空该字段并保存会恢复为官方默认地址，同时不会清除已保存的加密密钥。

## 封面安全拉取、共享缓存与降级规则

为了防止 SSRF 风险、减轻上游图床压力并保证推送稳定性，通知系统下载或校验封面时统一复用图片代理的安全边界：

1. **域名白名单与 HTTPS 限制**：仅信任不含端口和凭据的 HTTPS 平台图床域名（`*.hdslb.com`、`*.msstatic.com`、`*.douyucdn.cn`、`*.douyinpic.com`、`*.byteimg.com`），不信任域名直接跳过封面。
2. **公网 IP 校验与防重定向**：下载封面时先解析 DNS，拒绝内网、环回、保留与多播地址，禁止跟随 HTTP 重定向，限制响应体不超过 **5 MB**、超时 **8 秒**，且必须返回 `image/*` 媒体类型。
3. **瞬态错误自动重试**：遇到 HTTP `429` / `500` / `502` / `503` / `504` 或网络超时，最多尝试 3 次（退避间隔 `0.4s`、`1.0s`）。
4. **单事件跨渠道共享缓存**：同一条直播事件同时推送给多个需要下载封面的渠道（例如 Telegram + KOOK + SMTP）时，封面图片只下载一次并在各渠道间共享。
5. **拉图失败自动降级**：任意环节拉取或上传封面失败时，不会中断整条通知推送，而是自动降级为无图卡片或纯文本消息发出。

## 投递日志四维组合筛选

「通知」页底部的投递日志记录了每次推送的渠道名称、主播、事件类型、结果状态、尝试次数、耗时（毫秒）与脱敏后的错误信息，并支持按以下四个维度自由组合筛选（对应接口 `GET /api/v1/notification-logs`）：

- **渠道**（`channel_id`）
- **主播**（`streamer_id`）
- **事件类型**（`event_type`：`stream_online` / `stream_offline` / `title_changed` / `monitor_alert` / `test`）
- **投递结果**（`status`：`success` / `failed`）

## 详细配置文档

- [企业微信应用消息配置指南](/notifications/wecom-app)（含直连与固定出口可信 IP 代理说明）
- [其他七类通知渠道详细配置](/notifications/channels)
