import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { foodAi, shrink } from '../foodAi'
import { fmtInt, haptic, uid } from '../lib'
import { fmtG, sum, type Macros } from '../nutrition'
import type { Food } from '../types'
import { CreditPill, useCredit } from './AiCredit'
import { AiWait, Icon, Tap } from './ui'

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
        <div className="fullsheet-body">
          {url && !over && <img className={'photo-preview' + (state === 'loading' ? ' busy' : '')} src={url} alt="" />}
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
              <div className="card" style={{ padding: '2px 14px', marginTop: 12 }}>
                {rows.map((r, i) => {
                  const m = macros(r)
                  return (
                    <div key={i} className="nut-entry photo-row">
                      <div className="grow">
                        <div className="nut-entry-name">{r.name}</div>
                        <div className="faint num" style={{ fontSize: 12 }}>{r.food ? (r.recipeId ? t('Rezept · ', 'recipe · ') : t('bekannt · ', 'known · ')) : ''}{fmtInt(m.kcal)} kcal · {fmtG(m.p)} {t('E', 'P')} · {fmtG(m.c)} {t('K', 'C')} · {fmtG(m.f)} F</div>
                      </div>
                      <input className="input num photo-g" inputMode="decimal" value={r.grams} onFocus={(e) => e.target.select()}
                        onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, grams: e.target.value } : x)))} />
                      <span className="faint" style={{ fontSize: 13 }}>g</span>
                      <button className="photo-x" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={t(`${r.name} entfernen`, `Remove ${r.name}`)}>×</button>
                    </div>
                  )
                })}
              </div>
              <div className="grid-3 nut-sum">
                <div><b className="num">{fmtInt(total.kcal)}</b><span>kcal</span></div>
                <div><b className="num">{fmtG(total.p)}</b><span>{t('Eiweiß', 'Protein')}</span></div>
                <div><b className="num">{fmtG(total.c)} / {fmtG(total.f)}</b><span>{t('KH / Fett', 'Carbs / fat')}</span></div>
              </div>
              {comment && <div className="hint"><span>{comment}</span></div>}
              <div className="hint"><span>{source.kind === 'photo' ? t('Schätzung – Mengen bei Bedarf anpassen.', 'Estimate – adjust amounts if needed.') : t('Mengen bei Bedarf anpassen.', 'Adjust amounts if needed.')}</span></div>
              <Tap className="btn btn-chrome btn-block" style={{ marginTop: 16 }} onClick={() => rows.length && add()}>{t('Alles hinzufügen', 'Add all')}</Tap>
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
