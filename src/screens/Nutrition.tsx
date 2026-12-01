import { decStr, t as tr } from '../i18n'
import { CheckinNudge } from '../components/Checkin'
import { overrideKcal, sendCorrection, withOverride } from '../foodCorrections'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Num, useTween } from '../anim'
import { requireAi } from '../components/AiCredit'
import { FoodPhoto, type KnownFood, type PhotoItem } from '../components/FoodPhoto'
import { MealSuggest } from '../components/MealSuggest'
import { Scanner } from '../components/Scanner'
import { Aurora, HWheel, Icon, Sheet, Tap, Toast } from '../components/ui'
import { BASICS } from '../data/foods'
import { MCDONALDS } from '../data/mcdonalds'
import { foodAi, shrink } from '../foodAi'
import { dateLabel, fmtInt, haptic, localIso, today, uid } from '../lib'
import {
  dayTotals, fmtG, forGrams, kcalTarget, macroTargets, offFillValues, offProduct, offSearch, recipeAsFood, recipeTotal, recipeWeight,
  type Macros, type OffHit,
} from '../nutrition'
import { useStore } from '../store'
import { MEALS, type Food, type FoodEntry, type Meal, type Phase, type Recipe } from '../types'
import { RecipeEditor } from './RecipeEditor'

const addDays = (iso: string, d: number) => {
  const t = new Date(iso + 'T12:00:00')
  t.setDate(t.getDate() + d)
  return t.toISOString().slice(0, 10)
}

const mealAt = (): Meal => {
  const h = new Date().getHours()
  return h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack'
}

/** Neutral chrome up to 60 % of a goal, then fading into mint until it is reached. */
const mix = (a: string, b: string, t: number) => {
  const pa = a.match(/\w\w/g)!.map((x) => parseInt(x, 16))
  const pb = b.match(/\w\w/g)!.map((x) => parseInt(x, 16))
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
const greenness = (frac: number) => Math.max(0, Math.min(1, (frac - 0.6) / 0.4))
export const progressColors = (frac: number) => {
  const t = greenness(frac)
  // light mode: the bright end would vanish on white, so it runs from grey to graphite there
  const light = document.documentElement.dataset.theme === 'light'
  return { from: mix('#8e8e93', '#5fae73', t), to: mix(light ? '#2c2c2e' : '#f2f2f7', light ? '#2f9e57' : '#a6e0b2', t) }
}

/** What can be picked: a food (per 100 g) or a recipe. */
export type Pick = { kind: 'food'; food: Food } | { kind: 'recipe'; recipe: Recipe }
const pickFood = (p: Pick): Food => (p.kind === 'food' ? p.food : recipeAsFood(p.recipe))
const pickName = (p: Pick) => (p.kind === 'food' ? p.food.name : p.recipe.name)

export function Nutrition() {
  const store = useStore()
  const { foodLog, phases, weights } = store
  const [date, setDate] = useState(today())
  // day arrows appear after tapping the title; tapping again (on another day) jumps back to today
  const [dayNav, setDayNav] = useState(false)
  // counts added entries; each one plays the check animation once
  const [added, setAdded] = useState(0)
  const [adding, setAdding] = useState<null | 'search' | 'scan'>(null)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  // swiping an entry to the right shows a "⋯" button; only one row open at a time
  const [swiped, setSwiped] = useState<string | null>(null)
  const [menu, setMenu] = useState<FoodEntry | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const copyToToday = (e: FoodEntry) => {
    haptic(true)
    store.saveFoodEntry({ ...e, id: uid(), date: today(), at: localIso() })
    setMenu(null)
    setSwiped(null)
    setNotice(tr(`${e.name} auf heute kopiert`, `${e.name} copied to today`))
  }
  const row = (e: FoodEntry) => (
    <EntryRow key={e.id} e={e} onOpen={() => setEditing(e)} open={swiped === e.id}
      onSwipe={(o) => setSwiped(o ? e.id : null)} onMore={() => { haptic(); setMenu(e) }} />
  )
  const [photo, setPhoto] = useState<File | null>(null)
  const [suggest, setSuggest] = useState(false)
  // with meal sections on, "+" on a section adds into that meal
  const [addMeal, setAddMeal] = useState<Meal | null>(null)
  const mealOf = () => addMeal ?? mealAt()
  const photoInput = useRef<HTMLInputElement>(null)

  // newest first
  const day = useMemo(() => foodLog.filter((e) => e.date === date).reverse(), [foodLog, date])
  const total = useMemo(() => dayTotals(foodLog, date), [foodLog, date])
  const target = macroTargets(kcalTarget(phases, date), weights)

  // one movement while scrolling down: the header and the ring card fade and shrink
  // away while the thin bar slides in (--np 0 → 1 on <html>, the bar lives in <body>)
  const ringCard = useRef<HTMLDivElement>(null)
  // the day's calorie target reached: the ring card glows emerald
  const reached = !!target.kcal && total.kcal >= target.kcal
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const el = ringCard.current
    if (!el) return
    const root = document.documentElement
    let raf = 0
    let last = -1
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      // 0 while the card sits in its place, 1 once its lower edge reaches the bar
      const p = Math.max(0, Math.min(1, (60 - r.top) / Math.max(1, r.height)))
      if (Math.abs(p - last) < 0.005) return
      last = p
      root.style.setProperty('--np', p.toFixed(3))
      setCompact(p > 0.55)
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('resize', onScroll)
      if (raf) cancelAnimationFrame(raf)
      root.style.removeProperty('--np')
    }
  }, [])

  const saveItems = (items: PhotoItem[]) => {
    const at = localIso()
    for (const it of items) {
      store.saveFoodEntry({
        id: uid(), date, meal: mealOf(), name: it.food.name, grams: it.grams, ...forGrams(it.food, it.grams), at,
        ref: it.recipeId ? { kind: 'recipe', id: it.recipeId } : { kind: 'food', food: it.food },
      })
    }
    setAdded((n) => n + 1)
  }


  return (
    <div className="screen">
      <div className="nut-top np-fade">
        <div className="eyebrow" style={{ margin: 0 }}>{tr('Ernährung', 'Nutrition')}</div>
        <EatStreak />
      </div>
      <div className="nut-day np-fade">
        <button className="icon-btn" style={dayNav ? undefined : { visibility: 'hidden' }} onClick={() => setDate(addDays(date, -1))} aria-label={tr('Vorheriger Tag', 'Previous day')}><Icon.back /></button>
        <button className="nut-day-title" onClick={() => { if (dayNav && date !== today()) setDate(today()); else setDayNav(!dayNav) }}>
          <h1 className="title" style={{ margin: 0 }}>{date === today() ? tr('Heute', 'Today') : date === addDays(today(), -1) ? tr('Gestern', 'Yesterday') : dateLabel(date, false)}</h1>
        </button>
        <button className="icon-btn" style={{ transform: 'scaleX(-1)', visibility: dayNav && date < today() ? undefined : 'hidden' }} onClick={() => setDate(addDays(date, 1))} aria-label={tr('Nächster Tag', 'Next day')}><Icon.back /></button>
      </div>

      <CheckinNudge />
      <div className={'card chrome-edge nut-ring-card nut-pager-card np-shrink' + (reached ? ' aurora-host' : '')} ref={ringCard}>
        {reached && <Aurora bloom strength={0.8} />}
        {/* four views of the day: swipe sideways, the dots show which one */}
        <NutPager pages={[
          <div className="nut-v nut-v-ring" key="ring">
            <KcalRing eaten={total.kcal} target={target.kcal} flash={added} onClick={() => { haptic(); setSuggest(true) }} />
            <div className="nut-macros">
              <MacroBar label={tr('Eiweiß', 'Protein')} v={total.p} t={target.p} />
              <MacroBar label={tr('Kohlenhydrate', 'Carbs')} v={total.c} t={target.c} />
              <MacroBar label={tr('Fett', 'Fat')} v={total.f} t={target.f} />
            </div>
          </div>,
          <MacroRings key="rings" total={total} target={target} />,
          <KcalNumbers key="nums" total={total} target={target} />,
          <KcalWeek key="week" foodLog={foodLog} phases={phases} date={date} />,
        ]} />
      </div>
      {/* scrolled down: the nutrition box rides along at the top as a thin bar */}
      <CompactNutrition show={compact} kcal={total.kcal} target={target} total={total} onTap={() => {
        haptic()
        const sc = ringCard.current?.closest('.screen')
        if (sc && sc.scrollHeight > sc.clientHeight) sc.scrollTo({ top: 0, behavior: 'smooth' })
        else window.scrollTo({ top: 0, behavior: 'smooth' })
      }} />
      {target.kcal == null && <div className="hint"><span>{tr('Kein Kalorienziel – leg unter Körper eine Phase mit Kalorien an.', 'No calorie target – create a phase with calories under Body.')}</span></div>}
      {target.kcal != null && date === today() && new Date().getHours() >= 18 && total.kcal > 0 && total.p < target.p * 0.75 && (
        <div className="hint"><span>{tr('Noch ', 'Still ')}<b>{Math.round(target.p - total.p)} g {tr('Eiweiß', 'protein')}</b>{tr(' bis zu deinem Ziel – z. B. Skyr, Topfen oder ein Shake.', ' to your goal – e.g. skyr, quark or a shake.')}</span></div>
      )}

      <div className="nut-actions">
        <Tap className="btn btn-chrome" onClick={() => { haptic(); setAdding('search') }}><Icon.plus /> {tr('Hinzufügen', 'Add')}</Tap>
        <Tap className="nut-scan big" onClick={() => { haptic(); if (requireAi()) photoInput.current?.click() }} aria-label={tr('Essen fotografieren', 'Photograph food')}><CameraIcon /></Tap>
        <Tap className="nut-scan big" onClick={() => { haptic(); setAdding('scan') }} aria-label={tr('Barcode scannen', 'Scan barcode')}><ScanIcon /></Tap>
        <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhoto(f); e.target.value = '' }} />
      </div>

      {store.settings.mealSections ? (
        MEALS.map((m) => {
          const items = day.filter((e) => e.meal === m.id)
          const kcal = items.reduce((n, e) => n + e.kcal, 0)
          return (
            <div key={m.id} className="card nut-meal" style={{ padding: '2px 14px', marginTop: 12 }}>
              <div className="nut-meal-head">
                <b>{m.label}</b>
                <span className="faint num">{items.length ? `${fmtInt(kcal)} kcal` : ''}</span>
                <button className="nut-meal-add" onClick={() => { haptic(); setAddMeal(m.id); setAdding('search') }} aria-label={tr(`${m.label} hinzufügen`, `Add to ${m.label}`)}><Icon.plus /></button>
              </div>
              {items.map(row)}
            </div>
          )
        })
      ) : day.length > 0 && (
        <div className="card" style={{ padding: '2px 14px', marginTop: 12 }}>
          {day.map(row)}
        </div>
      )}

      {adding && (
        <FoodPicker
          title={tr('Hinzufügen', 'Add')}
          startScan={adding === 'scan'}
          onClose={() => { setAdding(null); setAddMeal(null) }}
          onPickMany={(items) => { saveItems(items); setAdding(null); setAddMeal(null) }}
          onPick={(p, grams, portion) => {
            const m = forGrams(pickFood(p), grams)
            store.saveFoodEntry({
              id: uid(), date, meal: mealOf(), name: pickName(p), grams, ...m, at: localIso(), ...(portion ? { portion } : {}),
              ref: p.kind === 'food' ? { kind: 'food', food: p.food } : { kind: 'recipe', id: p.recipe.id },
            })
            if (p.kind === 'food' && p.food.source === 'off') store.saveFood(p.food) // keep for offline + recents
            haptic()
            setAdding(null)
            setAddMeal(null)
            setAdded((n) => n + 1)
          }}
        />
      )}
      {photo && (
        <FoodPhoto
          source={{ kind: 'photo', file: photo }}
          onClose={() => setPhoto(null)}
          onAdd={(items) => { saveItems(items); setPhoto(null) }}
        />
      )}
      {suggest && (
        <MealSuggest
          left={{
            kcal: target.kcal == null ? null : target.kcal - total.kcal,
            p: target.p - total.p,
            c: target.c == null ? null : target.c - total.c,
            f: target.f == null ? null : target.f - total.f,
          }}
          onClose={() => setSuggest(false)}
          onAdd={(items) => { saveItems(items); setSuggest(false) }}
        />
      )}
      {editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}
      {menu && (
        <Sheet onClose={() => { setMenu(null); setSwiped(null) }}>
          <h3 style={{ marginBottom: 2 }}>{menu.name}</h3>
          <div className="faint num" style={{ fontSize: 13, marginBottom: 14 }}>{dateLabel(menu.date)} · {fmtG(menu.grams)} g · {fmtInt(menu.kcal)} kcal</div>
          <div className="menu">
            <button onClick={() => copyToToday(menu)}>{tr('Auf heute kopieren', 'Copy to today')}</button>
            <button onClick={() => { const e = menu; setMenu(null); setSwiped(null); setEditing(e) }}>{tr('Bearbeiten', 'Edit')}</button>
          </div>
        </Sheet>
      )}
      {notice && <Toast text={notice} onDone={() => setNotice(null)} />}
    </div>
  )
}

function KcalRing({ eaten, target, flash = 0, onClick }: { eaten: number; target: number | null; flash?: number; onClick?: () => void }) {
  // after adding: the check plays in the middle of the ring, then the numbers come back
  const [checking, setChecking] = useState(false)
  useEffect(() => {
    if (!flash) return
    setChecking(true)
    const t = setTimeout(() => setChecking(false), 1100)
    return () => clearTimeout(t)
  }, [flash])
  const r = 52
  const c = 2 * Math.PI * r
  const raw = target ? eaten / target : 0
  const frac = useTween(Math.min(1, raw), { from: 0, ms: 900, intro: 'kcal-ring' })
  const col = progressColors(raw)
  const left = target != null ? Math.round(target - eaten) : null
  return (
    <button className="nut-ring" onClick={onClick} aria-label={tr('Was soll ich noch essen?', 'What should I still eat?')}>
      <svg viewBox="0 0 120 120" width="132" height="132">
        <defs>
          <linearGradient id="nutRing" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor={col.to} /><stop offset=".55" stopColor={col.from} /><stop offset="1" stopColor={col.to} /></linearGradient>
        </defs>
        <circle cx="60" cy="60" r={r} fill="none" style={{ stroke: 'rgba(var(--fg-rgb),.08)' }} strokeWidth="9" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="url(#nutRing)" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 60 60)" />
      </svg>
      {checking ? (
        <div className="nut-ring-txt" key={flash}>
          <svg className="ring-check" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
            <path className="scan-check-p" d="M20 33.5 28.5 42 45 24" />
          </svg>
        </div>
      ) : (
      <div className="nut-ring-txt ring-back">
        <b className="num"><Num value={eaten} format={fmtInt} /></b>
        <span className="faint">{target ? tr(`von ${fmtInt(target)}`, `of ${fmtInt(target)}`) : 'kcal'}</span>
        {left != null && <span className="nut-left num" style={raw >= 1 ? { color: 'var(--good)' } : undefined}>{left >= 0 ? tr(`${fmtInt(left)} übrig`, `${fmtInt(left)} left`) : tr(`${fmtInt(-left)} drüber`, `${fmtInt(-left)} over`)}</span>}
      </div>
      )}
    </button>
  )
}

/** The nutrition box as a thin bar at the top while scrolling through the day. */
function CompactNutrition({ show, kcal, target, total, onTap }: {
  show: boolean
  kcal: number
  target: { kcal: number | null; p: number; c: number | null; f: number | null }
  total: Macros
  onTap: () => void
}) {
  const frac = target.kcal ? kcal / target.kcal : 0
  const col = progressColors(frac)
  const m = (v: number, t: number | null, label: string) => (
    <span className="ncb-m"><i>{label}</i><b className="num">{Math.round(v)}</b>{t ? <small className="num">/{t}</small> : null}</span>
  )
  return createPortal(
    <button className={'ncb' + (show ? ' on' : '')} onClick={onTap} aria-hidden={!show} tabIndex={show ? 0 : -1}>
      <div className="ncb-top">
        <span className="ncb-kcal num"><b>{fmtInt(kcal)}</b>{target.kcal ? <small> / {fmtInt(target.kcal)} kcal</small> : <small> kcal</small>}</span>
        <span className="ncb-macros">{m(total.p, target.p, tr('E', 'P'))}{m(total.c, target.c, tr('K', 'C'))}{m(total.f, target.f, 'F')}</span>
      </div>
      <div className="ncb-track"><div style={{ width: `${Math.min(100, frac * 100)}%`, background: `linear-gradient(90deg, ${col.from}, ${col.to})` }} /></div>
    </button>,
    document.body,
  )
}

// ---------------------------------------------------------------- the swipeable day box

const PAGE_KEY = 'vis.nutPage'

/** Pages side by side: swipe left / right, the dots below show where you are (remembered). */
function NutPager({ pages }: { pages: React.ReactNode[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(() => {
    try { return Math.max(0, Math.min(pages.length - 1, Number(localStorage.getItem(PAGE_KEY)) || 0)) } catch { return 0 }
  })
  // open on the page seen last time
  useLayoutEffect(() => {
    const el = ref.current
    if (el) el.scrollLeft = i * el.clientWidth
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const el = ref.current
    if (!el || !el.clientWidth) return
    const n = Math.max(0, Math.min(pages.length - 1, Math.round(el.scrollLeft / el.clientWidth)))
    if (n === i) return
    setI(n)
    haptic()
    try { localStorage.setItem(PAGE_KEY, String(n)) } catch { /* ignore */ }
  }
  const go = (n: number) => { const el = ref.current; if (el) el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' }) }
  return (
    <>
      <div className="nut-pages" ref={ref} onScroll={onScroll}>
        {pages.map((p, k) => <div className="nut-page" key={k} aria-hidden={k !== i}>{p}</div>)}
      </div>
      <div className="nut-dots" role="tablist">
        {pages.map((_, k) => <button key={k} role="tab" aria-selected={k === i} className={k === i ? 'on' : ''} aria-label={tr(`Ansicht ${k + 1}`, `View ${k + 1}`)} onClick={() => go(k)} />)}
      </div>
    </>
  )
}

type DayTarget = { kcal: number | null; p: number; c: number | null; f: number | null }

/** Page 2: one small ring per macro under the calories. */
function MacroRings({ total, target }: { total: Macros; target: DayTarget }) {
  const items: [string, number, number | null][] = [
    [tr('Eiweiß', 'Protein'), total.p, target.p],
    [tr('Kohlenhydrate', 'Carbs'), total.c, target.c],
    [tr('Fett', 'Fat'), total.f, target.f],
  ]
  const r = 30
  const c = 2 * Math.PI * r
  return (
    <div className="nut-v">
      <div className="nut-v-head">
        <span className="eyebrow">{tr('Makros', 'Macros')}</span>
        <span className="num"><b>{fmtInt(total.kcal)}</b><span className="faint">{target.kcal ? ` / ${fmtInt(target.kcal)}` : ''} kcal</span></span>
      </div>
      <div className="nut-mrings">
        {items.map(([label, v, t]) => {
          const frac = t ? v / t : 0
          const col = progressColors(frac)
          return (
            <div key={label} className="nut-mring">
              <div className="nut-mring-g">
                <svg viewBox="0 0 72 72" width="76" height="76">
                  <circle cx="36" cy="36" r={r} fill="none" style={{ stroke: 'rgba(var(--fg-rgb),.08)' }} strokeWidth="6" />
                  <circle cx="36" cy="36" r={r} fill="none" stroke={col.to} strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, frac))} transform="rotate(-90 36 36)" style={{ transition: 'stroke-dashoffset .6s ease' }} />
                </svg>
                <b className="num">{Math.round(v)}</b>
              </div>
              <span className="nut-mring-l">{label}</span>
              <span className="faint num">{t ? `/ ${t} g` : 'g'}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Page 3: the plain numbers – eaten, left, and how the calories split into macros. */
function KcalNumbers({ total, target }: { total: Macros; target: DayTarget }) {
  const left = target.kcal != null ? Math.round(target.kcal - total.kcal) : null
  const kp = total.p * 4, kc = total.c * 4, kf = total.f * 9
  const all = kp + kc + kf
  const pct = (v: number) => (all ? Math.round((v / all) * 100) : 0)
  return (
    <div className="nut-v">
      <div className="nut-nums">
        <div><b className="num">{fmtInt(total.kcal)}</b><span className="faint">{tr('kcal gegessen', 'kcal eaten')}</span></div>
        <div>
          <b className={'num' + (left != null && left < 0 ? ' over' : '')}>{left == null ? '–' : fmtInt(Math.abs(left))}</b>
          <span className="faint">{left == null ? tr('kein Ziel', 'no target') : left >= 0 ? tr('kcal übrig', 'kcal left') : tr('kcal drüber', 'kcal over')}</span>
        </div>
      </div>
      <div className="nut-split">{all > 0 && <><i className="sp" style={{ flex: kp }} /><i className="sc" style={{ flex: kc }} /><i className="sf" style={{ flex: kf }} /></>}</div>
      <div className="nut-split-l">
        <span><i className="sp" />{tr('Eiweiß', 'Protein')} <b className="num">{pct(kp)} %</b></span>
        <span><i className="sc" />{tr('Kohlenh.', 'Carbs')} <b className="num">{pct(kc)} %</b></span>
        <span><i className="sf" />{tr('Fett', 'Fat')} <b className="num">{pct(kf)} %</b></span>
      </div>
    </div>
  )
}

/** Page 4: the last seven days against the target. */
function KcalWeek({ foodLog, phases, date }: { foodLog: FoodEntry[]; phases: Phase[]; date: string }) {
  const days = useMemo(() => Array.from({ length: 7 }, (_, k) => {
    const d = addDays(date, k - 6)
    return { d, kcal: dayTotals(foodLog, d).kcal, p: dayTotals(foodLog, d).p, target: kcalTarget(phases, d) }
  }), [foodLog, phases, date])
  const logged = days.filter((x) => x.kcal > 0)
  const avg = logged.length ? Math.round(logged.reduce((n, x) => n + x.kcal, 0) / logged.length) : 0
  const avgP = logged.length ? Math.round(logged.reduce((n, x) => n + x.p, 0) / logged.length) : 0
  const max = Math.max(1, ...days.map((x) => Math.max(x.kcal, x.target ?? 0))) * 1.08
  const wd = (d: string) => new Date(d + 'T12:00').toLocaleDateString(tr('de-AT', 'en-GB'), { weekday: 'narrow' })
  return (
    <div className="nut-v">
      <div className="nut-v-head">
        <span className="eyebrow">{tr('7 Tage', '7 days')}</span>
        <span className="num faint">Ø <b>{fmtInt(avg)}</b> kcal · Ø <b>{avgP}</b> g {tr('Eiweiß', 'protein')}</span>
      </div>
      <div className="nut-week">
        {days.map((x) => {
          const frac = x.target ? x.kcal / x.target : 0
          const col = progressColors(frac)
          return (
            <div key={x.d} className={'nut-wd' + (x.d === date ? ' today' : '')}>
              <div className="nut-wd-bar">
                {x.target != null && <span className="nut-wd-t" style={{ bottom: `${(x.target / max) * 100}%` }} />}
                <div style={{ height: `${(x.kcal / max) * 100}%`, background: `linear-gradient(0deg, ${col.from}, ${col.to})` }} />
              </div>
              <span>{wd(x.d)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MacroBar({ label, v, t }: { label: string; v: number; t: number | null }) {
  const w = useTween(t ? Math.min(100, (v / t) * 100) : 0, { from: 0, ms: 800, intro: `macro-${label}` })
  return (
    <div className="nut-macro">
      <div className="nut-macro-top"><span>{label}</span><span className="num faint" style={t && v >= t ? { color: 'var(--good)' } : undefined}><Num value={v} />{t ? ` / ${t}` : ''} g</span></div>
      <div className="track"><div className="fill" style={{ width: `${w}%`, background: t ? `linear-gradient(90deg, ${progressColors(v / t).from}, ${progressColors(v / t).to})` : undefined }} /></div>
    </div>
  )
}

// ---------------------------------------------------------------- picking food

/** Full-screen search: recents, recipes, own foods, basics and Open Food Facts; plus barcode scan. */
export function FoodPicker({ title, onPick, onPickMany, onClose, noRecipes, startScan }: {
  title: string
  onPick: (p: Pick, grams: number, portion?: { g: number; n: number }) => void
  /** several foods at once (AI text entry); the AI row only shows when set */
  onPickMany?: (items: PhotoItem[]) => void
  onClose: () => void
  noRecipes?: boolean
  /** open straight into the camera (scan button) */
  startScan?: boolean
}) {
  const { foodLog, foods, recipes, saveFood, settings, saveSettings } = useStore()
  const notes = useMemo(() => settings.foodNotes ?? {}, [settings.foodNotes])
  const [q, setQ] = useState('')
  const [remote, setRemote] = useState<OffHit[]>([])
  const [loading, setLoading] = useState(false)
  const [offline, setOffline] = useState(false)
  const [scan, setScan] = useState(!!startScan)
  const [view, setView] = useState<'recent' | 'recipes' | 'favs'>('recent')
  const [editRecipe, setEditRecipe] = useState<Recipe | null | 'new'>(null)
  const [missing, setMissing] = useState<{ code: string; name?: string } | null>(null)
  const [chosen, setChosen] = useState<Pick | null>(null)
  const [custom, setCustom] = useState<{ barcode?: string; name?: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [aiText, setAiText] = useState<string | null>(null)
  const [editing, setEditing] = useState<Food | null>(null)
  const updateFood = useUpdateFood()
  const ctrl = useRef<AbortController | null>(null)


  // recently logged, newest first, unique
  const recents = useMemo(() => {
    const out: Pick[] = []
    const seen = new Set<string>()
    for (let i = foodLog.length - 1; i >= 0 && out.length < 20; i--) {
      const r = foodLog[i].ref
      const key = r.kind === 'food' ? r.food.id : r.id
      if (seen.has(key)) continue
      seen.add(key)
      if (r.kind === 'food') out.push({ kind: 'food', food: r.food })
      else {
        const rec = recipes.find((x) => x.id === r.id)
        if (rec && !noRecipes) out.push({ kind: 'recipe', recipe: rec })
      }
    }
    return out
  }, [foodLog, recipes, noRecipes])

  // what the AI text entry may map to: recipes, own and recently eaten foods, basics
  const known = useMemo(() => {
    if (!aiText) return []
    const out: KnownFood[] = []
    const seen = new Set<string>()
    const push = (k: KnownFood) => { if (!seen.has(k.id)) { seen.add(k.id); out.push(notes[k.id] ? { ...k, note: notes[k.id] } : k) } }
    if (!noRecipes) for (const r of recipes) push({ id: r.id, food: recipeAsFood(r), recipeId: r.id, g: recipeWeight(r) })
    for (const f of foods) push({ id: f.id, food: f })
    for (const p of recents) if (p.kind === 'food') push({ id: p.food.id, food: p.food })
    for (const f of BASICS) push({ id: f.id, food: f })
    // McDonald's products only when the text names them (keeps the AI request small)
    const said = aiText.toLowerCase()
    for (const f of MCDONALDS) if (said.includes(f.name.toLowerCase().replace(/\s*\(.*\)/, ''))) push({ id: f.id, food: f })
    return out
  }, [aiText, recipes, foods, recents, noRecipes, notes])

  // favourites: heart in every row, own list behind the heart button in the header
  const favIds = useMemo(() => new Set(settings.favFoods ?? []), [settings.favFoods])
  const pickId = (p: Pick) => (p.kind === 'food' ? p.food.id : p.recipe.id)
  // the amount from the last time this food / recipe was logged is suggested again
  const lastAmount = (p: Pick): { initial?: number; initialCount?: number } => {
    const id = pickId(p)
    for (let i = foodLog.length - 1; i >= 0; i--) {
      const e = foodLog[i]
      if ((e.ref.kind === 'food' ? e.ref.food.id : e.ref.id) !== id) continue
      return e.portion ? { initial: e.portion.g, initialCount: e.portion.n } : { initial: e.grams }
    }
    return {}
  }
  const toggleFav = (p: Pick) => {
    haptic()
    const id = pickId(p)
    const has = favIds.has(id)
    // products from the online search are kept locally so the favourite works offline
    if (!has && p.kind === 'food' && p.food.source === 'off') saveFood(p.food)
    saveSettings({ ...settings, favFoods: has ? [...favIds].filter((x) => x !== id) : [...favIds, id] })
  }
  const favs = useMemo(() => {
    const out: Pick[] = []
    for (const id of settings.favFoods ?? []) {
      const r = recipes.find((x) => x.id === id)
      if (r) { if (!noRecipes) out.push({ kind: 'recipe', recipe: r }); continue }
      const f = foods.find((x) => x.id === id) ?? BASICS.find((x) => x.id === id) ?? MCDONALDS.find((x) => x.id === id)
        ?? foodLog.find((e) => e.ref.kind === 'food' && e.ref.food.id === id)?.ref as { kind: 'food'; food: Food } | undefined
      if (f) out.push({ kind: 'food', food: 'food' in f ? f.food : f })
    }
    return out
  }, [settings.favFoods, recipes, foods, foodLog, noRecipes])

  const term = q.trim().toLowerCase()
  const local = useMemo(() => {
    if (!term) return []
    const words = term.split(/\s+/)
    const hit = (s: string) => words.every((w) => s.toLowerCase().includes(w))
    const note = (id: string) => ' ' + (notes[id] ?? '')
    const out: Pick[] = []
    if (!noRecipes) for (const r of recipes) if (hit(r.name + note(r.id))) out.push({ kind: 'recipe', recipe: r })
    for (const f of foods) if (hit(f.name + ' ' + (f.brand ?? '') + note(f.id))) out.push({ kind: 'food', food: withOverride(f) })
    for (const f of BASICS) if (hit(f.name + note(f.id))) out.push({ kind: 'food', food: f })
    // McDonald's Österreich (official values, src/data/mcdonalds.ts): found by name or by "mcdonalds"
    for (const f of MCDONALDS) if (hit(f.name + " McDonald's McDonalds Mc Donalds Mäci" + note(f.id))) out.push({ kind: 'food', food: f })
    // eaten foods that are only in the diary (e.g. from the AI) can be found by their note too
    for (const id of Object.keys(notes)) {
      if (out.some((p) => pickId(p) === id) || !hit(note(id))) continue
      const e = foodLog.find((x) => x.ref.kind === 'food' && x.ref.food.id === id)
      if (e && e.ref.kind === 'food') out.push({ kind: 'food', food: e.ref.food })
    }
    return out.slice(0, 30)
  }, [term, recipes, foods, noRecipes, notes, foodLog])

  useEffect(() => {
    ctrl.current?.abort()
    setRemote([])
    if (term.length < 3) { setLoading(false); return }
    const c = new AbortController()
    ctrl.current = c
    setLoading(true)
    const t = setTimeout(() => {
      offSearch(term, c.signal)
        .then((r) => {
          setRemote(r); setOffline(false)
          // then the missing values; products that really have none move to the end
          offFillValues(r, c.signal).then((f) => { if (!c.signal.aborted) setRemote(f) }).catch(() => { /* keep the plain list */ })
        })
        .catch((e) => { if ((e as Error).name !== 'AbortError') setOffline(true) })
        .finally(() => { if (!c.signal.aborted) setLoading(false) })
    }, 450)
    return () => { clearTimeout(t); c.abort() }
  }, [term])

  const openProduct = async (code: string, fallbackName?: string) => {
    const known = foods.find((f) => f.barcode === code)
    if (known) { setChosen({ kind: 'food', food: withOverride(known) }); return }
    setBusy(code)
    try {
      const f = await offProduct(code)
      if (f) setChosen({ kind: 'food', food: withOverride(f) })
      else setMissing({ code, name: fallbackName })
    } catch {
      setOffline(true)
    } finally {
      setBusy(null)
    }
  }

  const list = term ? local : recents
  return createPortal(
    <div className="fullsheet">
      <div className="fullsheet-head">
        <button className="icon-btn" onClick={onClose} aria-label={tr('Schließen', 'Close')}><Icon.back /></button>
        <div className="grow" style={{ fontWeight: 700, fontSize: 18 }}>{title}</div>
        <button className={'btn btn-ghost btn-sm nut-fav-btn' + (view === 'favs' ? ' on' : '')} onClick={() => { haptic(); setQ(''); setView(view === 'favs' ? 'recent' : 'favs') }} aria-label={tr('Favoriten', 'Favourites')}>
          <HeartIcon on={view === 'favs'} />
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setCustom({})}>{tr('Eigenes', 'Custom')}</button>
      </div>
      <div className="nut-search">
        <input className="input" placeholder={tr('Lebensmittel, Marke oder Rezept', 'Food, brand or recipe')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <Tap className="nut-scan" onClick={() => setScan(true)} aria-label={tr('Barcode scannen', 'Scan barcode')}><ScanIcon /></Tap>
      </div>

      <div className="fullsheet-body">
        {!term && !noRecipes && view !== 'favs' && (
          <div className="segmented" style={{ marginBottom: 10 }}>
            <button className={view === 'recent' ? 'on' : ''} onClick={() => setView('recent')}>{tr('Zuletzt', 'Recent')}</button>
            <button className={view === 'recipes' ? 'on' : ''} onClick={() => setView('recipes')}>{tr('Rezepte', 'Recipes')}</button>
          </div>
        )}
        {!term && view === 'favs' ? (
          <>
            <div className="eyebrow" style={{ margin: '2px 2px 6px' }}>{tr('Favoriten', 'Favourites')}</div>
            {favs.length === 0 && <div className="faint" style={{ fontSize: 13, padding: '6px 2px' }}>{tr('Noch keine Favoriten – tipp bei einem Lebensmittel auf das Herz.', 'No favourites yet – tap the heart on a food.')}</div>}
            {favs.map((p) => <FavRow key={pickId(p)} p={p} fav onFav={() => toggleFav(p)} onClick={() => setChosen(p)} />)}
          </>
        ) : !term && view === 'recipes' && !noRecipes ? (
          <>
            {recipes.map((r) => (
              <div key={r.id} className="nut-pick-row">
                <PickRow p={{ kind: 'recipe', recipe: r }} onClick={() => setChosen({ kind: 'recipe', recipe: r })} />
                <button className="nut-edit" onClick={() => setEditRecipe(r)} aria-label={tr(`${r.name} bearbeiten`, `Edit ${r.name}`)}>{tr('Bearbeiten', 'Edit')}</button>
              </div>
            ))}
            <button className="btn btn-ghost btn-block" style={{ marginTop: 12 }} onClick={() => setEditRecipe('new')}><Icon.plus /> {tr('Neues Rezept', 'New recipe')}</button>
          </>
        ) : (
          <>
            {!term && recents.length === 0 && <div className="faint" style={{ fontSize: 13, padding: '6px 2px' }}>{tr('Noch nichts eingetragen – suchen oder Barcode scannen.', 'Nothing logged yet – search or scan a barcode.')}</div>}
            {list.map((p) => (
              <FavRow key={pickId(p)} p={p} fav={favIds.has(pickId(p))} onFav={() => toggleFav(p)} onClick={() => setChosen(p)} />
            ))}
          </>
        )}
        {term && onPickMany && term.length >= 3 && (
          <button className="ai-row" onClick={() => requireAi() && setAiText(q.trim())}>
            <span className="ai-spark" aria-hidden="true">✦</span>
            <div className="grow">
              <div className="nut-entry-name">{tr('Mit KI eintragen', 'Log with AI')}</div>
              <div className="faint" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tr(`„${q.trim()}“ – auch mehrere Sachen mit Mengen`, `“${q.trim()}” – several items with amounts too`)}</div>
            </div>
          </button>
        )}
        {term && (
          <>
            <div className="eyebrow" style={{ margin: '14px 2px 6px', display: 'flex', justifyContent: 'space-between' }}>
              <span>{tr('Produkte', 'Products')}</span><span className="faint">{loading ? tr('suche…', 'searching…') : offline ? 'offline' : 'Open Food Facts'}</span>
            </div>
            {term.length < 3 && <div className="faint" style={{ fontSize: 13, padding: '4px 2px' }}>{tr('Ab 3 Buchstaben wird online gesucht', 'Online search starts at 3 letters')}</div>}
            {/* products without nutrition values come last, marked so they don't have to be opened to find out */}
            {remote.map((h) => (
              <button key={h.code} className={'nut-pick' + (h.none ? ' nut-pick-novalues' : '')} onClick={() => openProduct(h.code, h.name)} disabled={busy === h.code}>
                <div className="grow">
                  <div className="nut-entry-name">{h.name}</div>
                  <div className="faint" style={{ fontSize: 12 }}>{h.brand ?? ''}{h.none && <span className="nut-novalues">{h.brand ? ' · ' : ''}{tr('keine Nährwerte', 'no nutrition values')}</span>}</div>
                </div>
                <span className="faint num" style={{ fontSize: 13 }}>{busy === h.code ? '…' : (overrideKcal(h.code) ?? h.kcal) != null ? `${Math.round(overrideKcal(h.code) ?? h.kcal!)} kcal` : ''}</span>
              </button>
            ))}
            {!loading && !offline && term.length >= 3 && remote.length === 0 && <div className="faint" style={{ fontSize: 13, padding: '4px 2px' }}>{tr('Nichts gefunden – „Eigenes“ anlegen.', 'Nothing found – create a “Custom” one.')}</div>}
          </>
        )}
      </div>

      {scan && (
        <Scanner
          // opened via the scan button: cancelling goes straight back
          onClose={() => { setScan(false); if (startScan && !missing) onClose() }}
          onCode={(code) => { setScan(false); openProduct(code) }}
        />
      )}
      {busy && !scan && <div className="nut-loading">{tr('Produkt wird geladen…', 'Loading product…')}</div>}
      {aiText && onPickMany && (
        <FoodPhoto
          source={{ kind: 'text', text: aiText, known }}
          onClose={() => setAiText(null)}
          onAdd={(items) => { setAiText(null); onPickMany(items) }}
        />
      )}
      {editRecipe && <RecipeEditor recipe={editRecipe === 'new' ? null : editRecipe} onClose={() => setEditRecipe(null)} />}
      {missing && (
        <Sheet onClose={() => setMissing(null)}>
          <h3>{tr('Produkt nicht gefunden', 'Product not found')}</h3>
          <p className="faint" style={{ fontSize: 13 }}>
            {missing.name ? tr(`„${missing.name}“ hat noch keine Nährwerte.`, `“${missing.name}” has no nutrition values yet.`) : tr('Diesen Barcode kennt die Datenbank noch nicht.', 'The database does not know this barcode yet.')} {tr('Leg es einmal an – danach erkennt VIS es beim Scannen automatisch.', 'Create it once – after that VIS recognises it when scanning.')}
          </p>
          <p className="faint num" style={{ fontSize: 12, marginTop: 4 }}>Barcode {missing.code}</p>
          <Tap className="btn btn-chrome btn-block" style={{ marginTop: 16 }} onClick={() => { setCustom({ barcode: missing.code, name: missing.name }); setMissing(null) }}>{tr('Produkt anlegen', 'Create product')}</Tap>
          <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => { setMissing(null); setScan(true) }}>{tr('Erneut scannen', 'Scan again')}</button>
        </Sheet>
      )}
      {chosen && (
        <AmountSheet
          pick={chosen} onClose={() => setChosen(null)} onDone={(g, portion) => { onPick(chosen, g, portion); setChosen(null) }}
          noteId={pickId(chosen)}
          {...lastAmount(chosen)}
          extra={chosen.kind === 'food' && chosen.food.source !== 'basic' ? (
            <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => setEditing(chosen.food)}>{tr('Nährwerte bearbeiten', 'Edit nutrition values')}</button>
          ) : undefined}
        />
      )}
      {editing && (
        <CustomFoodSheet
          initial={{}} edit={editing}
          onClose={() => setEditing(null)}
          onSave={(f) => { updateFood(f, editing); setEditing(null); setChosen({ kind: 'food', food: f }) }}
        />
      )}
      {custom && (
        <CustomFoodSheet
          initial={custom}
          onClose={() => setCustom(null)}
          onSave={(f) => { saveFood(f); setCustom(null); setChosen({ kind: 'food', food: f }) }}
        />
      )}
    </div>,
    document.body,
  )
}

function PickRow({ p, onClick }: { p: Pick; onClick: () => void }) {
  const f = pickFood(p)
  const sub = p.kind === 'recipe' ? tr('Rezept', 'Recipe') : p.food.brand ?? (p.food.source === 'basic' ? tr('Grundnahrungsmittel', 'Basic food') : p.food.source === 'custom' ? tr('Eigenes', 'Custom') : '')
  return (
    <button className="nut-pick" onClick={onClick}>
      <div className="grow">
        <div className="nut-entry-name">{pickName(p)}</div>
        <div className="faint" style={{ fontSize: 12 }}>{sub}</div>
      </div>
      {/* recipes: the whole dish (per 100 g alone looked far too low); foods: per 100 g */}
      {p.kind === 'recipe' ? (
        <span className="faint num" style={{ fontSize: 13, textAlign: 'right' }}>
          {fmtInt(recipeTotal(p.recipe).kcal)} kcal
          <span style={{ display: 'block', fontSize: 11 }}>{Math.round(f.kcal)} / 100 g</span>
        </span>
      ) : (
        <span className="faint num" style={{ fontSize: 13 }}>{Math.round(f.kcal)} kcal</span>
      )}
    </button>
  )
}

/** a pick row with a heart to (un)mark it as favourite */
function FavRow({ p, fav, onFav, onClick }: { p: Pick; fav: boolean; onFav: () => void; onClick: () => void }) {
  return (
    <div className="nut-pick-row">
      <PickRow p={p} onClick={onClick} />
      <button className={'nut-heart' + (fav ? ' on' : '')} onClick={onFav} aria-label={fav ? tr('Aus Favoriten entfernen', 'Remove from favourites') : tr('Zu Favoriten', 'Add to favourites')}>
        <HeartIcon on={fav} />
      </button>
    </div>
  )
}

function HeartIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z" />
    </svg>
  )
}

/** days in a row with at least 70 % of the day's calorie target eaten */
export function eatStreak(foodLog: FoodEntry[], phases: Phase[]) {
  const kcal = new Map<string, number>()
  for (const e of foodLog) kcal.set(e.date, (kcal.get(e.date) ?? 0) + e.kcal)
  const reached = (d: string) => {
    const target = kcalTarget(phases, d)
    return !!target && (kcal.get(d) ?? 0) >= target * 0.7
  }
  const t = today()
  const todayDone = reached(t)
  // today still open: the streak up to yesterday stays alive until the day is over
  let d = todayDone ? t : addDays(t, -1)
  let n = 0
  while (reached(d) && n < 3650) { n++; d = addDays(d, -1) }
  return { days: n, todayDone, hasTarget: !!kcalTarget(phases, t) }
}

function EatStreak() {
  const { foodLog, phases } = useStore()
  const s = useMemo(() => eatStreak(foodLog, phases), [foodLog, phases])
  const [info, setInfo] = useState(false)
  if (!s.hasTarget) return null
  return (
    <>
      <button className={'nut-streak' + (s.todayDone ? ' on' : '') + (s.days === 0 ? ' zero' : '')} onClick={() => { haptic(); setInfo(true) }}
        aria-label={tr(`Ess-Streak: ${s.days} Tage`, `Eating streak: ${s.days} days`)}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 2.5c.6 3.2 4.8 5.6 4.8 10.4A4.8 4.8 0 0 1 12 17.7a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.4 2.1-4.6.2 1.5.9 2.6 2 3.1C10.8 8.7 11.2 5.3 12 2.5Z" fill="currentColor" /><path d="M8 20.5h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <b className="num">{s.days}</b>
      </button>
      {info && (
        <Sheet onClose={() => setInfo(false)}>
          <h3>{tr('Ess-Streak', 'Eating streak')}</h3>
          <div className="nut-streak-big num">{s.days}<span>{s.days === 1 ? tr('Tag', 'day') : tr('Tage', 'days')}</span></div>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
            {tr('Ein Tag zählt, wenn du mindestens 70 % deines Kalorienziels einträgst. Verpasst du einen Tag, beginnt der Streak von vorn.', 'A day counts when you log at least 70 % of your calorie target. Miss a day and the streak starts over.')}
          </p>
          <div className="hint" style={{ marginTop: 12 }}>
            <span>{s.todayDone ? tr('Heute schon geschafft ✓', 'Done for today ✓') : tr('Heute noch offen – trag bis Mitternacht 70 % deines Ziels ein, dann geht der Streak weiter.', 'Still open today – log 70 % of your target before midnight to keep it going.')}</span>
          </div>
        </Sheet>
      )}
    </>
  )
}

/**
 * One diary entry. Swipe it to the right and a "⋯" button appears on the left
 * (copy to today, edit); tapping the entry opens it as before.
 */
const MORE_W = 64
function EntryRow({ e, onOpen, open, onSwipe, onMore }: {
  e: FoodEntry; onOpen: () => void; open: boolean; onSwipe: (open: boolean) => void; onMore: () => void
}) {
  const [dx, setDx] = useState<number | null>(null) // while dragging
  const drag = useRef<{ x: number; y: number; dir: 'h' | 'v' | null; moved: boolean } | null>(null)
  const x = dx ?? (open ? MORE_W : 0)
  return (
    <div className="nut-swipe">
      <button className="nut-swipe-more" onClick={onMore} tabIndex={open ? 0 : -1} aria-label={tr('Mehr', 'More')}><Icon.more /></button>
      <button
        className="nut-entry"
        style={{ transform: x ? `translateX(${x}px)` : undefined, transition: dx == null ? 'transform .22s cubic-bezier(.2,.9,.3,1)' : 'none' }}
        onPointerDown={(ev) => { drag.current = { x: ev.clientX, y: ev.clientY, dir: null, moved: false } }}
        onPointerMove={(ev) => {
          const d = drag.current
          if (!d) return
          const mx = ev.clientX - d.x, my = ev.clientY - d.y
          if (!d.dir) {
            if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) { d.dir = 'h'; ev.currentTarget.setPointerCapture(ev.pointerId) }
            else if (Math.abs(my) > 8) d.dir = 'v'
          }
          if (d.dir === 'h') { d.moved = true; setDx(Math.max(0, Math.min(MORE_W + 24, (open ? MORE_W : 0) + mx))) }
        }}
        onPointerUp={() => {
          const d = drag.current
          if (d?.dir === 'h' && dx != null) {
            const o = dx > MORE_W / 2
            if (o !== open) haptic()
            onSwipe(o)
          }
          setDx(null)
        }}
        onPointerCancel={() => { drag.current = null; setDx(null) }}
        onClick={() => {
          const moved = drag.current?.moved
          drag.current = null
          if (moved) return
          if (open) onSwipe(false)
          else onOpen()
        }}
      >
        <div className="grow">
          <div className="nut-entry-name">{e.name}</div>
          <div className="faint num" style={{ fontSize: 12 }}>{e.at.slice(11, 16)} · {fmtG(e.grams)} g · {fmtG(e.p)} {tr('E', 'P')} · {fmtG(e.c)} {tr('K', 'C')} · {fmtG(e.f)} F</div>
        </div>
        <span className="num">{fmtInt(e.kcal)}</span>
      </button>
    </div>
  )
}

/** Amount in grams with quick chips; live macros. */
// portions on the flat wheel: halves up to 5, then whole ones
const PORTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10]

function AmountSheet({ pick, onClose, onDone, initial, initialCount = 1, action = tr('Hinzufügen', 'Add'), extra, heart, noteId }: {
  pick: Pick
  onClose: () => void
  /** total grams; `portion` when more or less than one portion was chosen */
  onDone: (grams: number, portion?: { g: number; n: number }) => void
  /** grams of one portion */
  initial?: number
  initialCount?: number
  action?: string
  extra?: React.ReactNode
  /** shown next to the title, e.g. the favourite heart */
  heart?: React.ReactNode
  /** food / recipe id the own note belongs to */
  noteId?: string | null
}) {
  const food = pickFood(pick)
  const chips = useMemo(() => {
    const c: { label: string; g: number }[] = []
    if (pick.kind === 'recipe') {
      const w = recipeWeight(pick.recipe)
      c.push({ label: '¼', g: w / 4 }, { label: '⅓', g: w / 3 }, { label: '½', g: w / 2 }, { label: tr('Ganz', 'Whole'), g: w })
    } else {
      if (food.serving) c.push({ label: food.serving.label, g: food.serving.g })
      for (const g of [50, 100, 150, 200, 250]) c.push({ label: `${g} g`, g })
    }
    return c
  }, [pick, food])
  const [text, setText] = useState(() => String(Math.round(initial ?? (food.serving?.g ?? (pick.kind === 'recipe' ? recipeWeight(pick.recipe) / 2 : 100)))))
  const [n, setN] = useState(initialCount)
  const one = Math.max(0, Number(text.replace(',', '.')) || 0)
  const grams = Math.round(one * n * 10) / 10
  const m: Macros = forGrams(food, grams)
  const fmtN = (x: number) => (x === 0.5 ? '½' : Number.isInteger(x) ? String(x) : `${Math.floor(x)}½`)
  return (
    <Sheet onClose={onClose}>
      <div className="nut-amount-head">
        <h3 style={{ paddingRight: 8 }}>{pickName(pick)}</h3>
        {heart}
      </div>
      {noteId && <FoodNote id={noteId} />}
      <p className="faint num" style={{ fontSize: 13 }}>
        {tr('pro 100 g', 'per 100 g')}: {Math.round(food.kcal)} kcal · {fmtG(food.p)} {tr('E', 'P')} · {fmtG(food.c)} {tr('K', 'C')} · {fmtG(food.f)} F
      </p>
      {/* how many: × portions on a flat wheel, the chips and the field are one portion */}
      <div className="nut-portion-cap">
        <span>{tr('Anzahl', 'Portions')}</span>
        <b className="num">{n === 1 ? tr('1 Portion', '1 portion') : `${fmtN(n)} × ${fmtG(one)} g = ${fmtG(grams)} g`}</b>
      </div>
      <HWheel values={PORTIONS} value={n} onChange={setN} format={(x) => `${fmtN(x)}×`} />
      <div className="chips" style={{ margin: '8px -18px 0', padding: '2px 18px 4px' }}>
        {chips.map((c) => <button key={c.label} className={'chip' + (Math.round(c.g) === Math.round(one) ? ' on' : '')} onClick={() => setText(String(Math.round(c.g)))}>{c.label}</button>)}
      </div>
      <div className="nut-amount">
        <input className="field num" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} />
        <span className="muted">g</span>
      </div>
      <div className="grid-3 nut-sum">
        <div><b className="num">{fmtInt(m.kcal)}</b><span>kcal</span></div>
        <div><b className="num">{fmtG(m.p)}</b><span>{tr('Eiweiß', 'Protein')}</span></div>
        <div><b className="num">{fmtG(m.c)} / {fmtG(m.f)}</b><span>{tr('KH / Fett', 'Carbs / fat')}</span></div>
      </div>
      {extra}
      <Tap className="btn btn-chrome btn-block" style={{ marginTop: 14 }} onClick={() => grams > 0 && onDone(grams, n !== 1 ? { g: one, n } : undefined)}>{action}</Tap>
    </Sheet>
  )
}

/**
 * The user's own note on a food or recipe (only on this account), e.g. "Toast" on
 * an American sandwich bread: the search and the AI then find it by that word.
 */
function FoodNote({ id }: { id: string }) {
  const store = useStore()
  const saved = store.settings.foodNotes?.[id] ?? ''
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(saved)
  const save = () => {
    const v = text.trim().slice(0, 120)
    const notes = { ...(store.settings.foodNotes ?? {}) }
    if (v) notes[id] = v
    else delete notes[id]
    if (v !== saved) store.saveSettings({ ...store.settings, foodNotes: notes })
    setOpen(false)
  }
  if (open) {
    return (
      <form className="nut-note-edit" onSubmit={(e) => { e.preventDefault(); save() }}>
        <input className="input" autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={save} maxLength={120}
          placeholder={tr('z. B. Toast – so findet dich die Suche und die KI', 'e.g. toast – how search and AI find it')} />
      </form>
    )
  }
  return (
    <button className={'nut-note' + (saved ? ' has' : '')} onClick={() => { setText(saved); setOpen(true) }}>
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /></svg>
      {saved ? saved : tr('Notiz hinzufügen', 'Add a note')}
    </button>
  )
}

/**
 * Saves an edited food and puts the new values everywhere it was used: every
 * diary entry with it is recalculated, recipes get the new values too.
 */
const toastCorrection = () => window.dispatchEvent(new CustomEvent('vis-toast', { detail: tr('Geändert – und zur Prüfung für alle gesendet', 'Changed – and sent for review for everyone') }))

function useUpdateFood() {
  const store = useStore()
  return (f: Food, before?: Food) => {
    store.saveFood(f)
    // a database product: the change applies here at once and goes to the owner as a request
    if (before) sendCorrection(before, f).then((sent) => sent && toastCorrection()).catch(() => {})
    for (const e of store.foodLog) {
      if (e.ref.kind === 'food' && e.ref.food.id === f.id) store.saveFoodEntry({ ...e, name: f.name, ref: { kind: 'food', food: f }, ...forGrams(f, e.grams) })
    }
    for (const r of store.recipes) {
      if (r.items.some((it) => it.food.id === f.id)) store.saveRecipe({ ...r, items: r.items.map((it) => (it.food.id === f.id ? { ...it, food: f } : it)) })
    }
  }
}

function EntrySheet({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const store = useStore()
  const updateFood = useUpdateFood()
  const [editFood, setEditFood] = useState<Food | null>(null)
  const rec = entry.ref.kind === 'recipe' ? store.recipes.find((r) => r.id === (entry.ref as { id: string }).id) : null
  const pick: Pick = entry.ref.kind === 'food'
    ? { kind: 'food', food: entry.ref.food }
    : rec ? { kind: 'recipe', recipe: rec }
      // recipe was deleted: keep its values as a plain food
      : { kind: 'food', food: { id: 'x', name: entry.name, source: 'custom', ...forGrams(entry, 100 * 100 / entry.grams / 100) } }
  // heart: mark what was eaten as a favourite right from the diary
  const favId = pick.kind === 'recipe' ? pick.recipe.id : pick.food.id !== 'x' ? pick.food.id : null
  const fav = !!favId && (store.settings.favFoods ?? []).includes(favId)
  const toggleFav = () => {
    if (!favId) return
    haptic()
    // products from the online search are kept locally so the favourite works offline
    if (!fav && pick.kind === 'food' && pick.food.source === 'off' && !store.foods.some((f) => f.id === favId)) store.saveFood(pick.food)
    const list = store.settings.favFoods ?? []
    store.saveSettings({ ...store.settings, favFoods: fav ? list.filter((x) => x !== favId) : [...list, favId] })
  }
  return (
    <AmountSheet
      pick={pick}
      noteId={favId}
      heart={favId ? (
        <button className={'nut-heart' + (fav ? ' on' : '')} onClick={toggleFav} aria-label={fav ? tr('Aus Favoriten entfernen', 'Remove from favourites') : tr('Zu Favoriten', 'Add to favourites')}>
          <HeartIcon on={fav} />
        </button>
      ) : undefined}
      initial={entry.portion?.g ?? entry.grams}
      initialCount={entry.portion?.n ?? 1}
      action={tr('Speichern', 'Save')}
      onClose={onClose}
      onDone={(g, portion) => {
        const { portion: _old, ...rest } = entry // eslint-disable-line @typescript-eslint/no-unused-vars
        store.saveFoodEntry({ ...rest, grams: g, ...forGrams(pickFood(pick), g), ...(portion ? { portion } : {}) })
        onClose()
      }}
      extra={
        <>
          {entry.ref.kind === 'food' && (
            <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => setEditFood(store.foods.find((x) => x.id === (entry.ref as { food: Food }).food.id) ?? (entry.ref as { food: Food }).food)}>
              {tr('Nährwerte bearbeiten', 'Edit nutrition values')}
            </button>
          )}
          <button className="btn btn-danger btn-block" style={{ marginTop: 10 }} onClick={() => { store.deleteFoodEntry(entry.id); onClose() }}>{tr('Eintrag löschen', 'Delete entry')}</button>
          {editFood && (
            <CustomFoodSheet
              initial={{}} edit={editFood}
              onClose={() => setEditFood(null)}
              onSave={(f) => { updateFood(f, editFood); setEditFood(null); onClose() }}
            />
          )}
        </>
      }
    />
  )
}

function CustomFoodSheet({ initial, edit, onClose, onSave }: {
  initial: { barcode?: string; name?: string }
  /** an existing food: the sheet edits it (same id) instead of creating a new one */
  edit?: Food
  onClose: () => void
  onSave: (f: Food) => void
}) {
  const fmt = (x: number | undefined) => (x == null ? '' : decStr(Math.round(x * 10) / 10))
  const [v, setV] = useState(edit
    ? { name: edit.name, brand: edit.brand ?? '', kcal: String(Math.round(edit.kcal)), p: fmt(edit.p), c: fmt(edit.c), f: fmt(edit.f), serving: edit.serving ? String(Math.round(edit.serving.g)) : '' }
    : { name: initial.name ?? '', brand: '', kcal: '', p: '', c: '', f: '', serving: '' })
  // front of the pack: the AI reads product name and brand
  const front = useRef<HTMLInputElement>(null)
  const [readingFront, setReadingFront] = useState(false)
  const readFront = async (file: File) => {
    setReadingFront(true)
    setLabelMsg(null)
    try {
      const d = await foodAi({ mode: 'front', image: await shrink(file, 1024), mediaType: 'image/jpeg' })
      if (!d?.found || !(d.name || d.brand)) throw new Error(tr('Kein Produkt erkannt – die Vorderseite gerade und nah fotografieren.', 'No product recognised – photograph the front straight and close.'))
      setV((cur) => ({ ...cur, name: d.name || cur.name, brand: d.brand || cur.brand }))
      setLabelMsg(tr('Name und Marke eingetragen – jetzt noch die Nährwerttabelle.', 'Name and brand filled in – now the nutrition label.'))
      haptic(true)
    } catch (e) {
      setLabelMsg((e as Error).message)
    } finally {
      setReadingFront(false)
    }
  }
  const num = (s: string) => Math.max(0, Number(s.replace(',', '.')) || 0)
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value })
  const ok = v.name.trim() && num(v.kcal) > 0
  const label = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [labelMsg, setLabelMsg] = useState<string | null>(null)
  const readLabel = async (file: File) => {
    setReading(true)
    setLabelMsg(null)
    try {
      // labels have small print: a bit more resolution than meal photos
      const d = await foodAi({ mode: 'label', image: await shrink(file, 1400), mediaType: 'image/jpeg' })
      if (!d?.found) throw new Error(tr('Keine Nährwerttabelle erkannt – näher ran und gerade fotografieren.', 'No nutrition label recognised – get closer and shoot it straight.'))
      const n = (x: unknown) => (Number(x) > 0 ? decStr(Math.round(Number(x) * 10) / 10) : '0')
      setV((cur) => ({
        name: cur.name || d.name || '', brand: cur.brand || d.brand || '',
        kcal: String(Math.round(Number(d.kcal) || 0)), p: n(d.protein), c: n(d.carbs), f: n(d.fat),
        serving: Number(d.serving) > 0 ? String(Math.round(Number(d.serving))) : cur.serving,
      }))
      setLabelMsg(tr('Abgelesen – kurz mit der Packung vergleichen.', 'Read – quickly compare with the pack.'))
      haptic(true)
    } catch (e) {
      setLabelMsg((e as Error).message)
    } finally {
      setReading(false)
    }
  }
  return (
    <Sheet onClose={onClose}>
      <h3>{edit ? tr('Lebensmittel bearbeiten', 'Edit food') : tr('Eigenes Lebensmittel', 'Custom food')}</h3>
      {initial.barcode && <p className="faint" style={{ fontSize: 13 }}>{tr(`Barcode ${initial.barcode} ist noch unbekannt – einmal anlegen, dann erkennt VIS ihn.`, `Barcode ${initial.barcode} is still unknown – create it once, then VIS recognises it.`)}</p>}
      <div className="grid-2" style={{ marginTop: 10 }}>
        <Tap className="btn btn-ghost btn-block nut-photo-btn" onClick={() => !readingFront && requireAi() && front.current?.click()}>
          <CameraIcon /> {readingFront ? tr('Wird gelesen…', 'Reading…') : tr('Vorderseite', 'Front')}
        </Tap>
        <Tap className="btn btn-ghost btn-block nut-photo-btn" onClick={() => !reading && requireAi() && label.current?.click()}>
          <CameraIcon /> {reading ? tr('Wird abgelesen…', 'Reading…') : tr('Nährwerte', 'Nutrition')}
        </Tap>
      </div>
      <div className="faint" style={{ fontSize: 12, marginTop: 6, textAlign: 'center' }}>{tr('Vorderseite = Name und Marke · Nährwerte = die Tabelle', 'Front = name and brand · Nutrition = the table')}</div>
      <input ref={front} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) readFront(f); e.target.value = '' }} />
      <input ref={label} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) readLabel(f); e.target.value = '' }} />
      {labelMsg && <div className="hint"><span>{labelMsg}</span></div>}
      <label className="lbl">Name</label>
      <input className="input" value={v.name} onChange={set('name')} placeholder={tr('z. B. Proteinriegel', 'e.g. protein bar')} />
      <label className="lbl">{tr('Marke (optional)', 'Brand (optional)')}</label>
      <input className="input" value={v.brand} onChange={set('brand')} />
      <label className="lbl">{tr('Pro 100 g', 'Per 100 g')}</label>
      <div className="grid-2">
        <input className="input num" inputMode="decimal" placeholder="kcal" value={v.kcal} onChange={set('kcal')} />
        <input className="input num" inputMode="decimal" placeholder={tr('Eiweiß g', 'Protein g')} value={v.p} onChange={set('p')} />
        <input className="input num" inputMode="decimal" placeholder={tr('Kohlenhydrate g', 'Carbs g')} value={v.c} onChange={set('c')} />
        <input className="input num" inputMode="decimal" placeholder={tr('Fett g', 'Fat g')} value={v.f} onChange={set('f')} />
      </div>
      <label className="lbl">{tr('Portion in g (optional)', 'Serving in g (optional)')}</label>
      <input className="input num" inputMode="decimal" value={v.serving} onChange={set('serving')} placeholder={tr('z. B. 45', 'e.g. 45')} />
      <button
        className="btn btn-chrome btn-block" style={{ marginTop: 16 }} disabled={!ok}
        onClick={() => onSave({
          id: edit?.id ?? 'c-' + uid(), name: v.name.trim(), brand: v.brand.trim() || undefined,
          kcal: num(v.kcal), p: num(v.p), c: num(v.c), f: num(v.f), source: 'custom',
          ...(edit?.barcode || initial.barcode ? { barcode: edit?.barcode ?? initial.barcode } : {}),
          ...(num(v.serving) > 0 ? { serving: { label: tr('1 Portion', '1 serving'), g: num(v.serving) } } : {}),
        })}
      >{tr('Speichern', 'Save')}</button>
    </Sheet>
  )
}

function ScanIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
      <path d="M8 8v8M11 8v8M14 8v8M17 8v8" strokeWidth="1.4" />
    </svg>
  )
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5Z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  )
}
