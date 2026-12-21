# Live Monitor 微信小程序

原生小程序，无需安装依赖或构建。建议搭配 Live Monitor `1.3.2` 或更高版本，便于与浏览器扩展同步连接配置。后端提供 Bearer 会话鉴权、签名图片代理和平台 Cookie 清空。

1. 在微信开发者工具选择“导入项目”，目录选择本 `miniprogram` 目录。`touristappid` 仅用于本地预览；在 `project.config.json` 中替换为自己的小程序 AppID。
2. 在微信公众平台为该小程序配置后端 HTTPS 域名为合法 **request** 和 **downloadFile** 域名。域名证书、端口及域名格式须符合微信要求。
3. 在连接页填写后端 HTTPS 地址和访问密码；后端未启用密码时可以留空。若启用 Cloudflare Access，填写服务令牌的 Client ID 和 Client Secret。令牌只保存在设备本地存储，不写入项目文件；退出或更换设备时应按需撤销服务令牌。
4. 在开发者工具中选择“上传”，填写版本及说明；在微信公众平台的版本管理中添加体验成员并选择体验版。此工作区未执行上传。

## Cloudflare Access

为公网应用创建 Service Token，并在保护 API 的 Access 应用中配置允许该 Service Token 的 Service Auth 策略。将 Client ID 与 Client Secret 填入小程序连接或设置页；每次 API 请求携带 `CF-Access-Client-Id` 和 `CF-Access-Client-Secret`。后端可保持免密；也可以启用访问密码作为额外鉴权。

小程序图片组件不能携带这些请求头。在 Access 应用的 `Destinations → Public path overrides` 中，仅添加精确路径 `/api/v1/proxy/image`，应用并保存。也可以为同一域名上的这条精确路径创建更具体的 Access 应用，并添加 `Bypass → Include → Everyone` 策略。保留其余 API 的 Service Auth。部署后验证无服务令牌的 `/api/v1/auth/me` 仍被 Access 拦截，同时无请求头的已签名图片能正常加载，缺签名的图片请求由后端返回 `403`。

反向代理需把 `/api/v1/` 的查询字符串完整转发到后端，不要重写签名参数。应用自身不记录图片代理访问日志，反向代理或 Cloudflare 日志仍可能包含短时有效的图片签名 URL，应避免公开这些日志。图片域名应与小程序填写的后端域名一致。

后端免密时，请通过 Cloudflare Tunnel 或源站访问限制阻止公网直接访问后端。设备上的 Service Token 拥有该 Access 策略授予的权限，仅发给受信任的体验成员。

## 平台 Cookie

在「设置 → 平台 Cookie 配置」选择抖音、B 站、虎牙或斗鱼，可查看配置状态、粘贴新 Cookie，或清空所选平台的 Cookie。保存或清空成功后，点击「立即刷新直播状态」即可检测。平台认证或限流期间，直播间列表显示「上次直播 · 检测受限」。

在 `miniprogram/` 目录运行 `node --test` 可验证请求鉴权、Cookie 更新、直播状态展示、甘特图坐标和历史日历切分。

## 阶段二界面

直播间页使用两栏紧凑卡片，封面和头像优先加载后端签名代理图，失败时依次回退到另一张图片和首字占位。点击卡片进入主播历史页，历史页提供概览、列表、三日、周、月五种视图，并保留复制链接、立即检测、启停监控、编辑和删除操作。

概览页按 1天、3天或 7天控制可视时间轴密度，并支持按平台、分组、主播筛选；以固定主播列和可横向拖动的时间轴展示甘特图。时间轴会向过去和未来连续扩展，并按新暴露区间增量请求重叠场次；时间范围计算、甘特图坐标、跨午夜切分、日历网格和统计聚合位于 `utils/schedule.js`，可以直接在 Node.js 中测试。

小程序页面中的普通交互控件统一使用带 `role="button"` 的 `<view>`，以避免微信客户端 `style: v2` 对原生按钮的垂直内边距和最小高度产生影响。当前页面模板不保留原生按钮控件。

## 一键粘贴与导出连接配置

连接页（登录页）与设置页均提供 **「从剪贴板一键粘贴配置」** 按钮，设置页额外提供 **「一键复制连接配置」** 按钮，支持以下格式：

1. **`lmcfg://` 单行紧凑串**：`lmcfg://<base64url(utf8-json)>`，由「一键复制」生成，可在小程序与浏览器扩展间无损往返。
2. **JSON 对象**：如 `{"baseUrl":"...","password":"...","token":"...","cfClientId":"...","cfClientSecret":"..."}`，兼容蛇形/短横线/大小写变体键名（`base_url`、`url`、`cf_client_id`、`CF-Access-Client-Id`、`client_id`、`cf_client_secret`、`CF-Access-Client-Secret`、`client_secret` 等）。
3. **多行 `KEY=VALUE` / `KEY: VALUE` 文本**（原生兼容用户本机 `live-monitor-cf-service-token.txt` 整段复制）：
   - 自动忽略空行与 `#` 开头注释行；
   - 按第一个 `=` 或 `:` 切分（`https://` 不会被截断）；
   - 自动去除值首尾空白与成对单/双引号；
   - 键名归一化映射：`baseUrl`/`password`/`token`/`cfClientId`/`cfClientSecret` 对应常见变体。
4. **裸 URL**：若整段文本仅为单个 `https://...` 或 `http://...`，自动识别为 `baseUrl`。

粘贴时仅回填文本中实际出现且非空的字段，保留表单中的其他值。成功时提示已填充的字段名，例如「已填充：后端地址、Client ID、Client Secret」。格式有误时提示支持的配置格式。

设置页粘贴后可先检查表单，再点击「验证并保存连接」。访问密码只用于登录，保存连接后会清空密码输入框。

「一键复制连接配置」会把当前表单的非空字段打包为单行 `lmcfg://...` 写入剪贴板，供小程序或浏览器扩展粘贴。配置串包含表单中填写的凭据，请通过可信渠道传递。
