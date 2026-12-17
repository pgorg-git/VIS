import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import * as cloud from '../cloud'
import { refreshPlan } from './AiCredit'
import { normalizeSnapshot, snapshotOf, type Snapshot } from '../db'
import { dateLabel } from '../lib'
import { locale, t } from '../i18n'
import { useStore } from '../store'
import { ConsentChecks, consentComplete, consentRecord, noConsent, openLegal } from './Legal'
import { Sheet } from './ui'

const when = (iso: string) => `${dateLabel(iso)} · ${new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}`

export function CloudCard({ toast }: { toast: (t: string) => void }) {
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

  const snapshot = useCallback((): Snapshot => snapshotOf(store), [store])

  useEffect(() => {
    if (!cloud.supabase) { setLoading(false); return }
    cloud.getSession().then((s) => { setSession(s); setLoading(false) })
    const { data } = cloud.supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // first time signed in on this device: decide between cloud data and local data
  useEffect(() => {
    if (!session || ready) return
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
  }, [session, ready, snapshot, toast])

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

  if (!session) {
    return (
      <div className="card">
        <div style={{ fontWeight: 650 }}>{t('Cloud-Backup', 'Cloud backup')}</div>
        <p className="faint" style={{ fontSize: 13, marginTop: 2 }}>{t('Melde dich an, damit alles automatisch in der Cloud gesichert wird – auch wenn du das Handy verlierst.', 'Sign in so everything is backed up to the cloud automatically – even if you lose your phone.')}</p>
        <label className="lbl">{t('E-Mail', 'Email')}</label>
        <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="lbl">{t('Passwort', 'Password')}</label>
        <input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <button className="link pw-forgot" onClick={() => { setForgot('ask'); setErr(null) }}>{t('Passwort vergessen?', 'Forgot password?')}</button>
        <div className="eyebrow" style={{ marginTop: 16 }}>{t('Für ein neues Konto', 'For a new account')}</div>
        <p className={'pw-rule' + (pw && pw.length < cloud.MIN_PASSWORD ? ' bad' : pw ? ' ok' : '')}>
          {pw.length >= cloud.MIN_PASSWORD ? '✓ ' : ''}{t(`Passwort mit mindestens ${cloud.MIN_PASSWORD} Zeichen`, `Password with at least ${cloud.MIN_PASSWORD} characters`)}
          {pw && pw.length < cloud.MIN_PASSWORD ? ` · ${t(`noch ${cloud.MIN_PASSWORD - pw.length}`, `${cloud.MIN_PASSWORD - pw.length} more`)}` : ''}
        </p>
        <ConsentChecks value={consent} onChange={setConsent} />
        {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{err}</p>}
        <div className="grid-2" style={{ marginTop: 14 }}>
          <button className="btn btn-chrome" disabled={busy || !email || !pw} onClick={() => run(async () => { await cloud.signIn(email.trim(), pw); refreshPlan() })}>{t('Anmelden', 'Sign in')}</button>
          <button className="btn btn-ghost" disabled={busy || !email || pw.length < cloud.MIN_PASSWORD || !consentComplete(consent)} onClick={() => run(async () => {
            const r = await cloud.signUp(email.trim(), pw, consentRecord())
            if (r.needsConfirm) setErr(t('Fast fertig: Öffne den Link in der Bestätigungs-Mail und melde dich dann hier an.', 'Almost done: open the link in the confirmation email, then sign in here.'))
          })}>{t('Registrieren', 'Sign up')}</button>
        </div>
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
