import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { openCamera, portraitStyle, releaseCamera, useDeviceTurn } from '../camera'
import { haptic } from '../lib'
import { Tap } from './ui'

/**
 * Full-screen camera page for the AI food photo, built like the barcode scanner:
 * VIS on top, a clean frame where the meal should sit, a shutter at the bottom.
 * After the shot the picture stays, the two optional fields appear and the
 * shutter becomes the "analyse" button in the same spot.
 */
export function FoodCamera({ onClose, onShot }: {
  onClose: () => void
  onShot: (file: File, note: string, grams?: number) => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [tryNo, setTryNo] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  /** first camera frame painted: the video fades in already full-screen */
  const [live, setLive] = useState(false)
  const [shot, setShot] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [weight, setWeight] = useState('')
  const [flash, setFlash] = useState(false)
  const turn = useDeviceTurn()
  // keyboard: how much of the page bottom is hidden (measured against the visible viewport)
  const page = useRef<HTMLDivElement>(null)
  const [covered, setCovered] = useState(0)
  useEffect(() => {
    if (!shot) { setCovered(0); return }
    const vv = window.visualViewport
    let raf = 0
    const measure = () => {
      const el = page.current
      if (!el) return
      const kb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb')) || 0
      const seen = vv ? vv.offsetTop + vv.height : window.innerHeight
      const hidden = Math.max(0, el.getBoundingClientRect().bottom - seen)
      setCovered(Math.round(Math.max(kb, hidden > 60 ? hidden : 0)))
    }
    // the keyboard animates in: keep measuring for a moment after a field gets / loses focus
    const burst = () => {
      cancelAnimationFrame(raf)
      const until = performance.now() + 700
      const tick = () => { measure(); if (performance.now() < until) raf = requestAnimationFrame(tick) }
      tick()
    }
    vv?.addEventListener('resize', measure)
    vv?.addEventListener('scroll', measure)
    document.addEventListener('focusin', burst)
    document.addEventListener('focusout', burst)
    const mo = new MutationObserver(measure) // --kb set by viewport.ts / the iOS app
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] })
    measure()
    return () => {
      cancelAnimationFrame(raf)
      vv?.removeEventListener('resize', measure)
      vv?.removeEventListener('scroll', measure)
      document.removeEventListener('focusin', burst)
      document.removeEventListener('focusout', burst)
      mo.disconnect()
    }
  }, [shot])
  // flashlight: only offered when the camera reports it (or on iPhone, where we just try)
  const track = useRef<MediaStreamTrack | null>(null)
  const [torchAvail, setTorchAvail] = useState(false)
  const [torch, setTorch] = useState(false)

  // camera runs only while no picture is taken
  useEffect(() => {
    if (shot) return
    let cancelled = false
    const el = video.current
    setErr(null)
    setReady(false)
    setLive(false)
    setTorch(false)
    ;(async () => {
      try {
        if (!el) return
        const stream = await openCamera(el, true)
        if (cancelled) { releaseCamera(el); return }
        const vt = stream.getVideoTracks()[0] ?? null
        track.current = vt
        const caps = (vt?.getCapabilities?.() ?? {}) as { torch?: boolean }
        setTorchAvail(!!caps.torch || /iPhone|iPad|iPod/.test(navigator.userAgent))
        setReady(true)
        // wait until a frame has actually been drawn at full size, then show it
        const shown = () => { if (!cancelled) setLive(true) }
        const rv = (el as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback
        if (rv) rv.call(el, () => requestAnimationFrame(shown))
        else setTimeout(shown, 120)
      } catch (e) {
        if (cancelled) return
        releaseCamera(el)
        setErr((e as Error).name === 'NotAllowedError'
          ? t('Kein Kamerazugriff – in den Einstellungen erlauben oder ein Foto aus der Galerie wählen.', 'No camera access – allow it in Settings or pick a photo from the gallery.')
          : t('Kamera bleibt schwarz – tippe auf „Neu starten“.', 'Camera stays black – tap “Restart”.'))
      }
    })()
    return () => { cancelled = true; releaseCamera(el) }
  }, [tryNo, shot])

  // leaving the app kills the camera on iOS: start fresh on return
  useEffect(() => {
    const onVis = () => { if (!document.hidden) setTryNo((n) => n + 1) }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (!shot) { setUrl(''); return }
    const u = URL.createObjectURL(shot)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [shot])

  const toggleTorch = async () => {
    const tr = track.current
    if (!tr || tr.readyState !== 'live') return
    try {
      await tr.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] })
      setTorch(!torch)
    } catch { setTorchAvail(false) }
  }

  // the picture is exactly what is visible on screen (the video is cropped to fill it)
  const take = () => {
    const el = video.current
    if (!el || !ready || !el.videoWidth) return
    haptic(true)
    const vw = el.videoWidth, vh = el.videoHeight
    const k = Math.max(el.clientWidth / vw, el.clientHeight / vh)
    const sw = Math.min(vw, el.clientWidth / k), sh = Math.min(vh, el.clientHeight / k)
    const c = document.createElement('canvas')
    c.width = Math.round(sw)
    c.height = Math.round(sh)
    c.getContext('2d')!.drawImage(el, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height)
    setFlash(true)
    setTimeout(() => setFlash(false), 220)
    c.toBlob((b) => { if (b) setShot(new File([b], 'essen.jpg', { type: 'image/jpeg' })) }, 'image/jpeg', 0.92)
  }

  const analyse = () => {
    if (!shot) return
    haptic()
    onShot(shot, note.trim(), Number(weight.replace(',', '.')) || undefined)
  }

  const retake = () => { haptic(); setShot(null) }

  return createPortal(
    <div ref={page} className={'foodcam' + (shot ? ' taken' : '') + (covered ? ' kb' : '')}>
      <video ref={video} className={live ? 'on' : ''} playsInline muted autoPlay style={{ visibility: shot ? 'hidden' : undefined }} />
      {url && <img className="foodcam-shot" src={url} alt="" />}
      {flash && <div className="foodcam-flash" />}
      <div className="cam-layer" style={portraitStyle(turn)}>
        <div className="foodcam-top">
          <button className="foodcam-round" onClick={onClose} aria-label={t('Schließen', 'Close')}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
          <div className="foodcam-brand">VIS</div>
          {err && !shot
            ? <button className="foodcam-round" onClick={() => setTryNo((n) => n + 1)} aria-label={t('Neu starten', 'Restart')}>
                <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>
              </button>
            : <span className="foodcam-round ghost" />}
        </div>

        {!shot && (
          <>
            <div className="foodcam-frame"><i /><i /><i /><i /></div>
            <div className="foodcam-hint">{err ?? t('Teller in den Rahmen – von schräg oben', 'Plate inside the frame – from slightly above')}</div>
          </>
        )}

        {shot && (
          <div className="foodcam-panel" style={covered ? { bottom: covered + 12 } : undefined}>
            <label className="lbl">{t('Was ist drin? (optional)', 'What is in it? (optional)')}</label>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('z. B. Reis mit Hühnerbrust, 1 EL Öl', 'e.g. rice with chicken breast, 1 tbsp oil')} />
            <label className="lbl">{t('Gewicht des ganzen Gerichts (optional)', 'Weight of the whole dish (optional)')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input className="input num" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="–" />
              <span className="muted">g</span>
            </div>
          </div>
        )}

        <div className="foodcam-bar">
          {shot
            ? <button className="foodcam-side" onClick={retake}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5" /></svg>
                <span>{t('Neu', 'Retake')}</span>
              </button>
            : <button className="foodcam-side" onClick={() => gallery.current?.click()}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m20.5 15-4.5-4.5L7 19.5" /></svg>
                <span>{t('Galerie', 'Gallery')}</span>
              </button>}

          {shot
            ? <Tap className="foodcam-go" onClick={analyse} aria-label={t('Auswerten', 'Analyse')}>
                <span>
                  <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M12 2.5c.5 4.6 2.9 7 7.5 7.5-4.6.5-7 2.9-7.5 7.5-.5-4.6-2.9-7-7.5-7.5 4.6-.5 7-2.9 7.5-7.5Z" /><path d="M19 15.5c.2 1.8 1.1 2.7 2.9 2.9-1.8.2-2.7 1.1-2.9 2.9-.2-1.8-1.1-2.7-2.9-2.9 1.8-.2 2.7-1.1 2.9-2.9Z" opacity=".75" /></svg>
                </span>
              </Tap>
            : <Tap className={'foodcam-shutter' + (ready ? '' : ' off')} onClick={take} aria-label={t('Foto machen', 'Take photo')}><span /></Tap>}

          {!shot && torchAvail && !err
            ? <button className={'foodcam-side' + (torch ? ' on' : '')} onClick={toggleTorch}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3h10v3l-2 4v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V10L7 6Z" /><path d="M7 6h10M12 13v2" /></svg>
                <span>{t('Licht', 'Light')}</span>
              </button>
            : <span className="foodcam-side ghost" />}
        </div>
        {shot && <div className="foodcam-golabel">{t('Auswerten', 'Analyse')}</div>}
      </div>
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setShot(f); e.target.value = '' }} />
    </div>,
    document.body,
  )
}
