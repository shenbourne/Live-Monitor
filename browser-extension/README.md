# Live-Monitor 浏览器一键同步 Cookie 扩展（MV3）

纯原生、零构建步骤的 Chrome / Edge Manifest V3 扩展：一键读取本机已登录的抖音、B站、虎牙、斗鱼 Cookie（含 `HttpOnly` 关键项），通过 Live-Monitor 官方 **Bearer 鉴权** 安全同步到你的自建实例，并可选立即触发刷新检测。

## 1 分钟安装加载

1. 打开 Chrome 的 `chrome://extensions/`（或 Edge 的 `edge://extensions/`）。
2. 开启右上角 **「开发者模式」**。
3. 点击 **「加载已解压的扩展程序」**，选择本仓库中的 `browser-extension` 目录即可完成安装。
4. 建议将扩展固定到浏览器工具栏，方便随时点击同步。

## 使用说明

### 方式一：一键同步（推荐，需后端开启访问密码）

出于 CSRF 安全保护，本扩展 **不会** 剥离或伪造 `Origin` / `Sec-Fetch-Site` 请求头，而是严格使用 Live-Monitor 官方正式鉴权（`Authorization: Bearer <token>`）：

1. 先在 Live-Monitor 的「系统设置」中配置 **访问密码**（或通过环境变量 `LIVE_MONITOR_ACCESS_PASSWORD` 配置）。
2. 在浏览器中正常登录目标直播平台（例如 `https://live.douyin.com/`）。
3. 点击扩展图标，在「连接配置」中填写：
   - **后端地址**：如 `http://192.168.1.10:8089` 或 `https://live.example.com`
   - **访问密码**：与 Live-Monitor 一致的访问密码（首次点击「测试连接」或「一键同步」时会自动调用 `POST /api/v1/auth/login` 获取并缓存 Bearer Token；也可在高级选项中手动填入已获取的 Bearer Token）
4. 点击 **「保存配置」**，再点击 **「测试连接」**，按浏览器弹窗提示授予该后端域名的访问权限。
5. 回到顶部选择平台（默认高亮 **抖音**），点击 **「一键同步到 Live-Monitor」**。扩展会自动：
   - 读取并去重合并该平台 Cookie（如 `live.douyin.com` 优先于 `.douyin.com`）；
   - `GET /api/v1/settings` 拉取当前配置 → 仅替换目标平台 `cookie`（完整保留其他平台与全局设置）→ `PUT /api/v1/settings`；
   - 若勾选「同步后立即刷新检测」，继续调用 `POST /api/v1/streamers/check-all` 并回读最新平台健康状态。

### 方式二：未开启访问密码时使用「复制 Header 字符串」

如果你的 Live-Monitor 实例处于内网免密模式（`password_enabled: false`）：

- 直接点击 **「复制 Header 字符串」**，扩展会自动合并并序列化标准 `k=v; k2=v2`（同样包含 `HttpOnly` 项）到剪贴板，然后粘贴到 Live-Monitor Web 或小程序的「系统设置 → Cookie」即可。

### Cloudflare Access（可选）

如果你的 Live-Monitor 部署在 Cloudflare Access 之后：

1. 展开「连接配置 → 高级选项：手动 Bearer Token / Cloudflare Access」。
2. 填入 Service Token 的 `CF-Access-Client-Id` 与 `CF-Access-Client-Secret` 并保存。
3. 请求将自动附带这两个官方请求头；若被 Cloudflare Access 拦截（302 / HTML 登录页 / 非后端 JSON 403），弹窗会给出明确提示。

## 权限与隐私安全说明

- `cookies` + 四个直播平台 `host_permissions`（`*.douyin.com`、`*.bilibili.com`、`*.huya.com`、`*.douyu.com`）：仅在点击弹窗检测、复制或同步时于本地读取对应平台的登录 Cookie。
- `optional_host_permissions`（`http://*/*`、`https://*/*`）：仅在你主动点击「测试连接」或「一键同步」时，按需申请你所填写后端源的访问权限。
- `storage`：将后端地址、访问密码、缓存 Bearer Token、可选 Cloudflare Service Token 保存在本机 `chrome.storage.local`；**绝不**保存 Cookie 明文，**绝不**在界面或控制台打印 Cookie 明文，也**不申请** `declarativeNetRequest` 等请求头修改权限。

## 常见问题

- **提示「当前后端未开启访问密码…」**：请在 Live-Monitor 设置访问密码以启用方式 A Bearer 一键推送，或直接使用「复制 Header 字符串」手动粘贴。
- **提示「被 Cloudflare Access 拦截…」**：请核对 `CF-Access-Client-Id` 与 `CF-Access-Client-Secret` 是否成对填写正确，且对应 Access Policy 已放行该 Service Token。
- **提示「抖音：未读取到可用 Cookie」或缺少 `ttwid` / `sessionid`**：请先在当前浏览器打开 `https://live.douyin.com/` 完成登录并刷新页面，再点击「重新检测」。
- **Bearer Token 过期或改了后端密码**：点击「一键同步」时若已保存最新访问密码会自动重登；也可在连接配置中更新密码或点击「清除已缓存 Token」。

## 一键粘贴与导出连接配置

连接配置面板（点击「连接配置」展开）顶部提供双按钮操作条：

1. **「从剪贴板一键粘贴」**：
   - 点击时尝试 `navigator.clipboard.readText()`；
   - 若剪贴板读取被拒绝或不可用，优雅降级展示内联粘贴文本框 +「解析并填充」按钮，用户可 `Ctrl+V` 粘贴后点击解析；
   - 解析成功后按非空匹配项回填 `baseUrl`、`password`、`manualToken`、`cfClientId`、`cfClientSecret`（未出现的字段保持原值不误清空）；
   - 若解析出 `manualToken`、`cfClientId` 或 `cfClientSecret`，**自动展开**对应的 `<details>` 高级选项面板；
   - 用脱敏文案提示已填充字段（如「已填充：后端地址、Client ID、Client Secret」），绝不把 Secret/Password/Token 明文写进状态文案或 `console`。

2. **「复制一键配置串」**：
   - 将当前连接表单非空配置打包为单行 `lmcfg://...` 写入剪贴板，提示「已复制一键配置串，可在小程序或另一台设备一键粘贴」。

支持的输入格式（与小程序完全一致）：
- **`lmcfg://` 单行紧凑串**：`lmcfg://<base64url(utf8-json)>`，两端互通；
- **JSON 对象**：兼容蛇形/短横线/大小写变体键名（`base_url`、`url`、`cf_client_id`、`CF-Access-Client-Id`、`client_id`、`cf_client_secret`、`CF-Access-Client-Secret`、`client_secret` 等）；
- **多行 `KEY=VALUE` / `KEY: VALUE` 文本**：自动忽略空行与 `#` 注释，`https://` 不被截断，去除首尾引号；
- **裸 URL**：单个 `https://...` 自动识别为 `baseUrl`。

**权限说明**：扩展 **不新增** `clipboardRead` 等额外危险权限（仍保持最小权限 `["cookies", "storage"]`）；剪贴板读取通过用户点击触发，失败时降级到内联粘贴框兜底。
