import { t } from './i18n'
import type { Phase, PhaseType } from './types'

/**
 * How progress / records count in the scores (weekly score "Fortschritt",
 * workout score "Fortschritt"), by the phase at that time:
 *   Bulk          full points when at least 50 % of the working sets are progress or a record
 *   Erhalt / none full points from 35 %
 *   Cut           holding strength is the goal: full points while at most 20 % of the
 *                 sets are worse than last time; from 50 % worse there are none
 */
export const PROGRESS_GOAL: Record<'bulk' | 'maintain', number> = { bulk: 0.5, maintain: 0.35 }
export const CUT_MAX_DOWN = 0.2
const CUT_ZERO_AT = 0.5

const clamp = (v: number) => Math.max(0, Math.min(1, v))

export interface ProgressCounts { ups: number; prs: number; downs: number; sets: number; compared: number }

/** the phase that was running on `date` (YYYY-MM-DD) */
export function phaseAt(phases: Phase[], date: string): PhaseType | null {
  return [...phases].sort((a, b) => a.start.localeCompare(b.start)).reverse().find((p) => p.start <= date)?.type ?? null
}

/** share of the points (0..1) and a short explanation */
export function progressPoints(c: ProgressCounts, phase: PhaseType | null): { frac: number; detail: string; tip: string } {
  const pct = (v: number) => `${Math.round(v * 100)} %`
  if (!c.sets) return { frac: 0, detail: t('keine Sätze', 'no sets'), tip: '' }
  if (phase === 'cut') {
    // nothing to compare with yet (new exercises): nothing lost either
    const down = c.compared ? c.downs / c.compared : 0
    const frac = clamp((CUT_ZERO_AT - down) / (CUT_ZERO_AT - CUT_MAX_DOWN))
    return {
      frac,
      detail: t(`${pct(down)} der Sätze schwächer · Cut`, `${pct(down)} of sets weaker · cut`),
      tip: t(`Im Cut zählt, die Kraft zu halten: volle Punkte, solange höchstens ${pct(CUT_MAX_DOWN)} der Sätze schwächer sind als beim letzten Mal.`,
        `In a cut, holding your strength is what counts: full points while at most ${pct(CUT_MAX_DOWN)} of the sets are weaker than last time.`),
    }
  }
  const goal = phase === 'bulk' ? PROGRESS_GOAL.bulk : PROGRESS_GOAL.maintain
  const share = (c.ups + c.prs) / c.sets
  return {
    frac: clamp(share / goal),
    detail: t(`${pct(share)} der Sätze besser`, `${pct(share)} of sets better`) + (phase === 'bulk' ? ' · Bulk' : ''),
    tip: t(`Volle Punkte, wenn mindestens ${pct(goal)} deiner Arbeitssätze Fortschritt oder Rekord sind${phase === 'bulk' ? ' (Bulk)' : ''}.`,
      `Full points when at least ${pct(goal)} of your working sets are progress or a record${phase === 'bulk' ? ' (bulk)' : ''}.`),
  }
}
