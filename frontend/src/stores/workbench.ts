import { reactive } from 'vue'
import type { Platform, Streamer, Summary } from '../types'

export type ThemePreference = 'light' | 'dark' | 'system'
export type WorkbenchTheme = 'dark' | 'light'

const THEME_KEY = 'live-monitor:jb-theme'
const SIDEBAR_KEY = 'live-monitor:jb-sidebar'

function readThemePref(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
  } catch {
    // ignore storage errors
  }
  return 'system'
}

function systemTheme(): WorkbenchTheme {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

function resolveTheme(pref: ThemePreference): WorkbenchTheme {
  return pref === 'system' ? systemTheme() : pref
}

function readSidebar(): boolean {
  try {
    const saved = window.localStorage.getItem(SIDEBAR_KEY)
    if (saved === '0') return false
    if (saved === '1') return true
  } catch {
    // ignore storage errors
  }
  return typeof window === 'undefined' ? true : window.innerWidth > 960
}

const initialPref = readThemePref()

export const workbench = reactive({
  themePref: initialPref as ThemePreference,
  theme: resolveTheme(initialPref) as WorkbenchTheme,
  sidebarOpen: readSidebar(),
  platformFilter: '' as Platform | '',
  groupFilter: '',
  keyword: '',
  summary: undefined as Summary | undefined,
  streamers: [] as Streamer[],
  lastSyncedAt: '' as string,
  addStreamerTick: 0,
  refreshAllTick: 0,
})

function syncDocumentTheme(resolved: WorkbenchTheme) {
  workbench.theme = resolved
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#111217' : '#ffffff')
  }
}

export function setThemePref(pref: ThemePreference) {
  workbench.themePref = pref
  syncDocumentTheme(resolveTheme(pref))
  try {
    window.localStorage.setItem(THEME_KEY, pref)
  } catch {
    // ignore storage errors
  }
}

export function cycleTheme() {
  const order: ThemePreference[] = ['system', 'light', 'dark']
  const next = order[(order.indexOf(workbench.themePref) + 1) % order.length]
  setThemePref(next)
}

let mediaBound = false

export function initTheme() {
  syncDocumentTheme(resolveTheme(workbench.themePref))
  if (mediaBound || typeof window === 'undefined' || !window.matchMedia) return
  mediaBound = true
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const listener = () => {
    if (workbench.themePref === 'system') syncDocumentTheme(systemTheme())
  }
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', listener)
  } else {
    query.addListener(listener)
  }
}

export function toggleSidebar() {
  workbench.sidebarOpen = !workbench.sidebarOpen
  try {
    window.localStorage.setItem(SIDEBAR_KEY, workbench.sidebarOpen ? '1' : '0')
  } catch {
    // ignore storage errors
  }
}

export function requestAddStreamer() {
  workbench.addStreamerTick += 1
}

export function requestRefreshAll() {
  workbench.refreshAllTick += 1
}
