<div align="center">

<img src="packaging/fnos/ICON_256.PNG" alt="Live Monitor" width="88">

# 直播监控 · Live Monitor

面向自建部署的多平台直播状态看板，集中跟踪哔哩哔哩、虎牙、斗鱼与抖音主播的开播动态、历史记录和消息推送。

[![Docs](https://img.shields.io/badge/docs-app.shenb.net-4f46e5?style=flat-square)](https://app.shenb.net/Live-Monitor/)
[![Tag](https://img.shields.io/github/v/tag/shenbourne/Live-Monitor?style=flat-square&label=tag)](https://github.com/shenbourne/Live-Monitor/tags)
[![Docker Pulls](https://img.shields.io/docker/pulls/shenbourne/live-monitor?style=flat-square&logo=docker&logoColor=white)](https://hub.docker.com/r/shenbourne/live-monitor)
[![Build](https://img.shields.io/github/actions/workflow/status/shenbourne/Live-Monitor/docker-build.yml?style=flat-square&label=build)](https://github.com/shenbourne/Live-Monitor/actions/workflows/docker-build.yml)

[官网与文档](https://app.shenb.net/Live-Monitor/) · [功能](#功能) · [部署与安装](#部署与安装) · [使用](#使用) · [从源码构建](#从源码构建)

</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="snapshots/preview-dark.png">
    <img alt="Live Monitor Web 看板与微信小程序预览" src="snapshots/preview.png" width="92%">
  </picture>
</p>

## 功能

- **四个直播平台集中监控**：覆盖哔哩哔哩、虎牙、斗鱼与抖音，粘贴直播间链接或房间号即可解析预览并加入轮询。
- **概览看板与开播甘特图**：汇总在线直播、监控异常与平台健康；甘特图支持 1 天、3 天、7 天密度切换，固定主播列并标出每日午夜线和当前时间线。
- **单主播历史与热力图**：按近 7 天、近 30 天或全部查看场次统计、开播日历热力图以及列表/日历记录；跨午夜的直播会合并在同一条 24 小时轨道上展示。
- **八类通知渠道与卡片样式**：通知渠道支持企业微信、企业微信应用消息、飞书、钉钉、Telegram、KOOK、通用 Webhook 和 SMTP 邮件；除通用 Webhook 外均默认发送卡片或富媒体消息，也可切回纯文本，支持按主播绑定渠道与投递日志多维筛选。
- **抖音节流与 Cookie 维护**：对抖音按平台串行检测并随机等待，自动维护访客 Cookie；网页、小程序与浏览器扩展都能更新或清空各平台 Cookie。
- **配套小工具**：附带免构建的 [微信小程序](miniprogram/README.md) 与 [Chrome / Edge Cookie 同步扩展](browser-extension/README.md)，通过单行 `lmcfg://` 配置串在多端同步连接信息。
- **本地存储与配置迁移**：SQLite 保存状态与记录，Fernet 加密保存敏感凭据，支持访问密码、只读 API Token 以及 JSON 配置导入导出。

## 部署与安装

| 方式 | 产物 / 入口 | 说明 |
| --- | --- | --- |
| Docker Compose | `shenbourne/live-monitor:latest`（`amd64` / `arm64`） | 浏览器访问 `http://localhost:8080`，数据保存在 `./data`。 |
| 飞牛 fnOS | `dist/live-monitor*.fpk` | 宿主机 `8089` 映射容器 `8080`，桌面独立应用窗口打开，数据存在 `fnos-live-monitor-data` 卷。 |
| 微信小程序 | [miniprogram/](miniprogram/README.md) | 微信开发者工具直接导入，无需构建，支持 Cloudflare Access。 |
| 浏览器扩展 | [browser-extension/](browser-extension/README.md) | Chrome / Edge 加载已解压扩展（MV3），一键同步四个平台的登录 Cookie。 |

**Docker Compose**

复制 `.env.example` 为 `.env` 后拉取镜像启动。Linux 宿主机需为容器内的非 root 用户（UID/GID `10001`）提前建好数据目录；Docker Desktop 直接创建 `data` 文件夹即可。

```sh
cp .env.example .env
sudo install -d -m 0700 -o 10001 -g 10001 data
docker compose pull
docker compose up -d
```

局域网访问时将 `localhost` 换成宿主机 IP；基于本地源码构建时取消 `docker-compose.yml` 中 `build: .` 的注释，再运行 `docker compose up -d --build`。看板默认免登录，暴露到公网时需启用访问密码并搭配 HTTPS。

| 环境变量 | 说明 |
| --- | --- |
| `LIVE_MONITOR_IMAGE` | 镜像地址，默认 `shenbourne/live-monitor:latest`。 |
| `APP_ACCESS_PASSWORD` | 填写后开启密码登录，并接管 Web 设置里的密码字段。 |
| `APP_SECRET_KEY` | 可选的 Fernet 密钥；留空时由程序自动生成并写入 `data/.secret_key`。 |

**飞牛 fnOS**

在 fnOS 应用中心手动安装 `dist/` 中生成的 `.fpk`，安装向导仅需填写可选访问密码。包内 Compose 使用 `network_mode: bridge` 复用 Docker 内置网络，桌面入口 `live-monitor.main` 以 `iframe` 窗口打开看板。当前固定使用多架构镜像 `shenbourne/live-monitor:1.5.1@sha256:7c8931c55e048c665a835036e3e29e4bcf1e531a4b5916f9f76b6cfac3e84079`，离线安装需先把对应摘要的镜像导入 fnOS Docker。

**数据备份与迁移**

升级或迁移前备份整个 `data/` 目录（fnOS 对应 `fnos-live-monitor-data` 卷），还原到新环境时需一并带回 `.secret_key` 或注入原 `APP_SECRET_KEY`。只迁移主播与渠道时，可在系统设置导出配置 JSON（默认脱敏，勾选后包含凭据）；导入时主播按平台与房号合并，渠道按名称与类型合并，脱敏备份导入后补齐凭据即可启用。

## 使用

**添加主播与轮询。** 在「直播间」粘贴链接并点击「解析链接」预览信息，填写纯房间号时先选平台。首次同步默认静默；后续轮询中，开播确认 1 次即推送，下播连续确认 2 次后推送，采集失败保留上次确认状态。

**通知渠道与卡片样式。** 新建渠道后可直接点「测试发送」核对连通性，编辑已有渠道时锁定类型，列表支持一键启停；清空并保存自定义 `API Base URL` 会恢复为官方默认地址，不影响已保存的密钥。后端下载封面时复用图片代理的白名单、公网 IP 校验、大小限制与超时重试规则，同一事件在多渠道间共享封面缓存，拉图失败自动降级为无图卡片。

- **企业微信群机器人、飞书、钉钉**：填群机器人 Webhook URL，飞书与钉钉可另填加签密钥。企业微信按主播事件发 `news` 图文卡片（无链接事件发 `markdown`），飞书发 `interactive` 主题卡片，钉钉发带封面与按钮的 `actionCard`。
- **Telegram**：填 Bot Token 与 Chat ID，可选自定义 API Base URL（默认 `https://api.telegram.org`）、封面和链接预览开关；使用 HTML 富文本配 `inline_keyboard` 跳转按钮，开启封面时由后端下载并上传图片。
- **KOOK 机器人**：填 Bot Token（带或不带 `Bot ` 前缀都会自动规范化）与纯数字频道 ID，可选自定义 API Base URL（默认 `https://www.kookapp.cn/api/v3`）。调用官方 `POST /message/create` 发送 CardMessage 卡片（含封面与跳转按钮），失败时逐级降级至无图卡片或 KMarkdown 文本。
- **通用 Webhook**：填 Webhook URL，可选 HTTP 方法、请求头 JSON 与自定义 JSON 模板；模板支持 `{{event_type}}`、`{{streamer_name}}`、`{{title}}`、`{{room_url}}` 等字段，引号内自动转义、引号外保留 JSON 类型，留空时发送完整事件对象。
- **SMTP 邮件**：填主机、端口、加密方式、发件地址与收件地址，按需填写账号密码；默认发送带 CID 内嵌封面的 HTML 卡片邮件并附纯文本兜底。

### 企业微信应用消息

企业微信应用消息通过自建应用向成员直推通知，与企业微信群机器人相互独立：

1. 登录企业微信管理后台，在「我的企业 → 企业信息」复制企业 ID（CorpID）。
2. 进入「应用管理」创建自建应用，获取 AgentID 并查看或生成应用 Secret，再将接收成员加入「可见范围」。
3. 需要在个人微信收消息时，在应用详情开启「微信插件」/「在微信中接收企业消息」，并让成员启用或关注微信插件；只在企业微信客户端接收，确认成员位于可见范围即可。
4. 在 Live Monitor「通知」页选择「企业微信应用消息」，填入 CorpID、AgentID、应用 Secret 和接收成员 UserID。填 `@all` 发给可见范围内所有人，多人用 `|` 分隔账号（如 `userid1|userid2`），不能填姓名或手机号。
5. 按网络出口配置「代理地址 / API Base URL」：
   - **留空直连**：环境有固定公网出口 IP 且已加入「企业可信 IP」时，直连 `https://qyapi.weixin.qq.com`。后端先调 `GET /cgi-bin/gettoken` 获取 `access_token`，再调 `POST /cgi-bin/message/send?access_token=...` 发送卡片（有封面发 `news`，无封面带链接发 `textcard`；纯文本或无链接事件发 `msgtype: "text"`）。
   - **填写固定出口代理**：无固定公网 IP 时，填入固定出口上的云函数或反代地址（`http://` 或 `https://`，可带路径前缀，尾斜杠可选），后端保留前缀并拼接 `/cgi-bin/gettoken` 与 `/cgi-bin/message/send`。

Live Monitor 不能绕过企业微信的企业可信 IP 或域名限制。代理会经手 Corp Secret 和 `access_token`，请只使用自己可控且可信的代理，并避免在代理日志中记录完整请求 URL。后端按企业、应用、代理与 Secret 维度隔离缓存 `access_token`，临近过期自动刷新并在失效时重试一次，响应与日志均不输出完整凭据。

**抖音 Cookie。** 平台出现验证页、登录拦截或限流时，在浏览器登录抖音并打开直播间，从开发者工具「网络」面板里发往 `live.douyin.com` 的请求标头复制 `Cookie` 填入「系统设置 → 抖音 Cookie」（可同步填 `User-Agent`），再点「立即检测」，或用浏览器扩展一键同步。

**只读 API。** `GET /healthz` 始终公开；在系统设置生成只读 API Token 后，可通过 Bearer 鉴权调用 `GET /api/v1/status/summary` 与 `GET /api/v1/streamers`：

```sh
curl -H "Authorization: Bearer $LIVE_MONITOR_TOKEN" http://localhost:8080/api/v1/status/summary
```

## 从源码构建

需要 Python 3.12 与 Node.js 20，以下命令在仓库根目录执行：

```sh
python -m pip install -e './backend[test]'
python -m pytest backend/tests -q
npm --prefix frontend ci
npm --prefix frontend run typecheck
npm --prefix frontend run build
DATA_DIR=./data python -m app.main
```

Windows PowerShell 下先设置 `$env:DATA_DIR = './data'` 再运行 `python -m app.main`。开发前端时另开终端执行 `npm --prefix frontend run dev`，Vite 会将 `/api` 代理到本机 `8080` 端口。

**打包飞牛 fnOS 签名包**

需要支持签名的 `fnpack`（1.3.4 及以上），先运行 `fnpack cert import` 导入开发者证书并用 `fnpack cert status` 确认有效。产物输出到 `dist/`，脚本默认执行签名并在 Windows 上自动补齐 `cmd/` 权限。

```sh
sh scripts/build-fpk.sh
```

```powershell
./scripts/build-fpk.ps1 -FnpackPath 'C:\工具\fnpack.exe'
```

| 流程 | 触发与配置 |
| --- | --- |
| CI 校验 | 向 `main` 推送或提 PR 时，`.github/workflows/docker-build.yml` 自动运行后端测试与前端构建。 |
| 多架构发布 | 在仓库 Secrets 配置 `DOCKERHUB_USERNAME` 与 `DOCKERHUB_TOKEN` 后，推送正式标签（如 `v1.5.1`）自动构建并推送 `linux/amd64` 与 `linux/arm64` 镜像；也可在 Actions 手动运行更新 `latest`。 |

## 支持

给仓库点一个 Star 是支持项目最直接的方式；Bug 反馈与功能建议请提交到 [GitHub Issues](https://github.com/shenbourne/Live-Monitor/issues)。

<a href="https://star-history.com/#shenbourne/Live-Monitor&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=shenbourne/Live-Monitor&type=Date&theme=dark">
    <img alt="Star history" src="https://api.star-history.com/svg?repos=shenbourne/Live-Monitor&type=Date" width="640">
  </picture>
</a>
