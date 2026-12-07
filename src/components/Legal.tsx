import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Session } from '@supabase/supabase-js'
import * as cloud from '../cloud'
import { getLang, t } from '../i18n'
import { haptic } from '../lib'
import { LEGAL_VERSION, MIN_AGE, MIN_AGE_AT, legalText, type LegalDoc } from '../legalTexts'
import { Icon } from './ui'

/**
 * Legal pages (privacy policy, terms, imprint), the consent boxes for sign-up and the
 * prompt that asks signed-in accounts to accept a new version of the texts.
 * Anywhere in the app: openLegal('privacy') opens a page on top of everything.
 */
export const openLegal = (doc: LegalDoc) => window.dispatchEvent(new CustomEvent('vis-legal', { detail: doc }))

interface Operator { name: string; address: string; email: string; extra: string }
let operatorCache: Promise<Operator | null> | null = null
function loadOperator(): Promise<Operator | null> {
  if (!cloud.supabase) return Promise.resolve(null)
  operatorCache ??= (async () => {
    const { data } = await cloud.supabase!.from('legal_info').select('name, address, email, extra').eq('id', 1).maybeSingle()
    return (data as Operator | null) ?? null
  })().catch(() => { operatorCache = null; return null })
  return operatorCache
}

function OperatorBlock() {
  const [op, setOp] = useState<Operator | null | undefined>(undefined)
  useEffect(() => { loadOperator().then(setOp) }, [])
  if (op === undefined) return <div className="legal-who faint">…</div>
  if (!op || !(op.name || op.email)) return <div className="legal-who faint">{t('Angaben werden gerade ergänzt.', 'Details are being added.')}</div>
  return (
    <div className="legal-who">
      {op.name && <b>{op.name}</b>}
      {op.address && op.address.split('\n').map((l, i) => <span key={i}>{l}</span>)}
      {op.email && <span>{t('E-Mail', 'Email')}: <a href={`mailto:${op.email}`}>{op.email}</a></span>}
      {op.extra && op.extra.split('\n').map((l, i) => <span key={'x' + i}>{l}</span>)}
    </div>
  )
}

export function LegalSheet({ doc, onClose, standalone }: { doc: LegalDoc; onClose?: () => void; standalone?: boolean }) {
  const txt = legalText(doc, getLang())
  const body = (
    <div className={'fullsheet legal-sheet' + (standalone ? ' standalone' : '')}>
      <div className="fullsheet-head">
        {onClose && <button className="icon-btn" onClick={onClose} aria-label={t('Schließen', 'Close')}><Icon.back /></button>}
        <div className="grow" style={{ fontWeight: 700, fontSize: 18 }}>{txt.title}</div>
      </div>
      <div className="fullsheet-body legal-body">
        {txt.sections.map((s) => (
          <section key={s.h}>
            <h4>{s.h}</h4>
            {s.p.map((p, i) => <p key={i}>{p}</p>)}
            {s.who && <OperatorBlock />}
          </section>
        ))}
        {standalone && (
          <p className="faint" style={{ marginTop: 24, fontSize: 12 }}>
            <a href="?legal=privacy">{t('Datenschutz', 'Privacy')}</a> · <a href="?legal=terms">{t('Nutzungsbedingungen', 'Terms')}</a> · <a href="?legal=imprint">{t('Impressum', 'Imprint')}</a>
          </p>
        )}
      </div>
    </div>
  )
  return standalone ? body : createPortal(body, document.body)
}

/** Mounted once in App: shows a legal page when something calls openLegal(). */
export function LegalHost() {
  const [doc, setDoc] = useState<LegalDoc | null>(null)
  useEffect(() => {
    const on = (e: Event) => setDoc((e as CustomEvent<LegalDoc>).detail)
    window.addEventListener('vis-legal', on)
    return () => window.removeEventListener('vis-legal', on)
  }, [])
  return doc ? <LegalSheet doc={doc} onClose={() => setDoc(null)} /> : null
}

// ---------- consent ----------

export interface ConsentState { terms: boolean; health: boolean; age: boolean }
export const noConsent: ConsentState = { terms: false, health: false, age: false }
export const consentComplete = (c: ConsentState) => c.terms && c.health && c.age

/** What is stored with the account (user metadata) and logged by the database. */
export const consentRecord = () => ({
  v: LEGAL_VERSION, terms: true, privacy: true, health: true, age: `${MIN_AGE} (AT ${MIN_AGE_AT})`,
  at: new Date().toISOString(), lang: getLang(),
})

function Box({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className={'consent-row' + (on ? ' on' : '')} role="checkbox" aria-checked={on} tabIndex={0}
      onClick={() => { haptic(); onToggle() }}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onToggle() } }}>
      <span className="consent-box" aria-hidden="true">
        {on && <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
      </span>
      <span className="consent-text">{children}</span>
    </div>
  )
}

const Link = ({ doc, children }: { doc: LegalDoc; children: React.ReactNode }) => (
  <a href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); openLegal(doc) }}>{children}</a>
)

/** The three boxes – none ticked in advance, all needed for an account. */
export function ConsentChecks({ value, onChange }: { value: ConsentState; onChange: React.Dispatch<React.SetStateAction<ConsentState>> }) {
  const flip = (k: keyof ConsentState) => onChange((v) => ({ ...v, [k]: !v[k] }))
  return (
    <div className="consent">
      <Box on={value.terms} onToggle={() => flip('terms')}>
        {t('Ich akzeptiere die ', 'I accept the ')}<Link doc="terms">{t('Nutzungsbedingungen', 'terms of use')}</Link>
        {t(' und habe die ', ' and have read the ')}<Link doc="privacy">{t('Datenschutzerklärung', 'privacy policy')}</Link>{t(' gelesen.', '.')}
      </Box>
      <Box on={value.health} onToggle={() => flip('health')}>
        {t(
          'Ich willige ausdrücklich ein, dass meine Gesundheitsdaten (z. B. Gewicht, Körpermaße, Ernährung, Training) in der Cloud gespeichert und – wenn ich KI-Funktionen nutze – dafür ausgewertet werden. Widerruf jederzeit durch Löschen des Kontos.',
          'I explicitly consent to my health data (e.g. weight, body measurements, nutrition, training) being stored in the cloud and – when I use AI features – analysed for them. I can withdraw any time by deleting my account.',
        )}
      </Box>
      <Box on={value.age} onToggle={() => flip('age')}>
        {t(`Ich bin mindestens ${MIN_AGE} Jahre alt`, `I am at least ${MIN_AGE} years old`)}
        <span className="consent-note">{t(` (in Österreich ${MIN_AGE_AT})`, ` (in Austria ${MIN_AGE_AT})`)}</span>
      </Box>
    </div>
  )
}

/**
 * Signed-in accounts without consent to the current texts (made before this existed,
 * or the texts changed): asked once, on top of the app. Declining signs out –
 * everything keeps working on the device, only the cloud stops.
 */
export function ConsentGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [c, setC] = useState<ConsentState>(noConsent)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!cloud.supabase) return
    cloud.getSession().then(setSession)
    const { data } = cloud.supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  const have = (session?.user.user_metadata as { consent?: { v?: string } } | undefined)?.consent?.v
  if (!session || have === LEGAL_VERSION) return null

  const accept = async () => {
    setBusy(true); setErr(null)
    try { await cloud.saveConsent(consentRecord()) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const decline = async () => {
    setBusy(true)
    try { await cloud.signOut() } finally { setBusy(false) }
  }
  return createPortal(
    <div className="fullsheet consent-gate">
      <div className="fullsheet-body" style={{ paddingTop: 28 }}>
        <div className="eyebrow">{t('Konto & Cloud', 'Account & cloud')}</div>
        <h2 style={{ margin: '6px 0 8px' }}>{have ? t('Neue Bedingungen', 'Updated terms') : t('Kurz bestätigen', 'Please confirm')}</h2>
        <p className="faint" style={{ fontSize: 14 }}>
          {t(
            'Damit deine Daten weiter in der Cloud gesichert werden, brauchen wir deine Zustimmung. Ohne Zustimmung wirst du abgemeldet – die App funktioniert dann weiter, nur ohne Cloud.',
            'To keep backing up your data to the cloud we need your agreement. Without it you will be signed out – the app keeps working, just without the cloud.',
          )}
        </p>
        <ConsentChecks value={c} onChange={setC} />
        {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{err}</p>}
        <button className="btn btn-chrome btn-block" style={{ marginTop: 18 }} disabled={busy || !consentComplete(c)} onClick={accept}>{t('Zustimmen', 'Agree')}</button>
        <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} disabled={busy} onClick={decline}>{t('Ablehnen und abmelden', 'Decline and sign out')}</button>
      </div>
    </div>,
    document.body,
  )
}
