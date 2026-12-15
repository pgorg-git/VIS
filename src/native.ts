import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useEffect, useRef, useState } from 'react'
import { t } from './i18n'
import { setNativeKeyboard } from './viewport'

/**
 * Bridges to the native iOS shell (ios/App/App/*Plugin.swift).
 * Everything here is a no-op unless the web build runs inside the Capacitor iOS app:
 * the PWA and the browser keep their web tab bar and the server-push rest signal.
 */
export const isNativeIOS = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'

interface RestActivityPlugin {
  start(o: {
    startAt: number
    endAt: number
    title: string
    subtitle?: string
    doneText: string
    notifyTitle: string
    notifyBody: string
  }): Promise<{ activity: boolean }>
  update(o: { endAt: number }): Promise<void>
  end(o: { finished: boolean }): Promise<void>
}

interface NativeTab { id: string; label: string; icon: string }
interface NativeTabsPlugin {
  configure(o: { tabs: NativeTab[]; selected: string }): Promise<{ available: boolean; bottom?: number }>
  select(o: { id: string }): Promise<void>
  setVisible(o: { visible: boolean }): Promise<void>
  setTheme(o: { light: boolean }): Promise<void>
  addListener(event: 'tabChange', cb: (e: { id: string }) => void): Promise<PluginListenerHandle>
  addListener(event: 'layout', cb: (e: { bottom: number }) => void): Promise<PluginListenerHandle>
  addListener(event: 'keyboard', cb: (e: { height: number }) => void): Promise<PluginListenerHandle>
}

interface PushupCounterPlugin {
  isAvailable(): Promise<{ available: boolean }>
  start(): Promise<void>
  stop(): Promise<{ count: number }>
  addListener(event: 'rep', cb: (e: { count: number }) => void): Promise<PluginListenerHandle>
  addListener(event: 'distance', cb: (e: { meters: number; down: boolean; tracking: boolean }) => void): Promise<PluginListenerHandle>
}

const RestActivity = registerPlugin<RestActivityPlugin>('RestActivity')
const PushupNative = registerPlugin<PushupCounterPlugin>('PushupCounter')

// ---------- push-ups counted with the Face ID camera (ios/App/App/PushupCounterPlugin.swift) ----------

let pushupAvailable: boolean | null = null
export const pushupCounter = {
  /** iOS app on an iPhone with Face ID (TrueDepth camera) and the plugin in the build */
  async available(): Promise<boolean> {
    if (!isNativeIOS()) return false
    if (pushupAvailable == null) pushupAvailable = await PushupNative.isAvailable().then((r) => r.available).catch(() => false)
    return pushupAvailable
  },
  /** starts counting; resolves to a stop function that returns the final count */
  async start(onRep: (n: number) => void, onDistance: (d: { meters: number; down: boolean; tracking: boolean }) => void): Promise<() => Promise<number>> {
    const subs = [PushupNative.addListener('rep', (e) => onRep(e.count)), PushupNative.addListener('distance', onDistance)]
    await PushupNative.start()
    let stopped = false
    return async () => {
      if (stopped) return 0
      stopped = true
      const r = await PushupNative.stop().catch(() => ({ count: 0 }))
      subs.forEach((s) => s.then((h) => h.remove()).catch(quiet))
      return r.count
    }
  },
}
const NativeTabs = registerPlugin<NativeTabsPlugin>('NativeTabs')
const quiet = () => { /* older app build without the plugin, or Live Activities switched off */ }

// keyboard height straight from iOS (older app builds simply never send it)
if (isNativeIOS()) NativeTabs.addListener('keyboard', (e) => setNativeKeyboard(e.height)).catch(quiet)

// ---------- light / dark: status bar, background and the native tab bar follow the app ----------

export function nativeSetTheme(theme: 'dark' | 'light') {
  if (!isNativeIOS()) return
  NativeTabs.setTheme({ light: theme === 'light' }).catch(quiet)
}

// ---------- rest timer → Live Activity (Dynamic Island + lock screen) ----------

/** Starts the Live Activity for a rest that ends at `endAt` (ms). */
export function nativeRestStart(endAt: number, nextExercise?: string) {
  if (!isNativeIOS()) return
  const body = nextExercise ? t(`Weiter mit ${nextExercise}`, `Next up: ${nextExercise}`) : t('Zeit für den nächsten Satz', 'Time for the next set')
  RestActivity.start({
    startAt: Date.now(),
    endAt,
    title: t('Pause', 'Rest'),
    subtitle: nextExercise ? t(`Danach: ${nextExercise}`, `Next: ${nextExercise}`) : undefined,
    doneText: t('Pause vorbei', 'Rest over'),
    notifyTitle: t('Pause vorbei', 'Rest over'),
    notifyBody: body,
  }).catch(quiet)
}

/** Rest extended / shortened. */
export function nativeRestUpdate(endAt: number) {
  if (!isNativeIOS()) return
  RestActivity.update({ endAt }).catch(quiet)
}

/** Rest skipped (finished = false) or ran out (finished = true). */
export function nativeRestEnd(finished = false) {
  if (!isNativeIOS()) return
  RestActivity.end({ finished }).catch(quiet)
}

// ---------- native iOS 26 tab bar (Liquid Glass) ----------

// Anything that covers the web tab bar also has to hide the native one, which sits above the web view.
const COVERS = '.overlay, .scrim, .sheet, .fullsheet, .foodcam, .notice, .scanner, .scan-check, .welcome, .celebrate, .ob, .wrapped'

/**
 * Hands the tab bar to iOS when the app runs on iOS 26+. Returns true while the native
 * bar is in charge; the web `.tabbar` is then hidden via `html.native-tabs`.
 * `enabled` false (Settings › Darstellung › Tab-Leiste: VIS) keeps the app's own bar.
 */
export function useNativeTabs(tabs: NativeTab[], selected: string, onSelect: (id: string) => void, hidden: boolean, enabled = true) {
  const [active, setActive] = useState(false)
  const [covered, setCovered] = useState(false)
  const pick = useRef(onSelect)
  pick.current = onSelect
  const sel = useRef(selected)
  sel.current = selected
  const key = tabs.map((x) => x.id + x.label + x.icon).join('|')

  useEffect(() => {
    if (!isNativeIOS() || !enabled) return
    let gone = false
    const root = document.documentElement
    const setBottom = (b?: number) => { if (b) root.style.setProperty('--native-bottom', `${Math.round(b)}px`) }
    const subs = [
      NativeTabs.addListener('tabChange', (e) => pick.current(e.id)),
      NativeTabs.addListener('layout', (e) => setBottom(e.bottom)),
    ]
    NativeTabs.configure({ tabs, selected: sel.current }).then((r) => {
      if (gone || !r.available) return
      setBottom(r.bottom)
      root.classList.add('native-tabs')
      setActive(true)
    }).catch(quiet)
    return () => {
      gone = true
      subs.forEach((s) => s.then((h) => h.remove()).catch(quiet))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` covers tabs
  }, [key, enabled])

  // switched to the app's own bar: hide the native one and give the web bar back
  useEffect(() => {
    if (!isNativeIOS() || enabled) return
    document.documentElement.classList.remove('native-tabs')
    NativeTabs.setVisible({ visible: false }).catch(quiet)
    setActive(false)
  }, [enabled])

  useEffect(() => {
    if (active) NativeTabs.select({ id: selected }).catch(quiet)
  }, [active, selected])

  // watch for sheets / full-screen layers that would otherwise sit under the native bar
  useEffect(() => {
    if (!active) return
    let raf = 0
    const check = () => { raf = 0; setCovered(!!document.querySelector(COVERS)) }
    const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(check) })
    mo.observe(document.body, { childList: true, subtree: true })
    check()
    return () => { mo.disconnect(); cancelAnimationFrame(raf) }
  }, [active])

  const visible = !hidden && !covered
  useEffect(() => {
    if (active) NativeTabs.setVisible({ visible }).catch(quiet)
  }, [active, visible])

  return active
}
