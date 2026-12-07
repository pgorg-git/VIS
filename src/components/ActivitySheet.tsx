import { useMemo, useState } from 'react'
import { bodyKg, estimateKcal, SPORTS, type Sport } from '../activities'
import { t } from '../i18n'
import { dateLabel, fmtInt, haptic, localIso, today, uid } from '../lib'
import { useStore } from '../store'
import type { Activity } from '../types'
import { Sheet, Tap, Wheel } from './ui'

/**
 * Log a sport session in a few seconds: pick the sport (recent ones first, or type
 * an own one), turn the duration, pick how hard – the active kcal are estimated
 * from the body weight (and can be overwritten, e.g. with a watch's number).
 */
const MINUTES = Array.from({ length: 72 }, (_, i) => (i + 1) * 5) // 5 min – 6 h
const dayBefore = (d: string) => localIso(new Date(new Date(d + 'T12:00:00').getTime() - 864e5)).slice(0, 10)
const sportName = (s: Sport) => t(s.de, s.en)
const favKey = (sport: string, name: string) => sport + '|' + name

export function ActivitySheet({ initial, date: forDate, onClose, onSaved }: {
  /** edit this one; without it a new one is logged */
  initial?: Activity
  /** day for a new one (default today) */
  date?: string
  onClose: () => void
  onSaved?: (a: Activity) => void
}) {
  const store = useStore()
  const [pick, setPick] = useState<{ sport: string; name: string } | null>(initial ? { sport: initial.sport, name: initial.name } : null)
  const [q, setQ] = useState('')
  const [minutes, setMinutes] = useState(initial?.minutes ?? 60)
  const [intensity, setIntensity] = useState<1 | 2 | 3>(initial?.intensity ?? 2)
  const [date, setDate] = useState(initial?.date ?? forDate ?? today())
  const [own, setOwn] = useState<string | null>(initial?.ownKcal ? String(initial.kcal) : null)
  const kg = bodyKg(store.weights)
  const estimate = pick ? estimateKcal(pick.sport, minutes, intensity, kg) : 0
  const kcal = own != null ? Math.max(0, Math.round(Number(own.replace(',', '.')) || 0)) : estimate

  // favourites (heart) always on top, then the last different sports (own ones included), then all
  const favs = useMemo(() => store.settings.favSports ?? [], [store.settings.favSports])
  const favSet = useMemo(() => new Set(favs), [favs])
  const toggleFav = (sport: string, name: string) => {
    haptic()
    const k = favKey(sport, name)
    store.saveSettings({ ...store.settings, favSports: favSet.has(k) ? favs.filter((x) => x !== k) : [...favs, k] })
  }
  const recent = useMemo(() => {
    const seen = new Set<string>(favs)
    const out: { sport: string; name: string }[] = []
    for (const a of [...store.activities].reverse()) {
      const k = favKey(a.sport, a.name)
      if (seen.has(k)) continue
      seen.add(k)
      out.push({ sport: a.sport, name: a.name })
      if (out.length >= 5) break
    }
    return out
  }, [store.activities, favs])
  const qq = q.trim().toLowerCase()
  const list = SPORTS.filter((s) => !qq || s.de.toLowerCase().includes(qq) || s.en.toLowerCase().includes(qq))
    .sort((x, y) => sportName(x).localeCompare(sportName(y)))

  const choose = (sport: string, name: string) => { haptic(); setPick({ sport, name }); setQ('') }
  const row = (pre: string, sport: string, name: string) => {
    const on = favSet.has(favKey(sport, name))
    return (
      <div key={pre + sport + '|' + name} className="act-row">
        <button className="act-pick" onClick={() => choose(sport, name)}>{name}</button>
        <button className={'nut-heart' + (on ? ' on' : '')} onClick={() => toggleFav(sport, name)}
          aria-label={on ? t('Aus Favoriten entfernen', 'Remove from favourites') : t('Zu Favoriten', 'Add to favourites')}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z" />
          </svg>
        </button>
      </div>
    )
  }

  const save = () => {
    if (!pick) return
    haptic(true)
    // started "minutes ago" when logged for today, else midday of that day
    const at = initial && initial.date === date
      ? initial.at
      : date === today() ? localIso(new Date(Date.now() - minutes * 60000)) : `${date}T12:00:00`
    const a: Activity = {
      id: initial?.id ?? uid(), date, at, sport: pick.sport, name: pick.name, minutes, intensity, kcal,
      ...(own != null ? { ownKcal: true } : {}), source: initial?.source ?? 'app',
    }
    store.saveActivity(a)
    onSaved?.(a)
    onClose()
  }
  const remove = () => {
    if (!initial) return
    haptic(true)
    store.deleteActivity(initial.id)
    onClose()
  }

  if (!pick) {
    return (
      <Sheet onClose={onClose}>
        <h3>{t('Aktivität eintragen', 'Log an activity')}</h3>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Sportart suchen oder eigene eingeben', 'Search a sport or type your own')} />
        <div className="act-list">
          {!qq && favs.length > 0 && (
            <>
              <div className="eyebrow act-cap">{t('Favoriten', 'Favourites')}</div>
              {favs.map((k) => { const [sport, ...n] = k.split('|'); return row('f', sport, n.join('|')) })}
            </>
          )}
          {!qq && recent.length > 0 && (
            <>
              <div className="eyebrow act-cap">{t('Zuletzt', 'Recent')}</div>
              {recent.map((r) => row('r', r.sport, r.name))}
            </>
          )}
          {!qq && (favs.length > 0 || recent.length > 0) && <div className="eyebrow act-cap">{t('Alle', 'All')}</div>}
          {list.map((s) => row('a', s.key, sportName(s)))}
          {qq && !SPORTS.some((s) => s.de.toLowerCase() === qq || s.en.toLowerCase() === qq) && (
            <button className="act-row act-own" onClick={() => choose('custom', q.trim())}>
              <span className="grow">„{q.trim()}“ <span className="faint">{t('als eigene Sportart', 'as your own sport')}</span></span>
            </button>
          )}
        </div>
      </Sheet>
    )
  }

  const yesterday = dayBefore(today())
  return (
    <Sheet onClose={onClose}>
      <div className="act-head">
        <h3 className="grow" style={{ margin: 0 }}>{pick.name}</h3>
        {!initial && <button className="link" onClick={() => { haptic(); setPick(null) }}>{t('Ändern', 'Change')}</button>}
      </div>

      <div className="act-body">
        <div className="wheel-col">
          <div className="cap">{t('Dauer', 'Duration')}</div>
          <Wheel values={MINUTES} value={minutes} onChange={setMinutes} format={(v) => (v >= 60 ? `${Math.floor(v / 60)} h${v % 60 ? ` ${v % 60}` : ''}` : `${v} min`)} />
        </div>
        <div className="act-side">
          <div className="cap">{t('Intensität', 'Intensity')}</div>
          {([1, 2, 3] as const).map((n) => (
            <button key={n} className={'act-int' + (intensity === n ? ' on' : '')} onClick={() => { haptic(); setIntensity(n) }}>
              {n === 1 ? t('Locker', 'Easy') : n === 2 ? t('Mittel', 'Moderate') : t('Hart', 'Hard')}
            </button>
          ))}
        </div>
      </div>

      <div className="act-kcal">
        {own == null ? (
          <>
            <div className="grow">
              <b className="num">≈ {fmtInt(kcal)} kcal</b>
              <div className="faint" style={{ fontSize: 12 }}>{t(`aktiv verbrannt · geschätzt für ${fmtInt(kg)} kg`, `active burn · estimated for ${fmtInt(kg)} kg`)}</div>
            </div>
            <button className="link" onClick={() => { haptic(); setOwn(String(estimate)) }}>{t('Eigener Wert', 'Own value')}</button>
          </>
        ) : (
          <>
            <input className="input num" inputMode="numeric" value={own} autoFocus onFocus={(e) => e.target.select()}
              onChange={(e) => setOwn(e.target.value.replace(/[^\d]/g, ''))} style={{ width: 110 }} />
            <span className="grow faint" style={{ fontSize: 13 }}>{t('kcal aktiv (z. B. von der Uhr)', 'active kcal (e.g. from a watch)')}</span>
            <button className="link" onClick={() => { haptic(); setOwn(null) }}>{t('Schätzen', 'Estimate')}</button>
          </>
        )}
      </div>

      <div className="act-days">
        <button className={'chip' + (date === today() ? ' on' : '')} onClick={() => { haptic(); setDate(today()) }}>{t('Heute', 'Today')}</button>
        <button className={'chip' + (date === yesterday ? ' on' : '')} onClick={() => { haptic(); setDate(yesterday) }}>{t('Gestern', 'Yesterday')}</button>
        <input className={'chip act-date' + (date !== today() && date !== yesterday ? ' on' : '')} type="date" value={date} max={today()}
          onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t('Datum', 'Date')} />
      </div>

      <Tap className="btn btn-chrome btn-block" onClick={save}>{initial ? t('Speichern', 'Save') : t('Eintragen', 'Log it')}</Tap>
      {initial && <button className="btn btn-ghost btn-block act-del" onClick={remove}>{t('Löschen', 'Delete')}</button>}
    </Sheet>
  )
}

/** one line for lists (nutrition log, history): icon, name, minutes, −kcal */
export function ActivityRow({ a, onOpen, time = true, date = false }: { a: Activity; onOpen: () => void; time?: boolean; date?: boolean }) {
  const level = a.intensity === 1 ? t('locker', 'easy') : a.intensity === 3 ? t('hart', 'hard') : t('mittel', 'moderate')
  return (
    <button className="act-entry" onClick={() => { haptic(); onOpen() }}>
      <svg className="act-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h4l2.5-6 5 12 2.5-6h4" /></svg>
      <span className="act-name">{a.name}</span>
      <span className="act-meta num">{date ? dateLabel(a.date) + ' · ' : ''}{time ? a.at.slice(11, 16) + ' · ' : ''}{a.minutes} min · {level}</span>
      <span className="num act-minus">−{fmtInt(a.kcal)}</span>
    </button>
  )
}
