# 直播监控 Live Monitor

在同一个看板关注哔哩哔哩、虎牙、斗鱼和抖音主播，查看开播状态与直播记录。通知渠道支持企业微信、企业微信应用消息、飞书、钉钉、Telegram、KOOK、通用 Webhook 和 SMTP。

`1.4.1` 修复 fnOS 桌面入口默认以独立应用窗口打开，发布包统一使用已注册身份 `live-monitor`、兼容旧数据卷 `fnos-live-monitor-data` 并由开发者证书签名。`1.4.0` 新增 KOOK 机器人与企业微信应用消息通知渠道，支持自定义 API Base URL、固定出口代理、`access_token` 缓存与失效重试；通知渠道弹窗改为带图标的胶囊单选组，编辑时锁定渠道类型，列表改用启停开关，推送投递日志支持按渠道、事件、结果和主播组合筛选；Web 品牌标题统一为「直播监控」。

抖音检测支持串行节流与访客 Cookie 维护。网页和小程序会标示检测受限的直播间，小程序支持更新或清空各平台 Cookie。

## Docker Compose

在项目目录复制 `.env.example` 为 `.env`，然后启动服务。Linux 上先为镜像的非 root 用户准备数据目录。Docker Desktop 上创建 `data` 文件夹即可。

```sh
cp .env.example .env
sudo install -d -m 0700 -o 10001 -g 10001 data
docker compose pull
docker compose up -d
```

浏览器打开 `http://localhost:8080`，局域网访问时将 `localhost` 换成宿主机地址。`.env` 中的 `LIVE_MONITOR_IMAGE` 可以换用其他仓库或版本。自行构建时，取消 Compose 的 `build: .` 注释并执行 `docker compose up -d --build`。

| 环境变量 | 用途 |
| --- | --- |
| `LIVE_MONITOR_IMAGE` | 默认 `shenbourne/live-monitor:latest`。 |
| `APP_ACCESS_PASSWORD` | 非空时启用密码保护并接管 Web 设置中的密码字段。 |
| `APP_SECRET_KEY` | 可选的 Fernet 密钥。留空时自动生成并保存在 `data/.secret_key`。 |

`data/` 保存 SQLite、直播记录、通知配置和加密密钥。升级前备份该目录。还原数据时同时还原 `.secret_key`，或注入原来的 `APP_SECRET_KEY`。局域网默认免登录，反向代理到公网时请启用访问密码与 HTTPS。

## 镜像发布

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加仓库 Secrets。`DOCKERHUB_USERNAME` 填写 Docker Hub 用户名，`DOCKERHUB_TOKEN` 填写有镜像推送权限的 Docker Hub 访问令牌。

推送到 `main` 或向 `main` 提交 Pull Request 时运行后端测试和前端构建。配置 Secrets 后，推送正式版本 Git 标签（如 `v1.4.1`），测试通过后将 `1.4.1` 和 `1.4` 推送到 Docker Hub。可以在 Actions 中选择 **Build and Push Docker Image**，从 `main` 手动运行并更新 `latest`。发版同时构建 `linux/amd64` 和 `linux/arm64`。

## 飞牛 fnOS

将支持签名的飞牛 `fnpack` 1.3.4 或更高版本放到 PATH，并先用 `fnpack cert import` 导入开发者证书，再在项目根目录运行相应脚本。PowerShell 也可用 `-FnpackPath` 指定可执行文件，并可用 `-KeyPath` / `-CertPath` 指定签名材料。构建脚本默认执行真实签名（不传入 `--nosign`），并在 Windows 上补齐 `cmd/` 生命周期脚本的 Linux 执行权限；正式发布前可用 `fnpack cert status` 确认证书有效。

```sh
sh scripts/build-fpk.sh
```

```powershell
./scripts/build-fpk.ps1 -FnpackPath 'C:\工具\fnpack.exe'
```

在 fnOS 应用中心手动安装 `dist/` 中生成的 `live-monitor*.fpk`。应用默认使用宿主机的 `8089` 端口，容器内监听 `8080`。安装向导可设置访问密码。桌面入口 `live-monitor.main` 使用 `type: "iframe"`，在 fnOS 桌面窗口内以独立应用窗口打开看板；状态数据保存在挂载到 `/data` 的 Docker 命名卷 `fnos-live-monitor-data` 中，并兼容旧版数据卷。

fnOS 安装包固定使用多架构镜像 `shenbourne/live-monitor:1.4.1@sha256:b502bf12dc25235992ae5d7f5498e3c8998ab97543e772ea3be25a7bbda07033`，安装向导仅设置可选访问密码。离线安装时，先将此镜像（含对应摘要）导入 fnOS 的 Docker，再安装应用。

## 使用

- 在直播看板添加房号或直播间链接。粘贴链接后可点击「解析链接」预览主播信息。使用纯房号时先选平台。
- 在通知渠道设置订阅事件并测试发送。主播可指定渠道或静音，平台级异常发送到订阅监控异常的全局启用渠道。
- 监控默认在首次同步时静默。后续开播默认一次确认，下播两次连续确认。采集失败会保留上一次确认的直播状态，抖音风控触发平台退避。
- 系统设置可导出和导入配置 JSON。默认脱敏，勾选后才能导出通知及平台凭据。导入按平台与房号合并主播，按名称和类型合并渠道。脱敏备份导入新实例时，需要补齐渠道凭据再启用。

### 通知渠道

- **企业微信群机器人、飞书、钉钉**：填写对应群机器人的 Webhook URL；飞书和钉钉可另外填写加签密钥。
- **企业微信应用消息**：使用企业微信自建应用向成员发送文本应用消息，填写 CorpID、AgentID、应用 Secret 和接收成员 UserID，可选代理地址 / API Base URL；配置步骤见下文。
- **Telegram Bot**：填写 Bot Token 和 Chat ID，可选自定义 API Base URL（留空使用 `https://api.telegram.org`），并可设置优先发送封面和链接预览。
- **KOOK 机器人**：在 KOOK 开发者中心创建机器人并邀请到目标频道，填写 Bot Token 和频道 ID。Bot Token 可带或不带 `Bot ` 前缀，系统会自动去重；可选自定义 API Base URL，留空默认使用 `https://www.kookapp.cn/api/v3`。消息通过官方 `POST /message/create` 接口以 KMarkdown（`type: 9`）发送。
- **通用 Webhook**：填写 Webhook URL，可选请求方法、请求头 JSON 与自定义 JSON 模板（见下文）。
- **SMTP 邮件**：填写 SMTP 主机、端口、加密方式、发件地址和收件地址；用户名与密码按需填写。

### 企业微信应用消息

企业微信应用消息通过自建应用直接通知成员，与上面的企业微信群机器人（Webhook）是两个独立渠道。

1. 登录企业微信管理后台，在「我的企业 → 企业信息」复制企业 ID（CorpID）。
2. 在「应用管理」创建自建应用，进入应用详情获取 AgentID，并查看或生成应用 Secret。在「可见范围」中将需要接收通知的成员加入应用可见范围。
3. 如需成员在微信中接收应用消息，请在应用详情中开启「微信插件」/「在微信中接收企业消息」，并让成员启用或关注微信插件（如应用设置为仅在微信中接收，也请确认成员已开启微信插件）；仅在企业微信客户端接收时，确保成员在应用可见范围内即可。
4. 在 Live-Monitor 的「通知渠道」选择「企业微信应用消息」，填写 CorpID、AgentID、应用 Secret 和接收成员 UserID。接收成员可填写 `@all`（应用可见范围内全部成员），或多个成员账号用 `|` 分隔，例如 `userid1|userid2`；请填写企业微信成员账号（UserID），不要填写姓名或手机号。
5. 根据网络出口选择代理地址：
   - **代理地址留空**：Live-Monitor 所在网络具有固定公网出口 IP，并已将该 IP 加入企业微信应用的「企业可信 IP」时，直接访问 `https://qyapi.weixin.qq.com`。系统先调用 `GET /cgi-bin/gettoken` 获取 `access_token`，再调用 `POST /cgi-bin/message/send?access_token=...` 发送文本消息（`msgtype: "text"`）。
   - **填写代理地址 / API Base URL**：当 Live-Monitor 无法提供固定出口 IP 或无法直接加入可信 IP 时，可填写部署在固定公网出口上的云函数或反向代理地址。地址仅支持 `http://` 或 `https://`，可带路径前缀，尾部有无 `/` 均可；系统会保留路径前缀并拼接 `/cgi-bin/gettoken` 与 `/cgi-bin/message/send`。消息正文沿用 Live-Monitor 现有通知文本，包含直播标题与直播间链接。

Live-Monitor 本身不能绕过企业微信的企业可信 IP 或域名限制；直连失败时仍需在企业微信侧完成可信 IP 配置。代理会经手 Corp Secret 和 `access_token`，请只使用自己可控且可信的代理，并避免在代理侧记录完整请求 URL 或敏感日志。Live-Monitor 会按企业、应用、代理和 Secret 隔离缓存 `access_token`，结合有效期提前刷新，并在 token 失效时重试一次；API 输出、投递日志与报错不会返回完整 Secret 或 `access_token`。

### 抖音 Cookie

遇到验证页、登录拦截或限流时，可在浏览器登录自己的抖音账号，打开对应直播间，在开发者工具的「网络」中重新加载页面。选中发送给 `live.douyin.com` 的请求，在「请求标头」复制 Cookie 字段的值。将它填入「系统设置 → 抖音 Cookie」并保存，随后可点「立即检测」确认状态。遇到 Cookie 过期时重复该步骤。需要时可以在同一处填写对应的 User-Agent。

### API

`GET /healthz` 始终公开。可在系统设置中生成只读 Token，供 `GET /api/v1/status/summary` 和 `GET /api/v1/streamers` 使用。

```sh
curl -H "Authorization: Bearer $LIVE_MONITOR_TOKEN" http://localhost:8080/api/v1/status/summary
```

通用 Webhook 的 JSON 模板支持 `{{event_type}}`、`{{streamer_name}}`、`{{title}}`、`{{room_url}}` 等事件字段。引号内的变量会自动转义，引号外的变量保留 JSON 类型。模板留空时发送完整事件对象。

## 本地开发

需要 Python 3.12 与 Node.js 20。安装和运行命令可在项目根目录执行。

```sh
python -m pip install -e './backend[test]'
python -m pytest backend/tests -v
npm --prefix frontend ci
npm --prefix frontend run typecheck
npm --prefix frontend run build
DATA_DIR=./data python -m app.main
```

Windows PowerShell 中使用 `$env:DATA_DIR = './data'` 后执行 `python -m app.main`。开发前端时，可另外运行 `npm --prefix frontend run dev`，Vite 会将 API 请求代理到本机 8080 端口。
