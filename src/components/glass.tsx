/**
 * The app's own wrappers around the Liquid Glass kit (src/vendor/liquid-glass, MIT,
 * Bilal Abdullah Gürşen; behaviour from UI SDK, Apache-2.0). The kit's files stay as
 * they are: what VIS needs (full width, its green) is set here.
 */
import type { CSSProperties, ReactNode } from 'react'
import { GlassTabs } from '../vendor/liquid-glass/glass-tabs'
import { Switch } from '../vendor/liquid-glass/controls/Switch'
import { GlassSlideToConfirm } from '../vendor/liquid-glass/glass-slide-to-confirm'
import { SPRINGS } from '../vendor/liquid-glass/engine'

// the lens moves to a new choice twice as fast as the kit's default (omega 14 → 28)
;(SPRINGS as { slide: { omega: number; zeta: number } }).slide = { omega: 28, zeta: 0.75 }

/** a segmented control as glass tabs: the choice slides as a lens */
export function Seg<T extends string>({ options, value, onChange, label, style, className = '' }: {
  options: readonly { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string
  style?: CSSProperties; className?: string
}) {
  return (
    <div className={'seg-glass ' + className} style={style}>
      <GlassTabs aria-label={label} size="md" value={value} onValueChange={onChange} options={options} />
    </div>
  )
}

/** an on/off switch with the glass knob */
export function GlassSwitch({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <span className="switch-glass">
      <Switch checked={on} onChange={set} label={label} color="#34c77b" size="md" labelSide="left" />
    </span>
  )
}

/** a deliberate action: drag the thumb to the end */
export function SlideConfirm({ children, onConfirm, pending, success, disabled, resetAfter }: {
  children: string; onConfirm: () => unknown; pending?: string; success?: string; disabled?: boolean; resetAfter?: number
}) {
  return (
    <div className="slide-glass">
      <GlassSlideToConfirm size="lg" fillClassName="bg-[#2fbf74] text-white" onConfirm={onConfirm} pendingLabel={pending} successLabel={success} resetAfter={resetAfter} disabled={disabled}>{children}</GlassSlideToConfirm>
    </div>
  )
}
