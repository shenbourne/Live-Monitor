# 飞牛 fnOS 部署

Live Monitor 已在 **飞牛 fnOS 官方应用商店** 正式上架，直接在应用中心搜索安装即可，无需配置第三方源，并在 fnOS 桌面以独立应用窗口运行。

## 应用包关键信息

| 配置项 | 当前值（v1.5.0） |
| --- | --- |
| 应用包名（`appname`） | `live-monitor` |
| 桌面显示名称 | `直播监控` |
| 桌面入口（`desktop_applaunchname`） | `live-monitor.main`（`iframe` 独立应用窗口） |
| 默认端口映射 | 宿主机 `8089` → 容器 `8080`（受 `${TRIM_SERVICE_PORT:-8089}` 控制） |
| 网络模式 | `network_mode: bridge`（复用 Docker 内置网络） |
| 持久化数据卷 | Docker 命名卷 `fnos-live-monitor-data`（挂载到容器 `/data`） |
| 锁定多架构镜像 | `shenbourne/live-monitor:1.5.0@sha256:5bf20bfed1699f777ebc9a25efc0cab17855d3135596d1256e38a55c9d00eca5` |

## 安装方式

<FnosShowcase />

### 方式一：通过飞牛 fnOS 官方应用商店安装（推荐）

打开 fnOS **应用中心**，直接搜索 **「直播监控」** 或 `live-monitor` 点击安装即可；安装向导中按需填写可选访问密码（留空则免密）。

### 方式二：手动上传已签名 `.fpk` 安装（离线或自定义构建）

1. 获取已签名的 `dist/live-monitor*.fpk` 安装包（从发布渠道下载，或按 [源码构建与打包](/deploy/source) 自行使用 `fnpack` 构建签名包）。
2. 打开 fnOS **应用中心** → 点击 **手动安装** → 上传 `.fpk` 文件。
3. 在安装向导中按需填写**可选访问密码**（对应容器内环境变量 `APP_ACCESS_PASSWORD`，留空则免密）。
4. 等待镜像拉取与容器启动完成。

安装完成后，可直接在 fnOS 桌面点击「直播监控」图标在独立 `iframe` 窗口内打开看板，也可通过浏览器直接访问 `http://<你的fnOS地址>:8089`。

## 包内 Compose 与数据持久化说明

fnOS 安装包内部使用以下 Compose 定义（位于仓库 `packaging/fnos/app/docker/docker-compose.yaml`）：

```yaml
services:
  live-monitor:
    image: shenbourne/live-monitor:1.5.0@sha256:5bf20bfed1699f777ebc9a25efc0cab17855d3135596d1256e38a55c9d00eca5
    container_name: live-monitor
    network_mode: bridge
    restart: unless-stopped
    ports:
      - "${TRIM_SERVICE_PORT:-8089}:8080"
    volumes:
      - "live-monitor-data:/data"
    environment:
      APP_ACCESS_PASSWORD: "${wizard_access_password:-}"

volumes:
  live-monitor-data:
    name: fnos-live-monitor-data
```

- **复用内置 bridge 网络**：自 v1.5.0 起不再为应用单独创建子网，避免 NAS 上多应用网段冲突或 Docker 网络池耗尽。
- **保留历史数据卷**：卸载重装或覆盖升级同一包名 `live-monitor` 时，数据保存在外部命名卷 `fnos-live-monitor-data` 中。重大版本升级前仍建议按 [数据备份与配置迁移](/guide/backup) 做好备份。

## 离线安装与镜像导入

由于包内固定了多架构镜像摘要，在无法直连 Docker Hub 的环境下安装 `.fpk` 前，需要先将**对应摘要**的镜像导入 fnOS 的 Docker：

1. 在可联网环境按你的 NAS CPU 架构（`linux/amd64` 或 `linux/arm64`）拉取并导出镜像：

```sh
docker pull --platform linux/amd64 shenbourne/live-monitor:1.5.0@sha256:5bf20bfed1699f777ebc9a25efc0cab17855d3135596d1256e38a55c9d00eca5
docker save -o live-monitor-1.5.0.tar shenbourne/live-monitor:1.5.0@sha256:5bf20bfed1699f777ebc9a25efc0cab17855d3135596d1256e38a55c9d00eca5
```

2. 将 `.tar` 文件传至 fnOS 并导入 Docker：

```sh
docker load -i live-monitor-1.5.0.tar
```

3. 确认镜像摘要无误后，再回到应用中心执行 `.fpk` 安装。
