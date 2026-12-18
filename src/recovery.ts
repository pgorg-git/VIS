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
export const restHours = (g: string) => (FAST.has(g) ? 48 : 72)

export interface Recovery {
  /** 0 = rested … 1 = just trained */
  load: number
  /** hours until ready (0 when ready) */
  readyIn: number
}

export function recoveryState(workouts: Workout[], exerciseById: Map<string, Exercise>, now = Date.now()): Map<string, Recovery> {
  // last time each group was really worked
  const last = new Map<string, number>()
  const since = now - 4 * 864e5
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
  const out = new Map<string, Recovery>()
  for (const [g, at] of last) {
    const left = restHours(g) - (now - at) / 36e5
    if (left <= 0) continue
    out.set(g, { load: Math.min(1, left / restHours(g)), readyIn: Math.ceil(left) })
  }
  return out
}
