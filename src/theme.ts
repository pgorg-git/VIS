import { useEffect } from 'react'
import { nativeSetTheme } from './native'

/**
 * Dark (default, how VIS always looked) or light mode. The choice lives in the
 * synced settings; a copy in localStorage applies it before React starts, so
 * the app doesn't flash dark first.
 */
export type Theme = 'dark' | 'light'
const KEY = 'vis.theme'

export function applyTheme(theme: Theme) {
  const root = document.documentElement
  if (theme === 'light') root.dataset.theme = 'light'
  else delete root.dataset.theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000')
  // iPhone home-screen app: white status bar in light mode (iOS takes it over on the next start)
  document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.setAttribute('content', theme === 'light' ? 'default' : 'black')
  try { localStorage.setItem(KEY, theme) } catch { /* ignore */ }
}

/** at start, before the data is loaded */
export function applyStoredTheme() {
  let t: Theme = 'dark'
  try { if (localStorage.getItem(KEY) === 'light') t = 'light' } catch { /* ignore */ }
  applyTheme(t)
}

/** follows the setting; also tells the iOS app (status bar, native tab bar) */
export function useTheme(theme: Theme | undefined) {
  const t = theme ?? 'dark'
  useEffect(() => {
    applyTheme(t)
    nativeSetTheme(t)
  }, [t])
}
