# 直播监控 Live Monitor

在同一个看板关注哔哩哔哩、虎牙、斗鱼和抖音主播，查看开播状态与直播记录。通知渠道支持企业微信、飞书、钉钉、Telegram、通用 Webhook 和 SMTP。

`1.3.0` 新增 Web 概览页甘特图与主播五视图历史日历，支持按时间范围查询直播记录和图片代理；微信小程序补充紧凑双栏卡片、甘特图与五视图历史日历，并统一全局清零按钮交互。[浏览器扩展](browser-extension/README.md)和[微信小程序](miniprogram/README.md)可通过 `lmcfg://` 配置串互相导入及导出连接配置。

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

推送到 `main` 或向 `main` 提交 Pull Request 时运行后端测试和前端构建。配置 Secrets 后，推送正式版本 Git 标签（如 `v1.3.0`），测试通过后将 `1.3.0`、`1.3` 和 `latest` 推送到 Docker Hub。也可以在 Actions 中选择 **Build and Push Docker Image**，从 `main` 手动运行并更新 `latest`。自动发版构建 `linux/amd64` 和 `linux/arm64` 两种架构。

## 飞牛 fnOS

将飞牛 `fnpack` 放到 PATH，在项目根目录运行相应脚本。PowerShell 也可用 `-FnpackPath` 指定可执行文件，生成无签名包时用 Python 3 补齐 Linux 执行权限。新版 `fnpack` 可用 `--nosign` 或 `-NoSign` 请求无签名构建。

```sh
sh scripts/build-fpk.sh
```

```powershell
./scripts/build-fpk.ps1 -FnpackPath 'C:\工具\fnpack.exe'
```

在 fnOS 应用中心手动安装 `dist/` 中生成的 `.fpk`。应用默认使用宿主机的 `8089` 端口，容器内监听 `8080`。安装向导可设置访问密码。应用桌面图标在浏览器打开看板，状态数据保存在挂载到 `/data` 的 Docker 命名卷 `fnos-live-monitor-data` 中。

fnOS 安装包使用 `shenbourne/live-monitor:1.3.0` 多架构镜像，安装向导仅设置可选访问密码。Docker Hub 构建完成后，将最终 OCI index digest 同步到 `packaging/fnos/app/docker/docker-compose.yaml`。离线安装时，先将带有此标签且适配设备架构的镜像导入 fnOS 的 Docker，再安装应用。

## 使用

- 在直播看板添加房号或直播间链接。粘贴链接后可点击「解析链接」预览主播信息。使用纯房号时先选平台。
- 在通知渠道设置订阅事件并测试发送。主播可指定渠道或静音，平台级异常发送到订阅监控异常的全局启用渠道。
- 监控默认在首次同步时静默。后续开播默认一次确认，下播两次连续确认。采集失败会保留上一次确认的直播状态，抖音风控触发平台退避。
- 系统设置可导出和导入配置 JSON。默认脱敏，勾选后才能导出通知及平台凭据。导入按平台与房号合并主播，按名称和类型合并渠道。脱敏备份导入新实例时，需要补齐渠道凭据再启用。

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
