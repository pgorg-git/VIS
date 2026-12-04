import { isRealSet, workoutVolume } from './lib'
import type { WorkoutProgress } from './progress'
import { phaseAt, progressPoints } from './progressScore'
import type { Phase, Workout } from './types'

/**
 * Score 0–99 for a single finished workout, relative to your own history:
 *   Volumen 40      – volume vs. your last 5 workouts with the same name
 *   Fortschritt 40  – share of sets with progress / a record (by phase, see progressScore.ts)
 *   Vollständigkeit 20 – trained vs. planned exercises (skips cost points)
 */
const clamp = (v: number) => Math.max(0, Math.min(1, v))

export interface WorkoutScoreDetail {
  score: number
  vol: number
  baseVol: number
  volPts: number
  ups: number
  prs: number
  gainPts: number
  /** explanation of the progress points (phase rule) */
  gainDetail: string
  gainTip: string
  trained: number
  planned: number
  fullPts: number
}

export function buildWorkoutScores(workouts: Workout[], progress: Map<string, WorkoutProgress>, phases: Phase[] = []) {
  const details = buildWorkoutScoreDetails(workouts, progress, phases)
  return new Map([...details].map(([id, d]) => [id, d.score]))
}

export function buildWorkoutScoreDetails(workouts: Workout[], progress: Map<string, WorkoutProgress>, phases: Phase[] = []) {
  const scores = new Map<string, WorkoutScoreDetail>()
  const volByName = new Map<string, number[]>()
  const recentVol: number[] = []
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)

  for (const w of workouts) {
    if (w.status !== 'done') continue
    const vol = workoutVolume(w)
    const r = progress.get(w.id)
    const planned = w.exercises.length
    const trained = w.exercises.filter((e) => !e.skipped && e.sets.some(isRealSet)).length

    const same = volByName.get(w.name) ?? []
    const baseVol = same.length ? avg(same.slice(-5)) : avg(recentVol.slice(-5))
    // full points only for clearly above-usual sessions, so 99 stays rare
    const volPts = baseVol ? clamp((vol / baseVol - 0.55) / 0.75) * 40 : 30
    const prog = progressPoints(r ?? { ups: 0, prs: 0, downs: 0, sets: 0, compared: 0 }, phaseAt(phases, w.startedAt.slice(0, 10)))
    const gainPts = prog.frac * 40
    const fullPts = planned ? clamp(trained / planned) * 20 : 0

    scores.set(w.id, {
      score: trained ? Math.min(99, Math.round(volPts + gainPts + fullPts)) : 0,
      vol, baseVol, volPts, ups: r?.ups ?? 0, prs: r?.prs ?? 0, gainPts, gainDetail: prog.detail, gainTip: prog.tip, trained, planned, fullPts,
    })

    same.push(vol)
    volByName.set(w.name, same)
    recentVol.push(vol)
  }
  return scores
}
