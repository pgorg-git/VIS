import { weightTrend } from './checkin'
import type { Measurement, Phase, WeightEntry, Workout } from './types'

/**
 * Body fat (KFA) and muscle mass (KMA) – where they are now and where they are heading.
 *
 * Starting point is the last body-fat measurement (scale / body scanner). From there
 * the smoothed weight is followed: each kilo gained or lost is split into fat and lean
 * mass with Forbes' rule (lean share = 10.4 / (10.4 + fat kg) – the leaner, the more of a
 * change is lean mass). Strength training shifts that: in a cut it protects muscle, in a
 * surplus more of the gain becomes muscle. Muscle mass moves with lean mass in the same
 * ratio as at the measurement (scanners count only part of the lean mass as muscle).
 *
 * The pace comes from the weight trend of the last 4 weeks (that already contains what
 * was eaten); without enough weigh-ins from the current phase's goal pace. With two
 * or more measurements far enough apart, their own trend is shown next to it.
 */
export interface BodyCompForecast {
  /** last measurement used as the base */
  base: { date: string; fat: number; muscle: number | null; kg: number }
  /** estimated today (from the weight since then) */
  now: { fat: number; muscle: number | null; kg: number }
  /** in 4 and 12 weeks at the current pace */
  ahead: { weeks: number; fat: number; muscle: number | null; kg: number }[]
  kgPerWeek: number
  basis: 'trend' | 'phase'
  trainingPerWeek: number
  /** for charts: the estimate from the measurement to today (along the weight trend), then week by week for 12 weeks */
  path: { since: PathPt[]; ahead: PathPt[] }
  /** trend of the measurements themselves, per 4 weeks; null with fewer than 2 far enough apart */
  measured: { fatPer4w: number; musclePer4w: number | null; weeks: number } | null
}

export interface PathPt { date: string; fat: number; muscle: number | null; kg: number }

const DAY = 864e5
const t = (iso: string) => new Date(iso + 'T12:00:00').getTime()
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const r1 = (x: number) => Math.round(x * 10) / 10
const r2 = (x: number) => Math.round(x * 100) / 100
const round1 = <T extends { fat: number; muscle: number | null; kg: number }>(p: T): T => ({ ...p, fat: r1(p.fat), muscle: p.muscle != null ? r1(p.muscle) : null, kg: r1(p.kg) })

function slope(pts: { x: number; y: number }[]) {
  const n = pts.length
  const mx = pts.reduce((a, p) => a + p.x, 0) / n
  const my = pts.reduce((a, p) => a + p.y, 0) / n
  const num = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0)
  const den = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0)
  return den ? num / den : 0
}

// goal pace per week as a share of body weight (as in the check-in)
const PACE: Record<Phase['type'], number> = { bulk: 0.0025, cut: -0.0075, maintain: 0 }

/** share of a weight change that is lean mass */
function leanShare(fatKg: number, gaining: boolean, training: number) {
  const forbes = 10.4 / (10.4 + Math.max(1, fatKg))
  if (training < 2) return forbes
  // lifting: losing, less of it is muscle; gaining, more of it is
  return gaining ? Math.min(0.75, Math.max(forbes, 0.45)) : forbes * 0.6
}

/** moves weight / fat / lean by dKg in weekly steps */
function step(kg: number, fatKg: number, dKg: number, training: number) {
  const n = Math.max(1, Math.ceil(Math.abs(dKg) / 0.25))
  const d = dKg / n
  for (let i = 0; i < n; i++) {
    const lean = d * leanShare(fatKg, d > 0, training)
    fatKg = Math.max(0.5, fatKg + d - lean)
    kg += d
  }
  return { kg, fatKg }
}

export function bodyCompForecast(input: {
  measurements: Measurement[]; weights: WeightEntry[]; phases: Phase[]; workouts: Workout[]; today: string
}): BodyCompForecast | null {
  const { measurements, weights, phases, workouts, today } = input
  const withFat = measurements.filter((m) => m.bodyFat != null).sort((a, b) => a.date.localeCompare(b.date))
  const last = withFat[withFat.length - 1]
  const trend = weightTrend(weights)
  if (!last || !trend.length) return null

  const at = (date: string) => {
    let v: number | null = null
    for (const p of trend) { if (p.date <= date) v = p.kg; else break }
    return v ?? trend[0].kg
  }
  const baseKg = at(last.date)
  const fatPct = last.bodyFat!
  const lean0 = baseKg * (1 - fatPct / 100)
  // the muscle value from the same day, else the latest one before it
  const muscle0 = last.muscle ?? [...measurements].filter((m) => m.muscle != null && m.date <= last.date).pop()?.muscle ?? null
  const muscleRatio = muscle0 != null && lean0 > 0 ? muscle0 / lean0 : null

  const since28 = iso(t(today) - 28 * DAY)
  const trainingPerWeek = r1(workouts.filter((w) => w.status === 'done' && w.startedAt.slice(0, 10) >= since28).length / 4)

  const state = (kg: number, fatKg: number) => {
    const lean = kg - fatKg
    // two decimals: the chart path stays smooth; the numbers shown are rounded to one below
    return { kg: r2(kg), fat: r2((fatKg / kg) * 100), muscle: muscleRatio != null ? r2(lean * muscleRatio) : null }
  }

  // base → today along the weight trend (one point per weigh-in)
  const nowKg = trend[trend.length - 1].kg
  const since: PathPt[] = [{ date: last.date, ...state(baseKg, baseKg * fatPct / 100) }]
  let cur = { kg: baseKg, fatKg: baseKg * fatPct / 100 }
  for (const p of trend) {
    if (p.date <= last.date) continue
    cur = step(cur.kg, cur.fatKg, p.kg - cur.kg, trainingPerWeek)
    since.push({ date: p.date, ...state(cur.kg, cur.fatKg) })
  }
  if (Math.abs(cur.kg - nowKg) > 0.001) cur = step(cur.kg, cur.fatKg, nowKg - cur.kg, trainingPerWeek)

  // pace: the weigh-ins of the last 4 weeks – but only since the current phase began,
  // so right after switching (bulk → cut) the old phase's direction isn't carried on.
  // Not enough of them yet: the new phase's goal pace.
  const phase = [...phases].sort((a, b) => a.start.localeCompare(b.start)).pop()
  const paceFrom = phase && phase.start > since28 ? phase.start : since28
  const recent = weights.filter((w) => w.date >= paceFrom && w.date <= today).sort((a, b) => a.date.localeCompare(b.date))
  let kgPerWeek: number
  let basis: BodyCompForecast['basis']
  if (recent.length >= 4 && t(recent[recent.length - 1].date) - t(recent[0].date) >= 10 * DAY) {
    kgPerWeek = slope(recent.map((p) => ({ x: t(p.date) / DAY, y: p.kg }))) * 7
    basis = 'trend'
  } else {
    kgPerWeek = phase ? PACE[phase.type] * nowKg : 0
    basis = 'phase'
  }
  // a few noisy weigh-ins must not project a crash diet
  kgPerWeek = Math.max(-1.2, Math.min(0.8, kgPerWeek))

  const weekly: PathPt[] = [{ date: today, ...state(cur.kg, cur.fatKg) }]
  let w = cur
  for (let i = 1; i <= 12; i++) {
    w = step(w.kg, w.fatKg, kgPerWeek, trainingPerWeek)
    weekly.push({ date: iso(t(today) + i * 7 * DAY), ...state(w.kg, w.fatKg) })
  }
  const ahead = [4, 12].map((weeks) => round1({ weeks, fat: weekly[weeks].fat, muscle: weekly[weeks].muscle, kg: weekly[weeks].kg }))

  // the measurements' own trend (needs 3+ weeks between first and last of the last 3 months)
  let measured: BodyCompForecast['measured'] = null
  const from = iso(t(last.date) - 90 * DAY)
  const win = withFat.filter((m) => m.date >= from)
  if (win.length >= 2 && t(win[win.length - 1].date) - t(win[0].date) >= 21 * DAY) {
    const fatPer4w = slope(win.map((m) => ({ x: t(m.date) / DAY, y: m.bodyFat! }))) * 28
    const mus = measurements.filter((m) => m.muscle != null && m.date >= from)
    const musclePer4w = mus.length >= 2 && t(mus[mus.length - 1].date) - t(mus[0].date) >= 21 * DAY
      ? slope(mus.map((m) => ({ x: t(m.date) / DAY, y: m.muscle! }))) * 28 : null
    measured = { fatPer4w: r1(fatPer4w), musclePer4w: musclePer4w != null ? r1(musclePer4w) : null, weeks: Math.round((t(win[win.length - 1].date) - t(win[0].date)) / DAY / 7) }
  }

  return {
    base: { date: last.date, fat: fatPct, muscle: muscle0, kg: r1(baseKg) },
    now: round1(state(cur.kg, cur.fatKg)),
    ahead,
    kgPerWeek: Math.round(kgPerWeek * 100) / 100,
    basis,
    trainingPerWeek,
    path: { since, ahead: weekly },
    measured,
  }
}
