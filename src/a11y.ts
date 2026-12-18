/**
 * Accessibility helpers that apply app-wide.
 *
 * Field labels: forms write `<label className="lbl">Name</label>` followed by the
 * input. VoiceOver only reads a label that is linked to its field, so this links
 * every such label to the next field (via aria-label), also in sheets opened later.
 */
const FIELD = 'input:not([type=hidden]):not(.haptic-sink), textarea, select'

function link(label: HTMLLabelElement) {
  if (label.htmlFor || label.dataset.linked) return
  const el = label.nextElementSibling
  // the field can follow directly or sit in the next wrapper (e.g. input + unit)
  const field = el?.matches(FIELD) ? el : el?.querySelector(FIELD)
  if (!field || field.getAttribute('aria-label') || field.id) return
  const text = label.textContent?.trim()
  if (!text) return
  field.setAttribute('aria-label', text)
  label.dataset.linked = '1'
}

/**
 * Choice bars (`.segmented`): the chosen button has the class "on". VoiceOver
 * reads it as "selected" only with aria-pressed, so that follows the class.
 */
function pressed(b: HTMLButtonElement) {
  const v = String(b.classList.contains('on'))
  if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v)
}

export function installA11y() {
  if (typeof document === 'undefined') return
  const run = () => {
    document.querySelectorAll<HTMLLabelElement>('label.lbl').forEach(link)
    document.querySelectorAll<HTMLButtonElement>('.segmented > button').forEach(pressed)
  }
  let queued = false
  new MutationObserver(() => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => { queued = false; run() })
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
  run()
}

