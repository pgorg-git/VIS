import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { portraitStyle, useDeviceTurn } from '../camera'
import * as cloud from '../cloud'
import { t } from '../i18n'
import { haptic } from '../lib'
import { listen, motionPermission, type Recording } from '../repCounter'
import { usePlan } from './AiCredit'
import { Tap } from './ui'

/**
 * Rep counter: the phone lies on the machine's weight stack and counts every rep
 * with the motion sensor. Start opens a full-screen page – big enough to read from
 * the seat – which counts, ends by itself when the stack rests and can save the set
 * straight away. Dev accounts can also send the raw recording with the true count,
 * to tune the detection on real machines.
 */
type Stage = 'off' | 'countdown' | 'counting' | 'done' | 'nosensor' | 'denied'

/** exercises the counter was last used for: the set editor opens in sensor mode there */
const KEY = 'vis.sensorExercises'
export function sensorRemembered(id: string): boolean {
  try { return (JSON.parse(localStorage.getItem(KEY) || '[]') as string[]).includes(id) } catch { return false }
}
export function rememberSensor(id: string, on: boolean) {
  try {
    const list = (JSON.parse(localStorage.getItem(KEY) || '[]') as string[]).filter((x) => x !== id)
    if (on) list.push(id)
    localStorage.setItem(KEY, JSON.stringify(list.slice(-60)))
  } catch { /* ignore */ }
}

export function RepSensor({ exercise, weight, reps, saveLabel, onReps, onSave }: {
  exercise: string
  /** shown on the counting page */
  weight: string
  reps: number
  /** the save button on the result page: "Save set" or, when RIR is still to pick, "Next" */
  saveLabel: string
  onReps: (n: number) => void
  onSave: (n: number) => void
}) {
  const plan = usePlan()
  const dev = plan?.plan === 'dev'
  const turn = useDeviceTurn()
  const [stage, setStage] = useState<Stage>('off')
  const [count, setCount] = useState(0)
  const [left, setLeft] = useState(3)
  const [counted, setCounted] = useState(false) // a set was counted in this sheet
  const stop = useRef<(() => void) | null>(null)
  const rec = useRef<Recording | null>(null)
  const lock = useRef<{ release: () => Promise<void> } | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const [measured, setMeasured] = useState(0) // what the sensor counted (for the dev recording)
  const [sent, setSent] = useState<'no' | 'busy' | 'ok' | string>('no')

  const halt = () => {
    stop.current?.(); stop.current = null
    if (timer.current) { clearInterval(timer.current); timer.current = null }
    lock.current?.release().catch(() => {}); lock.current = null
  }
  const end = (next: Stage) => { halt(); setStage(next) }
  // leaving the sheet mid-set stops the sensor
  useEffect(() => halt, [])

  const start = async () => {
    haptic()
    halt()
    // iPhone: the permission prompt must come straight from the tap
    if (!(await motionPermission())) { setStage('denied'); return }
    try {
      lock.current = await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null
    } catch { /* screen may dim – fine */ }
    setCount(0); setSent('no')
    setStage('countdown'); setLeft(3)
    // the sensor listens already during the countdown: the phone lying still on the
    // stack gives the exact direction of gravity, so the first rep counts too
    rec.current = dev ? { startedAt: new Date().toISOString(), samples: [], reps: [] } : null
    stop.current = listen(
      (c) => { setCount(c); onReps(c); haptic() },
      () => { haptic(true); end('done') },
      () => end('nosensor'),
      rec.current ?? undefined,
      3000,
    )
    let n = 3
    timer.current = setInterval(() => {
      n -= 1
      setLeft(n)
      if (n > 0) return
      if (timer.current) { clearInterval(timer.current); timer.current = null }
      haptic(true)
      setStage('counting')
    }, 1000)
  }

  const finish = () => { haptic(true); end('done') }
  useEffect(() => { if (stage === 'done') { setMeasured(count); setCounted(true) } }, [stage]) // eslint-disable-line react-hooks/exhaustive-deps

  const adjust = (d: number) => { haptic(); const n = Math.max(0, count + d); setCount(n); onReps(n) }
  const close = () => { haptic(); end('off') }
  const save = () => { haptic(true); end('off'); onSave(count) }

  const send = async () => {
    if (!cloud.supabase || !rec.current) return
    setSent('busy')
    const { error } = await cloud.supabase.from('rep_recordings').insert({
      exercise, counted: measured, actual: count,
      data: { ...rec.current, ua: navigator.userAgent },
    })
    setSent(error ? error.message : 'ok')
  }

  const page = stage !== 'off' && createPortal(
    <div className={'repscreen ' + stage}>
      <div className="cam-layer" style={portraitStyle(turn)}>
        <div className="foodcam-top">
          <button className="foodcam-round" onClick={close} aria-label={t('Schließen', 'Close')}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
          <div className="foodcam-brand">VIS</div>
          <span className="foodcam-round ghost" />
        </div>
        <div className="repscreen-ex">
          <b>{exercise}</b>
          <span className="num">{weight} kg</span>
        </div>

        <div className="repscreen-mid">
          {(stage === 'countdown' || stage === 'counting' || stage === 'done') && (
            <div className="repscreen-ring">
              <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92" /></svg>
              {stage === 'countdown'
                ? <div className="repscreen-num count num" key={'c' + left}>{left}</div>
                : <div className="repscreen-num num" key={count}>{count}</div>}
              {stage !== 'countdown' && <div className="repscreen-unit">{count === 1 ? t('Wiederholung', 'rep') : t('Wiederholungen', 'reps')}</div>}
              {stage === 'counting' && <i className="repscreen-pulse" key={'p' + count} />}
            </div>
          )}
          {stage === 'nosensor' && <p className="repscreen-msg">{t('Dieses Gerät liefert keine Bewegungsdaten.', 'This device gives no motion data.')}</p>}
          {stage === 'denied' && <p className="repscreen-msg">{t('Kein Zugriff auf Bewegungsdaten – in den Einstellungen für VIS erlauben.', 'No access to motion data – allow it for VIS in Settings.')}</p>}
        </div>

        <div className="repscreen-hint">
          {stage === 'countdown' && t('Handy flach auf den Gewichtsstapel legen', 'Lay the phone flat on the weight stack')}
          {stage === 'counting' && t('Zählt bei jedem Absetzen · endet von selbst, wenn der Stapel ruht', 'Counts every time the stack lands · stops by itself when it rests')}
          {stage === 'done' && t('Stimmt nicht? Mit − und + korrigieren.', 'Off? Correct it with − and +.')}
        </div>

        <div className="repscreen-bar">
          {(stage === 'countdown' || stage === 'counting') && (
            <button className="repscreen-btn" onClick={finish} disabled={stage === 'countdown'}>{t('Fertig', 'Done')}</button>
          )}
          {stage === 'done' && (
            <>
              <div className="repscreen-adjust">
                <button className="foodcam-round" onClick={() => adjust(-1)} aria-label="−1">−</button>
                <button className="repscreen-again" onClick={start}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>
                  {t('Nochmal', 'Again')}
                </button>
                <button className="foodcam-round" onClick={() => adjust(1)} aria-label="+1">+</button>
              </div>
              <Tap className="btn btn-chrome btn-block" onClick={save}>{saveLabel}</Tap>
              {dev && rec.current && (
                <div className="repscreen-dev">
                  <span>{t(`Test · Sensor: ${measured}, echt: ${count}`, `Test · sensor: ${measured}, real: ${count}`)}</span>
                  <button disabled={sent === 'busy' || sent === 'ok'} onClick={send}>
                    {sent === 'ok' ? t('Gesendet ✓', 'Sent ✓') : sent === 'busy' ? '…' : t('Aufzeichnung senden', 'Send recording')}
                  </button>
                  {sent !== 'no' && sent !== 'ok' && sent !== 'busy' && <small>{sent}</small>}
                </div>
              )}
            </>
          )}
          {(stage === 'nosensor' || stage === 'denied') && <button className="repscreen-btn" onClick={close}>OK</button>}
        </div>
      </div>
    </div>,
    document.body,
  )

  return (
    <div className={'repsensor' + (counted ? ' counted' : '')}>
      {counted
        ? <div className="repsensor-big num">{reps}</div>
        : (
          <svg className="repsensor-ico" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M3 9v6M21 9v6M12 7v4m-2-2 2-2 2 2M12 17v-4m-2 2 2 2 2-2" />
          </svg>
        )}
      <div className="repsensor-txt">
        {counted
          ? t('gezählt', 'counted')
          : t('Handy auf den Stapel legen – VIS zählt mit.', 'Put the phone on the stack – VIS counts along.')}
      </div>
      <Tap className="btn btn-chrome btn-sm" onClick={start}>{counted ? t('Nochmal', 'Again') : t('Start', 'Start')}</Tap>
      {page}
    </div>
  )
}
