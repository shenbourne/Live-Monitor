import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CF_ACCESS_ERROR_MESSAGE,
  buildRequestHeaders,
  detectCloudflareAccessBlock,
  formatPlatformHealthSummary,
  formatPostSyncCheckError,
  mergeAndDedupeCookies,
  mergeSettingsWithCookie,
  normalizeBaseUrl,
  serializeCookies,
  summarizeCookies,
  validateCfCredentials,
} from '../lib/cookies.js';

test('mergeAndDedupeCookies prioritizes live.douyin.com over .douyin.com and filters empty/expired/invalid entries', () => {
  const now = 2_000_000_000;
  const raw = [
    { name: 'ttwid', value: 'root_ttwid', domain: '.douyin.com', path: '/', httpOnly: true },
    { name: 'ttwid', value: 'live_ttwid', domain: 'live.douyin.com', path: '/', hostOnly: true, httpOnly: true },
    { name: 'sessionid', value: 'www_session', domain: 'www.douyin.com', path: '/', httpOnly: true },
    { name: 'sessionid', value: 'dot_session', domain: '.douyin.com', path: '/', httpOnly: true },
    { name: 'empty_cookie', value: '   ', domain: '.douyin.com', path: '/' },
    { name: 'expired_cookie', value: 'old', domain: '.douyin.com', path: '/', expirationDate: now - 10 },
    { name: 'non_ascii_val', value: '中文值', domain: '.douyin.com', path: '/' },
    { name: 'ctrl_val', value: 'abc\r\ndef', domain: '.douyin.com', path: '/' },
    { name: 'valid_extra', value: 'ok123', domain: '.douyin.com', path: '/', expirationDate: now + 3600 },
  ];

  const merged = mergeAndDedupeCookies(raw, 'douyin', now);
  const byName = Object.fromEntries(merged.map((c) => [c.name, c.value]));

  assert.equal(byName.ttwid, 'live_ttwid');
  assert.equal(byName.sessionid, 'www_session');
  assert.equal(byName.valid_extra, 'ok123');
  assert.equal('empty_cookie' in byName, false);
  assert.equal('expired_cookie' in byName, false);
  assert.equal('non_ascii_val' in byName, false);
  assert.equal('ctrl_val' in byName, false);

  const header = serializeCookies(merged);
  assert.equal(header, 'ttwid=live_ttwid; sessionid=www_session; valid_extra=ok123');
});

test('mergeAndDedupeCookies breaks same-domain ties by longer path specificity', () => {
  const raw = [
    { name: 'SESSDATA', value: 'short_path', domain: '.bilibili.com', path: '/' },
    { name: 'SESSDATA', value: 'long_path', domain: '.bilibili.com', path: '/room/live' },
    { name: 'bili_jct', value: 'dot_jct', domain: '.bilibili.com', path: '/very/deep/path' },
    { name: 'bili_jct', value: 'live_jct', domain: 'live.bilibili.com', path: '/' },
  ];

  const merged = mergeAndDedupeCookies(raw, 'bilibili');
  const byName = Object.fromEntries(merged.map((c) => [c.name, c.value]));

  assert.equal(byName.SESSDATA, 'long_path');
  assert.equal(byName.bili_jct, 'live_jct');
});

test('summarizeCookies produces redacted summary without leaking cookie values', () => {
  const cookies = mergeAndDedupeCookies(
    [
      { name: 'ttwid', value: 'SECRET_TTWID_VALUE_12345', domain: 'live.douyin.com', path: '/', httpOnly: true },
      { name: 'sessionid', value: 'SECRET_SESSION_VALUE_67890', domain: '.douyin.com', path: '/', httpOnly: true },
      { name: 'odin_tt', value: 'SECRET_ODIN', domain: '.douyin.com', path: '/' },
    ],
    'douyin',
  );

  const summary = summarizeCookies(cookies, 'douyin');
  assert.equal(summary.count, 3);
  assert.equal(summary.httpOnlyCount, 2);
  assert.equal(summary.hasAllKeyFields, true);
  assert.equal(summary.text, '抖音：已读取 3 项（含 ttwid ✓、sessionid ✓）');

  const serializedSummary = JSON.stringify(summary);
  assert.equal(serializedSummary.includes('SECRET_TTWID_VALUE_12345'), false);
  assert.equal(serializedSummary.includes('SECRET_SESSION_VALUE_67890'), false);
  assert.equal(serializedSummary.includes('SECRET_ODIN'), false);
});

test('normalizeBaseUrl handles valid/invalid URLs and trailing slashes', () => {
  assert.deepEqual(normalizeBaseUrl('  https://live.example.com/// '), {
    ok: true,
    baseUrl: 'https://live.example.com',
    origin: 'https://live.example.com',
    originPattern: 'https://live.example.com/*',
  });

  assert.deepEqual(normalizeBaseUrl('http://127.0.0.1:8089/sub/'), {
    ok: true,
    baseUrl: 'http://127.0.0.1:8089/sub',
    origin: 'http://127.0.0.1:8089',
    originPattern: 'http://127.0.0.1:8089/*',
  });

  assert.equal(normalizeBaseUrl('').ok, false);
  assert.equal(normalizeBaseUrl('ftp://example.com').ok, false);
  assert.equal(normalizeBaseUrl('not-a-url').ok, false);
});

test('buildRequestHeaders and validateCfCredentials construct official Bearer and CF-Access headers', () => {
  assert.equal(validateCfCredentials('id-only', '').ok, false);
  assert.equal(validateCfCredentials('', 'secret-only').ok, false);
  assert.equal(validateCfCredentials('', '').ok, true);
  assert.equal(validateCfCredentials('id', 'secret').ok, true);

  const headers = buildRequestHeaders({
    token: 'tok_abc',
    cfClientId: 'cid_1',
    cfClientSecret: 'csec_2',
    json: true,
  });

  assert.deepEqual(headers, {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'CF-Access-Client-Id': 'cid_1',
    'CF-Access-Client-Secret': 'csec_2',
    Authorization: 'Bearer tok_abc',
  });
});

test('detectCloudflareAccessBlock identifies redirects, HTML pages, and non-backend 403', () => {
  assert.equal(detectCloudflareAccessBlock({ status: 302 }).blocked, true);
  assert.equal(detectCloudflareAccessBlock({ type: 'opaqueredirect' }).blocked, true);
  assert.equal(
    detectCloudflareAccessBlock({ status: 200, contentType: 'text/html; charset=utf-8', bodyText: '<!doctype html><html>CF Access</html>' }).blocked,
    true,
  );
  assert.equal(
    detectCloudflareAccessBlock({ status: 403, contentType: 'text/plain', bodyText: 'Forbidden', jsonBody: null }).blocked,
    true,
  );
  assert.equal(
    detectCloudflareAccessBlock({ status: 403, contentType: 'text/plain', bodyText: 'Forbidden' }).reason,
    CF_ACCESS_ERROR_MESSAGE,
  );

  // Real Live-Monitor FastAPI 401/403 JSON responses carry string detail and must NOT be misclassified as CF Access
  assert.equal(
    detectCloudflareAccessBlock({
      status: 401,
      contentType: 'application/json',
      bodyText: '{"detail":"请先登录"}',
      jsonBody: { detail: '请先登录' },
    }).blocked,
    false,
  );
  assert.equal(
    detectCloudflareAccessBlock({
      status: 403,
      contentType: 'application/json',
      bodyText: '{"detail":"来源校验失败"}',
      jsonBody: { detail: '来源校验失败' },
    }).blocked,
    false,
  );
});

test('mergeSettingsWithCookie updates only target platform cookie and preserves all other platforms and global fields', () => {
  const currentSettings = {
    poll_interval: 90,
    request_timeout: 15,
    online_confirmations: 2,
    offline_confirmations: 3,
    startup_silent_first_poll: false,
    notify_on_initial_live: true,
    notify_title_changed: true,
    password_enabled: true,
    password_managed_by_env: false,
    api_token_configured: true,
    platforms: {
      douyin: {
        poll_interval: 90,
        max_backoff: 1200,
        cookie: '已配置 (****old1)',
        user_agent: 'CustomDouyinUA/1.0',
      },
      bilibili: {
        poll_interval: 90,
        max_backoff: 900,
        cookie: '已配置 (****bili)',
        user_agent: 'CustomBiliUA/1.0',
      },
      huya: {
        poll_interval: 90,
        max_backoff: 1800,
        cookie: '',
        user_agent: null,
      },
      douyu: {
        poll_interval: 90,
        max_backoff: 1800,
        cookie: '',
        user_agent: null,
      },
    },
  };

  const merged = mergeSettingsWithCookie(currentSettings, 'douyin', 'ttwid=new_t; sessionid=new_s');

  // Response-only keys must be stripped (backend uses extra="forbid")
  assert.equal('password_enabled' in merged, false);
  assert.equal('password_managed_by_env' in merged, false);
  assert.equal('api_token_configured' in merged, false);
  assert.equal('access_password' in merged, false);

  // Global settings strictly preserved
  assert.equal(merged.poll_interval, 90);
  assert.equal(merged.request_timeout, 15);
  assert.equal(merged.online_confirmations, 2);
  assert.equal(merged.offline_confirmations, 3);
  assert.equal(merged.startup_silent_first_poll, false);
  assert.equal(merged.notify_on_initial_live, true);
  assert.equal(merged.notify_title_changed, true);

  // Target platform cookie updated while preserving its other settings
  assert.equal(merged.platforms.douyin.cookie, 'ttwid=new_t; sessionid=new_s');
  assert.equal(merged.platforms.douyin.max_backoff, 1200);
  assert.equal(merged.platforms.douyin.user_agent, 'CustomDouyinUA/1.0');
  assert.equal(merged.platforms.douyin.clear_cookie, false);

  // Other platforms completely preserved
  assert.equal(merged.platforms.bilibili.cookie, '已配置 (****bili)');
  assert.equal(merged.platforms.bilibili.max_backoff, 900);
  assert.equal(merged.platforms.bilibili.user_agent, 'CustomBiliUA/1.0');
  assert.equal(merged.platforms.bilibili.clear_cookie, false);
});

test('formatPlatformHealthSummary formats healthy and restricted states accurately', () => {
  const ok = formatPlatformHealthSummary(
    { platforms: { douyin: { health_status: 'healthy', total: 3, live: 1, last_error: null } } },
    [{ streamer_id: 1, live_status: 'live', health_status: 'healthy' }],
    'douyin',
  );
  assert.equal(ok.tone, 'ok');
  assert.match(ok.text, /healthy/);
  assert.match(ok.text, /1\/3/);

  const warn = formatPlatformHealthSummary(
    { platforms: { douyin: { health_status: 'auth_required', total: 2, live: 0, last_error: '抖音风控限制' } } },
    [{ streamer_id: 1, live_status: 'unknown', health_status: 'auth_required' }],
    'douyin',
  );
  assert.equal(warn.tone, 'warn');
  assert.match(warn.text, /风控/);
});

test('formatPostSyncCheckError keeps sync successful when check-all times out and warns on other check errors', () => {
  const timeoutErr = Object.assign(new Error('请求超时（60 秒），请检查后端网络连通性'), { code: 'TIMEOUT' });
  const pending = formatPostSyncCheckError(timeoutErr, 'douyin');
  assert.equal(pending.tone, 'ok');
  assert.equal(pending.checkPending, true);
  assert.match(pending.text, /Cookie 已保存/);
  assert.match(pending.text, /后台执行/);

  const netErr = new Error('HTTP 502');
  const failed = formatPostSyncCheckError(netErr, 'bilibili');
  assert.equal(failed.tone, 'warn');
  assert.equal(failed.checkFailed, true);
  assert.match(failed.text, /B站 Cookie 已保存/);
  assert.match(failed.text, /HTTP 502/);
});
