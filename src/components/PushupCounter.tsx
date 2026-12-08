import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { haptic } from '../lib'
import { webPushup, type PushupState } from '../pushupWeb'

/**
 * Push-ups counted with the front camera (web app): the phone lies under the face,
 * every "down and back up" is one rep. A short countdown gives time to get into
 * position; "Fertig" hands the count back to the set.
 */
export function PushupCounter({ onDone, onClose }: { onDone: (reps: number) => void; onClose: () => void }) {
  const [phase, setPhase] = useState<'ready' | 'count' | 'run'>('ready')
  const [left, setLeft] = useState(3)
  const [reps, setReps] = useState(0)
  const [st, setSt] = useState<PushupState>({ tracking: false, down: false, level: 1 })
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const stopRef = useRef<(() => Promise<number>) | null>(null)
  /** false once the counter is closed – a camera that only starts afterwards is stopped right away */
  const open = useRef(true)

  const begin = () => {
    haptic()
    setErr('')
    webPushup.preload()
    setPhase('count')
    setLeft(3)
  }
  // countdown, then the camera starts counting
  useEffect(() => {
    if (phase !== 'count') return
    if (left === 0) {
      setPhase('run')
      setLoading(true)
      webPushup.start(video.current!, (n) => { setReps(n); haptic() }, setSt).then((stop) => {
        setLoading(false)
        if (open.current) stopRef.current = stop
        else void stop() // closed while the camera was still starting
      }).catch((e) => { setLoading(false); setErr(String((e as Error).message ?? e)); setPhase('ready') })
      return
    }
    const id = setTimeout(() => { setLeft((x) => x - 1); haptic() }, 1000)
    return () => clearTimeout(id)
  }, [phase, left])
  useEffect(() => {
    open.current = true
    return () => { open.current = false; void stopRef.current?.() }
  }, [])

  const finish = async () => {
    const n = (await stopRef.current?.()) ?? reps
    stopRef.current = null
    onDone(Math.max(n, reps))
  }
  const reset = async () => {
    await stopRef.current?.()
    stopRef.current = null
    setReps(0)
    setPhase('ready')
  }

  return createPortal(
    <div className="pc">
      <div className="pc-top">
        <button className="icon-btn" onClick={async () => { await stopRef.current?.(); onClose() }} aria-label={t('Schließen', 'Close')}>✕</button>
        <span className="pc-title">{t('Liegestütze zählen', 'Count push-ups')}</span>
        <span style={{ width: 40 }} />
      </div>

      {phase === 'ready' && (
        <div className="pc-ready">
          <div className="pc-phone" aria-hidden="true"><span /></div>
          <h2>{t('Handy unter dein Gesicht', 'Phone under your face')}</h2>
          <p>{t('Leg dein Handy mit dem Display nach oben auf den Boden, genau unter dein Gesicht. Die Frontkamera erkennt dein Gesicht – jedes Mal runter und wieder hoch zählt als eine Wiederholung. Es bleibt alles auf dem Handy.', 'Lay your phone screen up on the floor, right under your face. The front camera finds your face – every time down and back up counts as one rep. Nothing leaves your phone.')}</p>
          <p className="pc-tip">{t('Tipp: gutes Licht, Gesicht ganz im Bild, wenn die Arme gestreckt sind.', 'Tip: good light, whole face in view with your arms straight.')}</p>
          {err && <div className="hint" style={{ color: 'var(--danger)' }}><span>{err}</span></div>}
          <button className="btn btn-chrome btn-block pc-go" onClick={begin}>{t('Start', 'Start')}</button>
        </div>
      )}

      {phase === 'count' && <div className="pc-countdown num" key={left}>{left || '•'}</div>}

      <div className="pc-run" style={phase === 'run' ? undefined : { display: 'none' }}>
        <div className={'pc-cam' + (st.tracking ? ' on' : '')}><video ref={video} muted playsInline autoPlay /></div>
        <div className={'pc-status' + (st.tracking ? ' on' : '')}>
          {loading ? t('Kamera startet…', 'Starting camera…') : st.tracking ? t('Gesicht erkannt', 'Face found') : t('Kein Gesicht – schau aufs Display', 'No face – look at the screen')}
        </div>
        <div className="pc-count num" key={reps}>{reps}</div>
        <div className="pc-label">{reps === 1 ? t('Wiederholung', 'rep') : t('Wiederholungen', 'reps')}</div>
        <div className="pc-meter" aria-hidden="true">
          <div className="pc-meter-fill" style={{ height: `${(st.tracking ? st.level : 0) * 100}%` }} />
          <span className={'pc-meter-tag' + (st.down ? ' down' : '')}>{st.down ? t('hoch!', 'up!') : t('runter', 'down')}</span>
        </div>
        <div className="pc-actions">
          <button className="btn btn-ghost" onClick={reset}>{t('Neu', 'Reset')}</button>
          <button className="btn btn-chrome" onClick={finish}>{t(`Fertig · ${reps} übernehmen`, `Done · use ${reps}`)}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
