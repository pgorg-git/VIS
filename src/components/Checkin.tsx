import { useMemo, useState } from 'react'
import { checkinDue, computeCheckin } from '../checkin'
import { healthName, SHORT_SLEEP, sleepAverage, useActivity, useSleep } from '../health'
import { dec, t } from '../i18n'
import { fmtInt, fmtKg, haptic, today } from '../lib'
import { useStore } from '../store'
import { calorieSteps } from '../types'
import { openPaywall, usePlan } from './AiCredit'
import { KcalSlot } from './KcalSlot'
import { safeCtx, safeKcal } from '../safety'
import { Icon, Sheet } from './ui'

const phaseLabel = (p: string) => (p === 'bulk' ? 'Bulk' : p === 'cut' ? 'Cut' : t('Erhalt', 'Maintain'))

/** paid plans (incl. fam and dev) get the check-in */
const adjustLabel = (a: number) => (a === 0 ? t('wie im Schnitt', 'as usual') : `${a > 0 ? '+' : '−'}${fmtInt(Math.abs(a))} kcal`)

export function usePaid() {
  const s = usePlan()
  return !!s?.plan && !!s.active
}

/**
 * Small note on the nutrition page when the weekly check-in is due (paid plans,
 * switchable in Settings). Tapping opens the check-in.
 */
export function CheckinNudge() {
  const store = useStore()
  const paid = usePaid()
  const [open, setOpen] = useState(false)
  const d = today()
  const act = useActivity()
  const res = useMemo(() => computeCheckin(store.foodLog, store.weights, store.phases, d, act, store.activities), [store.foodLog, store.weights, store.phases, d, act, store.activities])
  if (!paid || store.settings.checkin === false || !res.ok || !checkinDue(store.settings.checkinAt, d)) return null
  return (
    <>
      <button className="checkin-nudge" onClick={() => { haptic(); setOpen(true) }}>
        <span className="ai-spark" aria-hidden="true">✦</span>
        <span className="grow">{t('Wochen-Check-in bereit', 'Weekly check-in ready')}<small>{t('Dein echter Verbrauch und ein neues Kalorienziel', 'Your real expenditure and a new calorie target')}</small></span>
        <Icon.chevron />
      </button>
      {open && <CheckinSheet onClose={() => setOpen(false)} />}
    </>
  )
}

/** Row on the body page: opens the check-in any time (paid) or the plans page (free). */
export function CheckinRow() {
  const paid = usePaid()
  const store = useStore()
  const [open, setOpen] = useState(false)
  if (store.settings.checkin === false && paid) return null
  return (
    <>
      <button className="ai-row" style={{ marginTop: 10 }} onClick={() => (paid ? setOpen(true) : openPaywall('checkin'))}>
        <span className="ai-spark" aria-hidden="true">✦</span>
        <div className="grow">
          <div className="nut-entry-name">{t('Kalorien-Check-in', 'Calorie check-in')}{!paid && <span className="ps-only" style={{ marginLeft: 6 }}>Solo</span>}</div>
          <div className="faint" style={{ fontSize: 12 }}>{t('Echter Verbrauch aus Essen + Gewichtstrend, jede Woche neu', 'Real expenditure from food + weight trend, every week')}</div>
        </div>
        <Icon.chevron />
      </button>
      {open && <CheckinSheet onClose={() => setOpen(false)} />}
    </>
  )
}

function CheckinSheet({ onClose }: { onClose: () => void }) {
  const store = useStore()
  const d = today()
  const act = useActivity()
  const res = useMemo(() => computeCheckin(store.foodLog, store.weights, store.phases, d, act, store.activities), [store.foodLog, store.weights, store.phases, d, act, store.activities])
  const sleep = sleepAverage(useSleep())
  const done = () => { store.saveSettings({ ...store.settings, checkinAt: d }); onClose() }
  /** own calorie target typed in by the user (null = field closed) */
  const [own, setOwn] = useState<string | null>(null)
  /** the new target was saved: the slot animation runs, then the sheet closes */
  const [rolled, setRolled] = useState<{ from: number; to: number } | null>(null)

  if (!res.ok) {
    const why = res.reason === 'phase'
      ? t('Leg zuerst unter Körper eine Phase (Bulk, Cut oder Erhalt) an.', 'First set a phase (bulk, cut or maintain) under Body.')
      : res.reason === 'food'
        ? t(`Dafür braucht es mindestens 10 vollständig eingetragene Tage in den letzten 3 Wochen – bisher ${res.have}.`, `This needs at least 10 fully logged days in the last 3 weeks – ${res.have} so far.`)
        : t(`Dafür braucht es mindestens 4 Gewichtseinträge über 10+ Tage in den letzten 3 Wochen – bisher ${res.have}.`, `This needs at least 4 weigh-ins over 10+ days in the last 3 weeks – ${res.have} so far.`)
    return (
      <Sheet onClose={onClose}>
        <h3>{t('Kalorien-Check-in', 'Calorie check-in')}</h3>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5, margin: '8px 0 14px' }}>{why}</p>
        <p className="faint" style={{ fontSize: 13, lineHeight: 1.5 }}>{t('Aus dem, was du isst, und deinem geglätteten Gewicht rechnet VIS jede Woche deinen echten Verbrauch aus – genauer als jede Formel.', 'From what you eat and your smoothed weight, VIS works out your real expenditure every week – more accurate than any formula.')}</p>
      </Sheet>
    )
  }

  // hard limits: never below the floor or more than 1 % body weight loss per week
  const safe = safeKcal(res.target, safeCtx(store.settings, store.weights, res.expenditure))
  const target = safe.kcal
  const diff = res.current != null ? target - res.current : 0
  const apply = (kcal = target) => {
    haptic(true)
    const p = res.phase
    const log = calorieSteps(p).filter((s) => s.from < d)
    log.push({ from: d, kcal })
    store.savePhase({ ...p, calories: kcal, calorieLog: log })
    setRolled({ from: res.current ?? p.calories ?? kcal, to: kcal })
  }
  const ownKcal = Number(own)
  const ownOk = own != null && ownKcal >= safe.min && ownKcal <= 8000
  const saveOwn = () => { if (ownOk) apply(ownKcal) }
  const pacePct = `${res.pace > 0 ? '+' : ''}${dec(res.pace * 100, 2)} %`
  if (rolled) {
    return (
      <Sheet onClose={done}>
        <KcalSlot from={rolled.from} to={rolled.to} onDone={done} />
      </Sheet>
    )
  }
  return (
    <Sheet onClose={onClose}>
      <h3>{t('Wochen-Check-in', 'Weekly check-in')}</h3>
      <div className="checkin-big num">{fmtInt(res.expenditure)}<span>{t('kcal Verbrauch / Tag', 'kcal burned / day')}</span></div>
      <div className="menu checkin-rows">
        <div className="list-row"><div className="grow muted">{t('Gegessen im Schnitt', 'Eaten on average')}</div><b className="num">{fmtInt(res.intake)} kcal</b><span className="faint" style={{ fontSize: 12, marginLeft: 6 }}>{res.days} {t('Tage', 'days')}</span></div>
        <div className="list-row"><div className="grow muted">{t('Trendgewicht', 'Trend weight')}</div><b className="num">{fmtKg(Math.round(res.trendNow * 10) / 10)} kg</b><span className="faint num" style={{ fontSize: 12, marginLeft: 6 }}>{res.perWeek >= 0 ? '+' : ''}{dec(res.perWeek, 2)} kg/{t('Wo', 'wk')}</span></div>
        {res.activity && res.activity.source !== 'log' && (
          <div className="list-row"><div className="grow muted">{t('Aktivität', 'Activity')} <span className="faint" style={{ fontSize: 12 }}>{healthName()}</span></div>
            <b className="num">{fmtInt(res.activity.recentSteps)} {t('Schritte', 'steps')}</b>
            {res.activity.source === 'health' && <span className="faint num" style={{ fontSize: 12, marginLeft: 6 }}>{adjustLabel(res.activity.adjust)}</span>}</div>
        )}
        {res.activity && res.activity.source !== 'health' && (
          <div className="list-row"><div className="grow muted">{t('Sport', 'Sport')} <span className="faint" style={{ fontSize: 12 }}>{t('letzte 7 Tage', 'last 7 days')}</span></div>
            <b className="num">{res.activity.sessions}× · {fmtInt(res.activity.sportKcal)} kcal</b>
            <span className="faint num" style={{ fontSize: 12, marginLeft: 6 }}>{adjustLabel(res.activity.adjust)}</span></div>
        )}
        {sleep && (
          <div className="list-row"><div className="grow muted">{t('Schlaf', 'Sleep')} <span className="faint" style={{ fontSize: 12 }}>{t('Ø 7 Nächte', 'avg 7 nights')}</span></div>
            <b className="num">{dec(sleep.hours, 1)} h</b>
            {sleep.hours < SHORT_SLEEP && <span className="faint" style={{ fontSize: 12, marginLeft: 6 }}>{t('wenig', 'short')}</span>}</div>
        )}
        <div className="list-row"><div className="grow muted">{t('Ziel', 'Goal')}: {phaseLabel(res.phase.type)}</div><b className="num">{pacePct}</b><span className="faint" style={{ fontSize: 12, marginLeft: 6 }}>{t('pro Woche', 'per week')}</span></div>
      </div>
      {sleep && sleep.hours < SHORT_SLEEP && (
        <div className="hint"><span>{t('Wenig Schlaf bremst Erholung und Fettabbau und lässt das Gewicht stärker schwanken – das kann ein langsameres Tempo erklären.', 'Short sleep slows recovery and fat loss and makes weight swing more – that can explain a slower pace.')}</span></div>
      )}
      <div className="checkin-reco">
        <span className="faint">{t('Neues Kalorienziel', 'New calorie target')}</span>
        <b className="num">{fmtInt(target)} kcal</b>
        {res.current != null && <small className="num">{t('bisher', 'was')} {fmtInt(res.current)} · {diff >= 0 ? '+' : '−'}{fmtInt(Math.abs(diff))}</small>}
      </div>
      {Math.abs(diff) >= 50 ? (
        <button className="btn btn-chrome btn-block" onClick={() => apply()}>{t('Übernehmen', 'Apply')}</button>
      ) : (
        <button className="btn btn-chrome btn-block" onClick={done}>{t('Passt so ✓', 'All good ✓')}</button>
      )}
      {own == null ? (
        <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => { haptic(); setOwn(String(target)) }}>{t('Selbst ändern', 'Set my own')}</button>
      ) : (
        <form className="checkin-own" onSubmit={(e) => { e.preventDefault(); saveOwn() }}>
          <input className="input num" inputMode="numeric" autoFocus value={own} placeholder="kcal"
            onFocus={(e) => e.target.select()}
            onChange={(e) => setOwn(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          <span className="faint">kcal</span>
          <button type="submit" className="btn btn-chrome" disabled={!ownOk}>{t('Speichern', 'Save')}</button>
        </form>
      )}
      {(safe.clamped || (own != null && ownKcal > 0 && ownKcal < safe.min)) && <KcalFloorHint min={safe.min} />}
      <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={done}>{t('Nicht ändern', 'Keep it')}</button>
      <p className="faint" style={{ fontSize: 12, textAlign: 'center', marginTop: 10 }}>{t('Vorschlag – du entscheidest. Kein ärztlicher Rat.', 'A suggestion – your call. Not medical advice.')}</p>
    </Sheet>
  )
}

/** Shown wherever a calorie target hits the hard lower limit. */
export function KcalFloorHint({ min }: { min: number }) {
  return (
    <div className="hint" style={{ color: '#e0a050' }}>
      <span>{t(`Mindestens ${fmtInt(min)} kcal – VIS setzt kein Ziel darunter (Untergrenze bzw. höchstens 1 % Gewichtsverlust pro Woche). Weniger nur mit ärztlicher Begleitung.`, `At least ${fmtInt(min)} kcal – VIS sets no target below this (lower limit, or at most 1 % weight loss per week). Less only under medical supervision.`)}</span>
    </div>
  )
}
