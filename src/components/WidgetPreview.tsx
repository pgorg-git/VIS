import { useEffect, useState } from 'react'
import { reducedMotion } from '../anim'
import { t } from '../i18n'
import { MuscleFigures } from './MuscleMap'

/**
 * The VIS widgets (ios/App/RestWidget/HomeWidgets.swift) drawn in HTML for the intro,
 * with example values, floating with a slight 3D tilt. Everything is sized in em
 * (1em = 16 pt on the iPhone), so the whole group scales with its font size.
 */

const Brand = () => <div className="wg-brand chrome-text" aria-hidden="true">VIS</div>

// example: chest and triceps still tired from yesterday's push day, shoulders nearly done
const REST: Record<string, string> = {
  Brust: 'rgba(255,96,72,.85)',
  Trizeps: 'rgba(255,96,72,.7)',
  Schultern: 'rgba(255,176,32,.6)',
}

function RecoveryWidget() {
  const rows: [string, string][] = [[t('Brust', 'Chest'), '31 h'], [t('Trizeps', 'Triceps'), '26 h'], [t('Schultern', 'Shoulders'), '9 h']]
  return (
    <div className="wg wg-medium">
      <div className="wg-map"><MuscleFigures fill={(g) => REST[g] ?? 'transparent'} /></div>
      <div className="wg-side">
        <div className="wg-title">{t('Erholung', 'Recovery')}</div>
        {rows.map(([n, h]) => <div key={n} className="wg-row"><span>{n}</span><span className="wg-dim">{h}</span></div>)}
      </div>
      <Brand />
    </div>
  )
}

function NutritionWidget() {
  const frac = 0.62
  return (
    <div className="wg wg-small">
      <div className="wg-head"><span>{t('Heute', 'Today')}</span><svg className="wg-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 21V3c-2 1-3.5 4-3.5 8h3.5" /></svg></div>
      <div className="wg-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="40" className="wg-track" />
          <circle cx="50" cy="50" r="40" className="wg-fill" strokeDasharray={`${frac * 251.3} 251.3`} />
        </svg>
        <div className="wg-ring-text"><b>840</b><span>{t('kcal übrig', 'kcal left')}</span></div>
      </div>
      <div className="wg-foot">{t('Eiweiß 112/160 g', 'Protein 112/160 g')}</div>
      <Brand />
    </div>
  )
}

function WeekWidget() {
  return (
    <div className="wg wg-small">
      <div className="wg-head"><span>{t('Diese Woche', 'This week')}</span><svg className="wg-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12" /></svg></div>
      <div className="wg-big"><b>2</b><span> / 3</span></div>
      <div className="wg-bars"><i className="on" /><i className="on" /><i /></div>
      <div className="wg-spacer" />
      <div className="wg-streak">🔥 {t('5 Wochen Serie', '5-week streak')}</div>
      <div className="wg-foot">{t('Push · gestern', 'Push · yesterday')}</div>
      <Brand />
    </div>
  )
}

function Group({ light, hidden }: { light?: boolean; hidden?: boolean }) {
  return (
    <div className={'wg-stack' + (light ? ' light' : '')} aria-hidden={hidden || undefined}>
      <RecoveryWidget />
      <div className="wg-pair"><NutritionWidget /><WeekWidget /></div>
    </div>
  )
}

/**
 * The three widgets as a floating group with a slight 3D tilt (`flip` mirrors it) on a
 * soft green glow. Dark and white versions take turns (the iPhone shows the one that
 * matches its appearance); a tap switches right away.
 */
export function WidgetStack({ flip = false }: { flip?: boolean }) {
  const [light, setLight] = useState(false)
  useEffect(() => {
    if (reducedMotion()) return
    const id = setInterval(() => setLight((v) => !v), 3800)
    return () => clearInterval(id)
  }, [])
  return (
    <div className={'wg-stage' + (flip ? ' flip' : '') + (light ? ' show-light' : '')} onClick={() => setLight((v) => !v)}
      role="img" aria-label={t('VIS-Widgets fürs iPhone in Dunkel und Hell: Erholung, Ernährung heute und Training diese Woche', 'VIS widgets for iPhone in dark and light: recovery, nutrition today and training this week')}>
      <div className="wg-glow" aria-hidden="true" />
      <Group hidden={light} />
      <Group light hidden={!light} />
    </div>
  )
}
