<script setup lang="ts">
import { RELEASE } from '../.vitepress/data/release'
</script>

# Chrome / Edge Cookie 同步扩展

仓库 `browser-extension/` 目录提供了一个纯原生、零构建步骤的 **Manifest V3 浏览器扩展**，用于一键读取本机 Chrome / Edge 中已登录的 **抖音、哔哩哔哩、虎牙、斗鱼** Cookie（包含浏览器脚本无法直接读取的 `HttpOnly` 关键项），并通过 Live Monitor 官方 **Bearer 鉴权**安全同步到你的自建实例。

## 安装加载（MV3）

<ExtensionGuideVisuals scene="download" />

1. 点击上方按钮直接下载，或前往 <a :href="RELEASE.links.releasePage" target="_blank" rel="noreferrer">GitHub Release {{ RELEASE.tag }}</a> 下载独立的 <code>{{ RELEASE.extensionZipName }}</code> 并解压得到 `browser-extension` 文件夹（也可直接使用克隆仓库内的 `browser-extension/` 目录）。
2. 在 Chrome 地址栏打开 `chrome://extensions/`（或在 Edge 中打开 `edge://extensions/`）。
3. 开启右上角的 **「开发者模式」**。
4. 点击 **「加载已解压的扩展程序」**，选择解压后的 `browser-extension` 目录即可完成安装。
5. 建议将扩展图标固定到浏览器工具栏，方便遇到平台风控时随时一键同步。

<ExtensionGuideVisuals scene="install" />

## 使用方式

### 方式一：一键同步到 Live Monitor（推荐，需后端开启访问密码）

出于 CSRF 安全保护，扩展不会剥离或伪造 `Origin` / `Sec-Fetch-Site` 请求头，而是严格使用官方 Bearer 鉴权（`Authorization: Bearer <token>`）：

1. 先在 Live Monitor「系统设置」中启用**访问密码**（或通过 Docker 环境变量 `APP_ACCESS_PASSWORD` 配置）。
2. 在当前浏览器中正常登录目标直播平台（例如 `https://live.douyin.com/`）。
3. 点击扩展图标，展开「连接配置」并填写：
   - **后端地址**：如 `http://192.168.1.10:8089` 或 `https://live.example.com`
   - **访问密码**：与实例一致的访问密码（首次点击「测试连接」或「一键同步」时自动调用 `POST /api/v1/auth/login` 获取并缓存 Bearer Token；也可在高级选项中手动填入 Bearer Token）
4. 点击 **「保存配置」**，再点击 **「测试连接」**，按浏览器弹窗提示授予所填后端域名的可选访问权限。
5. 选择目标平台（默认高亮**抖音**），点击 **「一键同步到 Live-Monitor」**：
   - 自动读取并去重合并该平台 Cookie（如 `live.douyin.com` 优先于 `.douyin.com`）；
   - 拉取 `GET /api/v1/settings`，仅替换目标平台 `cookie` 字段（完整保留其他平台与全局设置）后调用 `PUT /api/v1/settings` 保存；
   - 若勾选 **「同步后立即刷新检测」**，会自动触发 `POST /api/v1/streamers/check-all` 并回读平台最新健康状态。

<ExtensionGuideVisuals scene="sync" />

### 方式二：内网免密实例使用「复制 Header 字符串」

如果你的 Live Monitor 实例运行在免密模式（`password_enabled: false`）：

- 直接在扩展中点击 **「复制 Header 字符串」**，扩展会将含 `HttpOnly` 项的完整 Cookie 合并序列化为标准 `k=v; k2=v2` 格式写入剪贴板。
- 回到 Live Monitor Web 看板或微信小程序的「系统设置 → 平台 Cookie」粘贴保存即可。

### 搭配 Cloudflare Access

若实例部署在 Cloudflare Access 之后：

1. 展开「连接配置 → 高级选项：手动 Bearer Token / Cloudflare Access」。
2. 填入 Service Token 的 `CF-Access-Client-Id` 与 `CF-Access-Client-Secret` 并保存。
3. 扩展请求会自动附带这两个官方请求头；若被 Access 拦截（302 / HTML 登录页 / 非后端 JSON 403），弹窗会给出明确提示。

## `lmcfg://` 连接配置一键互通

展开「连接配置」顶部即可看到两个快捷按钮，与 [微信小程序](/ecosystem/miniprogram) 完全互通：

- **从剪贴板一键粘贴**：尝试读取剪贴板（若浏览器拒绝剪贴板读取，则自动降级展示内联粘贴框 +「解析并填充」按钮），支持 `lmcfg://` 单行紧凑串、JSON 对象、多行 `KEY=VALUE` / `KEY: VALUE` 文本与裸 URL；解析出高级凭据时自动展开高级选项面板，仅以脱敏字段名提示填充结果。
- **复制一键配置串**：将当前非空连接表单打包为单行 `lmcfg://<base64url(utf8-json)>` 写入剪贴板，可在微信小程序或另一台电脑的扩展中直接粘贴。

<ExtensionGuideVisuals scene="lmcfg" />

## 权限与隐私说明

| 权限 | 用途说明 |
| --- | --- |
| `cookies` + 四平台 `host_permissions` | 仅在你主动点击检测、复制或同步时于本地读取 `*.douyin.com`、`*.bilibili.com`、`*.huya.com`、`*.douyu.com` 的登录 Cookie。 |
| `optional_host_permissions`（`http://*/*`、`https://*/*`） | 仅在你点击「测试连接」或「一键同步」时，按需申请你所填后端地址的访问权限。 |
| `storage` | 仅将后端地址、访问密码、缓存 Token 与可选 Cloudflare Service Token 保存在本机 `chrome.storage.local`；**绝不**持久化 Cookie 明文，也**不申请** `declarativeNetRequest` 或 `clipboardRead` 等额外权限。 |
