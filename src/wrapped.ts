import { e1rm, isAssisted, isRealSet, weekKey } from './lib'
import type { Activity, Exercise, FoodEntry, WeightEntry, Workout } from './types'

/**
 * The year in review ("Wrapped"): shown on the home screen from 1 December for two
 * weeks, built only from the user's own data of that calendar year.
 */
export const WRAPPED_DAYS = 14

/** The year whose review is due today, or null outside the window. */
export function wrappedYear(now = new Date()): number | null {
  if (now.getMonth() !== 11) return null
  return now.getDate() <= WRAPPED_DAYS ? now.getFullYear() : null
}

export interface Wrapped {
  year: number
  workouts: number
  hours: number
  tonnes: number
  sets: number
  reps: number
  /** distinct training days */
  days: number
  /** busiest month: index 0–11 and workouts */
  topMonth: { month: number; workouts: number } | null
  /** workouts per month, Jan … Dec */
  months: number[]
  /** most sets */
  favorite: { name: string; sets: number } | null
  /** heaviest set of the year */
  heaviest: { name: string; kg: number; reps: number } | null
  /** biggest gain in estimated 1RM (first session of the year → best), exercises with 4+ sessions */
  leap: { name: string; from: number; to: number; pct: number } | null
  /** muscle group with the most sets */
  muscle: { group: string; sets: number } | null
  /** longest run of weeks with at least one workout */
  streak: number
  /** first and last weigh-in of the year */
  weight: { from: number; to: number } | null
  foodDays: number
  /** longest run of days in a row with food logged */
  foodStreak: number
  /** workout scores (0–99) of the year: average, best, and how many reached 90+ */
  scores: { avg: number; best: number; top: number } | null
  activities: number
  activityMinutes: number
  /** weekday with the most workouts (0 = Sunday) */
  weekday: number | null
}

export function buildWrapped(
  year: number,
  workouts: Workout[],
  exercises: Exercise[],
  weights: WeightEntry[],
  foodLog: FoodEntry[],
  activities: Activity[],
  workoutScores?: Map<string, number>,
): Wrapped {
  const y = String(year)
  const done = workouts.filter((w) => w.status === 'done' && w.startedAt.startsWith(y)).sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const months = Array(12).fill(0) as number[]
  const weekdays = Array(7).fill(0) as number[]
  const setsBy = new Map<string, number>()
  const muscleSets = new Map<string, number>()
  const firstBest = new Map<string, number>()
  const yearBest = new Map<string, number>()
  const sessions = new Map<string, number>()
  const days = new Set<string>()
  const weeks = new Set<string>()
  let hours = 0, volume = 0, sets = 0, reps = 0
  let heaviest: Wrapped['heaviest'] = null

  for (const w of done) {
    const d = new Date(w.startedAt)
    months[d.getMonth()]++
    weekdays[d.getDay()]++
    days.add(w.startedAt.slice(0, 10))
    weeks.add(weekKey(w.startedAt))
    hours += (w.durationSec ?? 0) / 3600
    for (const e of w.exercises) {
      const real = e.sets.filter(isRealSet).filter((s) => (s.weight ?? 0) <= 500)
      if (!real.length) continue
      const ex = byId.get(e.exerciseId)
      const name = ex?.name ?? e.exerciseId
      setsBy.set(e.exerciseId, (setsBy.get(e.exerciseId) ?? 0) + real.length)
      if (ex?.muscle) muscleSets.set(ex.muscle, (muscleSets.get(ex.muscle) ?? 0) + real.length)
      sessions.set(e.exerciseId, (sessions.get(e.exerciseId) ?? 0) + 1)
      let top = 0
      for (const s of real) {
        const kg = s.weight ?? 0, r = s.reps ?? 0
        sets++
        reps += r
        volume += kg * r
        if (r <= 12) top = Math.max(top, e1rm(kg, r))
        if (!isAssisted(e.exerciseId) && kg > (heaviest?.kg ?? 0)) heaviest = { name, kg, reps: r }
      }
      if (top > 0 && !isAssisted(e.exerciseId)) {
        if (!firstBest.has(e.exerciseId)) firstBest.set(e.exerciseId, top)
        yearBest.set(e.exerciseId, Math.max(yearBest.get(e.exerciseId) ?? 0, top))
      }
    }
  }

  const fav = [...setsBy].sort((a, b) => b[1] - a[1])[0]
  const mus = [...muscleSets].sort((a, b) => b[1] - a[1])[0]
  let leap: Wrapped['leap'] = null
  for (const [id, from] of firstBest) {
    const to = yearBest.get(id) ?? from
    if ((sessions.get(id) ?? 0) < 4 || from < 10) continue
    const pct = Math.round((to / from - 1) * 100)
    if (pct > 0 && (!leap || pct > leap.pct)) leap = { name: byId.get(id)?.name ?? id, from: Math.round(from), to: Math.round(to), pct }
  }

  let streak = 0, run = 0, prev: number | null = null
  for (const k of [...weeks].sort()) {
    const t = new Date(k + 'T12:00:00').getTime()
    run = prev != null && Math.round((t - prev) / (7 * 864e5)) === 1 ? run + 1 : 1
    streak = Math.max(streak, run)
    prev = t
  }

  // food: the longest run of consecutive logged days
  const foodDates = [...new Set(foodLog.filter((f) => f.date.startsWith(y)).map((f) => f.date))].sort()
  let foodStreak = 0, frun = 0, fprev: number | null = null
  for (const d of foodDates) {
    const t = new Date(d + 'T12:00:00').getTime()
    frun = fprev != null && Math.round((t - fprev) / 864e5) === 1 ? frun + 1 : 1
    foodStreak = Math.max(foodStreak, frun)
    fprev = t
  }
  const sc = done.map((w) => workoutScores?.get(w.id)).filter((x): x is number => typeof x === 'number')
  const scores = sc.length ? { avg: Math.round(sc.reduce((a, b) => a + b, 0) / sc.length), best: Math.max(...sc), top: sc.filter((x) => x >= 90).length } : null

  const wy = weights.filter((w) => w.date.startsWith(y)).sort((a, b) => a.date.localeCompare(b.date))
  const top = months.reduce((best, n, i) => (n > months[best] ? i : best), 0)
  const act = activities.filter((a) => a.date.startsWith(y))
  const wd = weekdays.reduce((best, n, i) => (n > weekdays[best] ? i : best), 0)

  return {
    year,
    workouts: done.length,
    hours: Math.round(hours),
    tonnes: Math.round(volume / 1000),
    sets,
    reps,
    days: days.size,
    topMonth: done.length ? { month: top, workouts: months[top] } : null,
    months,
    favorite: fav ? { name: byId.get(fav[0])?.name ?? fav[0], sets: fav[1] } : null,
    heaviest,
    leap,
    muscle: mus ? { group: mus[0], sets: mus[1] } : null,
    streak,
    weight: wy.length > 1 ? { from: wy[0].kg, to: wy[wy.length - 1].kg } : null,
    foodDays: foodDates.length,
    foodStreak,
    scores,
    activities: act.length,
    activityMinutes: act.reduce((s, a) => s + (a.minutes ?? 0), 0),
    weekday: done.length ? wd : null,
  }
}
