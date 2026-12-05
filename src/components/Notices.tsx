import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../cloud'
import { getLang, t } from '../i18n'
import { haptic } from '../lib'
import { useStore } from '../store'
import { openPaywall } from './AiCredit'
import { Aurora } from './ui'

/**
 * Pop-ups the developer sends from the database (table public.notices, see
 * supabase/migrations/0018_notices.sql): to everyone, to plans (e.g. only Free),
 * to single accounts by e-mail or to one platform. Asked for when the app opens
 * and when it comes back after a while; each one is shown once.
 */
interface Notice {
  id: number
  kind: 'info' | 'update' | 'offer'
  emoji: string | null
  title: string
  body: string
  title_en: string | null
  body_en: string | null
  button: string | null
  button_en: string | null
  action: string | null
}

// guests have no account to remember it on: closed ids stay on the device (signed-in users too, as a fallback)
const SEEN = 'vis.noticesSeen'
const seenIds = (): number[] => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]') } catch { return [] } }
const markSeen = (id: number) => { try { localStorage.setItem(SEEN, JSON.stringify([...seenIds().filter((x) => x !== id), id].slice(-200))) } catch { /* private mode */ } }

const AGAIN_MS = 15 * 60 * 1000

/** **bold**, line breaks and "- " lists – enough for update notes */
function rich(text: string): ReactNode {
  const inline = (s: string, k: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <b key={k + i}>{p.slice(2, -2)}</b> : p)
  const out: ReactNode[] = []
  let list: ReactNode[] = []
  const flush = () => { if (list.length) { out.push(<ul key={'u' + out.length}>{list}</ul>); list = [] } }
  text.split('\n').forEach((line, i) => {
    const m = /^\s*[-•]\s+(.*)$/.exec(line)
    if (m) { list.push(<li key={i}>{inline(m[1], 'l' + i)}</li>); return }
    flush()
    if (line.trim()) out.push(<p key={i}>{inline(line, 'p' + i)}</p>)
  })
  flush()
  return out
}

export function Notices({ hold, onSettings }: { hold: boolean; onSettings: () => void }) {
  const [queue, setQueue] = useState<Notice[]>([])
  const [leaving, setLeaving] = useState(false)
  const last = useRef(0)
  const store = useStore()

  const load = useCallback(async () => {
    if (!supabase || Date.now() - last.current < AGAIN_MS) return
    last.current = Date.now()
    try {
      const { data, error } = await supabase.rpc('my_notices', { platform: Capacitor.getPlatform() })
      if (error || !Array.isArray(data)) return
      const seen = new Set(seenIds())
      // signed in, the server already leaves out what was closed on another device
      const fresh = (data as Notice[]).filter((n) => !seen.has(n.id))
      setQueue((q) => [...q, ...fresh.filter((n) => !q.some((x) => x.id === n.id))])
    } catch { /* offline: next time */ }
  }, [])

  useEffect(() => {
    const first = setTimeout(load, 1200) // after the app has settled
    const onShow = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onShow)
    return () => { clearTimeout(first); document.removeEventListener('visibilitychange', onShow) }
  }, [load])

  const n = hold ? null : queue[0]
  useEffect(() => { if (n) haptic() }, [n])
  if (!n) return null

  const en = getLang() === 'en'
  const title = (en && n.title_en) || n.title
  const body = (en && n.body_en) || n.body
  const button = (en && n.button_en) || n.button || (n.action ? t('Ansehen', 'Take a look') : t('Verstanden', 'Got it'))
  const eyebrow = n.kind === 'update' ? t('Neu in VIS', 'New in VIS') : n.kind === 'offer' ? 'VIS Pro' : null

  const close = (run?: boolean) => {
    if (leaving) return
    markSeen(n.id)
    void supabase?.rpc('notice_ack', { notice: n.id })
    setLeaving(true)
    setTimeout(() => {
      setLeaving(false)
      setQueue((q) => q.slice(1))
      if (!run || !n.action) return
      if (n.action === 'paywall') openPaywall()
      else if (n.action === 'settings') onSettings()
      else if (n.action === 'enable:verse') {
        // switches the setting on right away
        store.saveSettings({ ...store.settings, verse: true })
        window.dispatchEvent(new CustomEvent('vis-toast', { detail: t('Bibelvers ist an – ab dem nächsten Workout', 'Bible verse is on – from your next workout') }))
      }
      else if (n.action.startsWith('https://')) window.open(n.action, '_blank', 'noopener')
    }, 220)
  }

  return createPortal(
    <div className={'notice' + (leaving ? ' out' : '')} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className={'notice-card aurora-host ' + n.kind} role="dialog" aria-modal="true" aria-label={title}>
        <Aurora strength={n.kind === 'offer' ? 0.9 : 0.55} />
        {n.emoji ? <div className="notice-emoji">{n.emoji}</div> : <div className="notice-mark">VIS</div>}
        {eyebrow && <div className={'notice-eyebrow' + (n.kind === 'offer' ? ' chrome-text' : '')}>{eyebrow}</div>}
        <h2 className={n.kind === 'offer' ? 'chrome-text' : undefined}>{title}</h2>
        {body && <div className="notice-body">{rich(body)}</div>}
        <button className="btn btn-chrome btn-block" onClick={() => close(true)}>{button}</button>
        {n.action && <button className="btn btn-ghost btn-block notice-later" onClick={() => close()}>{t('Später', 'Later')}</button>}
        {queue.length > 1 && <div className="notice-more">{t(`noch ${queue.length - 1}`, `${queue.length - 1} more`)}</div>}
      </div>
    </div>,
    document.body,
  )
}
