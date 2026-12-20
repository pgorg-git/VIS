import { registerPlugin } from '@capacitor/core'
import { useEffect, useRef } from 'react'
import { sportBonus } from './activities'
import anatomyUrl from './assets/anatomy.webp'
import anatomyFemaleUrl from './assets/anatomy-f.webp'
import { ANATOMY, ANATOMY_H, ANATOMY_W } from './data/anatomy'
import { ANATOMY_F, ANATOMY_F_H, ANATOMY_F_W } from './data/anatomyFemale'
import { getLang } from './i18n'
import { localIso, weekKey } from './lib'
import { muscleLabel } from './muscles'
import { isNativeIOS } from './native'
import { dayTotals, kcalTarget, macroTargets } from './nutrition'
import { FULL_LOAD, hoursFor, READY, recoveryHits } from './recovery'
import type { Store } from './store'
import { WEEKLY_TARGET } from './weekly'

/**
 * Data for the iPhone home-screen widgets (ios/App/RestWidget/HomeWidgets.swift):
 * recovery map, today's nutrition, training week. Written into the App Group through
 * ios/App/App/WidgetDataPlugin.swift a few seconds after changes and when the app goes
 * to the background. iOS app only – the web app has no widgets.
 */
interface WidgetDataPlugin {
  update(o: { data: string; chartImage?: string; chartRegions?: string }): Promise<void>
}
const WidgetData = registerPlugin<WidgetDataPlugin>('WidgetData')

export function widgetPayload(s: Store, now = new Date()) {
  const date = localIso(now).slice(0, 10)
  const female = s.settings.sex === 'f'

  // recovery: the raw fatigue hits, the widget lets them fade hour by hour
  const hits = recoveryHits(s.workouts, s.exerciseById, now.getTime())
  const groups = [...new Set(hits.map((h) => h.g))].map((g) => ({
    g, label: muscleLabel(g), hours: hoursFor(g, s.settings.recoverySpeed),
    hits: hits.filter((h) => h.g === g).map((h) => [h.at, Math.round(h.w * 100) / 100]),
  }))

  // today, like the Nutrition screen (with the sport bonus when that setting is on)
  const eaten = dayTotals(s.foodLog, date)
  const base = kcalTarget(s.phases, date)
  const goal = macroTargets(base == null ? null : base + sportBonus(s.activities, date, s.settings.sportKcal), s.weights)
  const r = (v: number) => Math.round(v)

  // training week (Monday–Sunday) and the run of weeks with at least one workout
  const done = s.workouts.filter((w) => w.status === 'done')
  const thisWeek = weekKey(date)
  const weeks = new Set(done.map((w) => weekKey(w.startedAt)))
  let streak = 0
  for (let k = weeks.has(thisWeek) ? thisWeek : prevWeek(thisWeek); weeks.has(k); k = prevWeek(k)) streak++
  const last = done.reduce<typeof done[number] | null>((a, w) => (!a || w.startedAt > a.startedAt ? w : a), null)

  return {
    v: 1,
    lang: getLang(),
    updatedAt: now.getTime(),
    recovery: { full: FULL_LOAD, ready: READY, groups },
    chart: female ? { w: ANATOMY_F_W, h: ANATOMY_F_H } : { w: ANATOMY_W, h: ANATOMY_H },
    today: { date, kcal: r(eaten.kcal), kcalGoal: goal.kcal, p: r(eaten.p), pGoal: goal.p, c: r(eaten.c), cGoal: goal.c, f: r(eaten.f), fGoal: goal.f },
    week: {
      start: thisWeek,
      done: done.filter((w) => weekKey(w.startedAt) === thisWeek).length,
      goal: WEEKLY_TARGET,
      streak,
      last: last ? { at: new Date(last.startedAt).getTime(), name: last.name } : null,
    },
  }
}

function prevWeek(monday: string) {
  const d = new Date(monday + 'T12:00:00')
  d.setDate(d.getDate() - 7)
  return d.toISOString().slice(0, 10)
}

async function toBase64(url: string) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(bin)
}

let sentChart: string | null = null
let sentData: string | null = null

async function push(s: Store) {
  const data = JSON.stringify(widgetPayload(s))
  const female = s.settings.sex === 'f'
  // the drawing and the traced areas only when the body type changed (or the first time)
  const chartKey = `${female ? 'f' : 'm'}:${__VERSION__}`
  let chart: { chartImage: string; chartRegions: string } | null = null
  if (sentChart !== chartKey) {
    chart = {
      chartImage: await toBase64(female ? anatomyFemaleUrl : anatomyUrl),
      chartRegions: JSON.stringify((female ? ANATOMY_F : ANATOMY).map((x) => ({ g: x.group, d: x.d }))),
    }
  }
  if (!chart && data === sentData) return
  await WidgetData.update({ data, ...(chart ?? {}) })
  sentData = data
  if (chart) sentChart = chartKey
}

/** Keeps the widgets up to date while the iOS app runs (no-op everywhere else). */
export function useWidgetSync(s: Store) {
  const latest = useRef(s)
  latest.current = s
  const native = isNativeIOS()
  useEffect(() => {
    if (!native) return
    const t = setTimeout(() => void push(latest.current).catch(() => {}), 4000)
    return () => clearTimeout(t)
  }, [native, s.workouts, s.foodLog, s.activities, s.phases, s.weights, s.settings])
  useEffect(() => {
    if (!native) return
    const onHide = () => { if (document.visibilityState === 'hidden') void push(latest.current).catch(() => {}) }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [native])
}
