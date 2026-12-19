import { useMemo, useState } from 'react'
import { Info } from './InfoTitle'
import { dec, t } from '../i18n'
import { fmtInt, shortDate } from '../lib'
import { phaseName, scorePhases, type PhaseScore } from '../phaseScore'
import { useStore } from '../store'
import { avgCalories, calorieSteps } from '../types'
import { scoreLabel } from '../weekly'
import { LineChart } from './charts'
import { ScoreGauge, ScorePill } from './ScoreGauge'
import { Icon, Sheet } from './ui'

export function usePhaseScores() {
  const { phases, workouts, weights, progress } = useStore()
  return useMemo(() => scorePhases(phases, workouts, weights, progress.byId), [phases, workouts, weights, progress])
}

const COLORS = { bulk: '#e3b26b', cut: '#7fb2e5', maintain: '#a1a1a6' } as const
const IDEAL = { bulk: [0.2, 0.5], cut: [-1.0, -0.5], maintain: [-0.15, 0.15] } as const
const rateText = (p: PhaseScore) => (p.rate == null ? null : `${p.rate > 0 ? '+' : ''}${dec(p.rate, 2)} ${t('kg/Woche', 'kg/week')}`)
function verdict(p: PhaseScore) {
  if (p.ratePct == null) return null
  const [lo, hi] = IDEAL[p.phase.type]
  if (p.ratePct < lo) return p.phase.type === 'cut' ? t('zu schnell', 'too fast') : p.phase.type === 'bulk' ? t('zu langsam', 'too slow') : t('sinkt', 'falling')
  if (p.ratePct > hi) return p.phase.type === 'cut' ? t('zu langsam', 'too slow') : p.phase.type === 'bulk' ? t('zu schnell', 'too fast') : t('steigt', 'rising')
  return 'optimal'
}

const fmtWeeks = (w: number) => (w < 1 ? `${Math.round(w * 7)} ${t('Tage', 'days')}` : `${Math.round(w)} ${t('Wochen', 'weeks')}`)
const endLabel = (p: PhaseScore) => {
  const last = new Date(new Date(p.end + 'T12:00:00').getTime() - 864e5).toISOString().slice(0, 10)
  return `${shortDate(p.phase.start)} ${p.phase.start.slice(2, 4)} – ${p.current ? t('heute', 'today') : `${shortDate(last)} ${last.slice(2, 4)}`}`
}

/** "Phasen" section for Statistik: every phase with its score, tap for the breakdown. */
export function PhaseList() {
  const list = usePhaseScores()
  const [open, setOpen] = useState<PhaseScore | null>(null)
  if (!list.length) return null
  const rated = list.filter((p) => p.workouts > 0 && !p.early)
  const avg = rated.length ? Math.round(rated.reduce((n, p) => n + p.score, 0) / rated.length) : null
  // calories as steps over time, phases as colored bands
  const ts = (iso: string) => new Date(iso + 'T12:00:00').getTime()
  const kcal = list.flatMap((p) => {
    const steps = calorieSteps(p.phase)
    return steps.flatMap((st, i) => [
      { x: ts(st.from), y: st.kcal, note: phaseName(p.phase.type) },
      // last step of the running phase reaches "now", so a change made today is already visible
      { x: steps[i + 1] ? ts(steps[i + 1].from) - 864e5 : p.current ? Math.max(Date.now(), ts(st.from) + 864e5 / 2) : ts(p.end) - 864e5, y: st.kcal, note: phaseName(p.phase.type) },
    ])
  })
  const bands = list.map((p) => ({ from: ts(p.phase.start), to: ts(p.end), color: COLORS[p.phase.type] }))
  // what worked last time, per phase type (for the next bulk / cut)
  const lastOf = (['bulk', 'cut', 'maintain'] as const)
    .map((type) => [...list].reverse().find((p) => p.phase.type === type && !p.early && p.rate != null))
    .filter((p): p is PhaseScore => !!p)

  return (
    <>
      <div className="section-title"><h2><Info k="phases">{t('Phasen', 'Phases')}</Info></h2>{avg != null && <span className="faint" style={{ fontSize: 13 }}>{t('Ø Score', 'Avg score')} {avg}</span>}</div>
      <div className="card">
        <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Kalorien-Verlauf', 'Calorie history')}</div>
        <LineChart points={kcal} bands={bands} unit={t('kcal/Tag', 'kcal/day')} yFmt={(v) => fmtInt(v)} height={170} />
        <div className="legend">
          {(['bulk', 'cut', 'maintain'] as const).filter((x) => list.some((p) => p.phase.type === x)).map((x) => (
            <span key={x}><i style={{ background: COLORS[x] }} />{phaseName(x)}</span>
          ))}
        </div>
        {lastOf.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {lastOf.map((p) => (
              <div key={p.phase.id} className="hint">
                <span>{t('Letzter', 'Last')} {phaseName(p.phase.type)}: <b>{calorieSteps(p.phase).length > 1 ? t('Ø ', 'avg ') : ''}{fmtInt(avgCalories(p.phase, p.end))} kcal</b> → {rateText(p)} ({verdict(p)})</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card" style={{ padding: '4px 14px', marginTop: 12 }}>
        {[...list].reverse().map((p) => (
          <button key={p.phase.id} className="list-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(p)}>
            <ScorePill score={p.score} />
            <div className="grow">
              <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={'phase-dot phase-' + p.phase.type} />
                {phaseName(p.phase.type)}
                {p.current && <span className="pill" style={{ fontSize: 11, padding: '1px 7px' }}>{t('läuft', 'running')}</span>}
              </div>
              <div className="faint" style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{endLabel(p)} · {fmtWeeks(p.weeks)}</div>
            </div>
            <div className="hist-meta num">
              <div style={{ whiteSpace: 'nowrap' }}>{stepsShort(p.phase)} kcal</div>
              {p.startKg != null && p.endKg != null && <div>{p.endKg - p.startKg > 0 ? '+' : ''}{dec(p.endKg - p.startKg)} kg</div>}
              {p.strength != null && <div className="faint">1RM {p.strength >= 1 ? '+' : ''}{((p.strength - 1) * 100).toFixed(0)} %</div>}
            </div>
            <span className="chev"><Icon.chevron /></span>
          </button>
        ))}
      </div>
      {open && <PhaseScoreSheet p={open} onClose={() => setOpen(null)} />}
    </>
  )
}

/** Kcal steps for the list row: long chains shrink to first → last. */
function stepsShort(ph: Parameters<typeof calorieSteps>[0]): string {
  const k = calorieSteps(ph).map((x) => fmtInt(x.kcal))
  return k.length > 2 ? `${k[0]} → … → ${k[k.length - 1]}` : k.join(' → ')
}

/** Phase score details on one screen: gauge + key numbers side by side, then the parts (tap one for its tip). */
export function PhaseScoreSheet({ p, onClose }: { p: PhaseScore; onClose: () => void }) {
  const [tip, setTip] = useState<string | null>(null)
  const steps = calorieSteps(p.phase)
  const dKg = p.startKg != null && p.endKg != null ? p.endKg - p.startKg : null
  const sub = p.early ? t('erst kurz dabei – noch vorläufig', 'just started – still provisional') : p.phase.type === 'bulk' ? t('Zunahme & Kraft zählen am meisten', 'gain & strength count most') : p.phase.type === 'cut' ? t('Abnehmen & Kraft halten zählen am meisten', 'losing & keeping strength count most') : t('stabil bleiben & stärker werden', 'stay stable & get stronger')
  return (
    <Sheet onClose={onClose}>
      <h3><span className={'phase-dot phase-' + p.phase.type} style={{ marginRight: 8 }} />{phaseName(p.phase.type)}{t('-Score', ' score')}</h3>
      <p className="faint" style={{ fontSize: 13 }}>
        {t('seit', 'since')} {shortDate(p.phase.start)} · {fmtWeeks(p.weeks)}{p.current ? t(' · läuft', ' · running') : ''} · {p.workouts} Workouts
      </p>
      <div className="pss-top">
        <div className="pss-gauge">
          <ScoreGauge score={p.score} size={128} label={scoreLabel(p.score)} />
        </div>
        <div className="pss-kpis">
          <div><span>{steps.length > 1 ? t('Ø Kalorien', 'Avg calories') : t('Kalorien', 'Calories')}</span><b className="num">{fmtInt(avgCalories(p.phase, p.end))} <small>kcal</small></b></div>
          <div><span>{t('Gewicht', 'Weight')}</span><b className="num">{dKg != null ? `${dKg > 0 ? '+' : ''}${dec(dKg)}` : '–'} <small>kg</small></b></div>
          <div><span>{t('Tempo', 'Pace')}</span><b className="num">{p.rate != null ? `${p.rate > 0 ? '+' : ''}${dec(p.rate, 2)}` : '–'} <small>{t('kg/Wo.', 'kg/wk')}</small></b></div>
        </div>
      </div>
      <div className="pss-caption">
        {sub}
        {p.rate != null && <> · <b>{verdict(p)}</b></>}
        {steps.length > 1 && <div className="num">{t('Kalorien', 'Calories')}: {steps.map((x) => fmtInt(x.kcal)).join(' → ')}</div>}
      </div>
      <div className="pss-parts">
        {p.parts.map((x) => (
          <button key={x.key} className={'pss-part' + (tip === x.key ? ' open' : '')} onClick={() => setTip(tip === x.key ? null : x.key)} aria-expanded={tip === x.key}>
            <div className="pss-part-head">
              <span className="pss-label">{x.label}</span>
              <span className="pss-n num">{x.pts}<small>/{x.max}</small></span>
              <span className="pss-chev" aria-hidden="true"><Icon.chevron /></span>
            </div>
            <div className="track"><div className="fill" style={{ width: `${(x.pts / x.max) * 100}%` }} /></div>
            <div className="pss-detail">{x.detail}</div>
            {tip === x.key && <div className="pss-tip">{x.tip}</div>}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

/** Score pill for the current phase card in Körper. */
export function CurrentPhaseScore({ id }: { id: string }) {
  const list = usePhaseScores()
  const [open, setOpen] = useState(false)
  const p = list.find((x) => x.phase.id === id)
  if (!p || !p.workouts) return null
  return (
    <>
      <span role="button" tabIndex={0} className="score-tap" aria-label={t(`Phasen-Score ${p.score}, Details`, `Phase score ${p.score}, details`)}
        onClick={(e) => { e.stopPropagation(); setOpen(true) }}>
        <ScorePill score={p.score} size={38} />
      </span>
      {open && <span onClick={(e) => e.stopPropagation()}><PhaseScoreSheet p={p} onClose={() => setOpen(false)} /></span>}
    </>
  )
}
