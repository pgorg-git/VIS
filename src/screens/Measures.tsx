import { t } from '../i18n'
import { useMemo, useState } from 'react'
import { bodyCompForecast, type BodyCompForecast } from '../bodyComp'
import { Icon, Sheet } from '../components/ui'
import { dateLabel, fmtKg, haptic, shortDate, today } from '../lib'
import { useNav } from '../nav'
import { useStore } from '../store'
import { BodyDataFields } from '../components/PhasePlanner'
import { MEASURE_FIELDS, type MeasureKey, type Measurement } from '../types'

/** Tiny inline trend line for one measurement. */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="spark-empty" />
  const min = Math.min(...values)
  const max = Math.max(...values)
  const W = 72
  const H = 22
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * W},${H - 2 - ((v - min) / (max - min || 1)) * (H - 4)}`)
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="spark" aria-hidden="true">
      <polyline points={pts.join(' ')} fill="none" style={{ stroke: 'var(--chart-bar, #c7c7cc)' }} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export function Measures() {
  const { measurements, saveMeasurement, deleteMeasurement, weights, phases, workouts } = useStore()
  const forecast = useMemo(() => bodyCompForecast({ measurements, weights, phases, workouts, today: today() }), [measurements, weights, phases, workouts])
  const nav = useNav()
  const [editing, setEditing] = useState<Measurement | null>(null)
  const latest = measurements[measurements.length - 1]

  return (
    <div className="screen no-tabs">
      <div className="wo-head">
        <button className="icon-btn" onClick={nav.pop} aria-label={t('Zurück', 'Back')}><Icon.back /></button>
        <div className="grow">
          <div className="name">{t('Körpermaße', 'Measurements')}</div>
          <div className="wo-timer">{latest ? t(`Zuletzt ${dateLabel(latest.date)}`, `Last ${dateLabel(latest.date)}`) : t('Noch nichts gemessen', 'Nothing measured yet')}</div>
        </div>
        <button className="btn btn-chrome btn-sm" onClick={() => setEditing({ date: today(), ...stripDate(latest) })}>{t('Messen', 'Measure')}</button>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>{t('Körperdaten', 'Body data')}</div>
        <BodyDataFields />
      </div>

      <div className="card" style={{ marginTop: 12, padding: '4px 16px' }}>
        {MEASURE_FIELDS.map((f) => {
          const series = measurements.filter((m) => m[f.key] != null).map((m) => m[f.key]!)
          const now = series[series.length - 1]
          const first = series[0]
          const diff = now != null && first != null && series.length > 1 ? now - first : null
          return (
            <div className="measure-row" key={f.key}>
              <span className="muted">{f.label}</span>
              <Spark values={series} />
              <span className="num measure-val">{now != null ? `${fmtKg(now)} ${f.unit}` : '–'}</span>
              <span className="num faint measure-diff">{diff != null ? `${diff > 0 ? '+' : ''}${fmtKg(Math.round(diff * 10) / 10)}` : ''}</span>
            </div>
          )
        })}
      </div>
      <p className="faint" style={{ fontSize: 12, margin: '8px 4px 0' }}>{t('Veränderung jeweils seit der ersten Messung. Am besten morgens, entspannt, immer an derselben Stelle messen.', 'Change since the first measurement. Best measured in the morning, relaxed, always at the same spot.')}</p>

      {forecast ? <Forecast f={forecast} /> : measurements.length > 0 && (
        <p className="faint" style={{ fontSize: 12, margin: '10px 4px 0' }}>{t('Trag einmal deinen Körperfettanteil (KFA) ein – dann rechnet VIS aus Gewicht und Training eine Prognose für KFA und Muskelmasse.', 'Enter your body fat once – then VIS forecasts body fat and muscle mass from your weight and training.')}</p>
      )}

      {measurements.length > 0 && (
        <>
          <div className="section-title"><h2>{t('Verlauf', 'History')}</h2></div>
          <div className="card" style={{ padding: '4px 14px' }}>
            {[...measurements].reverse().map((m) => (
              <button key={m.date} className="list-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setEditing(m)}>
                <div className="grow">{dateLabel(m.date)}</div>
                <span className="faint" style={{ fontSize: 13 }}>{MEASURE_FIELDS.filter((f) => m[f.key] != null).length} {t('Werte', 'values')}</span>
                <span className="chev"><Icon.chevron /></span>
              </button>
            ))}
          </div>
        </>
      )}

      {editing && (
        <MeasureSheet
          initial={editing}
          exists={measurements.some((m) => m.date === editing.date)}
          onClose={() => setEditing(null)}
          onSave={(m) => { haptic(); saveMeasurement(m); setEditing(null) }}
          onDelete={(d) => { deleteMeasurement(d); setEditing(null) }}
        />
      )}
    </div>
  )
}

function stripDate(m?: Measurement): Partial<Measurement> {
  if (!m) return {}
  const rest: Partial<Measurement> = { ...m }
  delete rest.date
  return rest
}

function MeasureSheet({ initial, exists, onClose, onSave, onDelete }: {
  initial: Measurement
  exists: boolean
  onClose: () => void
  onSave: (m: Measurement) => void
  onDelete: (date: string) => void
}) {
  const [date, setDate] = useState(initial.date)
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(MEASURE_FIELDS.map((f) => [f.key, initial[f.key] != null ? fmtKg(initial[f.key]!) : ''])))

  const save = () => {
    const m: Measurement = { date }
    for (const f of MEASURE_FIELDS) {
      const v = Number(vals[f.key].replace(',', '.'))
      if (vals[f.key].trim() && v > 0) m[f.key as MeasureKey] = Math.round(v * 10) / 10
    }
    onSave(m)
  }

  return (
    <Sheet onClose={onClose}>
      <h3>{exists ? t(`Messung vom ${shortDate(initial.date)}`, `Measurement of ${shortDate(initial.date)}`) : t('Neue Messung', 'New measurement')}</h3>
      <p className="faint" style={{ fontSize: 13 }}>{t('Vorausgefüllt mit deinen letzten Werten – nur ändern, was du neu gemessen hast.', 'Pre-filled with your last values – only change what you measured again.')}</p>
      <label className="lbl">{t('Datum', 'Date')}</label>
      <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
      <div className="measure-grid">
        {MEASURE_FIELDS.map((f) => (
          <label key={f.key} className="measure-field">
            <span>{f.label}</span>
            <span className="measure-input">
              <input inputMode="decimal" value={vals[f.key]} placeholder="–"
                onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} onFocus={(e) => e.target.select()} />
              <small>{f.unit}</small>
            </span>
          </label>
        ))}
      </div>
      <button className="btn btn-chrome btn-block" style={{ marginTop: 16 }} onClick={save}>{t('Speichern', 'Save')}</button>
      {exists && <button className="btn btn-danger btn-block" style={{ marginTop: 10 }} onClick={() => onDelete(initial.date)}>{t('Messung löschen', 'Delete measurement')}</button>}
    </Sheet>
  )
}

const signed = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${fmtKg(Math.abs(x))}`

/** KFA / muscle now and ahead, with how it was worked out */
function Forecast({ f }: { f: BodyCompForecast }) {
  const cols = [
    { head: t('Heute', 'Today'), v: f.now },
    ...f.ahead.map((a) => ({ head: t(`in ${a.weeks} Wo.`, `in ${a.weeks} wk`), v: a })),
  ]
  const rows: { label: string; unit: string; get: (v: (typeof cols)[number]['v']) => number | null }[] = [
    { label: t('KFA', 'Body fat'), unit: '%', get: (v) => v.fat },
    ...(f.now.muscle != null ? [{ label: t('Muskelmasse', 'Muscle'), unit: 'kg', get: (v: (typeof cols)[number]['v']) => v.muscle }] : []),
    { label: t('Gewicht', 'Weight'), unit: 'kg', get: (v) => v.kg },
  ]
  const pace = f.basis === 'trend'
    ? t(`deinem Gewichtstrend (${signed(f.kgPerWeek)} kg/Woche)`, `your weight trend (${signed(f.kgPerWeek)} kg/week)`)
    : t(`dem Ziel deiner Phase (${signed(f.kgPerWeek)} kg/Woche)`, `your phase's goal (${signed(f.kgPerWeek)} kg/week)`)
  return (
    <>
      <div className="section-title"><h2>{t('Prognose', 'Forecast')}</h2></div>
      <div className="card bc-card">
        <div className="bc-grid">
          <span />
          {cols.map((c, i) => <span key={i} className={'bc-head' + (i === 0 ? ' now' : '')}>{c.head}</span>)}
          {rows.map((r) => (
            <div key={r.label} style={{ display: 'contents' }}>
              <span className="bc-label">{r.label}</span>
              {cols.map((c, i) => {
                const v = r.get(c.v)
                return <span key={i} className={'num bc-val' + (i === 0 ? ' now' : '')}>{v != null ? fmtKg(v) : '–'}<small> {r.unit}</small></span>
              })}
            </div>
          ))}
        </div>
        {f.measured && (
          <div className="bc-measured">
            {t('Deine Messungen selbst', 'Your measurements themselves')}: <b className="num">{signed(f.measured.fatPer4w)} %-{t('Pkt.', 'pts')}</b>
            {f.measured.musclePer4w != null && <> · <b className="num">{signed(f.measured.musclePer4w)} kg</b> {t('Muskeln', 'muscle')}</>} {t('pro 4 Wochen', 'per 4 weeks')}
          </div>
        )}
        <p className="faint bc-note">
          {t(`Ab deiner Messung vom ${shortDate(f.base.date)} (${fmtKg(f.base.fat)} %${f.base.muscle != null ? `, ${fmtKg(f.base.muscle)} kg Muskeln` : ''}) gerechnet – mit ${pace} und ${fmtKg(f.trainingPerWeek)} Workouts pro Woche. Eine Schätzung: je öfter du misst (am besten alle 2–4 Wochen, gleiche Waage, gleiche Uhrzeit), desto genauer.`,
            `Worked out from your measurement of ${shortDate(f.base.date)} (${fmtKg(f.base.fat)} %${f.base.muscle != null ? `, ${fmtKg(f.base.muscle)} kg muscle` : ''}) – with ${pace} and ${fmtKg(f.trainingPerWeek)} workouts a week. An estimate: the more often you measure (ideally every 2–4 weeks, same scale, same time), the better it gets.`)}
        </p>
      </div>
    </>
  )
}
