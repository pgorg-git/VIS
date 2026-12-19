import { dec, t } from '../i18n'
import { Info } from './InfoTitle'
import { SHORT_SLEEP, sleepAverage, useSleep } from '../health'
import { useMemo, useState } from 'react'
import { fmtInt, shortDate } from '../lib'
import { useStore } from '../store'
import { scoreLabel, weekScore } from '../weekly'
import { ScoreGauge } from './ScoreGauge'

export function useWeekScore(weeksAgo = 0) {
  const { workouts, progress, weights, phases } = useStore()
  return useMemo(() => weekScore(workouts, progress.byId, weights, phases, weeksAgo), [workouts, progress, weights, phases, weeksAgo])
}

export function WeeklyReport() {
  const [ago, setAgo] = useState(0)
  const s = useWeekScore(ago)
  const prev = useWeekScore(ago + 1)
  const delta = s.score - prev.score
  // sleep of that week (Sunday or today as the last night), from Apple Health / Health Connect
  const nights = useSleep()
  const endDay = new Date(Math.min(Date.now(), new Date(s.start + 'T12:00:00').getTime() + 6 * 864e5))
  const sleep = sleepAverage(nights, 7, `${endDay.getFullYear()}-${String(endDay.getMonth() + 1).padStart(2, '0')}-${String(endDay.getDate()).padStart(2, '0')}`)
  return (
    <div className="card chrome-edge score-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="eyebrow"><Info k="week-score">{t('Wochenscore', 'Week score')}</Info></div>
        <div className="segmented" style={{ width: 190 }}>
          <button className={ago === 0 ? 'on' : ''} onClick={() => setAgo(0)}>{t('Diese', 'This')}</button>
          <button className={ago === 1 ? 'on' : ''} onClick={() => setAgo(1)}>{t('Letzte', 'Last')}</button>
        </div>
      </div>
      <div className="pss-top">
        <div className="pss-gauge"><ScoreGauge score={s.score} size={128} label={scoreLabel(s.score)} /></div>
        <div className="pss-kpis">
          <div><span>Workouts</span><b className="num">{s.workouts}</b></div>
          <div><span>{t('Sätze', 'Sets')}</span><b className="num">{fmtInt(s.sets)}</b></div>
          <div><span>{t('Volumen', 'Volume')}</span><b className="num">{fmtInt(s.volume / 1000)} <small>t</small></b></div>
          {sleep && <div><span>{t('Schlaf', 'Sleep')}</span><b className="num">Ø {dec(sleep.hours, 1)} <small>h{sleep.hours < SHORT_SLEEP ? t(' · wenig', ' · short') : ''}</small></b></div>}
        </div>
      </div>
      <div className="pss-caption">
        {t(`Woche ab ${shortDate(s.start)}${s.current ? ' · läuft' : ''}`, `Week of ${shortDate(s.start)}${s.current ? ' · in progress' : ''}`)}
        {prev.score > 0 && delta !== 0 && <> · <b className={delta > 0 ? 'good' : ''}>{delta > 0 ? '+' : '−'}{Math.abs(delta)} {t('zur Vorwoche', 'vs last week')}</b></>}
      </div>
      <div className="pss-parts">
        {s.parts.map((p) => (
          <div key={p.key} className="pss-part">
            <div className="pss-part-head">
              <span className="pss-label">{p.label}</span>
              <span className="pss-n num">{p.pts}<small>/{p.max}</small></span>
            </div>
            <div className="track"><div className="fill" style={{ width: `${(p.pts / p.max) * 100}%` }} /></div>
            <div className="pss-detail">{p.detail}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
