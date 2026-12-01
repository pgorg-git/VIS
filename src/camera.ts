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

export async function openCamera(video: HTMLVideoElement, hi = false): Promise<MediaStream> {
  for (let attempt = 0; attempt < 3; attempt++) {
    releaseCamera(video)
    if (attempt) await wait(350)
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: hi ? 1920 : 1280 }, height: { ideal: hi ? 1080 : 720 } },
      audio: false,
    })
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
