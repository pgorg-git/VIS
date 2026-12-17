/**
 * Hard limits for calorie targets. Whatever proposes a target (the AI phase
 * planner, the weekly check-in, the coach, the tip under Body) or the user types
 * in, VIS never sets a daily target below these:
 *
 *   - a floor of 1500 kcal for men and 1200 kcal for women (1200 without a sex),
 *     the usual lower limit without medical supervision, and
 *   - a deficit of at most 1 % body weight per week below maintenance
 *     (when maintenance is known): ~7700 kcal per kg fat → kg × 0.01 × 7700 / 7.
 */
import type { Settings, WeightEntry } from './types'

export const MAX_LOSS_PCT = 1

export const kcalFloor = (sex?: Settings['sex']): number => (sex === 'm' ? 1500 : 1200)

/** The largest daily deficit that stays within 1 % body weight per week. */
export const maxDeficit = (kg: number): number => Math.round((kg * (MAX_LOSS_PCT / 100) * 7700) / 7)

export interface SafeCtx { sex?: Settings['sex']; kg?: number | null; maintenance?: number | null }

/** The lowest target allowed for this person (rounded up to 50). */
export function minKcal({ sex, kg, maintenance }: SafeCtx): number {
  let lo = kcalFloor(sex)
  if (kg && maintenance && maintenance > 0) lo = Math.max(lo, maintenance - maxDeficit(kg))
  return Math.ceil(lo / 50) * 50
}

/** Raises a target to the limit if it is lower; `clamped` says it was. */
export function safeKcal(kcal: number, ctx: SafeCtx): { kcal: number; clamped: boolean; min: number } {
  const min = minKcal(ctx)
  return kcal < min ? { kcal: min, clamped: true, min } : { kcal, clamped: false, min }
}

/** Context from the store: sex from the settings, the latest weight. */
export const safeCtx = (settings: Settings, weights: WeightEntry[], maintenance?: number | null): SafeCtx =>
  ({ sex: settings.sex, kg: weights[weights.length - 1]?.kg ?? null, maintenance })
