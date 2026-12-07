import { useEffect, useRef, useState } from 'react'
import * as cloud from '../cloud'
import { t } from '../i18n'
import { haptic } from '../lib'
import { listen, motionPermission, type Recording } from '../repCounter'
import { usePlan } from './AiCredit'
import { Tap } from './ui'

/**
 * Third way to enter reps (prototype): the phone lies on the machine's weight stack
 * and counts every up-and-down with the motion sensor. Dev accounts can send the raw
 * recording with the true count, to tune the detection on real machines.
 */
type Stage = 'idle' | 'countdown' | 'counting' | 'done' | 'nosensor' | 'denied'

export function RepSensor({ exercise, onReps }: { exercise: string; onReps: (n: number) => void }) {
  const plan = usePlan()
  const dev = plan?.plan === 'dev'
  const [stage, setStage] = useState<Stage>('idle')
  const [count, setCount] = useState(0)
  const [left, setLeft] = useState(3)
  const stop = useRef<(() => void) | null>(null)
  const rec = useRef<Recording | null>(null)
  const lock = useRef<{ release: () => Promise<void> } | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const [actual, setActual] = useState(0)
  const [sent, setSent] = useState<'no' | 'busy' | 'ok' | string>('no')

  const end = (next: Stage) => {
    stop.current?.(); stop.current = null
    if (timer.current) { clearInterval(timer.current); timer.current = null }
    lock.current?.release().catch(() => {}); lock.current = null
    setStage(next)
  }
  // leaving the sheet or the mode mid-set stops the sensor
  useEffect(() => () => end('idle'), []) // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    haptic()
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
  useEffect(() => { if (stage === 'done') setActual(count) }, [stage, count])

  const send = async () => {
    if (!cloud.supabase || !rec.current) return
    setSent('busy')
    const { error } = await cloud.supabase.from('rep_recordings').insert({
      exercise, counted: count, actual,
      data: { ...rec.current, ua: navigator.userAgent },
    })
    setSent(error ? error.message : 'ok')
  }

  return (
    <div className={'repsensor ' + stage}>
      {stage === 'idle' && (
        <>
          <svg className="repsensor-ico" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M3 9v6M21 9v6M12 7v4m-2-2 2-2 2 2M12 17v-4m-2 2 2 2 2-2" />
          </svg>
          <div className="repsensor-txt">{t('Handy auf den Gewichtsstapel legen – VIS zählt mit.', 'Put the phone on the weight stack – VIS counts along.')}</div>
          <Tap className="btn btn-chrome btn-sm" onClick={start}>{t('Start', 'Start')}</Tap>
        </>
      )}
      {stage === 'countdown' && (
        <>
          <div className="repsensor-big num">{left}</div>
          <div className="repsensor-txt">{t('Jetzt auf den Stapel legen', 'Put it on the stack now')}</div>
        </>
      )}
      {stage === 'counting' && (
        <>
          <div className="repsensor-big num" key={count}>{count}</div>
          <div className="repsensor-txt">{t('Zählt … endet von selbst, wenn der Stapel ruht', 'Counting … stops by itself when the stack rests')}</div>
          <button className="btn btn-ghost btn-sm" onClick={finish}>{t('Fertig', 'Done')}</button>
        </>
      )}
      {stage === 'done' && (
        <>
          <div className="repsensor-big num">{count}</div>
          <div className="repsensor-txt">{t('Wiederholungen – stimmt was nicht, im Drehrad korrigieren.', 'reps – if it’s off, correct it on the wheel.')}</div>
          <button className="btn btn-ghost btn-sm" onClick={start}>{t('Nochmal', 'Again')}</button>
          {dev && rec.current && (
            <div className="repsensor-dev">
              <span>{t('Test: tatsächlich', 'Test: actually')}</span>
              <button className="icon-btn" onClick={() => setActual(Math.max(0, actual - 1))}>−</button>
              <b className="num">{actual}</b>
              <button className="icon-btn" onClick={() => setActual(actual + 1)}>+</button>
              <button className="btn btn-ghost btn-sm" disabled={sent === 'busy' || sent === 'ok'} onClick={send}>
                {sent === 'ok' ? t('Gesendet ✓', 'Sent ✓') : sent === 'busy' ? '…' : t('Aufzeichnung senden', 'Send recording')}
              </button>
              {sent !== 'no' && sent !== 'ok' && sent !== 'busy' && <small style={{ color: 'var(--danger)' }}>{sent}</small>}
            </div>
          )}
        </>
      )}
      {stage === 'nosensor' && (
        <>
          <div className="repsensor-txt">{t('Dieses Gerät liefert keine Bewegungsdaten.', 'This device gives no motion data.')}</div>
          <button className="btn btn-ghost btn-sm" onClick={() => setStage('idle')}>OK</button>
        </>
      )}
      {stage === 'denied' && (
        <>
          <div className="repsensor-txt">{t('Kein Zugriff auf Bewegungsdaten – in den Einstellungen für VIS erlauben.', 'No access to motion data – allow it for VIS in Settings.')}</div>
          <button className="btn btn-ghost btn-sm" onClick={() => setStage('idle')}>OK</button>
        </>
      )}
    </div>
  )
}
