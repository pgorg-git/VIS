/**
 * Option switches slide: in every segmented control and chip row with exactly
 * one active option, a single highlight (the group's ::before) moves to the
 * option that is on instead of jumping. Works app-wide without touching the
 * components – the group gets the position of its active child as CSS variables.
 */
const GROUPS = '.segmented, .chips'

export function installSlidingSelection() {
  if (typeof window === 'undefined' || !('MutationObserver' in window) || !('ResizeObserver' in window)) return
  let queued = false
  const seen = new WeakSet<Element>()
  const ro = new ResizeObserver(() => schedule())

  const update = () => {
    queued = false
    document.querySelectorAll<HTMLElement>(GROUPS).forEach((g) => {
      if (!seen.has(g)) { seen.add(g); ro.observe(g) }
      const on = [...g.children].filter((c) => c.classList.contains('on')) as HTMLElement[]
      if (on.length !== 1) {
        if (g.classList.contains('slide')) g.classList.remove('slide', 'slide-ready')
        return
      }
      const b = on[0]
      if (!b.offsetWidth) return // hidden
      const set = (k: string, v: number) => { const s = `${v}px`; if (g.style.getPropertyValue(k) !== s) g.style.setProperty(k, s) }
      set('--sx', b.offsetLeft)
      set('--sy', b.offsetTop)
      set('--sw', b.offsetWidth)
      set('--sh', b.offsetHeight)
      // the first position is placed without a transition, only later changes slide
      if (!g.classList.contains('slide')) {
        g.classList.add('slide')
        requestAnimationFrame(() => requestAnimationFrame(() => { if (!g.classList.contains('slide-ready')) g.classList.add('slide-ready') }))
      }
    })
  }
  function schedule() {
    if (queued) return
    queued = true
    requestAnimationFrame(update)
  }
  new MutationObserver(schedule).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
  schedule()
}
