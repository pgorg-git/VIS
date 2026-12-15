import { e1rm, isAssisted, isRealSet, workoutVolume } from './lib'
import type { Workout } from './types'

/**
 * Deload hint: when most regularly trained exercises have not beaten their best of
 * the weeks before for three weeks, a lighter week often brings the progress back.
 * Returns null when there is nothing to say (too little data, still progressing, or
 * already training lighter).
 */
export function deloadSignal(workouts: Workout[], now = Date.now()): { stalled: number; total: number } | null {
  const day = 864e5
  const done = workouts.filter((w) => w.status === 'done')
  const recentFrom = now - 21 * day, baseFrom = now - 63 * day
  const recent = done.filter((w) => { const t = new Date(w.startedAt).getTime(); return t >= recentFrom && t <= now })
  if (recent.length < 6) return null

  // already lighter this week (under 60 % of the usual weekly volume): no hint
  const lastWeek = recent.filter((w) => new Date(w.startedAt).getTime() >= now - 7 * day).reduce((s, w) => s + workoutVolume(w), 0)
  const usual = done.filter((w) => { const t = new Date(w.startedAt).getTime(); return t >= baseFrom && t < now - 7 * day }).reduce((s, w) => s + workoutVolume(w), 0) / 8
  if (usual > 0 && lastWeek < usual * 0.6) return null

  const best = (from: number, to: number) => {
    const out = new Map<string, { top: number; sessions: number }>()
    for (const w of done) {
      const t = new Date(w.startedAt).getTime()
      if (t < from || t >= to) continue
      for (const e of w.exercises) {
        if (isAssisted(e.exerciseId)) continue
        let top = 0
        for (const s of e.sets) if (isRealSet(s) && (s.reps ?? 0) <= 12) top = Math.max(top, e1rm(s.weight ?? 0, s.reps ?? 0))
        if (top <= 0) continue
        const o = out.get(e.exerciseId) ?? { top: 0, sessions: 0 }
        out.set(e.exerciseId, { top: Math.max(o.top, top), sessions: o.sessions + 1 })
      }
    }
    return out
  }
  const now3 = best(recentFrom, now + 1)
  const before = best(baseFrom, recentFrom)
  let total = 0, stalled = 0
  for (const [id, r] of now3) {
    const b = before.get(id)
    if (r.sessions < 3 || !b || b.sessions < 2) continue
    total++
    if (r.top <= b.top * 1.005) stalled++
  }
  return total >= 4 && stalled / total >= 0.6 ? { stalled, total } : null
}
