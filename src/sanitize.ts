/**
 * Checks for everything that comes into the app from outside: files (backups,
 * template files someone shared, images), other users' data (friends) and names.
 *
 * React already prints every text as text (never as HTML), so "code in a name"
 * can't run. These checks are about the rest: invisible characters that fake a
 * name, huge or broken files that would freeze or crash the app, JSON tricks
 * (__proto__), images that aren't images, and wrong types that would break screens
 * once saved (and synced to the cloud).
 */
import { t } from './i18n'
import type { Snapshot } from './db'
import type { Exercise, Template } from './types'

// control characters (except tab / newline), zero-width and direction overrides
// (used to fake or hide text, e.g. "Admin‮gnp.exe"), byte order mark
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g

/** A plain one-line text: no invisible characters, single spaces, at most `max` characters. */
export function cleanText(v: unknown, max = 200): string {
  if (v == null) return ''
  return String(v).normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim().slice(0, max)
}

/** Like cleanText but keeps line breaks (notes, feedback). */
export function cleanMultiline(v: unknown, max = 4000): string {
  if (v == null) return ''
  return String(v).normalize('NFC').replace(INVISIBLE, '').replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max)
}

export const num = (v: unknown, min: number, max: number, d: number | null = 0): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/**
 * Reads a JSON file safely: size limit, and keys like "__proto__" are dropped
 * while parsing (they could otherwise change how objects behave in the app).
 */
export async function readJsonFile(file: File, maxMb = 50): Promise<unknown> {
  if (file.size > maxMb * 1024 * 1024) throw new Error(t(`Datei ist zu groß (max. ${maxMb} MB)`, `File is too large (max ${maxMb} MB)`))
  const text = await file.text()
  try {
    return JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v))
  } catch {
    throw new Error(t('Datei ist kein gültiges JSON', 'File is not valid JSON'))
  }
}

/**
 * Deep copy of JSON data with limits: no functions or odd objects, strings without
 * invisible characters and at most 20 000 characters, finite numbers only, at most
 * 16 levels deep. Everything that doesn't fit is dropped.
 */
export function cleanJson(v: unknown, depth = 0): unknown {
  if (depth > 16) return undefined
  if (typeof v === 'string') return v.replace(INVISIBLE, '').slice(0, 20000)
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'boolean' || v === null) return v
  if (Array.isArray(v)) return v.slice(0, 200000).map((x) => cleanJson(x, depth + 1)).filter((x) => x !== undefined)
  if (isObj(v)) {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue
      const c = cleanJson(x, depth + 1)
      if (c !== undefined) out[k.slice(0, 100)] = c
    }
    return out
  }
  return undefined
}

const str = (v: unknown) => typeof v === 'string' && v.length > 0

// ---- exercises and templates (template files are shared between people)

export function cleanExercise(v: unknown): Exercise | null {
  if (!isObj(v) || !str(v.id)) return null
  const name = cleanText(v.name, 80)
  if (!name) return null
  return { id: cleanText(v.id, 80), name, muscle: cleanText(v.muscle, 40) || 'Sonstige' }
}

export function cleanTemplate(v: unknown): Template | null {
  if (!isObj(v) || !str(v.id) || !Array.isArray(v.exercises)) return null
  const exercises = v.exercises.slice(0, 60).filter(isObj).filter((e) => str(e.exerciseId)).map((e) => ({
    exerciseId: cleanText(e.exerciseId, 80),
    sets: num(e.sets, 1, 20, 2) as number,
    ...(str(e.group) ? { group: cleanText(e.group, 40) } : {}),
  }))
  return { id: cleanText(v.id, 80), name: cleanText(v.name, 80) || 'Vorlage', exercises }
}

// ---- full backups

/**
 * A backup file as the app can use it: every list is a list of objects with the
 * fields screens rely on, everything else is dropped. Throws if it isn't a VIS backup.
 */
export function cleanSnapshot(raw: unknown): Partial<Snapshot> {
  const data = cleanJson(raw)
  if (!isObj(data) || data.app !== 'vis' || !Array.isArray(data.workouts)) throw new Error(t('Keine VIS-Sicherung', 'Not a VIS backup'))
  const list = <T,>(k: string, ok: (x: Record<string, unknown>) => boolean): T[] =>
    (Array.isArray(data[k]) ? (data[k] as unknown[]) : []).filter(isObj).filter(ok) as T[]
  const hasArr = (x: Record<string, unknown>, k: string) => Array.isArray(x[k])
  const workouts = list<Snapshot['workouts'][number]>('workouts', (w) => str(w.id) && str(w.startedAt) && hasArr(w, 'exercises'))
  for (const w of workouts) {
    w.name = cleanText(w.name, 80)
    w.exercises = (w.exercises as unknown[]).filter(isObj).filter((e) => str(e.exerciseId) && hasArr(e, 'sets'))
      .map((e) => ({ ...e, sets: (e.sets as unknown[]).filter(isObj) })) as unknown as typeof w.exercises
  }
  return {
    exercises: list<Exercise>('exercises', (x) => str(x.id) && str(x.name)).map((x) => cleanExercise(x)!).filter(Boolean),
    workouts,
    templates: list<Template>('templates', (x) => str(x.id)).map((x) => cleanTemplate(x)).filter((x): x is Template => !!x),
    weights: list('weights', (x) => str(x.date) && typeof x.kg === 'number'),
    phases: list('phases', (x) => str(x.id) && str(x.start) && ['bulk', 'cut', 'maintain'].includes(String(x.type)) && typeof x.calories === 'number'),
    measurements: list('measurements', (x) => str(x.date)),
    foods: list('foods', (x) => str(x.id) && str(x.name) && typeof x.kcal === 'number'),
    recipes: list('recipes', (x) => str(x.id) && str(x.name) && hasArr(x, 'items')),
    foodLog: list('foodLog', (x) => str(x.id) && str(x.date) && typeof x.kcal === 'number' && isObj(x.ref)),
    activities: list('activities', (x) => str(x.id) && str(x.date) && typeof x.minutes === 'number'),
    ...(isObj(data.settings) ? { settings: data.settings as unknown as Snapshot['settings'] } : {}),
  }
}

// ---- images

/**
 * Checks a picked image before it's decoded: a real image type (no SVG, which can
 * carry scripts), at most 30 MB. After decoding, `checkPixels` refuses absurd sizes
 * (an image bomb – small file, gigantic picture – would freeze the phone).
 * Every image is then drawn onto a canvas and saved as a new JPEG, so nothing hidden
 * in the file (location, metadata, appended data) ever leaves the device.
 */
/** A photo must really be one: the declared type AND the first bytes have to say JPEG, PNG,
 *  GIF, WebP or HEIC/AVIF. SVG (can hold script) and anything else is refused. Photos that
 *  pass are redrawn on a canvas afterwards, which drops metadata and anything appended. */
export async function checkImageFile(file: File) {
  const notPhoto = () => new Error(t('Das ist kein Foto', 'That is not a photo'))
  const type = (file.type || '').toLowerCase()
  if ((type && !type.startsWith('image/')) || type.includes('svg')) throw notPhoto()
  if (file.size > 30 * 1024 * 1024) throw new Error(t('Foto ist zu groß (max. 30 MB)', 'Photo is too large (max 30 MB)'))
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0))
  const ok = (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) // JPEG
    || (b[0] === 0x89 && at(1, 'PNG'))
    || at(0, 'GIF8')
    || (at(0, 'RIFF') && at(8, 'WEBP'))
    || at(4, 'ftyp') // HEIC / HEIF / AVIF (iPhone photos)
  if (!ok) throw notPhoto()
}
export function checkPixels(w: number, h: number) {
  if (!w || !h || w > 16000 || h > 16000 || w * h > 60_000_000) throw new Error(t('Foto konnte nicht gelesen werden', 'Could not read the photo'))
}

// ---- other people's data

/** Friend stats come from another user's device: only the expected fields, in range. */
export function cleanFriendStats(v: unknown) {
  if (!isObj(v)) return null
  const n = (x: unknown, max = 1e7) => num(x, 0, max, 0) as number
  const lifts = isObj(v.lifts) ? v.lifts : {}
  return {
    name: cleanText(v.name, 40),
    weekScore: n(v.weekScore, 1e6), weekWorkouts: n(v.weekWorkouts, 100), totalWorkouts: n(v.totalWorkouts),
    streakWeeks: n(v.streakWeeks, 10000), eatStreak: n(v.eatStreak, 100000), rank: cleanText(v.rank, 30),
    stars: n(v.stars, 100000), achievements: n(v.achievements, 10000), volumeWeek: n(v.volumeWeek, 1e9),
    lifts: { bench: n(lifts.bench, 2000) || undefined, squat: n(lifts.squat, 2000) || undefined, deadlift: n(lifts.deadlift, 2000) || undefined },
    lastWorkout: typeof v.lastWorkout === 'string' ? cleanText(v.lastWorkout, 40) : undefined,
    periods: cleanPeriods(v.periods),
  }
}

/** Week / month totals for challenges: only keys like 'w:2026-12-14' / 'm:2026-12' (challenges: with '@start day'), numbers in range. */
function cleanPeriods(v: unknown) {
  if (!isObj(v)) return undefined
  const out: Record<string, { workouts: number; sets: number; volume: number; records: number; progress: number; score: number; weighins?: number; kcaldev?: number }> = {}
  for (const [k, p] of Object.entries(v).slice(0, 60)) {
    if (!/^(w:\d{4}-\d{2}-\d{2}|m:\d{4}-\d{2})(@\d{4}-\d{2}-\d{2})?$/.test(k) || !isObj(p)) continue
    const n = (x: unknown, max: number) => num(x, 0, max, 0) as number
    out[k] = { workouts: n(p.workouts, 1000), sets: n(p.sets, 100000), volume: n(p.volume, 1e9), records: n(p.records, 100000), progress: n(p.progress, 100000), score: n(p.score, 1e6),
      // newer fields: left out when an older app did not send them (shows "–" instead of 0)
      ...(p.weighins != null ? { weighins: n(p.weighins, 31) } : {}), ...(p.kcaldev != null ? { kcaldev: n(p.kcaldev, 20000) } : {}) }
  }
  return out
}
