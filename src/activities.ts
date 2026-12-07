import type { Activity, WeightEntry } from './types'

/**
 * Sports you can log in a few seconds (football, pole dance, …) and their burn.
 *
 * The estimate uses MET values (multiples of the resting burn, roughly after the
 * Compendium of Physical Activities): active kcal = (MET × intensity − 1) × kg × hours.
 * The "− 1" leaves out the resting burn, which happens anyway – the same "active
 * energy" Apple Health and Health Connect show, so both can be compared and merged.
 */
export interface Sport { key: string; de: string; en: string; met: number; icon: string }

export const SPORTS: Sport[] = [
  { key: 'football', de: 'Fußball', en: 'Football', met: 7, icon: '⚽' },
  { key: 'poledance', de: 'Poledance', en: 'Pole dance', met: 5, icon: '💃' },
  { key: 'running', de: 'Laufen', en: 'Running', met: 8.5, icon: '🏃' },
  { key: 'cycling', de: 'Radfahren', en: 'Cycling', met: 7, icon: '🚴' },
  { key: 'mtb', de: 'Mountainbike', en: 'Mountain biking', met: 8.5, icon: '🚵' },
  { key: 'spinning', de: 'Spinning', en: 'Indoor cycling', met: 8.5, icon: '🚴' },
  { key: 'swimming', de: 'Schwimmen', en: 'Swimming', met: 7, icon: '🏊' },
  { key: 'dancing', de: 'Tanzen', en: 'Dancing', met: 5, icon: '💃' },
  { key: 'zumba', de: 'Zumba / Aerobic', en: 'Zumba / aerobics', met: 6.5, icon: '🎶' },
  { key: 'yoga', de: 'Yoga', en: 'Yoga', met: 3, icon: '🧘' },
  { key: 'pilates', de: 'Pilates', en: 'Pilates', met: 3, icon: '🧘' },
  { key: 'hiit', de: 'HIIT / CrossFit', en: 'HIIT / CrossFit', met: 8, icon: '🔥' },
  { key: 'tennis', de: 'Tennis', en: 'Tennis', met: 7.3, icon: '🎾' },
  { key: 'padel', de: 'Padel', en: 'Padel', met: 6, icon: '🎾' },
  { key: 'squash', de: 'Squash', en: 'Squash', met: 7.3, icon: '🎾' },
  { key: 'badminton', de: 'Badminton', en: 'Badminton', met: 5.5, icon: '🏸' },
  { key: 'tabletennis', de: 'Tischtennis', en: 'Table tennis', met: 4, icon: '🏓' },
  { key: 'basketball', de: 'Basketball', en: 'Basketball', met: 6.5, icon: '🏀' },
  { key: 'volleyball', de: 'Volleyball', en: 'Volleyball', met: 4, icon: '🏐' },
  { key: 'handball', de: 'Handball', en: 'Handball', met: 8, icon: '🤾' },
  { key: 'icehockey', de: 'Eishockey', en: 'Ice hockey', met: 8, icon: '🏒' },
  { key: 'boxing', de: 'Boxen', en: 'Boxing', met: 7.8, icon: '🥊' },
  { key: 'martialarts', de: 'Kampfsport', en: 'Martial arts', met: 7.5, icon: '🥋' },
  { key: 'climbing', de: 'Klettern / Bouldern', en: 'Climbing / bouldering', met: 6.5, icon: '🧗' },
  { key: 'hiking', de: 'Wandern', en: 'Hiking', met: 6, icon: '🥾' },
  { key: 'walking', de: 'Spazieren', en: 'Walking', met: 3.5, icon: '🚶' },
  { key: 'rowing', de: 'Rudern', en: 'Rowing', met: 7, icon: '🚣' },
  { key: 'jumprope', de: 'Seilspringen', en: 'Jump rope', met: 10, icon: '🪢' },
  { key: 'inline', de: 'Inlineskaten', en: 'Inline skating', met: 7.5, icon: '🛼' },
  { key: 'skiing', de: 'Skifahren', en: 'Skiing', met: 5.3, icon: '⛷️' },
  { key: 'xcski', de: 'Langlaufen', en: 'Cross-country skiing', met: 9, icon: '⛷️' },
  { key: 'snowboard', de: 'Snowboarden', en: 'Snowboarding', met: 5.3, icon: '🏂' },
  { key: 'golf', de: 'Golf', en: 'Golf', met: 4.5, icon: '⛳' },
  { key: 'riding', de: 'Reiten', en: 'Horse riding', met: 5.5, icon: '🏇' },
  { key: 'stretching', de: 'Dehnen / Mobility', en: 'Stretching / mobility', met: 2.3, icon: '🤸' },
]
/** an own sport (typed in): counted like moderate exercise */
export const CUSTOM_MET = 5
export const CUSTOM_ICON = '🏅'

export const sportByKey = new Map(SPORTS.map((s) => [s.key, s]))
export const INTENSITY = { 1: 0.75, 2: 1, 3: 1.25 } as const

/** body weight for the estimate: the latest weigh-in, else 75 kg */
export const bodyKg = (weights: WeightEntry[]) => weights[weights.length - 1]?.kg ?? 75

/** active kcal of a session (rounded to 5) */
export function estimateKcal(sport: string, minutes: number, intensity: 1 | 2 | 3, kg: number): number {
  const met = sportByKey.get(sport)?.met ?? CUSTOM_MET
  const active = Math.max(0, met * INTENSITY[intensity] - 1) * kg * (minutes / 60)
  return Math.round(active / 5) * 5
}

export const sportIcon = (a: Pick<Activity, 'sport'>) => sportByKey.get(a.sport)?.icon ?? CUSTOM_ICON

/** logged sport kcal per day */
export function activityKcalByDay(activities: Activity[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const a of activities) m.set(a.date, (m.get(a.date) ?? 0) + a.kcal)
  return m
}

/** what goes on top of a day's calorie target when Settings › "Sport-kcal" is on: half (estimates run high) */
export const SPORT_SHARE = 0.5
export function sportBonus(activities: Activity[], date: string, on: boolean | undefined): number {
  if (!on) return 0
  const k = activities.filter((a) => a.date === date).reduce((n, a) => n + a.kcal, 0)
  return Math.round((k * SPORT_SHARE) / 10) * 10
}
