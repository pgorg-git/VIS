import { getSession, supabase } from './cloud'
import { t } from './i18n'
import { fmtInt, fmtKg, isRealSet, localIso, weekKey } from './lib'
import type { WorkoutProgress } from './progress'
import type { FoodEntry, Phase, WeightEntry, Workout } from './types'
import { weekScore } from './weekly'
import { dayTotals, kcalTarget } from './nutrition'

/**
 * Friend challenges (migration 0025): one friend challenges another for the
 * current week or month in one discipline. Both apps publish their numbers per
 * week and month in friend_stats.periods; the duel is decided from those, so
 * nobody sees anything but the totals.
 */

export type Metric = 'workouts' | 'records' | 'progress' | 'volume' | 'sets' | 'score' | 'weighins' | 'kcalfit'
export type PeriodKind = 'week' | 'month'

export interface PeriodStats {
  workouts: number
  sets: number
  /** kg moved */
  volume: number
  /** sets with a new best weight / estimated 1RM */
  records: number
  /** sets better than the same set last time */
  progress: number
  /** week: week score; month: average week score */
  score: number
  /** days with a weigh-in (missing in older app versions) */
  weighins?: number
  /** older app versions: closeness to the calorie goal in % – no longer read */
  kcalfit?: number
  /** average kcal above or below the goal per finished day with food logged (missing without data) */
  kcaldev?: number
}

export const METRICS: { id: Metric; label: () => string; hint: () => string }[] = [
  { id: 'workouts', label: () => t('Gym-Besuche', 'Gym visits'), hint: () => t('Wer trainiert öfter?', 'Who trains more often?') },
  { id: 'records', label: () => t('Rekorde', 'Records'), hint: () => t('Neue Bestwerte (Gewicht oder 1RM)', 'New bests (weight or 1RM)') },
  { id: 'progress', label: () => t('Fortschritt', 'Progress'), hint: () => t('Sätze besser als beim letzten Mal', 'Sets better than last time') },
  { id: 'score', label: () => t('Score', 'Score'), hint: () => t('Wochenscore (Monat: Schnitt)', 'Week score (month: average)') },
  { id: 'volume', label: () => t('Volumen', 'Volume'), hint: () => t('Bewegte Kilos', 'Kilos moved') },
  { id: 'sets', label: () => t('Sätze', 'Sets'), hint: () => t('Harte Arbeitssätze', 'Hard working sets') },
  { id: 'weighins', label: () => t('Wiegen', 'Weigh-ins'), hint: () => t('Tage mit eingetragenem Gewicht', 'Days with a weigh-in') },
  { id: 'kcalfit', label: () => t('Kalorienziel', 'Calorie goal'), hint: () => t('Kleinste Ø-Abweichung vom kcal-Ziel', 'Smallest average gap to the kcal goal') },
]

/** metrics where the smaller number wins */
export const lowerWins = (m: Metric) => m === 'kcalfit'
/** a metric's number in a period (the calorie goal is published as kcaldev) */
export function metricValue(p: PeriodStats | undefined, m: Metric): number | undefined {
  if (!p) return undefined
  return m === 'kcalfit' ? p.kcaldev : p[m]
}
export const metricLabel = (m: Metric) => METRICS.find((x) => x.id === m)?.label() ?? m
/** short: compact for the duel score (no unit) */
export function fmtMetric(m: Metric, v: number | undefined, short = false) {
  if (v == null) return '–'
  if (m === 'kcalfit') return short ? `±${fmtInt(v)}` : `± ${fmtInt(v)} kcal`
  if (m === 'volume') return v >= 1000 ? `${fmtKg(Math.round(v / 100) / 10)} t` : `${fmtInt(v)} kg`
  return fmtInt(v)
}

// ---------------------------------------------------------------- periods

const pad = (n: number) => String(n).padStart(2, '0')
/** 'w:2026-12-14' (Monday) or 'm:2026-12' */
export const periodKey = (kind: PeriodKind, d = new Date()) =>
  kind === 'week' ? `w:${weekKey(localIso(d).slice(0, 10))}` : `m:${d.getFullYear()}-${pad(d.getMonth() + 1)}`

/**
 * A challenge counts from the day it was accepted to the end of its week / month. Its
 * numbers have their own key: 'w:2026-12-21@2026-12-22' (accepted on the first day: just the period).
 */
export function challengeKey(key: string, startedOn: string | null | undefined) {
  if (!startedOn) return key
  const [from, to] = periodRange(key)
  return startedOn > from && startedOn < to ? `${key}@${startedOn}` : key
}

/** first day and the day after the last, YYYY-MM-DD */
export function periodRange(key: string): [string, string] {
  const at = key.indexOf('@')
  if (at > 0) return [key.slice(at + 1), periodRange(key.slice(0, at))[1]]
  if (key.startsWith('w:')) {
    const s = new Date(key.slice(2) + 'T12:00:00')
    const e = new Date(s.getTime() + 7 * 864e5)
    return [key.slice(2), localIso(e).slice(0, 10)]
  }
  const [y, m] = key.slice(2).split('-').map(Number)
  return [`${y}-${pad(m)}-01`, m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`]
}
export const periodOver = (key: string, now = new Date()) => localIso(now).slice(0, 10) >= periodRange(key)[1]
/** whole days left incl. today (0 when over) */
export function daysLeft(key: string, now = new Date()) {
  const end = new Date(periodRange(key)[1] + 'T00:00:00').getTime()
  return Math.max(0, Math.ceil((end - now.getTime()) / 864e5))
}
export function periodLabel(key: string) {
  const [from, to] = periodRange(key)
  if (key.startsWith('m:') && !key.includes('@')) {
    const d = new Date(from + 'T12:00:00')
    return d.toLocaleDateString(t('de-AT', 'en-GB'), { month: 'long', year: 'numeric' })
  }
  const f = new Date(from + 'T12:00:00'), l = new Date(new Date(to + 'T12:00:00').getTime() - 864e5)
  const o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  if (localIso(l).slice(0, 10) === from) return f.toLocaleDateString(t('de-AT', 'en-GB'), o)
  return `${f.toLocaleDateString(t('de-AT', 'en-GB'), o)} – ${l.toLocaleDateString(t('de-AT', 'en-GB'), o)}`
}

/** last day of a period, e.g. '27. Dez.' */
export const lastDay = (key: string) => new Date(new Date(periodRange(key)[1] + 'T12:00:00').getTime() - 864e5)
  .toLocaleDateString(t('de-AT', 'en-GB'), { day: 'numeric', month: 'short' })

/** the periods friends can see: this and the 3 weeks before, this and the 2 months before */
export function publishedKeys(now = new Date()) {
  const keys: string[] = []
  for (let i = 0; i < 4; i++) keys.push(periodKey('week', new Date(now.getTime() - i * 7 * 864e5)))
  for (let i = 0; i < 3; i++) keys.push(periodKey('month', new Date(now.getFullYear(), now.getMonth() - i, 15)))
  return keys
}

/**
 * How close the eaten kcal were to the goal: 100 % minus the average miss (over or
 * under) of the finished days in the period that have food and a goal. 0 without such days.
 */
/** average kcal above or below the goal (absolute) over finished days with food logged; undefined without such days */
export function kcalDev(foodLog: FoodEntry[], phases: Phase[], from: string, to: string, now = new Date()) {
  const today = localIso(now).slice(0, 10)
  const days = [...new Set(foodLog.map((e) => e.date))].filter((d) => d >= from && d < to && d < today)
  const misses = days.flatMap((d) => {
    const goal = kcalTarget(phases, d)
    return goal ? [Math.abs(dayTotals(foodLog, d).kcal - goal)] : []
  })
  if (!misses.length) return undefined
  return Math.round(misses.reduce((a, b) => a + b, 0) / misses.length)
}

export function periodStats(
  key: string,
  workouts: Workout[],
  progress: Map<string, WorkoutProgress>,
  weights: WeightEntry[],
  phases: Phase[],
  foodLog: FoodEntry[] = [],
  now = new Date(),
): PeriodStats {
  const [from, to] = periodRange(key)
  const inside = (d: string) => d >= from && d < to
  const out: PeriodStats = {
    workouts: 0, sets: 0, volume: 0, records: 0, progress: 0, score: 0,
    weighins: new Set(weights.filter((w) => inside(w.date)).map((w) => w.date)).size,
  }
  const dev = kcalDev(foodLog, phases, from, to, now)
  if (dev != null) out.kcaldev = dev
  for (const w of workouts) {
    const day = w.startedAt.slice(0, 10)
    if (w.status !== 'done' || day < from || day >= to) continue
    out.workouts++
    for (const e of w.exercises) for (const s of e.sets) {
      if (!isRealSet(s) || (s.weight ?? 0) > 500) continue
      out.sets++
      out.volume += (s.weight ?? 0) * (s.reps ?? 0)
    }
    const p = progress.get(w.id)
    if (p) { out.records += p.prs; out.progress += p.ups }
  }
  out.volume = Math.round(out.volume)
  // score: the week score, for a month the average of its weeks (Mondays inside the month, up to now)
  const thisMonday = weekKey(localIso(now).slice(0, 10))
  // started mid-week: the days of that week before the start don't count
  const firstMonday = weekKey(from), partial = key.includes('@')
  const counts = (d: string) => !partial || d < firstMonday || d >= from
  const ws = partial ? workouts.filter((w) => counts(w.startedAt.slice(0, 10))) : workouts
  const kg = partial ? weights.filter((w) => counts(w.date)) : weights
  const weeksAgo = (monday: string) => Math.round((new Date(thisMonday + 'T12:00:00').getTime() - new Date(monday + 'T12:00:00').getTime()) / (7 * 864e5))
  if (key.startsWith('w:')) {
    const ago = weeksAgo(firstMonday)
    if (ago >= 0) out.score = weekScore(ws, progress, kg, phases, ago).score
  } else {
    const scores: number[] = []
    for (let d = new Date((partial ? firstMonday : from) + 'T12:00:00'); localIso(d).slice(0, 10) < to; d = new Date(d.getTime() + 864e5)) {
      if (d.getDay() !== 1) continue
      const ago = weeksAgo(localIso(d).slice(0, 10))
      if (ago >= 0) scores.push(weekScore(ws, progress, kg, phases, ago).score)
    }
    out.score = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0
  }
  return out
}

// ---------------------------------------------------------------- database

export interface Challenge {
  id: number
  creator: string
  opponent: string
  metric: Metric
  period: PeriodKind
  /** once accepted with its start day, see challengeKey */
  periodKey: string
  status: 'pending' | 'active'
  createdAt: string
}

const sb = () => supabase!

export async function myId() { return (await getSession())?.user.id ?? null }

export async function loadChallenges(): Promise<Challenge[]> {
  if (!supabase || !(await getSession())) { setChallengeKeys([]); return [] }
  const { data, error } = await sb().from('friend_challenges')
    .select('id, creator, opponent, metric, period, period_key, status, created_at, started_on')
    .order('created_at', { ascending: false }).limit(60)
  if (error) throw new Error(error.message)
  const list = ((data ?? []) as { id: number; creator: string; opponent: string; metric: Metric; period: PeriodKind; period_key: string; status: Challenge['status']; created_at: string; started_on: string | null }[])
    .map((r) => ({ id: r.id, creator: r.creator, opponent: r.opponent, metric: r.metric, period: r.period, periodKey: challengeKey(r.period_key, r.started_on), status: r.status, createdAt: r.created_at }))
    // an invitation nobody answered in time is gone
    .filter((c) => c.status === 'active' || !periodOver(c.periodKey))
  setChallengeKeys(list.filter((c) => c.status === 'active').map((c) => c.periodKey))
  return list
}

// The periods of the own running challenges: published along with the weeks and months, so
// both sides see numbers that count from the start day.
const KEYS = 'vis.challengeKeys'
let challengeKeys: string[] = (() => { try { const v = JSON.parse(localStorage.getItem(KEYS) ?? '[]'); return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : [] } catch { return [] } })()
const keyListeners = new Set<() => void>()
function setChallengeKeys(keys: string[]) {
  const next = [...new Set(keys)].slice(0, 20)
  if (next.join() === challengeKeys.join()) return
  challengeKeys = next
  try { localStorage.setItem(KEYS, JSON.stringify(next)) } catch { /* ignore */ }
  keyListeners.forEach((f) => f())
}
export const getChallengeKeys = () => challengeKeys
export function onChallengeKeys(f: () => void) { keyListeners.add(f); return () => { keyListeners.delete(f) } }

/** returns 'sent', 'exists' (same duel already open), 'limit' or 'not_friends' */
export async function createChallenge(opponent: string, metric: Metric, period: PeriodKind): Promise<string> {
  const { data, error } = await sb().rpc('challenge_create', { other: opponent, metric_id: metric, period_kind: period, key: periodKey(period).slice(2) })
  if (error) throw new Error(error.message)
  return String(data)
}
export async function respondChallenge(id: number, accept: boolean) {
  const { error } = await sb().rpc('challenge_respond', { challenge_id: id, accept })
  if (error) throw new Error(error.message)
}
export async function cancelChallenge(id: number) {
  const { error } = await sb().rpc('challenge_cancel', { challenge_id: id })
  if (error) throw new Error(error.message)
}

/** who leads: 1 = me, -1 = the other, 0 = tie / no data */
export function leader(mine?: number, theirs?: number, m?: Metric) {
  // smaller wins (calorie goal): whoever has a number at all is ahead of no number
  if (m && lowerWins(m) && (mine == null) !== (theirs == null)) return mine == null ? -1 : 1
  if (mine == null || theirs == null || mine === theirs) return 0
  return (mine > theirs) !== (!!m && lowerWins(m)) ? 1 : -1
}
