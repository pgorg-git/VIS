import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { haptic } from '../lib'
import { Tap } from './ui'
import { openCamera, portraitStyle, releaseCamera as release, useDeviceTurn } from '../camera'

/**
 * Full-screen barcode scanner (EAN/UPC) using the back camera. The ZXing library
 * is loaded on demand so it doesn't weigh down the app start. Camera handling is
 * shared with the food photo page (../camera).
 */
interface BarcodeDetectorCtor {
  new (o: { formats: string[] }): { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> }
  getSupportedFormats(): Promise<string[]>
}

export function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState<string | null>(null)
  const [tryNo, setTryNo] = useState(0)
  // the parent passes a new callback on every render – don't restart the camera for that
  const onCodeRef = useRef(onCode)
  onCodeRef.current = onCode
  // flashlight: only offered when the camera reports it (or on iPhone, where we just try)
  const track = useRef<MediaStreamTrack | null>(null)
  const [torchAvail, setTorchAvail] = useState(false)
  const [torch, setTorch] = useState(false)
  const [torchMsg, setTorchMsg] = useState<string | null>(null)
  const turn = useDeviceTurn()
  // a focused search field would keep its keyboard (and the space it takes) behind the camera
  useEffect(() => { (document.activeElement as HTMLElement | null)?.blur?.() }, [])

  const toggleTorch = async () => {
    const tr = track.current
    if (!tr || tr.readyState !== 'live') return
    try {
      await tr.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] })
      setTorch(!torch)
      setTorchMsg(null)
    } catch {
      setTorchAvail(false)
      setTorchMsg(t('Licht wird hier leider nicht unterstützt', 'Sorry, the light is not supported here'))
    }
  }

  useEffect(() => {
    let cancelled = false
    let stopDecoding: (() => void) | null = null
    const el = video.current
    setErr(null)
    setTorch(false)
    ;(async () => {
      try {
        if (!el) return
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ])
        const stream = await openCamera(el)
        if (cancelled) { release(el); return }
        const vt = stream.getVideoTracks()[0] ?? null
        track.current = vt
        const caps = (vt?.getCapabilities?.() ?? {}) as { torch?: boolean }
        const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
        setTorchAvail(!!caps.torch || ios)
        // Android often reports the torch only once the camera is running
        if (!caps.torch && !ios) {
          setTimeout(() => {
            if (cancelled || vt?.readyState !== 'live') return
            if (((vt.getCapabilities?.() ?? {}) as { torch?: boolean }).torch) setTorchAvail(true)
          }, 700)
        }

        // Chrome on Android has a built-in barcode reader: much faster and sharper than ZXing
        const Native = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
        const wanted = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
        const formats = Native ? (await Native.getSupportedFormats().catch(() => [] as string[])).filter((f) => wanted.includes(f)) : []
        if (Native && formats.length) {
          const detector = new Native({ formats })
          let stop = false
          let timer = 0
          stopDecoding = () => { stop = true; clearTimeout(timer) }
          const scan = async () => {
            if (stop || cancelled) return
            try {
              if (el.readyState >= 2) {
                const found = await detector.detect(el)
                const code = found.find((b) => /^\d{8,14}$/.test(b.rawValue))?.rawValue
                if (code && !stop && !cancelled) {
                  stop = true
                  haptic(true)
                  release(el)
                  onCodeRef.current(code)
                  return
                }
              }
            } catch { /* frame not ready */ }
            timer = window.setTimeout(scan, 90)
          }
          scan()
          return
        }

        const hints = new Map()
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E])
        // also try the picture turned by 90°: in landscape (or with the pack held sideways) the
        // bars run across the camera image, and without this ZXing never finds them
        hints.set(DecodeHintType.TRY_HARDER, true)
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 })
        let done = false
        const controls = await reader.decodeFromStream(stream, el, (result) => {
          if (!result || done) return
          done = true
          haptic(true)
          stopDecoding?.()
          release(el)
          onCodeRef.current(result.getText())
        })
        stopDecoding = () => controls.stop()
        if (cancelled || done) controls.stop()
      } catch (e) {
        if (cancelled) return
        release(el)
        const name = (e as Error).name
        setErr(
          name === 'NotAllowedError'
            ? t('Kein Kamerazugriff – in den Einstellungen des Handys für VIS erlauben.', 'No camera access – allow it for VIS in your phone’s settings.')
            : t('Kamera bleibt schwarz – tippe auf „Neu starten“.', 'Camera stays black – tap “Restart”.'),
        )
      }
    })()
    return () => {
      cancelled = true
      stopDecoding?.()
      release(el)
    }
  }, [tryNo])

  // leaving the app (lock screen, app switcher) kills the camera on iOS: start fresh on return
  useEffect(() => {
    const onVis = () => { if (!document.hidden) setTryNo((n) => n + 1) }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  return createPortal(
    <div className="scanner">
      <video ref={video} playsInline muted autoPlay />
      <div className="cam-layer" style={portraitStyle(turn)}>
      <div className="scanner-frame" />
      <div className="scanner-top">
        <button className="btn btn-ghost btn-sm" onClick={() => setTryNo((n) => n + 1)}>{t('Neu starten', 'Restart')}</button>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>{t('Abbrechen', 'Cancel')}</button>
      </div>
      {torchAvail && !err && (
        <Tap className={'scanner-torch' + (torch ? ' on' : '')} onClick={toggleTorch} aria-label={torch ? t('Licht aus', 'Light off') : t('Licht an', 'Light on')}>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 3h10v3l-2 4v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V10L7 6Z" />
            <path d="M7 6h10M12 13v2" />
          </svg>
        </Tap>
      )}
      <div className="scanner-hint">{err ?? torchMsg ?? t('Barcode in den Rahmen halten', 'Hold the barcode inside the frame')}</div>
      </div>
    </div>,
    document.body,
  )
}
