import { t } from '../i18n'
import { easeOut, reducedMotion } from '../anim'
import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { monthLabel, shortDate } from '../lib'

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(340)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function niceTicks(min: number, max: number, count = 4) {
  if (min === max) { min -= 1; max += 1 }
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(6))
  return ticks
}

/** at most three guide lines (bottom, middle, top); the scale itself stays the same */
function guides(ticks: number[]) {
  if (ticks.length <= 3) return ticks
  const lo = ticks[0], hi = ticks[ticks.length - 1]
  return [lo, (lo + hi) / 2, hi]
}

export interface Pt { x: number; y: number; note?: string }
export interface Band { from: number; to: number; color: string }

export function LineChart({ points, height = 200, yFmt = (v) => String(Math.round(v)), unit = '', bands = [], dots = false, trend, softTrend = false, forecast }: {
  points: Pt[]; height?: number; yFmt?: (v: number) => string; unit?: string; bands?: Band[]; dots?: boolean
  /** optional smoothed line drawn on top (e.g. the weight trend) */
  trend?: Pt[]
  /** quiet trend (weight): thin and faint, the real line stays in front */
  softTrend?: boolean
  /** optional path into the future, dashed; the chart widens to fit it */
  forecast?: Pt[]
}) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const gid = useId().replace(/:/g, '')
  const fc = forecast ?? []
  if (points.length + fc.length < 2 || !points.length) return <div ref={ref} className="faint" style={{ padding: 20, textAlign: 'center' }}>{t('Noch zu wenig Daten', 'Not enough data yet')}</div>

  const L = 36, R = 8, T = 12, B = 24
  // the trend only widens the scale when the chart also looks ahead (its own range otherwise)
  const extra = fc.length ? [...fc, ...(trend ?? [])] : []
  const xs = [...points, ...extra].map((p) => p.x), ys = [...points, ...extra].map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs)
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys))
  const y0 = ticks[0], y1 = ticks[ticks.length - 1]
  const lines = guides(ticks)
  const sx = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (width - L - R)
  const sy = (y: number) => T + (1 - (y - y0) / (y1 - y0 || 1)) * (height - T - B)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')
  const lastX = points[points.length - 1].x
  const area = `${d}L${sx(lastX)},${height - B}L${sx(points[0].x)},${height - B}Z`

  // ~4 month ticks
  const xt: number[] = []
  const span = x1 - x0
  for (let i = 0; i <= 3; i++) xt.push(x0 + (span * i) / 3)

  // the forecast can be touched like the measured points
  const touch = fc.length ? [...points, ...fc] : points
  const onMove = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect()
    const x = x0 + ((e.clientX - r.left - L) / (width - L - R)) * (x1 - x0)
    let best = 0
    for (let i = 1; i < touch.length; i++) if (Math.abs(touch[i].x - x) < Math.abs(touch[best].x - x)) best = i
    setHover(best)
  }
  const hp = hover != null ? touch[hover] : null
  const fd = fc.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')
  const fEnd = fc[fc.length - 1]

  return (
    <div className="chart" ref={ref}>
      <svg height={height} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} style={{ touchAction: 'pan-y' }}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--chart-area, #fff)' }} stopOpacity=".16" />
            <stop offset="1" style={{ stopColor: 'var(--chart-area, #fff)' }} stopOpacity="0" />
          </linearGradient>
        </defs>
        {bands.map((b, i) => (
          <rect key={i} x={sx(Math.max(b.from, x0))} y={T} width={Math.max(0, sx(Math.min(b.to, x1)) - sx(Math.max(b.from, x0)))} height={height - T - B} fill={b.color} opacity={0.1} />
        ))}
        <g className="chart-grid">{lines.map((t) => <line key={t} x1={L} x2={width - R} y1={sy(t)} y2={sy(t)} />)}</g>
        <g className="axis">
          {lines.map((t) => <text key={t} x={L - 8} y={sy(t) + 4} textAnchor="end">{yFmt(t)}</text>)}
          {xt.map((t, i) => <text key={i} x={sx(t)} y={height - 6} textAnchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}>{span > 200 * 864e5 ? monthLabel(new Date(t)) : shortDate(new Date(t).toISOString())}</text>)}
        </g>
        <path d={area} fill={`url(#${gid})`} />
        <path d={d} fill="none" style={{ stroke: 'var(--chart-line, #e5e5ea)' }} strokeWidth={trend && !softTrend ? 1.4 : 2} strokeOpacity={trend && !softTrend ? 0.55 : 1} strokeLinejoin="round" strokeLinecap="round" />
        {trend && trend.length > 1 && (
          <path d={trend.filter((p) => p.x >= x0 && p.x <= x1).map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')}
            fill="none" stroke="#3fd69a" strokeLinejoin="round" strokeLinecap="round"
            {...(softTrend ? { strokeWidth: 1.4, strokeOpacity: 0.5 } : { strokeWidth: 2.4, style: { filter: 'drop-shadow(0 0 4px rgba(63,214,154,.5))' } })} />
        )}
        {fc.length > 1 && (
          <g>
            <rect x={sx(fc[0].x)} y={T} width={Math.max(0, sx(fEnd.x) - sx(fc[0].x))} height={height - T - B} style={{ fill: 'rgba(var(--fg-rgb),.035)' }} />
            <path d={fd} fill="none" stroke="#3fd69a" strokeWidth={2.2} strokeDasharray="5 5" strokeLinecap="round" strokeOpacity={0.85} />
            <circle cx={sx(fEnd.x)} cy={sy(fEnd.y)} r={4} fill="#3fd69a" style={{ filter: 'drop-shadow(0 0 5px rgba(63,214,154,.7))' }} />
          </g>
        )}
        {dots && points.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={2.5} style={{ fill: 'var(--chart-line, #e5e5ea)' }} />)}
        {hp && (
          <g>
            <line x1={sx(hp.x)} x2={sx(hp.x)} y1={T} y2={height - B} style={{ stroke: 'rgba(var(--fg-rgb),.25)' }} />
            <circle cx={sx(hp.x)} cy={sy(hp.y)} r={5} style={{ fill: 'var(--chart-dot, #fff)', stroke: 'var(--bg)' }} strokeWidth={2} />
          </g>
        )}
      </svg>
      {hp && (
        <div className="tooltip" style={{ left: Math.min(Math.max(sx(hp.x), 70), width - 70), top: sy(hp.y) - 6 }}>
          <b>{yFmt(hp.y)}{unit && ' ' + unit}</b>
          <div className="faint">{shortDate(new Date(hp.x).toISOString())} {new Date(hp.x).getFullYear()}{hp.note ? ' · ' + hp.note : ''}</div>
        </div>
      )}
    </div>
  )
}

/**
 * Heights that grow in on first show and glide from old to new values. When the
 * bars themselves change (other weeks / months, e.g. a new range), they grow
 * fresh from 0 instead: old heights belong to other bars and another scale.
 */
function useBarTween(values: number[], layout: string) {
  const [shown, setShown] = useState<number[]>(() => (reducedMotion() ? values : values.map(() => 0)))
  const cur = useRef<number[]>(shown)
  const lastLayout = useRef(layout)
  const fresh = lastLayout.current !== layout
  const key = values.join('|') + '#' + layout
  useEffect(() => {
    const restart = lastLayout.current !== layout
    lastLayout.current = layout
    if (reducedMotion()) { cur.current = values; setShown(values); return }
    const from = values.map((_, i) => (restart ? 0 : cur.current[i] ?? 0))
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 600)
      const e = easeOut(k)
      const next = values.map((v, i) => from[i] + (v - from[i]) * e)
      cur.current = next
      setShown(next)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  // the render right after a layout change already shows empty bars (the effect runs after paint)
  return fresh && !reducedMotion() ? values.map(() => 0) : shown
}

export function BarChart({ bars, height = 160, yFmt = (v) => String(Math.round(v)), unit = '' }: {
  bars: { label: string; value: number; tip?: string }[]; height?: number; yFmt?: (v: number) => string; unit?: string
}) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const L = 32, R = 4, T = 10, B = 22
  const max = Math.max(1, ...bars.map((b) => b.value))
  const anim = useBarTween(bars.map((b) => b.value), bars.map((b) => b.label).join('|'))
  const ticks = niceTicks(0, max, 3)
  const top = ticks[ticks.length - 1]
  const lines = guides(ticks)
  const slot = (width - L - R) / Math.max(1, bars.length)
  const bw = Math.max(2, slot - 2)
  const sy = (v: number) => T + (1 - v / top) * (height - T - B)
  const labelEvery = Math.ceil(bars.length / 6)
  const hb = hover != null ? bars[hover] : null

  return (
    <div className="chart" ref={ref}>
      <svg height={height} onPointerLeave={() => setHover(null)}>
        <g className="chart-grid">{lines.map((t) => <line key={t} x1={L} x2={width - R} y1={sy(t)} y2={sy(t)} />)}</g>
        <g className="axis">
          {lines.map((t) => <text key={t} x={L - 6} y={sy(t) + 4} textAnchor="end">{yFmt(t)}</text>)}
          {bars.map((b, i) => (i % labelEvery === 0 ? <text key={i} x={L + i * slot + slot / 2} y={height - 6} textAnchor="middle">{b.label}</text> : null))}
        </g>
        {bars.map((b, i) => {
          // never taller than the chart, even mid-animation
          const y = sy(Math.min(top, anim[i] ?? b.value)), h = height - B - y
          const x = L + i * slot + (slot - bw) / 2
          const r = Math.min(4, bw / 2, h)
          return (
            <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={L + i * slot} y={T} width={slot} height={height - T - B} fill="transparent" />
              {(anim[i] ?? b.value) > 0 && h > 0.5 && (
                <path
                  d={`M${x},${height - B}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${height - B}Z`}
                  style={{ fill: hover === i ? 'var(--chart-bar-hi, #ffffff)' : 'var(--chart-bar, #c7c7cc)' }}
                  opacity={hover == null || hover === i ? 1 : 0.55}
                />
              )}
            </g>
          )
        })}
      </svg>
      {hb && hover != null && (
        <div className="tooltip" style={{ left: Math.min(Math.max(L + hover * slot + slot / 2, 60), width - 60), top: sy(hb.value) - 4 }}>
          <b>{yFmt(hb.value)}{unit && ' ' + unit}</b>
          <div className="faint">{hb.tip ?? hb.label}</div>
        </div>
      )}
    </div>
  )
}
