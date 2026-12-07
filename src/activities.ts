import type { Activity, WeightEntry } from './types'

/**
 * Sports you can log in a few seconds (football, pole dance, …) and their burn.
 *
 * The estimate uses MET values (multiples of the resting burn, roughly after the
 * Compendium of Physical Activities): active kcal = (MET × intensity − 1) × kg × hours.
 * The "− 1" leaves out the resting burn, which happens anyway – the same "active
 * energy" Apple Health and Health Connect show, so both can be compared and merged.
 */
export interface Sport { key: string; de: string; en: string; met: number }

export const SPORTS: Sport[] = [
  { key: 'football', de: 'Fußball', en: 'Football', met: 7 },
  { key: 'poledance', de: 'Poledance', en: 'Pole dance', met: 5 },
  { key: 'running', de: 'Laufen / Joggen', en: 'Running / jogging', met: 8.5 },
  { key: 'cycling', de: 'Radfahren', en: 'Cycling', met: 7 },
  { key: 'mtb', de: 'Mountainbike', en: 'Mountain biking', met: 8.5 },
  { key: 'spinning', de: 'Spinning', en: 'Indoor cycling', met: 8.5 },
  { key: 'swimming', de: 'Schwimmen', en: 'Swimming', met: 7 },
  { key: 'dancing', de: 'Tanzen', en: 'Dancing', met: 5 },
  { key: 'zumba', de: 'Zumba / Aerobic', en: 'Zumba / aerobics', met: 6.5 },
  { key: 'yoga', de: 'Yoga', en: 'Yoga', met: 3 },
  { key: 'pilates', de: 'Pilates', en: 'Pilates', met: 3 },
  { key: 'hiit', de: 'HIIT / CrossFit', en: 'HIIT / CrossFit', met: 8 },
  { key: 'tennis', de: 'Tennis', en: 'Tennis', met: 7.3 },
  { key: 'padel', de: 'Padel', en: 'Padel', met: 6 },
  { key: 'squash', de: 'Squash', en: 'Squash', met: 7.3 },
  { key: 'badminton', de: 'Badminton', en: 'Badminton', met: 5.5 },
  { key: 'tabletennis', de: 'Tischtennis', en: 'Table tennis', met: 4 },
  { key: 'basketball', de: 'Basketball', en: 'Basketball', met: 6.5 },
  { key: 'volleyball', de: 'Volleyball', en: 'Volleyball', met: 4 },
  { key: 'handball', de: 'Handball', en: 'Handball', met: 8 },
  { key: 'icehockey', de: 'Eishockey', en: 'Ice hockey', met: 8 },
  { key: 'boxing', de: 'Boxen', en: 'Boxing', met: 7.8 },
  { key: 'martialarts', de: 'Kampfsport', en: 'Martial arts', met: 7.5 },
  { key: 'climbing', de: 'Klettern / Bouldern', en: 'Climbing / bouldering', met: 6.5 },
  { key: 'hiking', de: 'Wandern', en: 'Hiking', met: 6 },
  { key: 'walking', de: 'Spazieren / Gehen', en: 'Walking', met: 3.5 },
  { key: 'rowing', de: 'Rudern', en: 'Rowing', met: 7 },
  { key: 'jumprope', de: 'Seilspringen', en: 'Jump rope', met: 10 },
  { key: 'inline', de: 'Inlineskaten', en: 'Inline skating', met: 7.5 },
  { key: 'skiing', de: 'Skifahren', en: 'Skiing', met: 5.3 },
  { key: 'xcski', de: 'Langlaufen', en: 'Cross-country skiing', met: 9 },
  { key: 'snowboard', de: 'Snowboarden', en: 'Snowboarding', met: 5.3 },
  { key: 'golf', de: 'Golf', en: 'Golf', met: 4.5 },
  { key: 'riding', de: 'Reiten', en: 'Horse riding', met: 5.5 },
  { key: 'stretching', de: 'Dehnen / Mobility', en: 'Stretching / mobility', met: 2.3 },
  { key: 'walkfast', de: 'Zügig gehen', en: 'Brisk walking', met: 4.3 },
  { key: 'nordicwalking', de: 'Nordic Walking', en: 'Nordic walking', met: 4.8 },
  { key: 'walkdog', de: 'Gassi gehen', en: 'Dog walking', met: 3 },
  { key: 'mountainhike', de: 'Bergwandern', en: 'Mountain hiking', met: 7 },
  { key: 'stairs', de: 'Treppensteigen', en: 'Stair climbing', met: 6 },
  { key: 'ebike', de: 'E-Bike fahren', en: 'E-biking', met: 4 },
  { key: 'elliptical', de: 'Crosstrainer', en: 'Elliptical', met: 5 },
  { key: 'stepper', de: 'Stepper', en: 'Stair machine', met: 7 },
  { key: 'circuit', de: 'Zirkeltraining', en: 'Circuit training', met: 6 },
  { key: 'calisthenics', de: 'Calisthenics', en: 'Calisthenics', met: 5 },
  { key: 'fitnessclass', de: 'Fitnesskurs', en: 'Fitness class', met: 5.5 },
  { key: 'aquafit', de: 'Aquafitness', en: 'Aqua fitness', met: 5.3 },
  { key: 'taichi', de: 'Tai Chi / Qigong', en: 'Tai chi / qigong', met: 3 },
  { key: 'ballet', de: 'Ballett', en: 'Ballet', met: 5 },
  { key: 'hiphop', de: 'Hip-Hop / Streetdance', en: 'Hip-hop / street dance', met: 6 },
  { key: 'trampoline', de: 'Trampolin', en: 'Trampoline', met: 5 },
  { key: 'beachvolley', de: 'Beachvolleyball', en: 'Beach volleyball', met: 8 },
  { key: 'rugby', de: 'Rugby', en: 'Rugby', met: 8.3 },
  { key: 'americanfootball', de: 'American Football', en: 'American football', met: 8 },
  { key: 'hockey', de: 'Hockey', en: 'Field hockey', met: 7.8 },
  { key: 'baseball', de: 'Baseball', en: 'Baseball', met: 5 },
  { key: 'frisbee', de: 'Frisbee / Ultimate', en: 'Frisbee / ultimate', met: 5 },
  { key: 'bowling', de: 'Bowling / Kegeln', en: 'Bowling', met: 3 },
  { key: 'fencing', de: 'Fechten', en: 'Fencing', met: 6 },
  { key: 'skateboard', de: 'Skateboarden', en: 'Skateboarding', met: 5 },
  { key: 'parkour', de: 'Parkour', en: 'Parkour', met: 7 },
  { key: 'surfing', de: 'Surfen', en: 'Surfing', met: 4 },
  { key: 'sup', de: 'Stand-Up-Paddling', en: 'Stand-up paddling', met: 6 },
  { key: 'kayak', de: 'Kajak / Kanu', en: 'Kayak / canoe', met: 5 },
  { key: 'sailing', de: 'Segeln', en: 'Sailing', met: 3 },
  { key: 'diving', de: 'Tauchen', en: 'Diving', met: 7 },
  { key: 'iceskating', de: 'Eislaufen', en: 'Ice skating', met: 5.5 },
  { key: 'sledding', de: 'Rodeln', en: 'Sledding', met: 7 },
  { key: 'skitour', de: 'Skitour', en: 'Ski touring', met: 8 },
  { key: 'gardening', de: 'Gartenarbeit', en: 'Gardening', met: 3.8 },
  { key: 'housework', de: 'Hausarbeit / Putzen', en: 'Housework / cleaning', met: 3.3 },
  { key: 'snowshovel', de: 'Schnee schaufeln', en: 'Shoveling snow', met: 5.3 },
  { key: 'moving', de: 'Umzug / schwer tragen', en: 'Moving / heavy carrying', met: 5.8 },
  { key: 'kids', de: 'Mit Kindern spielen', en: 'Playing with kids', met: 4 },
]
/** an own sport (typed in): counted like moderate exercise */
export const CUSTOM_MET = 5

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
