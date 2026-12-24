# Docker Compose 部署

Docker Compose 是服务器、VPS 与家用 Linux 宿主机部署 Live Monitor 的推荐方式。官方镜像 `shenbourne/live-monitor:latest` 同时支持 `linux/amd64` 与 `linux/arm64` 双架构。

## 交互式配置生成器

按你的宿主机端口、数据目录、访问密码与镜像版本自定义生成配置文件，直接复制即可使用：

<ComposeGenerator />

## 标准部署步骤

如果你已经克隆了仓库，可以直接复制仓库根目录的 `.env.example` 并启动：

```sh
cp .env.example .env
sudo install -d -m 0700 -o 10001 -g 10001 data
docker compose pull
docker compose up -d
```

启动完成后，在浏览器打开 `http://localhost:8080`（局域网访问请将 `localhost` 替换为宿主机 IP）。

::: tip 关于 UID/GID `10001` 目录权限
容器内进程以非 root 用户 `appuser`（UID `10001`、GID `10001`）运行，并将数据写入 `/data`。
- **Linux 宿主机**：首次启动前务必执行 `sudo install -d -m 0700 -o 10001 -g 10001 data`，否则容器启动后可能因无写权限无法创建 `live_monitor.db` 与 `.secret_key`。
- **Docker Desktop（macOS / Windows）**：在项目目录下直接新建 `data` 文件夹即可，无需执行 `chown`。
:::

## 默认 `docker-compose.yml` 参考

```yaml
services:
  live-monitor:
    image: ${LIVE_MONITOR_IMAGE:-shenbourne/live-monitor:latest}
    # build: .
    restart: unless-stopped
    ports:
      - "8080:8080"
    volumes:
      - ./data:/data
    environment:
      APP_ACCESS_PASSWORD: ${APP_ACCESS_PASSWORD:-}
      APP_SECRET_KEY: ${APP_SECRET_KEY:-}
```

如需基于本地源码直接构建镜像，取消 `build: .` 的注释后执行：

```sh
docker compose up -d --build
```

## 环境变量说明

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `LIVE_MONITOR_IMAGE` | `shenbourne/live-monitor:latest` | Docker Compose 使用的镜像地址，可锁定到具体版本（如 `1.5.0`）或摘要。 |
| `APP_ACCESS_PASSWORD` | 空（免登录） | 填写后强制开启访问密码登录，并接管 Web「系统设置」中的密码配置。 |
| `APP_SECRET_KEY` | 空（自动生成） | 可选的 Fernet 加密密钥；留空时程序会在启动时自动生成并保存到 `/data/.secret_key`。 |
| `DATA_DIR` | `/data` | 容器内数据目录路径（通常无需修改）。 |
| `PORT` | `8080` | 容器内 HTTP 服务监听端口（通常通过宿主机端口映射调整，无需修改容器内端口）。 |
| `LOG_LEVEL` | `info` | Uvicorn 运行日志级别。 |

## 公网访问与 HTTPS 反向代理建议

看板默认免登录，适合纯内网环境快速体验。**如需暴露到公网访问，请务必落实以下安全配置**：

1. **开启访问密码**：通过 `.env` 配置强密码 `APP_ACCESS_PASSWORD`，或在 Web「系统设置」中设置访问密码。开启密码后，除 `GET /healthz`、登录接口与已签名的图片代理外，其余接口均需登录会话或只读 API Token。
2. **启用 HTTPS 反向代理**：使用 Nginx、Caddy 或 Cloudflare Tunnel 为实例提供 TLS 加密，避免登录密码、Cookie 与 Token 在明文 HTTP 中传输。
3. **保留完整查询参数**：反向代理转发 `/api/v1/` 时不要篡改或剥离查询字符串，确保微信小程序与前端的签名图片代理 `/api/v1/proxy/image?url=...&exp=...&sig=...` 校验通过。
4. **健康检查**：镜像内置了 `HEALTHCHECK`，每 30 秒探测 `http://127.0.0.1:8080/healthz` 验证服务与 SQLite 数据库可用性。

## 升级镜像

升级前建议先按照 [数据备份与配置迁移](/guide/backup) 备份 `data/` 目录，然后拉取新镜像重建容器：

```sh
docker compose pull
docker compose up -d
```
