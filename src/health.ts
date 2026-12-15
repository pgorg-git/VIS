import { Capacitor, registerPlugin } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { t } from './i18n'
import { today } from './lib'
import type { FoodEntry, Settings, WeightEntry, Workout } from './types'

/**
 * Health apps: Apple Health (iOS app, HealthKit) and Health Connect (Android app –
 * Samsung Health, Google Fit, Garmin Connect and others write into it). Garmin on
 * the iPhone arrives through Apple Health. Browsers have no access, so the web app
 * only explains where it works.
 *
 * Both native plugins (ios/App/App/HealthPlugin.swift, android/…/HealthPlugin.kt)
 * offer the same calls. What syncs:
 *   weight      read from the health app (scales, other apps) and written back
 *   workouts    finished VIS workouts are saved as strength training
 *   nutrition   VIS day totals (kcal, protein, carbs, fat) are written
 *   activity    steps and active calories per day are read – the check-in and
 *               the phase planner use them
 *   sleep       hours asleep per night (dated by the wake-up day) – the check-in
 *               and the week report mention short nights
 */

export interface HealthDay { date: string; steps: number; activeKcal: number }
interface HealthPlugin {
  isAvailable(): Promise<{ available: boolean; platform: 'apple' | 'healthconnect'; reason?: 'install' | 'update' | 'unsupported' }>
  requestAuthorization(): Promise<{ granted: boolean }>
  readWeights(o: { since: string }): Promise<{ samples: { date: string; kg: number }[] }>
  writeWeights(o: { items: { date: string; kg: number | null }[] }): Promise<void>
  saveWorkout(o: { id: string; start: number; end: number; title: string }): Promise<void> // epoch ms
  writeNutrition(o: { days: { date: string; kcal: number; p: number; c: number; f: number }[] }): Promise<void>
  readActivity(o: { days: number }): Promise<{ days: HealthDay[] }>
  readSleep(o: { days: number }): Promise<{ nights: SleepNight[] }>
}
export interface SleepNight { date: string; hours: number }
const Native = registerPlugin<HealthPlugin>('Health')

export type HealthKind = 'apple' | 'healthconnect' | null
/** which health app this build can talk to (null in the browser) */
export const healthKind = (): HealthKind =>
  !Capacitor.isNativePlatform() ? null : Capacitor.getPlatform() === 'ios' ? 'apple' : Capacitor.getPlatform() === 'android' ? 'healthconnect' : null
export const healthName = (k: HealthKind = healthKind()) => (k === 'apple' ? 'Apple Health' : 'Health Connect')

export async function healthAvailable() {
  if (!healthKind()) return { available: false, reason: 'unsupported' as const }
  try { return await Native.isAvailable() } catch { return { available: false, reason: 'update' as const } }
}

export async function healthConnect(): Promise<boolean> {
  if (!healthKind()) return false
  try {
    const { granted } = await Native.requestAuthorization()
    LS.set(SLEEP_ASKED, true) // this sheet already asked for sleep
    return granted
  } catch { return false }
}

// ---------------------------------------------------------------- settings

export interface HealthSettings { on: boolean; weight: boolean; workouts: boolean; nutrition: boolean; activity: boolean; sleep: boolean }
const DEFAULTS: HealthSettings = { on: false, weight: true, workouts: true, nutrition: true, activity: true, sleep: true }
/** per device (a phone with Apple Health, a tablet without) – kept out of the synced settings */
const KEY = 'vis.health'
const LS = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? { ...d, ...JSON.parse(v) } : d } catch { return d } },
  raw<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } },
}
export const healthSettings = (): HealthSettings => LS.get(KEY, DEFAULTS)
export function setHealthSettings(s: HealthSettings) {
  LS.set(KEY, s)
  window.dispatchEvent(new CustomEvent('vis-health'))
}

// ---------------------------------------------------------------- activity (steps + active kcal)

const ACT = 'vis.healthActivity'
export const activityDays = (): HealthDay[] => (healthSettings().on && healthSettings().activity ? LS.raw<HealthDay[]>(ACT, []) : [])
/** the cached days, updated after every sync */
export function useActivity(): HealthDay[] {
  const [days, setDays] = useState(activityDays)
  useEffect(() => {
    const up = () => setDays(activityDays())
    window.addEventListener('vis-health', up)
    return () => window.removeEventListener('vis-health', up)
  }, [])
  return days
}

/** averages over complete days (today excluded) in the last `n` days; null without data */
export function activityAverage(days: HealthDay[], n: number, end = today()) {
  const from = new Date(new Date(end + 'T12:00:00').getTime() - n * 864e5).toISOString().slice(0, 10)
  const ds = days.filter((d) => d.date >= from && d.date < end && (d.steps > 0 || d.activeKcal > 0))
  if (ds.length < Math.min(4, n)) return null
  return {
    days: ds.length,
    steps: Math.round(ds.reduce((a, d) => a + d.steps, 0) / ds.length),
    activeKcal: Math.round(ds.reduce((a, d) => a + d.activeKcal, 0) / ds.length),
  }
}

// ---------------------------------------------------------------- sleep

const SLEEP = 'vis.healthSleep'
/** asked once for the sleep permission (added after the first connect) */
const SLEEP_ASKED = 'vis.healthSleepAsked'
export const sleepNights = (): SleepNight[] => (healthSettings().on && healthSettings().sleep ? LS.raw<SleepNight[]>(SLEEP, []) : [])
export function useSleep(): SleepNight[] {
  const [nights, setNights] = useState(sleepNights)
  useEffect(() => {
    const up = () => setNights(sleepNights())
    window.addEventListener('vis-health', up)
    return () => window.removeEventListener('vis-health', up)
  }, [])
  return nights
}
/** average hours over the nights of the last `n` days (incl. last night); null under 3 nights */
export function sleepAverage(nights: SleepNight[], n = 7, end = today()) {
  const from = new Date(new Date(end + 'T12:00:00').getTime() - (n - 1) * 864e5).toISOString().slice(0, 10)
  const ns = nights.filter((x) => x.date >= from && x.date <= end && x.hours >= 1)
  if (ns.length < 3) return null
  return { nights: ns.length, hours: Math.round((ns.reduce((a, x) => a + x.hours, 0) / ns.length) * 10) / 10 }
}
/** under this many hours a week of sleep counts as short */
export const SHORT_SLEEP = 6.5

// ---------------------------------------------------------------- sync

interface SyncInput {
  weights: WeightEntry[]
  workouts: Workout[]
  foodLog: FoodEntry[]
  settings: Settings
  saveWeight: (w: WeightEntry) => void
}
const W_WRITTEN = 'vis.healthWeights' // date → kg we wrote
const W_READ = 'vis.healthWeightsRead' // date:kg we imported (not imported again after a delete)
const N_WRITTEN = 'vis.healthFood' // date → "kcal/p/c/f" we wrote
const WO_WRITTEN = 'vis.healthWorkouts' // ids we saved
const LAST = 'vis.healthLast'

export const lastHealthSync = () => LS.raw<string | null>(LAST, null)
/** local calendar date n days ago (not UTC – after midnight it is already the new day here) */
const isoDaysAgo = (n: number) => {
  const d = new Date(Date.now() - n * 864e5)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const r1 = (v: number) => Math.round(v * 10) / 10

let running: Promise<void> | null = null
/** One sync run; does nothing when switched off or outside the apps. */
export function syncHealth(input: SyncInput): Promise<void> {
  running ??= run(input).finally(() => { running = null })
  return running
}

async function run({ weights, workouts, foodLog, saveWeight }: SyncInput) {
  const s = healthSettings()
  if (!s.on || !healthKind()) return
  const from = isoDaysAgo(60)
  // each part on its own: a missing permission for one doesn't stop the others
  const part = async (fn: () => Promise<void>) => { try { await fn() } catch { /* next time */ } }

  if (s.weight) await part(async () => {
    // in: weigh-ins from scales / other apps for days without a VIS entry
    const read = new Set(LS.raw<string[]>(W_READ, []))
    const have = new Set(weights.map((w) => w.date))
    const { samples } = await Native.readWeights({ since: from })
    const byDay = new Map<string, number>()
    for (const x of samples) byDay.set(x.date, x.kg) // the last one of a day wins
    for (const [date, kg] of byDay) {
      const key = `${date}:${r1(kg)}`
      if (have.has(date) || read.has(key) || !(kg > 20 && kg < 400)) continue
      saveWeight({ date, kg: r1(kg), source: 'health' })
      read.add(key)
      have.add(date)
    }
    LS.set(W_READ, [...read].slice(-400))
    // out: VIS weigh-ins (not the imported ones) that changed since the last write; deleted ones are removed
    const written = LS.raw<Record<string, number>>(W_WRITTEN, {})
    const mine = new Map(weights.filter((w) => w.date >= from && w.source !== 'health').map((w) => [w.date, w.kg]))
    const items: { date: string; kg: number | null }[] = []
    for (const [date, kg] of mine) if (written[date] !== kg) items.push({ date, kg })
    for (const date of Object.keys(written)) if (date >= from && !mine.has(date)) items.push({ date, kg: null })
    if (items.length) {
      await Native.writeWeights({ items })
      for (const it of items) { if (it.kg == null) delete written[it.date]; else written[it.date] = it.kg }
      LS.set(W_WRITTEN, written)
    }
  })

  if (s.workouts) await part(async () => {
    const done = new Set(LS.raw<string[]>(WO_WRITTEN, []))
    const fresh = workouts.filter((w) => w.status === 'done' && w.startedAt.slice(0, 10) >= isoDaysAgo(14) && !done.has(w.id))
    for (const w of fresh) {
      const start = new Date(w.startedAt)
      const end = new Date(start.getTime() + Math.max(60, w.durationSec ?? 3600) * 1000)
      await Native.saveWorkout({ id: w.id, start: start.getTime(), end: end.getTime(), title: w.name || 'VIS Training' })
      done.add(w.id)
    }
    if (fresh.length) LS.set(WO_WRITTEN, [...done].slice(-300))
  })

  if (s.nutrition) await part(async () => {
    // day totals of the last 7 days; a day whose total changed is rewritten (0 removes it)
    const written = LS.raw<Record<string, string>>(N_WRITTEN, {})
    const totals = new Map<string, { kcal: number; p: number; c: number; f: number }>()
    const since = isoDaysAgo(7)
    for (const e of foodLog) {
      if (e.date < since) continue
      const d = totals.get(e.date) ?? { kcal: 0, p: 0, c: 0, f: 0 }
      totals.set(e.date, { kcal: d.kcal + e.kcal, p: d.p + e.p, c: d.c + e.c, f: d.f + e.f })
    }
    const days: { date: string; kcal: number; p: number; c: number; f: number }[] = []
    for (let i = 0; i <= 7; i++) {
      const date = isoDaysAgo(i)
      const v = totals.get(date) ?? { kcal: 0, p: 0, c: 0, f: 0 }
      const day = { date, kcal: Math.round(v.kcal), p: r1(v.p), c: r1(v.c), f: r1(v.f) }
      const sig = `${day.kcal}/${day.p}/${day.c}/${day.f}`
      if ((written[date] ?? '0/0/0/0') !== sig) { days.push(day); written[date] = sig }
    }
    if (days.length) {
      await Native.writeNutrition({ days })
      for (const k of Object.keys(written)) if (k < isoDaysAgo(30)) delete written[k]
      LS.set(N_WRITTEN, written)
    }
  })

  if (s.activity) await part(async () => {
    const { days } = await Native.readActivity({ days: 42 })
    LS.set(ACT, days)
  })

  if (s.sleep) await part(async () => {
    let nights: SleepNight[] | null = null
    try {
      nights = (await Native.readSleep({ days: 28 })).nights
    } catch (e) {
      // an app build from before sleep existed: ask again after the update
      if ((e as { code?: string })?.code === 'UNIMPLEMENTED') return
    }
    // users connected before sleep existed get the permission sheet once
    if (!LS.raw<boolean>(SLEEP_ASKED, false)) {
      LS.set(SLEEP_ASKED, true)
      await Native.requestAuthorization()
      nights = (await Native.readSleep({ days: 28 })).nights
    }
    if (nights) LS.set(SLEEP, nights)
  })

  LS.set(LAST, new Date().toISOString())
  window.dispatchEvent(new CustomEvent('vis-health'))
}

/** status text for the settings card */
export function healthReason(reason?: string) {
  if (reason === 'install') return t('Health Connect ist nicht installiert – im Play Store laden.', 'Health Connect is not installed – get it from the Play Store.')
  if (reason === 'update') return t('Bitte die App bzw. Health Connect aktualisieren.', 'Please update the app or Health Connect.')
  return t('Auf diesem Gerät nicht verfügbar.', 'Not available on this device.')
}
