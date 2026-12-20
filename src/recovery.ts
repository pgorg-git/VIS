import { isRealSet } from './lib'
import { musclesFor } from './muscles'
import type { Exercise, Workout } from './types'

/**
 * Rough muscle recovery: a muscle that was trained properly needs a fixed rest
 * after the workout – 72 h for most groups, 48 h for the ones that recover faster
 * (shoulders, calves, abs, forearms, neck). It counts from the last workout that
 * hit it: 2+ sets as the main muscle, or 4+ sets as a helper (dips for the
 * triceps). Not a medical measure, a guide for "what can I train today".
 */
const FAST = new Set(['Schultern', 'Waden', 'Bauch', 'Unterarme', 'Nacken'])
/** Settings › Erholung: 'fast' ×0.75 (54 / 36 h), 'slow' ×1.33 (96 / 64 h), else standard. */
export type RecoverySpeed = 'fast' | 'normal' | 'slow'
const FACTOR: Record<RecoverySpeed, number> = { fast: 0.75, normal: 1, slow: 4 / 3 }
export const hoursFor = (g: string, speed?: RecoverySpeed) => Math.round((FAST.has(g) ? 48 : 72) * (FACTOR[speed ?? 'normal'] ?? 1))
/**
 * Shape shared with the iOS widget, which fades the hits itself:
 * load(t) = Σ w · max(0, 1 − (t − at) / hours) / FULL_LOAD, ready once load ≤ READY.
 * One hit of weight 1 per group at its last workout makes that exactly "the full
 * rest time after the last workout".
 */
export const FULL_LOAD = 1
export const READY = 0

export interface Recovery {
  /** 0 = rested … 1 = just trained */
  load: number
  /** hours until ready (0 when ready) */
  readyIn: number
}

/** The last real workout per muscle group in the last 5 days, as one hit each. */
export function recoveryHits(workouts: Workout[], exerciseById: Map<string, Exercise>, now = Date.now()) {
  const last = new Map<string, number>()
  const since = now - 5 * 864e5
  for (const wo of workouts) {
    if (wo.status !== 'done') continue
    const at = new Date(wo.startedAt).getTime() + (wo.durationSec ?? 3600) * 1000
    if (at < since || at > now) continue
    const sets = new Map<string, number>()
    for (const e of wo.exercises) {
      const n = e.sets.filter(isRealSet).length
      if (!n) continue
      const { primary, secondary } = musclesFor(exerciseById.get(e.exerciseId))
      sets.set(primary, (sets.get(primary) ?? 0) + n)
      for (const s of secondary) sets.set(s, (sets.get(s) ?? 0) + n * 0.5)
    }
    for (const [g, n] of sets) if (n >= 2) last.set(g, Math.max(last.get(g) ?? 0, at))
  }
  return [...last].map(([g, at]) => ({ g, at, w: 1 }))
}

export function recoveryState(workouts: Workout[], exerciseById: Map<string, Exercise>, speed?: RecoverySpeed, now = Date.now()): Map<string, Recovery> {
  const out = new Map<string, Recovery>()
  for (const h of recoveryHits(workouts, exerciseById, now)) {
    const hours = hoursFor(h.g, speed)
    const left = hours - (now - h.at) / 36e5
    if (left <= 0) continue
    out.set(h.g, { load: Math.min(1, left / hours), readyIn: Math.ceil(left) })
  }
  return out
}
