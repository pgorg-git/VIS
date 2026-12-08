/**
 * Rep counting with the phone lying on a machine's weight stack (prototype).
 *
 * The motion sensor reports acceleration including gravity. A slow low-pass gives the
 * direction of gravity; the rest, projected onto it, is the stack's vertical
 * acceleration – whichever way the phone lies. Integrated (with a slow leak so it
 * can't drift) that becomes the stack's vertical speed: every rep is an "up" followed
 * by a "down", fast or slow, and pauses at the top or bottom are simply zero.
 *
 * A rep counts when the stack LANDS: the down movement comes to a stop. The descent
 * stays about equally fast even when the last reps go up slowly (tired), and the
 * landing is a sharp stop, so this is the most reliable moment. The "up" before it
 * only has to clear a small floor – a grinding last rep still counts. The threshold
 * for the down movement adapts to how fast the descents are (a share of the recent
 * ones) with a floor, so wobbles never count. Clanking plates are short, ringing
 * bumps that integrate to almost nothing.
 *
 * Gravity has to be right from the first rep on: a wrong estimate shows up as a
 * steady fake speed that hides the first reps until it has settled. So the sensor
 * already listens during the countdown (phone put down, stack at rest) and at the
 * buzz takes the stillest moment as gravity – even if the first pull starts right
 * at the buzz. Everything after that still moment is then counted, so a rep begun a
 * little before the buzz counts as well.
 *
 * The set ends by itself when the stack has been still for a few seconds after a rep.
 */

export interface DetectorState {
  g: [number, number, number] | null // gravity estimate
  vel: number // vertical speed (leaky integral of the vertical acceleration)
  sv: number // smoothed speed
  rose: boolean // the stack went up since the last rep
  falling: boolean // the stack is on its way down
  fall: number // fastest down speed of the current descent
  reps: number
  lastRepAt: number
  peaks: number[] // recent descent speeds, for the adaptive threshold
  stillSince: number // since when the stack stays still
  lastT: number
  t0: number
  armT: number // counting starts here (s); before: only find gravity
  win: number[][] // last samples before the start, for the stillest window
  pre: number[][] // samples of the last seconds before the start, counted afterwards
  best: { sd: number; g: [number, number, number]; t: number } | null
  anchored: boolean // gravity came from a still window before the start
}

export const DETECT = {
  settle: 1, // s – after the start: settle on gravity, count nothing
  gravityTc: 4, // s – time constant of the gravity estimate after settling
  leak: 2.5, // s – leak of the speed integral
  smoothHz: 3, // cut-off of the smoothing
  floor: 0.07, // m/s – smallest threshold (also all the "up" needs)
  share: 0.35, // down threshold = share × typical descent speed
  landed: 0.12, // descent counts as landed when it slowed below this share of its peak
  minRepGap: 0.8, // s – faster than this is one rep with a wobble
  still: 0.04, // m/s – below this the stack counts as still
  stillShare: 0.4, // … or below this share of the down threshold
  stopAfter: 6, // s still after the last rep → set done (a long pause before the last rep must not end it)
  window: 0.3, // s – window for gravity before the start
  anchorSd: 0.35, // m/s² – a window this calm counts as "phone at rest"
  anchorAge: 2.5, // s – only windows this close to the start
}

/** armT: when counting starts (s, same clock as the samples); before that only gravity is measured */
export function newDetector(armT = -Infinity): DetectorState {
  return { g: null, vel: 0, sv: 0, rose: false, falling: false, fall: 0, reps: 0, lastRepAt: -1e9, peaks: [], stillSince: -1, lastT: -1, t0: -1, armT, win: [], pre: [], best: null, anchored: false }
}

/** before the start: remember the calmest recent window – its mean is gravity */
function beforeStart(d: DetectorState, t: number, ax: number, ay: number, az: number) {
  d.win.push([t, ax, ay, az])
  while (t - d.win[0][0] > DETECT.window) d.win.shift()
  d.pre.push([t, ax, ay, az])
  while (t - d.pre[0][0] > DETECT.anchorAge + 0.5) d.pre.shift()
  if (t - d.win[0][0] < DETECT.window * 0.8) return
  const n = d.win.length
  const m: [number, number, number] = [0, 0, 0]
  for (const w of d.win) { m[0] += w[1] / n; m[1] += w[2] / n; m[2] += w[3] / n }
  let v = 0
  for (const w of d.win) v += ((w[1] - m[0]) ** 2 + (w[2] - m[1]) ** 2 + (w[3] - m[2]) ** 2) / n
  const sd = Math.sqrt(v)
  if (!d.best || sd <= d.best.sd || t - d.best.t > DETECT.anchorAge) d.best = { sd, g: m, t }
}

const median = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y)
  return a.length ? a[Math.floor(a.length / 2)] : 0
}

/**
 * One sensor sample (t in seconds, acceleration including gravity in m/s²).
 * Returns 'rep' when a rep was completed with this sample, 'done' when the set has ended.
 */
export function step(d: DetectorState, t: number, ax: number, ay: number, az: number): 'rep' | 'done' | null {
  if (t < d.armT) { beforeStart(d, t, ax, ay, az); return null }
  if (!d.g && d.best && d.best.sd < DETECT.anchorSd && t - d.best.t < DETECT.anchorAge) {
    // the phone lay still before the start: that's gravity, no settling needed –
    // and whatever happened since that still moment is counted now
    d.g = [...d.best.g]; d.anchored = true
    let hit = false
    for (const [pt, px, py, pz] of d.pre) if (pt > d.best.t && measure(d, pt, px, py, pz) === 'rep') hit = true
    d.pre = []; d.win = []
    const r = measure(d, t, ax, ay, az)
    return r ?? (hit ? 'rep' : null)
  }
  return measure(d, t, ax, ay, az)
}

function measure(d: DetectorState, t: number, ax: number, ay: number, az: number): 'rep' | 'done' | null {
  if (d.t0 < 0) d.t0 = t
  const dt = d.lastT < 0 ? 1 / 60 : Math.min(0.1, Math.max(0.001, t - d.lastT))
  d.lastT = t
  if (!d.g) { d.g = [ax, ay, az]; return null }
  const settling = !d.anchored && t - d.t0 < DETECT.settle
  const kg = dt / ((settling ? 0.15 : DETECT.gravityTc) + dt)
  d.g = [d.g[0] + kg * (ax - d.g[0]), d.g[1] + kg * (ay - d.g[1]), d.g[2] + kg * (az - d.g[2])]
  if (settling) return null
  const gn = Math.hypot(d.g[0], d.g[1], d.g[2]) || 9.81
  const acc = ((ax - d.g[0]) * d.g[0] + (ay - d.g[1]) * d.g[1] + (az - d.g[2]) * d.g[2]) / gn
  d.vel += acc * dt - d.vel * (dt / DETECT.leak)
  const rc = 1 / (2 * Math.PI * DETECT.smoothHz)
  d.sv += (dt / (rc + dt)) * (d.vel - d.sv)
  const v = d.sv

  const T = Math.max(DETECT.floor, DETECT.share * (d.peaks.length ? median(d.peaks) : 0))
  let out: 'rep' | 'done' | null = null
  if (v > DETECT.floor) d.rose = true
  if (!d.falling) {
    // a descent starts – only after the stack went up, otherwise it's a wobble
    if (d.rose && v < -T) { d.falling = true; d.fall = -v }
  } else {
    d.fall = Math.max(d.fall, -v)
    // landed: the descent has (almost) stopped
    if (v > -DETECT.landed * d.fall) {
      d.falling = false
      d.rose = false
      d.peaks = [...d.peaks.slice(-5), d.fall]
      if (t - d.lastRepAt >= DETECT.minRepGap) {
        d.reps += 1
        d.lastRepAt = t
        out = 'rep'
      }
    }
  }

  // end of the set: still for a while after at least one rep
  // "still" relative to how fast the reps were (sensor noise wanders a little)
  if (Math.abs(v) < Math.max(DETECT.still, DETECT.stillShare * T)) {
    if (d.stillSince < 0) d.stillSince = t
    if (d.reps > 0 && t - d.stillSince >= DETECT.stopAfter && t - d.lastRepAt >= DETECT.stopAfter) return 'done'
  } else d.stillSince = -1
  return out
}

// ---------- browser side ----------

export interface Recording { startedAt: string; samples: number[][]; reps: number[]; armAt?: number }

/** iPhone asks for permission (must be called from a tap). */
export async function motionPermission(): Promise<boolean> {
  const DM = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent
  if (!DM) return false
  if (typeof DM.requestPermission === 'function') {
    try { return (await DM.requestPermission()) === 'granted' } catch { return false }
  }
  return true
}

/**
 * Listens to the motion sensor and counts. Returns stop(); `record` keeps the raw
 * samples for tuning ([t, ax, ay, az] in seconds and m/s²). With armAfterMs it
 * listens right away (countdown) but only counts from then on.
 */
export function listen(onRep: (n: number) => void, onDone: () => void, onNoSensor: () => void, record?: Recording, armAfterMs = 0): () => void {
  // event timestamps and performance.now() share the same clock
  const armT = (performance.now() + armAfterMs) / 1000
  const d = newDetector(armAfterMs > 0 ? armT : -Infinity)
  if (record) record.armAt = Math.round(armT * 1000) / 1000
  let got = false
  const on = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    if (!a || a.x == null || a.y == null || a.z == null) return
    got = true
    const t = e.timeStamp / 1000
    if (record) record.samples.push([Math.round(t * 1000) / 1000, Math.round(a.x * 1000) / 1000, Math.round(a.y * 1000) / 1000, Math.round(a.z * 1000) / 1000])
    const r = step(d, t, a.x, a.y, a.z)
    if (r === 'rep') { record?.reps.push(Math.round(t * 1000) / 1000); onRep(d.reps) }
    if (r === 'done') onDone()
  }
  window.addEventListener('devicemotion', on)
  // no sensor at all (desktop browser): say so instead of waiting forever
  const check = setTimeout(() => { if (!got) onNoSensor() }, 2500)
  return () => { clearTimeout(check); window.removeEventListener('devicemotion', on) }
}
