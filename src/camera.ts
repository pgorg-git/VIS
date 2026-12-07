import { useEffect, useState, type CSSProperties } from 'react'

/**
 * Shared camera helpers for the full-screen camera pages (barcode scanner, food photo).
 *
 * iOS home-screen apps sometimes hand out a black camera stream when the camera
 * is opened again while the previous stream is not fully released. So the app
 * owns the stream itself: any leftover stream is stopped before asking again,
 * the stream is always stopped and detached on close, and a stream that stays
 * black is thrown away and requested once more.
 */
let live: MediaStream | null = null

export function releaseCamera(video?: HTMLVideoElement | null) {
  live?.getTracks().forEach((t) => t.stop())
  live = null
  if (video) {
    video.pause()
    video.srcObject = null
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const android = () => /Android/i.test(navigator.userAgent)
const PICK = 'vis.backCamera'
type Caps = MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] }

/**
 * Android phones (Samsung especially) have several back cameras, and "environment"
 * often lands on the ultra-wide one: no autofocus up close (barcodes stay blurry) and
 * no flashlight. Once the camera is allowed, the main one is picked – the back camera
 * that has the torch, else the first one listed – and remembered on the device.
 */
async function mainBackCamera(current: MediaStreamTrack | undefined): Promise<string | null> {
  try {
    const saved = localStorage.getItem(PICK)
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.deviceId)
    if (saved && devices.some((d) => d.deviceId === saved)) return saved
    const back = devices.filter((d) => !/front|user|facing front/i.test(d.label))
    if (back.length < 2) return null
    // the current one already has a torch: that is the main camera
    if ((current?.getCapabilities?.() as Caps | undefined)?.torch) {
      const id = current?.getSettings().deviceId
      if (id) localStorage.setItem(PICK, id)
      return null
    }
    // "camera2 0, facing back" is the main camera on most Android phones
    const byLabel = back.find((d) => /\b0\b.*back|back.*\b0\b/i.test(d.label))
    const id = (byLabel ?? back[0]).deviceId
    localStorage.setItem(PICK, id)
    return id
  } catch {
    return null
  }
}

async function getStream(hi: boolean, deviceId?: string) {
  return navigator.mediaDevices.getUserMedia({
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
      width: { ideal: hi ? 1920 : 1280 },
      height: { ideal: hi ? 1080 : 720 },
    },
    audio: false,
  })
}

export async function openCamera(video: HTMLVideoElement, hi = false): Promise<MediaStream> {
  for (let attempt = 0; attempt < 3; attempt++) {
    releaseCamera(video)
    if (attempt) await wait(350)
    let stream = await getStream(hi, attempt === 0 && android() ? localStorage.getItem(PICK) ?? undefined : undefined)
      .catch(() => getStream(hi))
    if (android()) {
      const better = await mainBackCamera(stream.getVideoTracks()[0])
      if (better && better !== stream.getVideoTracks()[0]?.getSettings().deviceId) {
        stream.getTracks().forEach((t) => t.stop())
        stream = await getStream(hi, better).catch(() => getStream(hi))
      }
      // sharp up close: continuous autofocus where the camera offers it
      const tr = stream.getVideoTracks()[0]
      const caps = (tr?.getCapabilities?.() ?? {}) as Caps
      if (caps.focusMode?.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {})
    }
    live = stream
    video.srcObject = stream
    await video.play().catch(() => {})
    // black stream check: a working camera reports a frame size quickly
    for (let i = 0; i < 15 && !video.videoWidth; i++) await wait(100)
    if (video.videoWidth && stream.getVideoTracks()[0]?.readyState === 'live') return stream
  }
  throw new Error('black')
}

/**
 * Turning the phone sideways must not turn the camera pages. The native apps are
 * locked to portrait; the home-screen web app can't be locked on iPhone, so the
 * controls are turned back instead: this returns how far the phone is turned
 * (90 / -90, 0 when upright or not a phone).
 */
export function useDeviceTurn(): number {
  const get = () => {
    const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600
    if (!phone || innerWidth <= innerHeight) return 0
    const w = (window as Window & { orientation?: number }).orientation
    let a = typeof w === 'number' ? w : (screen.orientation?.angle ?? 0)
    if (a === 270) a = -90
    return a === 90 || a === -90 ? a : 0
  }
  const [turn, setTurn] = useState(get)
  useEffect(() => {
    const on = () => setTurn(get())
    window.addEventListener('resize', on)
    window.addEventListener('orientationchange', on)
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on) }
  }, [])
  return turn
}

/** Style for the controls layer: upright portrait layout even when the phone is sideways. */
export function portraitStyle(turn: number): CSSProperties | undefined {
  if (!turn) return undefined
  return {
    position: 'fixed', left: '50%', top: '50%', right: 'auto', bottom: 'auto',
    width: innerHeight, height: innerWidth,
    transform: `translate(-50%, -50%) rotate(${-turn}deg)`,
    // the notch is now at the side the phone's top points to
    ['--safe-top' as string]: turn === 90 ? 'env(safe-area-inset-left, 0px)' : 'env(safe-area-inset-right, 0px)',
    ['--safe-bottom' as string]: '10px',
    // the layer's own height (vh is the sideways screen here)
    ['--cam-h' as string]: `${innerWidth}px`,
  }
}
