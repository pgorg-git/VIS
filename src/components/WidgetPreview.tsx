import { t } from '../i18n'
import { MuscleFigures } from './MuscleMap'

/**
 * An iPhone home screen with the VIS widgets (ios/App/RestWidget/HomeWidgets.swift),
 * drawn in HTML for the intro, with example values. Everything is sized in em, and
 * the font size follows the phone frame (--w), so it scales with the phone.
 */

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
    </div>
  )
}

export function WidgetHomeScreen() {
  return (
    <div className="wg-home" role="img" aria-label={t('iPhone-Homescreen mit den VIS-Widgets Erholung, Ernährung heute und Training diese Woche', 'iPhone home screen with the VIS widgets recovery, nutrition today and training this week')}>
      <div className="wg-status"><b>9:41</b></div>
      <RecoveryWidget />
      <div className="wg-pair"><NutritionWidget /><WeekWidget /></div>
      <div className="wg-apps">
        <div className="wg-app"><img src={`${import.meta.env.BASE_URL}apple-touch-icon-v5.png`} alt="" /><span>VIS</span></div>
        <div className="wg-app"><i style={{ background: 'linear-gradient(#5ac8fa,#007aff)' }} /><span>{t('Wetter', 'Weather')}</span></div>
        <div className="wg-app"><i style={{ background: 'linear-gradient(#ff5e5e,#ff2d55)' }} /><span>{t('Musik', 'Music')}</span></div>
        <div className="wg-app"><i style={{ background: 'linear-gradient(#ffffff,#d6d6d6)' }} /><span>{t('Kalender', 'Calendar')}</span></div>
      </div>
      <div className="wg-dock"><i /><i /><i /><i /></div>
    </div>
  )
}

/** The phone frame of the intro with the widget home screen inside. */
export function WidgetPhone({ tilt = 0 }: { tilt?: number }) {
  return (
    <div className="ob-phone" style={{ ['--tilt' as string]: `${tilt}deg` }}>
      <div className="ob-bezel"><div className="ob-screen">
        <div className="ob-island" />
        <WidgetHomeScreen />
      </div></div>
    </div>
  )
}
