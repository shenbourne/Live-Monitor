# 直播监控实现与验证报告

验证日期：2026-12-17。所有结果均为本机执行；未提交或推送 Git。

## 交付目录

```text
.
├── backend/
│   ├── app/
│   │   ├── adapters/         # 四个平台
│   │   ├── monitor/          # 状态机、分平台调度器
│   │   ├── notifiers/        # 六类通知及派发
│   │   ├── routers/          # REST API
│   │   └── auth.py, config.py, crypto.py, db.py, main.py, models.py
│   ├── tests/                # 数据库、适配器、通知、状态机、API 测试
│   └── pyproject.toml
├── frontend/
│   ├── src/                  # Vue 页面、组件、API 和样式
│   ├── index.html, package.json, package-lock.json
│   └── tsconfig.json, vite.config.ts
├── packaging/fnos/
│   ├── app/docker/docker-compose.yaml
│   ├── app/ui/               # 桌面入口和图标
│   ├── cmd/                  # 生命周期和安装脚本
│   ├── config/               # 权限、资源
│   ├── wizard/install
│   ├── ICON.PNG, ICON_256.PNG, manifest
├── scripts/build-fpk.sh, scripts/build-fpk.ps1
├── docs/superpowers/         # 原始批准的设计和计划
├── .github/workflows/        # CI、多架构镜像发布
├── Dockerfile, docker-compose.yml, .env.example
└── README.md
```

## 实测结果

- 安装依赖：`uv pip install --python .venv/Scripts/python.exe './backend[test]'` 成功，包含 `tzdata`。
- 后端：`.venv/Scripts/python.exe -m pytest backend/tests -q`，**74 passed in 106.70s**。覆盖持久状态及重启会话、不重复通知、失败不改变下播状态、并发锁、平台及主播异常告警去重、独立只读 Token、环境变量密码、脱敏密钥保留、平台地址验证、通知签名和安全模板等。
- 前端：`npm --prefix frontend run typecheck` 零错误；`npm --prefix frontend run build` 成功，Vite 6.4.6，46 modules transformed，built in 1.72s。锁文件包含 Linux x64 和 arm64 的 esbuild、Rollup 可选包。
- 非容器原生 HTTP 烟测：Uvicorn 启动后 `GET /healthz` 为 `200 {"status":"ok"}`，`GET /` 和 JS 资源均为 200；创建主播和通知渠道均为 201；结束并重启进程后，两条记录均以 200 读取，ID 和内容保持不变。验证进程及临时数据库已清理。此结果不替代容器测试。
- 无 Cookie 实网采集：哔哩哔哩房间 6 为 `ok, is_live=True`，房间 22672998 为 `ok, is_live=False`；虎牙为 `ok, is_live=True`；斗鱼为 `ok, is_live=False`；抖音为 `auth_required, is_live=None`。各平台状态会变化；抖音未用真实 Cookie 验证。
- fnOS 和交付配置：4 个 JSON、4 个 YAML 解析通过；manifest 的 7 个关键字段及桌面入口匹配；`ICON.PNG` 为 64×64，`ICON_256.PNG` 为 256×256，且与桌面图标一致。安装向导仅保留可选访问密码，镜像由 Compose 固定为已验证的 `1.2.2` 多架构摘要。
- 脚本和 Compose：Git Bash `-n` 检查 `scripts/build-fpk.sh`、`packaging/fnos/cmd/main`、`packaging/fnos/cmd/install_init` 均通过；PowerShell Parser 检查 `scripts/build-fpk.ps1` 为 0 错误；独立及 fnOS 两个 `docker compose ... config --quiet` 退出码均为 0。

## 未完成的环境验收

- `docker build -t live-monitor:local .` 退出码 1，Docker Desktop Linux daemon 不可用，原始错误：

  ```text
  ERROR: failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine; check if the path is correct and if the daemon is running: open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.
  ```

  因而未建立镜像或容器，未进行要求的容器内 HTTP 和重启持久化验收。Docker daemon 可用后应重新构建，并以临时数据目录验证后清理容器和目录。
- `fnpack is not on PATH`，因此未构建 `.fpk`；包结构检查不能证明实际 fnOS 安装、运行、权限或 Windows 打包过程可用。
- 未实际连接六类外部通知服务、未使用真实抖音 Cookie，也未在 fnOS 真机上验收。
- 自动审批以 `blocked by policy` 拒绝了递归删除工作区验证缓存的命令；因此 `.verify/`、`.venv/`、`frontend/node_modules/`、`frontend/dist/`、`backend/build/`、Python/pytest 缓存和 egg-info 等仍留在本机。它们均被 `.gitignore` 忽略，烟测临时数据库已由测试程序删除。
