import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { reducedMotion } from '../anim'
import { bodyCompForecast } from '../bodyComp'
import { createPortal } from 'react-dom'
import { describe, knownFoods, runActions, sanitize, type Action } from '../coachActions'
import { STARTER_SPLIT } from '../data/starterSplit'
import { foodAi } from '../foodAi'
import { getLang, t } from '../i18n'
import { e1rm, haptic, isRealSet, localIso, today, uid, workoutSetCount, workoutVolume } from '../lib'
import { dayTotals, kcalTarget } from '../nutrition'
import { MAX_STARS, fmtMetric, nextRank, rankFor } from '../achievements'
import { useAchievements } from '../screens/Profile'
import { useStore } from '../store'
import { nextTemplate, orderedTemplates } from '../templateOrder'
import { CreditPill, useCredit } from './AiCredit'
import { useWeekScore } from './WeeklyReport'
import { Aurora, Icon } from './ui'

/**
 * VIS Coach (Ultra): a chat with Haiku that sees a compact summary of the
 * user's data and can do things in the app (templates, exercises, foods,
 * recipes, diary, weight, phase, rest timer). Every action shows up as a card
 * and only runs after a tap. The conversation stays on this device.
 */
interface Act { a: Action; done?: boolean; title?: string; detail?: string }
interface Msg { id: string; role: 'user' | 'assistant'; text: string; at?: number; failed?: boolean; actions?: Act[]; templates?: { name: string; exercises: { ref: string; sets: number }[]; saved?: boolean }[] }

const KEY = 'vis.coach.v1'
const load = (): Msg[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Msg[]
    // older answers kept template drafts in their own field
    return list.map((m) => (m.templates?.length && !m.actions ? { ...m, actions: m.templates.map((d) => ({ a: { kind: 'template', name: d.name, exercises: d.exercises } as Action, done: d.saved })), templates: undefined } : m))
  } catch { return [] }
}
const keep = (m: Msg[]) => { try { localStorage.setItem(KEY, JSON.stringify(m.slice(-30))) } catch { /* ignore */ } }

export function Coach({ onClose }: { onClose: () => void }) {
  const store = useStore()
  const week = useWeekScore(0)
  const ach = useAchievements()
  const { credit } = useCredit()
  const [msgs, setMsgs] = useState<Msg[]>(load)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  /** the answer that is being "typed" right now (id + words shown so far) */
  const [typing, setTyping] = useState<{ id: string; n: number } | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  // stay at the newest message like a real chat – unless the user scrolled up to read
  const pinned = useRef(true)
  /** messages from this visit pop in; the ones loaded from before just stand there */
  const fresh = useRef(new Set<string>())
  const toBottom = (smooth = true) => {
    const el = body.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' })
  }
  useLayoutEffect(() => { toBottom(false) }, [])
  useEffect(() => { pinned.current = true; toBottom() }, [msgs.length, busy])
  useEffect(() => { if (typing && pinned.current) toBottom(false) }, [typing])
  // the answer appears word by word, a little faster for long ones
  useEffect(() => {
    if (!typing) return
    const m = msgs.find((x) => x.id === typing.id)
    const words = m ? m.text.split(/(\s+)/).length : 0
    if (!m || typing.n >= words) { setTyping(null); return }
    const step = Math.max(1, Math.ceil(words / 90))
    const id = setTimeout(() => setTyping({ id: typing.id, n: typing.n + step }), 28)
    return () => clearTimeout(id)
  }, [typing, msgs])
  // the text box grows with the text (up to about 5 lines)
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 132) + 'px'
  }, [text])

  const name = (id: string) => store.exerciseById.get(id)?.name ?? id

  // what the coach knows: a compact summary of the user's data
  const context = useMemo(() => {
    const done = store.workouts.filter((w) => w.status === 'done')
    const phase = store.phases[store.phases.length - 1]
    const d = today()
    const eaten = dayTotals(store.foodLog, d)
    const days7 = Array.from({ length: 7 }, (_, i) => { const x = new Date(); x.setDate(x.getDate() - i - 1); return x.toISOString().slice(0, 10) })
    const logged = days7.map((x) => dayTotals(store.foodLog, x).kcal).filter((k) => k > 0)
    const since90 = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10)
    const lifts = new Map<string, { sets: number; best: number }>()
    for (const w of done) if (w.startedAt.slice(0, 10) >= since90) for (const e of w.exercises) {
      const l = lifts.get(e.exerciseId) ?? { sets: 0, best: 0 }
      for (const s of e.sets) if (isRealSet(s)) { l.sets++; l.best = Math.max(l.best, e1rm(s.weight ?? 0, s.reps ?? 0)) }
      lifts.set(e.exerciseId, l)
    }
    return JSON.stringify({
      today: d,
      name: store.settings.name || undefined,
      body: { heightCm: store.settings.heightCm, birthYear: store.settings.birthYear, sex: store.settings.sex },
      phase: phase ? { type: phase.type, since: phase.start, kcal: phase.calories } : null,
      weights: store.weights.slice(-10).map((w) => `${w.date}: ${w.kg} kg`),
      measurements: store.measurements.slice(-3).map((m) => Object.entries(m).map(([k, v]) => `${k}: ${v}`).join(', ')),
      // KFA / muscle mass estimated from the last measurement + weight trend (src/bodyComp.ts)
      bodyCompForecast: (() => {
        const f = bodyCompForecast({ measurements: store.measurements, weights: store.weights, phases: store.phases, workouts: store.workouts, today: d })
        if (!f) return null
        const s = (v: { fat: number; muscle: number | null; kg: number }) => `KFA ${v.fat} %${v.muscle != null ? `, Muskelmasse ${v.muscle} kg` : ''}, ${v.kg} kg`
        return {
          basis: `Messung ${f.base.date}, Tempo ${f.kgPerWeek} kg/Woche (${f.basis === 'trend' ? 'Gewichtstrend' : 'Phasenziel'}), ${f.trainingPerWeek} Workouts/Woche – Schätzung`,
          heute: s(f.now), ...Object.fromEntries(f.ahead.map((a) => [`in${a.weeks}Wochen`, s(a)])),
          gemessenerTrendPro4Wochen: f.measured ? `KFA ${f.measured.fatPer4w} %-Pkt.${f.measured.musclePer4w != null ? `, Muskeln ${f.measured.musclePer4w} kg` : ''}` : null,
        }
      })(),
      nutrition: { today: { kcal: Math.round(eaten.kcal), protein: Math.round(eaten.p), target: kcalTarget(store.phases, d) }, avgKcalLast7Logged: logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : null },
      weekScore: { score: week.score, workouts: week.workouts, parts: week.parts.map((p) => `${p.label} ${p.pts}/${p.max} (${p.detail})`) },
      recentWorkouts: done.slice(-8).map((w) => ({
        date: w.startedAt.slice(0, 10), name: w.name, sets: workoutSetCount(w), volumeKg: Math.round(workoutVolume(w)),
        records: store.progress.byId.get(w.id)?.prs ?? 0, progress: store.progress.byId.get(w.id)?.ups ?? 0, score: store.workoutScores.get(w.id),
        exercises: w.exercises.map((e) => name(e.exerciseId)).join(', '),
      })),
      templates: orderedTemplates(store.templates, store.settings.templateOrder).map((tp) => ({ id: tp.id, name: tp.name, exercises: tp.exercises.map((e) => `${e.exerciseId} ×${e.sets}`).join(', ') })),
      templatesNote: 'in dieser Reihenfolge (Rhythmus); als Nächstes: ' + (nextTemplate(orderedTemplates(store.templates, store.settings.templateOrder), store.workouts)?.name ?? '-'),
      diaryToday: store.foodLog.filter((e) => e.date === d).map((e) => `${e.meal}: ${Math.round(e.grams)} g ${e.name} (${Math.round(e.kcal)} kcal)`),
      recipes: store.recipes.map((r) => r.name),
      restSec: store.settings.restSec,
      achievements: (() => {
        // rank, stars and every achievement with its next tier, so the coach can say which ones are closest
        const total = ach.reduce((n, a) => n + a.stars, 0)
        const nr = nextRank(total)
        const group = (d: (typeof ach)[number]['def']) => (d.fun ? 'Just for fun' : d.body ? 'Kraft & Körper' : d.prog ? 'Rekorde & Fortschritt' : d.score ? 'Scores & Features' : d.muscle ? 'Muskeln' : 'Achievements (zählt für Shōgun)')
        const core = ach.filter((a) => !a.def.fun && !a.def.body && !a.def.prog && !a.def.score && !a.def.muscle)
        return {
          rank: rankFor(total).name, stars: total, maxStars: MAX_STARS,
          nextRank: nr ? `${nr.name} – noch ${nr.min - total} Sterne` : 'höchster Rang erreicht',
          shogun: `${core.filter((a) => a.stars === 5).length} / ${core.length} Achievements auf 5 Sternen`,
          format: 'Name [Gruppe] Sterne/5 · aktueller Wert → Wert für den nächsten Stern Einheit (Fortschritt zum nächsten Stern) – Beschreibung',
          list: ach.map((a) => `${a.def.name} [${group(a.def)}] ${a.stars}/5 · ${fmtMetric(a.value)}${a.next != null ? ` → ${fmtMetric(a.next)}` : ' (voll)'} ${a.def.unit}${a.next != null ? ` (${Math.round(a.progress * 100)} %)` : ''} – ${a.def.desc}`),
        }
      })(),
      topLifts90d: [...lifts].sort((a, b) => b[1].sets - a[1].sets).slice(0, 10).map(([id, l]) => `${name(id)}: ${l.sets} Sätze, bestes e1RM ${Math.round(l.best)} kg`),
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.workouts, store.phases, store.weights, store.measurements, store.foodLog, store.templates, store.recipes, store.settings, week.score, ach])
  const known = useMemo(() => knownFoods(store), [store])
  const knownMap = useMemo(() => new Map(known.map((k) => [k.id, k])), [known])

  const starter = useMemo(() => STARTER_SPLIT.map((d) => `${d.name}: ${d.exercises.map((e) => `${e.id} ×${e.sets}`).join(', ')}`).join('\n'), [])

  const ask = async (list: Msg[]) => {
    setBusy(true); setError('')
    try {
      const res = await foodAi({
        messages: list.map((m) => ({ role: m.role, text: m.text })),
        context, starter,
        catalog: store.exercises.map((e) => ({ id: e.id, name: e.name })),
        foods: known.map((k) => ({ id: k.id, name: k.food.name + (k.food.brand ? ` (${k.food.brand})` : '') + (k.note ? ` – Notiz: ${k.note}` : ''), kcal: k.food.kcal, p: k.food.p, c: k.food.c, f: k.food.f, ...(k.g ? { g: k.g } : {}) })),
        now: localIso().slice(0, 16),
      }, 'coach')
      const actions = sanitize(Array.isArray(res.actions) ? res.actions : [], store).map((a) => ({ a, ...describe(a, store, knownMap) }))
      const reply: Msg = { id: uid(), role: 'assistant', text: String(res.reply ?? ''), at: Date.now(), actions }
      fresh.current.add(reply.id)
      const withReply: Msg[] = [...list, reply]
      setMsgs(withReply); keep(withReply)
      if (!reducedMotion()) setTyping({ id: reply.id, n: 0 })
      haptic()
    } catch (e) {
      // the question stays, marked as not sent, with "send again" under it
      const failed = list.map((m, k) => (k === list.length - 1 ? { ...m, failed: true } : m))
      setMsgs(failed); keep(failed)
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const send = (raw?: string) => {
    const q = (raw ?? text).trim()
    if (!q || busy) return
    haptic()
    const mine: Msg = { id: uid(), role: 'user', text: q, at: Date.now() }
    fresh.current.add(mine.id)
    const next: Msg[] = [...msgs.filter((m) => !m.failed), mine]
    setMsgs(next); keep(next); setText('')
    void ask(next)
  }
  const retry = () => {
    if (busy) return
    haptic()
    const list = msgs.map((m) => (m.failed ? { ...m, failed: false } : m))
    setMsgs(list)
    void ask(list)
  }

  // run one action (i) or all open ones (i = -1) of an answer
  const run = (msgId: string, i: number) => {
    const m = msgs.find((x) => x.id === msgId)
    if (!m?.actions) return
    const open = m.actions.map((x, j) => ({ ...x, j })).filter((x) => !x.done && (i < 0 || x.j === i))
    if (!open.length) return
    runActions(open.map((x) => x.a), m.actions.map((x) => x.a), store, knownMap)
    haptic(true)
    const did = new Set(open.map((x) => x.j))
    // a template that needed a new exercise has created it, so that card is done too
    const made = new Set(open.flatMap((x) => ('exercises' in x.a ? x.a.exercises : []).filter((e) => e.ref.startsWith('new:')).map((e) => e.ref.slice(4).trim().toLowerCase())))
    const next = msgs.map((x) => (x.id === msgId ? { ...x, actions: x.actions!.map((y, j) => (did.has(j) || (y.a.kind === 'exercise' && made.has(y.a.name.trim().toLowerCase())) ? { ...y, done: true } : y)) } : x))
    setMsgs(next); keep(next)
  }

  const ideas = getLang() === 'en'
    ? ['How was my week?', 'Create an Upper/Lower plan for me', 'Log 2 eggs and a slice of toast for breakfast', 'Sort my templates smartly']
    : ['Wie lief meine Woche?', 'Erstell mir einen Upper/Lower-Plan', 'Trag 2 Eier und eine Semmel zum Frühstück ein', 'Sortier meine Vorlagen sinnvoll']

  const clock = (ms: number) => new Date(ms).toLocaleTimeString(getLang() === 'en' ? 'en-GB' : 'de-AT', { hour: '2-digit', minute: '2-digit' })
  const dayLabel = (ms: number) => {
    const d = new Date(ms), now = new Date()
    const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5)
    const day = days === 0 ? t('Heute', 'Today') : days === 1 ? t('Gestern', 'Yesterday') : d.toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'de-AT', { weekday: 'short', day: 'numeric', month: 'short' })
    return `${day} ${clock(ms)}`
  }

  return createPortal(
    <div className="fullsheet coach aurora-host">
      <Aurora soft strength={0.6} className="coach-aurora" />
      <div className="fullsheet-head coach-head">
        <button className="icon-btn" onClick={onClose} aria-label={t('Schließen', 'Close')}><Icon.back /></button>
        <div className="coach-avatar" aria-hidden="true">✦</div>
        <div className="grow">
          <div className="coach-name">{t('Coach', 'Coach')}</div>
          {/* EU AI Act Art. 50: say plainly that this is an AI */}
          <div className="coach-status">{busy ? t('schreibt …', 'typing …') : t('KI · kennt deine Daten', 'AI · knows your data')}</div>
        </div>
        <CreditPill credit={credit} />
        {msgs.length > 0 && (
          <button className="icon-btn" onClick={() => { haptic(); setMsgs([]); keep([]); setTyping(null); setError('') }} aria-label={t('Neuer Chat', 'New chat')}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
          </button>
        )}
      </div>
      <div className="fullsheet-body coach-body" ref={body}
        onScroll={(e) => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }}>
        <div className="coach-thread">
          {msgs.length === 0 && (
            <div className="coach-empty">
              <div className="coach-spark" aria-hidden="true">✦</div>
              <p>{t('Frag mich alles zu deinem Training und deiner Ernährung – oder lass mich etwas erledigen: Vorlagen, Übungen, Rezepte, Essen eintragen, Gewicht, Phase.', 'Ask me anything about your training and food – or let me do things: templates, exercises, recipes, logging food, weight, phase.')}</p>
              <div className="coach-ideas">{ideas.map((x) => <button key={x} className="chip" onClick={() => send(x)}>{x}</button>)}</div>
            </div>
          )}
          {msgs.length > 0 && <div className="coach-note">{t('Antworten kommen von einer KI und können Fehler enthalten. Kein Ersatz für ärztlichen Rat.', 'Answers come from an AI and can be wrong. Not a substitute for medical advice.')}</div>}
          {msgs.map((m, k) => {
            const prev = msgs[k - 1], nextMsg = msgs[k + 1]
            // a time line when a conversation starts or after a break of 30 minutes
            const showTime = m.at && (!prev?.at || m.at - prev.at > 30 * 6e4)
            const first = !prev || prev.role !== m.role || showTime
            const last = !nextMsg || nextMsg.role !== m.role || (nextMsg.at && m.at && nextMsg.at - m.at > 30 * 6e4)
            const typed = typing?.id === m.id
            const shown = typed ? m.text.split(/(\s+)/).slice(0, typing!.n).join('') : m.text
            return (
              <div key={m.id}>
                {showTime && <div className="coach-time">{dayLabel(m.at!)}</div>}
                <div className={'coach-msg ' + m.role + (fresh.current.has(m.id) ? ' new' : '') + (first ? ' first' : '') + (last ? ' last' : '') + (m.failed ? ' failed' : '')}>
                  <div className="coach-bubble">{shown}{typed && <span className="coach-caret" aria-hidden="true" />}</div>
                  {m.failed && (
                    <button className="coach-retry" onClick={retry} disabled={busy}>
                      {t('Nicht gesendet · Erneut senden', 'Not sent · Send again')}
                    </button>
                  )}
                  {!typed && m.actions?.map((x, i) => {
                    // the text from when the answer came (afterwards the data has changed)
                    const d = x.title ? { title: x.title, detail: x.detail ?? '' } : describe(x.a, store, knownMap)
                    return (
                      <div key={i} className={'coach-tpl' + (x.done ? ' done' : '')}>
                        <div className="coach-tpl-name">{d.title}</div>
                        {d.detail && <div className="faint" style={{ fontSize: 12.5, lineHeight: 1.45 }}>{d.detail}</div>}
                        <button className={'btn btn-sm ' + (x.done ? 'btn-ghost' : 'btn-chrome')} disabled={x.done} onClick={() => run(m.id, i)}>
                          {x.done ? t('Erledigt ✓', 'Done ✓') : t('Übernehmen', 'Apply')}
                        </button>
                      </div>
                    )
                  })}
                  {!typed && (m.actions?.filter((x) => !x.done).length ?? 0) > 1 && (
                    <button className="btn btn-sm btn-ghost coach-all" onClick={() => run(m.id, -1)}>{t('Alles übernehmen', 'Apply all')}</button>
                  )}
                </div>
              </div>
            )
          })}
          {busy && <div className="coach-msg assistant new first last"><div className="coach-bubble coach-typing" aria-label={t('Coach schreibt', 'Coach is typing')}><i /><i /><i /></div></div>}
          {error && !busy && <div className="coach-error" role="alert">{error}</div>}
        </div>
      </div>
      <form className="coach-input" onSubmit={(e) => { e.preventDefault(); send() }}>
        <div className="coach-composer">
          <textarea ref={field} rows={1} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
            // keyboard up: keep the latest messages in view above the box
            onFocus={() => setTimeout(() => toBottom(), 350)}
            aria-label={t('Nachricht an den Coach', 'Message the coach')}
            placeholder={t('Nachricht', 'Message')} />
          <button className="coach-send" type="submit" disabled={!text.trim() || busy} aria-label={t('Senden', 'Send')}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
