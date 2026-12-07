import { activityKcalByDay } from './activities'
import { kcalTarget } from './nutrition'
import type { HealthDay } from './health'
import type { Activity, FoodEntry, Phase, WeightEntry } from './types'

/**
 * Weekly calorie check-in (paid plans): like an adaptive TDEE. The real
 * expenditure comes from what was eaten and how the smoothed weight moved:
 *   expenditure = average intake − (trend change × 7700 kcal/kg) / days
 * and the new target is that plus / minus what the phase's pace needs.
 *
 * With a health app (steps + active calories): the measured expenditure is the
 * average over the 3 weeks. If the last 7 days were more or less active than
 * that average, the target follows: half of the difference in active calories
 * goes on top (or comes off) – movement trackers overestimate, so not all of it.
 *
 * Logged sport (football, pole dance …) counts the same way: a week with more
 * sport than usual raises the target, a quieter one lowers it. Without a health
 * app the logged sessions are the activity (days without one count as 0). With
 * one, a day gets the higher of: the health app's value, or a normal day's value
 * plus the logged session – so a session the watch recorded isn't counted twice,
 * and one it didn't see still counts.
 */

const DAY = 864e5
const t = (iso: string) => new Date(iso + 'T12:00:00').getTime()
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/**
 * Smoothed weight: an exponential moving average over days (10 % per day), so a
 * salty dinner or a missed weigh-in doesn't move it much. One point per weigh-in.
 */
export function weightTrend(weights: WeightEntry[]): { date: string; kg: number }[] {
  if (!weights.length) return []
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date))
  const out: { date: string; kg: number }[] = []
  let trend = sorted[0].kg
  let last = t(sorted[0].date)
  for (const w of sorted) {
    const days = Math.max(1, Math.round((t(w.date) - last) / DAY))
    // a gap of n days pulls as much as n daily steps would
    const k = 1 - Math.pow(0.9, days)
    trend = out.length ? trend + k * (w.kg - trend) : w.kg
    last = t(w.date)
    out.push({ date: w.date, kg: Math.round(trend * 100) / 100 })
  }
  return out
}

const trendAt = (trend: { date: string; kg: number }[], date: string) => {
  let v: number | null = null
  for (const p of trend) { if (p.date <= date) v = p.kg; else break }
  return v
}

// pace per week as a share of body weight
const PACE: Record<Phase['type'], number> = { bulk: 0.0025, cut: -0.0075, maintain: 0 }

export interface Checkin {
  ok: true
  expenditure: number
  intake: number
  days: number
  trendNow: number
  perWeek: number
  pace: number
  target: number
  current: number | null
  phase: Phase
  /** from the health app; null without one */
  activity: {
    steps: number; activeKcal: number; recentSteps: number; recentKcal: number; adjust: number
    /** where it comes from: the health app, logged sport, or both */
    source: 'health' | 'log' | 'both'
    /** logged sport in the last 7 days */
    sessions: number; sportKcal: number
  } | null
}
export type CheckinResult = Checkin | { ok: false; reason: 'phase' | 'food' | 'weight'; have: number; need: number }

/** The check-in from the last 3 weeks (today not counted, it's still open). */
export function computeCheckin(foodLog: FoodEntry[], weights: WeightEntry[], phases: Phase[], today: string, health: HealthDay[] = [], activities: Activity[] = []): CheckinResult {
  const phase = [...phases].sort((a, b) => a.start.localeCompare(b.start)).reverse().find((p) => p.start <= today)
  if (!phase) return { ok: false, reason: 'phase', have: 0, need: 1 }
  const end = iso(t(today) - DAY)
  const start = iso(t(today) - 21 * DAY)
  // a logged day counts when it looks complete: at least half of that day's target
  const kcal = new Map<string, number>()
  for (const e of foodLog) if (e.date >= start && e.date <= end) kcal.set(e.date, (kcal.get(e.date) ?? 0) + e.kcal)
  const full = [...kcal].filter(([d, k]) => k >= (kcalTarget(phases, d) ?? 1600) * 0.5)
  if (full.length < 10) return { ok: false, reason: 'food', have: full.length, need: 10 }
  const inWin = weights.filter((w) => w.date >= start && w.date <= end)
  const spread = inWin.length ? (t(inWin[inWin.length - 1].date) - t(inWin[0].date)) / DAY : 0
  if (inWin.length < 4 || spread < 10) return { ok: false, reason: 'weight', have: inWin.length, need: 4 }

  const trend = weightTrend(weights)
  const a = trendAt(trend, inWin[0].date)!, b = trendAt(trend, end)!
  const days = Math.max(7, (t(end) - t(inWin[0].date)) / DAY)
  const intake = full.reduce((n, [, k]) => n + k, 0) / full.length
  const expenditure = intake - ((b - a) * 7700) / days
  const pace = PACE[phase.type]
  // activity: window average vs. the last 7 days (needs 10+ days in the window and 5+ recent ones)
  const recentFrom = iso(t(today) - 7 * DAY)
  const logged = activityKcalByDay(activities.filter((a) => a.date >= start && a.date <= end))
  const healthDays = health.filter((h) => h.date >= start && h.date <= end && (h.steps > 0 || h.activeKcal > 0))
  let series: HealthDay[]
  if (healthDays.length) {
    // a normal day without logged sport, from the health app
    const plain = healthDays.filter((h) => !logged.has(h.date)).map((h) => h.activeKcal).sort((x, y) => x - y)
    const base = plain.length ? plain[Math.floor(plain.length / 2)] : 0
    series = healthDays.map((h) => (logged.has(h.date) ? { ...h, activeKcal: Math.max(h.activeKcal, base + logged.get(h.date)!) } : h))
  } else if (logged.size) {
    series = []
    for (let d = start; d <= end; d = iso(t(d) + DAY)) series.push({ date: d, steps: 0, activeKcal: logged.get(d) ?? 0 })
  } else series = []
  const act = (from: string) => series.filter((h) => h.date >= from)
  const win = act(start), recent = act(recentFrom)
  const recentLogged = activities.filter((a) => a.date >= recentFrom && a.date <= end)
  const avg = (xs: HealthDay[], k: 'steps' | 'activeKcal') => xs.reduce((n, h) => n + h[k], 0) / xs.length
  const activity = win.length >= 10 && recent.length >= 5
    ? (() => {
        const steps = avg(win, 'steps'), activeKcal = avg(win, 'activeKcal')
        const recentSteps = avg(recent, 'steps'), recentKcal = avg(recent, 'activeKcal')
        // half of the change, at most ±300 kcal
        const adjust = Math.max(-300, Math.min(300, (recentKcal - activeKcal) * 0.5))
        return {
          steps: Math.round(steps), activeKcal: Math.round(activeKcal), recentSteps: Math.round(recentSteps), recentKcal: Math.round(recentKcal), adjust: Math.round(adjust / 10) * 10,
          source: (healthDays.length ? (logged.size ? 'both' : 'health') : 'log') as 'health' | 'log' | 'both',
          sessions: recentLogged.length, sportKcal: recentLogged.reduce((n, a) => n + a.kcal, 0),
        }
      })()
    : null
  const target = Math.round((expenditure + (activity?.adjust ?? 0) + (b * pace * 7700) / 7) / 50) * 50
  return {
    ok: true, expenditure: Math.round(expenditure / 10) * 10, intake: Math.round(intake), days: full.length,
    trendNow: b, perWeek: ((b - a) / days) * 7, pace, target, current: kcalTarget(phases, today), phase, activity,
  }
}

/** The check-in is due once a week (first time as soon as there is enough data). */
export const checkinDue = (lastAt: string | undefined, today: string) => !lastAt || t(today) - t(lastAt) >= 7 * DAY
