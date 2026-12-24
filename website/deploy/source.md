# 源码构建与打包

如果你希望在本地运行开发环境、参与功能开发，或者自行构建已签名的飞牛 fnOS `.fpk` 安装包，可以按本页步骤操作。

## 环境要求

- **Python 3.12+**（后端基于 FastAPI、Uvicorn、aiosqlite、httpx、Pydantic、cryptography）
- **Node.js 20+**（前端基于 Vue 3、TypeScript、Vite）
- 打包 fnOS `.fpk` 时需额外安装支持签名的 **`fnpack` 1.3.4 及以上版本**

## 从源码构建与运行

以下命令均在仓库根目录执行：

```sh
# 1. 安装后端依赖与测试套件
python -m pip install -e './backend[test]'

# 2. 运行后端单元测试
python -m pytest backend/tests -q

# 3. 安装前端依赖、执行类型检查并构建静态产物
npm --prefix frontend ci
npm --prefix frontend run typecheck
npm --prefix frontend run build

# 4. 启动服务（默认监听 0.0.0.0:8080，加载 frontend/dist）
DATA_DIR=./data python -m app.main
```

Windows PowerShell 下请先设置环境变量再启动后端：

```powershell
$env:DATA_DIR = './data'
python -m app.main
```

启动完成后访问 `http://localhost:8080`。

## 本地前后端开发调试

开发前端界面时，保持后端在 `8080` 端口运行，另开一个终端启动 Vite 开发服务器：

```sh
npm --prefix frontend run dev
```

Vite 会自动将 `/api` 请求代理到本机 `8080` 端口，修改前端组件即可实时热更新。

同时可运行前端与小程序的 Node 原生单元测试：

```sh
(cd frontend && node --test)
(cd miniprogram && node --test)
```

## 打包飞牛 fnOS 签名包

1. 先通过 `fnpack` 导入并检查开发者签名证书：

```sh
fnpack cert import
fnpack cert status
```

2. 在仓库根目录执行打包脚本（产物输出至 `dist/`，默认执行签名）：

- **Linux / macOS**：

```sh
sh scripts/build-fpk.sh
```

- **Windows PowerShell**（脚本会自动补齐 `cmd/` 可执行权限）：

```powershell
./scripts/build-fpk.ps1 -FnpackPath 'C:\工具\fnpack.exe'
```

打包脚本会将 `packaging/fnos/` 复制到临时暂存目录、设置 `cmd/*` 权限为 `755` 并调用 `fnpack build`，完成后将 `.fpk` 移动至 `dist/`。

## GitHub Actions CI 与多架构发布流程

仓库自带 `.github/workflows/docker-build.yml` 自动化工作流：

| 流程 | 触发条件与行为 |
| --- | --- |
| **CI 校验** | 向 `main` 分支推送或提交 PR 时，自动运行 Python 3.12 后端 `pytest` 与 Node 20 前端 `typecheck` + `build`。 |
| **多架构镜像发布** | 配置仓库 Secrets（`DOCKERHUB_USERNAME`、`DOCKERHUB_TOKEN`）后，推送 `v*` 正式标签（如 `v1.5.0`）会自动通过 QEMU + Buildx 构建并推送 `linux/amd64` 与 `linux/arm64` 多架构镜像；也可在 GitHub Actions 页面手动触发 `workflow_dispatch` 更新 `latest` 标签。 |
