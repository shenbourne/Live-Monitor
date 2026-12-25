import {
  CF_ACCESS_ERROR_MESSAGE,
  PASSWORD_DISABLED_GUIDANCE,
  PLATFORM_SPECS,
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
} from './lib/cookies.js';

const STORAGE_KEY = 'liveMonitorSyncConfig';

const DEFAULT_CONFIG = {
  baseUrl: '',
  password: '',
  token: '',
  cfClientId: '',
  cfClientSecret: '',
  selectedPlatform: 'douyin',
  checkAfterSync: true,
  lastSync: null,
};

async function readConfig() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return { ...DEFAULT_CONFIG, ...(result?.[STORAGE_KEY] || {}) };
}

async function saveConfig(partial) {
  const current = await readConfig();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

async function readPlatformCookies(platformKey) {
  const spec = PLATFORM_SPECS[platformKey];
  if (!spec) {
    throw new Error(`不支持的平台：${platformKey}`);
  }
  const lists = await Promise.all(
    spec.urls.map((url) => chrome.cookies.getAll({ url })),
  );
  const merged = mergeAndDedupeCookies(lists.flat(), platformKey);
  const header = serializeCookies(merged);
  const summary = summarizeCookies(merged, platformKey);
  return { cookies: merged, header, summary };
}

async function apiRequest(config, path, { method = 'GET', body = null, token = '', timeoutMs = 15000 } = {}) {
  const urlCheck = normalizeBaseUrl(config.baseUrl);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.error);
  }
  const cfCheck = validateCfCredentials(config.cfClientId, config.cfClientSecret);
  if (!cfCheck.ok) {
    throw new Error(cfCheck.error);
  }

  const requestUrl = `${urlCheck.baseUrl}${path}`;
  const headers = buildRequestHeaders({
    token,
    cfClientId: cfCheck.cfClientId,
    cfClientSecret: cfCheck.cfClientSecret,
    json: body !== null,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(requestUrl, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      redirect: 'manual',
      signal: controller.signal,
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      const timeoutErr = new Error(`请求超时（${Math.round(timeoutMs / 1000)} 秒），请检查后端网络连通性`);
      timeoutErr.code = 'TIMEOUT';
      throw timeoutErr;
    }
    throw new Error('无法连接到 Live-Monitor 后端，请检查地址、端口、网络或站点访问权限');
  } finally {
    clearTimeout(timer);
  }

  let bodyText = '';
  try {
    if (response.type !== 'opaqueredirect') {
      bodyText = await response.text();
    }
  } catch {
    bodyText = '';
  }

  let jsonBody = null;
  if (bodyText) {
    try {
      jsonBody = JSON.parse(bodyText);
    } catch {
      jsonBody = null;
    }
  }

  const cfBlock = detectCloudflareAccessBlock({
    status: response.status,
    type: response.type,
    contentType: response.headers.get('content-type') || '',
    bodyText,
    jsonBody,
    redirected: response.redirected,
    finalUrl: response.url,
    requestUrl,
  });

  if (cfBlock.blocked) {
    const err = new Error(cfBlock.reason || CF_ACCESS_ERROR_MESSAGE);
    err.status = response.status;
    err.code = 'CF_ACCESS_BLOCKED';
    throw err;
  }

  if (!response.ok) {
    const detail = jsonBody && typeof jsonBody.detail === 'string' ? jsonBody.detail : '';
    const err = new Error(detail || `请求失败（HTTP ${response.status}）`);
    err.status = response.status;
    err.code = response.status === 401 ? 'UNAUTHORIZED' : response.status === 403 ? 'FORBIDDEN' : 'HTTP_ERROR';
    throw err;
  }

  return {
    status: response.status,
    data: jsonBody,
  };
}

async function loginForBearerToken(config) {
  const password = String(config.password || '');
  if (!password) {
    const err = new Error('后端已开启访问密码，请先在连接配置中填写访问密码或 Bearer Token');
    err.code = 'PASSWORD_REQUIRED';
    throw err;
  }

  const res = await apiRequest(config, '/api/v1/auth/login', {
    method: 'POST',
    body: { password },
  });

  const token = res.data && typeof res.data.token === 'string' ? res.data.token.trim() : '';
  if (!token) {
    throw new Error('后端登录接口未返回有效 Bearer Token，请检查 Live-Monitor 版本');
  }

  await saveConfig({ token });
  return { token, status: res.status };
}

async function handleTestConnection(configInput) {
  const stored = await readConfig();
  const config = { ...stored, ...(configInput || {}) };
  const urlCheck = normalizeBaseUrl(config.baseUrl);
  if (!urlCheck.ok) {
    return { ok: false, error: urlCheck.error };
  }
  const cfCheck = validateCfCredentials(config.cfClientId, config.cfClientSecret);
  if (!cfCheck.ok) {
    return { ok: false, error: cfCheck.error };
  }

  const trace = [];
  const meRes = await apiRequest(config, '/api/v1/auth/me', { method: 'GET' });
  trace.push({ method: 'GET', path: '/api/v1/auth/me', status: meRes.status });

  const passwordEnabled = Boolean(meRes.data?.password_enabled);
  const passwordManagedByEnv = Boolean(meRes.data?.password_managed_by_env);

  if (!passwordEnabled) {
    return {
      ok: true,
      passwordEnabled: false,
      passwordManagedByEnv,
      authenticated: false,
      tokenCached: false,
      trace,
      message: `已连通 Live-Monitor。${PASSWORD_DISABLED_GUIDANCE}`,
    };
  }

  const candidateToken = String(config.token || '').trim();
  if (candidateToken) {
    try {
      const checkRes = await apiRequest(config, '/api/v1/auth/me', {
        method: 'GET',
        token: candidateToken,
      });
      trace.push({ method: 'GET', path: '/api/v1/auth/me (Bearer)', status: checkRes.status });
      if (checkRes.data?.authenticated) {
        return {
          ok: true,
          passwordEnabled: true,
          passwordManagedByEnv,
          authenticated: true,
          tokenCached: true,
          trace,
          message: '连接成功 · 已开启访问密码 · Bearer Token 校验有效',
        };
      }
    } catch (error) {
      if (error.status !== 401) {
        throw error;
      }
      await saveConfig({ token: '' });
    }
  }

  if (config.password) {
    const loginRes = await loginForBearerToken(config);
    trace.push({ method: 'POST', path: '/api/v1/auth/login', status: loginRes.status });
    return {
      ok: true,
      passwordEnabled: true,
      passwordManagedByEnv,
      authenticated: true,
      tokenCached: true,
      trace,
      message: '连接成功 · 密码校验通过，已获取并缓存 Bearer Token',
    };
  }

  return {
    ok: true,
    passwordEnabled: true,
    passwordManagedByEnv,
    authenticated: false,
    tokenCached: false,
    trace,
    message: '连接成功 · 后端已开启访问密码，请填写访问密码（或高级项 Bearer Token）后保存',
  };
}

async function handleSyncCookies({ platform, checkAfterSync, configOverride }) {
  const stored = await readConfig();
  const config = { ...stored, ...(configOverride || {}) };
  const targetPlatform = platform || config.selectedPlatform || 'douyin';
  const shouldCheck = typeof checkAfterSync === 'boolean' ? checkAfterSync : Boolean(config.checkAfterSync);

  const urlCheck = normalizeBaseUrl(config.baseUrl);
  if (!urlCheck.ok) {
    return { ok: false, error: urlCheck.error };
  }
  const cfCheck = validateCfCredentials(config.cfClientId, config.cfClientSecret);
  if (!cfCheck.ok) {
    return { ok: false, error: cfCheck.error };
  }

  const { header, summary } = await readPlatformCookies(targetPlatform);
  if (!header) {
    return {
      ok: false,
      error: summary.text,
      summary,
    };
  }

  const trace = [];
  const meRes = await apiRequest(config, '/api/v1/auth/me', { method: 'GET' });
  trace.push({ method: 'GET', path: '/api/v1/auth/me', status: meRes.status });

  const passwordEnabled = Boolean(meRes.data?.password_enabled);
  if (!passwordEnabled) {
    return {
      ok: false,
      code: 'PASSWORD_DISABLED',
      error: PASSWORD_DISABLED_GUIDANCE,
      summary,
      trace,
    };
  }

  let activeToken = String(config.token || '').trim();
  if (!activeToken) {
    const loginRes = await loginForBearerToken(config);
    activeToken = loginRes.token;
    trace.push({ method: 'POST', path: '/api/v1/auth/login', status: loginRes.status });
  }

  const runWithRetry = async (operation) => {
    try {
      return await operation(activeToken);
    } catch (error) {
      if (error && error.status === 401 && config.password) {
        await saveConfig({ token: '' });
        const loginRes = await loginForBearerToken(config);
        activeToken = loginRes.token;
        trace.push({ method: 'POST', path: '/api/v1/auth/login', status: loginRes.status });
        return operation(activeToken);
      }
      if (error && error.status === 401) {
        await saveConfig({ token: '' });
        throw new Error('Bearer Token 已过期或失效，请填写访问密码重新登录或更新 Token');
      }
      throw error;
    }
  };

  const settingsRes = await runWithRetry((tok) =>
    apiRequest(config, '/api/v1/settings', { method: 'GET', token: tok }),
  );
  trace.push({ method: 'GET', path: '/api/v1/settings', status: settingsRes.status });

  const mergedPayload = mergeSettingsWithCookie(settingsRes.data, targetPlatform, header);

  const putRes = await runWithRetry((tok) =>
    apiRequest(config, '/api/v1/settings', {
      method: 'PUT',
      token: tok,
      body: mergedPayload,
    }),
  );
  trace.push({ method: 'PUT', path: '/api/v1/settings', status: putRes.status });

  let health = null;
  if (shouldCheck) {
    try {
      const checkRes = await runWithRetry((tok) =>
        apiRequest(config, '/api/v1/streamers/check-all', {
          method: 'POST',
          token: tok,
          timeoutMs: 60000,
        }),
      );
      trace.push({ method: 'POST', path: '/api/v1/streamers/check-all', status: checkRes.status });

      let summaryData = null;
      try {
        const summaryRes = await runWithRetry((tok) =>
          apiRequest(config, '/api/v1/status/summary', {
            method: 'GET',
            token: tok,
          }),
        );
        trace.push({ method: 'GET', path: '/api/v1/status/summary', status: summaryRes.status });
        summaryData = summaryRes.data;
      } catch {
        summaryData = null;
      }

      health = formatPlatformHealthSummary(summaryData, checkRes.data, targetPlatform);
    } catch (checkError) {
      trace.push({
        method: 'POST',
        path: '/api/v1/streamers/check-all',
        status: checkError?.status || checkError?.code || 'ERROR',
      });
      health = formatPostSyncCheckError(checkError, targetPlatform);
    }
  }

  const lastSync = {
    platform: targetPlatform,
    platformName: summary.platformName,
    count: summary.count,
    at: new Date().toISOString(),
    healthText: health ? health.text : '已写入 Cookie（未执行刷新检测）',
    tone: health ? health.tone : 'ok',
  };
  await saveConfig({ lastSync, selectedPlatform: targetPlatform, checkAfterSync: shouldCheck });

  return {
    ok: true,
    summary,
    health,
    lastSync,
    trace,
    tokenCached: Boolean(activeToken),
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message?.type) {
      case 'GET_STATE': {
        const config = await readConfig();
        return {
          ok: true,
          config: {
            baseUrl: config.baseUrl,
            hasPassword: Boolean(config.password),
            password: config.password,
            hasToken: Boolean(config.token),
            cfClientId: config.cfClientId,
            cfClientSecret: config.cfClientSecret,
            selectedPlatform: config.selectedPlatform,
            checkAfterSync: config.checkAfterSync,
            lastSync: config.lastSync,
          },
        };
      }

      case 'SAVE_CONFIG': {
        const input = message.payload || {};
        const current = await readConfig();
        const urlInput = String(input.baseUrl ?? current.baseUrl ?? '').trim();
        let normalizedBaseUrl = '';
        if (urlInput) {
          const urlCheck = normalizeBaseUrl(urlInput);
          if (!urlCheck.ok) {
            return { ok: false, error: urlCheck.error };
          }
          normalizedBaseUrl = urlCheck.baseUrl;
        }
        const cfCheck = validateCfCredentials(
          input.cfClientId ?? current.cfClientId,
          input.cfClientSecret ?? current.cfClientSecret,
        );
        if (!cfCheck.ok) {
          return { ok: false, error: cfCheck.error };
        }

        const nextPassword = input.password !== undefined ? String(input.password) : current.password;
        let nextToken = current.token;

        // If user explicitly supplied a manual Bearer token, use it;
        // if baseUrl or password changed without manual token, invalidate stale token.
        if (typeof input.manualToken === 'string' && input.manualToken.trim()) {
          nextToken = input.manualToken.trim();
        } else if (normalizedBaseUrl !== current.baseUrl || nextPassword !== current.password) {
          nextToken = '';
        }

        const saved = await saveConfig({
          baseUrl: normalizedBaseUrl,
          password: nextPassword,
          token: nextToken,
          cfClientId: cfCheck.cfClientId,
          cfClientSecret: cfCheck.cfClientSecret,
          selectedPlatform: input.selectedPlatform || current.selectedPlatform,
          checkAfterSync: typeof input.checkAfterSync === 'boolean' ? input.checkAfterSync : current.checkAfterSync,
        });

        return {
          ok: true,
          config: {
            baseUrl: saved.baseUrl,
            hasPassword: Boolean(saved.password),
            password: saved.password,
            hasToken: Boolean(saved.token),
            cfClientId: saved.cfClientId,
            cfClientSecret: saved.cfClientSecret,
            selectedPlatform: saved.selectedPlatform,
            checkAfterSync: saved.checkAfterSync,
            lastSync: saved.lastSync,
          },
        };
      }

      case 'CLEAR_TOKEN': {
        await saveConfig({ token: '' });
        return { ok: true, hasToken: false };
      }

      case 'INSPECT_COOKIES': {
        const platform = message.platform || 'douyin';
        const { summary } = await readPlatformCookies(platform);
        return { ok: true, summary };
      }

      case 'EXPORT_COOKIE_HEADER': {
        const platform = message.platform || 'douyin';
        const { header, summary } = await readPlatformCookies(platform);
        if (!header) {
          return { ok: false, error: summary.text, summary };
        }
        return { ok: true, header, summary };
      }

      case 'TEST_CONNECTION': {
        return await handleTestConnection(message.payload);
      }

      case 'SYNC_COOKIES': {
        return await handleSyncCookies(message.payload || {});
      }

      default:
        return { ok: false, error: `未知操作：${String(message?.type || '')}` };
    }
  })()
    .then((result) => sendResponse(result))
    .catch((error) => {
      sendResponse({
        ok: false,
        code: error?.code || 'ERROR',
        error: error?.message || '发生未知错误',
      });
    });

  return true;
});
