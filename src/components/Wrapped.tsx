import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { dec, getLang, t } from '../i18n'
import { fmtInt, fmtKg, haptic, monthShort } from '../lib'
import { muscleLabel } from '../muscles'
import { shareOrDownload } from '../files'
import { chrome, FONT, glassPanel, H, W } from '../shareCard'
import { useStore } from '../store'
import { buildWrapped, wrappedYear, type Wrapped } from '../wrapped'
import { usePlan } from './AiCredit'
import { Aurora } from './ui'

const SEEN = 'vis.wrappedSeen'
const seenYear = () => { try { return Number(localStorage.getItem(SEEN)) || 0 } catch { return 0 } }
const MONTH_LONG_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const MONTH_LONG_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAY_DE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const monthLong = (m: number) => (getLang() === 'en' ? MONTH_LONG_EN : MONTH_LONG_DE)[m]
const dayLong = (d: number) => (getLang() === 'en' ? DAY_EN : DAY_DE)[d]

/**
 * Home screen entry for the year in review: a slim card from 1 December for two
 * weeks (the dev account sees it any time in December). Closing it with × hides it
 * for that year; the review itself is a full-screen story.
 */
export function WrappedCard() {
  const store = useStore()
  const plan = usePlan()
  const [hidden, setHidden] = useState(() => seenYear())
  const [open, setOpen] = useState(false)
  const dev = plan?.plan === 'dev'
  const now = new Date()
  const year = wrappedYear(now) ?? (dev && now.getMonth() === 11 ? now.getFullYear() : null)
  const data = useMemo(
    () => (year ? buildWrapped(year, store.workouts, store.exercises, store.weights, store.foodLog, store.activities, store.workoutScores) : null),
    [year, store.workouts, store.exercises, store.weights, store.foodLog, store.activities, store.workoutScores],
  )
  if (!year || !data || data.workouts < 1 || (hidden === year && !open)) return null
  const dismiss = () => {
    try { localStorage.setItem(SEEN, String(year)) } catch { /* ignore */ }
    setHidden(year)
  }
  return (
    <>
      <div className="wr-card aurora-host">
        <Aurora soft strength={0.55} />
        <button className="wr-card-main" onClick={() => { haptic(); setOpen(true) }}>
          <span className="wr-card-year chrome-text num">{year}</span>
          <span className="wr-card-text">
            <b>{t('Dein Jahr in VIS', 'Your year in VIS')}</b>
            <span className="faint">{t(`${fmtInt(data.workouts)} Workouts · Rückblick ansehen`, `${fmtInt(data.workouts)} workouts · see your review`)}</span>
          </span>
        </button>
        <button className="wr-card-x" onClick={dismiss} aria-label={t('Ausblenden', 'Hide')}>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      {open && <WrappedStory data={data} onClose={() => setOpen(false)} />}
    </>
  )
}

interface Slide { key: string; body: React.ReactNode }

function slides(d: Wrapped): Slide[] {
  const out: Slide[] = []
  out.push({
    key: 'intro',
    body: (
      <>
        <div className="wr-eyebrow">{t('Rückblick', 'Year in review')}</div>
        <div className="wr-huge chrome-text num">{d.year}</div>
        <p className="wr-lead">{t('Ein Jahr Eisen, Schweiß und Fortschritt. Schauen wir, was du geschafft hast.', 'A year of iron, sweat and progress. Let’s see what you did.')}</p>
        <p className="wr-tap faint">{t('Tippen zum Weiterblättern', 'Tap to continue')}</p>
      </>
    ),
  })
  const maxM = Math.max(1, ...d.months)
  out.push({
    key: 'workouts',
    body: (
      <>
        <div className="wr-eyebrow">{t('Workouts', 'Workouts')}</div>
        <div className="wr-big num">{fmtInt(d.workouts)}</div>
        <p className="wr-lead">{t(`Einheiten an ${fmtInt(d.days)} Tagen – ${fmtInt(d.hours)} Stunden im Gym.`, `sessions on ${fmtInt(d.days)} days – ${fmtInt(d.hours)} hours in the gym.`)}</p>
        <div className="wr-bars" aria-hidden="true">
          {d.months.map((n, i) => (
            <div key={i} className={'wr-bar' + (d.topMonth?.month === i ? ' top' : '')}>
              <i style={{ height: `${Math.max(4, (n / maxM) * 100)}%` }} />
              <span>{monthShort(i).slice(0, 1)}</span>
            </div>
          ))}
        </div>
        {d.topMonth && <p className="wr-note">{t(`Stärkster Monat: ${monthLong(d.topMonth.month)} mit ${d.topMonth.workouts} Workouts`, `Strongest month: ${monthLong(d.topMonth.month)} with ${d.topMonth.workouts} workouts`)}</p>}
      </>
    ),
  })
  const elephants = d.tonnes / 6
  out.push({
    key: 'volume',
    body: (
      <>
        <div className="wr-eyebrow">{t('Bewegt', 'Moved')}</div>
        <div className="wr-big num">{fmtInt(d.tonnes)}<small> t</small></div>
        <p className="wr-lead">{t(`${fmtInt(d.sets)} Sätze, ${fmtInt(d.reps)} Wiederholungen.`, `${fmtInt(d.sets)} sets, ${fmtInt(d.reps)} reps.`)}</p>
        {elephants >= 1 && <p className="wr-note">{t(`So schwer wie ${fmtInt(Math.round(elephants))} ausgewachsene Elefanten.`, `As heavy as ${fmtInt(Math.round(elephants))} grown elephants.`)}</p>}
      </>
    ),
  })
  if (d.favorite) out.push({
    key: 'favorite',
    body: (
      <>
        <div className="wr-eyebrow">{t('Deine Lieblingsübung', 'Your favourite exercise')}</div>
        <div className="wr-name">{d.favorite.name}</div>
        <p className="wr-lead">{t(`${fmtInt(d.favorite.sets)} Sätze – nichts hast du öfter gemacht.`, `${fmtInt(d.favorite.sets)} sets – nothing you did more often.`)}</p>
        {d.muscle && <p className="wr-note">{t(`Meist trainierte Muskelgruppe: ${muscleLabel(d.muscle.group)} (${fmtInt(d.muscle.sets)} Sätze)`, `Most trained muscle group: ${muscleLabel(d.muscle.group)} (${fmtInt(d.muscle.sets)} sets)`)}</p>}
      </>
    ),
  })
  if (d.heaviest || d.leap) out.push({
    key: 'strength',
    body: (
      <>
        <div className="wr-eyebrow">{t('Kraft', 'Strength')}</div>
        {d.leap ? (
          <>
            <div className="wr-big num">+{d.leap.pct}<small> %</small></div>
            <p className="wr-lead">{t(`${d.leap.name}: geschätztes 1RM von ${d.leap.from} auf ${d.leap.to} kg. Dein größter Sprung.`, `${d.leap.name}: estimated 1RM from ${d.leap.from} to ${d.leap.to} kg. Your biggest leap.`)}</p>
          </>
        ) : (
          <div className="wr-big num">{fmtKg(d.heaviest!.kg)}<small> kg</small></div>
        )}
        {d.heaviest && <p className="wr-note">{t(`Schwerster Satz: ${fmtKg(d.heaviest.kg)} kg × ${d.heaviest.reps} bei ${d.heaviest.name}`, `Heaviest set: ${fmtKg(d.heaviest.kg)} kg × ${d.heaviest.reps} on ${d.heaviest.name}`)}</p>}
      </>
    ),
  })
  out.push({
    key: 'streak',
    body: (
      <>
        <div className="wr-eyebrow">{t('Dranbleiben', 'Consistency')}</div>
        <div className="wr-big num">{d.streak}<small> {t(d.streak === 1 ? 'Woche' : 'Wochen', d.streak === 1 ? 'week' : 'weeks')}</small></div>
        <p className="wr-lead">{t('am Stück mit mindestens einem Workout – deine längste Serie.', 'in a row with at least one workout – your longest streak.')}</p>
        {d.weekday != null && <p className="wr-note">{t(`Dein Gym-Tag: ${dayLong(d.weekday)}`, `Your gym day: ${dayLong(d.weekday)}`)}</p>}
      </>
    ),
  })
  if (d.scores) {
    const sc = d.scores
    out.push({
      key: 'scores',
      body: (
        <>
          <div className="wr-eyebrow">{t('Workout-Score', 'Workout score')}</div>
          <div className="wr-big num">Ø {sc.avg}</div>
          <p className="wr-lead">{t(`So gut waren deine Workouts im Schnitt – dein bestes hatte ${sc.best}.`, `That's how good your workouts were on average – your best scored ${sc.best}.`)}</p>
          {sc.top > 0 && <p className="wr-note">{t(`${fmtInt(sc.top)} × 90 oder mehr`, `${fmtInt(sc.top)} × 90 or more`)}</p>}
        </>
      ),
    })
  }
  if (d.weight || d.foodDays || d.activities) {
    const diff = d.weight ? Math.round((d.weight.to - d.weight.from) * 10) / 10 : 0
    out.push({
      key: 'body',
      body: (
        <>
          <div className="wr-eyebrow">{t('Körper & Ernährung', 'Body & nutrition')}</div>
          {d.weight && (
            <>
              <div className="wr-big num">{diff > 0 ? '+' : diff < 0 ? '−' : '±'}{dec(Math.abs(diff), 1)}<small> kg</small></div>
              <p className="wr-lead">{t(`von ${fmtKg(d.weight.from)} auf ${fmtKg(d.weight.to)} kg`, `from ${fmtKg(d.weight.from)} to ${fmtKg(d.weight.to)} kg`)}</p>
            </>
          )}
          <div className="wr-chips">
            {d.foodDays > 0 && <span><b className="num">{fmtInt(d.foodDays)}</b> {t('Tage Ernährung geloggt', 'days of food logged')}</span>}
            {d.foodStreak > 1 && <span><b className="num">{fmtInt(d.foodStreak)}</b> {t('Tage am Stück getrackt – deine längste Serie', 'days in a row tracked – your longest streak')}</span>}
            {d.activities > 0 && <span><b className="num">{fmtInt(d.activities)}</b> {t(`Aktivitäten · ${fmtInt(Math.round(d.activityMinutes / 60))} h`, `activities · ${fmtInt(Math.round(d.activityMinutes / 60))} h`)}</span>}
          </div>
        </>
      ),
    })
  }
  out.push({ key: 'outro', body: null })
  return out
}

function WrappedStory({ data, onClose }: { data: Wrapped; onClose: () => void }) {
  const store = useStore()
  const list = useMemo(() => slides(data), [data])
  const [i, setI] = useState(0)
  const [busy, setBusy] = useState(false)
  const last = i === list.length - 1
  const go = (step: number) => {
    const n = i + step
    if (n < 0) return
    if (n >= list.length) { onClose(); return }
    haptic()
    setI(n)
  }
  const share = async () => {
    setBusy(true)
    try {
      const blob = await renderWrappedCard(data, store.settings.name)
      await shareOrDownload(new File([blob], `VIS-${data.year}.png`, { type: 'image/png' }), `VIS ${data.year}`)
    } finally { setBusy(false) }
  }
  const slide = list[i]
  return createPortal(
    <div className="wrapped aurora-host" role="dialog" aria-label={t(`Rückblick ${data.year}`, `Year in review ${data.year}`)}>
      <Aurora strength={0.5 + (i / list.length) * 0.5} />
      <div className="wr-progress">{list.map((s, k) => <i key={s.key} className={k < i ? 'done' : k === i ? 'on' : ''} />)}</div>
      <button className="wr-close" onClick={onClose} aria-label={t('Schließen', 'Close')}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      {!last && (
        <>
          <button className="wr-tapzone left" onClick={() => go(-1)} aria-label={t('Zurück', 'Back')} />
          <button className="wr-tapzone right" onClick={() => go(1)} aria-label={t('Weiter', 'Next')} />
        </>
      )}
      <div className="wr-slide" key={slide.key}>
        {last ? (
          <>
            <div className="wr-eyebrow">{t(`Dein ${data.year}`, `Your ${data.year}`)}</div>
            <div className="wr-name chrome-text">{store.settings.name || t('Stark geblieben.', 'Stayed strong.')}</div>
            <div className="wr-grid">
              <div><b className="num">{fmtInt(data.workouts)}</b><span>Workouts</span></div>
              <div><b className="num">{fmtInt(data.tonnes)} t</b><span>{t('bewegt', 'moved')}</span></div>
              <div><b className="num">{fmtInt(data.hours)} h</b><span>{t('im Gym', 'in the gym')}</span></div>
              <div><b className="num">{data.streak}</b><span>{t('Wochen-Serie', 'week streak')}</span></div>
              {data.foodStreak > 1 && <div><b className="num">{fmtInt(data.foodStreak)}</b><span>{t('Tage Food-Serie', 'day food streak')}</span></div>}
              {data.scores && <div><b className="num">Ø {data.scores.avg}</b><span>{t(`Score · bester ${data.scores.best}`, `score · best ${data.scores.best}`)}</span></div>}
            </div>
            {data.favorite && <p className="wr-note">{t(`Lieblingsübung: ${data.favorite.name}`, `Favourite: ${data.favorite.name}`)}</p>}
            <div className="wr-actions">
              <button className="btn btn-chrome btn-block" onClick={share} disabled={busy}>{t('Teilen', 'Share')}</button>
              <button className="btn btn-ghost btn-block" onClick={onClose}>{t('Fertig', 'Done')}</button>
            </div>
            <button className="wr-back faint" onClick={() => go(-1)}>{t('Zurück', 'Back')}</button>
          </>
        ) : slide.body}
      </div>
    </div>,
    document.body,
  )
}

/** 1080 × 1350 share image in the style of the profile card – with the VIS icon and name at the bottom (it gets shared). */
export async function renderWrappedCard(d: Wrapped, name?: string): Promise<Blob> {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  auroraBackground(ctx)
  const PAD = 72
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#8e8e93'
  ctx.font = `600 28px ${FONT}`
  ctx.letterSpacing = '6px'
  ctx.fillText(t('RÜCKBLICK', 'YEAR IN REVIEW'), PAD, 124)
  ctx.letterSpacing = '0px'
  const title = `VIS${d.year}`
  let size = 200
  ctx.font = `800 ${size}px ${FONT}`
  while (ctx.measureText(title).width > W - PAD * 2 && size > 120) ctx.font = `800 ${(size -= 8)}px ${FONT}`
  ctx.fillStyle = chrome(ctx, PAD, 150, PAD + 800, 330)
  ctx.fillText(title, PAD - 8, 308)
  if (name) {
    ctx.font = `650 40px ${FONT}`
    ctx.fillStyle = '#f5f5f7'
    ctx.fillText(name, PAD, 374)
  }

  const cells: [string, string][] = [
    [fmtInt(d.workouts), 'Workouts'],
    [`${fmtInt(d.tonnes)} t`, t('bewegt', 'moved')],
    [`${fmtInt(d.hours)} h`, t('im Gym', 'in the gym')],
    [String(d.streak), t('Wochen-Serie', 'week streak')],
  ]
  if (d.foodStreak > 1) cells.push([String(d.foodStreak), t('Tage Food-Serie', 'day food streak')])
  if (d.scores) cells.push([`Ø ${d.scores.avg}`, t(`Workout-Score · bester ${d.scores.best}`, `workout score · best ${d.scores.best}`)])
  const gap = 20
  const gw = (W - PAD * 2 - gap) / 2, gh = cells.length > 4 ? 148 : 180
  const gy = 420
  cells.forEach(([v, l], k) => {
    const x = PAD + (k % 2) * (gw + gap), y = gy + Math.floor(k / 2) * (gh + gap)
    glassPanel(ctx, x, y, gw, gh, 30)
    ctx.font = `800 ${gh > 160 ? 80 : 70}px ${FONT}`
    ctx.fillStyle = chrome(ctx, x, y, x + gw, y + gh)
    ctx.fillText(v, x + 34, y + gh * 0.56)
    ctx.font = `500 28px ${FONT}`
    ctx.fillStyle = '#a1a1a6'
    let label = l
    while (ctx.measureText(label).width > gw - 60 && label.length > 4) label = label.slice(0, -2)
    ctx.fillText(label === l ? l : label + '…', x + 36, y + gh * 0.82)
  })
  const rows = Math.ceil(cells.length / 2)

  const lines: [string, string][] = []
  if (d.favorite) lines.push([t('Lieblingsübung', 'Favourite exercise'), d.favorite.name])
  if (d.leap) lines.push([t('Größter Sprung', 'Biggest leap'), `${d.leap.name} +${d.leap.pct} %`])
  else if (d.heaviest) lines.push([t('Schwerster Satz', 'Heaviest set'), `${fmtKg(d.heaviest.kg)} kg · ${d.heaviest.name}`])
  if (d.topMonth) lines.push([t('Stärkster Monat', 'Strongest month'), monthLong(d.topMonth.month)])
  const ly = gy + rows * (gh + gap)
  const FOOT = H - 150 // the VIS footer starts here
  const rowH = 66
  const fit = Math.max(0, Math.min(lines.length, Math.floor((FOOT - 24 - ly - 50) / rowH)))
  if (fit) {
    glassPanel(ctx, PAD, ly, W - PAD * 2, 50 + fit * rowH, 30)
    lines.slice(0, fit).forEach(([k, v], n) => {
      const y = ly + 70 + n * rowH
      ctx.font = `500 29px ${FONT}`
      ctx.fillStyle = '#8e8e93'
      ctx.fillText(k, PAD + 34, y)
      ctx.font = `650 31px ${FONT}`
      ctx.fillStyle = '#f5f5f7'
      ctx.textAlign = 'right'
      let text = v
      while (ctx.measureText(text).width > 540 && text.length > 4) text = text.slice(0, -2)
      ctx.fillText(text === v ? v : text + '…', W - PAD - 34, y)
      ctx.textAlign = 'left'
    })
  }

  // footer: app icon + VIS wordmark – what someone seeing the picture should remember
  const IC = 96, iy = H - 128
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,.08)'
  ctx.beginPath()
  ctx.moveTo(PAD, FOOT)
  ctx.lineTo(W - PAD, FOOT)
  ctx.stroke()
  ctx.restore()
  try {
    const icon = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = reject
      i.src = import.meta.env.BASE_URL + 'icon-512-v5.png'
    })
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(PAD, iy, IC, IC, IC * 0.23)
    ctx.clip()
    ctx.drawImage(icon, PAD, iy, IC, IC)
    ctx.restore()
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,.14)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(PAD, iy, IC, IC, IC * 0.23)
    ctx.stroke()
    ctx.restore()
  } catch { /* offline without the icon cached: the wordmark alone */ }
  const tx = PAD + IC + 28
  ctx.font = `800 54px ${FONT}`
  ctx.letterSpacing = '10px'
  ctx.fillStyle = chrome(ctx, tx, iy, tx + 220, iy + IC)
  ctx.fillText('VIS', tx, iy + 56)
  ctx.letterSpacing = '0px'
  ctx.font = `500 26px ${FONT}`
  ctx.fillStyle = '#8e8e93'
  ctx.fillText(t('Training · Ernährung · Fortschritt', 'Training · nutrition · progress'), tx, iy + 92)
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'))
}

/** The emerald aurora of the in-app Wrapped, as radial gradients (canvas `filter` is unreliable in iOS Safari). */
function auroraBackground(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#03140d'
  ctx.fillRect(0, 0, W, H)
  const spots: [number, number, number, string, number][] = [
    [120, 60, 760, '79,227,166', 0.42],
    [1040, 1180, 820, '18,160,106', 0.6],
    [860, 40, 420, '196,255,230', 0.2],
    [60, 1300, 620, '11,110,72', 0.7],
  ]
  for (const [x, y, r, rgb, a] of spots) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(${rgb},${a})`)
    g.addColorStop(0.55, `rgba(${rgb},${a * 0.35})`)
    g.addColorStop(1, `rgba(${rgb},0)`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(0, 0, W, H)
}
