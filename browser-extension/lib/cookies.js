export const PLATFORM_ORDER = ['douyin', 'bilibili', 'huya', 'douyu'];

export const PLATFORM_SPECS = {
  douyin: {
    key: 'douyin',
    name: '抖音',
    urls: ['https://live.douyin.com/', 'https://www.douyin.com/'],
    preferredHosts: ['live.douyin.com', 'www.douyin.com'],
    rootDomain: 'douyin.com',
    keyFields: ['ttwid', 'sessionid'],
    loginUrl: 'https://live.douyin.com/',
  },
  bilibili: {
    key: 'bilibili',
    name: 'B站',
    urls: ['https://live.bilibili.com/', 'https://www.bilibili.com/'],
    preferredHosts: ['live.bilibili.com', 'www.bilibili.com'],
    rootDomain: 'bilibili.com',
    keyFields: ['SESSDATA', 'bili_jct', 'DedeUserID'],
    loginUrl: 'https://live.bilibili.com/',
  },
  huya: {
    key: 'huya',
    name: '虎牙',
    urls: ['https://www.huya.com/'],
    preferredHosts: ['www.huya.com'],
    rootDomain: 'huya.com',
    keyFields: ['yyuid', 'udb_uid'],
    loginUrl: 'https://www.huya.com/',
  },
  douyu: {
    key: 'douyu',
    name: '斗鱼',
    urls: ['https://www.douyu.com/'],
    preferredHosts: ['www.douyu.com'],
    rootDomain: 'douyu.com',
    keyFields: ['acf_uid', 'acf_auth'],
    loginUrl: 'https://www.douyu.com/',
  },
};

export const ALLOWED_GLOBAL_SETTINGS_KEYS = [
  'poll_interval',
  'request_timeout',
  'online_confirmations',
  'offline_confirmations',
  'startup_silent_first_poll',
  'notify_on_initial_live',
  'notify_title_changed',
];

export const ALLOWED_PLATFORM_SETTINGS_KEYS = [
  'poll_interval',
  'max_backoff',
  'cookie',
  'clear_cookie',
  'user_agent',
];

export const CF_ACCESS_ERROR_MESSAGE =
  '被 Cloudflare Access 拦截，请检查 Service Token（CF-Access-Client-Id / Secret）是否正确';

export const PASSWORD_DISABLED_GUIDANCE =
  '当前后端未开启访问密码，出于 CSRF 安全保护，一键推送需在 Live-Monitor 开启访问密码（方式 A Bearer 鉴权）；未开密码时可直接使用「复制 Header 字符串」一键复制后粘贴到 Web 或小程序设置页。';

// Printable ASCII only (matches backend/app/routers/settings.py validation: no control chars, ASCII only)
const INVALID_HEADER_CHARS = /[^\x20-\x7e]/;
const INVALID_COOKIE_NAME_CHARS = /[^\x21-\x7e]|[;=]/;
const INVALID_COOKIE_VALUE_CHARS = /[^\x20-\x7e]|;/;

export function isValidCookieHeaderString(value) {
  return typeof value === 'string' && value.length > 0 && !INVALID_HEADER_CHARS.test(value);
}

function normalizeCookieDomain(domain) {
  return String(domain || '').trim().toLowerCase();
}

function normalizeCookiePath(path) {
  const raw = String(path || '/').trim();
  return raw.startsWith('/') ? raw : `/${raw}`;
}

function domainPriorityScore(cookie, spec) {
  const rawDomain = normalizeCookieDomain(cookie.domain);
  const isDot = rawDomain.startsWith('.');
  const cleanDomain = rawDomain.replace(/^\.+/, '');
  const hostOnly = cookie.hostOnly === true || !isDot;

  if (!cleanDomain) {
    return 0;
  }

  let baseScore = 0;
  const preferredHosts = spec?.preferredHosts || [];
  const preferredIndex = preferredHosts.indexOf(cleanDomain);

  if (preferredIndex !== -1) {
    // e.g. live.douyin.com -> 1000, www.douyin.com -> 900
    baseScore = 1000 - preferredIndex * 100;
  } else if (spec?.rootDomain && cleanDomain === spec.rootDomain) {
    // e.g. .douyin.com / douyin.com -> 100
    baseScore = 100;
  } else if (spec?.rootDomain && cleanDomain.endsWith(`.${spec.rootDomain}`)) {
    // Other subdomain under root domain -> 500 + label depth
    baseScore = 500 + cleanDomain.split('.').length * 10;
  } else {
    baseScore = 50;
  }

  // Exact host cookie beats wildcard dot-domain cookie at the same host level
  return baseScore + (hostOnly ? 20 : 0);
}

function compareCookiePriority(a, b, spec) {
  const domainDiff = domainPriorityScore(a, spec) - domainPriorityScore(b, spec);
  if (domainDiff !== 0) {
    return domainDiff;
  }

  const pathDiff = normalizeCookiePath(a.path).length - normalizeCookiePath(b.path).length;
  if (pathDiff !== 0) {
    return pathDiff;
  }

  const secureDiff = Number(Boolean(a.secure)) - Number(Boolean(b.secure));
  if (secureDiff !== 0) {
    return secureDiff;
  }

  const httpOnlyDiff = Number(Boolean(a.httpOnly)) - Number(Boolean(b.httpOnly));
  if (httpOnlyDiff !== 0) {
    return httpOnlyDiff;
  }

  const expA = typeof a.expirationDate === 'number' ? a.expirationDate : Number.MAX_SAFE_INTEGER;
  const expB = typeof b.expirationDate === 'number' ? b.expirationDate : Number.MAX_SAFE_INTEGER;
  return expA - expB;
}

export function mergeAndDedupeCookies(rawCookies, platformKey, nowSeconds = Date.now() / 1000) {
  const spec = PLATFORM_SPECS[platformKey];
  if (!spec) {
    throw new Error(`不支持的平台：${platformKey}`);
  }
  if (!Array.isArray(rawCookies)) {
    return [];
  }

  const winners = new Map();

  for (const item of rawCookies) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const value = item.value === null || item.value === undefined ? '' : String(item.value).trim();

    if (!name || !value) {
      continue;
    }
    if (INVALID_COOKIE_NAME_CHARS.test(name) || INVALID_COOKIE_VALUE_CHARS.test(value)) {
      continue;
    }
    if (typeof item.expirationDate === 'number' && Number.isFinite(item.expirationDate) && item.expirationDate <= nowSeconds) {
      continue;
    }

    const normalized = {
      name,
      value,
      domain: normalizeCookieDomain(item.domain),
      path: normalizeCookiePath(item.path),
      hostOnly: Boolean(item.hostOnly),
      httpOnly: Boolean(item.httpOnly),
      secure: Boolean(item.secure),
      expirationDate: item.expirationDate,
    };

    const existing = winners.get(name);
    if (!existing || compareCookiePriority(normalized, existing, spec) > 0) {
      winners.set(name, normalized);
    }
  }

  const keyRank = new Map(spec.keyFields.map((field, index) => [field, index]));
  return Array.from(winners.values()).sort((a, b) => {
    const rankA = keyRank.has(a.name) ? keyRank.get(a.name) : Number.MAX_SAFE_INTEGER;
    const rankB = keyRank.has(b.name) ? keyRank.get(b.name) : Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    return a.name.localeCompare(b.name);
  });
}

export function serializeCookies(cookies) {
  if (!Array.isArray(cookies) || cookies.length === 0) {
    return '';
  }
  const parts = [];
  for (const cookie of cookies) {
    if (!cookie || typeof cookie.name !== 'string' || typeof cookie.value !== 'string') {
      continue;
    }
    const name = cookie.name.trim();
    const value = cookie.value.trim();
    if (!name || !value) {
      continue;
    }
    if (INVALID_COOKIE_NAME_CHARS.test(name) || INVALID_COOKIE_VALUE_CHARS.test(value)) {
      continue;
    }
    parts.push(`${name}=${value}`);
  }
  return parts.join('; ');
}

export function summarizeCookies(cookies, platformKey) {
  const spec = PLATFORM_SPECS[platformKey];
  if (!spec) {
    throw new Error(`不支持的平台：${platformKey}`);
  }

  const list = Array.isArray(cookies) ? cookies : [];
  const names = new Set(list.map((item) => item?.name).filter(Boolean));
  const keyFields = spec.keyFields.map((field) => ({
    name: field,
    present: names.has(field),
  }));
  const missingKeyFields = keyFields.filter((item) => !item.present).map((item) => item.name);
  const httpOnlyCount = list.filter((item) => Boolean(item?.httpOnly)).length;

  let text;
  if (list.length === 0) {
    text = `${spec.name}：未读取到可用 Cookie（请先在浏览器打开并登录${spec.name}）`;
  } else {
    const keyDesc = keyFields.map((item) => `${item.name} ${item.present ? '✓' : '✗'}`).join('、');
    text = `${spec.name}：已读取 ${list.length} 项（含 ${keyDesc}）`;
  }

  return {
    platform: platformKey,
    platformName: spec.name,
    count: list.length,
    httpOnlyCount,
    keyFields,
    missingKeyFields,
    hasAnyKeyField: keyFields.some((item) => item.present),
    hasAllKeyFields: keyFields.every((item) => item.present),
    text,
  };
}

export function normalizeBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: '请先填写 Live-Monitor 后端地址' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: '后端地址格式无效，请以 http:// 或 https:// 开头' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: '后端地址仅支持 http:// 或 https:// 协议' };
  }
  if (!parsed.hostname) {
    return { ok: false, error: '后端地址缺少主机名' };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  const baseUrl = `${parsed.origin}${cleanPath}`;
  const originPattern = `${parsed.origin}/*`;

  return {
    ok: true,
    baseUrl,
    origin: parsed.origin,
    originPattern,
  };
}

export function validateCfCredentials(cfClientId, cfClientSecret) {
  const id = String(cfClientId || '').trim();
  const secret = String(cfClientSecret || '').trim();
  if (Boolean(id) !== Boolean(secret)) {
    return {
      ok: false,
      error: '请同时填写 Cloudflare Access 的 Client ID 和 Client Secret（或同时留空）',
    };
  }
  return { ok: true, cfClientId: id, cfClientSecret: secret };
}

export function buildRequestHeaders({ token = '', cfClientId = '', cfClientSecret = '', json = false } = {}) {
  const headers = {
    Accept: 'application/json',
  };
  if (json) {
    headers['Content-Type'] = 'application/json';
  }
  const cleanId = String(cfClientId || '').trim();
  const cleanSecret = String(cfClientSecret || '').trim();
  if (cleanId) {
    headers['CF-Access-Client-Id'] = cleanId;
  }
  if (cleanSecret) {
    headers['CF-Access-Client-Secret'] = cleanSecret;
  }
  const cleanToken = String(token || '').trim();
  if (cleanToken) {
    headers.Authorization = `Bearer ${cleanToken}`;
  }
  return headers;
}

export function detectCloudflareAccessBlock({
  status = 0,
  type = '',
  contentType = '',
  bodyText = '',
  jsonBody = null,
  redirected = false,
  finalUrl = '',
  requestUrl = '',
} = {}) {
  if (type === 'opaqueredirect' || (status >= 300 && status < 400)) {
    return { blocked: true, reason: CF_ACCESS_ERROR_MESSAGE };
  }

  if (redirected && finalUrl) {
    if (finalUrl.includes('/cdn-cgi/access/')) {
      return { blocked: true, reason: CF_ACCESS_ERROR_MESSAGE };
    }
    try {
      if (requestUrl && new URL(finalUrl).origin !== new URL(requestUrl).origin) {
        return { blocked: true, reason: CF_ACCESS_ERROR_MESSAGE };
      }
    } catch {
      // ignore URL parse error
    }
  }

  const ct = String(contentType || '').toLowerCase();
  const text = typeof bodyText === 'string' ? bodyText : '';
  const looksHtml = ct.includes('text/html') || /^\s*<!?(doctype|html)\b/i.test(text);
  if (looksHtml) {
    return { blocked: true, reason: CF_ACCESS_ERROR_MESSAGE };
  }

  const hasBackendDetail = Boolean(jsonBody && typeof jsonBody === 'object' && typeof jsonBody.detail === 'string');
  if ((status === 401 || status === 403) && !hasBackendDetail) {
    return { blocked: true, reason: CF_ACCESS_ERROR_MESSAGE };
  }

  return { blocked: false, reason: '' };
}

export function mergeSettingsWithCookie(currentSettings, platformKey, cookieHeader) {
  if (!PLATFORM_SPECS[platformKey]) {
    throw new Error(`不支持的平台：${platformKey}`);
  }
  const cleanCookie = String(cookieHeader || '').trim();
  if (!isValidCookieHeaderString(cleanCookie)) {
    throw new Error('Cookie 字符串为空或包含无效的 HTTP 请求头字符');
  }

  const source = currentSettings && typeof currentSettings === 'object' ? currentSettings : {};
  const payload = {};

  for (const key of ALLOWED_GLOBAL_SETTINGS_KEYS) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      payload[key] = source[key];
    }
  }

  const sourcePlatforms = source.platforms && typeof source.platforms === 'object' ? source.platforms : {};
  const mergedPlatforms = {};

  for (const [key, value] of Object.entries(sourcePlatforms)) {
    if (!PLATFORM_SPECS[key] || !value || typeof value !== 'object') {
      continue;
    }
    const nextPlatform = {};
    for (const field of ALLOWED_PLATFORM_SETTINGS_KEYS) {
      if (Object.prototype.hasOwnProperty.call(value, field) && value[field] !== undefined) {
        nextPlatform[field] = value[field];
      }
    }
    nextPlatform.clear_cookie = false;
    mergedPlatforms[key] = nextPlatform;
  }

  const existingTarget = mergedPlatforms[platformKey] || {};
  mergedPlatforms[platformKey] = {
    ...existingTarget,
    cookie: cleanCookie,
    clear_cookie: false,
  };

  payload.platforms = mergedPlatforms;
  return payload;
}

export function isRestrictedHealthStatus(status) {
  return status === 'auth_required' || status === 'rate_limited';
}

export function formatPlatformHealthSummary(summaryPayload, checkResults, platformKey) {
  const spec = PLATFORM_SPECS[platformKey] || { name: platformKey };
  const platformState = summaryPayload?.platforms?.[platformKey];
  const results = Array.isArray(checkResults) ? checkResults : [];
  const restrictedResults = results.filter((item) => isRestrictedHealthStatus(item?.health_status));

  if (!platformState) {
    if (restrictedResults.length > 0) {
      return {
        tone: 'warn',
        healthStatus: restrictedResults[0].health_status,
        text: `刷新完成，但仍有 ${restrictedResults.length} 个直播间处于风控/鉴权受限状态`,
      };
    }
    return {
      tone: 'ok',
      healthStatus: 'healthy',
      text: results.length > 0 ? `刷新完成，已检测 ${results.length} 个直播间` : '刷新完成（当前无启用的监控直播间）',
    };
  }

  const healthStatus = platformState.health_status || 'healthy';
  const total = Number(platformState.total || 0);
  const live = Number(platformState.live || 0);
  const lastError = typeof platformState.last_error === 'string' ? platformState.last_error.trim() : '';

  if (isRestrictedHealthStatus(healthStatus)) {
    const label = healthStatus === 'rate_limited' ? '频率受限' : 'Cookie 仍受风控/鉴权限制';
    return {
      tone: 'warn',
      healthStatus,
      text: `${spec.name}状态：${label}${lastError ? `（${lastError}）` : ''} · 在线 ${live}/${total}`,
    };
  }

  if (healthStatus !== 'healthy') {
    return {
      tone: 'warn',
      healthStatus,
      text: `${spec.name}状态：${healthStatus}${lastError ? `（${lastError}）` : ''} · 在线 ${live}/${total}`,
    };
  }

  if (restrictedResults.length > 0) {
    return {
      tone: 'warn',
      healthStatus: 'restricted',
      text: `${spec.name}平台正常（在线 ${live}/${total}），但有 ${restrictedResults.length} 个房间检测受限`,
    };
  }

  return {
    tone: 'ok',
    healthStatus: 'healthy',
    text: total > 0
      ? `${spec.name}状态：healthy · 在线 ${live}/${total} 间`
      : `${spec.name}状态：healthy（当前未添加${spec.name}主播）`,
  };
}

export function formatPostSyncCheckError(error, platformKey) {
  const spec = PLATFORM_SPECS[platformKey] || { name: platformKey };
  const message = typeof error?.message === 'string' ? error.message.trim() : '';
  const isTimeout = error?.code === 'TIMEOUT' || error?.name === 'AbortError' || /超时/.test(message);

  if (isTimeout) {
    return {
      tone: 'ok',
      healthStatus: 'pending',
      checkPending: true,
      text: `${spec.name} Cookie 已保存；后端全量检测耗时较长仍在后台执行，稍后可在看板查看最新状态。`,
    };
  }

  return {
    tone: 'warn',
    healthStatus: 'check_failed',
    checkFailed: true,
    text: `${spec.name} Cookie 已保存，但刷新检测未完成${message ? `（${message}）` : ''}，请稍后在看板查看。`,
  };
}
