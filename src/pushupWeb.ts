import type { FaceDetector } from '@mediapipe/tasks-vision'

/**
 * Push-ups counted with the normal front camera (web app – the Face ID depth camera
 * is only open to the iOS app). The phone lies under the face; a small face detector
 * runs in the browser (nothing is uploaded) and measures how big the face is in the
 * picture: going down it grows, coming back up it shrinks – one rep.
 *
 * The detector (MediaPipe, ~10 MB with its runtime) lives in public/mediapipe and is
 * only loaded the first time someone counts.
 */
export interface PushupState {
  /** a face is in the picture */
  tracking: boolean
  /** at the bottom: waiting for "back up" */
  down: boolean
  /** 0 = chest down, 1 = arms straight */
  level: number
}

let detector: Promise<FaceDetector> | null = null
function loadDetector(): Promise<FaceDetector> {
  if (!detector) {
    const base = import.meta.env.BASE_URL + 'mediapipe/'
    detector = import('@mediapipe/tasks-vision').then(({ FaceDetector }) => FaceDetector.createFromOptions(
      { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: base + 'face_short.tflite', delegate: 'CPU' }, runningMode: 'VIDEO', minDetectionConfidence: 0.45 },
    ))
    detector.catch(() => { detector = null }) // try again next time
  }
  return detector
}

export const webPushup = {
  available: (): boolean => !!navigator.mediaDevices?.getUserMedia,
  /** starts loading the detector early (e.g. during the countdown) */
  preload: () => { void loadDetector().catch(() => { /* reported by start() */ }) },

  /** front camera into `video`, counts; resolves to a stop function that returns the final count */
  async start(video: HTMLVideoElement, onRep: (n: number) => void, onState: (s: PushupState) => void): Promise<() => Promise<number>> {
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } })
    } catch (e) {
      const name = (e as DOMException)?.name
      throw new Error(name === 'NotAllowedError' || name === 'SecurityError'
        ? 'Kein Zugriff auf die Kamera – in den Einstellungen des Browsers erlauben.'
        : 'Die Kamera lässt sich nicht starten.')
    }
    let stopped = false
    const halt = () => { stopped = true; stream.getTracks().forEach((t) => t.stop()) }
    let fd: FaceDetector
    try {
      video.srcObject = stream
      video.muted = true
      video.playsInline = true
      await video.play().catch(() => { /* autoplay: the frames still come */ })
      fd = await loadDetector()
    } catch {
      halt()
      throw new Error('Die Gesichtserkennung lässt sich nicht laden – Internet prüfen und nochmal.')
    }
    // the screen stays on while counting (the phone lies on the floor untouched)
    let lock: { release: () => Promise<void> } | null = null
    try { lock = await (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null } catch { /* not supported */ }

    // face size = box width / picture width, smoothed; the window of the last seconds
    // gives "top" (smallest, arms straight) and "bottom" (biggest)
    let count = 0
    let down = false
    let size = 0
    let lastSeen = 0
    const hist: { t: number; s: number }[] = []
    let lastTime = -1
    let raf = 0
    const tick = () => {
      if (stopped) return
      raf = requestAnimationFrame(tick)
      if (video.readyState < 2 || video.currentTime === lastTime) return
      lastTime = video.currentTime
      const now = performance.now()
      let res
      try { res = fd.detectForVideo(video, now) } catch { return }
      const vw = video.videoWidth || 1
      const box = res.detections
        .map((d) => d.boundingBox)
        .filter((b): b is NonNullable<typeof b> => !!b)
        .sort((a, b) => b.width - a.width)[0]
      if (box) {
        const s = box.width / vw
        size = size ? size * 0.45 + s * 0.55 : s
        lastSeen = now
        hist.push({ t: now, s: size })
      }
      while (hist.length && hist[0].t < now - 6000) hist.shift()
      const tracking = now - lastSeen < 400
      if (!hist.length) { onState({ tracking: false, down, level: 1 }); return }
      let lo = Infinity, hi = 0
      for (const h of hist) { lo = Math.min(lo, h.s); hi = Math.max(hi, h.s) }
      // very close the face leaves the picture: that is the bottom, not "gone"
      const cur = tracking ? size : (down ? hi : size)
      // hysteresis: "down" needs clearly more than "back up" releases
      const range = Math.max(hi, cur) - lo
      if (!down && cur > Math.max(lo * 1.45, lo + 0.06, lo + range * 0.55)) down = true
      else if (down && cur < lo + range * 0.3) {
        down = false
        count++
        onRep(count)
      }
      onState({ tracking: tracking || down, down, level: hi > lo ? Math.max(0, Math.min(1, 1 - (cur - lo) / (hi - lo))) : 1 })
    }
    raf = requestAnimationFrame(tick)

    return async () => {
      if (!stopped) {
        cancelAnimationFrame(raf)
        halt()
        void lock?.release().catch(() => { /* already gone */ })
        video.srcObject = null
      }
      return count
    }
  },
}
