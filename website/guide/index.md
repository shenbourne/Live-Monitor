# 项目简介

**Live Monitor（直播监控）** 是一款面向自建部署的多平台直播状态看板，用于集中跟踪 **哔哩哔哩、虎牙、斗鱼与抖音** 主播的开播动态、历史场次与消息推送。

<GuideIntroVisuals scene="preview" />

## 项目定位与边界

Live Monitor 专注于轻量、低资源的直播状态监控与历史整理：

- **只采集公开状态与元数据**：记录开播状态、标题、分区、封面与场次时长，便于统一查看和及时获知开播。
- **不做播放、录制、转码或下载**：不拉取音视频流，不存储媒体文件，不提供推流/转播能力，保持极低的服务器 CPU 与磁盘占用。
- **本地存储与自建可控**：所有状态、历史记录和配置保存在本地 SQLite 数据库中，敏感凭据（Cookie、通知密钥、SMTP 密码等）使用 Fernet 对称加密后落盘。

<GuideIntroVisuals scene="architecture" />

## 支持平台

| 平台 | 支持输入形式 | 特点与说明 |
| --- | --- | --- |
| **哔哩哔哩** | 直播间链接、房间号 | 自动解析房间信息与分区，支持按需配置平台 Cookie |
| **虎牙** | 直播间链接、房间号 | 自动解析主播与房间状态，支持按需配置平台 Cookie |
| **斗鱼** | 直播间链接、房间号 | 自动解析直播间状态与标题，支持按需配置平台 Cookie |
| **抖音** | 直播间链接、分享短链、房间号 | 内置按平台串行检测与随机间隔等待，自动维护访客 Cookie，也可通过网页、小程序或浏览器扩展同步登录 Cookie |

## 核心特性总览

### 概览看板与开播甘特图

集中汇总正在直播、监控异常与平台健康状态；甘特图支持 1 天、3 天、7 天密度切换，固定主播列并突出每日午夜线与当前时间线。

<GuideIntroVisuals scene="feature-gantt" />

### 单主播历史与日历热力图

支持按近 7 天、近 30 天或全部查看开播场次统计、日历热力图与列表/日历视图；跨午夜的直播合并在同一条 24 小时轨道上展示。

<GuideIntroVisuals scene="feature-history" />

### 八类通知渠道与卡片样式

覆盖企业微信群机器人、企业微信应用消息、飞书、钉钉、Telegram、KOOK、通用 Webhook 和 SMTP 邮件。除通用 Webhook 外均默认发送卡片或富媒体消息，也可按渠道切回纯文本，并支持按主播绑定渠道与四维投递日志筛选。

<GuideIntroVisuals scene="feature-channels" />

### 多端配套生态

提供免构建的 [微信小程序](/ecosystem/miniprogram) 与 [Chrome / Edge Cookie 同步扩展](/ecosystem/extension)，通过单行 `lmcfg://` 配置串无损互通连接信息；同时提供 Bearer 鉴权的 [只读 REST API](/ecosystem/api)。

<GuideIntroVisuals scene="feature-ecosystem" />

### 灵活部署与迁移

提供多架构 Docker 镜像（`linux/amd64` / `linux/arm64`）、飞牛 fnOS 独立窗口应用包（`.fpk`）以及完整源码构建流程，支持脱敏或含凭据的 JSON 配置导入导出。

<GuideIntroVisuals scene="feature-deploy" />

## 下一步

- 了解日常看板操作、甘特图与抖音 Cookie 维护：[看板、甘特图与防风控](/guide/usage)
- 在服务器或 NAS 上快速启动：[Docker Compose 部署](/deploy/docker) / [飞牛 fnOS 部署](/deploy/fnos)
- 配置开播消息推送：[通知渠道总览](/notifications/)
