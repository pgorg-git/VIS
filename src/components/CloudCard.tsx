import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import * as cloud from '../cloud'
import { refreshPlan } from './AiCredit'
import { normalizeSnapshot, snapshotOf, type Snapshot } from '../db'
import { dateLabel } from '../lib'
import { locale, t } from '../i18n'
import { useStore } from '../store'
import { signInWithProvider, useProviders, type Provider } from '../oauth'
import { ConsentChecks, consentComplete, consentRecord, noConsent, openLegal } from './Legal'
import { Sheet } from './ui'

const when = (iso: string) => `${dateLabel(iso)} · ${new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}`

/** `social={false}`: e-mail only (the Apple / Google buttons are shown elsewhere, e.g. in the intro). */
export function CloudCard({ toast, social = true }: { toast: (t: string) => void; social?: boolean }) {
  const store = useStore()
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [found, setFound] = useState<cloud.BackupMeta | null>(null)
  const [versions, setVersions] = useState<cloud.BackupMeta[] | null>(null)
  const [ready, setReady] = useState(cloud.cloudReady())
  const [last, setLast] = useState(cloud.lastSync())
  const [consent, setConsent] = useState(noConsent)
  const [del, setDel] = useState(false)
  /** "Passwort vergessen": null = normal sign-in, 'ask' = email form, 'sent' = mail is on its way */
  const [forgot, setForgot] = useState<null | 'ask' | 'sent'>(null)
  /** sign in with password, or a new account (e-mail first, password after the link), or "link sent" */
  const [mode, setMode] = useState<'in' | 'up' | 'upSent'>('in')

  const snapshot = useCallback((): Snapshot => snapshotOf(store), [store])

  useEffect(() => {
    if (!cloud.supabase) { setLoading(false); return }
    cloud.getSession().then((s) => { setSession(s); setLoading(false) })
    const { data } = cloud.supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // first time signed in on this device: decide between cloud data and local data
  // (waits for consent: accounts from Google / Apple give it in the ConsentGate first)
  const consented = cloud.hasConsent(session)
  useEffect(() => {
    if (!session || ready || !consented) return
    cloud.listBackups().then(async (list) => {
      if (list.length) setFound(list[0])
      else {
        await cloud.upload(snapshot(), true)
        cloud.setCloudReady(true)
        setReady(true)
        setLast(cloud.lastSync())
        toast(t('Erstes Cloud-Backup erstellt', 'First cloud backup created'))
      }
    }, (e) => setErr(String(e.message ?? e)))
  }, [session, ready, consented, snapshot, toast])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null)
    try { await fn() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  const restore = (id: number) => run(async () => {
    const data = await cloud.fetchBackup(id)
    await store.importSnapshot(normalizeSnapshot(data, store.settings))
    // this device now has backup `id`; the automatic pull only loads newer ones
    const meta = (versions ?? []).find((v) => v.id === id) ?? found
    cloud.markSynced(snapshotOf({ ...store, ...normalizeSnapshot(data, store.settings) }), id, meta?.created_at ?? new Date().toISOString())
    cloud.setCloudReady(true)
    setReady(true); setFound(null); setVersions(null)
    toast(t('Aus der Cloud wiederhergestellt', 'Restored from the cloud'))
  })

  if (!cloud.cloudConfigured) {
    return <div className="card muted" style={{ fontSize: 14 }}>{t('Cloud-Backup ist in dieser Version noch nicht eingerichtet.', 'Cloud backup is not set up in this version yet.')}</div>
  }
  if (loading) return <div className="card faint">{t('Verbinde…', 'Connecting…')}</div>

  if (!session && forgot) {
    return (
      <div className="card">
        <div style={{ fontWeight: 650 }}>{t('Passwort vergessen', 'Forgot password')}</div>
        {forgot === 'ask' ? (
          <>
            <p className="faint" style={{ fontSize: 13, marginTop: 2 }}>{t('Gib die E-Mail deines Kontos ein. Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst. Deine Daten bleiben erhalten.', 'Enter your account email. We\'ll send you a link to set a new password. Your data stays as it is.')}</p>
            <label className="lbl">{t('E-Mail', 'Email')}</label>
            <input className="input" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
            {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{err}</p>}
            <button className="btn btn-chrome btn-block" style={{ marginTop: 14 }} disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())} onClick={() => run(async () => { await cloud.requestPasswordReset(email.trim()); setForgot('sent') })}>
              {busy ? t('Sende…', 'Sending…') : t('Link senden', 'Send link')}
            </button>
          </>
        ) : (
          <>
            <p className="muted" style={{ fontSize: 14, lineHeight: 1.5, marginTop: 6 }}>{t(`Wenn es zu ${email.trim()} ein Konto gibt, ist jetzt eine E-Mail mit einem Link unterwegs. Öffne ihn auf diesem Gerät und leg ein neues Passwort fest.`, `If there is an account for ${email.trim()}, an email with a link is on its way. Open it on this device and set a new password.`)}</p>
            <p className="faint" style={{ fontSize: 13, lineHeight: 1.5, marginTop: 8 }}>{t('Nichts angekommen? Schau im Spam-Ordner nach. Der Link gilt eine Stunde.', 'Nothing arrived? Check your spam folder. The link is valid for one hour.')}</p>
          </>
        )}
        <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => { setForgot(null); setErr(null) }}>{t('Zurück zur Anmeldung', 'Back to sign-in')}</button>
      </div>
    )
  }

  if (!session && mode === 'upSent') {
    return (
      <div className="card">
        <div style={{ fontWeight: 650 }}>{t('Bestätige deine E-Mail', 'Confirm your email')}</div>
        <p className="muted" style={{ fontSize: 14, lineHeight: 1.5, marginTop: 6 }}>{t(`Wir haben einen Link an ${email.trim()} geschickt. Öffne ihn und leg dort dein Passwort fest – danach meldest du dich hier mit E-Mail und Passwort an.`, `We sent a link to ${email.trim()}. Open it and set your password there – then sign in here with your email and password.`)}</p>
        <p className="faint" style={{ fontSize: 13, marginTop: 8 }}>{t('Keine Mail? Schau im Spam-Ordner nach. Hast du schon ein Konto, kommt keine neue Mail – dann melde dich an oder nutze „Passwort vergessen“.', 'No email? Check your spam folder. If you already have an account no new email is sent – sign in or use “Forgot password”.')}</p>
        {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{err}</p>}
        <button className="btn btn-chrome btn-block" style={{ marginTop: 14 }} onClick={() => { setMode('in'); setErr(null) }}>{t('Zur Anmeldung', 'Go to sign-in')}</button>
        <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} disabled={busy} onClick={() => run(async () => { await cloud.signUp(email.trim(), consentRecord()); toast(t('Link nochmal gesendet', 'Link sent again')) })}>{t('Link nochmal senden', 'Send link again')}</button>
      </div>
    )
  }

  if (!session && mode === 'up') {
    const mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    return (
      <div className="card">
        <div style={{ fontWeight: 650 }}>{t('Neues Konto', 'New account')}</div>
        <p className="faint" style={{ fontSize: 13, marginTop: 2 }}>{social
          ? t('Mit Apple oder Google geht’s am schnellsten. Oder mit E-Mail: Du bekommst einen Link zum Bestätigen – dort legst du dein Passwort fest.', "Apple or Google is quickest. Or use your email: you'll get a link to confirm it – that's where you set your password.")
          : t('Du bekommst einen Link zum Bestätigen – dort legst du dein Passwort fest.', "You'll get a link to confirm your email – that's where you set your password.")}</p>
        {social && <SocialButtons onError={setErr} />}
        <label className="lbl">{t('E-Mail', 'Email')}</label>
        <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <ConsentChecks value={consent} onChange={setConsent} />
        {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{err}</p>}
        <button className="btn btn-chrome btn-block" style={{ marginTop: 14 }} disabled={busy || !mailOk || !consentComplete(consent)} onClick={() => run(async () => {
          await cloud.signUp(email.trim(), consentRecord())
          setMode('upSent')
        })}>{busy ? t('Sende…', 'Sending…') : t('Bestätigungs-Link senden', 'Send confirmation link')}</button>
        <button className="link pw-forgot" style={{ marginTop: 12 }} onClick={() => { setMode('in'); setErr(null) }}>{t('Schon ein Konto? Anmelden', 'Already have an account? Sign in')}</button>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="card">
        <div style={{ fontWeight: 650 }}>{t('Cloud-Backup', 'Cloud backup')}</div>
        <p className="faint" style={{ fontSize: 13, marginTop: 2 }}>{t('Melde dich an, damit alles automatisch in der Cloud gesichert wird – auch wenn du das Handy verlierst.', 'Sign in so everything is backed up to the cloud automatically – even if you lose your phone.')}</p>
        {social && <SocialButtons onError={setErr} />}
        <label className="lbl">{t('E-Mail', 'Email')}</label>
        <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="lbl">{t('Passwort', 'Password')}</label>
        <input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <button className="link pw-forgot" onClick={() => { setForgot('ask'); setErr(null) }}>{t('Passwort vergessen?', 'Forgot password?')}</button>
        {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{err}</p>}
        <button className="btn btn-chrome btn-block" style={{ marginTop: 14 }} disabled={busy || !email || !pw} onClick={() => run(async () => { await cloud.signIn(email.trim(), pw); refreshPlan() })}>{t('Anmelden', 'Sign in')}</button>
        <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => { setMode('up'); setErr(null) }}>{t('Neues Konto erstellen', 'Create new account')}</button>
      </div>
    )
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="sync-dot" data-on={ready ? '1' : '0'} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 650 }}>{ready ? t('Cloud-Backup aktiv', 'Cloud backup on') : t('Cloud-Backup wartet', 'Cloud backup waiting')}</div>
          <div className="faint" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis' }}>{session.user.email}</div>
        </div>
      </div>
      <p className="faint" style={{ fontSize: 13, marginTop: 10 }}>
        {last ? t(`Zuletzt gesichert: ${when(last)}`, `Last backed up: ${when(last)}`) : t('Noch nicht gesichert.', 'Not backed up yet.')} {t('Änderungen werden automatisch hochgeladen. Wie weit die Versionen zurückreichen, hängt vom Plan ab (Free: letzte 2 + gestern, Solo: + 3 Tage, Ultra: + 14 Tage).', 'Changes are uploaded automatically. How far back versions go depends on the plan (Free: last 2 + yesterday, Solo: + 3 days, Ultra: + 14 days).')}
      </p>
      {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }}>{err}</p>}

      {found && !ready && (
        <div className="card" style={{ marginTop: 12, background: 'var(--surface-2)' }}>
          <div style={{ fontWeight: 650 }}>{t('Cloud-Backup gefunden', 'Cloud backup found')}</div>
          <div className="muted" style={{ fontSize: 13 }}>{when(found.created_at)} · {found.workouts} Workouts</div>
          <div className="faint" style={{ fontSize: 13, marginTop: 4 }}>{t('Dieses Gerät hat', 'This device has')} {store.workouts.filter((w) => w.status === 'done').length} Workouts.</div>
          <button className="btn btn-chrome btn-block" style={{ marginTop: 12 }} disabled={busy} onClick={() => restore(found.id)}>{t('Cloud-Stand laden', 'Load cloud version')}</button>
          <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} disabled={busy} onClick={() => run(async () => {
            await cloud.upload(snapshot(), true)
            cloud.setCloudReady(true); setReady(true); setFound(null); setLast(cloud.lastSync())
            toast(t('Dieses Gerät in die Cloud gesichert', 'This device backed up to the cloud'))
          })}>{t('Stattdessen dieses Gerät hochladen', 'Upload this device instead')}</button>
        </div>
      )}

      {ready && (
        <div className="grid-2" style={{ marginTop: 12 }}>
          <button className="btn btn-chrome" disabled={busy} onClick={() => run(async () => {
            const wrote = await cloud.upload(snapshot(), true)
            setLast(cloud.lastSync())
            toast(wrote ? t('In der Cloud gesichert', 'Backed up to the cloud') : t('Bereits aktuell', 'Already up to date'))
          })}>{t('Jetzt sichern', 'Back up now')}</button>
          <button className="btn btn-ghost" disabled={busy} onClick={() => run(async () => setVersions(await cloud.listBackups()))}>{t('Versionen', 'Versions')}</button>
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => run(async () => { await cloud.signOut(); setReady(false); setFound(null); refreshPlan() })}>{t('Abmelden', 'Sign out')}</button>
        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setDel(true)}>{t('Konto löschen', 'Delete account')}</button>
      </div>

      {del && (
        <Sheet onClose={() => !busy && setDel(false)}>
          <h3>{t('Konto löschen?', 'Delete account?')}</h3>
          <p className="faint" style={{ fontSize: 13 }}>
            {t(
              'Dein Konto und alles, was in der Cloud gespeichert ist, wird sofort und endgültig gelöscht: Backups, Freunde, KI-Verlauf und Einstellungen. Die Daten auf diesem Gerät bleiben erhalten.',
              'Your account and everything stored in the cloud is deleted immediately and for good: backups, friends, AI history and settings. The data on this device stays.',
            )}
          </p>
          <p className="faint" style={{ fontSize: 13, marginTop: 8 }}>
            {t('Ein laufendes Abo kündigst du bitte separat im App Store bzw. bei Google Play.', 'Please cancel a running subscription separately in the App Store or on Google Play.')}
          </p>
          {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{err}</p>}
          <button className="btn btn-block" style={{ marginTop: 16, background: 'var(--danger)', color: '#fff' }} disabled={busy} onClick={() => run(async () => {
            await cloud.deleteAccount()
            setDel(false); setReady(false); setFound(null); setLast(null); refreshPlan()
            toast(t('Konto gelöscht', 'Account deleted'))
          })}>{busy ? t('Wird gelöscht…', 'Deleting…') : t('Endgültig löschen', 'Delete for good')}</button>
          <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} disabled={busy} onClick={() => setDel(false)}>{t('Abbrechen', 'Cancel')}</button>
        </Sheet>
      )}
      <p className="faint" style={{ fontSize: 12, marginTop: 12 }}>
        <a href="#" onClick={(e) => { e.preventDefault(); openLegal('privacy') }}>{t('Datenschutz', 'Privacy')}</a>
        {' · '}<a href="#" onClick={(e) => { e.preventDefault(); openLegal('terms') }}>{t('Nutzungsbedingungen', 'Terms')}</a>
      </p>

      {versions && (
        <Sheet onClose={() => setVersions(null)}>
          <h3>{t('Cloud-Versionen', 'Cloud versions')}</h3>
          <p className="faint" style={{ fontSize: 13, marginBottom: 8 }}>{t('Laden ersetzt alle Daten auf diesem Gerät durch den gewählten Stand.', 'Loading replaces all data on this device with the chosen version.')}</p>
          <div className="menu">
            {versions.map((v) => (
              <button key={v.id} disabled={busy} onClick={() => restore(v.id)}>
                <span style={{ flex: 1 }}>{when(v.created_at)}</span>
                <span className="faint num" style={{ fontSize: 13 }}>{v.workouts} Workouts</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  )
}

/**
 * Opens by itself when the app is started from a password-reset mail: set a new
 * password for the account (the link signed it in for this one purpose).
 */
export function PasswordRecovery({ toast }: { toast: (t: string) => void }) {
  const [open, close] = cloud.usePasswordRecovery()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!open) return null
  const short = pw.length < cloud.MIN_PASSWORD
  const save = async () => {
    setBusy(true); setErr(null)
    try {
      await cloud.setNewPassword(pw)
      close(); setPw(''); setPw2('')
      toast(t('Neues Passwort gespeichert – du bist angemeldet', 'New password saved – you are signed in'))
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Sheet onClose={close}>
      <h3>{t('Neues Passwort', 'New password')}</h3>
      <p className="faint" style={{ fontSize: 13, marginTop: 4 }}>{t('Leg ein neues Passwort für dein Konto fest.', 'Set a new password for your account.')}</p>
      <label className="lbl">{t('Neues Passwort', 'New password')}</label>
      <input className="input" type="password" autoComplete="new-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
      <p className={'pw-rule' + (pw && short ? ' bad' : pw ? ' ok' : '')}>
        {!short ? '✓ ' : ''}{t(`Mindestens ${cloud.MIN_PASSWORD} Zeichen`, `At least ${cloud.MIN_PASSWORD} characters`)}
      </p>
      <label className="lbl">{t('Wiederholen', 'Repeat')}</label>
      <input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
      {pw2 && pw2 !== pw && <p className="pw-rule bad">{t('Stimmt nicht überein', "Doesn't match")}</p>}
      {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{err}</p>}
      <button className="btn btn-chrome btn-block" style={{ marginTop: 16 }} disabled={busy || short || pw !== pw2} onClick={save}>{busy ? t('Speichere…', 'Saving…') : t('Passwort speichern', 'Save password')}</button>
    </Sheet>
  )
}

/** "Continue with Apple / Google" – only the providers switched on in Supabase.
 *  With `onEmail` a third "Continue with email" button replaces the "or with email" divider. */
export function SocialButtons({ onError, onEmail }: { onError: (e: string | null) => void; onEmail?: () => void }) {
  const on = useProviders()
  const [busy, setBusy] = useState<Provider | null>(null)
  const [last] = useState(cloud.lastAuth)
  const tag = (m: string) => last === m && <span className="last-used">{t('Zuletzt verwendet', 'Last used')}</span>
  if (!on.apple && !on.google && !onEmail) return null
  const go = async (p: Provider) => {
    setBusy(p); onError(null)
    try { await signInWithProvider(p) } catch (e) { onError((e as Error).message) } finally { setBusy(null) }
  }
  return (
    <div className="social">
      {on.apple && (
        <button className="btn btn-block social-apple" disabled={!!busy} onClick={() => go('apple')}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M16.37 12.62c-.02-2.33 1.9-3.45 1.99-3.5-1.09-1.59-2.78-1.81-3.38-1.83-1.44-.15-2.81.85-3.54.85-.73 0-1.86-.83-3.06-.81-1.57.02-3.02.92-3.83 2.32-1.63 2.83-.42 7.03 1.17 9.33.78 1.12 1.7 2.39 2.91 2.34 1.17-.05 1.61-.76 3.02-.76 1.41 0 1.81.76 3.05.73 1.26-.02 2.05-1.14 2.82-2.27.89-1.3 1.25-2.56 1.27-2.63-.03-.01-2.43-.93-2.45-3.69zM14.05 5.78c.64-.78 1.08-1.86.96-2.94-.93.04-2.05.62-2.72 1.4-.6.69-1.12 1.79-.98 2.85 1.04.08 2.1-.53 2.74-1.31z" /></svg>
          {busy === 'apple' ? t('Einen Moment…', 'One moment…') : t('Weiter mit Apple', 'Continue with Apple')}{tag('apple')}
        </button>
      )}
      {on.google && (
        <button className="btn btn-block social-google" disabled={!!busy} onClick={() => go('google')}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.81z" /><path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.1A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.27a12 12 0 0 0 0 10.78l4-3.1z" /><path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.43-3.43A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.27 6.61l4 3.1C6.22 6.88 8.87 4.77 12 4.77z" /></svg>
          {busy === 'google' ? t('Einen Moment…', 'One moment…') : t('Weiter mit Google', 'Continue with Google')}{tag('google')}
        </button>
      )}
      {onEmail ? (
        <button className="btn btn-ghost btn-block social-mail" disabled={!!busy} onClick={onEmail}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>
          {t('Weiter mit E-Mail', 'Continue with email')}{tag('email')}
        </button>
      ) : (on.apple || on.google) && <div className="social-or"><span>{t('oder mit E-Mail', 'or with email')}</span></div>}
    </div>
  )
}
