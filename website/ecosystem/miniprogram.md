# 微信小程序

**Live 追播看板** 微信小程序正式版已上线，可直接使用微信扫码或在微信搜一搜打开。仓库 `miniprogram/` 目录同样完整开源且**无需安装 npm 依赖或构建步骤**，如需绑定自有后端合法域名，可直接导入微信开发者工具预览、上传体验版或发布自有版本。建议搭配 Live Monitor `1.5.0` 或更高版本，便于与浏览器扩展通过 `lmcfg://` 同步连接配置。

<MiniProgramQrCard />

## 核心能力

<MiniProgramShowcase />

- **概览与甘特图**：展示正在直播卡片（点击直达主播历史），开播甘特图支持 1 天、3 天、7 天密度切换、按平台/分组/主播筛选、固定主播列、每日午夜线、当前时间线及边界增量加载。
- **两栏紧凑直播间卡片与主播历史**：封面和头像优先走后端签名图片代理，失败依次回退另一张图片和首字占位；主播历史页支持近 7 天 / 近 30 天 / 全部统计、开播日历热力图以及列表与日历视图。
- **移动端维护平台 Cookie**：在「设置 → 平台 Cookie 配置」支持查看、粘贴更新或清空抖音、B站、虎牙、斗鱼四个平台的 Cookie，保存后可立即触发刷新检测；受限直播间标示「上次直播 · 检测受限」。
- **Bearer 会话鉴权与 Cloudflare Access**：支持访问密码登录获取 Bearer 会话，并原生支持附加 Cloudflare Access Service Token 请求头。

## 导入与体验版发布步骤

1. 打开微信开发者工具，选择 **「导入项目」**，项目目录选择仓库中的 `miniprogram/`。
   - 默认的 `touristappid` 仅用于本地预览；准备上传体验版或发布时，请在 `miniprogram/project.config.json` 中替换为自己的小程序 AppID。
2. 在微信公众平台 → 开发管理 → 开发设置 → 服务器域名中，将你的 Live Monitor 后端 **HTTPS 域名**同时添加到 **request 合法域名** 与 **downloadFile 合法域名**（需满足微信证书与端口规范）。
3. 在小程序连接页填写后端 HTTPS 地址与访问密码（后端免密时可留空）；如启用 Cloudflare Access，一并填写 Service Token 的 Client ID 与 Client Secret。
4. 使用具备上传权限的微信账号在开发者工具点击 **「上传」**，填写版本号（如 `1.5.0`）与说明。在微信公众平台「版本管理」中，可先设为 **体验版** 供自己或受信任成员日常使用，也可以提交审核后正式发布。

## Cloudflare Access 配置要点

如果你的实例托管在 Cloudflare Access 之后：

1. 在 Cloudflare Zero Trust 创建 **Service Token**，并在保护 API 的 Access 应用中配置允许该 Service Token 的 **Service Auth** 策略。
2. 将 `Client ID` 和 `Client Secret` 填入小程序连接页或设置页，小程序的每次 API 请求都会自动携带 `CF-Access-Client-Id` 与 `CF-Access-Client-Secret`。
3. **放行签名图片代理路径**：微信小程序的 `<image>` 组件无法携带自定义请求头。请在 Access 应用的 `Destinations → Public path overrides` 中，**仅添加精确路径 `/api/v1/proxy/image`**（或为该精确路径创建更具体的 Access 应用并设置 `Bypass → Include → Everyone`），其余 `/api/v1/*` 仍保持 Service Auth 保护。
4. **部署后校验**：
   - 不带 Service Token 请求 `/api/v1/auth/me` 应继续被 Cloudflare Access 拦截；
   - 不带请求头访问已签名的 `/api/v1/proxy/image?...` 应能正常显示图片；
   - 缺少有效签名的 `/api/v1/proxy/image` 请求会由 Live Monitor 后端直接返回 `403`。
5. 反向代理需把 `/api/v1/` 的查询参数完整透传给后端，不要重写签名参数；图片域名应与小程序填写的后端域名一致。

::: warning 凭据安全提示
Service Token 仅保存在设备本地存储，不写入小程序代码。若后端本身开启了免密模式，请确保通过 Cloudflare Tunnel 或源站防火墙阻止绕过 Access 直接访问后端，并仅向受信任的体验成员分发 Service Token。
:::

## `lmcfg://` 一键粘贴与导出连接配置

连接页与设置页均提供 **「从剪贴板一键粘贴配置」**，设置页额外提供 **「一键复制连接配置」**，可与 [Chrome / Edge 浏览器扩展](/ecosystem/extension) 无损互通。

支持的 4 种剪贴板格式：

1. **`lmcfg://` 单行紧凑串**：`lmcfg://<base64url(utf8-json)>`，由「一键复制连接配置」生成。
2. **JSON 对象**：如 `{"baseUrl":"...","password":"...","token":"...","cfClientId":"...","cfClientSecret":"..."}`，兼容 `base_url`、`url`、`cf_client_id`、`CF-Access-Client-Id`、`client_id`、`cf_client_secret`、`CF-Access-Client-Secret`、`client_secret` 等常见键名变体。
3. **多行 `KEY=VALUE` / `KEY: VALUE` 文本**：忽略空行与 `#` 注释，按首个 `=` 或 `:` 切分（不截断 `https://`），自动去除值首尾引号，兼容本地 `live-monitor-cf-service-token.txt` 整段粘贴。
4. **裸 URL**：整段文本仅为单个 `http://...` 或 `https://...` 时自动识别为 `baseUrl`。

粘贴时仅回填文本中实际出现且非空的字段，不会误清空其他已有值；导出串包含表单中的凭据，请仅通过可信渠道在个人设备间传输。

## 已知限制与开发测试

- **域名与 HTTPS 要求**：正式版与体验版小程序均要求后端使用已在微信公众平台备案并配置为合法域名的 HTTPS 地址，无法直连纯内网 IP 或自签名证书。
- **图片代理日志**：应用自身不记录图片代理访问日志，但反向代理或 Cloudflare 日志可能包含短时有效（15 分钟）的图片签名 URL，请勿公开这些代理日志。
- **本地单元测试**：在仓库 `miniprogram/` 目录执行 `node --test`，可直接在 Node.js 中验证请求鉴权、Cookie 更新、直播状态展示、甘特图坐标与历史记录统计逻辑。
