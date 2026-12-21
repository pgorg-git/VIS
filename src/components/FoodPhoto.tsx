import { t } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { foodAi, shrink } from '../foodAi'
import { fmtInt, haptic, today, uid } from '../lib'
import { Num, useTween } from '../anim'
import { sportBonus } from '../activities'
import { dayTotals, fmtG, kcalTarget, macroTargets, sum, type Macros } from '../nutrition'
import { progressColors } from '../progressColors'
import { useStore } from '../store'
import type { Food } from '../types'
import { CreditPill, useCredit } from './AiCredit'
import { AiWait, HWheel, Icon, Tap } from './ui'

/**
 * AI food entry with a review list before anything is added:
 *  - photo: meal photo (+ optional description / total weight) → estimated foods (Sonnet)
 *  - text:  "2 Semmeln mit Schinken" → foods with grams (Haiku); items the user already
 *           knows (recipes, own foods, basics) keep their exact values via `known`.
 */
export interface PhotoItem { food: Food; grams: number; recipeId?: string }

/** A food the text mode may map to; `g` = whole-dish weight for recipes. */
export interface KnownFood { id: string; food: Food; recipeId?: string; g?: number; /** the user's own note, e.g. "Toast" */ note?: string }

interface Row { name: string; grams: string; per: Macros /* per gram */; food?: Food; recipeId?: string }

/** photo: `auto` starts right away with the note / weight given on the camera page */
type Source = { kind: 'photo'; file: File; note?: string; grams?: number; auto?: boolean } | { kind: 'text'; text: string; known: KnownFood[] }

interface AiItem { name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; ref?: string }

export function FoodPhoto({ source, onClose, onAdd }: { source: Source; onClose: () => void; onAdd: (items: PhotoItem[], dish?: string) => void }) {
  const photo = source.kind === 'photo' ? source.file : null
  // the first URL is made right away, so the photo is there in the very first frame (no black flash
  // between the camera page and this one); the effect owns the one used from then on
  const [url, setUrl] = useState(() => (photo ? URL.createObjectURL(photo) : ''))
  useEffect(() => {
    if (!photo) return
    const u = URL.createObjectURL(photo)
    setUrl((old) => { if (old) setTimeout(() => URL.revokeObjectURL(old), 1000); return u })
    return () => URL.revokeObjectURL(u)
  }, [photo])
  const [note, setNote] = useState(source.kind === 'photo' ? source.note ?? '' : '')
  const [weight, setWeight] = useState(source.kind === 'photo' && source.grams ? String(source.grams) : '')
  const [state, setState] = useState<'input' | 'loading' | 'result'>(source.kind === 'text' || (source.kind === 'photo' && source.auto) ? 'loading' : 'input')
  const [err, setErr] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [comment, setComment] = useState('')
  const [dish, setDish] = useState('')
  const { credit } = useCredit()
  // today's goal: the ring and bars fill up to what the whole dish has, out of the day
  const store = useStore()
  const day = today()
  const base = kcalTarget(store.phases, day)
  const goal = macroTargets(base == null ? null : base + sportBonus(store.activities, day, store.settings.sportKcal), store.weights)
  const eaten = dayTotals(store.foodLog, day).kcal

  const toRows = (items: AiItem[]): Row[] => {
    const known = source.kind === 'text' ? new Map(source.known.map((k) => [k.id, k])) : new Map<string, KnownFood>()
    return items.filter((i) => i.grams > 0).map((i) => {
      const k = i.ref ? known.get(i.ref) : undefined
      if (k) {
        // known food: keep its exact values, only take the amount from the AI
        const f = k.food
        return { name: f.name, grams: String(Math.round(i.grams)), per: { kcal: f.kcal / 100, p: f.p / 100, c: f.c / 100, f: f.f / 100 }, food: f, recipeId: k.recipeId }
      }
      return { name: i.name, grams: String(Math.round(i.grams)), per: { kcal: i.kcal / i.grams, p: i.protein / i.grams, c: i.carbs / i.grams, f: i.fat / i.grams } }
    })
  }

  const analyse = async () => {
    setErr(null)
    setState('loading')
    try {
      let data
      if (source.kind === 'text') {
        data = await foodAi({
          mode: 'text', text: source.text,
          // the user's note goes with the name, so "Toast" finds the sandwich bread it was noted on
          foods: source.known.map((k) => ({ id: k.id, name: k.food.name + (k.note ? ` – Notiz des Nutzers: ${k.note}` : ''), ...(k.g ? { g: k.g } : {}) })),
        })
      } else {
        const image = await shrink(source.file)
        const grams = Number(weight.replace(',', '.')) || undefined
        data = await foodAi({ mode: 'photo', image, mediaType: 'image/jpeg', note, grams })
      }
      const list = toRows(data?.items ?? [])
      if (!list.length) throw new Error(data?.comment || t('Kein Essen erkannt.', 'No food recognised.'))
      setRows(list)
      setComment(data?.comment ?? '')
      setDish(typeof data?.dish === 'string' ? data.dish.trim().slice(0, 60) : '')
      setState('result')
      haptic(true)
    } catch (e) {
      setErr((e as Error).message)
      setState(source.kind === 'text' ? 'result' : 'input')
    }
  }

  // text mode (and a photo from the camera page) starts right away (guarded against the dev double-mount)
  const started = useRef(false)
  useEffect(() => {
    if ((source.kind === 'text' || source.auto) && !started.current) { started.current = true; analyse() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const g = (r: Row) => Math.max(0, Number(r.grams.replace(',', '.')) || 0)
  const macros = (r: Row): Macros => ({ kcal: r.per.kcal * g(r), p: r.per.p * g(r), c: r.per.c * g(r), f: r.per.f * g(r) })
  const total = sum(rows.map(macros))
  // the gram wheel: the whole dish; turning it scales every item in proportion
  const dishG = rows.reduce((a, r) => a + g(r), 0)
  const [wheelKey, setWheelKey] = useState(0)
  const wheelVals = useMemo(() => {
    const top = Math.max(1000, Math.ceil((dishG * 3) / 100) * 100)
    return Array.from({ length: top / 10 }, (_, i) => (i + 1) * 10)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wheelKey, rows.length])
  const scaleTo = (target: number) => {
    if (!dishG || Math.abs(target - Math.round(dishG / 10) * 10) < 1) return
    const k = target / dishG
    setRows((rs) => rs.map((r) => ({ ...r, grams: String(Math.max(1, Math.round(g(r) * k))) })))
  }

  const add = () => {
    onAdd(rows.filter((r) => g(r) > 0).map((r) => ({
      grams: g(r),
      recipeId: r.recipeId,
      food: r.food ?? {
        id: 'ai-' + uid(), name: r.name, source: 'custom',
        kcal: r.per.kcal * 100, p: r.per.p * 100, c: r.per.c * 100, f: r.per.f * 100,
      },
    })), dish || undefined)
  }

  // photo from the camera page: stays full-screen under a blur, everything happens on top of it
  const over = source.kind === 'photo' && !!source.auto
  const content = (
    <>
        <div className="fullsheet-head">
          <button className="icon-btn" onClick={onClose} aria-label={t('Schließen', 'Close')}><Icon.back /></button>
          <div className="grow" style={{ fontWeight: 700, fontSize: 18 }}>{source.kind === 'photo' ? t('Foto erkennen', 'Recognise photo') : t('Mit KI eintragen', 'Log with AI')}</div>
          <CreditPill credit={credit} />
        </div>
        <div className={'fullsheet-body' + (state === 'result' && !err ? ' dish-body' : '')}>
          {url && !over && !(state === 'result' && !err) && <img className={'photo-preview' + (state === 'loading' ? ' busy' : '')} src={url} alt="" />}
          {source.kind === 'text' && <div className="ai-quote">„{source.text}“</div>}

          {source.kind === 'photo' && state === 'input' ? (
            <>
              <label className="lbl">{t('Was ist drin? (optional)', 'What is in it? (optional)')}</label>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('z. B. Reis mit Hühnerbrust, 1 EL Öl', 'e.g. rice with chicken breast, 1 tbsp oil')} />
              <label className="lbl">{t('Gewicht des ganzen Gerichts (optional)', 'Weight of the whole dish (optional)')}</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input className="input num" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="–" />
                <span className="muted">g</span>
              </div>
              <div className="hint"><span>{t('Mit Gewicht und ein paar Worten (vor allem Öl, Butter, Sauce) wird es deutlich genauer.', 'With the weight and a few words (especially oil, butter, sauce) it gets much more accurate.')}</span></div>
              {err && <div className="hint" style={{ color: 'var(--danger)' }}><span>{err}</span></div>}
              <Tap className="btn btn-chrome btn-block" style={{ marginTop: 16 }} onClick={analyse}>{t('Erkennen', 'Recognise')}</Tap>
            </>
          ) : state === 'loading' ? (
            <div className={over ? 'ai-wait-center' : undefined}><AiWait text={source.kind === 'photo' ? t('Wird erkannt…', 'Recognising…') : t('Wird zerlegt…', 'Breaking it down…')} /></div>
          ) : err ? (
            <>
              <div className="hint" style={{ color: 'var(--danger)' }}><span>{err}</span></div>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 14 }} onClick={analyse}>{t('Nochmal versuchen', 'Try again')}</button>
            </>
          ) : (
            <>
              <div className="dish-top">
                <DishRing kcal={total.kcal} target={goal.kcal} eaten={eaten} />
                <div className="nut-macros">
                  <DishBar label={t('Eiweiß', 'Protein')} v={total.p} t={goal.p} share={total.kcal ? (total.p * 4) / total.kcal : 0} />
                  <DishBar label={t('Kohlenhydrate', 'Carbs')} v={total.c} t={goal.c} share={total.kcal ? (total.c * 4) / total.kcal : 0} />
                  <DishBar label={t('Fett', 'Fat')} v={total.f} t={goal.f} share={total.kcal ? (total.f * 9) / total.kcal : 0} />
                </div>
              </div>
              <div className="dish-wheel">
                <span className="dish-wheel-l">{t('Ganzes Gericht', 'Whole dish')}</span>
                <HWheel key={wheelKey} values={wheelVals} value={Math.max(10, Math.round(dishG / 10) * 10)} onChange={scaleTo} format={(v) => `${v} g`} />
              </div>
              <div className="dish-list">
                {rows.map((r, i) => {
                  const m = macros(r)
                  return (
                    <div key={i} className="nut-entry photo-row">
                      <div className="grow">
                        <div className="nut-entry-name">{r.name}</div>
                        <div className="faint num" style={{ fontSize: 12 }}>{r.food ? (r.recipeId ? t('Rezept · ', 'recipe · ') : t('bekannt · ', 'known · ')) : ''}{fmtInt(m.kcal)} kcal · {fmtG(m.p)} {t('E', 'P')} · {fmtG(m.c)} {t('K', 'C')} · {fmtG(m.f)} F</div>
                      </div>
                      <input className="input num photo-g" inputMode="decimal" value={r.grams} onFocus={(e) => e.target.select()}
                        onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, grams: e.target.value } : x)))} onBlur={() => setWheelKey((k) => k + 1)} />
                      <span className="faint" style={{ fontSize: 13 }}>g</span>
                      <button className="photo-x" onClick={() => { setRows(rows.filter((_, j) => j !== i)); setWheelKey((k) => k + 1) }} aria-label={t(`${r.name} entfernen`, `Remove ${r.name}`)}>×</button>
                    </div>
                  )
                })}
              </div>
              <div className="dish-note faint">{comment ? comment + ' ' : ''}{source.kind === 'photo' ? t('Schätzung – Mengen bei Bedarf anpassen.', 'Estimate – adjust amounts if needed.') : t('Mengen bei Bedarf anpassen.', 'Adjust amounts if needed.')}</div>
              <Tap className="btn btn-chrome btn-block dish-add" onClick={() => rows.length && add()}>{t('Alles hinzufügen', 'Add all')}</Tap>
              {source.kind === 'photo' && <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => setState('input')}>{t('Nochmal erkennen', 'Recognise again')}</button>}
            </>
          )}
        </div>
    </>
  )

  return createPortal(
    over
      ? <div className="foodcam photo-over">
          {url && <img className="foodcam-shot" src={url} alt="" decoding="sync" />}
          <div className="photo-over-blur" />
          <div className="photo-over-ui">{content}</div>
        </div>
      : <div className="fullsheet">{content}</div>,
    document.body,
  )
}

/** The dish's kcal as a ring, filling up to its share of today's goal. */
function DishRing({ kcal, target, eaten }: { kcal: number; target: number | null; eaten: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  const raw = target ? kcal / target : 1
  const frac = useTween(Math.min(1, raw), { from: 0, ms: 900 })
  const col = progressColors(target ? raw : 0.5)
  const left = target != null ? Math.round(target - eaten - kcal) : null
  return (
    <div className="nut-ring">
      <svg viewBox="0 0 120 120" width="132" height="132">
        <defs>
          <linearGradient id="dishRing" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor={col.to} /><stop offset=".55" stopColor={col.from} /><stop offset="1" stopColor={col.to} /></linearGradient>
        </defs>
        <circle cx="60" cy="60" r={r} fill="none" style={{ stroke: 'rgba(var(--fg-rgb),.08)' }} strokeWidth="9" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="url(#dishRing)" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 60 60)" />
      </svg>
      <div className="nut-ring-txt">
        <b className="num"><Num value={kcal} format={fmtInt} /></b>
        <span className="faint">{target ? t(`von ${fmtInt(target)}`, `of ${fmtInt(target)}`) : 'kcal'}</span>
        {left != null && <span className="nut-left dish-left num">{t('danach', 'after')}<br />{left >= 0 ? t(`${fmtInt(left)} übrig`, `${fmtInt(left)} left`) : t(`${fmtInt(-left)} drüber`, `${fmtInt(-left)} over`)}</span>}
      </div>
    </div>
  )
}

/** A macro of the dish out of today's goal; without a goal, its share of the dish's kcal. */
function DishBar({ label, v, t: goal, share }: { label: string; v: number; t: number | null; share: number }) {
  const w = useTween(Math.min(100, (goal ? v / goal : share) * 100), { from: 0, ms: 800 })
  const col = goal ? progressColors(v / goal) : null
  return (
    <div className="nut-macro">
      <div className="nut-macro-top"><span>{label}</span><span className="num faint"><Num value={v} />{goal ? ` / ${goal}` : ''} g</span></div>
      <div className="track"><div className="fill" style={{ width: `${w}%`, background: col ? `linear-gradient(90deg, ${col.from}, ${col.to})` : undefined }} /></div>
    </div>
  )
}
