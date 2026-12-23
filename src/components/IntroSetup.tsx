import { Capacitor } from '@capacitor/core'
import { useEffect, useState, type ReactNode } from 'react'
import { Num } from '../anim'
import { getLang, t } from '../i18n'
import { fmtInt, haptic, today } from '../lib'
import { useStore } from '../store'
import { img } from './Onboarding'
import { Icon } from './ui'
import { Seg } from './glass'

/**
 * A few settings at the end of the intro, before the sign-up, each with a preview that
 * changes as you switch: tab bar (iOS app), rest time, meal sections, body data, light / dark.
 * "Weiter" saves the step, "Überspringen" at the top jumps to the sign-up.
 */
type Key = 'tabs' | 'rest' | 'meals' | 'body' | 'theme'

const ios = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'
// tabBar only exists in the iOS app's settings
type WithTabBar = { tabBar?: 'native' | 'web' }
const RESTS = [60, 90, 120, 150, 180, 240]
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function IntroSetup({ onDone }: { onDone: () => void }) {
  const store = useStore()
  const s = store.settings
  const keys: Key[] = [...(ios() ? ['tabs' as const] : []), 'rest', 'meals', 'body', 'theme']
  const [i, setI] = useState(0)
  const key = keys[i]

  const [tabBar, setTabBar] = useState<'native' | 'web'>((s as WithTabBar).tabBar === 'web' ? 'web' : 'native')
  const [rest, setRest] = useState(s.restSec || 180)
  const [meals, setMeals] = useState(!!s.mealSections)
  const [theme, setTheme] = useState<'dark' | 'light'>(s.theme === 'light' ? 'light' : 'dark')
  const lastKg = [...store.weights].sort((a, b) => a.date.localeCompare(b.date)).pop()?.kg
  const [sex, setSex] = useState<'m' | 'f'>(s.sex ?? 'm')
  const [height, setHeight] = useState(s.heightCm ? String(s.heightCm) : '')
  const [year, setYear] = useState(s.birthYear ? String(s.birthYear) : '')
  const [kg, setKg] = useState(lastKg ? String(lastKg).replace('.', getLang() === 'en' ? '.' : ',') : '')

  const num = (v: string) => Number(v.replace(',', '.')) || 0
  const save = () => {
    const cur = store.settings
    if (key === 'tabs') store.saveSettings({ ...cur, tabBar } as WithTabBar & typeof cur)
    if (key === 'rest') store.saveSettings({ ...cur, restSec: rest })
    if (key === 'meals') store.saveSettings({ ...cur, mealSections: meals })
    if (key === 'theme') store.saveSettings({ ...cur, theme })
    if (key === 'body') {
      const h = Math.round(num(height)), y = Math.round(num(year)), w = num(kg)
      store.saveSettings({
        ...cur, sex,
        ...(h >= 120 && h <= 230 ? { heightCm: h } : {}),
        ...(y >= 1920 && y <= new Date().getFullYear() - 10 ? { birthYear: y } : {}),
      })
      if (w >= 30 && w <= 300 && w !== lastKg) store.saveWeight({ date: today(), kg: Math.round(w * 10) / 10, source: 'app' })
    }
  }
  const next = () => {
    haptic(true)
    save()
    if (i < keys.length - 1) setI(i + 1)
    else onDone()
  }

  const seg = <T extends string | number | boolean>(opts: [T, string][], v: T, set: (x: T) => void) => (
    <Seg className="ob-seg" label={title} value={String(v)} onChange={(k) => { const o = opts.find(([x]) => String(x) === k); if (o && o[0] !== v) { haptic(); set(o[0]) } }}
      options={opts.map(([o, l]) => ({ value: String(o), label: l }))} />
  )

  let title = '', points: string[] = [], preview: ReactNode = null, control: ReactNode = null
  if (key === 'tabs') {
    title = t('Deine Tab-Leiste', 'Your tab bar')
    points = [t('iOS: die Glas-Leiste von Apple', 'iOS: Apple’s glass bar'), t('VIS: die eigene Leiste der App', 'VIS: the app’s own bar')]
    preview = <TabPreview kind={tabBar} />
    control = seg<'native' | 'web'>([['native', 'iOS (Liquid Glass)'], ['web', 'VIS']], tabBar, setTabBar)
  } else if (key === 'rest') {
    title = t('Pause zwischen den Sätzen', 'Rest between sets')
    points = [t('Startet nach jedem Satz von selbst', 'Starts by itself after every set'), t('Mitteilung, wenn es weitergeht', 'Notification when it’s time'), t('Pro Übung änderbar', 'Can be changed per exercise')]
    preview = <RestPreview sec={rest} />
    control = (
      <div className="ob-chips">
        {RESTS.map((r) => <button key={r} className={'chip' + (r === rest ? ' on' : '')} onClick={() => { haptic(); setRest(r) }}>{mmss(r)}</button>)}
      </div>
    )
  } else if (key === 'meals') {
    title = t('Essen einteilen', 'Split your meals')
    points = [t('Frühstück, Mittag, Abend und Snacks getrennt', 'Breakfast, lunch, dinner and snacks apart'), t('Oder alles in einer Liste nach Uhrzeit', 'Or everything in one list by time')]
    preview = <MealsPreview on={meals} />
    control = seg<boolean>([[true, t('Nach Mahlzeit', 'By meal')], [false, t('Eine Liste', 'One list')]], meals, setMeals)
  } else if (key === 'body') {
    title = t('Deine Körperdaten', 'Your body data')
    points = [t('Für Kalorienziel und Phasenplaner', 'For calorie target and phase planner'), t('Jederzeit im Profil änderbar', 'Can be changed any time in your profile')]
    const age = num(year) ? new Date().getFullYear() - num(year) : 0
    const bmr = num(kg) && num(height) && age > 9 ? Math.round(10 * num(kg) + 6.25 * num(height) - 5 * age + (sex === 'm' ? 5 : -161)) : 0
    preview = <BodyPreview bmr={bmr} />
    control = (
      <div className="ob-body-form">
        {seg<'m' | 'f'>([['m', t('Mann', 'Male')], ['f', t('Frau', 'Female')]], sex, setSex)}
        <div className="ob-fields">
          <Field label={t('Größe', 'Height')} unit="cm" value={height} set={setHeight} ph="180" />
          <Field label={t('Jahrgang', 'Born')} unit="" value={year} set={setYear} ph="2000" />
          <Field label={t('Gewicht', 'Weight')} unit="kg" value={kg} set={setKg} ph="80" dec />
        </div>
      </div>
    )
  } else {
    title = t('Hell oder dunkel?', 'Light or dark?')
    points = [t('Jederzeit unter Einstellungen › Darstellung', 'Any time under Settings › Appearance')]
    preview = <ThemePreview light={theme === 'light'} />
    control = seg<'dark' | 'light'>([['dark', t('Dunkel', 'Dark')], ['light', t('Hell', 'Light')]], theme, setTheme)
  }

  return (
    <section className="ob-setup" key={key}>
      <div className="ob-setup-prev">{preview}</div>
      <div className="ob-setup-text">
        <div className="ob-eyebrow"><i />{t(`Einrichten · ${i + 1} von ${keys.length}`, `Set up · ${i + 1} of ${keys.length}`)}</div>
        <h2>{title}</h2>
        <ul>{points.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
      <div className="ob-setup-ctl">{control}</div>
      <button className="btn btn-chrome btn-block ob-next" onClick={next}>{t('Weiter', 'Continue')}</button>
    </section>
  )
}

function Field({ label, unit, value, set, ph, dec }: { label: string; unit: string; value: string; set: (v: string) => void; ph: string; dec?: boolean }) {
  return (
    <label className="ob-field">
      <span>{label}</span>
      <div><input className="input num" inputMode={dec ? 'decimal' : 'numeric'} value={value} placeholder={ph} onChange={(e) => set(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />{unit && <i>{unit}</i>}</div>
    </label>
  )
}

/** the lower part of a phone: the training page with the chosen tab bar */
function TabPreview({ kind }: { kind: 'native' | 'web' }) {
  const tabs = [
    { l: t('Statistik', 'Stats'), i: Icon.chart }, { l: t('Körper', 'Body'), i: Icon.body }, { l: 'Training', i: Icon.dumbbell },
    { l: t('Ernährung', 'Nutrition'), i: Icon.food }, { l: t('Profil', 'Profile'), i: Icon.trophy },
  ]
  return (
    <div className="ob-tabprev" aria-hidden="true">
      <div className="ob-tabprev-screen">
        <img src={img('home')} alt="" draggable={false} />
        <div className={'ob-tb web' + (kind === 'web' ? ' show' : '')}>
          {tabs.map((x, k) => <span key={k} className={k === 2 ? 'on' : ''}><x.i />{x.l}</span>)}
        </div>
        <div className={'ob-tb glass' + (kind === 'native' ? ' show' : '')}>
          {tabs.map((x, k) => <span key={k} className={k === 2 ? 'on' : ''}><x.i />{x.l}</span>)}
        </div>
      </div>
    </div>
  )
}

/** the rest timer: the ring runs down from the chosen time (sped up) */
function RestPreview({ sec }: { sec: number }) {
  const [left, setLeft] = useState(sec)
  useEffect(() => {
    setLeft(sec)
    const t0 = performance.now(), dur = 3600
    let raf = 0
    const step = (now: number) => {
      const k = ((now - t0) % (dur + 700)) / dur
      setLeft(Math.max(0, Math.round(sec * (1 - Math.min(1, k)))))
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [sec])
  const r = 70, c = 2 * Math.PI * r
  return (
    <div className="ob-rest" aria-hidden="true">
      <div className="ob-rest-glow" />
      <svg viewBox="0 0 170 170">
        <circle cx="85" cy="85" r={r} className="ob-rest-track" />
        <circle cx="85" cy="85" r={r} className="ob-rest-fill" strokeDasharray={c} strokeDashoffset={c * (1 - left / sec)} />
      </svg>
      <div className="ob-rest-txt"><b className="num">{mmss(left)}</b><span>{t('Pause', 'Rest')}</span></div>
    </div>
  )
}

/** the food diary: with meal headers, or one list by time */
function MealsPreview({ on }: { on: boolean }) {
  const de = getLang() !== 'en'
  const groups: [string, [string, string, number][]][] = [
    [de ? 'Frühstück' : 'Breakfast', [[de ? 'Haferflocken' : 'Oats', '08:15', 333], [de ? 'Banane' : 'Banana', '08:20', 107]]],
    [de ? 'Mittagessen' : 'Lunch', [[de ? 'Reis, gekocht' : 'Rice, cooked', '12:15', 390], [de ? 'Hühnerbrust' : 'Chicken breast', '12:20', 220]]],
    [de ? 'Abendessen' : 'Dinner', [[de ? 'Nudeln' : 'Pasta', '18:40', 470]]],
  ]
  return (
    <div className={'ob-card-x ob-meals' + (on ? ' on' : '')} aria-hidden="true">
      {groups.map(([g, items]) => (
        <div key={g}>
          <div className="ob-meal-h"><span>{g}</span><span>{fmtInt(items.reduce((a, x) => a + x[2], 0))} kcal</span></div>
          {items.map(([n, at, k]) => <div key={n} className="ob-meal-r"><span>{n}<small>{at}</small></span><b className="num">{k}</b></div>)}
        </div>
      ))}
    </div>
  )
}

function BodyPreview({ bmr }: { bmr: number }) {
  return (
    <div className="ob-card-x ob-bodyprev" aria-hidden="true">
      <div className="ob-bp-row"><span>{t('Grundumsatz', 'Resting burn')}</span><b className="num">{bmr ? <>~<Num value={bmr} format={fmtInt} /></> : '–'}<small> kcal</small></b></div>
      <div className="ob-bp-row big"><span>{t('Bedarf mit Training', 'Need with training')}</span><b className="num">{bmr ? <>~<Num value={Math.round(bmr * 1.55 / 10) * 10} format={fmtInt} /></> : '–'}<small> kcal</small></b></div>
      <div className="ob-bp-bar"><i style={{ width: bmr ? `${Math.min(100, (bmr * 1.55) / 40)}%` : '0%' }} /></div>
    </div>
  )
}

function ThemePreview({ light }: { light: boolean }) {
  return (
    <div className={'ob-themeprev' + (light ? ' light' : '')} aria-hidden="true">
      <div className="ob-phone"><div className="ob-bezel"><div className="ob-screen">
        <div className="ob-island" />
        <img src={img('home')} alt="" draggable={false} />
        <img className="lt" src={img('look')} alt="" draggable={false} />
      </div></div></div>
    </div>
  )
}
