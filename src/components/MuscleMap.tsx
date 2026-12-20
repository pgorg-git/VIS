import { t } from '../i18n'
import { useMemo, useState } from 'react'
import { isRealSet } from '../lib'
import { muscleLabel, musclesFor } from '../muscles'
import { recoveryState } from '../recovery'
import { useStore } from '../store'
import anatomyUrl from '../assets/anatomy.webp'
import anatomyFemaleUrl from '../assets/anatomy-f.webp'
import { ANATOMY, ANATOMY_BOXES, ANATOMY_H, ANATOMY_W } from '../data/anatomy'
import { ANATOMY_F, ANATOMY_F_BOXES, ANATOMY_F_H, ANATOMY_F_W } from '../data/anatomyFemale'

const MAIN = ['Brust', 'Rücken', 'Schultern', 'Beine', 'Bizeps', 'Trizeps', 'Bauch']
const PERIODS = [{ days: 7, get label() { return t('7 Tage', '7 days') }, full: 12 }, { days: 30, get label() { return t('30 Tage', '30 days') }, full: 45 }]

/**
 * Front + back body chart (the owner's own drawing, src/assets/anatomy.webp) with
 * every muscle area traced on top (src/data/anatomy.ts). The drawing is grey with
 * transparent lines; `fill` colours a group (emerald for trained, 'transparent'
 * for the rest) and the areas stop at the lines. Tapping selects a group.
 */
export function MuscleFigures({ fill, sel = null, onSel }: { fill: (group: string) => string; sel?: string | null; onSel?: (g: string | null) => void }) {
  const { W, H, url, regions } = useChart()
  return (
    <div className="mm-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('Muskeln vorne und hinten', 'Muscles front and back')}>
        <image href={url} width={W} height={H} />
        <g>
          {regions.map((r, i) => (
            <path
              key={i} d={r.d} fill={fill(r.group)}
              className={onSel ? 'mm-region' : undefined}
              onClick={onSel ? () => onSel(sel === r.group ? null : r.group) : undefined}
            />
          ))}
        </g>
        {sel && (
          <g pointerEvents="none">
            {regions.filter((r) => r.group === sel).map((r, i) => <path key={i} d={r.d} fill="none" stroke="#22c784" strokeWidth="3" strokeLinejoin="round" />)}
          </g>
        )}
      </svg>
      <div className="mm-caps faint"><span>{t('Vorne', 'Front')}</span><span>{t('Hinten', 'Back')}</span></div>
    </div>
  )
}

/** the chart for the user's body data: the women's one when "Frau" is set (Settings › Körperdaten) */
function useChart() {
  const female = useStore().settings.sex === 'f'
  return female
    ? { W: ANATOMY_F_W, H: ANATOMY_F_H, url: anatomyFemaleUrl, regions: ANATOMY_F, boxes: ANATOMY_F_BOXES }
    : { W: ANATOMY_W, H: ANATOMY_H, url: anatomyUrl, regions: ANATOMY, boxes: ANATOMY_BOXES }
}

/** first x coordinate of a path – enough to tell the front figure from the back one */
const startX = (d: string) => Number(d.slice(1, d.indexOf(' ')))

/**
 * Exercise icon: one figure of the body chart (front or back, whichever shows the
 * main muscle), zoomed into the part that matters, with the primary group in
 * emerald and the secondary ones lighter.
 */
const BACK_FIRST = ['Rücken', 'Trizeps', 'Nacken']
export function MuscleIcon({ primary, secondary = [], name = '', size = 44 }: { primary: string; secondary?: string[]; name?: string; size?: number }) {
  const { W, H, url, regions, boxes } = useChart()
  const n = name.toLowerCase()
  const back = BACK_FIRST.includes(primary) || (primary === 'Beine' && /deadlift|hamstring|leg curl|hip thrust|glute|good morning|nordic|kickback|pull through/.test(n))
  const [x0, y0, x1, y1] = boxes[back ? 1 : 0]
  const fw = x1 - x0, fh = y1 - y0
  // zoom into the part of the body that matters, so the muscle is big enough to read
  const [top, bottom] = primary === 'Beine' || primary === 'Waden' ? [0.44, 1.01] : primary === 'Bauch' ? [0.15, 0.52] : [0.03, 0.5]
  const view = `${x0 - fw * 0.04} ${y0 + fh * top} ${fw * 1.08} ${fh * (bottom - top)}`
  const shown = regions.filter((r) => (r.group === primary || secondary.includes(r.group)) && (startX(r.d) >= x0 - 4 && startX(r.d) <= x1 + 4))
  return (
    <span className="muscle-icon" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox={view} width={size - 6} height={size - 6} preserveAspectRatio="xMidYMid meet">
        <image href={url} width={W} height={H} />
        {shown.map((r, i) => (
          // emerald like the heat map: main muscle full, secondary ones lighter
          <path key={i} d={r.d} fill={r.group === primary ? 'rgb(34,199,132)' : 'rgba(34,199,132,.4)'} />
        ))}
      </svg>
    </span>
  )
}

/**
 * Medal picture for a muscle achievement: the muscle areas of one figure, the
 * group in the medal colour (currentColor) and the rest dim, zoomed onto the
 * group. Drawn into the middle of the medal (40×40 at 12, 12).
 */
const GLYPH_BACK = ['Rücken', 'Trizeps', 'Nacken', 'Waden']
export function MuscleGlyph({ group, locked = false }: { group: string; locked?: boolean }) {
  const { regions, boxes } = useChart()
  const view = useMemo(() => {
    const [x0, , x1] = boxes[GLYPH_BACK.includes(group) ? 1 : 0]
    const mine = regions.filter((r) => startX(r.d) >= x0 - 4 && startX(r.d) <= x1 + 4)
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity
    for (const r of mine) {
      if (r.group !== group) continue
      const n = r.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
      for (let i = 0; i + 1 < n.length; i += 2) {
        a = Math.min(a, n[i]); c = Math.max(c, n[i]); b = Math.min(b, n[i + 1]); d = Math.max(d, n[i + 1])
      }
    }
    // square box around the group with some body around it
    const side = Math.max(c - a, d - b) * 1.25 + 24
    const cx = (a + c) / 2, cy = (b + d) / 2
    return { mine, box: `${cx - side / 2} ${cy - side / 2} ${side} ${side}` }
  }, [regions, boxes, group])
  return (
    <svg x={12} y={12} width={40} height={40} viewBox={view.box} preserveAspectRatio="xMidYMid meet">
      {view.mine.map((r, i) => (
        <path key={i} d={r.d} fill={r.group === group ? 'currentColor' : locked ? '#2a2a2c' : '#3a3a3e'} />
      ))}
    </svg>
  )
}

export function MuscleMap() {
  const { workouts, exerciseById, settings } = useStore()
  const [p, setP] = useState(0)
  const [sel, setSel] = useState<string | null>(null)
  // the last chip switches the chart to recovery: which muscles still need rest
  const rec = p === PERIODS.length
  const period = PERIODS[Math.min(p, PERIODS.length - 1)]
  const recovery = useMemo(() => (rec ? recoveryState(workouts, exerciseById, settings.recoverySpeed) : new Map()), [rec, workouts, exerciseById, settings.recoverySpeed])
  const resting = [...recovery.entries()].filter(([, r]) => r.readyIn > 0).sort((a, b) => b[1].readyIn - a[1].readyIn)

  const sets = useMemo(() => {
    const since = new Date(Date.now() - period.days * 864e5).toISOString().slice(0, 10)
    const m = new Map<string, number>()
    for (const w of workouts) {
      if (w.status !== 'done' || w.startedAt.slice(0, 10) < since) continue
      for (const e of w.exercises) {
        const g = exerciseById.get(e.exerciseId)?.muscle
        if (g) m.set(g, (m.get(g) ?? 0) + e.sets.filter(isRealSet).length)
      }
    }
    return m
  }, [workouts, exerciseById, period.days])

  const fill = (g: string) => {
    if (rec) {
      const r = recovery.get(g)
      if (!r || r.readyIn <= 0) return 'transparent'
      // amber while it is wearing off, red while still very tired
      return r.load < 0.5 ? `rgba(255,176,32,${(0.35 + r.load).toFixed(2)})` : `rgba(255,96,72,${(0.45 + 0.5 * r.load).toFixed(2)})`
    }
    const v = Math.min(1, (sets.get(g) ?? 0) / period.full)
    // trained muscles turn emerald, the more sets the deeper; the rest stays the white drawing
    return v > 0 ? `rgba(34,199,132,${(0.3 + 0.7 * v).toFixed(2)})` : 'transparent'
  }

  const ranked = [...sets.entries()].sort((a, b) => b[1] - a[1])

  // main groups you normally train but haven't for a while (≥ 8 days); secondary
  // muscles count too – dips train the triceps even when filed under chest
  const neglected = useMemo(() => {
    const lastDay = new Map<string, number>()
    for (const w of workouts) {
      if (w.status !== 'done') continue
      const ts = new Date(w.startedAt).getTime()
      for (const e of w.exercises) {
        if (!e.sets.some(isRealSet)) continue
        const { primary, secondary } = musclesFor(exerciseById.get(e.exerciseId))
        for (const g of [primary, ...secondary]) lastDay.set(g, Math.max(lastDay.get(g) ?? 0, ts))
      }
    }
    return MAIN
      .map((g) => ({ g, days: lastDay.has(g) ? Math.floor((Date.now() - lastDay.get(g)!) / 864e5) : null }))
      .filter((x): x is { g: string; days: number } => x.days != null && x.days >= 8 && x.days <= 90)
      .sort((a, b) => b.days - a.days)
      .slice(0, 2)
  }, [workouts, exerciseById])

  return (
    <div className="card mm">
      <div className="chips" style={{ margin: 0, padding: 0 }}>
        {PERIODS.map((x, i) => <button key={x.days} className={'chip' + (i === p ? ' on' : '')} onClick={() => setP(i)}>{x.label}</button>)}
        <button className={'chip' + (rec ? ' on' : '')} onClick={() => setP(PERIODS.length)}>{t('Erholung', 'Recovery')}</button>
      </div>
      <MuscleFigures fill={fill} sel={sel} onSel={setSel} />
      <div className="mm-info">
        {rec ? (
          sel ? (
            <span><b>{muscleLabel(sel)}</b> · {(recovery.get(sel)?.readyIn ?? 0) > 0 ? t(`noch ca. ${recovery.get(sel)!.readyIn} h Pause`, `about ${recovery.get(sel)!.readyIn} h more rest`) : t('bereit', 'ready')}</span>
          ) : resting.length ? (
            <span className="muted">{t('Braucht noch Pause', 'Still needs rest')}: {resting.slice(0, 3).map(([g, r], i) => <span key={g}>{i ? ' · ' : ''}<b>{muscleLabel(g)}</b> ~{r.readyIn} h</span>)}</span>
          ) : (
            <span className="faint">{t('Alles erholt – freie Wahl', 'All recovered – train anything')}</span>
          )
        ) : sel ? (
          <span><b>{muscleLabel(sel)}</b> · {sets.get(sel) ?? 0} {t('Sätze', 'sets')}</span>
        ) : ranked.length ? (
          <span className="muted">{t('Am meisten', 'Most')}: <b>{muscleLabel(ranked[0][0])}</b> ({ranked[0][1]} {t('Sätze', 'sets')})</span>
        ) : (
          <span className="faint">{t('Keine Sätze in diesem Zeitraum', 'No sets in this period')}</span>
        )}
      </div>
      {!rec && neglected.length > 0 && (
        <div className="hint" style={{ justifyContent: 'center' }}>
          <span>{neglected.map((x, i) => <span key={x.g}>{i ? ' · ' : ''}<b>{muscleLabel(x.g)}</b> {t(`seit ${x.days} Tagen`, `for ${x.days} days`)}</span>)} {t('nicht trainiert', 'not trained')}</span>
        </div>
      )}
      {rec
        ? <div className="mm-legend"><span>{t('erholt', 'recovered')}</span><div className="mm-scale rec" /><span>{t('braucht Pause', 'needs rest')}</span></div>
        : <div className="mm-legend"><span>0</span><div className="mm-scale" /><span>{period.full}+ {t('Sätze', 'sets')}</span></div>}
    </div>
  )
}

