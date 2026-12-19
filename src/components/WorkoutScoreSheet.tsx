import { useState } from 'react'
import { t } from '../i18n'
import { fmtInt } from '../lib'
import { useStore } from '../store'
import { scoreLabel } from '../weekly'
import { ScoreGauge, ScorePill } from './ScoreGauge'
import { Icon, Sheet } from './ui'

const pct = (v: number) => `${Math.round(v * 100)} %`

/** Workout score pill that opens the breakdown when tapped. Safe inside a row button. */
export function WorkoutScoreButton({ id, size = 34 }: { id: string; size?: number }) {
  const { workoutScores } = useStore()
  const [open, setOpen] = useState(false)
  const score = workoutScores.get(id)
  if (score == null) return null
  return (
    <>
      <span
        role="button"
        tabIndex={0}
        className="score-tap"
        aria-label={t(`Workout-Score ${score}, Details`, `Workout score ${score}, details`)}
        onClick={(e) => { e.stopPropagation(); setOpen(true) }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setOpen(true) } }}
      >
        <ScorePill score={score} size={size} />
      </span>
      {/* React events bubble out of portals: keep taps in the sheet away from the row behind it */}
      {open && <span onClick={(e) => e.stopPropagation()}><WorkoutScoreSheet id={id} onClose={() => setOpen(false)} /></span>}
    </>
  )
}

export function WorkoutScoreSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { workoutScoreDetails, workouts } = useStore()
  const [tip, setTip] = useState<string | null>(null)
  const d = workoutScoreDetails.get(id)
  const w = workouts.find((x) => x.id === id)
  if (!d || !w) return null

  const volRatio = d.baseVol ? d.vol / d.baseVol : 0
  const volTarget = d.baseVol * 1.3

  const parts = [
    {
      label: t('Volumen', 'Volume'), pts: d.volPts, max: 40,
      detail: d.baseVol ? t(`${fmtInt(d.vol)} kg · ${pct(volRatio)} deines Schnitts`, `${fmtInt(d.vol)} kg · ${pct(volRatio)} of your average`) : t(`${fmtInt(d.vol)} kg · noch kein Vergleich`, `${fmtInt(d.vol)} kg · no comparison yet`),
      tip: d.baseVol
        ? d.volPts >= 39.5
          ? t('Volle Punkte – deutlich mehr bewegt als sonst.', 'Full points – moved clearly more than usual.')
          : t(`Verglichen mit deinen letzten 5 „${w.name}“-Workouts (Ø ${fmtInt(d.baseVol)} kg). Volle Punkte ab ca. ${fmtInt(volTarget)} kg – mehr Gewicht, mehr Wdh oder ein Extra-Satz.`, `Compared with your last 5 “${w.name}” workouts (avg ${fmtInt(d.baseVol)} kg). Full points from about ${fmtInt(volTarget)} kg – more weight, more reps or an extra set.`)
        : t('Sobald es Vergleichs-Workouts gibt, zählt dein Volumen gegen deinen Schnitt.', 'Once there are workouts to compare, your volume counts against your average.'),
    },
    {
      label: t('Fortschritt', 'Progress'), pts: d.gainPts, max: 40,
      detail: t(`${d.prs} ${d.prs === 1 ? 'Rekord' : 'Rekorde'} · ${d.ups} ${d.ups === 1 ? 'Fortschritt' : 'Fortschritte'} · `, `${d.prs} ${d.prs === 1 ? 'record' : 'records'} · ${d.ups} progress · `) + d.gainDetail,
      tip: d.gainPts >= 39.5 ? t('Volle Punkte.', 'Full points.') + ' ' + d.gainTip : d.gainTip,
    },
    {
      label: t('Vollständigkeit', 'Completeness'), pts: d.fullPts, max: 20,
      detail: t(`${d.trained} von ${d.planned} Übungen trainiert`, `${d.trained} of ${d.planned} exercises trained`),
      tip: d.fullPts >= 19.5 ? t('Alles durchgezogen.', 'Saw it all through.') : t('Jede ausgelassene Übung kostet Punkte – lieber leichter trainieren als auslassen.', 'Every skipped exercise costs points – better train lighter than skip.'),
    },
  ]

  return (
    <Sheet onClose={onClose}>
      <h3>{t('Workout-Score', 'Workout score')}</h3>
      <p className="faint" style={{ fontSize: 13 }}>{w.name} · {t('im Vergleich zu deinem eigenen Verlauf', 'compared with your own history')}</p>
      <div className="pss-top">
        <div className="pss-gauge"><ScoreGauge score={d.score} size={128} label={scoreLabel(d.score)} /></div>
        <div className="pss-kpis">
          <div><span>{t('Volumen', 'Volume')}</span><b className="num">{fmtInt(d.vol)} <small>kg</small></b></div>
          <div><span>{t('Rekorde', 'Records')}</span><b className="num">{d.prs}</b></div>
          <div><span>{t('Fortschritte', 'Progress')}</span><b className="num">{d.ups}</b></div>
        </div>
      </div>
      <div className="pss-caption">{t('max. 99 – 99 ist selten', 'max. 99 – 99 is rare')}</div>
      <div className="pss-parts">
        {parts.map((p) => (
          <button key={p.label} className={'pss-part' + (tip === p.label ? ' open' : '')} onClick={() => setTip(tip === p.label ? null : p.label)} aria-expanded={tip === p.label}>
            <div className="pss-part-head">
              <span className="pss-label">{p.label}</span>
              <span className="pss-n num">{Math.round(p.pts)}<small>/{p.max}</small></span>
              <span className="pss-chev" aria-hidden="true"><Icon.chevron /></span>
            </div>
            <div className="track"><div className="fill" style={{ width: `${(p.pts / p.max) * 100}%` }} /></div>
            <div className="pss-detail">{p.detail}</div>
            {tip === p.label && <div className="pss-tip">{p.tip}</div>}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
