import { isRealSet } from './lib'
import { musclesFor } from './muscles'
import type { Exercise, Workout } from './types'

/**
 * Rough muscle recovery: every hard set leaves fatigue on its main muscle (full)
 * and on the helpers (half), which fades out linearly over the group's recovery
 * time – big groups take longer than small ones. Not a medical measure, a guide
 * for "what can I train today".
 */
const HOURS: Record<string, number> = {
  Beine: 72, Rücken: 64, Brust: 56, Schultern: 48, Nacken: 48,
  Bizeps: 44, Trizeps: 44, Unterarme: 36, Waden: 36, Bauch: 32,
}
export const hoursFor = (g: string) => HOURS[g] ?? 48
/** sets (main muscle) that count as fully tired */
export const FULL_LOAD = 10
/** below this share of FULL_LOAD a muscle counts as ready */
export const READY = 0.2

export interface Recovery {
  /** 0 = fresh … 1 = fully tired */
  load: number
  /** hours until ready (0 when ready) */
  readyIn: number
}

/** Every hard set of the last 4 days as fatigue on its muscles (the widget recomputes the fading itself). */
export function recoveryHits(workouts: Workout[], exerciseById: Map<string, Exercise>, now = Date.now()) {
  const hits: { g: string; at: number; w: number }[] = []
  const since = now - 4 * 864e5
  for (const wo of workouts) {
    if (wo.status !== 'done') continue
    const at = new Date(wo.startedAt).getTime() + (wo.durationSec ?? 3600) * 1000
    if (at < since || at > now) continue
    for (const e of wo.exercises) {
      const n = e.sets.filter(isRealSet).length
      if (!n) continue
      const { primary, secondary } = musclesFor(exerciseById.get(e.exerciseId))
      hits.push({ g: primary, at, w: n })
      for (const s of secondary) hits.push({ g: s, at, w: n * 0.5 })
    }
  }
  return hits
}

export function recoveryState(workouts: Workout[], exerciseById: Map<string, Exercise>, now = Date.now()): Map<string, Recovery> {
  const hits = recoveryHits(workouts, exerciseById, now)
  const loadAt = (g: string, t: number) =>
    hits.reduce((sum, h) => (h.g !== g ? sum : sum + h.w * Math.max(0, 1 - (t - h.at) / 36e5 / hoursFor(g))), 0) / FULL_LOAD
  const out = new Map<string, Recovery>()
  for (const g of new Set(hits.map((h) => h.g))) {
    const load = Math.min(1, loadAt(g, now))
    if (load <= 0) continue
    let readyIn = 0
    while (loadAt(g, now + readyIn * 36e5) > READY && readyIn < 96) readyIn++
    out.set(g, { load, readyIn })
  }
  return out
}
