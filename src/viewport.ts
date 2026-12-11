/**
 * iOS home-screen apps: when the keyboard opens, Safari scrolls the whole window
 * to reveal the field and does not always scroll it back. Everything still looks
 * right, but taps land ~a keyboard-height off (you hit "+ Satz" instead of the
 * check) until the app is restarted. The app never scrolls the window itself –
 * only its screens and sheets do – so the window is pinned at 0 here.
 *
 * Instead of letting iOS shove the page around, the keyboard height is exposed
 * as --kb: sheets sit on top of the keyboard, and a focused field is scrolled
 * into the visible part of its own scroll container.
 *
 * Android (the app, some browsers) shrinks the whole page above the keyboard
 * instead: there is no overlap to measure, but the keyboard is open all the same –
 * that's noticed by the page having become much shorter while a field is focused.
 * Either way "kb-open" is set, which also drops the bottom safe area (the keyboard
 * covers the navigation bar / home indicator) – otherwise its ~1 cm stayed as a gap
 * between the keyboard and a sheet.
 */
const isField = (el: Element | null): el is HTMLElement =>
  !!el &&
  ((el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range'].includes((el as HTMLInputElement).type)) ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    (el as HTMLElement).isContentEditable)

function scrollableParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return null
}

/** keyboard height reported by the iOS app (ios/App/App/NativeTabsPlugin.swift); -1 = not known */
let nativeKb = -1
let refresh: () => void = () => {}
export function setNativeKeyboard(height: number) {
  nativeKb = Math.max(0, Math.round(height))
  refresh()
}

export function installViewportFix() {
  const vv = window.visualViewport
  const root = document.documentElement
  let kb = 0
  let fullH = 0 // page height without a keyboard (for the "page shrank" check)
  // an invisible fixed box over the whole layout viewport: its bottom is where "bottom: 0"
  // elements end. Whatever of it lies below the visible part is covered by the keyboard –
  // this works even where innerHeight shrinks along with the keyboard (iOS 26 web views).
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;left:0;top:0;bottom:0;width:0;visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)

  const pin = () => {
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0)
    const se = document.scrollingElement
    if (se && se.scrollTop) se.scrollTop = 0
  }

  const reveal = () => {
    const el = document.activeElement
    if (!isField(el)) return
    const visibleBottom = (vv?.height ?? window.innerHeight) - 16
    const r = el.getBoundingClientRect()
    if (r.bottom <= visibleBottom && r.top >= 0) return
    const box = scrollableParent(el)
    if (box) box.scrollBy({ top: r.bottom - visibleBottom + 8, behavior: 'smooth' })
  }

  const update = () => {
    const h = vv ? Math.round(window.innerHeight - vv.height) : 0
    const covered = vv ? Math.round(probe.getBoundingClientRect().bottom - (vv.offsetTop + vv.height)) : 0
    const typing = isField(document.activeElement)
    // without a focused field there is no keyboard in the browser: a measurement taken
    // while it was hiding (e.g. the scanner opened from the search field) must not stay
    // behind and cut the next sheet off at the old keyboard height
    kb = Math.max(typing && h > 80 ? h : 0, typing && covered > 80 ? covered : 0, nativeKb > 80 ? nativeKb : 0)
    if (!typing || window.innerHeight > fullH) fullH = window.innerHeight
    const shrunk = typing && fullH - window.innerHeight > 120
    const changed = root.style.getPropertyValue('--kb') !== kb + 'px'
    if (changed) root.style.setProperty('--kb', kb + 'px')
    root.classList.toggle('kb-open', kb > 0 || shrunk)
    pin()
    if (kb && changed) window.setTimeout(reveal, 60)
  }

  refresh = update
  vv?.addEventListener('resize', update)
  vv?.addEventListener('scroll', pin)
  window.addEventListener('scroll', pin, { passive: true })
  // the keyboard animates in and the resize events don't always come: measure on every
  // frame for a moment after a field gets focus
  let raf = 0
  const burst = (ms: number) => {
    cancelAnimationFrame(raf)
    const until = performance.now() + ms
    const tick = () => { update(); if (performance.now() < until) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
  }
  document.addEventListener('focusin', (e) => {
    if (!isField(e.target as Element)) return
    burst(900)
    // after the keyboard animation
    window.setTimeout(() => { update(); reveal() }, 320)
  })
  document.addEventListener('focusout', () => {
    window.setTimeout(() => {
      if (!isField(document.activeElement)) { update(); burst(600) }
      pin()
    }, 120)
  })
  // coming back from the lock screen / app switcher
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update() })
  window.addEventListener('pageshow', update)
  window.addEventListener('resize', update)
  window.addEventListener('orientationchange', () => window.setTimeout(() => { fullH = 0; update() }, 300))
  update()
}
