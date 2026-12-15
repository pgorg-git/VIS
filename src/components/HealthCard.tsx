import { useEffect, useState } from 'react'
import {
  activityAverage, healthAvailable, healthConnect, healthKind, healthName, healthReason, healthSettings,
  lastHealthSync, setHealthSettings, sleepAverage, useActivity, useSleep, type HealthSettings,
} from '../health'
import { dec, t } from '../i18n'
import { fmtInt, haptic } from '../lib'

/**
 * Settings › Health apps. In the iOS app: Apple Health, in the Android app: Health
 * Connect (Samsung Health, Google Fit, Garmin …). In the browser only a note.
 */
export function HealthCard() {
  const kind = healthKind()
  const [s, setS] = useState<HealthSettings>(healthSettings)
  const [avail, setAvail] = useState<{ available: boolean; reason?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [last, setLast] = useState(lastHealthSync)
  const days = useActivity()
  const week = activityAverage(days, 7)
  const sleep = sleepAverage(useSleep())

  useEffect(() => {
    if (kind) healthAvailable().then(setAvail)
    const up = () => { setS(healthSettings()); setLast(lastHealthSync()) }
    window.addEventListener('vis-health', up)
    return () => window.removeEventListener('vis-health', up)
  }, [kind])

  if (!kind) {
    return (
      <div className="card" style={{ fontSize: 14, lineHeight: 1.5 }}>
        <div style={{ fontWeight: 600 }}>{t('Apple Health, Samsung Health, Garmin …', 'Apple Health, Samsung Health, Garmin …')}</div>
        <div className="faint" style={{ fontSize: 13, marginTop: 4 }}>
          {t('Die Verbindung zu Gesundheits-Apps gibt es in der VIS-App für iPhone (Apple Health) und Android (Health Connect: Samsung Health, Google Fit …). Im Browser haben Webseiten keinen Zugriff darauf. Garmin: in Garmin Connect die Verbindung zu Apple Health bzw. Health Connect einschalten.',
            'Health app connections are part of the VIS app for iPhone (Apple Health) and Android (Health Connect: Samsung Health, Google Fit …). Websites have no access to them. Garmin: turn on the Apple Health / Health Connect link in Garmin Connect.')}
        </div>
      </div>
    )
  }

  const save = (next: HealthSettings) => { setS(next); setHealthSettings(next) }
  const turnOn = async () => {
    setBusy(true); setErr(null)
    const ok = await healthConnect()
    setBusy(false)
    if (!ok) { setErr(t(`Kein Zugriff – in ${healthName(kind)} die Freigaben für VIS erlauben.`, `No access – allow VIS in ${healthName(kind)}.`)); return }
    haptic(true)
    save({ ...s, on: true })
    window.dispatchEvent(new CustomEvent('vis-health-sync'))
  }
  const opt = (k: keyof Omit<HealthSettings, 'on'>, label: string, sub: string) => (
    <div className="list-row" key={k} style={{ alignItems: 'center', gap: 10 }}>
      <div className="grow">{label}<div className="faint" style={{ fontSize: 12 }}>{sub}</div></div>
      <div className="segmented" style={{ width: 110, flexShrink: 0 }}>
        <button className={!s[k] ? 'on' : ''} onClick={() => save({ ...s, [k]: false })}>{t('Aus', 'Off')}</button>
        <button className={s[k] ? 'on' : ''} onClick={() => { save({ ...s, [k]: true }); window.dispatchEvent(new CustomEvent('vis-health-sync')) }}>{t('An', 'On')}</button>
      </div>
    </div>
  )
  const via = kind === 'apple'
    ? t('Garmin, Waagen, Apple Watch & Co. kommen über Apple Health mit.', 'Garmin, scales, Apple Watch & co. come along through Apple Health.')
    : t('Samsung Health, Google Fit, Garmin & Co. kommen über Health Connect mit.', 'Samsung Health, Google Fit, Garmin & co. come along through Health Connect.')

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div className="grow">
          <div style={{ fontWeight: 600 }}>{healthName(kind)}</div>
          <div className="faint" style={{ fontSize: 13 }}>
            {avail && !avail.available ? healthReason(avail.reason)
              : s.on ? (last ? t(`Verbunden · zuletzt ${new Date(last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, `Connected · last ${new Date(last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`) : t('Verbunden', 'Connected'))
                : via}
          </div>
        </div>
        {avail?.available !== false && (s.on
          ? <button className="btn btn-ghost btn-sm" onClick={() => save({ ...s, on: false })}>{t('Trennen', 'Disconnect')}</button>
          : <button className="btn btn-chrome btn-sm" disabled={busy || !avail} onClick={turnOn}>{t('Verbinden', 'Connect')}</button>)}
      </div>
      {err && <div className="faint" style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }}>{err}</div>}
      {s.on && (
        <div className="menu" style={{ marginTop: 12 }}>
          {opt('weight', t('Gewicht', 'Weight'), t('Waage & andere Apps lesen, VIS-Einträge schreiben', 'Read scales & other apps, write VIS entries'))}
          {opt('workouts', t('Workouts', 'Workouts'), t('Beendete Trainings als Krafttraining speichern', 'Save finished workouts as strength training'))}
          {opt('nutrition', t('Ernährung', 'Nutrition'), t('Kalorien & Makros pro Tag schreiben', 'Write calories & macros per day'))}
          {opt('activity', t('Schritte & aktive Kalorien', 'Steps & active calories'), t('Für Check-in und Phasenplanung', 'For the check-in and phase planning'))}
          {s.activity && week && (
            <div className="list-row"><div className="grow faint" style={{ fontSize: 13 }}>{t('Ø letzte 7 Tage', 'Avg last 7 days')}</div>
              <b className="num" style={{ fontSize: 13 }}>{fmtInt(week.steps)} {t('Schritte', 'steps')} · {fmtInt(week.activeKcal)} kcal</b></div>
          )}
          {opt('sleep', t('Schlaf', 'Sleep'), t('Schlafdauer lesen – für Check-in und Wochenbericht', 'Read sleep duration – for the check-in and week report'))}
          {s.sleep && sleep && (
            <div className="list-row"><div className="grow faint" style={{ fontSize: 13 }}>{t('Ø letzte 7 Nächte', 'Avg last 7 nights')}</div>
              <b className="num" style={{ fontSize: 13 }}>{dec(sleep.hours, 1)} h</b></div>
          )}
        </div>
      )}
    </div>
  )
}
