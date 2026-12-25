import { normalizeBaseUrl, validateCfCredentials } from './lib/cookies.js';
import { parseConnectionBundle, formatConnectionBundle, fieldLabels, formatError } from './lib/connection-bundle.js';

const elements = {
  connPill: document.getElementById('connPill'),
  platformTabs: document.getElementById('platformTabs'),
  refreshCookiesBtn: document.getElementById('refreshCookiesBtn'),
  cookieSummaryText: document.getElementById('cookieSummaryText'),
  cookieFieldBadges: document.getElementById('cookieFieldBadges'),
  checkAfterSync: document.getElementById('checkAfterSync'),
  syncBtn: document.getElementById('syncBtn'),
  copyBtn: document.getElementById('copyBtn'),
  statusCard: document.getElementById('statusCard'),
  statusTitle: document.getElementById('statusTitle'),
  statusDetail: document.getElementById('statusDetail'),
  configPanel: document.getElementById('configPanel'),
  configForm: document.getElementById('configForm'),
  tokenStateText: document.getElementById('tokenStateText'),
  baseUrlInput: document.getElementById('baseUrlInput'),
  passwordInput: document.getElementById('passwordInput'),
  manualTokenInput: document.getElementById('manualTokenInput'),
  cfClientIdInput: document.getElementById('cfClientIdInput'),
  cfClientSecretInput: document.getElementById('cfClientSecretInput'),
  clearTokenBtn: document.getElementById('clearTokenBtn'),
  saveConfigBtn: document.getElementById('saveConfigBtn'),
  testConnBtn: document.getElementById('testConnBtn'),
  lastSyncFooter: document.getElementById('lastSyncFooter'),
  advancedOptions: document.getElementById('advancedOptions'),
  pasteConfigBtn: document.getElementById('pasteConfigBtn'),
  copyConfigBtn: document.getElementById('copyConfigBtn'),
  pasteFallbackBox: document.getElementById('pasteFallbackBox'),
  pasteFallbackInput: document.getElementById('pasteFallbackInput'),
  parseFallbackBtn: document.getElementById('parseFallbackBtn'),
};

let state = {
  selectedPlatform: 'douyin',
  busy: false,
  config: {
    baseUrl: '',
    password: '',
    hasToken: false,
    cfClientId: '',
    cfClientSecret: '',
    checkAfterSync: true,
    lastSync: null,
  },
};

function sendMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(response);
    });
  });
}

function setStatus(tone, title, detail = '') {
  elements.statusCard.className = `status-banner tone-${tone}`;
  elements.statusTitle.textContent = title;
  elements.statusDetail.textContent = detail;
  elements.statusDetail.classList.toggle('is-hidden', !detail);
}

function clearStatus() {
  elements.statusCard.className = 'status-banner is-hidden';
  elements.statusTitle.textContent = '';
  elements.statusDetail.textContent = '';
}

function setBusy(busy, label = '') {
  state.busy = busy;
  elements.syncBtn.disabled = busy;
  elements.copyBtn.disabled = busy;
  elements.saveConfigBtn.disabled = busy;
  elements.testConnBtn.disabled = busy;
  elements.refreshCookiesBtn.disabled = busy;
  elements.pasteConfigBtn.disabled = busy;
  elements.copyConfigBtn.disabled = busy;
  elements.parseFallbackBtn.disabled = busy;
  elements.syncBtn.textContent = busy && label ? label : '一键同步到 Live-Monitor';
}

function renderConnectionState() {
  const { baseUrl, hasToken, lastSync } = state.config;
  if (!baseUrl) {
    elements.connPill.className = 'pill pill-muted';
    elements.connPill.textContent = '未配置';
  } else if (hasToken) {
    elements.connPill.className = 'pill pill-ok';
    elements.connPill.textContent = 'Bearer 已就绪';
  } else {
    elements.connPill.className = 'pill pill-accent';
    elements.connPill.textContent = '已配置地址';
  }

  elements.tokenStateText.textContent = hasToken ? '已缓存 Bearer Token' : '';
  elements.clearTokenBtn.classList.toggle('is-hidden', !hasToken);

  if (lastSync && lastSync.at) {
    const timeStr = new Date(lastSync.at).toLocaleTimeString('zh-CN', { hour12: false });
    elements.lastSyncFooter.textContent = `最近同步：${lastSync.platformName}（${lastSync.count} 项）· ${timeStr}`;
    elements.lastSyncFooter.classList.remove('is-hidden');
  } else {
    elements.lastSyncFooter.classList.add('is-hidden');
  }
}

function renderPlatformTabs() {
  for (const btn of elements.platformTabs.querySelectorAll('.platform-tab')) {
    const active = btn.dataset.platform === state.selectedPlatform;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }
}

function renderCookieSummary(summary) {
  elements.cookieSummaryText.textContent = summary.text;
  elements.cookieFieldBadges.replaceChildren();

  if (summary.count > 0) {
    for (const field of summary.keyFields) {
      const badge = document.createElement('span');
      badge.className = `field-badge ${field.present ? 'is-ok' : 'is-miss'}`;
      badge.textContent = `${field.name} ${field.present ? '✓' : '✗'}`;
      elements.cookieFieldBadges.appendChild(badge);
    }

    if (summary.httpOnlyCount > 0) {
      const httpOnlyBadge = document.createElement('span');
      httpOnlyBadge.className = 'field-badge is-meta';
      httpOnlyBadge.textContent = `含 HttpOnly ×${summary.httpOnlyCount}`;
      elements.cookieFieldBadges.appendChild(httpOnlyBadge);
    }
  }
}

function collectFormConfig() {
  return {
    baseUrl: elements.baseUrlInput.value.trim(),
    password: elements.passwordInput.value,
    manualToken: elements.manualTokenInput.value.trim(),
    cfClientId: elements.cfClientIdInput.value.trim(),
    cfClientSecret: elements.cfClientSecretInput.value.trim(),
    selectedPlatform: state.selectedPlatform,
    checkAfterSync: elements.checkAfterSync.checked,
  };
}

async function ensureHostPermission(baseUrl) {
  const urlCheck = normalizeBaseUrl(baseUrl);
  if (!urlCheck.ok) {
    return { ok: false, error: urlCheck.error };
  }
  const origins = [urlCheck.originPattern];
  const alreadyGranted = await chrome.permissions.contains({ origins });
  if (alreadyGranted) {
    return { ok: true, originPattern: urlCheck.originPattern };
  }
  const granted = await chrome.permissions.request({ origins });
  if (!granted) {
    return {
      ok: false,
      error: `未授予访问 ${urlCheck.origin} 的站点权限，请在浏览器授权后重试`,
    };
  }
  return { ok: true, originPattern: urlCheck.originPattern };
}

async function refreshCookieSummary() {
  elements.cookieSummaryText.textContent = '正在读取本机浏览器 Cookie...';
  try {
    const res = await sendMessage({
      type: 'INSPECT_COOKIES',
      platform: state.selectedPlatform,
    });
    if (res?.ok && res.summary) {
      renderCookieSummary(res.summary);
    } else {
      elements.cookieSummaryText.textContent = res?.error || '读取 Cookie 失败';
      elements.cookieFieldBadges.replaceChildren();
    }
  } catch (error) {
    elements.cookieSummaryText.textContent = error?.message || '读取 Cookie 失败';
    elements.cookieFieldBadges.replaceChildren();
  }
}

async function persistFormConfig({ silent = false } = {}) {
  const draft = collectFormConfig();
  if (draft.baseUrl) {
    const urlCheck = normalizeBaseUrl(draft.baseUrl);
    if (!urlCheck.ok) {
      setStatus('error', '配置校验失败', urlCheck.error);
      return null;
    }
  }
  const cfCheck = validateCfCredentials(draft.cfClientId, draft.cfClientSecret);
  if (!cfCheck.ok) {
    setStatus('error', '配置校验失败', cfCheck.error);
    return null;
  }

  const res = await sendMessage({
    type: 'SAVE_CONFIG',
    payload: draft,
  });

  if (!res?.ok) {
    setStatus('error', '保存配置失败', res?.error || '未知错误');
    return null;
  }

  state.config = res.config;
  elements.baseUrlInput.value = res.config.baseUrl || '';
  elements.manualTokenInput.value = '';
  renderConnectionState();

  if (!silent) {
    setStatus('ok', '配置已保存', res.config.hasToken ? '已保存配置并保留当前 Bearer Token。' : '已保存到本机扩展存储。');
  }
  return res.config;
}

const connectionFields = {
  baseUrl: elements.baseUrlInput,
  password: elements.passwordInput,
  token: elements.manualTokenInput,
  cfClientId: elements.cfClientIdInput,
  cfClientSecret: elements.cfClientSecretInput,
};

function pasteConnectionBundle(text) {
  try {
    const { values, matchedFields } = parseConnectionBundle(text);
    for (const field of matchedFields) connectionFields[field].value = values[field];
    if (values.token || values.cfClientId || values.cfClientSecret) elements.advancedOptions.open = true;
    elements.pasteFallbackBox.classList.add('is-hidden');
    elements.pasteFallbackInput.value = '';
    setStatus('ok', '粘贴成功', '已填充：' + matchedFields.map(field => fieldLabels[field]).join('、'));
  } catch {
    setStatus('error', '解析失败', formatError);
  }
}

async function onPasteConfigClick() {
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    elements.pasteFallbackBox.classList.remove('is-hidden');
    setStatus('warn', '无法读取剪贴板', '请在下方文本框粘贴配置，然后点击「解析并填充」。');
    elements.pasteFallbackInput.focus();
    return;
  }
  pasteConnectionBundle(text);
}

function onParseFallbackClick() {
  pasteConnectionBundle(elements.pasteFallbackInput.value);
}

async function onCopyConfigClick() {
  const config = Object.fromEntries(Object.entries(connectionFields).map(([field, input]) => [field, input.value]));
  const bundle = formatConnectionBundle(config);
  if (!bundle) {
    setStatus('warn', '无有效配置', '请先填写至少一项连接配置后再复制。');
    return;
  }
  try {
    await copyTextToClipboard(bundle);
    setStatus('ok', '已复制一键配置串，可在小程序或另一台设备一键粘贴');
  } catch {
    setStatus('error', '写入剪贴板失败，请重试');
  }
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // fallback below
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  if (!ok) {
    throw new Error('写入剪贴板失败，请重试');
  }
}

async function onCopyHeaderClick() {
  if (state.busy) return;
  setBusy(true);
  try {
    const res = await sendMessage({
      type: 'EXPORT_COOKIE_HEADER',
      platform: state.selectedPlatform,
    });
    if (!res?.ok || !res.header) {
      setStatus('warn', '无法复制 Cookie', res?.error || '未读取到可用 Cookie');
      return;
    }
    await copyTextToClipboard(res.header);
    renderCookieSummary(res.summary);
    setStatus(
      'ok',
      '已复制 Header 字符串到剪贴板',
      `${res.summary.text}\n可直接粘贴至 Live-Monitor Web 或小程序设置页（免密模式同样适用）。`,
    );
  } catch (error) {
    setStatus('error', '复制失败', error?.message || '未知错误');
  } finally {
    setBusy(false);
  }
}

async function onTestConnectionClick() {
  if (state.busy) return;
  const draft = collectFormConfig();
  const urlCheck = normalizeBaseUrl(draft.baseUrl);
  if (!urlCheck.ok) {
    elements.configPanel.open = true;
    setStatus('error', '请先填写有效的后端地址', urlCheck.error);
    return;
  }

  // Must request optional host permission directly within user gesture
  const perm = await ensureHostPermission(urlCheck.baseUrl);
  if (!perm.ok) {
    setStatus('warn', '缺少后端访问权限', perm.error);
    return;
  }

  setBusy(true);
  try {
    const saved = await persistFormConfig({ silent: true });
    if (!saved) return;

    const res = await sendMessage({
      type: 'TEST_CONNECTION',
      payload: {
        baseUrl: saved.baseUrl,
        password: saved.password,
        cfClientId: saved.cfClientId,
        cfClientSecret: saved.cfClientSecret,
      },
    });

    if (!res?.ok) {
      setStatus('error', '连接测试失败', res?.error || '未知错误');
      return;
    }

    state.config.hasToken = Boolean(res.tokenCached);
    renderConnectionState();

    if (!res.passwordEnabled) {
      setStatus('warn', '已连通（未开启访问密码）', res.message);
    } else if (res.authenticated) {
      setStatus('ok', '连接与鉴权成功', res.message);
    } else {
      setStatus('warn', '已连通（待验证密码）', res.message);
    }
  } catch (error) {
    setStatus('error', '连接测试异常', error?.message || '未知错误');
  } finally {
    setBusy(false);
  }
}

async function onSyncClick() {
  if (state.busy) return;
  const draft = collectFormConfig();
  const targetUrl = draft.baseUrl || state.config.baseUrl;
  const urlCheck = normalizeBaseUrl(targetUrl);
  if (!urlCheck.ok) {
    elements.configPanel.open = true;
    setStatus('warn', '请先配置后端地址', urlCheck.error);
    return;
  }

  // Must request optional host permission directly within user gesture
  const perm = await ensureHostPermission(urlCheck.baseUrl);
  if (!perm.ok) {
    setStatus('warn', '缺少后端访问权限', perm.error);
    return;
  }

  setBusy(true, '正在同步 Cookie...');
  try {
    const saved = await persistFormConfig({ silent: true });
    if (!saved) return;

    const res = await sendMessage({
      type: 'SYNC_COOKIES',
      payload: {
        platform: state.selectedPlatform,
        checkAfterSync: elements.checkAfterSync.checked,
      },
    });

    if (!res?.ok) {
      if (res?.code === 'PASSWORD_DISABLED') {
        setStatus('warn', '需开启访问密码后使用一键推送', res.error);
      } else {
        setStatus('error', '同步失败', res?.error || '未知错误');
      }
      return;
    }

    if (res.summary) {
      renderCookieSummary(res.summary);
    }
    state.config.hasToken = Boolean(res.tokenCached);
    state.config.lastSync = res.lastSync || state.config.lastSync;
    renderConnectionState();

    const tone = res.health?.tone === 'warn' ? 'warn' : 'ok';
    const title = res.health?.checkPending
      ? 'Cookie 已同步（后台检测进行中）'
      : res.health?.checkFailed
        ? 'Cookie 已同步（刷新检测未完成）'
        : res.health?.tone === 'warn'
          ? 'Cookie 已同步（检测到平台受限）'
          : 'Cookie 同步成功';
    const detailLines = [res.summary?.text || '已写入 Live-Monitor'];
    if (res.health?.text) {
      detailLines.push(res.health.text);
    }
    setStatus(tone, title, detailLines.join('\n'));
  } catch (error) {
    setStatus('error', '同步异常', error?.message || '未知错误');
  } finally {
    setBusy(false);
  }
}

async function onClearTokenClick() {
  if (state.busy) return;
  const res = await sendMessage({ type: 'CLEAR_TOKEN' });
  if (res?.ok) {
    state.config.hasToken = false;
    renderConnectionState();
    setStatus('ok', '已清除缓存的 Bearer Token', '下次同步或测试连接时将使用访问密码重新登录获取。');
  }
}

async function init() {
  try {
    const res = await sendMessage({ type: 'GET_STATE' });
    if (res?.ok && res.config) {
      state.config = res.config;
      state.selectedPlatform = res.config.selectedPlatform || 'douyin';
      elements.baseUrlInput.value = res.config.baseUrl || '';
      elements.passwordInput.value = res.config.password || '';
      elements.cfClientIdInput.value = res.config.cfClientId || '';
      elements.cfClientSecretInput.value = res.config.cfClientSecret || '';
      elements.checkAfterSync.checked = Boolean(res.config.checkAfterSync);
      elements.configPanel.open = !res.config.baseUrl;
    } else {
      elements.configPanel.open = true;
    }
  } catch {
    elements.configPanel.open = true;
  }

  renderPlatformTabs();
  renderConnectionState();
  await refreshCookieSummary();

  elements.pasteConfigBtn.addEventListener('click', onPasteConfigClick);
  elements.copyConfigBtn.addEventListener('click', onCopyConfigClick);
  elements.parseFallbackBtn.addEventListener('click', onParseFallbackClick);
  elements.platformTabs.addEventListener('click', async (event) => {
    const btn = event.target.closest('.platform-tab');
    if (!btn || state.busy) return;
    const nextPlatform = btn.dataset.platform;
    if (!nextPlatform || nextPlatform === state.selectedPlatform) return;
    state.selectedPlatform = nextPlatform;
    renderPlatformTabs();
    clearStatus();
    await sendMessage({ type: 'SAVE_CONFIG', payload: { selectedPlatform: nextPlatform } });
    await refreshCookieSummary();
  });

  elements.refreshCookiesBtn.addEventListener('click', () => {
    if (!state.busy) refreshCookieSummary();
  });

  elements.checkAfterSync.addEventListener('change', () => {
    sendMessage({ type: 'SAVE_CONFIG', payload: { checkAfterSync: elements.checkAfterSync.checked } });
  });

  elements.configForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (state.busy) return;
    setBusy(true);
    try {
      await persistFormConfig({ silent: false });
    } finally {
      setBusy(false);
    }
  });

  elements.testConnBtn.addEventListener('click', onTestConnectionClick);
  elements.syncBtn.addEventListener('click', onSyncClick);
  elements.copyBtn.addEventListener('click', onCopyHeaderClick);
  elements.clearTokenBtn.addEventListener('click', onClearTokenClick);
}

init();
