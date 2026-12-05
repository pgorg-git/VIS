import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { haptic } from '../lib'

/**
 * After a calorie check-in: the old target, then the digits roll like a slot
 * machine onto the new one while the ring fills once and empties again.
 * ~0.3 s hold, ~0.5 s roll + ring, ~0.5 s ring back, then onDone.
 */
const HOLD = 300
const ROLL = 500
const BACK = 500

export function KcalSlot({ from, to, onDone }: { from: number; to: number; onDone: () => void }) {
  const [phase, setPhase] = useState<'old' | 'roll' | 'back'>('old')
  useEffect(() => {
    const a = window.setTimeout(() => { setPhase('roll'); haptic() }, HOLD)
    const b = window.setTimeout(() => { setPhase('back'); haptic(true) }, HOLD + ROLL)
    const c = window.setTimeout(onDone, HOLD + ROLL + BACK + 150)
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once
  }, [])

  // both numbers with the same number of digits, so every column rolls on its own
  const width = Math.max(String(from).length, String(to).length)
  const oldD = String(from).padStart(width, ' ').split('')
  const newD = String(to).padStart(width, ' ').split('')
  const r = 54
  const c = 2 * Math.PI * r
  const up = to >= from

  return (
    <div className="kslot" role="status" aria-label={t(`Neues Kalorienziel ${to} kcal`, `New calorie target ${to} kcal`)}>
      <div className="kslot-ring">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={r} fill="none" style={{ stroke: 'rgba(var(--fg-rgb),.08)' }} strokeWidth="7" />
          <circle cx="60" cy="60" r={r} fill="none" stroke="var(--good)" strokeWidth="7" strokeLinecap="round"
            strokeDasharray={c} transform="rotate(-90 60 60)"
            style={{
              strokeDashoffset: phase === 'roll' ? 0 : c,
              transition: `stroke-dashoffset ${phase === 'roll' ? ROLL : BACK}ms cubic-bezier(.45,0,.2,1)`,
            }} />
        </svg>
        <div className="kslot-num num">
          {newD.map((n, i) => {
            const o = oldD[i]
            // each column spins through one full round (plus the way to its digit), the left ones a little less
            const start = o === ' ' ? 0 : Number(o)
            const end = n === ' ' ? 0 : Number(n)
            const steps = (up ? 10 + ((end - start + 10) % 10) : -(10 + ((start - end + 10) % 10)))
            const list = Array.from({ length: Math.abs(steps) + 1 }, (_, k) => (start + (up ? k : -k) + 100) % 10)
            const blankOld = o === ' ', blankNew = n === ' '
            return (
              <span key={i} className="kslot-col">
                <span className="kslot-reel" style={{
                  transform: `translateY(${phase === 'old' ? 0 : -(list.length - 1)}em)`,
                  transition: phase === 'old' ? 'none' : `transform ${ROLL}ms cubic-bezier(.3,.9,.25,1) ${i * 35}ms`,
                }}>
                  {list.map((dgt, k) => (
                    <span key={k} style={{ visibility: (k === 0 && blankOld) || (k === list.length - 1 && blankNew) ? 'hidden' : undefined }}>{dgt}</span>
                  ))}
                </span>
              </span>
            )
          })}
        </div>
        <div className="kslot-unit">kcal</div>
      </div>
      <div className={'kslot-label' + (phase !== 'old' ? ' on' : '')}>{t('Neues Kalorienziel', 'New calorie target')}</div>
    </div>
  )
}
