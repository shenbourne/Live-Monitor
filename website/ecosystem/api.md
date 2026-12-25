# 只读 REST API

Live Monitor 提供了简洁的健康检查接口与基于 Bearer Token 的只读状态接口，方便接入自建仪表盘、Home Assistant、桌面小组件或监控告警脚本。

## 接口清单

| 方法与路径 | 鉴权方式 | 说明 |
| --- | --- | --- |
| `GET /healthz` | 无需鉴权（始终公开） | 检查服务与 SQLite 数据库连通性（3 秒超时），正常返回 `200 {"status": "ok"}`，数据库不可用时返回 `503`。 |
| `GET /api/v1/status/summary` | 只读 API Token（或登录会话） | 返回主播总数、当前在线数、正在直播的主播列表、各平台运行健康状态、告警计数与最近轮询时间。 |
| `GET /api/v1/streamers` | 只读 API Token（或登录会话） | 返回全部主播列表及其当前直播状态、健康状态、标题、分区、最后开播/下播时间与绑定渠道 ID；支持可选查询参数 `?proxy_images=true` 附加签名封面/头像代理链接。 |

## 生成与使用只读 API Token

1. 打开 Live Monitor Web 看板，进入 **「系统设置」**。
2. 在「只读 API Token」区域生成新 Token，并妥善保存（后端仅存储摘要哈希，不保存明文）。
3. 调用只读接口时，在 HTTP 请求头附带 `Authorization: Bearer <token>`：

```sh
# 1. 健康检查（无需鉴权）
curl http://localhost:8080/healthz

# 2. 获取全局概览与在线主播
curl -H "Authorization: Bearer $LIVE_MONITOR_TOKEN" \
  http://localhost:8080/api/v1/status/summary

# 3. 获取全部主播列表
curl -H "Authorization: Bearer $LIVE_MONITOR_TOKEN" \
  http://localhost:8080/api/v1/streamers

# 4. 获取全部主播列表并附带短时有效签名图片代理路径
curl -H "Authorization: Bearer $LIVE_MONITOR_TOKEN" \
  "http://localhost:8080/api/v1/streamers?proxy_images=true"
```

## 响应示例

### `GET /healthz`

```json
{
  "status": "ok"
}
```

### `GET /api/v1/status/summary`

```json
{
  "total": 11,
  "live": 4,
  "live_streamers": [
    {
      "id": 1,
      "platform": "bilibili",
      "room_id": "21452505",
      "room_url": "https://live.bilibili.com/21452505",
      "nickname": "星夜观测台",
      "alias": null,
      "group_name": "天文摄影",
      "enabled": true,
      "notify_enabled": true,
      "live_status": "live",
      "health_status": "healthy",
      "last_error": null,
      "checked_at": "2026-12-24T20:15:00+08:00",
      "title": "深空摄影后期交流 · 今晚整理猎户座星云素材",
      "category": "知识 · 科技",
      "cover_url": "https://i0.hdslb.com/...",
      "avatar_url": "https://i0.hdslb.com/...",
      "viewer_count": null,
      "live_started_at": "2026-12-24T18:33:00+08:00",
      "last_ended_at": "2026-12-24T01:40:00+08:00",
      "channel_ids": [1, 2]
    }
  ],
  "platforms": {
    "bilibili": {
      "platform": "bilibili",
      "health_status": "healthy",
      "consecutive_auth_or_rate_errors": 0,
      "backoff_until": null,
      "alert_sent": 0,
      "last_error": null,
      "total": 3,
      "live": 1
    }
  },
  "last_poll_at": "2026-12-24T20:15:00+08:00",
  "alerts": 0
}
```

## 权限边界与安全说明

- **严格只读限制**：通过系统设置生成的只读 API Token 仅允许以 `GET` 方法访问 `/api/v1/status/summary` 与 `/api/v1/streamers`。使用该 Token 请求其他路径或修改类接口（如 `POST`/`PUT`/`DELETE`）会被后端拒绝并返回 `403`。
- **响应缓存控制**：所有 `/api/` 路径响应均附带 `Cache-Control: no-store`，避免代理层误缓存实时状态与鉴权结果。
- **无效 Token 响应**：Token 缺失、格式错误或已重置时，后端返回 `401`。
- **公网暴露建议**：调用只读 API 时同样建议走 HTTPS 反向代理，避免 Bearer Token 在明文网络中泄露。
