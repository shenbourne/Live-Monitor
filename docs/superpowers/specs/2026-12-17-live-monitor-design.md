# 四平台主播直播状态监控工具（live-monitor）设计文档

- **日期**：2026-12-17
- **目标仓库**：`D:\Users\Projects\live-monitor`（默认拟定，可在审批时修改）
- **默认镜像地址**：根目录 Compose 使用 `ghcr.io/shenbourne/live-monitor:latest`，fnOS 安装包固定使用已验证的 `shenbourne/live-monitor:1.2.2` 多架构镜像摘要
- **交付形态**：独立 Docker 服务（单容器全栈）+ 飞牛 fnOS 应用包工程（`.fpk`）+ GitHub Actions 自动构建推送 GHCR

---

## 1. 背景与目标（Intent & Why）

用户希望在一个统一、轻量、可长期运行于 NAS / Docker 环境的工具中，持续监控自己选定的**虎牙、斗鱼、哔哩哔哩、抖音**四个平台主播的开播状态：
- 打开网页即可一眼看到“谁正在直播、播什么、播了多久”，并一键直达直播间；
- 当关注的主播开播（及可选下播/换标题）时，能及时、可靠地通过常用渠道收到推送，不再需要逐个打开四个 App 刷关注列表；
- 既能用标准 `docker compose` 部署到任意 Docker 宿主机，也能作为飞牛 fnOS 应用安装在 NAS 上使用。

### 目标（Goals）
1. **四平台覆盖**：支持虎牙、斗鱼、哔哩哔哩、抖音选定主播的添加、识别与定时状态轮询。
2. **可靠的状态判定与防抖**：区分“确认下播”与“网络/风控/解析失败”，避免接口偶发波动或容器重启导致误报轰炸。
3. **直观的 Web 看板与管理**：单容器同端口提供完整 Web UI，支持粘贴链接/房号添加主播、在线置顶展示、手动刷新、渠道管理与测试发送、开播历史查询、平台 Cookie 与轮询配置。
4. **多渠道推送**：内置**企业微信 / 飞书 / 钉钉机器人、Telegram Bot、通用自定义 Webhook、邮件 (SMTP)** 四大类通知能力，带投递日志与失败重试。
5. **标准 Docker + fnOS 交付**：单容器多架构镜像（`linux/amd64`, `linux/arm64`），提供 GitHub Actions 自动构建推送 GHCR，以及固定已验证镜像摘要的飞牛 fnOS `.fpk` 打包工程。

### 非目标（Non-Goals）
- **不做自动录播 / 拉流转码 / 弹幕抓取**（保持轻量、低 CPU 与零大磁盘占用）。
- **不做多租户 SaaS 或复杂权限体系**（定位个人/家庭自托管工具）。
- **不内置破解验证码或重型无头浏览器作为必选依赖**（抖音风控通过可选 Cookie 配置、独立退避轮询与显式异常告警处理）。

### 反目标（Anti-Goals，技术上能跑但依然算失败的情况）
- **假告警/重复轰炸**：网络超时、限流、Cookie 过期或容器重启后把在线主播误判下播再重新开播，反复推送。
- **单平台故障拖垮全局**：抖音触发风控或超时，导致 B站/虎牙/斗鱼轮询卡死。
- **敏感凭据泄漏**：Cookie、SMTP 密码、Webhook 密钥在前端接口明文回显或打进日志。
- **升级丢数据**：更新容器镜像或 fnOS 应用后，主播列表、通知配置与历史记录丢失。

---

## 2. 技术方案对比与选型（Approaches）

在进入设计前对比了 3 种单容器实现方案：

| 方案 | 架构 | 优势 | 权衡 |
|---|---|---|---|
| **方案 A（已选）** | **Python（FastAPI + asyncio + SQLite）+ Vue 3 静态前端，单容器全栈** | 四平台抓取解析生态成熟、接口变动维护成本最低；单容器单端口、内存 ~60–100 MB，契合 NAS | 镜像约 130–180 MB（`python:3.12-slim`） |
| 方案 B | Node.js / TypeScript（Fastify + Vue 3 + SQLite） | 前后端同语言，直接执行 JS 片段自然 | 国内直播抓取参考和社区实践少于 Python |
| 方案 C | Go 单二进制 + `embed` 前端 + SQLite | 镜像极小（30–50 MB）、内存极低 | 面对直播平台前端规则/风控变化时迭代调试成本偏高 |

**选型结论（主人已确认）**：采用 **方案 A**。本项目的核心维护风险不在并发吞吐，而在平台接口演进与抖音风控适配，Python 方案综合长期维护成本最优。

---

## 3. 核心架构设计

### 3.1 总体结构（单容器同端口）

```text
Browser / fnOS Desktop / External Dashboard
                 │ HTTP :8080
                 ▼
┌──────────────────────────────────────────────────────────┐
│                 Docker Container (:8080)                 │
│  ┌─────────────────────────┐  ┌───────────────────────┐  │
│  │ Static SPA (Vue 3 dist) │  │ REST API (/api/v1/*)  │  │
│  └─────────────────────────┘  └──────────┬────────────┘  │
│                                          │               │
│  ┌───────────────────────────────────────▼────────────┐  │
│  │        Scheduler & State Machine (asyncio)         │  │
│  │  - 按平台独立轮询队列 + 并发限流 + 退避重试        │  │
│  │  - 状态防抖 + 会话记录 + 事件分发                  │  │
│  └──────────┬────────────────────────────┬────────────┘  │
│             ▼                            ▼               │
│  ┌─────────────────────┐      ┌───────────────────────┐  │
│  │ Platform Adapters   │      │ Notification Engine   │  │
│  │ - Bilibili          │      │ - 企微 / 飞书 / 钉钉  │  │
│  │ - Huya              │      │ - Telegram Bot        │  │
│  │ - Douyu             │      │ - Custom Webhook      │  │
│  │ - Douyin (+Cookie)  │      │ - SMTP Email          │  │
│  └─────────────────────┘      └───────────────────────┘  │
│                          │                               │
│                          ▼                               │
│               SQLite (/data/live_monitor.db)             │
└──────────────────────────────────────────────────────────┘
```

### 3.2 四平台适配器规范

每个平台实现统一抽象 `PlatformAdapter`：
- `can_handle(raw_input: str) -> bool`：根据 URL 域名或特征判断是否归属本平台。
- `resolve_target(raw_input: str, config: PlatformConfig) -> ResolvedStreamer`：支持粘贴常见直播间 URL、短链或纯房间号，解析出标准化的 `platform`、`room_id`、`room_url`、初始 `nickname`（若可获取）。
- `fetch_status(streamer: Streamer, config: PlatformConfig) -> FetchResult`：返回统一快照：
  - `outcome`: `ok` | `auth_required` | `rate_limited` | `not_found` | `network_error` | `parse_error`
  - `is_live`: `bool | None`（仅 `outcome == ok` 时有效）
  - `streamer_name`, `title`, `category`, `cover_url`, `avatar_url`, `room_url`, `live_started_at`, `viewer_count`（均允许缺省）
  - `error_message`: 供 UI 展示和日志记录的简明中文错误说明

各平台适配要点：
1. **哔哩哔哩 (`bilibili`)**：支持 `live.bilibili.com/<room_id>`、短房号、纯数字房号；查询房间状态与主播基本信息，支持可选 Cookie（应对风控）。
2. **虎牙 (`huya`)**：支持 `www.huya.com/<room_id>`（含纯数字与自定义字母房号）；从页面/公开状态接口提取开播状态、标题、分区、截图封面、主播名。
3. **斗鱼 (`douyu`)**：支持 `www.douyu.com/<room_id>`、`www.douyu.com/topic/...?rid=<id>`、纯数字房号；通过公开房间接口（兼容真实房号映射）获取开播状态、标题、分区、封面与开播时间。
4. **抖音 (`douyin`)**：支持 `live.douyin.com/<web_rid>`、`v.douyin.com/<short>`（自动跟随重定向解析 `web_rid`）及纯 `web_rid`；
   - 默认支持无 Cookie 尝试抓取，但**显式支持在设置页配置抖音 Cookie 与自定义 User-Agent**；
   - 检测到验证码页 / 登录拦截 / 403 / 429 时返回 `auth_required` 或 `rate_limited`，自动触发该平台退避（如间隔翻倍，上限可配），并在看板顶部与对应主播卡片上提示“抖音风控/需更新 Cookie”，**绝不误判为下播**。

### 3.3 调度器、状态机与防抖规则

- **平台隔离轮询**：四个平台各自独立循环与并发信号量（单平台并发默认 `2`、请求间带随机微小抖动 jitter，避免突发请求触发风控）；单平台阻塞或报错不影响其他平台。
- **默认轮询间隔（均可在网页调整）**：
  - B站 / 虎牙 / 斗鱼：`60` 秒
  - 抖音：`120` 秒（更克制以降低风控概率）
- **状态转换、重启语义与防抖**（所有主播的 `live_status` 与未结束的 `live_sessions` 均持久化在 SQLite 中，**容器重启绝不重置为 `unknown`**）：
  - 主播运行态字段：`live_status`（`unknown` / `live` / `offline`）、`health_status`（`healthy` / `degraded` / `auth_required`）、`consecutive_offline_hits`、`consecutive_failures`、`alert_sent`（主播级异常周期去重标记）。
  - 平台运行态表（`platform_runtime`）：按平台记录 `health_status`、`consecutive_auth_or_rate_errors`、`backoff_until`、`alert_sent`（平台级异常周期去重标记）。
  - **新添加主播首次同步（`unknown -> live / offline`）**：记录当前真实状态；若已在线则创建一条 `live_sessions`；默认**静默同步，不发推送**（可在设置中开启「新添加主播若已在播立即推送」）。
  - **容器重启后的状态衔接**：
    - 重启前已是 `live`、重启后仍在播：延续原 `live_sessions` 记录，**任何情况下绝不重复推送**。
    - 重启前是 `live`、停机期间已下播：按正常下播防抖（连续 2 次确认 `offline`）关闭原 `live_sessions`（`ended_at` 记为确认下播时间）。
    - 重启前是 `offline`、停机期间新开播：由设置项「启动首轮静默同步」（默认开启）控制——开启时首轮仅同步状态与新建 `live_sessions`、不发推送，避免久停重启后集中刷屏；关闭时正常推送 `stream_online`。
  - **暂停与恢复监控**：暂停期间不轮询且不发通知；恢复监控后的首次检测执行静默状态对齐（仍在线则延续原 `live_sessions`，已下播则关闭旧会话，刚开播则按首次同步规则静默建会话）。
  - **正常开播判定（`offline -> live`）**：默认连续命中 `1` 次 `is_live=True` 即确认开播，立即创建 `live_sessions` 记录并触发 `stream_online` 通知。
  - **正常下播判定（`live -> offline`）**：默认连续命中 `2` 次 `is_live=False` 才确认下播，关闭当前 `live_sessions` 记录（补填结束时间与持续时长），按规则决定是否发送 `stream_offline` 通知。
  - **采集失败与 `monitor_alert` 告警分层（采集失败绝不覆盖 `live_status`、绝不触发下播）**：
    - **平台级异常**（`auth_required` / `rate_limited`，如抖音 Cookie 过期或限流）：递增该平台的 `consecutive_auth_or_rate_errors` 并触发平台指数退避；连续达到 `2` 次时，**按平台触发且仅触发 1 次 `monitor_alert`（`alert_scope="platform"`）**，路由至所有订阅 `monitor_alert` 的全局启用渠道，直到该平台恢复一次 `ok` 后重置去重标记，彻底避免监控 N 个主播炸出 N 条告警。
    - **主播级异常**（单主播 `not_found` / `parse_error` / `network_error`）：保留原 `live_status` 不变，递增该主播 `consecutive_failures`；连续达到 `5` 次时，**按主播触发且仅触发 1 次 `monitor_alert`（`alert_scope="streamer"`）**，遵循该主播的通知路由（未单独绑定则走订阅 `monitor_alert` 的全局启用渠道），恢复 `ok` 后重置。
  - **标题变更**：若持续 `live` 且标题变化，记录新标题；仅当开启“标题变更通知”时才发送 `title_changed` 事件。

### 3.4 通知系统设计

统一 `NotificationEvent` 载荷：
- 公共字段：`event_type`（`stream_online` / `stream_offline` / `title_changed` / `monitor_alert` / `test`）、`platform`、`occurred_at`
- 主播相关字段（平台级告警时可为空）：`streamer_name`、`alias`、`room_id`、`room_url`、`title`、`category`、`cover_url`、`duration_seconds`（下播时）
- 告警相关字段（`monitor_alert` 时必填）：`alert_scope`（`platform` | `streamer`）、`error_code`、`error_message`

内置 4 大类渠道（与主人选择一一对应）：
1. **群机器人**：
   - **企业微信（`wecom`）**：Webhook URL，发送 Markdown 消息（含主播名、平台、标题、分区、直达链接）。
   - **飞书（`feishu`）**：Webhook URL + 可选签名密钥 `secret`（HMAC-SHA256 校验），发送交互卡片或富文本。
   - **钉钉（`dingtalk`）**：Webhook URL + 可选加签 `secret`，发送 Markdown 消息。
2. **Telegram Bot（`telegram`）**：Bot Token、Chat ID、可选自定义 API Base URL（用于反向代理）、可选启用带封面图（`sendPhoto`）或纯文本（`sendMessage`），支持链接预览。
3. **通用自定义 Webhook（`webhook`）**：URL、Method（默认 `POST`）、自定义 Headers（JSON）、可选自定义 JSON 模板（支持 `{{streamer_name}}` 等占位符；留空时发送标准结构化 JSON）。
4. **邮件（`smtp`）**：SMTP Host、Port、加密方式（`starttls` / `ssl` / `none`）、用户名、密码、发件人地址、收件人列表（逗号分隔），发送清晰 HTML + 纯文本双格式邮件。

通知策略与可靠性：
- **绑定方式**：默认发往所有“已启用”的全局渠道；也可对单个主播勾选指定渠道或单独静音。
- **事件开关**：每个渠道可配置订阅哪些事件（默认勾选 `stream_online`，可选 `stream_offline`、`title_changed`、`monitor_alert`）。
- **重试与日志**：发送失败最多重试 `2` 次（退避 3s / 10s），每次投递写入 `notification_logs`（含渠道名、主播、事件、状态、耗时、错误详情），前端可查。
- **测试按钮**：任意渠道支持一键发送测试消息并即时返回成功/错误详情。

### 3.5 Web 看板与页面规划

前端采用 Vue 3 + Vite + TypeScript（构建产物静态打包进容器，后端 FastAPI 统一托管 `/` 与 `/api/v1/*`）：

1. **实时看板（首页）**：
   - 顶部统计卡：开播中 / 监控总数 / 异常提醒，以及“立即全部刷新”按钮与自动轮询刷新（每 30 秒前端同步状态）。
   - 筛选栏：平台标签（全部 / 虎牙 / 斗鱼 / 哔哩哔哩 / 抖音）、分组筛选、关键字搜索、仅看开播开关。
   - 主播展示区：**开播中主播置顶**，以信息卡片呈现封面图、平台色标、主播名（备注优先）、标题、分区、已开播时长和“进入直播间”按钮；未开播主播折叠/紧凑列表展示；异常主播显示原因徽章与单条“立即检测”按钮。
2. **主播管理**：
   - “添加主播”弹窗：支持直接粘贴直播间链接或选择平台+输入房号，自动解析预览主播名与房间信息；支持设置自定义备注、分组、是否暂停监控、通知开关与指定通道。
   - 支持行内编辑、启用/暂停、立即检测、删除。
3. **通知渠道**：
   - 渠道列表（企微 / 飞书 / 钉钉 / Telegram / Webhook / SMTP），按类型动态渲染配置表单，敏感字段掩码保护。
   - 支持启用开关、事件订阅勾选、“测试发送”按钮，以及下方“最近推送日志”表格。
4. **开播记录**：
   - 按主播 / 平台筛选历史开播记录（开播时间、下播时间、直播时长、标题）。
5. **系统设置**：
   - 各平台轮询间隔、防抖阈值（开播确认次数 / 下播确认次数）、重启静默开关。
   - 平台扩展配置（尤其是抖音 / B站的可选 Cookie、User-Agent，仅掩码回显，留空保存不覆盖）。
   - 可选访问保护与鉴权优先级：
     - 默认局域网免登录开箱即用；
     - **环境变量优先（Env overrides UI）**：当 `APP_ACCESS_PASSWORD` 环境变量（含 fnOS 安装向导传入）非空时，容器每次启动以环境变量为准，Web 设置页显示“由环境变量托管（只读）”；当环境变量为空时，用户可在 Web 设置页自由开启/修改/关闭访问密码（哈希存入 SQLite）；
     - Web 登录后使用 `HttpOnly` Session Cookie 访问管理 API；同时在系统设置中支持**一键生成/重置只读 API Token**，便于外部仪表盘或脚本通过 `Authorization: Bearer <token>` 调用只读接口，无需暴露登录密码。
   - 配置导入 / 导出（JSON，敏感密钥默认脱敏，支持勾选导出）。

只读集成接口（同步提供，不增加复杂度）：
- `GET /healthz`：容器健康检查（**始终免鉴权**）。
- `GET /api/v1/status/summary`：返回在线人数、各平台汇总及当前开播列表（未开启访问保护时免鉴权；开启访问保护后支持 Session Cookie 或只读 Bearer API Token 访问）。

### 3.6 数据持久化与安全

- **数据目录**：容器内统一挂载 `/data`。
  - `/data/live_monitor.db`：SQLite 数据库（开启 `WAL` 模式与外键约束，启动时自动初始化与增量迁移）。
  - `/data/.secret_key`：若未通过环境变量 `APP_SECRET_KEY` 注入加密密钥，首次启动自动生成并持久化（权限 `600`），用于对称加密数据库中的敏感凭据（Cookie、SMTP 密码、Bot Token、Webhook Secret）。
- **日志脱敏**：任何 HTTP 请求日志、异常堆栈和通知日志均不得输出 Cookie、Token、密码或完整含秘钥 Webhook URL。

---

## 4. Docker、CI/CD 与飞牛 fnOS 交付设计

### 4.1 仓库目录结构

```text
D:\Users\Projects\live-monitor\
├── backend/                     # FastAPI 应用、适配器、调度器、通知器、SQLite 数据层
│   ├── app/
│   ├── tests/                   # pytest 单元测试与 API 集成测试
│   └── pyproject.toml
├── frontend/                    # Vue 3 + Vite + TypeScript Web 看板
│   ├── src/
│   └── package.json
├── packaging/
│   └── fnos/                    # 飞牛 fnOS .fpk 打包源码工程
│       ├── manifest
│       ├── ICON.PNG             # 64x64
│       ├── ICON_256.PNG         # 256x256
│       ├── config/
│       │   ├── privilege
│       │   └── resource
│       ├── wizard/
│       │   └── install          # 安装向导：配置可选访问密码（镜像固定，端口由 manifest 统一托管）
│       ├── app/
│       │   └── docker/
│       │       └── docker-compose.yaml
│       └── cmd/
│           └── main
├── scripts/
│   ├── build-fpk.sh             # Linux/macOS 下调用 fnpack 打包 .fpk
│   └── build-fpk.ps1            # Windows 下校验并调用 fnpack 打包 .fpk
├── .github/
│   └── workflows/
│       ├── ci.yml               # PR/Push 自动跑前后端测试 + Docker 构建检查
│       └── docker-publish.yml   # 构建 multi-arch (amd64/arm64) 镜像推送 GHCR
├── docs/
│   └── superpowers/specs/       # 归档本设计文档
├── Dockerfile                   # 多阶段构建（Node 构建前端 -> Python 3.12-slim 运行）
├── docker-compose.yml           # 独立 Docker 一键部署示例
├── .env.example
└── README.md                    # 独立 Docker 部署、fnOS 打包安装、抖音 Cookie 获取说明
```

### 4.2 Docker 镜像与 GHCR 发布

- **Dockerfile**：
  - Stage 1：`node:20-alpine` 安装依赖并执行 `npm run build` 生成静态资源。
  - Stage 2：`python:3.12-slim` 安装 Python 依赖，拷贝后端代码与前端 `dist/`，创建非 root 运行用户，声明 `VOLUME ["/data"]`、`EXPOSE 8080` 与 `HEALTHCHECK`。
- **GitHub Actions（`docker-publish.yml`）**：
  - 触发条件：打 `v*` 标签、推送到 `main`（仅发 `edge`/`latest` 可控）或手动 `workflow_dispatch`。
  - 使用 `docker/build-push-action` 构建 `linux/amd64,linux/arm64` 双架构镜像并推送至 `ghcr.io/${{ github.repository_owner }}/live-monitor`。
  - 根目录 `docker-compose.yml` 使用 `ghcr.io/shenbourne/live-monitor:latest`，`packaging/fnos/` 固定使用已验证的 `shenbourne/live-monitor:1.2.2` 多架构镜像摘要，避免升级时继续运行旧镜像。

### 4.3 飞牛 fnOS `.fpk` 应用包设计

- **`manifest`**：`appname=live-monitor`、`platform=all`、`source=thirdparty`、`service_port=8089`、`checkport=true`、`ctl_stop=true`（端口检测与桌面入口端口映射统一由 fnOS 的 `manifest` 与 `${TRIM_SERVICE_PORT:-8089}` 托管，不在向导中重复定义端口字段以免冲突）。
- **`wizard/install`**：安装向导仅提供可选访问密码，留空则局域网免登录，填写后注入容器 `APP_ACCESS_PASSWORD` 环境变量。镜像由 Compose 固定为已验证的 `1.2.2` 多架构摘要。
- **`app/docker/docker-compose.yaml`**：使用 `${TRIM_SERVICE_PORT:-8089}` 映射端口，使用名为 `fnos-live-monitor-data` 的 Docker 持久化卷挂载 `/data`，固定已验证的 `1.2.2` 多架构镜像摘要，`restart: unless-stopped`。
- **桌面入口与图标**：提供风格统一的 64×64 与 256×256 PNG 图标，安装后可从 fnOS 桌面直接打开 Web 看板。

---

## 5. 验收标准（Verification）

实现完成后必须通过以下验证并附实测输出：
1. **后端测试（`pytest`）**：
   - 四平台适配器（B站 / 虎牙 / 斗鱼 / 抖音）的 URL/房号解析测试 + 模拟开播/下播/风控/404/网络超时响应测试；
   - 状态机防抖测试（下播需连续 2 次确认、网络失败与风控不误判下播、首次同步静默）；
   - 四大类通知器（企微 / 飞书含加签 / 钉钉含加签 / Telegram / 自定义 Webhook 模板 / SMTP）的请求构造与失败重试单测；
   - REST API 端到端集成测试（主播 CRUD、渠道 CRUD + 测试发送、Cookie 掩码回显与加密落盘、访问密码开关）。
2. **前端验证**：TypeScript 类型检查与 `npm run build` 零错误通过。
3. **Docker 实测**：本机执行 `docker build` 成功构建镜像，启动容器并验证 `/healthz` 返回正常、前端首页可访问、通过 API 新增主播与通知渠道后重启容器数据仍持久化保留。
4. **fnOS 工程校验**：`packaging/fnos/` 下所有 JSON / YAML / manifest / shell 脚本语法校验通过，图标尺寸精确为 64×64 与 256×256；若本机存在 `fnpack` 则执行实际打包，否则明确说明并验证打包脚本。

---

## 6. 决策归属说明（供主人核对）

### 主人已明确决定的部分
- 交付形态：独立 Docker 服务 + 飞牛 fnOS 应用（`.fpk`）
- 核心能力：Web 看板 + 开播推送通知
- 仓库位置：`D:\Users\Projects` 下新建独立仓库
- 技术栈：方案 A — Python（FastAPI）+ Vue 3 单容器
- fnOS 镜像策略：固定已验证的多架构镜像摘要，GitHub Actions 仅负责应用镜像的既有发布流程
- 通知渠道：企业微信 / 飞书 / 钉钉机器人、Telegram Bot、通用自定义 Webhook、邮件 (SMTP)

### 设计中为你拟定的默认建议（审批时可直接确认或提出修改）
1. **目录与镜像名**：拟定项目路径为 `D:\Users\Projects\live-monitor`，默认 GHCR 镜像为 `ghcr.io/shenbourne/live-monitor:latest`，fnOS 安装包固定使用已验证的 `shenbourne/live-monitor:1.2.2` 多架构镜像摘要。
2. **访问鉴权与只读 Token**：默认局域网免登录开箱即用；环境变量 `APP_ACCESS_PASSWORD` 优先于 Web UI 设置；开启密码保护后支持生成独立只读 API Token 供外部调用 `/api/v1/status/summary`，`/healthz` 始终免鉴权。
3. **轮询、重启衔接与防抖**：B站/虎牙/斗鱼默认 60 秒、抖音默认 120 秒；开播 1 次确认即发、下播连续 2 次确认才发；`live_status` 持久化在 SQLite，重启后仍在播绝不重复推送，停机期间新开播默认首轮静默同步。
4. **告警去重分层**：平台风控/Cookie 失效按平台去重发 1 次 `monitor_alert`，单主播连续失败 5 次按主播去重发 1 次 `monitor_alert`，均在恢复后重置。
5. **fnOS 安装向导字段**：端口统一交由 `manifest` 的 `service_port=8089` 与 `${TRIM_SERVICE_PORT:-8089}` 托管，向导仅暴露「可选访问密码」，镜像固定为已验证的 `1.2.2` 多架构摘要。
6. **凭据保护**：Cookie / 密码 / Token 在 SQLite 中加密存储，API 仅掩码回显。

### 留给实现者（Codex）自主决断的部分
- Vue 3 UI 组件库与视觉细节（如 Tailwind CSS 或 Naive UI / Element Plus 轻量方案，保持简洁现代暗/亮色清晰可读即可）
- Python 内部模块划分、SQLite 访问方式（`aiosqlite` 或 `SQLAlchemy` 轻量封装）与具体加密库选择（如 `cryptography.fernet`）
- 各平台公开抓取端点与页面解析的具体实现细节及 mock fixture 构造
