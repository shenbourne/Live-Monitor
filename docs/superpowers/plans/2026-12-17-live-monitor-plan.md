# Four-Platform Live Stream Monitor (`live-monitor`) Implementation Plan

> **For agentic workers:** Follow TDD task-by-task (`failing test -> verify fail -> minimal implementation -> verify pass -> commit`). Do not push to any remote repository. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-container Docker service (Python FastAPI + SQLite + Vue 3 SPA) and飞牛 fnOS `.fpk` packaging project at `D:\Users\Projects\live-monitor` that monitors selected streamers on Huya, Douyu, Bilibili, and Douyin with a live dashboard and multi-channel notifications.

**Architecture:** One Python 3.12 FastAPI process serves both the built Vue 3 static SPA (`/`) and REST API (`/api/v1/*`, `/healthz`), while running platform-isolated `asyncio` polling loops backed by WAL-mode SQLite (`/data/live_monitor.db`) with encrypted secret storage (`/data/.secret_key`). Platform adapters and notification senders use clean ABCs so platform quirks (especially Douyin anti-bot/Cookie handling) stay isolated and fully unit-testable with mocked HTTP transports.

**Tech Stack:** Python 3.12, FastAPI, Uvicorn, `httpx`, `aiosqlite`, `cryptography` (Fernet), `pydantic`, `pytest` + `pytest-asyncio` + `respx`; Vue 3, Vite, TypeScript; Docker multi-stage build (`node:20-alpine` -> `python:3.12-slim`); GitHub Actions (GHCR multi-arch); fnOS `.fpk` Docker Compose package.

**Spec:** `C:\Users\ROG\AppData\Roaming\orca\agy-sessions\8a4a132b3b753a9275f20d097c30e156\brain\23d9ccbc-d59d-418e-a3ec-3a866aaf5623\2026-12-17-live-monitor-design.md` (copy into repo at `docs/superpowers/specs/2026-12-17-live-monitor-design.md` in Task 1).

## Global Constraints

- Target standalone repository path: `D:\Users\Projects\live-monitor` (initialize local git repo if absent; do NOT push to any remote).
- Default GHCR image reference: `ghcr.io/shenbourne/live-monitor:latest`; the fnOS package pins the verified `shenbourne/live-monitor:1.2.2` multi-architecture digest and does not expose an image override in the install wizard.
- Container listens on port `8080`, mounts `/data`, runs as non-root user, and exposes unauthenticated `GET /healthz`.
- Supported platforms (exact slugs): `bilibili`, `huya`, `douyu`, `douyin`.
- Supported notification channel types (exact slugs): `wecom`, `feishu`, `dingtalk`, `telegram`, `webhook`, `smtp`.
- Default poll intervals: `bilibili`/`huya`/`douyu` = `60`s, `douyin` = `120`s; per-platform concurrency = `2`.
- Default debounce: online confirmation = `1` hit, offline confirmation = `2` consecutive hits; `notify_on_initial_live = False`, `startup_silent_first_poll = True`.
- Secrets (platform Cookie, SMTP password, Bot Token, Webhook secrets, API token hash) must never be returned in plaintext by any API or written to logs.
- fnOS `packaging/fnos/manifest` owns the service port and `checkport=true`; `wizard/install` exposes only the optional access password.
- Icons `ICON.PNG` (64×64) and `ICON_256.PNG` (256×256) must be valid PNGs at exact pixel dimensions.

## Review Focus

1. **Empty or masked secret submitted on update:** Sending `""`, `null`, or a masked placeholder (`****...`) for Cookie, SMTP password, Bot Token, or Webhook secret on `PUT` must preserve the existing encrypted value rather than wiping or corrupting it. *(Pinned in Task 1 & Task 5)*
2. **Special characters in live titles inside custom Webhook JSON templates:** Stream titles containing quotes (`"`), backslashes (`\`), or newlines (`\n`) must be properly JSON-escaped when substituted into custom Webhook templates so outgoing JSON remains valid. *(Pinned in Task 3)*
3. **Malformed or unsupported URLs on streamer resolve/add:** Arbitrary strings, unsupported hosts, or invalid schemes must fail cleanly with HTTP 400 and a clear Chinese message without raising unhandled exceptions or issuing outbound requests to non-platform hosts. *(Pinned in Task 2 & Task 5)*
4. **Concurrent manual check overlapping scheduled poll:** Triggering `POST /api/v1/streamers/{id}/check` or `check-all` while the background poller is already checking the same streamer must serialize per streamer so duplicate `live_sessions` or duplicate `stream_online` notifications can never occur. *(Pinned in Task 4)*
5. **Read-only Bearer API token attempting write or settings endpoints:** When access protection is enabled, a valid read-only API token must work on `GET /api/v1/status/summary` and `GET /api/v1/streamers` and be rejected with `403` on any mutating route or `/api/v1/settings`. *(Pinned in Task 5)*

---

## File Structure

- `docs/superpowers/specs/2026-12-17-live-monitor-design.md` — Archived approved spec
- `docs/superpowers/plans/2026-12-17-live-monitor-plan.md` — Archived implementation plan
- `backend/pyproject.toml` — Python 3.12 project & dependencies
- `backend/app/config.py` — Environment settings (`DATA_DIR`, `PORT`, `APP_SECRET_KEY`, `APP_ACCESS_PASSWORD`, `LOG_LEVEL`)
- `backend/app/crypto.py` — Fernet encryption backed by `APP_SECRET_KEY` or `/data/.secret_key`, secret masking, password hashing, token generation
- `backend/app/db.py` — `aiosqlite` WAL connection manager & idempotent schema initialization/migrations
- `backend/app/models.py` — Pydantic DTOs, enums (`Platform`, `LiveStatus`, `HealthStatus`, `FetchOutcome`, `ChannelType`, `EventType`)
- `backend/app/adapters/base.py` — `PlatformAdapter` ABC, `ResolvedStreamer`, `FetchResult`, `PlatformRuntimeConfig`
- `backend/app/adapters/{bilibili,huya,douyu,douyin}.py` — Four platform adapters
- `backend/app/adapters/registry.py` — Platform auto-detection and adapter lookup
- `backend/app/notifiers/base.py` — `NotificationEvent`, `Notifier` ABC, URL/secret redaction helper
- `backend/app/notifiers/{wecom,feishu,dingtalk,telegram,webhook,smtp}.py` — Concrete channel senders
- `backend/app/notifiers/dispatcher.py` — Routing, retries (2× with 3s/10s backoff), and `notification_logs` persistence
- `backend/app/monitor/state_machine.py` — Pure/DB-backed transition logic, debounce, session lifecycle, two-tier `monitor_alert` dedup
- `backend/app/monitor/scheduler.py` — Platform-isolated asyncio poll loops, per-streamer lock, concurrency semaphore, jitter, backoff
- `backend/app/auth.py` — Env-overrides-DB password check, HttpOnly session cookie signing, read-only Bearer API token verification
- `backend/app/routers/{health,auth,streamers,channels,sessions,settings,config_io}.py` — FastAPI route modules
- `backend/app/main.py` — FastAPI app factory, lifespan (DB init + scheduler start/stop), static SPA mount
- `frontend/` — Vue 3 + Vite + TypeScript SPA (`src/api/`, `src/views/`, `src/components/`, `src/stores/`)
- `Dockerfile`, `docker-compose.yml`, `.env.example`, `.dockerignore`, `.gitignore`
- `.github/workflows/{ci,docker-publish}.yml`
- `packaging/fnos/{manifest,ICON.PNG,ICON_256.PNG,config/privilege,config/resource,wizard/install,app/docker/docker-compose.yaml,cmd/main}`
- `scripts/{build-fpk.sh,build-fpk.ps1}`, `README.md`

---

## Task 1: Repository Setup, Config, Secret Crypto & SQLite Schema

**Files:**
- Create: `D:\Users\Projects\live-monitor\docs\superpowers\specs\2026-12-17-live-monitor-design.md`
- Create: `D:\Users\Projects\live-monitor\docs\superpowers\plans\2026-12-17-live-monitor-plan.md`
- Create: `backend/pyproject.toml`, `backend/app/__init__.py`, `backend/app/config.py`, `backend/app/crypto.py`, `backend/app/models.py`, `backend/app/db.py`
- Test: `backend/tests/test_db_and_crypto.py`

**Interfaces:**
- Produces:
  - `AppConfig` (`data_dir: Path`, `db_path: Path`, `secret_key_path: Path`, `env_secret_key: str | None`, `env_access_password: str | None`, `port: int`)
  - `SecretBox(data_dir: Path, env_key: str | None)` with `encrypt(plain: str) -> str`, `decrypt(token: str) -> str`, `mask(plain: str | None) -> str`, `is_masked_or_empty(val: str | None) -> bool`
  - `Database(db_path: Path)` with `async init()`, `async fetchone()`, `async fetchall()`, `async execute()` and tables: `streamers`, `notification_channels`, `streamer_channels`, `live_sessions`, `notification_logs`, `platform_settings`, `platform_runtime`, `app_settings`

- [ ] **Step 1: Initialize repo and archive spec + plan**
  - Ensure `D:\Users\Projects\live-monitor` is a git repo (`git init` if `.git` missing), add `.gitignore`, and copy spec & plan into `docs/superpowers/specs/` and `docs/superpowers/plans/`.
- [ ] **Step 2: Write failing tests in `backend/tests/test_db_and_crypto.py`**
  - Test `test_secret_box_persists_key_and_roundtrips`: encrypt/decrypt works across two `SecretBox` instances sharing `tmp_path`, creates `.secret_key`.
  - Test `test_secret_mask_and_preserve_sentinel`: `mask("abcdef1234")` returns `"已配置 (****1234)"`, `is_masked_or_empty("")`, `is_masked_or_empty(None)`, `is_masked_or_empty("已配置 (****1234)")` all return `True`.
  - Test `test_db_init_creates_all_tables_and_defaults_idempotently`: calling `await db.init()` twice succeeds, WAL mode is enabled, all 8 tables exist, and `platform_settings` is seeded with `bilibili`/`huya`/`douyu` = 60s and `douyin` = 120s.
- [ ] **Step 3: Run pytest to verify failure**
  - Run: `pytest backend/tests/test_db_and_crypto.py -v` -> Expected: FAIL (modules missing).
- [ ] **Step 4: Implement `pyproject.toml`, `config.py`, `crypto.py`, `models.py`, `db.py`**
  - Implement clean async SQLite initialization with foreign keys on, WAL journal mode, schema version table, and seeded defaults for `platform_settings`, `platform_runtime`, and `app_settings`.
- [ ] **Step 5: Run pytest and verify PASS, then commit**
  - Run: `pytest backend/tests/test_db_and_crypto.py -v` -> Expected: PASS.
  - Commit: `feat: initialize repo, secret crypto, and SQLite schema`.

---

## Task 2: Four Platform Adapters (`bilibili`, `huya`, `douyu`, `douyin`)

**Files:**
- Create: `backend/app/adapters/__init__.py`, `backend/app/adapters/base.py`, `backend/app/adapters/bilibili.py`, `backend/app/adapters/huya.py`, `backend/app/adapters/douyu.py`, `backend/app/adapters/douyin.py`, `backend/app/adapters/registry.py`
- Test: `backend/tests/test_adapters.py`

**Interfaces:**
- Consumes: `Platform`, `FetchOutcome` from `app.models`
- Produces:
  - `PlatformRuntimeConfig(cookie: str | None, user_agent: str | None)`
  - `ResolvedStreamer(platform: Platform, room_id: str, room_url: str, nickname: str | None)`
  - `FetchResult(outcome: FetchOutcome, is_live: bool | None, streamer_name: str | None, title: str | None, category: str | None, cover_url: str | None, avatar_url: str | None, room_url: str | None, live_started_at: datetime | None, viewer_count: int | None, error_message: str | None)`
  - `AdapterRegistry.resolve(raw_input: str, platform_hint: Platform | None, client: httpx.AsyncClient, config: PlatformRuntimeConfig) -> ResolvedStreamer`
  - `AdapterRegistry.get(platform: Platform) -> PlatformAdapter`

- [ ] **Step 1: Write failing tests in `backend/tests/test_adapters.py`**
  - Test URL & room ID parsing for all 4 platforms (`live.bilibili.com/123`, `www.huya.com/lpl`, `www.huya.com/660000`, `www.douyu.com/9999`, `www.douyu.com/topic/xyz?rid=9999`, `live.douyin.com/80017709309`, `v.douyin.com/abc/` redirect).
  - Test malformed/unsupported URLs (e.g. `http://127.0.0.1:8080/admin`, `https://example.com/live`, `""`) raise `ValueError` without making outbound HTTP calls (Review Focus #3).
  - Test mocked live / offline / not_found / network_error responses for each of the 4 adapters using `httpx.MockTransport` or `respx`.
  - Test Douyin anti-bot / login wall / HTTP 403 / 429 maps to `FetchOutcome.AUTH_REQUIRED` or `FetchOutcome.RATE_LIMITED` with `is_live=None`, sends configured Cookie header when provided, and never includes raw Cookie value in `error_message`.
- [ ] **Step 2: Run pytest to verify failure**
  - Run: `pytest backend/tests/test_adapters.py -v` -> Expected: FAIL.
- [ ] **Step 3: Implement all four adapters and registry**
  - Bilibili: `api.live.bilibili.com/room/v1/Room/get_info` + anchor info endpoint, optional Cookie.
  - Huya: parse `www.huya.com/<room_id>` HTML state (`hyPlayerConfig` / `TT_ROOM_DATA` / `TT_PROFILE_INFO`) or public room profile API; support numeric and custom slug room IDs.
  - Douyu: `www.douyu.com/betard/<room_id>` (with fallback to `open.douyucdn.cn/api/RoomApi/room/<room_id>`), check `show_status == 1` and `videoLoop == 0` (avoid treating replay loops as live).
  - Douyin: follow short-link redirect strictly only on `v.douyin.com` host to extract `web_rid`; fetch `live.douyin.com/webcast/room/web/enter/` or `live.douyin.com/<web_rid>` with browser-like headers + optional Cookie; detect captcha/login/empty-data anti-bot responses cleanly as `AUTH_REQUIRED` or `RATE_LIMITED`.
- [ ] **Step 4: Run pytest and verify PASS, then commit**
  - Run: `pytest backend/tests/test_adapters.py -v` -> Expected: PASS.
  - Commit: `feat: add bilibili, huya, douyu, and douyin platform adapters`.

---

## Task 3: Notification Engine & Delivery Logs

**Files:**
- Create: `backend/app/notifiers/__init__.py`, `backend/app/notifiers/base.py`, `backend/app/notifiers/wecom.py`, `backend/app/notifiers/feishu.py`, `backend/app/notifiers/dingtalk.py`, `backend/app/notifiers/telegram.py`, `backend/app/notifiers/webhook.py`, `backend/app/notifiers/smtp.py`, `backend/app/notifiers/dispatcher.py`
- Test: `backend/tests/test_notifiers.py`

**Interfaces:**
- Consumes: `Database`, `SecretBox`, `ChannelType`, `EventType`, `Platform`
- Produces:
  - `NotificationEvent(event_type: EventType, platform: Platform, occurred_at: datetime, streamer_id: int | None, streamer_name: str | None, alias: str | None, room_id: str | None, room_url: str | None, title: str | None, category: str | None, cover_url: str | None, duration_seconds: int | None, alert_scope: Literal["platform", "streamer"] | None, error_code: str | None, error_message: str | None)`
  - `NotificationDispatcher(db: Database, secret_box: SecretBox, client: httpx.AsyncClient, sleep_fn=asyncio.sleep)` with `async dispatch(event: NotificationEvent) -> list[DeliveryResult]` and `async send_test(channel_id: int) -> DeliveryResult`

- [ ] **Step 1: Write failing tests in `backend/tests/test_notifiers.py`**
  - Test payload formatting & signatures: WeCom Markdown, Feishu HMAC-SHA256 `sign`+`timestamp`, DingTalk HMAC-SHA256 URL query `sign`+`timestamp`, Telegram `sendMessage` & `sendPhoto` with custom `api_base_url`, SMTP MIME construction (mocked `smtplib` / `aiosmtplib`).
  - Test custom Webhook JSON template escaping when `title` contains quotes, backslashes, and newlines (`"Test \"Live\" \n \\ path"`) -> assert parsed JSON is valid and matches exact unescaped title (Review Focus #2).
  - Test retry logic: first 2 attempts fail (HTTP 500), 3rd succeeds -> `sleep_fn` called with `[3, 10]` and `notification_logs` records final success; 3 failures record error without leaking bot tokens, webhook secrets, or SMTP passwords.
  - Test channel routing: streamer with explicit channel bindings sends only to bound enabled channels; streamer without explicit bindings sends to all enabled global channels subscribed to `event_type`; `alert_scope="platform"` always routes to enabled global channels subscribed to `monitor_alert`.
- [ ] **Step 2: Run pytest to verify failure**
  - Run: `pytest backend/tests/test_notifiers.py -v` -> Expected: FAIL.
- [ ] **Step 3: Implement all 6 notifiers and `NotificationDispatcher`**
  - Use safe JSON value escaping when rendering `{{placeholder}}` inside custom Webhook JSON templates.
  - Redact query tokens/keys and secrets before writing `notification_logs.error_message`.
- [ ] **Step 4: Run pytest and verify PASS, then commit**
  - Run: `pytest backend/tests/test_notifiers.py -v` -> Expected: PASS.
  - Commit: `feat: add multi-channel notification engine with retries and logs`.

---

## Task 4: Monitor State Machine & Platform-Isolated Scheduler

**Files:**
- Create: `backend/app/monitor/__init__.py`, `backend/app/monitor/state_machine.py`, `backend/app/monitor/scheduler.py`
- Test: `backend/tests/test_monitor_state_machine.py`

**Interfaces:**
- Consumes: `Database`, `SecretBox`, `AdapterRegistry`, `NotificationDispatcher`
- Produces:
  - `MonitorEngine(db, secret_box, registry, dispatcher)` with `async check_streamer(streamer_id: int, *, is_startup_poll: bool = False) -> StreamerCheckOutcome` and `async check_all() -> list[StreamerCheckOutcome]`
  - `PollScheduler(engine, db)` with `async start()`, `async stop()`, per-platform independent tasks, concurrency semaphore (`2`), jitter, and platform backoff

- [ ] **Step 1: Write failing tests in `backend/tests/test_monitor_state_machine.py`**
  - Test `unknown -> live` silent by default (`notify_on_initial_live=False`) creates `live_sessions` without notifying; when `True`, notifies.
  - Test restart continuity: streamer persisted as `live` with an open `live_sessions` row remains `live` on startup poll -> keeps same `live_sessions.id`, sends 0 notifications regardless of `startup_silent_first_poll`.
  - Test downtime `offline -> live`: when `startup_silent_first_poll=True`, startup poll updates status & opens session silently; when `False`, sends `stream_online`.
  - Test offline debounce: `live -> offline` requires 2 consecutive offline hits to close session (with `duration_seconds`) and emit `stream_offline`; single transient `offline` followed by `live` resets `consecutive_offline_hits=0` and keeps session open.
  - Test `outcome != ok` NEVER transitions `live` to `offline` and never emits `stream_offline`.
  - Test two-tier `monitor_alert` dedup:
    - Platform `auth_required` twice across two Douyin streamers emits **exactly 1** `monitor_alert` with `alert_scope="platform"` and activates platform backoff; subsequent failures do not re-alert until an `ok` fetch resets it.
    - Single streamer `network_error` 5 consecutive times emits **exactly 1** `monitor_alert` with `alert_scope="streamer"`; 6th failure does not re-alert until `ok` resets it.
  - Test pause/resume silent alignment and concurrent `check_streamer` lock (2 simultaneous calls on same `offline -> live` streamer produce exactly 1 `live_sessions` row and 1 notification — Review Focus #4).
  - Test platform fault isolation: an unhandled/slow failure in `douyin` poll does not block `bilibili` poll loop.
- [ ] **Step 2: Run pytest to verify failure**
  - Run: `pytest backend/tests/test_monitor_state_machine.py -v` -> Expected: FAIL.
- [ ] **Step 3: Implement `state_machine.py` and `scheduler.py`**
  - Maintain per-streamer `asyncio.Lock` dictionary inside `MonitorEngine` so manual refresh and background scheduler never race on the same streamer.
- [ ] **Step 4: Run pytest and verify PASS, then commit**
  - Run: `pytest backend/tests/test_monitor_state_machine.py -v` -> Expected: PASS.
  - Commit: `feat: add debounced monitor state machine and platform-isolated scheduler`.

---

## Task 5: FastAPI REST API, Auth Layer, Config Import/Export & Static Serving

**Files:**
- Create: `backend/app/auth.py`, `backend/app/routers/__init__.py`, `backend/app/routers/health.py`, `backend/app/routers/auth.py`, `backend/app/routers/streamers.py`, `backend/app/routers/channels.py`, `backend/app/routers/sessions.py`, `backend/app/routers/settings.py`, `backend/app/routers/config_io.py`, `backend/app/main.py`
- Test: `backend/tests/test_api.py`

**Interfaces:**
- Consumes: `AppConfig`, `Database`, `SecretBox`, `AdapterRegistry`, `NotificationDispatcher`, `MonitorEngine`, `PollScheduler`
- Produces:
  - `create_app(config: AppConfig | None = None, *, start_scheduler: bool = True) -> FastAPI`
  - Endpoints:
    - `GET /healthz` (always public)
    - `GET /api/v1/status/summary` (public if auth off; Cookie or read-only Bearer token if auth on)
    - `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
    - `GET/POST /api/v1/streamers`, `PUT/DELETE /api/v1/streamers/{id}`, `POST /api/v1/streamers/resolve`, `POST /api/v1/streamers/{id}/check`, `POST /api/v1/streamers/check-all`
    - `GET/POST /api/v1/channels`, `PUT/DELETE /api/v1/channels/{id}`, `POST /api/v1/channels/{id}/test`, `GET /api/v1/notification-logs`
    - `GET /api/v1/sessions`
    - `GET/PUT /api/v1/settings`, `POST /api/v1/settings/api-token/rotate`, `DELETE /api/v1/settings/api-token`
    - `GET /api/v1/config/export`, `POST /api/v1/config/import`

- [ ] **Step 1: Write failing integration tests in `backend/tests/test_api.py`**
  - Test `/healthz` returns 200 even when `APP_ACCESS_PASSWORD` is set.
  - Test env-overrides-UI precedence: with `APP_ACCESS_PASSWORD="envpass"`, `/api/v1/auth/me` reports `password_managed_by_env=True`, login with `"envpass"` sets HttpOnly cookie, and `PUT /api/v1/settings` attempting to change password returns `409`.
  - Test UI-managed password (env unset): enable password -> unauthenticated `/api/v1/streamers` returns `401` -> login works -> generate read-only API token -> Bearer token succeeds on `GET /api/v1/status/summary` and `GET /api/v1/streamers`, returns `403` on `POST /api/v1/streamers` and `GET /api/v1/settings` (Review Focus #5).
  - Test streamer & channel CRUD, invalid URL returns `400` (Review Focus #3), secret fields return masked values, and `PUT` with empty/masked secret preserves original stored value (Review Focus #1).
  - Test config export (default redacted) & import roundtrip.
- [ ] **Step 2: Run pytest to verify failure**
  - Run: `pytest backend/tests/test_api.py -v` -> Expected: FAIL.
- [ ] **Step 3: Implement auth, all routers, and `main.py`**
  - Mount built frontend static directory (`frontend/dist` or `/app/static`) at `/` with SPA fallback to `index.html` for non-`/api` paths when present.
- [ ] **Step 4: Run full backend test suite and verify PASS, then commit**
  - Run: `pytest backend/tests -v` -> Expected: ALL PASS.
  - Commit: `feat: add FastAPI REST API, auth middleware, and config import/export`.

---

## Task 6: Vue 3 + Vite + TypeScript Web Dashboard

**Files:**
- Create: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/src/main.ts`, `frontend/src/App.vue`, `frontend/src/api/client.ts`, `frontend/src/types.ts`, `frontend/src/styles/main.css`
- Create: `frontend/src/views/{DashboardView,ChannelsView,SessionsView,SettingsView,LoginView}.vue`
- Create: `frontend/src/components/{StreamerCard,StreamerModal,ChannelModal,PlatformBadge}.vue`

**Interfaces:**
- Consumes: Task 5 `/api/v1/*` endpoints verbatim.
- Produces: Static bundle at `frontend/dist/` served by FastAPI.

- [ ] **Step 1: Scaffold Vue 3 + Vite + TypeScript frontend**
  - Configure Vite dev proxy `/api -> http://127.0.0.1:8080` and clean build output to `frontend/dist`.
- [ ] **Step 2: Implement API client, views, and components matching Spec Section 3.5**
  - **DashboardView**: top stats bar (开播中 / 监控总数 / 异常提醒), platform filter tabs (全部 / 虎牙 / 斗鱼 / 哔哩哔哩 / 抖音), group filter, keyword search, "仅看开播" toggle, "立即全部刷新", 30s auto-refresh, platform degraded/auth banner, pinned live cards (cover, platform color badge, alias/name, title, category, live duration, "进入直播间"), compact offline section, add/edit/pause/check/delete streamer actions.
  - **StreamerModal**: paste link auto-resolve button + preview, manual platform + room ID fallback, alias, group, notify toggle, per-streamer channel selector.
  - **ChannelsView & ChannelModal**: dynamic forms for `wecom`, `feishu`, `dingtalk`, `telegram`, `webhook`, `smtp`; masked secret placeholders ("留空保持不变"); event subscriptions (`stream_online`, `stream_offline`, `title_changed`, `monitor_alert`); "测试发送" button with live feedback; recent `notification_logs` table.
  - **SessionsView**: filterable live history table with start time, end time, duration, title.
  - **SettingsView**: per-platform poll interval & Cookie/UA inputs, debounce & startup silent switches, access password (read-only notice when `password_managed_by_env`), read-only API token rotate/revoke, config JSON export/import.
  - **LoginView**: shown automatically on `401` when auth is enabled.
- [ ] **Step 3: Run typecheck and production build**
  - Run: `npm --prefix frontend install; npm --prefix frontend run build` (and `vue-tsc --noEmit`).
  - Expected: Zero TypeScript errors, `frontend/dist/index.html` generated cleanly.
- [ ] **Step 4: Commit**
  - Commit: `feat: add Vue 3 live dashboard and management UI`.

---

## Task 7: Docker Multi-Stage Build, GitHub Actions GHCR, fnOS `.fpk` Engineering & E2E Verification

**Files:**
- Create: `Dockerfile`, `docker-compose.yml`, `.env.example`, `.dockerignore`
- Create: `.github/workflows/ci.yml`, `.github/workflows/docker-publish.yml`
- Create: `packaging/fnos/manifest`, `packaging/fnos/ICON.PNG` (64×64), `packaging/fnos/ICON_256.PNG` (256×256), `packaging/fnos/config/privilege`, `packaging/fnos/config/resource`, `packaging/fnos/wizard/install`, `packaging/fnos/app/docker/docker-compose.yaml`, `packaging/fnos/cmd/main`
- Create: `scripts/build-fpk.sh`, `scripts/build-fpk.ps1`, `README.md`

- [ ] **Step 1: Create Docker, Compose, and GitHub Actions files**
  - Multi-stage `Dockerfile`: Node 20 builds `frontend/dist`, Python 3.12-slim installs backend + copies static assets, creates non-root `appuser` owning `/data`, sets `VOLUME ["/data"]`, `EXPOSE 8080`, `HEALTHCHECK` against `http://127.0.0.1:8080/healthz`.
  - `docker-compose.yml`: defaults to `image: ${LIVE_MONITOR_IMAGE:-ghcr.io/shenbourne/live-monitor:latest}` with commented `build: .` option, maps `8080:8080`, mounts `./data:/data`.
  - `.github/workflows/ci.yml`: runs `pytest` + frontend build + Docker build check.
  - `.github/workflows/docker-publish.yml`: builds `linux/amd64,linux/arm64` and pushes to `ghcr.io/${{ github.repository_owner }}/live-monitor`.
- [ ] **Step 2: Create `packaging/fnos/` and build scripts + `README.md`**
  - Generate crisp, clean vector-style icons saved as exact `64x64` (`ICON.PNG`) and `256x256` (`ICON_256.PNG`).
  - `manifest`: `appname=live-monitor`, `version=1.2.3`, `platform=all`, `source=thirdparty`, `service_port=8089`, `checkport=true`, `ctl_stop=true`.
  - `wizard/install`: 1 input only — optional access password (`APP_ACCESS_PASSWORD`).
  - `app/docker/docker-compose.yaml`: binds `${TRIM_SERVICE_PORT:-8089}:8080`, uses the verified pinned `shenbourne/live-monitor:1.2.2` multi-architecture digest, persists `/data` in the `fnos-live-monitor-data` named volume, and accepts optional `APP_ACCESS_PASSWORD`.
  - `cmd/main`: POSIX `#!/bin/sh` lifecycle script (`start`/`stop`/`status`).
  - `README.md`: covers standalone Docker Compose, GHCR pull/build, fnOS `.fpk` packaging & installation, and obtaining/refreshing Douyin Cookie.
- [ ] **Step 3: Full Verification Suite**
  1. Run `pytest backend/tests -v` -> confirm all tests PASS.
  2. Run `npm --prefix frontend run build` (and typecheck) -> confirm PASS.
  3. Build Docker image locally (`docker build -t live-monitor:local .`), run container on a temporary host port with a temp volume, verify:
     - `GET /healthz` returns `200`
     - `GET /` serves the Vue SPA HTML
     - Create a streamer + notification channel via API, restart the container, confirm data persists after restart
     - Clean up test container, image (optional or keep `live-monitor:local`), and temp volume.
  4. Validate all `packaging/fnos/` files (JSON parse for `config/*` and `wizard/install`, YAML parse for `docker-compose.yaml`, `manifest` fields, PNG exact dimensions `64x64` & `256x256`, `build-fpk.ps1` / `build-fpk.sh` syntax; run `fnpack build` if installed, else note clearly).
- [ ] **Step 4: Commit**
  - Commit: `feat: add Docker build, GHCR CI/CD, fnOS fpk package, and docs`.
  - Confirm `git status` is clean and summarize all modified/created files, verification commands + exact outputs, and any open items (e.g. `fnpack` not installed on PATH).
