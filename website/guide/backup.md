# 数据备份与配置迁移

Live Monitor 将全部业务数据保存在数据目录中（Docker 默认挂载到容器 `/data`，对应宿主机 `./data`；飞牛 fnOS 对应命名卷 `fnos-live-monitor-data`）。升级版本或迁移主机前，请根据需要选择「完整目录备份」或「JSON 配置导入导出」。

## 方式一：完整数据目录备份（含历史场次与日志）

数据目录内包含以下核心文件：

| 文件 | 说明 |
| --- | --- |
| `live_monitor.db` | SQLite 数据库，包含主播列表、通知渠道、绑定关系、开播历史场次、投递日志与系统设置 |
| `.secret_key` | 自动生成的 Fernet 加密密钥（仅在未设置环境变量 `APP_SECRET_KEY` 时生成） |

<GuideBackupVisuals scene="data-volume" />

### Docker 环境备份

建议先停止容器以保证 SQLite 事务一致性，再打包整个 `data/` 目录：

```sh
docker compose stop
tar -czf live-monitor-backup-$(date +%Y%m%d).tar.gz data/
docker compose start
```

### 飞牛 fnOS 命名卷备份

飞牛 fnOS 使用 Docker 命名卷 `fnos-live-monitor-data` 保存 `/data`。如需跨机迁移，可通过临时容器将卷内容打包导出：

```sh
docker run --rm \
  -v fnos-live-monitor-data:/data:ro \
  -v "$(pwd)":/backup \
  alpine tar -czf /backup/fnos-live-monitor-data.tar.gz -C /data .
```

### 密钥迁移注意事项

::: warning 务必一并迁移 `.secret_key` 或保留原 `APP_SECRET_KEY`
数据库中的敏感凭据（平台 Cookie、通知渠道 Webhook / Bot Token / Secret / SMTP 密码、会话签名等）均通过 Fernet 密钥加密存储。

- 如果原环境未配置 `APP_SECRET_KEY` 环境变量，还原到新环境时必须把原 `data/.secret_key` 一并带回，并确保文件权限允许容器 UID/GID `10001` 读取。
- 如果原环境通过 `APP_SECRET_KEY` 环境变量注入了密钥，新环境也必须配置完全相同的 `APP_SECRET_KEY`。
- 丢失原密钥会导致旧数据库中的加密凭据无法解密，需要重新填写各渠道凭据与平台 Cookie。
:::

## 方式二：系统设置 JSON 配置导入与导出

如果只需要迁移**监控设置、主播列表与通知渠道**（不需要带走历史开播记录与投递日志），可以直接在 Web 界面「系统设置」中使用 JSON 导入导出功能（对应接口 `GET /api/v1/config/export` 与 `POST /api/v1/config/import`）。

<GuideBackupVisuals scene="json-migration" />

### 导出规则

- **默认脱敏导出**（`include_secrets=false`）：所有敏感凭据（Webhook URL、Token、Secret、SMTP 密码、平台 Cookie 等）均以脱敏占位形式输出，适合排查分享或安全存档。
- **含凭据导出**（勾选「包含凭据」，`include_secrets=true`）：导出完整明文凭据，适合在个人受信任的实例之间直接迁移。导出文件包含敏感信息，使用完毕后请妥善保管或及时清理。

### 导入合并规则

导入 JSON 备份（`version: 1`）时，后端采用合并写入策略，不会粗暴清空已有数据：

1. **主播合并规则**：按 `(platform, room_id)` 唯一键匹配。目标实例已存在同一平台与房号的主播时更新其配置与渠道绑定，不存在则新建。
2. **渠道合并规则**：按 `(type, name)` 匹配。已存在同类型同名称的渠道时更新配置，不存在则新建，并自动维护主播与渠道的绑定编号映射。
3. **脱敏备份处理**：导入脱敏导出的新渠道时，系统会自动将该渠道置为**停用**状态，避免带着占位符直接推送报错；导入完成后，进入「通知」页补齐对应凭据并打开启停开关即可启用。
4. **事务与校验**：导入前会校验配置版本号、渠道编号唯一性及主播引用的渠道是否存在，任一校验失败时整次导入回滚，不留半成品数据。
